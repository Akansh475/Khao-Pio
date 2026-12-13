import crypto from 'node:crypto';
import type {
  AuthUserDto,
  DiningHandoffStatus,
  DiningPlanDto,
  DiningPlanStatus,
  DiningShortlistItemDto,
  GroupDetailDto,
  GroupInvitationDto,
  GroupMemberDto,
  GroupPreferenceSummaryDto,
  GroupRole,
  GroupSummaryDto,
  InvitationPreviewDto,
  MemberGroupPreferenceDto,
  RecommendationEcosystem,
  RecommendationGenerationMode,
  RecommendationSessionDto,
  RestaurantDto,
  RestaurantProviderMetaDto,
  UpdateDiningPlanPayload,
  UpdateMemberPreferencePayload,
  VotingOptionDto,
  VotingSessionDto,
  VotingSessionStatus
} from '@squadchoice/shared';
import { AppError } from '../utils/apiResponse.js';
import {
  deriveDiningVotingState,
  inferDietaryStyleFromProfile,
  type CreateDiningPlanInput,
  type CreateGroupInput,
  type CreateInvitationInput,
  type CreateRecommendationSessionInput,
  type CreateUserInput,
  type CreateVotingSessionInput,
  type DataStore,
  type GroupPreferencesContext,
  type LinkDiningVotingSessionInput,
  type MembershipRecord,
  type RecordDiningHandoffInput,
  type SaveDiningShortlistInput,
  type StoredUserWithHash,
  type UpdateGroupInput,
  type UpdateProfileInput
} from './types.js';

interface MemoryGroup {
  id: string;
  name: string;
  description: string;
  maxBudgetPerPerson: number;
  hostUserId: string;
  createdAt: string;
  updatedAt: string;
}

interface MemoryInvitation {
  id: string;
  groupId: string;
  code: string;
  createdByUserId: string;
  isActive: boolean;
  expiresAt: string | null;
  maxUses: number | null;
  usesCount: number;
  createdAt: string;
}

interface MemoryStoredPreference {
  groupId: string;
  userId: string;
  payload: UpdateMemberPreferencePayload;
  updatedAt: string;
}

interface MemoryVotingOption {
  id: string;
  votingSessionId: string;
  recommendationResultId: string | null;
  title: string;
  description: string;
  sortOrder: number;
}

interface MemoryVotingSession {
  id: string;
  groupId: string;
  createdByUserId: string;
  title: string;
  description: string;
  ecosystem: RecommendationEcosystem;
  status: VotingSessionStatus;
  closesAt: string | null;
  closedAt: string | null;
  createdAt: string;
  options: MemoryVotingOption[];
  votes: Map<string, string>; // userId -> optionId
}

interface MemoryDiningPlan {
  id: string;
  groupId: string;
  createdByUserId: string;
  title: string;
  diningDate: string;
  preferredTime: string;
  locationArea: string;
  partySize: number;
  maxBudgetPerPerson: number;
  effectiveBudgetCapPerPerson: number;
  maxDistanceKm: number;
  occasion: string;
  additionalRequirements: string;
  status: DiningPlanStatus;
  recommendationSessionId: string | null;
  votingSessionId: string | null;
  selectedShortlistItemId: string | null;
  handoffStatus: DiningHandoffStatus;
  handoffExternalUrl: string | null;
  handoffOpenedAt: string | null;
  handoffNotes: string;
  aiMode: RecommendationGenerationMode | null;
  aiProviderLabel: string | null;
  aiFallbackReason: string | null;
  providerMeta: RestaurantProviderMetaDto | null;
  shortlist: DiningShortlistItemDto[];
  createdAt: string;
  updatedAt: string;
}

/**
 * In-memory DataStore intended exclusively for automated Vitest integration tests.
 * Never used in production or development runtime when DATABASE_URL is missing.
 */
export class InMemoryTestStore implements DataStore {
  private readonly users = new Map<string, StoredUserWithHash>();
  private readonly groups = new Map<string, MemoryGroup>();
  private readonly memberships = new Map<string, MembershipRecord>();
  private readonly invitations = new Map<string, MemoryInvitation>();
  private readonly groupPreferences = new Map<string, MemoryStoredPreference>();
  private readonly preferenceSummaries = new Map<string, GroupPreferenceSummaryDto>();
  private readonly recommendationSessions = new Map<string, RecommendationSessionDto>();
  private readonly votingSessions = new Map<string, MemoryVotingSession>();
  private readonly restaurantCache = new Map<string, RestaurantDto>();
  private readonly diningPlans = new Map<string, MemoryDiningPlan>();

  private membershipKey(groupId: string, userId: string): string {
    return `${groupId}:${userId}`;
  }

  private toAuthUser(record: StoredUserWithHash): AuthUserDto {
    return {
      id: record.id,
      email: record.email,
      createdAt: record.createdAt,
      profile: {
        ...record.profile,
        dietaryPreferences: [...record.profile.dietaryPreferences],
        favouriteCuisines: [...record.profile.favouriteCuisines],
        foodRestrictions: [...record.profile.foodRestrictions]
      }
    };
  }

  public async findUserByEmail(email: string): Promise<StoredUserWithHash | null> {
    const lower = email.toLowerCase();
    for (const user of this.users.values()) {
      if (user.email.toLowerCase() === lower) {
        return user;
      }
    }
    return null;
  }

  public async findUserById(userId: string): Promise<AuthUserDto | null> {
    const user = this.users.get(userId);
    return user ? this.toAuthUser(user) : null;
  }

  public async createUserWithProfile(input: CreateUserInput): Promise<AuthUserDto> {
    const existing = await this.findUserByEmail(input.email);
    if (existing) {
      throw new AppError(
        'An account with this email address already exists.',
        409,
        'EMAIL_ALREADY_EXISTS'
      );
    }

    const now = new Date().toISOString();
    const user: StoredUserWithHash = {
      id: crypto.randomUUID(),
      email: input.email,
      passwordHash: input.passwordHash,
      createdAt: now,
      profile: {
        fullName: input.fullName,
        avatarUrl: input.avatarUrl,
        foodBudget: input.foodBudget,
        dietaryPreferences: [...input.dietaryPreferences],
        favouriteCuisines: [...input.favouriteCuisines],
        foodRestrictions: [...input.foodRestrictions],
        updatedAt: now
      }
    };

    this.users.set(user.id, user);
    return this.toAuthUser(user);
  }

  public async updateUserProfile(
    userId: string,
    input: UpdateProfileInput
  ): Promise<AuthUserDto | null> {
    const user = this.users.get(userId);
    if (!user) return null;

    user.profile = {
      fullName: input.fullName,
      avatarUrl: input.avatarUrl,
      foodBudget: input.foodBudget,
      dietaryPreferences: [...input.dietaryPreferences],
      favouriteCuisines: [...input.favouriteCuisines],
      foodRestrictions: [...input.foodRestrictions],
      updatedAt: new Date().toISOString()
    };
    return this.toAuthUser(user);
  }

  public async createGroupWithHostAndInvite(input: CreateGroupInput): Promise<GroupDetailDto> {
    const now = new Date().toISOString();
    const groupId = crypto.randomUUID();
    const group: MemoryGroup = {
      id: groupId,
      name: input.name,
      description: input.description,
      maxBudgetPerPerson: input.maxBudgetPerPerson,
      hostUserId: input.hostUserId,
      createdAt: now,
      updatedAt: now
    };
    this.groups.set(groupId, group);

    this.memberships.set(this.membershipKey(groupId, input.hostUserId), {
      groupId,
      userId: input.hostUserId,
      role: 'HOST',
      joinedAt: now
    });

    const invId = crypto.randomUUID();
    this.invitations.set(invId, {
      id: invId,
      groupId,
      code: input.initialInviteCode,
      createdByUserId: input.hostUserId,
      isActive: true,
      expiresAt: null,
      maxUses: null,
      usesCount: 0,
      createdAt: now
    });

    const detail = await this.getGroupDetailForUser(groupId, input.hostUserId);
    if (!detail) {
      throw new AppError('Failed to load group.', 500, 'GROUP_LOAD_FAILED');
    }
    return detail;
  }

  public async listGroupsForUser(userId: string): Promise<GroupSummaryDto[]> {
    const results: GroupSummaryDto[] = [];
    for (const membership of this.memberships.values()) {
      if (membership.userId !== userId) continue;
      const group = this.groups.get(membership.groupId);
      if (!group) continue;
      const host = this.users.get(group.hostUserId);
      if (!host) continue;

      const memberCount = Array.from(this.memberships.values()).filter(
        (m) => m.groupId === group.id
      ).length;

      const activeInvite = Array.from(this.invitations.values())
        .filter((inv) => inv.groupId === group.id && this.isInviteUsable(inv))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

      results.push({
        id: group.id,
        name: group.name,
        description: group.description,
        maxBudgetPerPerson: group.maxBudgetPerPerson,
        role: membership.role,
        memberCount,
        host: {
          userId: host.id,
          fullName: host.profile.fullName,
          avatarUrl: host.profile.avatarUrl
        },
        activeInvitationCode: activeInvite?.code ?? null,
        createdAt: group.createdAt,
        updatedAt: group.updatedAt
      });
    }
    return results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public async getGroupDetailForUser(
    groupId: string,
    userId: string
  ): Promise<GroupDetailDto | null> {
    const group = this.groups.get(groupId);
    if (!group) return null;

    const myMembership = this.memberships.get(this.membershipKey(groupId, userId));
    if (!myMembership) return null;

    const host = this.users.get(group.hostUserId);
    if (!host) return null;

    const members: GroupMemberDto[] = Array.from(this.memberships.values())
      .filter((m) => m.groupId === groupId)
      .map((m) => {
        const user = this.users.get(m.userId)!;
        return {
          userId: m.userId,
          role: m.role,
          joinedAt: m.joinedAt,
          profile: {
            ...user.profile,
            dietaryPreferences: [...user.profile.dietaryPreferences],
            favouriteCuisines: [...user.profile.favouriteCuisines],
            foodRestrictions: [...user.profile.foodRestrictions]
          }
        };
      })
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === 'HOST' ? -1 : 1;
        return a.joinedAt.localeCompare(b.joinedAt);
      });

    const invitations: GroupInvitationDto[] = Array.from(this.invitations.values())
      .filter((inv) => inv.groupId === groupId)
      .map((inv) => ({
        id: inv.id,
        groupId: inv.groupId,
        code: inv.code,
        isActive: inv.isActive,
        usesCount: inv.usesCount,
        maxUses: inv.maxUses,
        expiresAt: inv.expiresAt,
        createdAt: inv.createdAt
      }))
      .sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return b.createdAt.localeCompare(a.createdAt);
      });

    return {
      id: group.id,
      name: group.name,
      description: group.description,
      maxBudgetPerPerson: group.maxBudgetPerPerson,
      currentUserRole: myMembership.role,
      host: {
        userId: host.id,
        fullName: host.profile.fullName,
        avatarUrl: host.profile.avatarUrl
      },
      memberCount: members.length,
      members,
      invitations,
      createdAt: group.createdAt,
      updatedAt: group.updatedAt
    };
  }

  public async getMembership(groupId: string, userId: string): Promise<MembershipRecord | null> {
    return this.memberships.get(this.membershipKey(groupId, userId)) ?? null;
  }

  public async updateGroup(groupId: string, input: UpdateGroupInput): Promise<void> {
    const group = this.groups.get(groupId);
    if (!group) return;
    if (input.name !== undefined) group.name = input.name;
    if (input.description !== undefined) group.description = input.description;
    if (input.maxBudgetPerPerson !== undefined) {
      group.maxBudgetPerPerson = input.maxBudgetPerPerson;
    }
    group.updatedAt = new Date().toISOString();
  }

  public async deleteGroup(groupId: string): Promise<void> {
    this.groups.delete(groupId);
    for (const [key, membership] of this.memberships.entries()) {
      if (membership.groupId === groupId) this.memberships.delete(key);
    }
    for (const [id, inv] of this.invitations.entries()) {
      if (inv.groupId === groupId) this.invitations.delete(id);
    }
    for (const [key, pref] of this.groupPreferences.entries()) {
      if (pref.groupId === groupId) this.groupPreferences.delete(key);
    }
    this.preferenceSummaries.delete(groupId);
    for (const [id, rec] of this.recommendationSessions.entries()) {
      if (rec.groupId === groupId) this.recommendationSessions.delete(id);
    }
    for (const [id, voteSession] of this.votingSessions.entries()) {
      if (voteSession.groupId === groupId) this.votingSessions.delete(id);
    }
  }

  public async createInvitation(input: CreateInvitationInput): Promise<GroupInvitationDto> {
    const inv: MemoryInvitation = {
      id: crypto.randomUUID(),
      groupId: input.groupId,
      code: input.code,
      createdByUserId: input.createdByUserId,
      isActive: true,
      expiresAt: input.expiresAt,
      maxUses: input.maxUses,
      usesCount: 0,
      createdAt: new Date().toISOString()
    };
    this.invitations.set(inv.id, inv);
    return {
      id: inv.id,
      groupId: inv.groupId,
      code: inv.code,
      isActive: inv.isActive,
      usesCount: inv.usesCount,
      maxUses: inv.maxUses,
      expiresAt: inv.expiresAt,
      createdAt: inv.createdAt
    };
  }

  public async revokeInvitation(
    groupId: string,
    invitationId: string
  ): Promise<GroupInvitationDto | null> {
    const inv = this.invitations.get(invitationId);
    if (!inv || inv.groupId !== groupId) return null;
    inv.isActive = false;
    return {
      id: inv.id,
      groupId: inv.groupId,
      code: inv.code,
      isActive: inv.isActive,
      usesCount: inv.usesCount,
      maxUses: inv.maxUses,
      expiresAt: inv.expiresAt,
      createdAt: inv.createdAt
    };
  }

  private isInviteUsable(inv: MemoryInvitation): boolean {
    if (!inv.isActive) return false;
    if (inv.expiresAt && new Date(inv.expiresAt).getTime() <= Date.now()) return false;
    if (inv.maxUses !== null && inv.usesCount >= inv.maxUses) return false;
    return true;
  }

  private findInviteByCode(code: string): MemoryInvitation | undefined {
    for (const inv of this.invitations.values()) {
      if (inv.code === code) return inv;
    }
    return undefined;
  }

  private assertInviteUsable(inv: MemoryInvitation | undefined): MemoryInvitation {
    if (!inv) {
      throw new AppError('Invitation code not found.', 404, 'INVITATION_NOT_FOUND');
    }
    if (!inv.isActive) {
      throw new AppError('This invitation code has been revoked.', 410, 'INVITATION_REVOKED');
    }
    if (inv.expiresAt && new Date(inv.expiresAt).getTime() <= Date.now()) {
      throw new AppError('This invitation code has expired.', 410, 'INVITATION_EXPIRED');
    }
    if (inv.maxUses !== null && inv.usesCount >= inv.maxUses) {
      throw new AppError(
        'This invitation code has reached its maximum number of uses.',
        410,
        'INVITATION_EXHAUSTED'
      );
    }
    return inv;
  }

  public async getInvitationPreview(
    code: string,
    userId: string
  ): Promise<InvitationPreviewDto | null> {
    const inv = this.findInviteByCode(code);
    if (!inv) return null;
    this.assertInviteUsable(inv);

    const group = this.groups.get(inv.groupId);
    if (!group) return null;
    const host = this.users.get(group.hostUserId);
    const memberCount = Array.from(this.memberships.values()).filter(
      (m) => m.groupId === group.id
    ).length;

    return {
      code: inv.code,
      groupId: group.id,
      groupName: group.name,
      groupDescription: group.description,
      maxBudgetPerPerson: group.maxBudgetPerPerson,
      memberCount,
      hostName: host?.profile.fullName ?? 'Host',
      alreadyMember: this.memberships.has(this.membershipKey(group.id, userId))
    };
  }

  public async joinGroupByCode(
    code: string,
    userId: string
  ): Promise<{ groupId: string; alreadyMember: boolean }> {
    const inv = this.assertInviteUsable(this.findInviteByCode(code));
    const key = this.membershipKey(inv.groupId, userId);

    if (this.memberships.has(key)) {
      return { groupId: inv.groupId, alreadyMember: true };
    }

    this.memberships.set(key, {
      groupId: inv.groupId,
      userId,
      role: 'MEMBER' as GroupRole,
      joinedAt: new Date().toISOString()
    });
    inv.usesCount += 1;

    const group = this.groups.get(inv.groupId);
    if (group) group.updatedAt = new Date().toISOString();

    return { groupId: inv.groupId, alreadyMember: false };
  }

  public async removeMember(groupId: string, targetUserId: string): Promise<boolean> {
    const key = this.membershipKey(groupId, targetUserId);
    const membership = this.memberships.get(key);
    if (!membership || membership.role !== 'MEMBER') return false;
    this.memberships.delete(key);
    this.groupPreferences.delete(key);
    return true;
  }

  public async leaveGroup(
    groupId: string,
    userId: string
  ): Promise<{ left: boolean; groupDeleted: boolean }> {
    const key = this.membershipKey(groupId, userId);
    const membership = this.memberships.get(key);
    if (!membership) return { left: false, groupDeleted: false };

    if (membership.role === 'HOST') {
      const total = Array.from(this.memberships.values()).filter(
        (m) => m.groupId === groupId
      ).length;
      if (total > 1) {
        throw new AppError(
          'Hosts cannot leave while other members remain in the group. Remove members or disband the group instead.',
          400,
          'HOST_CANNOT_LEAVE_WITH_MEMBERS'
        );
      }
      await this.deleteGroup(groupId);
      return { left: true, groupDeleted: true };
    }

    this.memberships.delete(key);
    this.groupPreferences.delete(key);
    return { left: true, groupDeleted: false };
  }

  // ==========================================
  // Part 3: SquadAI Preferences, Recommendations & Voting
  // ==========================================

  public async getGroupPreferencesContext(
    groupId: string
  ): Promise<GroupPreferencesContext | null> {
    const group = this.groups.get(groupId);
    if (!group) return null;

    const groupMemberships = Array.from(this.memberships.values())
      .filter((m) => m.groupId === groupId)
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === 'HOST' ? -1 : 1;
        return a.joinedAt.localeCompare(b.joinedAt);
      });

    const members: MemberGroupPreferenceDto[] = groupMemberships.map((m) => {
      const user = this.users.get(m.userId)!;
      const stored = this.groupPreferences.get(this.membershipKey(groupId, m.userId));
      if (stored) {
        return {
          groupId,
          userId: m.userId,
          fullName: user.profile.fullName,
          avatarUrl: user.profile.avatarUrl,
          role: m.role,
          ...stored.payload,
          hasCustomGroupPreferences: true,
          updatedAt: stored.updatedAt
        };
      }

      const profileDietary = user.profile.dietaryPreferences;
      return {
        groupId,
        userId: m.userId,
        fullName: user.profile.fullName,
        avatarUrl: user.profile.avatarUrl,
        role: m.role,
        preferredCuisines: [...user.profile.favouriteCuisines],
        dietaryStyle: inferDietaryStyleFromProfile(profileDietary),
        dietaryRestrictions: profileDietary.filter(
          (d) =>
            !['vegan', 'vegetarian', 'pescatarian', 'eggetarian', 'omnivore'].includes(
              d.toLowerCase()
            )
        ),
        foodAllergies: [...user.profile.foodRestrictions],
        maxIndividualBudget: user.profile.foodBudget,
        preferredFoodCategories: [],
        dislikedIngredients: [],
        ambiencePreferences: [],
        additionalNotes: '',
        hasCustomGroupPreferences: false,
        updatedAt: user.profile.updatedAt
      };
    });

    return {
      groupId: group.id,
      groupName: group.name,
      maxBudgetPerPerson: group.maxBudgetPerPerson,
      members
    };
  }

  public async upsertMemberGroupPreference(
    groupId: string,
    userId: string,
    input: UpdateMemberPreferencePayload
  ): Promise<MemberGroupPreferenceDto | null> {
    const key = this.membershipKey(groupId, userId);
    if (!this.memberships.has(key)) return null;

    this.groupPreferences.set(key, {
      groupId,
      userId,
      payload: {
        ...input,
        preferredCuisines: [...input.preferredCuisines],
        dietaryRestrictions: [...input.dietaryRestrictions],
        foodAllergies: [...input.foodAllergies],
        preferredFoodCategories: [...input.preferredFoodCategories],
        dislikedIngredients: [...input.dislikedIngredients],
        ambiencePreferences: [...input.ambiencePreferences]
      },
      updatedAt: new Date().toISOString()
    });

    const ctx = await this.getGroupPreferencesContext(groupId);
    return ctx?.members.find((m) => m.userId === userId) ?? null;
  }

  public async saveGroupPreferenceSummary(summary: GroupPreferenceSummaryDto): Promise<void> {
    this.preferenceSummaries.set(summary.groupId, summary);
  }

  public async createRecommendationSession(
    input: CreateRecommendationSessionInput
  ): Promise<RecommendationSessionDto> {
    const session: RecommendationSessionDto = {
      id: crypto.randomUUID(),
      groupId: input.groupId,
      createdByUserId: input.createdByUserId,
      ecosystem: input.ecosystem,
      mode: input.mode,
      providerLabel: input.providerLabel,
      fallbackReason: input.fallbackReason,
      summarySnapshot: input.summarySnapshot,
      results: input.results.map((r) => ({ ...r })),
      createdAt: new Date().toISOString()
    };
    this.recommendationSessions.set(session.id, session);
    return session;
  }

  public async listRecommendationSessions(groupId: string): Promise<RecommendationSessionDto[]> {
    return Array.from(this.recommendationSessions.values())
      .filter((s) => s.groupId === groupId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public async getRecommendationSession(
    groupId: string,
    sessionId: string
  ): Promise<RecommendationSessionDto | null> {
    const found = this.recommendationSessions.get(sessionId);
    if (!found || found.groupId !== groupId) return null;
    return found;
  }

  private toVotingSessionDto(
    session: MemoryVotingSession,
    viewerUserId: string
  ): VotingSessionDto {
    const eligibleVotersCount = Array.from(this.memberships.values()).filter(
      (m) => m.groupId === session.groupId
    ).length;

    const counts = new Map<string, number>();
    for (const optionId of session.votes.values()) {
      counts.set(optionId, (counts.get(optionId) ?? 0) + 1);
    }

    const totalVotes = session.votes.size;
    const options: VotingOptionDto[] = session.options
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((opt) => {
        const voteCount = counts.get(opt.id) ?? 0;
        return {
          ...opt,
          voteCount,
          voteShare: totalVotes > 0 ? Math.round((voteCount / totalVotes) * 100) : 0
        };
      });

    const isExpired = Boolean(
      session.closesAt && new Date(session.closesAt).getTime() <= Date.now()
    );
    const status: VotingSessionStatus =
      session.status === 'CLOSED' || isExpired ? 'CLOSED' : 'OPEN';

    const maxVotes = options.reduce((max, o) => Math.max(max, o.voteCount), 0);
    const winningOptionIds =
      status === 'CLOSED' && maxVotes > 0
        ? options.filter((o) => o.voteCount === maxVotes).map((o) => o.id)
        : [];

    return {
      id: session.id,
      groupId: session.groupId,
      createdByUserId: session.createdByUserId,
      title: session.title,
      description: session.description,
      ecosystem: session.ecosystem,
      status,
      singleChoice: true,
      closesAt: session.closesAt,
      closedAt: session.closedAt,
      isExpired,
      totalVotes,
      eligibleVotersCount,
      userVotedOptionId: session.votes.get(viewerUserId) ?? null,
      winningOptionIds,
      options,
      createdAt: session.createdAt
    };
  }

  public async createVotingSession(input: CreateVotingSessionInput): Promise<VotingSessionDto> {
    const id = crypto.randomUUID();
    const session: MemoryVotingSession = {
      id,
      groupId: input.groupId,
      createdByUserId: input.createdByUserId,
      title: input.title,
      description: input.description,
      ecosystem: input.ecosystem,
      status: 'OPEN',
      closesAt: input.closesAt,
      closedAt: null,
      createdAt: new Date().toISOString(),
      options: input.options.map((opt, idx) => ({
        id: crypto.randomUUID(),
        votingSessionId: id,
        recommendationResultId: opt.recommendationResultId ?? null,
        title: opt.title,
        description: opt.description ?? '',
        sortOrder: idx
      })),
      votes: new Map()
    };

    this.votingSessions.set(id, session);
    return this.toVotingSessionDto(session, input.createdByUserId);
  }

  public async listVotingSessions(
    groupId: string,
    viewerUserId: string
  ): Promise<VotingSessionDto[]> {
    return Array.from(this.votingSessions.values())
      .filter((s) => s.groupId === groupId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((s) => this.toVotingSessionDto(s, viewerUserId));
  }

  public async getVotingSession(
    groupId: string,
    votingSessionId: string,
    viewerUserId: string
  ): Promise<VotingSessionDto | null> {
    const session = this.votingSessions.get(votingSessionId);
    if (!session || session.groupId !== groupId) return null;
    return this.toVotingSessionDto(session, viewerUserId);
  }

  public async castVote(
    groupId: string,
    votingSessionId: string,
    userId: string,
    optionId: string
  ): Promise<VotingSessionDto> {
    const session = this.votingSessions.get(votingSessionId);
    if (!session || session.groupId !== groupId) {
      throw new AppError('Voting session not found.', 404, 'VOTING_SESSION_NOT_FOUND');
    }

    const isExpired = Boolean(
      session.closesAt && new Date(session.closesAt).getTime() <= Date.now()
    );
    if (session.status === 'CLOSED' || isExpired) {
      throw new AppError('This voting session is closed.', 400, 'VOTING_SESSION_CLOSED');
    }

    if (!session.options.some((o) => o.id === optionId)) {
      throw new AppError(
        'Selected option does not belong to this voting session.',
        400,
        'INVALID_VOTING_OPTION'
      );
    }

    if (session.votes.has(userId)) {
      throw new AppError('You have already voted in this session.', 409, 'DUPLICATE_VOTE');
    }

    session.votes.set(userId, optionId);
    return this.toVotingSessionDto(session, userId);
  }

  public async closeVotingSession(
    groupId: string,
    votingSessionId: string,
    viewerUserId: string
  ): Promise<VotingSessionDto | null> {
    const session = this.votingSessions.get(votingSessionId);
    if (!session || session.groupId !== groupId) return null;
    session.status = 'CLOSED';
    session.closedAt = session.closedAt ?? new Date().toISOString();
    return this.toVotingSessionDto(session, viewerUserId);
  }

  // ==========================================
  // Part 4: SquadDine Restaurant Cache, Dining Plans & Shortlists
  // ==========================================

  public async upsertCachedRestaurants(restaurants: RestaurantDto[]): Promise<void> {
    for (const r of restaurants) {
      this.restaurantCache.set(r.id, { ...r });
    }
  }

  public async getCachedRestaurantById(restaurantId: string): Promise<RestaurantDto | null> {
    const found = this.restaurantCache.get(restaurantId);
    return found ? { ...found } : null;
  }

  private toDiningPlanDto(plan: MemoryDiningPlan, viewerUserId: string): DiningPlanDto {
    const group = this.groups.get(plan.groupId);
    const votingSessionObj = plan.votingSessionId
      ? this.votingSessions.get(plan.votingSessionId) ?? null
      : null;
    const votingSession = votingSessionObj
      ? this.toVotingSessionDto(votingSessionObj, viewerUserId)
      : null;

    const recSession = plan.recommendationSessionId
      ? this.recommendationSessions.get(plan.recommendationSessionId) ?? null
      : null;
    const preferenceSummary =
      recSession?.summarySnapshot ?? this.preferenceSummaries.get(plan.groupId) ?? null;

    const derived = deriveDiningVotingState({
      shortlist: plan.shortlist,
      votingSession,
      selectedShortlistItemId: plan.selectedShortlistItemId,
      status: plan.status
    });

    if (derived.selectedShortlistItemId && !plan.selectedShortlistItemId) {
      plan.selectedShortlistItemId = derived.selectedShortlistItemId;
      plan.status = derived.status;
    }

    return {
      id: plan.id,
      groupId: plan.groupId,
      groupName: group?.name ?? 'Squad',
      createdByUserId: plan.createdByUserId,
      title: plan.title,
      diningDate: plan.diningDate,
      preferredTime: plan.preferredTime,
      locationArea: plan.locationArea,
      partySize: plan.partySize,
      maxBudgetPerPerson: plan.maxBudgetPerPerson,
      effectiveBudgetCapPerPerson: plan.effectiveBudgetCapPerPerson,
      maxDistanceKm: plan.maxDistanceKm,
      occasion: plan.occasion,
      additionalRequirements: plan.additionalRequirements,
      status: derived.status,
      recommendationSessionId: plan.recommendationSessionId,
      votingSessionId: plan.votingSessionId,
      votingSession,
      votingOutcome: derived.votingOutcome,
      tiedShortlistItemIds: derived.tiedShortlistItemIds,
      selectedShortlistItemId: derived.selectedShortlistItemId,
      selectedItem: derived.selectedItem,
      handoffStatus: plan.handoffStatus,
      handoffExternalUrl: plan.handoffExternalUrl,
      handoffOpenedAt: plan.handoffOpenedAt,
      handoffNotes: plan.handoffNotes,
      shortlist: plan.shortlist.map((item) => ({ ...item })),
      preferenceSummary,
      aiMode: plan.aiMode,
      aiProviderLabel: plan.aiProviderLabel,
      aiFallbackReason: plan.aiFallbackReason,
      providerMeta: plan.providerMeta,
      createdAt: plan.createdAt,
      updatedAt: plan.updatedAt
    };
  }

  public async createDiningPlan(input: CreateDiningPlanInput): Promise<DiningPlanDto> {
    const now = new Date().toISOString();
    const plan: MemoryDiningPlan = {
      id: crypto.randomUUID(),
      groupId: input.groupId,
      createdByUserId: input.createdByUserId,
      title: input.title,
      diningDate: input.diningDate,
      preferredTime: input.preferredTime,
      locationArea: input.locationArea,
      partySize: input.partySize,
      maxBudgetPerPerson: input.maxBudgetPerPerson,
      effectiveBudgetCapPerPerson: input.effectiveBudgetCapPerPerson,
      maxDistanceKm: input.maxDistanceKm,
      occasion: input.occasion,
      additionalRequirements: input.additionalRequirements,
      status: 'DRAFT',
      recommendationSessionId: null,
      votingSessionId: null,
      selectedShortlistItemId: null,
      handoffStatus: 'NOT_STARTED',
      handoffExternalUrl: null,
      handoffOpenedAt: null,
      handoffNotes: '',
      aiMode: null,
      aiProviderLabel: null,
      aiFallbackReason: null,
      providerMeta: null,
      shortlist: [],
      createdAt: now,
      updatedAt: now
    };
    this.diningPlans.set(plan.id, plan);
    return this.toDiningPlanDto(plan, input.createdByUserId);
  }

  public async listDiningPlansForGroup(
    groupId: string,
    viewerUserId: string
  ): Promise<DiningPlanDto[]> {
    return Array.from(this.diningPlans.values())
      .filter((p) => p.groupId === groupId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((p) => this.toDiningPlanDto(p, viewerUserId));
  }

  public async listDiningPlansForUser(userId: string): Promise<DiningPlanDto[]> {
    const userGroupIds = new Set(
      Array.from(this.memberships.values())
        .filter((m) => m.userId === userId)
        .map((m) => m.groupId)
    );
    return Array.from(this.diningPlans.values())
      .filter((p) => userGroupIds.has(p.groupId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((p) => this.toDiningPlanDto(p, userId));
  }

  public async getDiningPlan(
    groupId: string,
    planId: string,
    viewerUserId: string
  ): Promise<DiningPlanDto | null> {
    const plan = this.diningPlans.get(planId);
    if (!plan || plan.groupId !== groupId) return null;
    return this.toDiningPlanDto(plan, viewerUserId);
  }

  public async updateDiningPlan(
    groupId: string,
    planId: string,
    input: UpdateDiningPlanPayload,
    viewerUserId: string
  ): Promise<DiningPlanDto | null> {
    const plan = this.diningPlans.get(planId);
    if (!plan || plan.groupId !== groupId) return null;

    if (input.title !== undefined) plan.title = input.title;
    if (input.diningDate !== undefined) plan.diningDate = input.diningDate;
    if (input.preferredTime !== undefined) plan.preferredTime = input.preferredTime;
    if (input.locationArea !== undefined) plan.locationArea = input.locationArea;
    if (input.partySize !== undefined) plan.partySize = input.partySize;
    if (input.maxBudgetPerPerson !== undefined) plan.maxBudgetPerPerson = input.maxBudgetPerPerson;
    if (input.maxDistanceKm !== undefined) plan.maxDistanceKm = input.maxDistanceKm;
    if (input.occasion !== undefined) plan.occasion = input.occasion;
    if (input.additionalRequirements !== undefined) {
      plan.additionalRequirements = input.additionalRequirements;
    }
    plan.updatedAt = new Date().toISOString();
    return this.toDiningPlanDto(plan, viewerUserId);
  }

  public async saveDiningShortlist(input: SaveDiningShortlistInput): Promise<DiningPlanDto | null> {
    const plan = this.diningPlans.get(input.planId);
    if (!plan || plan.groupId !== input.groupId) return null;

    const now = new Date().toISOString();
    plan.recommendationSessionId = input.recommendationSessionId;
    plan.effectiveBudgetCapPerPerson = input.effectiveBudgetCapPerPerson;
    plan.aiMode = input.aiMode;
    plan.aiProviderLabel = input.aiProviderLabel;
    plan.aiFallbackReason = input.aiFallbackReason;
    plan.providerMeta = input.providerMeta;
    plan.votingSessionId = null;
    plan.selectedShortlistItemId = null;
    plan.handoffStatus = 'NOT_STARTED';
    plan.handoffExternalUrl = null;
    plan.handoffOpenedAt = null;
    plan.handoffNotes = '';
    plan.status = input.items.length > 0 ? 'SHORTLISTED' : 'DRAFT';
    plan.shortlist = input.items.map((item) => ({
      id: crypto.randomUUID(),
      diningPlanId: plan.id,
      restaurantId: item.restaurantId,
      votingOptionId: null,
      rank: item.rank,
      restaurant: { ...item.restaurant },
      costEstimate: { ...item.costEstimate },
      overallCompatibilityScore: item.overallCompatibilityScore,
      fairnessScore: item.fairnessScore,
      budgetCompatibilityScore: item.budgetCompatibilityScore,
      dietaryCompatibilityScore: item.dietaryCompatibilityScore,
      preferenceCompatibilityScore: item.preferenceCompatibilityScore,
      membersSatisfiedCount: item.membersSatisfiedCount,
      totalMembersEvaluated: item.totalMembersEvaluated,
      reasons: [...item.reasons],
      compromises: [...item.compromises],
      excludedAllergens: [...item.excludedAllergens],
      hardConstraintsPassed: item.hardConstraintsPassed,
      createdAt: now
    }));
    plan.updatedAt = now;
    return this.toDiningPlanDto(plan, input.viewerUserId);
  }

  public async linkDiningVotingSession(
    input: LinkDiningVotingSessionInput
  ): Promise<DiningPlanDto | null> {
    const plan = this.diningPlans.get(input.planId);
    if (!plan || plan.groupId !== input.groupId) return null;

    const linkMap = new Map(input.optionLinks.map((l) => [l.shortlistItemId, l.votingOptionId]));
    for (const item of plan.shortlist) {
      item.votingOptionId = linkMap.get(item.id) ?? null;
    }
    plan.votingSessionId = input.votingSessionId;
    plan.selectedShortlistItemId = null;
    plan.status = 'VOTING';
    plan.updatedAt = new Date().toISOString();
    return this.toDiningPlanDto(plan, input.viewerUserId);
  }

  public async selectDiningPlanWinner(
    groupId: string,
    planId: string,
    shortlistItemId: string,
    viewerUserId: string
  ): Promise<DiningPlanDto | null> {
    const plan = this.diningPlans.get(planId);
    if (!plan || plan.groupId !== groupId) return null;

    const matched = plan.shortlist.find((item) => item.id === shortlistItemId);
    if (!matched) {
      throw new AppError(
        'Selected restaurant is not part of this dining plan shortlist.',
        400,
        'INVALID_SHORTLIST_SELECTION'
      );
    }

    plan.selectedShortlistItemId = matched.id;
    plan.status = 'RESTAURANT_SELECTED';
    plan.updatedAt = new Date().toISOString();
    return this.toDiningPlanDto(plan, viewerUserId);
  }

  public async recordDiningPlanHandoff(
    input: RecordDiningHandoffInput
  ): Promise<DiningPlanDto | null> {
    const plan = this.diningPlans.get(input.planId);
    if (!plan || plan.groupId !== input.groupId) return null;

    plan.handoffStatus = input.handoffStatus;
    plan.handoffExternalUrl = input.externalUrl;
    plan.handoffOpenedAt = new Date().toISOString();
    plan.handoffNotes = input.notes;
    plan.status = 'HANDOFF_INITIATED';
    plan.updatedAt = new Date().toISOString();
    return this.toDiningPlanDto(plan, input.viewerUserId);
  }
}
