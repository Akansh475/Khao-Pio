import crypto from 'node:crypto';
import type {
  AuthUserDto,
  CartItemCustomizationSelectionDto,
  DeliveryTrackingEventDto,
  DiningHandoffStatus,
  DiningPlanDto,
  DiningPlanStatus,
  DiningShortlistItemDto,
  GroupDetailDto,
  GroupInvitationDto,
  GroupMemberDto,
  GroupOrderDto,
  GroupOrderStatus,
  GroupPreferenceSummaryDto,
  GroupRole,
  GroupSummaryDto,
  InvitationPreviewDto,
  MemberGroupPreferenceDto,
  MenuCategoryDto,
  OrderCartItemDto,
  OrderFulfillmentType,
  OrderParticipantSummaryDto,
  OrderStatusHistoryDto,
  RecommendationEcosystem,
  RecommendationGenerationMode,
  RecommendationSessionDto,
  RestaurantDto,
  RestaurantProviderMetaDto,
  UpdateDiningPlanPayload,
  UpdateGroupOrderPayload,
  UpdateMemberPreferencePayload,
  VotingOptionDto,
  VotingSessionDto,
  VotingSessionStatus
} from '@squadchoice/shared';
import { calculateOrderCostBreakdown } from '../engine/orderCost.js';
import { AppError } from '../utils/apiResponse.js';
import {
  deriveDiningVotingState,
  inferDietaryStyleFromProfile,
  VALID_ORDER_TRANSITIONS,
  type AddDeliveryTrackingEventInput,
  type AddOrderCartItemInput,
  type CreateDiningPlanInput,
  type CreateGroupInput,
  type CreateGroupOrderInput,
  type CreateInvitationInput,
  type CreateRecommendationSessionInput,
  type CreateUserInput,
  type CreateVotingSessionInput,
  type DataStore,
  type GroupPreferencesContext,
  type LinkDiningVotingSessionInput,
  type MembershipRecord,
  type RecordDiningHandoffInput,
  type RemoveOrderCartItemInput,
  type SaveDiningShortlistInput,
  type StoredUserWithHash,
  type TransitionGroupOrderStatusInput,
  type UpdateGroupInput,
  type UpdateOrderCartItemInput,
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

interface MemoryOrderParticipant {
  id: string;
  orderId: string;
  userId: string;
  joinedAt: string;
  budgetLimit: number | null;
  isReady: boolean;
  notes: string;
}

interface MemoryGroupOrder {
  id: string;
  groupId: string;
  createdByUserId: string;
  restaurantId: string;
  restaurant: RestaurantDto;
  title: string;
  orderDeadline: string;
  fulfillmentType: OrderFulfillmentType;
  deliveryAddress: string;
  maxIndividualBudget: number | null;
  instructions: string;
  status: GroupOrderStatus;
  lockedAt: string | null;
  placedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  participants: MemoryOrderParticipant[];
  cartItems: OrderCartItemDto[];
  statusHistory: OrderStatusHistoryDto[];
  trackingEvents: DeliveryTrackingEventDto[];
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
  private readonly restaurantMenus = new Map<string, MenuCategoryDto[]>();
  private readonly groupOrders = new Map<string, MemoryGroupOrder>();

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

  // ==========================================
  // Part 5: SquadOrder Menus, Group Orders, Carts, Costs & Tracking
  // ==========================================

  public async upsertRestaurantMenu(
    restaurantId: string,
    categories: MenuCategoryDto[]
  ): Promise<void> {
    this.restaurantMenus.set(
      restaurantId,
      categories.map((c) => ({ ...c }))
    );
  }

  private toGroupOrderDto(order: MemoryGroupOrder): GroupOrderDto {
    const group = this.groups.get(order.groupId);
    const participants: OrderParticipantSummaryDto[] = order.participants.map((p) => {
      const user = this.users.get(p.userId);
      const membership = this.memberships.get(this.membershipKey(order.groupId, p.userId));
      const items = order.cartItems
        .filter((i) => i.participantId === p.id)
        .map((i) => ({ ...i, customizations: [...i.customizations] }));
      const individualSubtotal =
        Math.round(items.reduce((sum, i) => sum + i.lineTotal, 0) * 100) / 100;
      const effectiveBudget =
        order.maxIndividualBudget !== null
          ? order.maxIndividualBudget
          : p.budgetLimit ?? user?.profile.foodBudget ?? null;
      const budgetUtilizationPercent =
        effectiveBudget !== null && effectiveBudget > 0
          ? Math.round((individualSubtotal / effectiveBudget) * 100)
          : null;

      return {
        id: p.id,
        orderId: order.id,
        userId: p.userId,
        fullName: user?.profile.fullName ?? 'Member',
        avatarUrl: user?.profile.avatarUrl ?? null,
        role: membership?.role ?? 'MEMBER',
        joinedAt: p.joinedAt,
        budgetLimit: effectiveBudget,
        isReady: p.isReady,
        notes: p.notes,
        items,
        individualSubtotal,
        budgetUtilizationPercent,
        isOverBudget: effectiveBudget !== null && individualSubtotal > effectiveBudget
      };
    });

    const costBreakdown = calculateOrderCostBreakdown({
      orderId: order.id,
      restaurant: order.restaurant,
      fulfillmentType: order.fulfillmentType,
      participantSubtotals: participants.map((p) => p.individualSubtotal)
    });

    const isDeadlinePassed = new Date(order.orderDeadline).getTime() <= Date.now();

    return {
      id: order.id,
      groupId: order.groupId,
      groupName: group?.name ?? 'Squad',
      createdByUserId: order.createdByUserId,
      restaurantId: order.restaurantId,
      restaurant: { ...order.restaurant },
      title: order.title,
      orderDeadline: order.orderDeadline,
      isDeadlinePassed,
      fulfillmentType: order.fulfillmentType,
      deliveryAddress: order.deliveryAddress,
      maxIndividualBudget: order.maxIndividualBudget,
      instructions: order.instructions,
      status: order.status,
      lockedAt: order.lockedAt,
      placedAt: order.placedAt,
      completedAt: order.completedAt,
      cancelledAt: order.cancelledAt,
      participants,
      costBreakdown,
      statusHistory: order.statusHistory.map((h) => ({ ...h })),
      trackingEvents: order.trackingEvents.map((t) => ({ ...t })),
      createdAt: order.createdAt,
      updatedAt: order.updatedAt
    };
  }

  public async createGroupOrder(input: CreateGroupOrderInput): Promise<GroupOrderDto> {
    const now = new Date().toISOString();
    const orderId = crypto.randomUUID();
    const creator = this.users.get(input.createdByUserId);
    const creatorName = creator?.profile.fullName ?? 'Host';

    const statusHistory: OrderStatusHistoryDto[] = [
      {
        id: crypto.randomUUID(),
        orderId,
        fromStatus: null,
        toStatus: 'DRAFT',
        changedByUserId: input.createdByUserId,
        changedByName: creatorName,
        reason: 'Group order created',
        createdAt: now
      }
    ];

    if (input.openImmediately) {
      statusHistory.push({
        id: crypto.randomUUID(),
        orderId,
        fromStatus: 'DRAFT',
        toStatus: 'OPEN',
        changedByUserId: input.createdByUserId,
        changedByName: creatorName,
        reason: 'Opened immediately for member participation',
        createdAt: now
      });
    }

    const order: MemoryGroupOrder = {
      id: orderId,
      groupId: input.groupId,
      createdByUserId: input.createdByUserId,
      restaurantId: input.restaurantId,
      restaurant: { ...input.restaurant },
      title: input.title,
      orderDeadline: input.orderDeadline,
      fulfillmentType: input.fulfillmentType,
      deliveryAddress: input.deliveryAddress,
      maxIndividualBudget: input.maxIndividualBudget,
      instructions: input.instructions,
      status: input.openImmediately ? 'OPEN' : 'DRAFT',
      lockedAt: null,
      placedAt: null,
      completedAt: null,
      cancelledAt: null,
      participants: [
        {
          id: crypto.randomUUID(),
          orderId,
          userId: input.createdByUserId,
          joinedAt: now,
          budgetLimit: input.maxIndividualBudget,
          isReady: false,
          notes: ''
        }
      ],
      cartItems: [],
      statusHistory,
      trackingEvents: [],
      createdAt: now,
      updatedAt: now
    };

    this.groupOrders.set(orderId, order);
    return this.toGroupOrderDto(order);
  }

  public async listGroupOrdersForUser(userId: string): Promise<GroupOrderDto[]> {
    const userGroupIds = new Set(
      Array.from(this.memberships.values())
        .filter((m) => m.userId === userId)
        .map((m) => m.groupId)
    );
    return Array.from(this.groupOrders.values())
      .filter((o) => userGroupIds.has(o.groupId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((o) => this.toGroupOrderDto(o));
  }

  public async listGroupOrdersForGroup(groupId: string): Promise<GroupOrderDto[]> {
    return Array.from(this.groupOrders.values())
      .filter((o) => o.groupId === groupId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((o) => this.toGroupOrderDto(o));
  }

  public async getGroupOrder(orderId: string): Promise<GroupOrderDto | null> {
    const order = this.groupOrders.get(orderId);
    return order ? this.toGroupOrderDto(order) : null;
  }

  public async updateGroupOrder(
    orderId: string,
    input: UpdateGroupOrderPayload
  ): Promise<GroupOrderDto | null> {
    const order = this.groupOrders.get(orderId);
    if (!order) return null;

    if (order.status !== 'DRAFT' && order.status !== 'OPEN') {
      throw new AppError(
        `Cannot update order details while status is ${order.status}.`,
        409,
        'ORDER_NOT_EDITABLE'
      );
    }

    if (input.title !== undefined) order.title = input.title;
    if (input.orderDeadline !== undefined) order.orderDeadline = input.orderDeadline;
    if (input.fulfillmentType !== undefined) order.fulfillmentType = input.fulfillmentType;
    if (input.deliveryAddress !== undefined) order.deliveryAddress = input.deliveryAddress;
    if (input.maxIndividualBudget !== undefined) {
      order.maxIndividualBudget = input.maxIndividualBudget;
    }
    if (input.instructions !== undefined) order.instructions = input.instructions;
    order.updatedAt = new Date().toISOString();

    return this.toGroupOrderDto(order);
  }

  public async joinGroupOrder(
    orderId: string,
    userId: string,
    budgetLimit: number | null
  ): Promise<GroupOrderDto> {
    const order = this.groupOrders.get(orderId);
    if (!order) {
      throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
    }

    if (order.status !== 'OPEN') {
      throw new AppError(
        `Cannot join order because its status is ${order.status}.`,
        409,
        'ORDER_NOT_OPEN'
      );
    }

    if (new Date(order.orderDeadline).getTime() <= Date.now()) {
      throw new AppError('The ordering deadline has passed.', 409, 'ORDER_DEADLINE_PASSED');
    }

    if (order.participants.some((p) => p.userId === userId)) {
      throw new AppError('You are already participating in this group order.', 409, 'ALREADY_PARTICIPATING');
    }

    order.participants.push({
      id: crypto.randomUUID(),
      orderId,
      userId,
      joinedAt: new Date().toISOString(),
      budgetLimit,
      isReady: false,
      notes: ''
    });
    order.updatedAt = new Date().toISOString();
    return this.toGroupOrderDto(order);
  }

  public async transitionGroupOrderStatus(
    input: TransitionGroupOrderStatusInput
  ): Promise<GroupOrderDto> {
    const order = this.groupOrders.get(input.orderId);
    if (!order) {
      throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
    }

    const allowed = VALID_ORDER_TRANSITIONS[order.status];
    if (!allowed.includes(input.toStatus)) {
      throw new AppError(
        `Cannot transition order from ${order.status} to ${input.toStatus}.`,
        409,
        'INVALID_ORDER_TRANSITION'
      );
    }

    if (
      input.toStatus === 'OPEN' &&
      new Date(order.orderDeadline).getTime() <= Date.now()
    ) {
      throw new AppError(
        'Cannot open an order whose deadline is already in the past.',
        400,
        'ORDER_DEADLINE_IN_PAST'
      );
    }

    if (input.toStatus === 'PLACED' && order.cartItems.length === 0) {
      throw new AppError(
        'Cannot place an order with an empty group cart.',
        400,
        'EMPTY_GROUP_CART'
      );
    }

    const now = new Date().toISOString();
    const actor = this.users.get(input.actorUserId);
    const fromStatus = order.status;
    order.status = input.toStatus;
    if (input.toStatus === 'LOCKED') order.lockedAt = now;
    if (input.toStatus === 'PLACED') order.placedAt = now;
    if (input.toStatus === 'COMPLETED') order.completedAt = now;
    if (input.toStatus === 'CANCELLED') order.cancelledAt = now;
    order.updatedAt = now;

    order.statusHistory.push({
      id: crypto.randomUUID(),
      orderId: order.id,
      fromStatus,
      toStatus: input.toStatus,
      changedByUserId: input.actorUserId,
      changedByName: actor?.profile.fullName ?? 'Host',
      reason: input.reason,
      createdAt: now
    });

    if (input.initialTrackingEvent) {
      order.trackingEvents.push({
        id: crypto.randomUUID(),
        orderId: order.id,
        stage: input.initialTrackingEvent.stage,
        title: input.initialTrackingEvent.title,
        description: input.initialTrackingEvent.description,
        isDemoTracking: input.initialTrackingEvent.isDemoTracking,
        providerTrackingRef: input.initialTrackingEvent.providerTrackingRef,
        occurredAt: now
      });
    }

    return this.toGroupOrderDto(order);
  }

  private assertOrderEditableForCart(order: MemoryGroupOrder): void {
    if (order.status !== 'OPEN') {
      throw new AppError(
        order.status === 'LOCKED'
          ? 'This group order is locked and no longer accepts cart changes.'
          : `Cart modifications are only allowed while order is OPEN (current: ${order.status}).`,
        409,
        order.status === 'LOCKED' ? 'ORDER_LOCKED' : 'ORDER_NOT_OPEN'
      );
    }
    if (new Date(order.orderDeadline).getTime() <= Date.now()) {
      throw new AppError(
        'The ordering deadline has passed; cart modifications are closed.',
        409,
        'ORDER_DEADLINE_PASSED'
      );
    }
  }

  public async addOrderCartItem(input: AddOrderCartItemInput): Promise<GroupOrderDto> {
    const order = this.groupOrders.get(input.orderId);
    if (!order) {
      throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
    }

    this.assertOrderEditableForCart(order);

    if (!input.menuItem.isAvailable) {
      throw new AppError(
        `${input.menuItem.name} is currently unavailable.`,
        400,
        'MENU_ITEM_UNAVAILABLE'
      );
    }

    const now = new Date().toISOString();
    let participant = order.participants.find((p) => p.userId === input.userId);
    if (!participant) {
      participant = {
        id: crypto.randomUUID(),
        orderId: order.id,
        userId: input.userId,
        joinedAt: now,
        budgetLimit: order.maxIndividualBudget,
        isReady: false,
        notes: ''
      };
      order.participants.push(participant);
    }

    const customizationTotal =
      Math.round(input.customizations.reduce((s, c) => s + c.priceDelta, 0) * 100) / 100;
    const unitPrice = Math.round(input.menuItem.price * 100) / 100;
    const lineTotal = Math.round((unitPrice + customizationTotal) * input.quantity * 100) / 100;

    const currentSubtotal = order.cartItems
      .filter((i) => i.participantId === participant!.id)
      .reduce((s, i) => s + i.lineTotal, 0);

    if (
      order.maxIndividualBudget !== null &&
      currentSubtotal + lineTotal > order.maxIndividualBudget + 0.001
    ) {
      throw new AppError(
        `Adding this item ($${(currentSubtotal + lineTotal).toFixed(2)}) exceeds the order's maximum individual budget ($${order.maxIndividualBudget.toFixed(2)}).`,
        400,
        'BUDGET_EXCEEDED'
      );
    }

    const user = this.users.get(input.userId);
    const customizations: CartItemCustomizationSelectionDto[] = input.customizations.map((c) => ({
      id: crypto.randomUUID(),
      customizationId: c.id,
      groupName: c.groupName,
      optionName: c.optionName,
      priceDelta: c.priceDelta
    }));

    order.cartItems.push({
      id: crypto.randomUUID(),
      orderId: order.id,
      participantId: participant.id,
      userId: input.userId,
      userName: user?.profile.fullName ?? 'Member',
      menuItemId: input.menuItem.id,
      itemName: input.menuItem.name,
      unitPrice,
      customizationTotal,
      lineTotal,
      quantity: input.quantity,
      specialInstructions: input.specialInstructions,
      customizations,
      createdAt: now,
      updatedAt: now
    });
    order.updatedAt = now;

    return this.toGroupOrderDto(order);
  }

  public async updateOrderCartItem(input: UpdateOrderCartItemInput): Promise<GroupOrderDto> {
    const order = this.groupOrders.get(input.orderId);
    if (!order) {
      throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
    }

    this.assertOrderEditableForCart(order);

    const item = order.cartItems.find((i) => i.id === input.cartItemId);
    if (!item) {
      throw new AppError('Cart item not found.', 404, 'CART_ITEM_NOT_FOUND');
    }

    if (item.userId !== input.actorUserId && !input.isHost) {
      throw new AppError(
        'You can only modify your own cart items.',
        403,
        'CART_ITEM_FORBIDDEN'
      );
    }

    const nextQuantity = input.quantity ?? item.quantity;
    const nextCustomizations: CartItemCustomizationSelectionDto[] = input.customizations
      ? input.customizations.map((c) => ({
          id: crypto.randomUUID(),
          customizationId: c.id,
          groupName: c.groupName,
          optionName: c.optionName,
          priceDelta: c.priceDelta
        }))
      : item.customizations;
    const nextCustTotal =
      Math.round(nextCustomizations.reduce((s, c) => s + c.priceDelta, 0) * 100) / 100;
    const nextLineTotal =
      Math.round((item.unitPrice + nextCustTotal) * nextQuantity * 100) / 100;

    const otherSubtotal = order.cartItems
      .filter((i) => i.participantId === item.participantId && i.id !== item.id)
      .reduce((s, i) => s + i.lineTotal, 0);

    if (
      order.maxIndividualBudget !== null &&
      otherSubtotal + nextLineTotal > order.maxIndividualBudget + 0.001
    ) {
      throw new AppError(
        `Updated total ($${(otherSubtotal + nextLineTotal).toFixed(2)}) exceeds the maximum individual budget ($${order.maxIndividualBudget.toFixed(2)}).`,
        400,
        'BUDGET_EXCEEDED'
      );
    }

    item.quantity = nextQuantity;
    item.customizations = nextCustomizations;
    item.customizationTotal = nextCustTotal;
    item.lineTotal = nextLineTotal;
    if (input.specialInstructions !== undefined) {
      item.specialInstructions = input.specialInstructions;
    }
    item.updatedAt = new Date().toISOString();
    order.updatedAt = item.updatedAt;

    return this.toGroupOrderDto(order);
  }

  public async removeOrderCartItem(input: RemoveOrderCartItemInput): Promise<GroupOrderDto> {
    const order = this.groupOrders.get(input.orderId);
    if (!order) {
      throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
    }

    this.assertOrderEditableForCart(order);

    const idx = order.cartItems.findIndex((i) => i.id === input.cartItemId);
    if (idx === -1) {
      throw new AppError('Cart item not found.', 404, 'CART_ITEM_NOT_FOUND');
    }

    if (order.cartItems[idx].userId !== input.actorUserId && !input.isHost) {
      throw new AppError(
        'You can only remove your own cart items.',
        403,
        'CART_ITEM_FORBIDDEN'
      );
    }

    order.cartItems.splice(idx, 1);
    order.updatedAt = new Date().toISOString();
    return this.toGroupOrderDto(order);
  }

  public async addDeliveryTrackingEvent(
    input: AddDeliveryTrackingEventInput
  ): Promise<GroupOrderDto> {
    const order = this.groupOrders.get(input.orderId);
    if (!order) {
      throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
    }

    if (order.status !== 'PLACED' && order.status !== 'COMPLETED') {
      throw new AppError(
        'Delivery tracking events can only be added after the order is PLACED.',
        409,
        'ORDER_NOT_PLACED'
      );
    }

    const now = new Date().toISOString();
    order.trackingEvents.push({
      id: crypto.randomUUID(),
      orderId: order.id,
      stage: input.stage,
      title: input.title,
      description: input.description,
      isDemoTracking: input.isDemoTracking,
      providerTrackingRef: input.providerTrackingRef,
      occurredAt: now
    });

    if (input.markOrderCompleted && order.status === 'PLACED') {
      const actor = this.users.get(input.actorUserId);
      order.status = 'COMPLETED';
      order.completedAt = now;
      order.statusHistory.push({
        id: crypto.randomUUID(),
        orderId: order.id,
        fromStatus: 'PLACED',
        toStatus: 'COMPLETED',
        changedByUserId: input.actorUserId,
        changedByName: actor?.profile.fullName ?? 'Host',
        reason: 'Delivery completed',
        createdAt: now
      });
    }

    order.updatedAt = now;
    return this.toGroupOrderDto(order);
  }
}
