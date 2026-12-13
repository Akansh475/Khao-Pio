import type { AuthUserDto, UpdateProfilePayload } from '@squadchoice/shared';
import type { DataStore } from '../repositories/index.js';
import { AppError } from '../utils/apiResponse.js';

export class UserService {
  constructor(private readonly getStore: () => DataStore) {}

  public async getProfile(userId: string): Promise<AuthUserDto> {
    const store = this.getStore();
    const user = await store.findUserById(userId);
    if (!user) {
      throw new AppError('User profile not found.', 404, 'USER_NOT_FOUND');
    }
    return user;
  }

  public async updateProfile(
    userId: string,
    input: UpdateProfilePayload
  ): Promise<AuthUserDto> {
    const store = this.getStore();
    const existing = await store.findUserById(userId);
    if (!existing) {
      throw new AppError('User profile not found.', 404, 'USER_NOT_FOUND');
    }

    const updated = await store.updateUserProfile(userId, {
      fullName: input.fullName ?? existing.profile.fullName,
      avatarUrl:
        input.avatarUrl !== undefined ? input.avatarUrl : existing.profile.avatarUrl,
      foodBudget:
        input.foodBudget !== undefined ? input.foodBudget : existing.profile.foodBudget,
      dietaryPreferences:
        input.dietaryPreferences ?? existing.profile.dietaryPreferences,
      favouriteCuisines: input.favouriteCuisines ?? existing.profile.favouriteCuisines,
      foodRestrictions: input.foodRestrictions ?? existing.profile.foodRestrictions
    });

    if (!updated) {
      throw new AppError('User profile not found.', 404, 'USER_NOT_FOUND');
    }

    return updated;
  }
}
