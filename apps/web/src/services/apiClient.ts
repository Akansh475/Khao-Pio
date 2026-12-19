import type {
  AddOrderCartItemPayload,
  ApiResponse,
  AuthSessionDto,
  CastVotePayload,
  CreateDiningPlanPayload,
  CreateGroupOrderPayload,
  CreateGroupPayload,
  CreateInvitationPayload,
  CreateOrderFromDiningPlanPayload,
  CreatePaymentRefundPayload,
  CreatePaymentReminderPayload,
  CreatePaymentSessionPayload,
  CreateVotingSessionPayload,
  DeliveryTrackingEventDto,
  DiningCostEstimateDto,
  DiningPlanDto,
  GenerateDiningShortlistPayload,
  GenerateRecommendationsPayload,
  GroupDetailDto,
  GroupInvitationDto,
  GroupOrderDto,
  GroupOrderStatus,
  GroupPreferenceSummaryDto,
  GroupSummaryDto,
  HealthCheckData,
  InvitationPreviewDto,
  JoinGroupPayload,
  LoginPayload,
  MemberGroupPreferenceDto,
  MenuItemDto,
  MenuSearchParams,
  OrderAiRecommendationResultDto,
  OrderCostBreakdownDto,
  OrderFulfillmentType,
  OrderParticipantSummaryDto,
  OrderStatusHistoryDto,
  PaymentAllocationDto,
  PaymentAttemptDto,
  PaymentLedgerEntryDto,
  PaymentReconciliationDto,
  PaymentRefundDto,
  PaymentReminderDto,
  PaymentSessionDto,
  PaymentSplitStrategy,
  PlatformMetaData,
  RecommendationSessionDto,
  RecordDiningHandoffPayload,
  RegisterPayload,
  RestaurantDto,
  RestaurantMenuDto,
  RestaurantProviderMetaDto,
  RestaurantSearchParams,
  RestaurantSearchResultDto,
  SelectDiningWinnerPayload,
  SelectPaymentStrategyPayload,
  SimulateCheckoutPayload,
  StartDiningVotePayload,
  UpdateDiningPlanPayload,
  UpdateGroupOrderPayload,
  UpdateGroupPayload,
  UpdateMemberPreferencePayload,
  UpdateOrderCartItemPayload,
  UpdateProfilePayload,
  VotingSessionDto
} from '@squadchoice/shared';
import { webEnv } from '../config/env';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, status: number, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

type UnauthorizedHandler = () => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

const AUTH_EXEMPT_401_PATHS = new Set([
  '/auth/me',
  '/auth/login',
  '/auth/register',
  '/auth/logout'
]);

const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;

async function fetchJson<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const baseUrl = webEnv.apiBaseUrl.replace(/\/$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  const headers: Record<string, string> = {
    Accept: 'application/json'
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const controller = new AbortController();
  const callerSignal = options.signal;
  if (callerSignal?.aborted) {
    controller.abort(callerSignal.reason);
  }
  const onCallerAbort = () => controller.abort(callerSignal?.reason);
  callerSignal?.addEventListener('abort', onCallerAbort, { once: true });

  const timeoutId = setTimeout(() => {
    controller.abort(new DOMException('Request timed out', 'TimeoutError'));
  }, DEFAULT_REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${normalizedPath}`, {
      method: options.method ?? 'GET',
      headers,
      credentials: 'include',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeoutId);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }

  let payload: ApiResponse<T> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload || !payload.success || payload.data === null) {
    if (response.status === 401 && !AUTH_EXEMPT_401_PATHS.has(normalizedPath)) {
      unauthorizedHandler?.();
    }
    const message =
      payload?.error?.message || `API request failed with status ${response.status}`;
    const code = payload?.error?.code || 'API_ERROR';
    throw new ApiClientError(message, response.status, code, payload?.error?.details);
  }

  return payload.data;
}

export const apiClient = {
  getHealth(signal?: AbortSignal): Promise<HealthCheckData> {
    return fetchJson<HealthCheckData>('/health', { signal });
  },
  getMeta(signal?: AbortSignal): Promise<PlatformMetaData> {
    return fetchJson<PlatformMetaData>('/meta', { signal });
  },
  auth: {
    register(payload: RegisterPayload): Promise<AuthSessionDto> {
      return fetchJson<AuthSessionDto>('/auth/register', { method: 'POST', body: payload });
    },
    login(payload: LoginPayload): Promise<AuthSessionDto> {
      return fetchJson<AuthSessionDto>('/auth/login', { method: 'POST', body: payload });
    },
    logout(): Promise<{ loggedOut: boolean }> {
      return fetchJson<{ loggedOut: boolean }>('/auth/logout', { method: 'POST' });
    },
    me(signal?: AbortSignal): Promise<AuthSessionDto> {
      return fetchJson<AuthSessionDto>('/auth/me', { signal });
    }
  },
  users: {
    getMe(signal?: AbortSignal): Promise<AuthSessionDto> {
      return fetchJson<AuthSessionDto>('/users/me', { signal });
    },
    updateMe(payload: UpdateProfilePayload): Promise<AuthSessionDto> {
      return fetchJson<AuthSessionDto>('/users/me', { method: 'PATCH', body: payload });
    }
  },
  groups: {
    list(signal?: AbortSignal): Promise<{ groups: GroupSummaryDto[] }> {
      return fetchJson<{ groups: GroupSummaryDto[] }>('/groups', { signal });
    },
    getDetail(groupId: string, signal?: AbortSignal): Promise<{ group: GroupDetailDto }> {
      return fetchJson<{ group: GroupDetailDto }>(`/groups/${groupId}`, { signal });
    },
    create(payload: CreateGroupPayload): Promise<{ group: GroupDetailDto }> {
      return fetchJson<{ group: GroupDetailDto }>('/groups', { method: 'POST', body: payload });
    },
    update(groupId: string, payload: UpdateGroupPayload): Promise<{ group: GroupDetailDto }> {
      return fetchJson<{ group: GroupDetailDto }>(`/groups/${groupId}`, {
        method: 'PATCH',
        body: payload
      });
    },
    delete(groupId: string): Promise<{ deleted: boolean }> {
      return fetchJson<{ deleted: boolean }>(`/groups/${groupId}`, { method: 'DELETE' });
    },
    join(payload: JoinGroupPayload): Promise<{ group: GroupDetailDto }> {
      return fetchJson<{ group: GroupDetailDto }>('/groups/join', {
        method: 'POST',
        body: payload
      });
    },
    leave(groupId: string): Promise<{ left: boolean; groupDeleted: boolean }> {
      return fetchJson<{ left: boolean; groupDeleted: boolean }>(`/groups/${groupId}/leave`, {
        method: 'POST'
      });
    },
    removeMember(groupId: string, memberUserId: string): Promise<{ group: GroupDetailDto }> {
      return fetchJson<{ group: GroupDetailDto }>(
        `/groups/${groupId}/members/${memberUserId}`,
        { method: 'DELETE' }
      );
    },
    createInvitation(
      groupId: string,
      payload: CreateInvitationPayload = {}
    ): Promise<{ invitation: GroupInvitationDto }> {
      return fetchJson<{ invitation: GroupInvitationDto }>(
        `/groups/${groupId}/invitations`,
        { method: 'POST', body: payload }
      );
    },
    revokeInvitation(
      groupId: string,
      invitationId: string
    ): Promise<{ invitation: GroupInvitationDto }> {
      return fetchJson<{ invitation: GroupInvitationDto }>(
        `/groups/${groupId}/invitations/${invitationId}/revoke`,
        { method: 'PATCH' }
      );
    }
  },
  invitations: {
    preview(code: string, signal?: AbortSignal): Promise<{ invitation: InvitationPreviewDto }> {
      return fetchJson<{ invitation: InvitationPreviewDto }>(
        `/invitations/${encodeURIComponent(code)}`,
        { signal }
      );
    }
  },
  squadAi: {
    getPreferences(
      groupId: string,
      signal?: AbortSignal
    ): Promise<{ summary: GroupPreferenceSummaryDto }> {
      return fetchJson<{ summary: GroupPreferenceSummaryDto }>(
        `/groups/${groupId}/preferences`,
        { signal }
      );
    },
    updateMyPreferences(
      groupId: string,
      payload: UpdateMemberPreferencePayload
    ): Promise<{
      preference: MemberGroupPreferenceDto;
      summary: GroupPreferenceSummaryDto;
    }> {
      return fetchJson<{
        preference: MemberGroupPreferenceDto;
        summary: GroupPreferenceSummaryDto;
      }>(`/groups/${groupId}/preferences/me`, {
        method: 'PUT',
        body: payload
      });
    },
    listRecommendations(
      groupId: string,
      signal?: AbortSignal
    ): Promise<{ sessions: RecommendationSessionDto[] }> {
      return fetchJson<{ sessions: RecommendationSessionDto[] }>(
        `/groups/${groupId}/recommendations`,
        { signal }
      );
    },
    generateRecommendations(
      groupId: string,
      payload: GenerateRecommendationsPayload = {}
    ): Promise<{ session: RecommendationSessionDto }> {
      return fetchJson<{ session: RecommendationSessionDto }>(
        `/groups/${groupId}/recommendations`,
        { method: 'POST', body: payload }
      );
    },
    getRecommendationSession(
      groupId: string,
      sessionId: string,
      signal?: AbortSignal
    ): Promise<{ session: RecommendationSessionDto }> {
      return fetchJson<{ session: RecommendationSessionDto }>(
        `/groups/${groupId}/recommendations/${sessionId}`,
        { signal }
      );
    }
  },
  voting: {
    list(
      groupId: string,
      signal?: AbortSignal
    ): Promise<{ sessions: VotingSessionDto[] }> {
      return fetchJson<{ sessions: VotingSessionDto[] }>(`/groups/${groupId}/voting`, {
        signal
      });
    },
    create(
      groupId: string,
      payload: CreateVotingSessionPayload
    ): Promise<{ session: VotingSessionDto }> {
      return fetchJson<{ session: VotingSessionDto }>(`/groups/${groupId}/voting`, {
        method: 'POST',
        body: payload
      });
    },
    getSession(
      groupId: string,
      votingSessionId: string,
      signal?: AbortSignal
    ): Promise<{ session: VotingSessionDto }> {
      return fetchJson<{ session: VotingSessionDto }>(
        `/groups/${groupId}/voting/${votingSessionId}`,
        { signal }
      );
    },
    castVote(
      groupId: string,
      votingSessionId: string,
      payload: CastVotePayload
    ): Promise<{ session: VotingSessionDto }> {
      return fetchJson<{ session: VotingSessionDto }>(
        `/groups/${groupId}/voting/${votingSessionId}/vote`,
        { method: 'POST', body: payload }
      );
    },
    close(
      groupId: string,
      votingSessionId: string
    ): Promise<{ session: VotingSessionDto }> {
      return fetchJson<{ session: VotingSessionDto }>(
        `/groups/${groupId}/voting/${votingSessionId}/close`,
        { method: 'POST' }
      );
    }
  },
  dine: {
    searchRestaurants(
      params: RestaurantSearchParams = {},
      signal?: AbortSignal
    ): Promise<RestaurantSearchResultDto> {
      const sp = new URLSearchParams();
      if (params.query) sp.set('query', params.query);
      if (params.locationArea) sp.set('locationArea', params.locationArea);
      if (params.cuisine) sp.set('cuisine', params.cuisine);
      if (params.maxBudgetPerPerson !== undefined) {
        sp.set('maxBudgetPerPerson', String(params.maxBudgetPerPerson));
      }
      if (params.minRating !== undefined) sp.set('minRating', String(params.minRating));
      if (params.maxDistanceKm !== undefined) {
        sp.set('maxDistanceKm', String(params.maxDistanceKm));
      }
      if (params.dietaryStyle) sp.set('dietaryStyle', params.dietaryStyle);
      if (params.vegetarianFriendlyOnly) sp.set('vegetarianFriendlyOnly', 'true');
      if (params.requiredRestrictions && params.requiredRestrictions.length > 0) {
        sp.set('requiredRestrictions', params.requiredRestrictions.join(','));
      }
      if (params.excludedAllergens && params.excludedAllergens.length > 0) {
        sp.set('excludedAllergens', params.excludedAllergens.join(','));
      }
      const qs = sp.toString();
      return fetchJson<RestaurantSearchResultDto>(
        `/dine/restaurants${qs ? `?${qs}` : ''}`,
        { signal }
      );
    },
    getRestaurant(
      restaurantId: string,
      partySize = 4,
      signal?: AbortSignal
    ): Promise<{
      restaurant: RestaurantDto;
      provider: RestaurantProviderMetaDto;
      costEstimate: DiningCostEstimateDto;
    }> {
      return fetchJson<{
        restaurant: RestaurantDto;
        provider: RestaurantProviderMetaDto;
        costEstimate: DiningCostEstimateDto;
      }>(`/dine/restaurants/${encodeURIComponent(restaurantId)}?partySize=${partySize}`, {
        signal
      });
    },
    listMyPlans(signal?: AbortSignal): Promise<{ plans: DiningPlanDto[] }> {
      return fetchJson<{ plans: DiningPlanDto[] }>('/dine/plans', { signal });
    },
    listGroupPlans(
      groupId: string,
      signal?: AbortSignal
    ): Promise<{ plans: DiningPlanDto[] }> {
      return fetchJson<{ plans: DiningPlanDto[] }>(`/groups/${groupId}/dine/plans`, {
        signal
      });
    },
    createPlan(
      groupId: string,
      payload: CreateDiningPlanPayload
    ): Promise<{ plan: DiningPlanDto }> {
      return fetchJson<{ plan: DiningPlanDto }>(`/groups/${groupId}/dine/plans`, {
        method: 'POST',
        body: payload
      });
    },
    getPlan(
      groupId: string,
      planId: string,
      signal?: AbortSignal
    ): Promise<{ plan: DiningPlanDto }> {
      return fetchJson<{ plan: DiningPlanDto }>(`/groups/${groupId}/dine/plans/${planId}`, {
        signal
      });
    },
    updatePlan(
      groupId: string,
      planId: string,
      payload: UpdateDiningPlanPayload
    ): Promise<{ plan: DiningPlanDto }> {
      return fetchJson<{ plan: DiningPlanDto }>(`/groups/${groupId}/dine/plans/${planId}`, {
        method: 'PATCH',
        body: payload
      });
    },
    generateShortlist(
      groupId: string,
      planId: string,
      payload: GenerateDiningShortlistPayload = {}
    ): Promise<{ plan: DiningPlanDto }> {
      return fetchJson<{ plan: DiningPlanDto }>(
        `/groups/${groupId}/dine/plans/${planId}/shortlist`,
        { method: 'POST', body: payload }
      );
    },
    startVoting(
      groupId: string,
      planId: string,
      payload: StartDiningVotePayload = {}
    ): Promise<{ plan: DiningPlanDto }> {
      return fetchJson<{ plan: DiningPlanDto }>(
        `/groups/${groupId}/dine/plans/${planId}/voting`,
        { method: 'POST', body: payload }
      );
    },
    castVote(
      groupId: string,
      planId: string,
      payload: CastVotePayload
    ): Promise<{ plan: DiningPlanDto }> {
      return fetchJson<{ plan: DiningPlanDto }>(
        `/groups/${groupId}/dine/plans/${planId}/voting/vote`,
        { method: 'POST', body: payload }
      );
    },
    closeVoting(groupId: string, planId: string): Promise<{ plan: DiningPlanDto }> {
      return fetchJson<{ plan: DiningPlanDto }>(
        `/groups/${groupId}/dine/plans/${planId}/voting/close`,
        { method: 'POST' }
      );
    },
    selectWinner(
      groupId: string,
      planId: string,
      payload: SelectDiningWinnerPayload
    ): Promise<{ plan: DiningPlanDto }> {
      return fetchJson<{ plan: DiningPlanDto }>(
        `/groups/${groupId}/dine/plans/${planId}/select-winner`,
        { method: 'POST', body: payload }
      );
    },
    recordHandoff(
      groupId: string,
      planId: string,
      payload: RecordDiningHandoffPayload
    ): Promise<{ plan: DiningPlanDto }> {
      return fetchJson<{ plan: DiningPlanDto }>(
        `/groups/${groupId}/dine/plans/${planId}/handoff`,
        { method: 'POST', body: payload }
      );
    },
    createOrderFromPlan(
      groupId: string,
      planId: string,
      payload: CreateOrderFromDiningPlanPayload = {}
    ): Promise<{ order: GroupOrderDto; created: boolean }> {
      return fetchJson<{ order: GroupOrderDto; created: boolean }>(
        `/groups/${groupId}/dine/plans/${planId}/create-order`,
        { method: 'POST', body: payload }
      );
    }
  },
  order: {
    discoverRestaurants(
      params: RestaurantSearchParams = {},
      signal?: AbortSignal
    ): Promise<RestaurantSearchResultDto> {
      const sp = new URLSearchParams();
      if (params.query) sp.set('query', params.query);
      if (params.cuisine) sp.set('cuisine', params.cuisine);
      if (params.maxBudgetPerPerson !== undefined) {
        sp.set('maxBudgetPerPerson', String(params.maxBudgetPerPerson));
      }
      if (params.minRating !== undefined) sp.set('minRating', String(params.minRating));
      if (params.vegetarianFriendlyOnly) sp.set('vegetarianFriendlyOnly', 'true');
      const qs = sp.toString();
      return fetchJson<RestaurantSearchResultDto>(
        `/order/restaurants${qs ? `?${qs}` : ''}`,
        { signal }
      );
    },
    getRestaurantMenu(
      restaurantId: string,
      params: MenuSearchParams = {},
      signal?: AbortSignal
    ): Promise<{ menu: RestaurantMenuDto }> {
      const sp = new URLSearchParams();
      if (params.query) sp.set('query', params.query);
      if (params.categoryId) sp.set('categoryId', params.categoryId);
      if (params.vegetarianOnly) sp.set('vegetarianOnly', 'true');
      if (params.veganOnly) sp.set('veganOnly', 'true');
      if (params.maxPrice !== undefined) sp.set('maxPrice', String(params.maxPrice));
      if (params.availableOnly) sp.set('availableOnly', 'true');
      const qs = sp.toString();
      return fetchJson<{ menu: RestaurantMenuDto }>(
        `/order/restaurants/${encodeURIComponent(restaurantId)}/menu${qs ? `?${qs}` : ''}`,
        { signal }
      );
    },
    getMenuItem(
      restaurantId: string,
      menuItemId: string,
      signal?: AbortSignal
    ): Promise<{ item: MenuItemDto; restaurant: RestaurantDto }> {
      return fetchJson<{ item: MenuItemDto; restaurant: RestaurantDto }>(
        `/order/restaurants/${encodeURIComponent(restaurantId)}/menu/${encodeURIComponent(menuItemId)}`,
        { signal }
      );
    },
    listMyOrders(signal?: AbortSignal): Promise<{ orders: GroupOrderDto[] }> {
      return fetchJson<{ orders: GroupOrderDto[] }>('/orders', { signal });
    },
    listGroupOrders(
      groupId: string,
      signal?: AbortSignal
    ): Promise<{ orders: GroupOrderDto[] }> {
      return fetchJson<{ orders: GroupOrderDto[] }>(`/groups/${groupId}/orders`, { signal });
    },
    createOrder(payload: CreateGroupOrderPayload): Promise<{ order: GroupOrderDto }> {
      return fetchJson<{ order: GroupOrderDto }>('/orders', {
        method: 'POST',
        body: payload
      });
    },
    getOrder(orderId: string, signal?: AbortSignal): Promise<{ order: GroupOrderDto }> {
      return fetchJson<{ order: GroupOrderDto }>(`/orders/${orderId}`, { signal });
    },
    updateOrder(
      orderId: string,
      payload: UpdateGroupOrderPayload
    ): Promise<{ order: GroupOrderDto }> {
      return fetchJson<{ order: GroupOrderDto }>(`/orders/${orderId}`, {
        method: 'PATCH',
        body: payload
      });
    },
    joinOrder(
      orderId: string,
      budgetLimit: number | null = null
    ): Promise<{ order: GroupOrderDto }> {
      return fetchJson<{ order: GroupOrderDto }>(`/orders/${orderId}/join`, {
        method: 'POST',
        body: { budgetLimit }
      });
    },
    openOrder(orderId: string, reason = ''): Promise<{ order: GroupOrderDto }> {
      return fetchJson<{ order: GroupOrderDto }>(`/orders/${orderId}/open`, {
        method: 'POST',
        body: { reason }
      });
    },
    lockOrder(orderId: string, reason = ''): Promise<{ order: GroupOrderDto }> {
      return fetchJson<{ order: GroupOrderDto }>(`/orders/${orderId}/lock`, {
        method: 'POST',
        body: { reason }
      });
    },
    placeOrder(orderId: string, reason = ''): Promise<{ order: GroupOrderDto }> {
      return fetchJson<{ order: GroupOrderDto }>(`/orders/${orderId}/place`, {
        method: 'POST',
        body: { reason }
      });
    },
    completeOrder(orderId: string, reason = ''): Promise<{ order: GroupOrderDto }> {
      return fetchJson<{ order: GroupOrderDto }>(`/orders/${orderId}/complete`, {
        method: 'POST',
        body: { reason }
      });
    },
    cancelOrder(orderId: string, reason = ''): Promise<{ order: GroupOrderDto }> {
      return fetchJson<{ order: GroupOrderDto }>(`/orders/${orderId}/cancel`, {
        method: 'POST',
        body: { reason }
      });
    },
    getSharedCart(
      orderId: string,
      signal?: AbortSignal
    ): Promise<{
      orderId: string;
      status: GroupOrderStatus;
      orderDeadline: string;
      participants: OrderParticipantSummaryDto[];
      costBreakdown: OrderCostBreakdownDto;
    }> {
      return fetchJson(`/orders/${orderId}/cart`, { signal });
    },
    getMyCart(
      orderId: string,
      signal?: AbortSignal
    ): Promise<{ order: GroupOrderDto; participant: OrderParticipantSummaryDto | null }> {
      return fetchJson(`/orders/${orderId}/cart/me`, { signal });
    },
    addCartItem(
      orderId: string,
      payload: AddOrderCartItemPayload
    ): Promise<{ order: GroupOrderDto }> {
      return fetchJson<{ order: GroupOrderDto }>(`/orders/${orderId}/cart/items`, {
        method: 'POST',
        body: payload
      });
    },
    updateCartItem(
      orderId: string,
      cartItemId: string,
      payload: UpdateOrderCartItemPayload
    ): Promise<{ order: GroupOrderDto }> {
      return fetchJson<{ order: GroupOrderDto }>(
        `/orders/${orderId}/cart/items/${cartItemId}`,
        { method: 'PATCH', body: payload }
      );
    },
    removeCartItem(
      orderId: string,
      cartItemId: string
    ): Promise<{ order: GroupOrderDto }> {
      return fetchJson<{ order: GroupOrderDto }>(
        `/orders/${orderId}/cart/items/${cartItemId}`,
        { method: 'DELETE' }
      );
    },
    getCostBreakdown(
      orderId: string,
      signal?: AbortSignal
    ): Promise<{ costBreakdown: OrderCostBreakdownDto }> {
      return fetchJson(`/orders/${orderId}/cost-breakdown`, { signal });
    },
    getHistory(
      orderId: string,
      signal?: AbortSignal
    ): Promise<{ statusHistory: OrderStatusHistoryDto[] }> {
      return fetchJson(`/orders/${orderId}/history`, { signal });
    },
    getTracking(
      orderId: string,
      signal?: AbortSignal
    ): Promise<{
      orderId: string;
      status: GroupOrderStatus;
      fulfillmentType: OrderFulfillmentType;
      trackingEvents: DeliveryTrackingEventDto[];
    }> {
      return fetchJson(`/orders/${orderId}/tracking`, { signal });
    },
    advanceTracking(orderId: string): Promise<{ order: GroupOrderDto }> {
      return fetchJson<{ order: GroupOrderDto }>(`/orders/${orderId}/tracking/advance`, {
        method: 'POST'
      });
    },
    getOrderRecommendations(
      orderId: string,
      signal?: AbortSignal
    ): Promise<{ recommendations: OrderAiRecommendationResultDto }> {
      return fetchJson(`/orders/${orderId}/recommendations`, { signal });
    },
    getGroupRestaurantRecommendations(
      groupId: string,
      signal?: AbortSignal
    ): Promise<{ recommendations: OrderAiRecommendationResultDto }> {
      return fetchJson(`/groups/${groupId}/orders/recommendations`, { signal });
    }
  },
  pay: {
    listMySessions(
      signal?: AbortSignal
    ): Promise<{ sessions: PaymentSessionDto[]; demoNotice: string }> {
      return fetchJson('/pay/sessions', { signal });
    },
    listGroupSessions(
      groupId: string,
      signal?: AbortSignal
    ): Promise<{ sessions: PaymentSessionDto[]; demoNotice: string }> {
      return fetchJson(`/groups/${groupId}/pay/sessions`, { signal });
    },
    getOrderPayment(
      orderId: string,
      signal?: AbortSignal
    ): Promise<{
      order: GroupOrderDto;
      session: PaymentSessionDto | null;
      demoNotice: string;
    }> {
      return fetchJson(`/pay/orders/${orderId}`, { signal });
    },
    createSession(
      payload: CreatePaymentSessionPayload
    ): Promise<{ session: PaymentSessionDto; demoNotice: string }> {
      return fetchJson('/pay/sessions', { method: 'POST', body: payload });
    },
    getSession(
      sessionId: string,
      signal?: AbortSignal
    ): Promise<{ session: PaymentSessionDto; demoNotice: string }> {
      return fetchJson(`/pay/sessions/${sessionId}`, { signal });
    },
    getAllocations(
      sessionId: string,
      signal?: AbortSignal
    ): Promise<{
      sessionId: string;
      splitStrategy: PaymentSplitStrategy;
      allocationVersion: number;
      totalAmountCents: number;
      allocations: PaymentAllocationDto[];
      myAllocation: PaymentAllocationDto | null;
      reconciliation: PaymentReconciliationDto;
      demoNotice: string;
    }> {
      return fetchJson(`/pay/sessions/${sessionId}/allocations`, { signal });
    },
    selectStrategy(
      sessionId: string,
      payload: SelectPaymentStrategyPayload
    ): Promise<{ session: PaymentSessionDto; demoNotice: string }> {
      return fetchJson(`/pay/sessions/${sessionId}/strategy`, {
        method: 'POST',
        body: payload
      });
    },
    simulateCheckout(
      sessionId: string,
      payload: SimulateCheckoutPayload
    ): Promise<{
      session: PaymentSessionDto;
      attempt: PaymentAttemptDto;
      idempotentReplay: boolean;
      demoNotice: string;
    }> {
      return fetchJson(`/pay/sessions/${sessionId}/checkout`, {
        method: 'POST',
        body: payload
      });
    },
    cancelSession(
      sessionId: string,
      reason?: string
    ): Promise<{ session: PaymentSessionDto; demoNotice: string }> {
      return fetchJson(`/pay/sessions/${sessionId}/cancel`, {
        method: 'POST',
        body: reason ? { reason } : {}
      });
    },
    listRefunds(
      sessionId: string,
      signal?: AbortSignal
    ): Promise<{
      refunds: PaymentRefundDto[];
      reconciliation: PaymentReconciliationDto;
      demoNotice: string;
    }> {
      return fetchJson(`/pay/sessions/${sessionId}/refunds`, { signal });
    },
    createRefund(
      sessionId: string,
      payload: CreatePaymentRefundPayload
    ): Promise<{ session: PaymentSessionDto; demoNotice: string }> {
      return fetchJson(`/pay/sessions/${sessionId}/refunds`, {
        method: 'POST',
        body: payload
      });
    },
    listReminders(
      sessionId: string,
      signal?: AbortSignal
    ): Promise<{
      reminders: PaymentReminderDto[];
      reconciliation: PaymentReconciliationDto;
      demoNotice: string;
    }> {
      return fetchJson(`/pay/sessions/${sessionId}/reminders`, { signal });
    },
    createReminder(
      sessionId: string,
      payload: CreatePaymentReminderPayload
    ): Promise<{ reminder: PaymentReminderDto; demoNotice: string }> {
      return fetchJson(`/pay/sessions/${sessionId}/reminders`, {
        method: 'POST',
        body: payload
      });
    },
    getLedger(
      sessionId: string,
      signal?: AbortSignal
    ): Promise<{
      sessionId: string;
      currency: 'USD';
      isSimulated: true;
      ledgerEntries: PaymentLedgerEntryDto[];
      reconciliation: PaymentReconciliationDto;
      demoNotice: string;
    }> {
      return fetchJson(`/pay/sessions/${sessionId}/ledger`, { signal });
    }
  }
};
