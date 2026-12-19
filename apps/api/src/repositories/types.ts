import type {
  AuthUserDto,
  CreateVotingOptionInput,
  DeliveryTrackingStage,
  DietaryStyle,
  DiningCostEstimateDto,
  DiningHandoffStatus,
  DiningPlanDto,
  DiningPlanStatus,
  DiningShortlistItemDto,
  DiningVotingOutcome,
  GroupDetailDto,
  GroupInvitationDto,
  GroupOrderDto,
  GroupOrderStatus,
  GroupPreferenceSummaryDto,
  GroupRole,
  GroupSummaryDto,
  InvitationPreviewDto,
  MemberGroupPreferenceDto,
  MenuCategoryDto,
  MenuItemCustomizationDto,
  MenuItemDto,
  OrderFulfillmentType,
  PaymentAllocationDto,
  PaymentAttemptDto,
  PaymentMethodPlaceholder,
  PaymentOrderSnapshotDto,
  PaymentReconciliationDto,
  PaymentReminderDto,
  PaymentSessionDto,
  PaymentSessionStatus,
  PaymentSplitStrategy,
  RecommendationEcosystem,
  RecommendationGenerationMode,
  RecommendationItemDto,
  RecommendationSessionDto,
  RestaurantDto,
  RestaurantProviderMetaDto,
  UpdateDiningPlanPayload,
  UpdateGroupOrderPayload,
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

export interface CreateDiningPlanInput {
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
}

export interface SaveDiningShortlistItemInput {
  restaurantId: string;
  rank: number;
  restaurant: RestaurantDto;
  costEstimate: DiningCostEstimateDto;
  overallCompatibilityScore: number;
  fairnessScore: number;
  budgetCompatibilityScore: number;
  dietaryCompatibilityScore: number;
  preferenceCompatibilityScore: number;
  membersSatisfiedCount: number;
  totalMembersEvaluated: number;
  reasons: string[];
  compromises: string[];
  excludedAllergens: string[];
  hardConstraintsPassed: boolean;
}

export interface SaveDiningShortlistInput {
  groupId: string;
  planId: string;
  recommendationSessionId: string | null;
  effectiveBudgetCapPerPerson: number;
  aiMode: RecommendationGenerationMode;
  aiProviderLabel: string;
  aiFallbackReason: string | null;
  providerMeta: RestaurantProviderMetaDto;
  items: SaveDiningShortlistItemInput[];
  viewerUserId: string;
}

export interface LinkDiningVotingSessionInput {
  groupId: string;
  planId: string;
  votingSessionId: string;
  optionLinks: Array<{ shortlistItemId: string; votingOptionId: string }>;
  viewerUserId: string;
}

export interface RecordDiningHandoffInput {
  groupId: string;
  planId: string;
  handoffStatus: DiningHandoffStatus;
  externalUrl: string | null;
  notes: string;
  viewerUserId: string;
}

export interface CreateGroupOrderInput {
  groupId: string;
  createdByUserId: string;
  restaurantId: string;
  diningPlanId?: string | null;
  restaurant: RestaurantDto;
  title: string;
  orderDeadline: string;
  fulfillmentType: OrderFulfillmentType;
  deliveryAddress: string;
  maxIndividualBudget: number | null;
  instructions: string;
  openImmediately: boolean;
}

export interface TransitionGroupOrderStatusInput {
  orderId: string;
  toStatus: GroupOrderStatus;
  actorUserId: string;
  reason: string;
  validateBeforeCommit?: () => Promise<void>;
  initialTrackingEvent?: {
    stage: DeliveryTrackingStage;
    title: string;
    description: string;
    isDemoTracking: boolean;
    providerTrackingRef: string | null;
  };
}

export interface AddOrderCartItemInput {
  orderId: string;
  userId: string;
  menuItem: MenuItemDto;
  customizations: MenuItemCustomizationDto[];
  quantity: number;
  specialInstructions: string;
}

export interface UpdateOrderCartItemInput {
  orderId: string;
  cartItemId: string;
  actorUserId: string;
  isHost: boolean;
  quantity?: number;
  customizations?: MenuItemCustomizationDto[];
  specialInstructions?: string;
}

export interface RemoveOrderCartItemInput {
  orderId: string;
  cartItemId: string;
  actorUserId: string;
  isHost: boolean;
}

import type { ComputedAllocationLine } from '../engine/paymentAllocation.js';

export interface AddDeliveryTrackingEventInput {
  orderId: string;
  stage: DeliveryTrackingStage;
  title: string;
  description: string;
  isDemoTracking: boolean;
  providerTrackingRef: string | null;
  markOrderCompleted?: boolean;
  actorUserId: string;
}

export interface CreatePaymentSessionInput {
  orderId: string;
  groupId: string;
  createdByUserId: string;
  splitStrategy: PaymentSplitStrategy;
  providerId: string;
  orderSnapshot: PaymentOrderSnapshotDto;
  allocations: ComputedAllocationLine[];
  expiresAt: string | null;
  initialStatus: PaymentSessionStatus;
}

export interface ApplyPaymentStrategyInput {
  sessionId: string;
  splitStrategy: PaymentSplitStrategy;
  allocations: ComputedAllocationLine[];
  openForCheckout: boolean;
  actorUserId: string;
}

export interface RecordPaymentAttemptInput {
  sessionId: string;
  userId: string;
  idempotencyKey: string;
  paymentMethodPlaceholder: PaymentMethodPlaceholder;
  providerId: string;
  executeSimulation: (amountCents: number) => Promise<{
    status: 'SUCCEEDED' | 'FAILED';
    transactionReference: string;
    failureReason: string | null;
    providerPayload: Record<string, unknown>;
  }>;
}

export interface RefundPaymentAllocationInput {
  sessionId: string;
  targetUserId: string;
  initiatedByUserId: string;
  amountCents?: number;
  reason: string;
  idempotencyKey?: string;
  executeRefund: (params: {
    amountCents: number;
    originalTransactionRef: string;
  }) => Promise<{
    status: 'COMPLETED' | 'FAILED';
    transactionReference: string;
    providerPayload: Record<string, unknown>;
  }>;
}

export interface CancelPaymentSessionInput {
  sessionId: string;
  actorUserId: string;
  reason: string;
  executeRefund: (params: {
    userId: string;
    amountCents: number;
    originalTransactionRef: string;
  }) => Promise<{
    status: 'COMPLETED' | 'FAILED';
    transactionReference: string;
    providerPayload: Record<string, unknown>;
  }>;
}

export interface CreatePaymentReminderInput {
  sessionId: string;
  targetUserId: string;
  sentByUserId: string;
  message: string;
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

  // Part 4: SquadDine Restaurant Cache, Dining Plans & Shortlists
  upsertCachedRestaurants(restaurants: RestaurantDto[]): Promise<void>;
  getCachedRestaurantById(restaurantId: string): Promise<RestaurantDto | null>;

  createDiningPlan(input: CreateDiningPlanInput): Promise<DiningPlanDto>;
  listDiningPlansForGroup(groupId: string, viewerUserId: string): Promise<DiningPlanDto[]>;
  listDiningPlansForUser(userId: string): Promise<DiningPlanDto[]>;
  getDiningPlan(
    groupId: string,
    planId: string,
    viewerUserId: string
  ): Promise<DiningPlanDto | null>;
  updateDiningPlan(
    groupId: string,
    planId: string,
    input: UpdateDiningPlanPayload,
    viewerUserId: string
  ): Promise<DiningPlanDto | null>;
  saveDiningShortlist(input: SaveDiningShortlistInput): Promise<DiningPlanDto | null>;
  linkDiningVotingSession(input: LinkDiningVotingSessionInput): Promise<DiningPlanDto | null>;
  selectDiningPlanWinner(
    groupId: string,
    planId: string,
    shortlistItemId: string,
    viewerUserId: string
  ): Promise<DiningPlanDto | null>;
  recordDiningPlanHandoff(input: RecordDiningHandoffInput): Promise<DiningPlanDto | null>;

  // Part 5: SquadOrder Menus, Group Orders, Carts, Costs & Tracking
  upsertRestaurantMenu(restaurantId: string, categories: MenuCategoryDto[]): Promise<void>;
  createGroupOrder(input: CreateGroupOrderInput): Promise<GroupOrderDto>;
  listGroupOrdersForUser(userId: string): Promise<GroupOrderDto[]>;
  listGroupOrdersForGroup(groupId: string): Promise<GroupOrderDto[]>;
  getGroupOrder(orderId: string): Promise<GroupOrderDto | null>;
  updateGroupOrder(orderId: string, input: UpdateGroupOrderPayload): Promise<GroupOrderDto | null>;
  joinGroupOrder(orderId: string, userId: string, budgetLimit: number | null): Promise<GroupOrderDto>;
  transitionGroupOrderStatus(input: TransitionGroupOrderStatusInput): Promise<GroupOrderDto>;
  addOrderCartItem(input: AddOrderCartItemInput): Promise<GroupOrderDto>;
  updateOrderCartItem(input: UpdateOrderCartItemInput): Promise<GroupOrderDto>;
  removeOrderCartItem(input: RemoveOrderCartItemInput): Promise<GroupOrderDto>;
  addDeliveryTrackingEvent(input: AddDeliveryTrackingEventInput): Promise<GroupOrderDto>;

  // Part 6: SquadPay Sessions, Allocations, Ledger, Refunds & Reminders
  createPaymentSession(input: CreatePaymentSessionInput): Promise<PaymentSessionDto>;
  listPaymentSessionsForUser(userId: string): Promise<PaymentSessionDto[]>;
  listPaymentSessionsForGroup(groupId: string): Promise<PaymentSessionDto[]>;
  getPaymentSession(sessionId: string): Promise<PaymentSessionDto | null>;
  getPaymentSessionByOrderId(orderId: string): Promise<PaymentSessionDto | null>;
  applyPaymentStrategyAllocations(input: ApplyPaymentStrategyInput): Promise<PaymentSessionDto>;
  recordPaymentAttempt(input: RecordPaymentAttemptInput): Promise<{
    session: PaymentSessionDto;
    attempt: PaymentAttemptDto;
    idempotentReplay: boolean;
  }>;
  refundPaymentAllocation(input: RefundPaymentAllocationInput): Promise<PaymentSessionDto>;
  cancelPaymentSession(input: CancelPaymentSessionInput): Promise<PaymentSessionDto>;
  createPaymentReminder(input: CreatePaymentReminderInput): Promise<PaymentReminderDto>;
  materializeExpiredSessions(): Promise<{
    expiredPaymentSessions: number;
    closedVotingSessions: number;
  }>;
}

export const NON_EXPIRABLE_PAYMENT_STATUSES: ReadonlyArray<PaymentSessionStatus> = [
  'PAID',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
  'CANCELLED',
  'EXPIRED'
];

export function isPaymentSessionExpired(
  status: PaymentSessionStatus,
  expiresAtIso: string | null,
  nowMs = Date.now()
): boolean {
  if (NON_EXPIRABLE_PAYMENT_STATUSES.includes(status)) {
    return false;
  }
  return Boolean(expiresAtIso && new Date(expiresAtIso).getTime() <= nowMs);
}

export function derivePaymentSessionStatusAfterRefund(
  allocations: ReadonlyArray<{
    amountOwedCents: number;
    amountPaidCents: number;
    amountRefundedCents: number;
  }>
): PaymentSessionStatus {
  const payable = allocations.filter((a) => a.amountOwedCents > 0);
  const unpaidCount = payable.filter(
    (a) => a.amountPaidCents < a.amountOwedCents
  ).length;
  const totalPaid = allocations.reduce((sum, a) => sum + a.amountPaidCents, 0);
  const totalRefunded = allocations.reduce((sum, a) => sum + a.amountRefundedCents, 0);
  const netCollected = Math.max(0, totalPaid - totalRefunded);

  if (unpaidCount === 0 && payable.length > 0) {
    if (totalRefunded === 0) return 'PAID';
    if (netCollected === 0) return 'REFUNDED';
    return 'PARTIALLY_REFUNDED';
  }

  return netCollected > 0 ? 'PARTIALLY_PAID' : 'AWAITING_PAYMENT';
}

export function buildPaymentReconciliation(
  orderTotalCents: number,
  allocations: PaymentAllocationDto[]
): PaymentReconciliationDto {
  const allocatedTotalCents = allocations.reduce((s, a) => s + a.amountOwedCents, 0);
  const totalCollectedSimulatedCents = allocations.reduce(
    (s, a) => s + a.amountPaidCents,
    0
  );
  const totalRefundedSimulatedCents = allocations.reduce(
    (s, a) => s + a.amountRefundedCents,
    0
  );
  const netSimulatedCollectedCents = Math.max(
    0,
    totalCollectedSimulatedCents - totalRefundedSimulatedCents
  );
  const totalOutstandingCents = allocations.reduce((s, a) => s + a.outstandingCents, 0);
  const paidParticipantsCount = allocations.filter(
    (a) => a.amountOwedCents > 0 && a.paymentStatus === 'PAID'
  ).length;
  const pendingParticipantsCount = allocations.filter(
    (a) => a.outstandingCents > 0
  ).length;

  return {
    orderTotalCents,
    allocatedTotalCents,
    isAllocationReconciled: allocatedTotalCents === orderTotalCents,
    totalCollectedSimulatedCents,
    totalRefundedSimulatedCents,
    netSimulatedCollectedCents,
    totalOutstandingCents,
    paidParticipantsCount,
    pendingParticipantsCount,
    isDemoMode: true
  };
}

export const VALID_ORDER_TRANSITIONS: Record<GroupOrderStatus, readonly GroupOrderStatus[]> = {
  DRAFT: ['OPEN', 'CANCELLED'],
  OPEN: ['LOCKED', 'CANCELLED'],
  LOCKED: ['PLACED', 'CANCELLED'],
  PLACED: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: []
};

export function deriveDiningVotingState(params: {
  shortlist: DiningShortlistItemDto[];
  votingSession: VotingSessionDto | null;
  selectedShortlistItemId: string | null;
  status: DiningPlanStatus;
}): {
  status: DiningPlanStatus;
  selectedShortlistItemId: string | null;
  selectedItem: DiningShortlistItemDto | null;
  votingOutcome: DiningVotingOutcome;
  tiedShortlistItemIds: string[];
} {
  const { shortlist, votingSession } = params;
  let { selectedShortlistItemId, status } = params;

  const existingSelected = selectedShortlistItemId
    ? shortlist.find((item) => item.id === selectedShortlistItemId) ?? null
    : null;

  if (existingSelected) {
    return {
      status: status === 'HANDOFF_INITIATED' ? 'HANDOFF_INITIATED' : 'RESTAURANT_SELECTED',
      selectedShortlistItemId: existingSelected.id,
      selectedItem: existingSelected,
      votingOutcome: 'WINNER_SELECTED',
      tiedShortlistItemIds: []
    };
  }

  if (!votingSession) {
    return {
      status,
      selectedShortlistItemId: null,
      selectedItem: null,
      votingOutcome: 'NONE',
      tiedShortlistItemIds: []
    };
  }

  if (votingSession.status === 'OPEN') {
    return {
      status: status === 'DRAFT' ? 'VOTING' : status,
      selectedShortlistItemId: null,
      selectedItem: null,
      votingOutcome: 'IN_PROGRESS',
      tiedShortlistItemIds: []
    };
  }

  if (votingSession.totalVotes === 0) {
    return {
      status,
      selectedShortlistItemId: null,
      selectedItem: null,
      votingOutcome: 'NO_VOTES',
      tiedShortlistItemIds: []
    };
  }

  if (votingSession.winningOptionIds.length > 1) {
    const winSet = new Set(votingSession.winningOptionIds);
    const tiedIds = shortlist
      .filter((item) => item.votingOptionId && winSet.has(item.votingOptionId))
      .map((item) => item.id);

    return {
      status,
      selectedShortlistItemId: null,
      selectedItem: null,
      votingOutcome: 'TIE',
      tiedShortlistItemIds: tiedIds
    };
  }

  if (votingSession.winningOptionIds.length === 1) {
    const winOptId = votingSession.winningOptionIds[0];
    const matched = shortlist.find((item) => item.votingOptionId === winOptId) ?? null;
    if (matched) {
      selectedShortlistItemId = matched.id;
      status = status === 'HANDOFF_INITIATED' ? 'HANDOFF_INITIATED' : 'RESTAURANT_SELECTED';
      return {
        status,
        selectedShortlistItemId,
        selectedItem: matched,
        votingOutcome: 'WINNER_SELECTED',
        tiedShortlistItemIds: []
      };
    }
  }

  return {
    status,
    selectedShortlistItemId: null,
    selectedItem: null,
    votingOutcome: 'NONE',
    tiedShortlistItemIds: []
  };
}

export function inferDietaryStyleFromProfile(dietaryPreferences: string[]): DietaryStyle {
  const lower = dietaryPreferences.map((d) => d.trim().toLowerCase());
  if (lower.includes('vegan')) return 'vegan';
  if (lower.includes('vegetarian')) return 'vegetarian';
  if (lower.includes('eggetarian')) return 'eggetarian';
  if (lower.includes('pescatarian')) return 'pescatarian';
  return 'omnivore';
}
