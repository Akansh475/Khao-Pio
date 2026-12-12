import type {
  AuthUserDto,
  GroupDetailDto,
  GroupInvitationDto,
  GroupRole,
  GroupSummaryDto,
  InvitationPreviewDto,
  UserProfileDto
} from '@squadchoice/shared';

export interface StoredUserWithHash {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: string;
  profile: UserProfileDto;
}

export interface CreateUserInput {
  email: string;
  passwordHash: string;
  fullName: string;
  avatarUrl: string | null;
  foodBudget: number | null;
  dietaryPreferences: string[];
  favouriteCuisines: string[];
  foodRestrictions: string[];
}

export interface UpdateProfileInput {
  fullName: string;
  avatarUrl: string | null;
  foodBudget: number | null;
  dietaryPreferences: string[];
  favouriteCuisines: string[];
  foodRestrictions: string[];
}

export interface CreateGroupInput {
  hostUserId: string;
  name: string;
  description: string;
  maxBudgetPerPerson: number;
  initialInviteCode: string;
}

export interface UpdateGroupInput {
  name?: string;
  description?: string;
  maxBudgetPerPerson?: number;
}

export interface CreateInvitationInput {
  groupId: string;
  createdByUserId: string;
  code: string;
  maxUses: number | null;
  expiresAt: string | null;
}

export interface MembershipRecord {
  groupId: string;
  userId: string;
  role: GroupRole;
  joinedAt: string;
}

export interface DataStore {
  findUserByEmail(email: string): Promise<StoredUserWithHash | null>;
  findUserById(userId: string): Promise<AuthUserDto | null>;
  createUserWithProfile(input: CreateUserInput): Promise<AuthUserDto>;
  updateUserProfile(userId: string, input: UpdateProfileInput): Promise<AuthUserDto | null>;

  createGroupWithHostAndInvite(input: CreateGroupInput): Promise<GroupDetailDto>;
  listGroupsForUser(userId: string): Promise<GroupSummaryDto[]>;
  getGroupDetailForUser(groupId: string, userId: string): Promise<GroupDetailDto | null>;
  getMembership(groupId: string, userId: string): Promise<MembershipRecord | null>;
  updateGroup(groupId: string, input: UpdateGroupInput): Promise<void>;
  deleteGroup(groupId: string): Promise<void>;

  createInvitation(input: CreateInvitationInput): Promise<GroupInvitationDto>;
  revokeInvitation(groupId: string, invitationId: string): Promise<GroupInvitationDto | null>;
  getInvitationPreview(code: string, userId: string): Promise<InvitationPreviewDto | null>;
  joinGroupByCode(
    code: string,
    userId: string
  ): Promise<{ groupId: string; alreadyMember: boolean }>;

  removeMember(groupId: string, targetUserId: string): Promise<boolean>;
  leaveGroup(
    groupId: string,
    userId: string
  ): Promise<{ left: boolean; groupDeleted: boolean }>;
}
