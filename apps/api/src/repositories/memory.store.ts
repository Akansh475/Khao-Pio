import crypto from 'node:crypto';
import {
  DEMO_PAYMENT_NOTICE,
  type AuthUserDto,
  type CartItemCustomizationSelectionDto,
  type DeliveryTrackingEventDto,
  type DiningHandoffStatus,
  type DiningPlanDto,
  type DiningPlanStatus,
  type DiningShortlistItemDto,
  type GroupDetailDto,
  type GroupInvitationDto,
  type GroupMemberDto,
  type GroupOrderDto,
  type GroupOrderStatus,
  type GroupPreferenceSummaryDto,
  type GroupRole,
  type GroupSummaryDto,
  type InvitationPreviewDto,
  type MemberGroupPreferenceDto,
  type MenuCategoryDto,
  type OrderCartItemDto,
  type OrderFulfillmentType,
  type OrderParticipantSummaryDto,
  type OrderStatusHistoryDto,
  type PaymentAllocationDto,
  type PaymentAttemptDto,
  type PaymentLedgerEntryDto,
  type PaymentOrderSnapshotDto,
  type PaymentRefundDto,
  type PaymentReminderDto,
  type PaymentSessionDto,
  type PaymentSessionStatus,
  type PaymentSplitStrategy,
  type RecommendationEcosystem,
  type RecommendationGenerationMode,
  type RecommendationSessionDto,
  type RestaurantDto,
  type RestaurantProviderMetaDto,
  type UpdateDiningPlanPayload,
  type UpdateGroupOrderPayload,
  type UpdateMemberPreferencePayload,
  type VotingOptionDto,
  type VotingSessionDto,
  type VotingSessionStatus
} from '@squadchoice/shared';
import {
  buildEffectiveMemberPreference,
  resolveMergedMemberPreferenceUpdate
} from '../engine/constraints.js';
import {
  calculateOrderCostBreakdown,
  resolveParticipantEffectiveBudgetUsd
} from '../engine/orderCost.js';
import { toCents } from '../engine/paymentAllocation.js';
import { AppError } from '../utils/apiResponse.js';
import {
  buildPaymentReconciliation,
  deriveDiningVotingState,
  derivePaymentSessionStatusAfterRefund,
  isPaymentSessionExpired,
  NON_EXPIRABLE_PAYMENT_STATUSES,
  VALID_ORDER_TRANSITIONS,
  type AddDeliveryTrackingEventInput,
  type AddOrderCartItemInput,
  type ApplyPaymentStrategyInput,
  type CancelPaymentSessionInput,
  type CreateDiningPlanInput,
  type CreateGroupInput,
  type CreateGroupOrderInput,
  type CreateInvitationInput,
  type CreatePaymentReminderInput,
  type CreatePaymentSessionInput,
  type CreateRecommendationSessionInput,
  type CreateUserInput,
  type CreateVotingSessionInput,
  type DataStore,
  type GroupPreferencesContext,
  type LinkDiningVotingSessionInput,
  type MembershipRecord,
  type RecordDiningHandoffInput,
  type RecordPaymentAttemptInput,
  type RefundPaymentAllocationInput,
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
  payload: Required<UpdateMemberPreferencePayload>;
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
  diningPlanId: string | null;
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

interface MemoryPaymentRefund extends PaymentRefundDto {
  idempotencyKey?: string;
}

interface MemoryPaymentSession {
  id: string;
  orderId: string;
  groupId: string;
  createdByUserId: string;
  splitStrategy: PaymentSplitStrategy;
  allocationVersion: number;
  status: PaymentSessionStatus;
  providerId: string;
  totalAmountCents: number;
  expiresAt: string | null;
  orderSnapshot: PaymentOrderSnapshotDto;
  allocations: PaymentAllocationDto[];
  attempts: PaymentAttemptDto[];
  ledgerEntries: PaymentLedgerEntryDto[];
  refunds: MemoryPaymentRefund[];
  reminders: PaymentReminderDto[];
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
  private readonly paymentSessions = new Map<string, MemoryPaymentSession>();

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
    for (const [id, plan] of this.diningPlans.entries()) {
      if (plan.groupId === groupId) this.diningPlans.delete(id);
    }
    for (const [id, order] of this.groupOrders.entries()) {
      if (order.groupId === groupId) this.groupOrders.delete(id);
    }
    for (const [id, ps] of this.paymentSessions.entries()) {
      if (ps.groupId === groupId) this.paymentSessions.delete(id);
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
      return buildEffectiveMemberPreference({
        groupId,
        userId: m.userId,
        role: m.role,
        profile: user.profile,
        custom: stored
          ? {
              ...stored.payload,
              updatedAt: stored.updatedAt
            }
          : null
      });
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

    const currentCtx = await this.getGroupPreferencesContext(groupId);
    const currentMember = currentCtx?.members.find((m) => m.userId === userId);
    if (!currentMember) return null;

    const merged = resolveMergedMemberPreferenceUpdate(currentMember, input);

    this.groupPreferences.set(key, {
      groupId,
      userId,
      payload: {
        ...merged,
        preferredCuisines: [...merged.preferredCuisines],
        dietaryRestrictions: [...merged.dietaryRestrictions],
        foodAllergies: [...merged.foodAllergies],
        preferredFoodCategories: [...merged.preferredFoodCategories],
        dislikedIngredients: [...merged.dislikedIngredients],
        ambiencePreferences: [...merged.ambiencePreferences]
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
    if (session.status === 'OPEN' && isExpired) {
      session.status = 'CLOSED';
      session.closedAt = session.closedAt ?? session.closesAt!;
    }
    if (session.status === 'CLOSED') {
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
    const isExpired = Boolean(
      session.closesAt && new Date(session.closesAt).getTime() <= Date.now()
    );
    session.status = 'CLOSED';
    session.closedAt =
      session.closedAt ?? (isExpired ? session.closesAt! : new Date().toISOString());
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

    const linkedOrder =
      Array.from(this.groupOrders.values())
        .filter((o) => o.diningPlanId === plan.id && o.status !== 'CANCELLED')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;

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
      linkedOrderId: linkedOrder?.id ?? null,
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
      const effectiveBudget = resolveParticipantEffectiveBudgetUsd({
        orderMaxIndividualBudget: order.maxIndividualBudget,
        participantBudgetLimit: p.budgetLimit,
        profileFoodBudget: user?.profile.foodBudget ?? null
      });
      const budgetUtilizationPercent =
        effectiveBudget !== null && effectiveBudget > 0
          ? Math.round((toCents(individualSubtotal) / toCents(effectiveBudget)) * 100)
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
        isOverBudget:
          effectiveBudget !== null && toCents(individualSubtotal) > toCents(effectiveBudget)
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
      diningPlanId: order.diningPlanId,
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
    if (input.diningPlanId) {
      const plan = this.diningPlans.get(input.diningPlanId);
      if (!plan || plan.groupId !== input.groupId) {
        throw new AppError('Dining plan not found.', 404, 'DINING_PLAN_NOT_FOUND');
      }
      const existingOrder = Array.from(this.groupOrders.values()).find(
        (o) => o.diningPlanId === input.diningPlanId && o.status !== 'CANCELLED'
      );
      if (existingOrder) {
        throw new AppError(
          'A group order has already been created for this dining plan.',
          409,
          'DINING_PLAN_ORDER_ALREADY_EXISTS'
        );
      }
    }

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
      diningPlanId: input.diningPlanId ?? null,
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

    if (input.validateBeforeCommit) {
      await input.validateBeforeCommit();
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

    const unitCents = toCents(input.menuItem.price);
    const custCents = input.customizations.reduce(
      (s, c) => s + toCents(c.priceDelta),
      0
    );
    const lineTotalCents = (unitCents + custCents) * input.quantity;
    const unitPrice = unitCents / 100;
    const customizationTotal = custCents / 100;
    const lineTotal = lineTotalCents / 100;

    const currentSubtotalCents = order.cartItems
      .filter((i) => i.participantId === participant!.id)
      .reduce((s, i) => s + toCents(i.lineTotal), 0);

    const user = this.users.get(input.userId);
    const effectiveBudget = resolveParticipantEffectiveBudgetUsd({
      orderMaxIndividualBudget: order.maxIndividualBudget,
      participantBudgetLimit: participant.budgetLimit,
      profileFoodBudget: user?.profile.foodBudget ?? null
    });

    if (
      effectiveBudget !== null &&
      currentSubtotalCents + lineTotalCents > toCents(effectiveBudget)
    ) {
      throw new AppError(
        `Adding this item ($${((currentSubtotalCents + lineTotalCents) / 100).toFixed(2)}) exceeds your individual budget ($${effectiveBudget.toFixed(2)}).`,
        400,
        'BUDGET_EXCEEDED'
      );
    }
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
    const nextCustCents = nextCustomizations.reduce(
      (s, c) => s + toCents(c.priceDelta),
      0
    );
    const nextLineTotalCents =
      (toCents(item.unitPrice) + nextCustCents) * nextQuantity;
    const nextCustTotal = nextCustCents / 100;
    const nextLineTotal = nextLineTotalCents / 100;

    const otherSubtotalCents = order.cartItems
      .filter((i) => i.participantId === item.participantId && i.id !== item.id)
      .reduce((s, i) => s + toCents(i.lineTotal), 0);

    const participant = order.participants.find((p) => p.id === item.participantId);
    const ownerUser = this.users.get(item.userId);
    const effectiveBudget = resolveParticipantEffectiveBudgetUsd({
      orderMaxIndividualBudget: order.maxIndividualBudget,
      participantBudgetLimit: participant?.budgetLimit ?? null,
      profileFoodBudget: ownerUser?.profile.foodBudget ?? null
    });

    if (
      effectiveBudget !== null &&
      otherSubtotalCents + nextLineTotalCents > toCents(effectiveBudget)
    ) {
      throw new AppError(
        `Updated total ($${((otherSubtotalCents + nextLineTotalCents) / 100).toFixed(2)}) exceeds the individual budget ($${effectiveBudget.toFixed(2)}).`,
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

  // ==========================================
  // Part 6: SquadPay Sessions, Allocations, Ledger, Refunds & Reminders
  // ==========================================

  private materializeSinglePaymentExpiration(
    session: MemoryPaymentSession,
    nowIso = new Date().toISOString()
  ): boolean {
    if (!isPaymentSessionExpired(session.status, session.expiresAt)) {
      return false;
    }
    session.status = 'EXPIRED';
    session.updatedAt = nowIso;
    for (const alloc of session.allocations) {
      if (['PENDING', 'FAILED'].includes(alloc.paymentStatus)) {
        alloc.paymentStatus = 'CANCELLED';
        alloc.outstandingCents = 0;
        alloc.updatedAt = nowIso;
      }
    }
    return true;
  }

  private toPaymentSessionDto(session: MemoryPaymentSession): PaymentSessionDto {
    const group = this.groups.get(session.groupId);
    const isExpired = isPaymentSessionExpired(session.status, session.expiresAt);
    const effectiveStatus: PaymentSessionStatus = isExpired ? 'EXPIRED' : session.status;
    const allocations = session.allocations.map((a) => ({
      ...a,
      outstandingCents:
        effectiveStatus === 'CANCELLED' ||
        effectiveStatus === 'EXPIRED' ||
        effectiveStatus === 'REFUNDED'
          ? 0
          : Math.max(0, a.amountOwedCents - a.amountPaidCents),
      lineItems: a.lineItems.map((i) => ({ ...i }))
    }));

    return {
      id: session.id,
      orderId: session.orderId,
      groupId: session.groupId,
      groupName: group?.name ?? session.orderSnapshot.groupName,
      createdByUserId: session.createdByUserId,
      currency: 'USD',
      splitStrategy: session.splitStrategy,
      allocationVersion: session.allocationVersion,
      status: effectiveStatus,
      isDemoMode: true,
      demoNotice: DEMO_PAYMENT_NOTICE,
      providerId: session.providerId,
      totalAmountCents: session.totalAmountCents,
      expiresAt: session.expiresAt,
      isExpired,
      orderSnapshot: structuredClone(session.orderSnapshot),
      allocations,
      attempts: session.attempts.map((a) => ({ ...a })),
      ledgerEntries: session.ledgerEntries.map((l) => ({ ...l })),
      refunds: session.refunds.map(({ idempotencyKey: _ik, ...r }) => ({ ...r })),
      reminders: session.reminders.map((r) => ({ ...r })),
      reconciliation: buildPaymentReconciliation(session.totalAmountCents, allocations),
      createdAt: session.createdAt,
      updatedAt: session.updatedAt
    };
  }

  public async createPaymentSession(
    input: CreatePaymentSessionInput
  ): Promise<PaymentSessionDto> {
    const now = new Date().toISOString();
    for (const existing of this.paymentSessions.values()) {
      if (existing.orderId !== input.orderId) continue;
      this.materializeSinglePaymentExpiration(existing, now);
      if (!['CANCELLED', 'EXPIRED', 'REFUNDED'].includes(existing.status)) {
        throw new AppError(
          'An active or completed payment session already exists for this order.',
          409,
          'PAYMENT_SESSION_ALREADY_EXISTS'
        );
      }
    }
    const sessionId = crypto.randomUUID();
    const allocations: PaymentAllocationDto[] = input.allocations.map((a) => ({
      id: crypto.randomUUID(),
      paymentSessionId: sessionId,
      userId: a.userId,
      fullName: a.fullName,
      avatarUrl: a.avatarUrl,
      role: a.role,
      strategy: a.strategy,
      allocationVersion: a.allocationVersion,
      itemSubtotalCents: a.itemSubtotalCents,
      taxAllocationCents: a.taxAllocationCents,
      deliveryAllocationCents: a.deliveryAllocationCents,
      packagingAllocationCents: a.packagingAllocationCents,
      discountAllocationCents: a.discountAllocationCents,
      amountOwedCents: a.amountOwedCents,
      amountPaidCents: 0,
      amountRefundedCents: 0,
      outstandingCents: a.amountOwedCents,
      paymentStatus: a.paymentStatus,
      lineItems: a.lineItems.map((i) => ({ ...i })),
      createdAt: now,
      updatedAt: now
    }));

    const ledgerEntries: PaymentLedgerEntryDto[] = allocations
      .filter((a) => a.amountOwedCents > 0)
      .map((a) => ({
        id: crypto.randomUUID(),
        paymentSessionId: sessionId,
        userId: a.userId,
        userName: a.fullName,
        paymentAttemptId: null,
        eventType: 'OBLIGATION_CREATED',
        amountCents: a.amountOwedCents,
        currency: 'USD',
        transactionReference: `OBL-V1-${a.userId.slice(0, 6).toUpperCase()}`,
        status: 'RECORDED',
        idempotencyKey: null,
        notes: `Initial ${input.splitStrategy} allocation v1 created`,
        isSimulated: true,
        createdAt: now
      }));

    const session: MemoryPaymentSession = {
      id: sessionId,
      orderId: input.orderId,
      groupId: input.groupId,
      createdByUserId: input.createdByUserId,
      splitStrategy: input.splitStrategy,
      allocationVersion: 1,
      status: input.initialStatus,
      providerId: input.providerId,
      totalAmountCents: input.orderSnapshot.totalCents,
      expiresAt: input.expiresAt,
      orderSnapshot: { ...input.orderSnapshot },
      allocations,
      attempts: [],
      ledgerEntries,
      refunds: [],
      reminders: [],
      createdAt: now,
      updatedAt: now
    };

    this.paymentSessions.set(sessionId, session);
    return this.toPaymentSessionDto(session);
  }

  public async listPaymentSessionsForUser(userId: string): Promise<PaymentSessionDto[]> {
    const userGroupIds = new Set(
      Array.from(this.memberships.values())
        .filter((m) => m.userId === userId)
        .map((m) => m.groupId)
    );
    return Array.from(this.paymentSessions.values())
      .filter((s) => userGroupIds.has(s.groupId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((s) => this.toPaymentSessionDto(s));
  }

  public async listPaymentSessionsForGroup(groupId: string): Promise<PaymentSessionDto[]> {
    return Array.from(this.paymentSessions.values())
      .filter((s) => s.groupId === groupId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((s) => this.toPaymentSessionDto(s));
  }

  public async getPaymentSession(sessionId: string): Promise<PaymentSessionDto | null> {
    const found = this.paymentSessions.get(sessionId);
    return found ? this.toPaymentSessionDto(found) : null;
  }

  public async getPaymentSessionByOrderId(orderId: string): Promise<PaymentSessionDto | null> {
    const all = Array.from(this.paymentSessions.values())
      .filter((s) => s.orderId === orderId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const active =
      all.find(
        (s) =>
          !['CANCELLED', 'EXPIRED', 'REFUNDED'].includes(s.status) &&
          !isPaymentSessionExpired(s.status, s.expiresAt)
      ) ?? all[0];
    return active ? this.toPaymentSessionDto(active) : null;
  }

  public async applyPaymentStrategyAllocations(
    input: ApplyPaymentStrategyInput
  ): Promise<PaymentSessionDto> {
    const session = this.paymentSessions.get(input.sessionId);
    if (!session) {
      throw new AppError('Payment session not found.', 404, 'PAYMENT_SESSION_NOT_FOUND');
    }

    if (!['CREATED', 'ALLOCATED', 'AWAITING_PAYMENT'].includes(session.status)) {
      throw new AppError(
        `Cannot change payment strategy while session status is ${session.status}.`,
        409,
        'STRATEGY_LOCKED_AFTER_PAYMENT'
      );
    }

    if (this.materializeSinglePaymentExpiration(session)) {
      throw new AppError('This payment session has expired.', 409, 'PAYMENT_SESSION_EXPIRED');
    }

    if (session.attempts.some((a) => a.status === 'SUCCEEDED')) {
      throw new AppError(
        'Cannot change split strategy after simulated payments have succeeded.',
        409,
        'STRATEGY_LOCKED_AFTER_PAYMENT'
      );
    }

    const now = new Date().toISOString();
    const nextVersion = session.allocationVersion + 1;
    session.allocationVersion = nextVersion;
    session.splitStrategy = input.splitStrategy;
    session.status = input.openForCheckout ? 'AWAITING_PAYMENT' : 'ALLOCATED';
    session.allocations = input.allocations.map((a) => ({
      id: crypto.randomUUID(),
      paymentSessionId: session.id,
      userId: a.userId,
      fullName: a.fullName,
      avatarUrl: a.avatarUrl,
      role: a.role,
      strategy: a.strategy,
      allocationVersion: nextVersion,
      itemSubtotalCents: a.itemSubtotalCents,
      taxAllocationCents: a.taxAllocationCents,
      deliveryAllocationCents: a.deliveryAllocationCents,
      packagingAllocationCents: a.packagingAllocationCents,
      discountAllocationCents: a.discountAllocationCents,
      amountOwedCents: a.amountOwedCents,
      amountPaidCents: 0,
      amountRefundedCents: 0,
      outstandingCents: a.amountOwedCents,
      paymentStatus: a.paymentStatus,
      lineItems: a.lineItems.map((i) => ({ ...i })),
      createdAt: now,
      updatedAt: now
    }));

    for (const a of session.allocations) {
      if (a.amountOwedCents > 0) {
        session.ledgerEntries.push({
          id: crypto.randomUUID(),
          paymentSessionId: session.id,
          userId: a.userId,
          userName: a.fullName,
          paymentAttemptId: null,
          eventType: 'OBLIGATION_CREATED',
          amountCents: a.amountOwedCents,
          currency: 'USD',
          transactionReference: `OBL-V${nextVersion}-${a.userId.slice(0, 6).toUpperCase()}`,
          status: 'RECORDED',
          idempotencyKey: null,
          notes: `Updated ${input.splitStrategy} allocation v${nextVersion}`,
          isSimulated: true,
          createdAt: now
        });
      }
    }

    session.updatedAt = now;
    return this.toPaymentSessionDto(session);
  }

  public async recordPaymentAttempt(input: RecordPaymentAttemptInput): Promise<{
    session: PaymentSessionDto;
    attempt: PaymentAttemptDto;
    idempotentReplay: boolean;
  }> {
    const session = this.paymentSessions.get(input.sessionId);
    if (!session) {
      throw new AppError('Payment session not found.', 404, 'PAYMENT_SESSION_NOT_FOUND');
    }

    const existingReplay = session.attempts.find(
      (a) => a.userId === input.userId && a.idempotencyKey === input.idempotencyKey
    );
    if (existingReplay) {
      return {
        session: this.toPaymentSessionDto(session),
        attempt: { ...existingReplay },
        idempotentReplay: true
      };
    }

    if (!['ALLOCATED', 'AWAITING_PAYMENT', 'PARTIALLY_PAID'].includes(session.status)) {
      throw new AppError(
        `Cannot initiate payment while session status is ${session.status}.`,
        409,
        'PAYMENT_SESSION_NOT_PAYABLE'
      );
    }

    if (this.materializeSinglePaymentExpiration(session)) {
      throw new AppError('This payment session has expired.', 409, 'PAYMENT_SESSION_EXPIRED');
    }

    const allocation = session.allocations.find((a) => a.userId === input.userId);
    if (!allocation) {
      throw new AppError(
        'No payment allocation exists for this user in the session.',
        404,
        'ALLOCATION_NOT_FOUND'
      );
    }
    if (allocation.amountOwedCents <= 0) {
      throw new AppError(
        'Your payment obligation for this split strategy is $0.00.',
        400,
        'ZERO_PAYMENT_OBLIGATION'
      );
    }
    if (allocation.paymentStatus === 'PAID' || allocation.amountPaidCents >= allocation.amountOwedCents) {
      throw new AppError(
        'Your payment obligation has already been settled in simulation.',
        409,
        'ALREADY_PAID'
      );
    }

    const amountToPay = allocation.amountOwedCents - allocation.amountPaidCents;
    const now = new Date().toISOString();
    const attemptId = crypto.randomUUID();
    const simResult = await input.executeSimulation(amountToPay);

    const attempt: PaymentAttemptDto = {
      id: attemptId,
      paymentSessionId: session.id,
      allocationId: allocation.id,
      userId: input.userId,
      userName: allocation.fullName,
      amountCents: amountToPay,
      currency: 'USD',
      providerId: input.providerId,
      paymentMethodPlaceholder: input.paymentMethodPlaceholder,
      idempotencyKey: input.idempotencyKey,
      transactionReference: simResult.transactionReference,
      status: simResult.status,
      failureReason: simResult.failureReason,
      isSimulated: true,
      createdAt: now,
      completedAt: now
    };
    session.attempts.unshift(attempt);

    session.ledgerEntries.push({
      id: crypto.randomUUID(),
      paymentSessionId: session.id,
      userId: input.userId,
      userName: allocation.fullName,
      paymentAttemptId: attemptId,
      eventType: 'PAYMENT_ATTEMPT_INITIATED',
      amountCents: amountToPay,
      currency: 'USD',
      transactionReference: simResult.transactionReference,
      status: 'INITIATED',
      idempotencyKey: input.idempotencyKey,
      notes: `Simulated ${input.paymentMethodPlaceholder} checkout initiated`,
      isSimulated: true,
      createdAt: now
    });

    if (simResult.status === 'SUCCEEDED') {
      allocation.amountPaidCents = allocation.amountOwedCents;
      allocation.outstandingCents = 0;
      allocation.paymentStatus = 'PAID';
      allocation.updatedAt = now;

      session.ledgerEntries.push({
        id: crypto.randomUUID(),
        paymentSessionId: session.id,
        userId: input.userId,
        userName: allocation.fullName,
        paymentAttemptId: attemptId,
        eventType: 'PAYMENT_SIMULATION_SUCCEEDED',
        amountCents: amountToPay,
        currency: 'USD',
        transactionReference: simResult.transactionReference,
        status: 'SUCCEEDED',
        idempotencyKey: input.idempotencyKey,
        notes: 'Simulated payment succeeded (no real money charged or transferred).',
        isSimulated: true,
        createdAt: now
      });
    } else {
      allocation.paymentStatus = 'FAILED';
      allocation.updatedAt = now;

      session.ledgerEntries.push({
        id: crypto.randomUUID(),
        paymentSessionId: session.id,
        userId: input.userId,
        userName: allocation.fullName,
        paymentAttemptId: attemptId,
        eventType: 'PAYMENT_SIMULATION_FAILED',
        amountCents: amountToPay,
        currency: 'USD',
        transactionReference: simResult.transactionReference,
        status: 'FAILED',
        idempotencyKey: input.idempotencyKey,
        notes: simResult.failureReason ?? 'Simulated payment failed.',
        isSimulated: true,
        createdAt: now
      });
    }

    session.status = derivePaymentSessionStatusAfterRefund(session.allocations);
    session.updatedAt = now;

    return {
      session: this.toPaymentSessionDto(session),
      attempt: { ...attempt },
      idempotentReplay: false
    };
  }

  public async refundPaymentAllocation(
    input: RefundPaymentAllocationInput
  ): Promise<PaymentSessionDto> {
    const session = this.paymentSessions.get(input.sessionId);
    if (!session) {
      throw new AppError('Payment session not found.', 404, 'PAYMENT_SESSION_NOT_FOUND');
    }

    if (input.idempotencyKey) {
      const existingRefund = session.refunds.find(
        (r) => r.userId === input.targetUserId && r.idempotencyKey === input.idempotencyKey
      );
      if (existingRefund) {
        return this.toPaymentSessionDto(session);
      }
    }

    if (['CANCELLED', 'EXPIRED', 'REFUNDED'].includes(session.status)) {
      throw new AppError(
        `Refunds cannot be processed while payment session status is ${session.status}.`,
        409,
        'CANNOT_REFUND_SESSION'
      );
    }

    if (this.materializeSinglePaymentExpiration(session)) {
      throw new AppError('This payment session has expired.', 409, 'PAYMENT_SESSION_EXPIRED');
    }

    const allocation = session.allocations.find((a) => a.userId === input.targetUserId);
    if (!allocation) {
      throw new AppError('Participant allocation not found.', 404, 'ALLOCATION_NOT_FOUND');
    }

    const refundable = allocation.amountPaidCents - allocation.amountRefundedCents;
    if (refundable <= 0) {
      throw new AppError(
        'No refundable simulated balance remains for this participant.',
        400,
        'NO_REFUNDABLE_BALANCE'
      );
    }

    const refundAmount = input.amountCents ?? refundable;
    if (refundAmount <= 0 || refundAmount > refundable) {
      throw new AppError(
        `Refund amount must be between 1 and ${refundable} cents.`,
        400,
        'REFUND_EXCEEDS_PAID'
      );
    }

    const succeededAttempt = session.attempts.find(
      (a) => a.userId === input.targetUserId && a.status === 'SUCCEEDED'
    );
    if (!succeededAttempt) {
      throw new AppError('Original succeeded payment attempt not found.', 404, 'ATTEMPT_NOT_FOUND');
    }

    const simRefund = await input.executeRefund({
      amountCents: refundAmount,
      originalTransactionRef: succeededAttempt.transactionReference
    });
    if (simRefund.status !== 'COMPLETED') {
      throw new AppError(
        simRefund.status === 'FAILED'
          ? 'Simulated refund failed; no refundable balance was altered.'
          : `Unsupported refund status "${String(simRefund.status)}" returned by payment provider.`,
        simRefund.status === 'FAILED' ? 502 : 400,
        'INVALID_REFUND_STATUS'
      );
    }

    const now = new Date().toISOString();

    session.refunds.unshift({
      id: crypto.randomUUID(),
      paymentSessionId: session.id,
      allocationId: allocation.id,
      userId: input.targetUserId,
      userName: allocation.fullName,
      paymentAttemptId: succeededAttempt.id,
      initiatedByUserId: input.initiatedByUserId,
      amountCents: refundAmount,
      currency: 'USD',
      reason: input.reason,
      status: simRefund.status,
      transactionReference: simRefund.transactionReference,
      idempotencyKey: input.idempotencyKey,
      isSimulated: true,
      createdAt: now
    });

    allocation.amountRefundedCents += refundAmount;
    allocation.paymentStatus =
      allocation.amountRefundedCents >= allocation.amountPaidCents
        ? 'REFUNDED'
        : 'PARTIALLY_REFUNDED';
    allocation.updatedAt = now;

    session.ledgerEntries.push({
      id: crypto.randomUUID(),
      paymentSessionId: session.id,
      userId: input.targetUserId,
      userName: allocation.fullName,
      paymentAttemptId: succeededAttempt.id,
      eventType: 'PAYMENT_REFUNDED',
      amountCents: refundAmount,
      currency: 'USD',
      transactionReference: simRefund.transactionReference,
      status: 'REFUNDED',
      idempotencyKey: input.idempotencyKey ?? null,
      notes: `Simulated refund: ${input.reason} (no real bank/UPI transfer).`,
      isSimulated: true,
      createdAt: now
    });

    session.status = derivePaymentSessionStatusAfterRefund(session.allocations);
    session.updatedAt = now;
    return this.toPaymentSessionDto(session);
  }

  public async cancelPaymentSession(
    input: CancelPaymentSessionInput
  ): Promise<PaymentSessionDto> {
    const session = this.paymentSessions.get(input.sessionId);
    if (!session) {
      throw new AppError('Payment session not found.', 404, 'PAYMENT_SESSION_NOT_FOUND');
    }
    if (NON_EXPIRABLE_PAYMENT_STATUSES.includes(session.status)) {
      throw new AppError(
        `Cannot cancel payment session in ${session.status} state.`,
        409,
        'CANNOT_CANCEL_SESSION'
      );
    }
    if (this.materializeSinglePaymentExpiration(session)) {
      throw new AppError('This payment session has expired.', 409, 'PAYMENT_SESSION_EXPIRED');
    }

    const now = new Date().toISOString();
    const pendingSimRefunds: Array<{
      allocation: PaymentAllocationDto;
      attempt: PaymentAttemptDto;
      refundable: number;
      transactionReference: string;
      status: 'COMPLETED';
    }> = [];

    for (const allocation of session.allocations) {
      const refundable = allocation.amountPaidCents - allocation.amountRefundedCents;
      if (refundable > 0) {
        const attempt = session.attempts.find(
          (a) => a.userId === allocation.userId && a.status === 'SUCCEEDED'
        );
        if (attempt) {
          const simRefund = await input.executeRefund({
            userId: allocation.userId,
            amountCents: refundable,
            originalTransactionRef: attempt.transactionReference
          });
          if (simRefund.status !== 'COMPLETED') {
            throw new AppError(
              simRefund.status === 'FAILED'
                ? 'Simulated cancellation refund failed; session remains active.'
                : `Unsupported refund status "${String(simRefund.status)}" returned by payment provider.`,
              simRefund.status === 'FAILED' ? 502 : 400,
              'INVALID_REFUND_STATUS'
            );
          }
          pendingSimRefunds.push({
            allocation,
            attempt,
            refundable,
            transactionReference: simRefund.transactionReference,
            status: 'COMPLETED'
          });
        }
      }
    }

    for (const r of pendingSimRefunds) {
      session.refunds.unshift({
        id: crypto.randomUUID(),
        paymentSessionId: session.id,
        allocationId: r.allocation.id,
        userId: r.allocation.userId,
        userName: r.allocation.fullName,
        paymentAttemptId: r.attempt.id,
        initiatedByUserId: input.actorUserId,
        amountCents: r.refundable,
        currency: 'USD',
        reason: input.reason || 'Session cancelled after partial payment',
        status: r.status,
        transactionReference: r.transactionReference,
        isSimulated: true,
        createdAt: now
      });
      r.allocation.amountRefundedCents += r.refundable;
      r.allocation.paymentStatus = 'REFUNDED';
      r.allocation.updatedAt = now;
      session.ledgerEntries.push({
        id: crypto.randomUUID(),
        paymentSessionId: session.id,
        userId: r.allocation.userId,
        userName: r.allocation.fullName,
        paymentAttemptId: r.attempt.id,
        eventType: 'PAYMENT_REFUNDED',
        amountCents: r.refundable,
        currency: 'USD',
        transactionReference: r.transactionReference,
        status: 'REFUNDED',
        idempotencyKey: null,
        notes: `Auto-refund on session cancellation: ${input.reason}`,
        isSimulated: true,
        createdAt: now
      });
    }

    for (const allocation of session.allocations) {
      if (['PENDING', 'FAILED'].includes(allocation.paymentStatus)) {
        allocation.paymentStatus = 'CANCELLED';
        allocation.outstandingCents = 0;
        allocation.updatedAt = now;
        session.ledgerEntries.push({
          id: crypto.randomUUID(),
          paymentSessionId: session.id,
          userId: allocation.userId,
          userName: allocation.fullName,
          paymentAttemptId: null,
          eventType: 'PAYMENT_CANCELLED',
          amountCents: allocation.amountOwedCents,
          currency: 'USD',
          transactionReference: `CAN-${session.id.slice(0, 6).toUpperCase()}`,
          status: 'CANCELLED',
          idempotencyKey: null,
          notes: input.reason || 'Payment session cancelled by host',
          isSimulated: true,
          createdAt: now
        });
      }
    }

    session.status = 'CANCELLED';
    session.updatedAt = now;
    return this.toPaymentSessionDto(session);
  }

  public async createPaymentReminder(
    input: CreatePaymentReminderInput
  ): Promise<PaymentReminderDto> {
    const session = this.paymentSessions.get(input.sessionId);
    if (!session) {
      throw new AppError('Payment session not found.', 404, 'PAYMENT_SESSION_NOT_FOUND');
    }
    if (NON_EXPIRABLE_PAYMENT_STATUSES.includes(session.status)) {
      throw new AppError(
        `Reminders cannot be sent while session is ${session.status}.`,
        409,
        'SESSION_NOT_AWAITING_PAYMENT'
      );
    }
    if (this.materializeSinglePaymentExpiration(session)) {
      throw new AppError('This payment session has expired.', 409, 'PAYMENT_SESSION_EXPIRED');
    }

    const allocation = session.allocations.find((a) => a.userId === input.targetUserId);
    if (!allocation) {
      throw new AppError('Participant allocation not found.', 404, 'ALLOCATION_NOT_FOUND');
    }

    const outstanding = Math.max(0, allocation.amountOwedCents - allocation.amountPaidCents);
    if (outstanding <= 0) {
      throw new AppError(
        'Participant has no outstanding balance to remind.',
        400,
        'NO_OUTSTANDING_OBLIGATION'
      );
    }

    const recent = session.reminders.find(
      (r) =>
        r.targetUserId === input.targetUserId &&
        Date.now() - new Date(r.createdAt).getTime() < 60_000
    );
    if (recent) {
      throw new AppError(
        'A reminder was already sent to this participant within the last 60 seconds.',
        429,
        'REMINDER_COOLDOWN_ACTIVE'
      );
    }

    const sender = this.users.get(input.sentByUserId);
    const reminder: PaymentReminderDto = {
      id: crypto.randomUUID(),
      paymentSessionId: session.id,
      targetUserId: input.targetUserId,
      targetUserName: allocation.fullName,
      sentByUserId: input.sentByUserId,
      sentByUserName: sender?.profile.fullName ?? 'Host',
      outstandingCents: outstanding,
      message: input.message,
      channel: 'IN_APP_ONLY',
      createdAt: new Date().toISOString()
    };

    session.reminders.unshift(reminder);
    return reminder;
  }

  public async materializeExpiredSessions(): Promise<{
    expiredPaymentSessions: number;
    closedVotingSessions: number;
  }> {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    let expiredPaymentSessions = 0;
    let closedVotingSessions = 0;

    for (const ps of this.paymentSessions.values()) {
      if (this.materializeSinglePaymentExpiration(ps, nowIso)) {
        expiredPaymentSessions += 1;
      }
    }

    for (const vs of this.votingSessions.values()) {
      if (vs.status === 'OPEN' && vs.closesAt && new Date(vs.closesAt).getTime() <= nowMs) {
        vs.status = 'CLOSED';
        vs.closedAt = vs.closedAt ?? vs.closesAt;
        closedVotingSessions += 1;
      }
    }

    return { expiredPaymentSessions, closedVotingSessions };
  }
}
