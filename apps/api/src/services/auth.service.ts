import type {
  AuthUserDto,
  LoginPayload,
  RegisterPayload
} from '@squadchoice/shared';
import type { DataStore } from '../repositories/index.js';
import { AppError } from '../utils/apiResponse.js';
import { signSessionToken } from '../utils/jwt.js';
import { hashPassword, verifyPassword } from '../utils/password.js';

export class AuthService {
  constructor(private readonly getStore: () => DataStore) {}

  public async register(
    input: RegisterPayload
  ): Promise<{ user: AuthUserDto; token: string }> {
    const store = this.getStore();
    const existing = await store.findUserByEmail(input.email);
    if (existing) {
      throw new AppError(
        'An account with this email address already exists.',
        409,
        'EMAIL_ALREADY_EXISTS'
      );
    }

    const passwordHash = await hashPassword(input.password);
    const user = await store.createUserWithProfile({
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      avatarUrl: input.avatarUrl ?? 'preset:coral',
      foodBudget: input.foodBudget ?? null,
      dietaryPreferences: input.dietaryPreferences ?? [],
      favouriteCuisines: input.favouriteCuisines ?? [],
      foodRestrictions: input.foodRestrictions ?? []
    });

    const token = signSessionToken(user.id, user.email);
    return { user, token };
  }

  public async login(
    input: LoginPayload
  ): Promise<{ user: AuthUserDto; token: string }> {
    const store = this.getStore();
    const stored = await store.findUserByEmail(input.email);
    if (!stored) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const valid = await verifyPassword(input.password, stored.passwordHash);
    if (!valid) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const user: AuthUserDto = {
      id: stored.id,
      email: stored.email,
      createdAt: stored.createdAt,
      profile: stored.profile
    };
    const token = signSessionToken(user.id, user.email);
    return { user, token };
  }

  public async getCurrentUser(userId: string): Promise<AuthUserDto> {
    const store = this.getStore();
    const user = await store.findUserById(userId);
    if (!user) {
      throw new AppError('Authenticated user no longer exists.', 401, 'UNAUTHORIZED');
    }
    return user;
  }
}
