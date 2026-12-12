import type {
  AuthUserDto,
  CreateVotingOptionInput,
  DietaryStyle,
  GroupDetailDto,
  GroupInvitationDto,
  GroupPreferenceSummaryDto,
  GroupRole,
  GroupSummaryDto,
  InvitationPreviewDto,
  MemberGroupPreferenceDto,
  RecommendationEcosystem,
  RecommendationGenerationMode,
  RecommendationItemDto,
  RecommendationSessionDto,
  UpdateMemberPreferencePayload,
  UserProfileDto,
  VotingSessionDto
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

export interface GroupPreferencesContext {
  groupId: string;
  groupName: string;
  maxBudgetPerPerson: number;
  members: MemberGroupPreferenceDto[];
}

export interface CreateRecommendationSessionInput {
  groupId: string;
  createdByUserId: string;
  ecosystem: RecommendationEcosystem;
  mode: RecommendationGenerationMode;
  providerLabel: string;
  fallbackReason: string | null;
  summarySnapshot: GroupPreferenceSummaryDto;
  results: RecommendationItemDto[];
}

export interface CreateVotingSessionInput {
  groupId: string;
  createdByUserId: string;
  title: string;
  description: string;
  ecosystem: RecommendationEcosystem;
  closesAt: string | null;
  options: CreateVotingOptionInput[];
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

  // Part 3: SquadAI Preferences, Recommendations & Voting
  getGroupPreferencesContext(groupId: string): Promise<GroupPreferencesContext | null>;
  upsertMemberGroupPreference(
    groupId: string,
    userId: string,
    input: UpdateMemberPreferencePayload
  ): Promise<MemberGroupPreferenceDto | null>;
  saveGroupPreferenceSummary(summary: GroupPreferenceSummaryDto): Promise<void>;

  createRecommendationSession(
    input: CreateRecommendationSessionInput
  ): Promise<RecommendationSessionDto>;
  listRecommendationSessions(groupId: string): Promise<RecommendationSessionDto[]>;
  getRecommendationSession(
    groupId: string,
    sessionId: string
  ): Promise<RecommendationSessionDto | null>;

  createVotingSession(input: CreateVotingSessionInput): Promise<VotingSessionDto>;
  listVotingSessions(groupId: string, viewerUserId: string): Promise<VotingSessionDto[]>;
  getVotingSession(
    groupId: string,
    votingSessionId: string,
    viewerUserId: string
  ): Promise<VotingSessionDto | null>;
  castVote(
    groupId: string,
    votingSessionId: string,
    userId: string,
    optionId: string
  ): Promise<VotingSessionDto>;
  closeVotingSession(
    groupId: string,
    votingSessionId: string,
    viewerUserId: string
  ): Promise<VotingSessionDto | null>;
}

export function inferDietaryStyleFromProfile(dietaryPreferences: string[]): DietaryStyle {
  const lower = dietaryPreferences.map((d) => d.trim().toLowerCase());
  if (lower.includes('vegan')) return 'vegan';
  if (lower.includes('vegetarian')) return 'vegetarian';
  if (lower.includes('eggetarian')) return 'eggetarian';
  if (lower.includes('pescatarian')) return 'pescatarian';
  return 'omnivore';
}
