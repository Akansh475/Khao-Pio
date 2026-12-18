import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AuthUserDto,
  DiningPlanDto,
  GroupDetailDto,
  GroupOrderDto,
  GroupPreferenceSummaryDto,
  GroupSummaryDto,
  OrderAiRecommendationResultDto,
  PaymentSessionDto,
  RecommendationSessionDto,
  RestaurantDto,
  RestaurantMenuDto,
  VotingSessionDto
} from '@squadchoice/shared';
import { AppRoutes } from '../App';

const HOST_ID = '11111111-1111-4111-8111-111111111111';
const GROUP_A_ID = '22222222-2222-4222-8222-222222222221';
const GROUP_B_ID = '22222222-2222-4222-8222-222222222222';
const PLAN_ID = '33333333-3333-4333-8333-333333333333';
const ORDER_ID = '44444444-4444-4444-8444-444444444444';
const PAY_SESSION_ID = '55555555-5555-4555-8555-555555555555';
const REC_SESSION_ID = '66666666-6666-4666-8666-666666666666';

const MOCK_USER: AuthUserDto = {
  id: HOST_ID,
  email: 'alex@squadchoice.dev',
  createdAt: '2026-12-13T10:00:00.000Z',
  profile: {
    fullName: 'Alex Host',
    avatarUrl: 'preset:coral',
    foodBudget: 35,
    dietaryPreferences: [],
    favouriteCuisines: ['Mediterranean'],
    foodRestrictions: ['Peanut Allergy'],
    updatedAt: '2026-12-13T10:00:00.000Z'
  }
};

const MOCK_RESTAURANT: RestaurantDto = {
  id: 'demo-olive-courtyard',
  externalId: 'demo-olive-courtyard',
  providerId: 'demo-curated-provider',
  isDemoData: true,
  sourceLabel: 'Demo Catalog (Simulated Data)',
  name: 'Olive & Ember Courtyard',
  description: 'Sunlit Mediterranean kitchen.',
  images: [],
  locationArea: 'Downtown',
  address: '214 Market St, Downtown',
  distanceKm: 1.2,
  cuisine: 'Mediterranean',
  cuisines: ['Mediterranean'],
  category: 'Small Plates & Mezze',
  priceTier: '$$',
  estimatedPricePerPerson: 22,
  rating: 4.7,
  reviewCount: 318,
  openingHours: '11:30 – 22:30',
  isOpenAtPreferredTime: true,
  offers: [],
  dietaryCompatibility: {
    vegetarianFriendlyVerified: true,
    veganOptionsVerified: true,
    supportedDietaryStyles: ['omnivore', 'vegetarian', 'vegan'],
    supportedRestrictions: ['Halal'],
    allergenWarnings: [],
    keyIngredients: []
  },
  ambienceTags: ['Group-Friendly'],
  reservationHandoff: {
    supportsExternalBooking: false,
    bookingProviderName: null,
    bookingUrl: null,
    websiteUrl: null,
    phone: '(555) 204-8821',
    handoffNotice: 'Demo venue'
  },
  costProfile: {
    estimatedFoodCostPerPerson: 22,
    taxRatePercent: 8.5,
    serviceChargePercent: 10,
    assumptions: []
  }
};

const GROUP_A: GroupSummaryDto = {
  id: GROUP_A_ID,
  name: 'Friday Dinner Crew',
  description: 'Main squad',
  maxBudgetPerPerson: 35,
  role: 'HOST',
  memberCount: 2,
  host: { userId: HOST_ID, fullName: 'Alex Host', avatarUrl: 'preset:coral' },
  activeInvitationCode: 'SQD-AAAA-1111',
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z'
};

const GROUP_B: GroupSummaryDto = {
  id: GROUP_B_ID,
  name: 'Office Lunch Team',
  description: 'Lunch crew',
  maxBudgetPerPerson: 22,
  role: 'HOST',
  memberCount: 3,
  host: { userId: HOST_ID, fullName: 'Alex Host', avatarUrl: 'preset:coral' },
  activeInvitationCode: 'SQD-BBBB-2222',
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z'
};

const GROUP_A_DETAIL: GroupDetailDto = {
  id: GROUP_A_ID,
  name: 'Friday Dinner Crew',
  description: 'Main squad',
  maxBudgetPerPerson: 35,
  currentUserRole: 'HOST',
  host: GROUP_A.host,
  memberCount: 2,
  members: [
    {
      userId: HOST_ID,
      role: 'HOST',
      joinedAt: '2026-12-13T10:00:00.000Z',
      profile: MOCK_USER.profile
    }
  ],
  invitations: [],
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z'
};

const MOCK_PLAN: DiningPlanDto = {
  id: PLAN_ID,
  groupId: GROUP_A_ID,
  groupName: 'Friday Dinner Crew',
  createdByUserId: HOST_ID,
  title: 'Mediterranean Night Plan',
  diningDate: '2026-12-20',
  preferredTime: '19:30',
  locationArea: 'Downtown',
  partySize: 2,
  maxBudgetPerPerson: 25,
  effectiveBudgetCapPerPerson: 22,
  maxDistanceKm: 5,
  occasion: 'Team Dinner',
  additionalRequirements: '',
  status: 'RESTAURANT_SELECTED',
  recommendationSessionId: REC_SESSION_ID,
  votingSessionId: null,
  votingSession: null,
  votingOutcome: 'WINNER_SELECTED',
  tiedShortlistItemIds: [],
  selectedShortlistItemId: 'item-1',
  selectedItem: {
    id: 'item-1',
    diningPlanId: PLAN_ID,
    restaurantId: MOCK_RESTAURANT.id,
    votingOptionId: null,
    rank: 1,
    restaurant: MOCK_RESTAURANT,
    overallCompatibilityScore: 95,
    fairnessScore: 96,
    dietaryCompatibilityScore: 100,
    budgetCompatibilityScore: 95,
    preferenceCompatibilityScore: 92,
    membersSatisfiedCount: 2,
    totalMembersEvaluated: 2,
    reasons: ['Matches group preferences safely'],
    compromises: [],
    excludedAllergens: ['Peanut Allergy'],
    hardConstraintsPassed: true,
    createdAt: '2026-12-13T10:00:00.000Z',
    costEstimate: {
      currency: 'USD',
      partySize: 2,
      foodCostPerPerson: 22,
      taxRatePercent: 8.5,
      taxAmountPerPerson: 1.87,
      serviceChargePercent: 10,
      serviceChargePerPerson: 2.2,
      appliedOfferTitle: null,
      discountPerPerson: 0,
      totalEstimatedPerPerson: 26.07,
      estimatedGroupTotal: 52.14,
      isEstimate: true,
      isDemoEstimate: true,
      assumptions: []
    }
  },
  linkedOrderId: ORDER_ID,
  handoffStatus: 'NOT_STARTED',
  handoffExternalUrl: null,
  handoffOpenedAt: null,
  handoffNotes: '',
  shortlist: [],
  preferenceSummary: null,
  aiMode: 'deterministic-fallback',
  aiProviderLabel: 'deterministic-engine',
  aiFallbackReason: null,
  providerMeta: null,
  createdAt: '2026-12-13T11:00:00.000Z',
  updatedAt: '2026-12-13T11:05:00.000Z'
};

const MOCK_ORDER: GroupOrderDto = {
  id: ORDER_ID,
  groupId: GROUP_A_ID,
  groupName: 'Friday Dinner Crew',
  createdByUserId: HOST_ID,
  restaurantId: MOCK_RESTAURANT.id,
  diningPlanId: PLAN_ID,
  restaurant: MOCK_RESTAURANT,
  title: 'Mediterranean Night — Order',
  status: 'OPEN',
  orderDeadline: new Date(Date.now() + 7200_000).toISOString(),
  isDeadlinePassed: false,
  fulfillmentType: 'PICKUP',
  deliveryAddress: 'Downtown',
  maxIndividualBudget: 22,
  instructions: '',
  participants: [
    {
      id: 'p1',
      orderId: ORDER_ID,
      userId: HOST_ID,
      fullName: 'Alex Host',
      avatarUrl: 'preset:coral',
      role: 'HOST',
      joinedAt: '2026-12-13T11:10:00.000Z',
      budgetLimit: 22,
      isReady: false,
      notes: '',
      items: [],
      individualSubtotal: 0,
      budgetUtilizationPercent: 0,
      isOverBudget: false
    }
  ],
  costBreakdown: {
    orderId: ORDER_ID,
    currency: 'USD',
    itemSubtotal: 0,
    estimatedTax: 0,
    estimatedDeliveryFee: 0,
    packagingFee: 0,
    discountAmount: 0,
    finalEstimatedTotal: 0,
    participantCount: 1,
    isEstimate: true,
    isDemoEstimate: true,
    assumptions: [],
    updatedAt: '2026-12-13T11:10:00.000Z'
  },
  statusHistory: [],
  trackingEvents: [],
  lockedAt: null,
  placedAt: null,
  completedAt: null,
  cancelledAt: null,
  createdAt: '2026-12-13T11:10:00.000Z',
  updatedAt: '2026-12-13T11:10:00.000Z'
};

const MOCK_PAY_SESSION: PaymentSessionDto = {
  id: PAY_SESSION_ID,
  orderId: ORDER_ID,
  groupId: GROUP_A_ID,
  groupName: 'Friday Dinner Crew',
  createdByUserId: HOST_ID,
  currency: 'USD',
  splitStrategy: 'EQUAL_SPLIT',
  allocationVersion: 1,
  status: 'AWAITING_PAYMENT',
  isDemoMode: true,
  demoNotice: 'DEMO PAYMENT MODE',
  providerId: 'demo-simulated-gateway',
  totalAmountCents: 2607,
  expiresAt: '2026-12-20T12:00:00.000Z',
  isExpired: false,
  orderSnapshot: {
    orderId: ORDER_ID,
    groupId: GROUP_A_ID,
    groupName: 'Friday Dinner Crew',
    orderTitle: 'Mediterranean Night — Order',
    restaurantId: MOCK_RESTAURANT.id,
    restaurantName: MOCK_RESTAURANT.name,
    fulfillmentType: 'PICKUP',
    currency: 'USD',
    itemSubtotalCents: 2200,
    taxCents: 187,
    deliveryFeeCents: 0,
    packagingFeeCents: 220,
    discountCents: 0,
    totalCents: 2607,
    participants: [],
    capturedAt: '2026-12-13T11:20:00.000Z'
  },
  allocations: [],
  attempts: [],
  ledgerEntries: [],
  refunds: [],
  reminders: [],
  reconciliation: {
    orderTotalCents: 2607,
    allocatedTotalCents: 2607,
    isAllocationReconciled: true,
    totalCollectedSimulatedCents: 0,
    totalRefundedSimulatedCents: 0,
    netSimulatedCollectedCents: 0,
    totalOutstandingCents: 2607,
    paidParticipantsCount: 0,
    pendingParticipantsCount: 1,
    isDemoMode: true
  },
  createdAt: '2026-12-13T11:20:00.000Z',
  updatedAt: '2026-12-13T11:20:00.000Z'
};

const MOCK_PREF_SUMMARY: GroupPreferenceSummaryDto = {
  groupId: GROUP_A_ID,
  groupName: 'Friday Dinner Crew',
  totalMembers: 2,
  submittedCount: 2,
  compatibilityIndex: 91,
  hardConstraints: {
    allergies: ['Peanut Allergy'],
    strictDietaryRestrictions: [],
    dietaryFloor: 'vegetarian',
    groupMaxBudgetPerPerson: 35,
    effectiveMaxBudgetPerPerson: 22,
    lowestIndividualBudget: 22,
    highestIndividualBudget: 35,
    excludedIngredients: []
  },
  softPreferences: {
    rankedCuisines: [{ name: 'Mediterranean', count: 2, share: 100 }],
    rankedFoodCategories: [],
    rankedAmbience: [],
    additionalNotes: []
  },
  conflicts: [],
  memberPreferences: [
    {
      groupId: GROUP_A_ID,
      userId: HOST_ID,
      fullName: 'Alex Host',
      avatarUrl: 'preset:coral',
      role: 'HOST',
      preferredCuisines: ['Mediterranean'],
      dietaryStyle: 'omnivore',
      dietaryRestrictions: [],
      foodAllergies: ['Peanut Allergy'],
      maxIndividualBudget: 35,
      preferredFoodCategories: [],
      dislikedIngredients: [],
      ambiencePreferences: [],
      additionalNotes: '',
      hasCustomGroupPreferences: true,
      updatedAt: '2026-12-13T10:00:00.000Z'
    }
  ],
  updatedAt: '2026-12-13T10:00:00.000Z'
};

const MOCK_REC_SESSION: RecommendationSessionDto = {
  id: REC_SESSION_ID,
  groupId: GROUP_A_ID,
  createdByUserId: HOST_ID,
  ecosystem: 'shared',
  mode: 'deterministic-fallback',
  providerLabel: 'deterministic-engine',
  fallbackReason: 'AI_API_KEY is not configured; evaluated via deterministic engine.',
  summarySnapshot: MOCK_PREF_SUMMARY,
  results: [
    {
      id: 'res-1',
      rank: 1,
      title: 'Customizable Mediterranean Mezze & Grill Bowls',
      cuisine: 'Mediterranean',
      category: 'Small Plates & Mezze',
      dietaryTags: ['Vegetarian', 'Peanut-Free'],
      estimatedBudgetPerPerson: 22,
      overallCompatibilityScore: 95,
      membersSatisfiedCount: 2,
      totalMembersEvaluated: 2,
      budgetCompatibilityScore: 92,
      dietaryCompatibilityScore: 100,
      preferenceCompatibilityScore: 96,
      fairnessScore: 95,
      reasons: ['Nut-free kitchen with strong vegetarian choices'],
      compromises: [],
      excludedAllergens: ['Peanut Allergy'],
      hardConstraintsPassed: true
    }
  ],
  createdAt: '2026-12-13T10:45:00.000Z'
};

const MOCK_ORDER_RECS: OrderAiRecommendationResultDto = {
  mode: 'deterministic-fallback',
  providerLabel: 'deterministic-engine',
  fallbackReason: 'Deterministic scoring active.',
  restaurantRecommendations: [
    {
      restaurant: MOCK_RESTAURANT,
      compatibilityScore: 95,
      fairnessScore: 96,
      reasons: ['Allergen-safe Mediterranean menu'],
      compromises: []
    }
  ],
  groupSafeMenuItems: [
    {
      menuItemId: 'item-olive-mezze-bowl',
      menuItemName: 'Charred Herb Falafel & Quinoa Bowl',
      categoryName: 'Bowls',
      price: 15.5,
      compatibilityScore: 97,
      fairnessScore: 98,
      isGroupSafe: true,
      isPersonalMatch: true,
      reasons: ['Nut-free & within $22 individual budget'],
      warnings: [],
      dietaryLabels: ['Vegan'],
      allergens: []
    }
  ],
  personalMenuItems: []
};

const MOCK_MENU: RestaurantMenuDto = {
  restaurant: MOCK_RESTAURANT,
  isDemoData: true,
  totalItems: 1,
  provider: {
    providerId: 'demo-curated-provider',
    mode: 'demo',
    label: 'Demo Restaurant Catalog',
    isDemo: true,
    message: 'Demo menu'
  },
  categories: [
    {
      id: 'cat-bowls',
      restaurantId: MOCK_RESTAURANT.id,
      name: 'Bowls',
      description: 'Fresh bowls',
      sortOrder: 0,
      items: [
        {
          id: 'item-olive-mezze-bowl',
          restaurantId: MOCK_RESTAURANT.id,
          categoryId: 'cat-bowls',
          categoryName: 'Bowls',
          name: 'Charred Herb Falafel & Quinoa Bowl',
          description: 'Nut-free falafel bowl',
          price: 15.5,
          imageUrl: null,
          isVegetarian: true,
          isVegan: true,
          dietaryLabels: ['Vegan'],
          allergens: [],
          isAvailable: true,
          isDemoData: true,
          sortOrder: 0,
          customizations: []
        }
      ]
    }
  ]
};

function okJson(data: unknown, status = 200) {
  return new Response(
    JSON.stringify({
      success: true,
      data,
      error: null,
      meta: { timestamp: new Date().toISOString(), apiVersion: 'v1' }
    }),
    { status, headers: { 'Content-Type': 'application/json' } }
  );
}

function errorJson(code: string, message: string, status: number) {
  return new Response(
    JSON.stringify({
      success: false,
      data: null,
      error: { code, message },
      meta: { timestamp: new Date().toISOString(), apiVersion: 'v1' }
    }),
    { status, headers: { 'Content-Type': 'application/json' } }
  );
}

describe('Part 7 Milestone 3 — Complete Product Integration', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, val: string) => {
          store.set(key, val);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
        clear: () => {
          store.clear();
        }
      }
    });
  });

  it('handles expired session 401 on API calls by clearing auth state and redirecting once without loops', async () => {
    let groupsCalls = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_USER });
      if (url.endsWith('/groups')) {
        groupsCalls += 1;
        return errorJson(
          'INVALID_SESSION',
          'Your session has expired or is invalid. Please sign in again.',
          401
        );
      }
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={['/groups']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('heading', { name: 'Welcome back to the table' })
    ).toBeInTheDocument();
    expect(groupsCalls).toBeLessThanOrEqual(2);
  });

  it('shows session verification recovery UI on 503 instead of logging user out, and recovers on retry', async () => {
    let meAttempts = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) {
        meAttempts += 1;
        if (meAttempts === 1) {
          return errorJson('DATABASE_UNAVAILABLE', 'PostgreSQL is temporarily unavailable.', 503);
        }
        return okJson({ user: MOCK_USER });
      }
      if (url.endsWith('/groups')) {
        return okJson({ groups: [GROUP_A] });
      }
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={['/groups']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText('Session verification unavailable')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Retry Session Check/i }));

    expect(await screen.findByRole('heading', { name: 'Your dining groups' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Friday Dinner Crew' })).toBeInTheDocument();
  });

  it('prevents open redirects in GuestOnlyRoute and clears active group storage on logout', async () => {
    window.localStorage.setItem('squadchoice_active_group_id', GROUP_A_ID);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_USER });
      if (url.endsWith('/auth/logout') && init?.method === 'POST') {
        return okJson({ loggedOut: true });
      }
      if (url.endsWith('/groups')) return okJson({ groups: [GROUP_A] });
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={['/login?redirect=//evil.example.com']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Your dining groups' })).toBeInTheDocument();
    expect(window.localStorage.getItem('squadchoice_active_group_id')).toBe(GROUP_A_ID);

    fireEvent.click(screen.getAllByRole('button', { name: /Sign out/i })[0]);
    await waitFor(() => {
      expect(window.localStorage.getItem('squadchoice_active_group_id')).toBeNull();
    });
  });

  it('renders enriched GroupDashboardPage with active plans, orders, SquadPay sessions, and real recent activity', async () => {
    const mockVotes: VotingSessionDto[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_USER });
      if (url.endsWith('/groups')) return okJson({ groups: [GROUP_A, GROUP_B] });
      if (url.endsWith(`/groups/${GROUP_A_ID}`)) return okJson({ group: GROUP_A_DETAIL });
      if (url.endsWith(`/groups/${GROUP_A_ID}/dine/plans`)) return okJson({ plans: [MOCK_PLAN] });
      if (url.endsWith(`/groups/${GROUP_A_ID}/orders`)) return okJson({ orders: [MOCK_ORDER] });
      if (url.endsWith(`/groups/${GROUP_A_ID}/pay/sessions`)) {
        return okJson({ sessions: [MOCK_PAY_SESSION], demoNotice: 'Demo' });
      }
      if (url.endsWith(`/groups/${GROUP_A_ID}/voting`)) return okJson({ sessions: mockVotes });
      if (url.endsWith(`/groups/${GROUP_A_ID}/recommendations`)) {
        return okJson({ sessions: [MOCK_REC_SESSION] });
      }
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={[`/groups/${GROUP_A_ID}`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText('Active Dining Plans (1)')).toBeInTheDocument();
    expect(screen.getByText('Group Orders (1)')).toBeInTheDocument();
    expect(screen.getByText('SquadPay Sessions (1)')).toBeInTheDocument();
    expect(screen.getByText('Recent Group Activity')).toBeInTheDocument();
    expect(screen.getAllByText('Mediterranean Night Plan').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Mediterranean Night — Order').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('SquadAI Run (shared)')).toBeInTheDocument();

    // Active group persisted to localStorage and displayed in Navbar
    expect(window.localStorage.getItem('squadchoice_active_group_id')).toBe(GROUP_A_ID);
    expect(screen.getByRole('link', { name: /Active squad: Friday Dinner Crew/i })).toHaveAttribute(
      'href',
      `/groups/${GROUP_A_ID}`
    );
  });

  it('preserves active group selection across GroupsPage -> /ai hub -> SquadDineDashboardPage', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_USER });
      if (url.endsWith('/groups')) return okJson({ groups: [GROUP_A, GROUP_B] });
      if (url.endsWith('/dine/plans')) return okJson({ plans: [] });
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={['/groups']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await screen.findByText('Office Lunch Team');
    const setActiveButtons = screen.getAllByRole('button', { name: 'Set Active' });
    fireEvent.click(setActiveButtons[0]);

    await waitFor(() => {
      expect(window.localStorage.getItem('squadchoice_active_group_id')).toBe(GROUP_B_ID);
    });

    // Navigate to /ai via navbar link
    fireEvent.click(screen.getAllByRole('link', { name: 'SquadAI' })[0]);
    expect(await screen.findByText('Launch SquadAI for Your Group')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open Office Lunch Team SquadAI/i })).toHaveAttribute(
      'href',
      `/groups/${GROUP_B_ID}/ai`
    );

    // Navigate to /dine via navbar link and confirm selected group is Office Lunch Team
    fireEvent.click(screen.getAllByRole('link', { name: 'SquadDine' })[0]);
    expect(
      await screen.findByRole('button', { name: /Create Dining Plan for Office Lunch Team/i })
    ).toBeInTheDocument();
  });

  it('connects SquadAI recommendations to SquadDine creation with prefilled constraints and forwards cuisine to DiningPlanDetailPage', async () => {
    const createPlanSpy = vi.fn().mockResolvedValue(okJson({ plan: MOCK_PLAN }, 201));

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_USER });
      if (url.endsWith('/groups')) return okJson({ groups: [GROUP_A] });
      if (url.endsWith(`/groups/${GROUP_A_ID}`)) return okJson({ group: GROUP_A_DETAIL });
      if (url.endsWith(`/groups/${GROUP_A_ID}/preferences`)) {
        return okJson({ summary: MOCK_PREF_SUMMARY });
      }
      if (url.endsWith(`/groups/${GROUP_A_ID}/recommendations`)) {
        return okJson({ sessions: [MOCK_REC_SESSION] });
      }
      if (url.endsWith(`/groups/${GROUP_A_ID}/orders/recommendations`)) {
        return okJson({ recommendations: MOCK_ORDER_RECS });
      }
      if (url.endsWith(`/groups/${GROUP_A_ID}/dine/plans`) && init?.method === 'POST') {
        return createPlanSpy();
      }
      if (url.endsWith(`/groups/${GROUP_A_ID}/dine/plans/${PLAN_ID}`)) {
        return okJson({ plan: MOCK_PLAN });
      }
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={[`/groups/${GROUP_A_ID}/ai`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    const planLink = await screen.findByRole('link', { name: /Plan in SquadDine/i });
    expect(planLink.getAttribute('href')).toContain(`/groups/${GROUP_A_ID}/dine/new`);
    expect(planLink.getAttribute('href')).toContain('cuisine=Mediterranean');

    // Click into CreateDiningPlanPage
    fireEvent.click(planLink);
    expect(await screen.findByText(/Pre-filled from SquadAI recommendation/i)).toBeInTheDocument();

    const budgetInput = screen.getByLabelText(/Max budget per person/i) as HTMLInputElement;
    expect(budgetInput.value).toBe('22');

    fireEvent.click(screen.getByRole('button', { name: /Create Dining Plan/i }));
    await waitFor(() => {
      expect(createPlanSpy).toHaveBeenCalledTimes(1);
    });

    expect(await screen.findByRole('heading', { name: 'Mediterranean Night Plan' })).toBeInTheDocument();
  });

  it('allows Quick Add from SquadAI menu recommendations on OrderMenuPage while using cart API', async () => {
    const updatedOrder: GroupOrderDto = {
      ...MOCK_ORDER,
      costBreakdown: {
        ...MOCK_ORDER.costBreakdown,
        itemSubtotal: 15.5,
        finalEstimatedTotal: 16.82
      }
    };

    const addCartSpy = vi.fn().mockResolvedValue(okJson({ order: updatedOrder }, 201));

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_USER });
      if (url.endsWith('/groups')) return okJson({ groups: [GROUP_A] });
      if (url.endsWith(`/orders/${ORDER_ID}`)) return okJson({ order: MOCK_ORDER });
      if (url.includes(`/order/restaurants/${MOCK_RESTAURANT.id}/menu`)) {
        return okJson({ menu: MOCK_MENU });
      }
      if (url.endsWith(`/orders/${ORDER_ID}/recommendations`)) {
        return okJson({ recommendations: MOCK_ORDER_RECS });
      }
      if (url.endsWith(`/orders/${ORDER_ID}/cart/items`) && init?.method === 'POST') {
        return addCartSpy();
      }
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={[`/order/${ORDER_ID}/menu`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    const quickAddBtn = await screen.findByRole('button', { name: 'Quick Add' });
    fireEvent.click(quickAddBtn);

    await waitFor(() => {
      expect(addCartSpy).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText(/Shared Cart \(\$15\.50\)/i)).toBeInTheDocument();
  });

  it('shows Retry controls on API failures and recovers cleanly on retry', async () => {
    let attempts = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_USER });
      if (url.endsWith('/groups')) return okJson({ groups: [GROUP_A] });
      if (url.endsWith(`/groups/${GROUP_A_ID}`)) {
        attempts += 1;
        if (attempts === 1) {
          return errorJson('INTERNAL_SERVER_ERROR', 'Temporary group fetch failure.', 500);
        }
        return okJson({ group: GROUP_A_DETAIL });
      }
      if (url.endsWith(`/groups/${GROUP_A_ID}/dine/plans`)) return okJson({ plans: [] });
      if (url.endsWith(`/groups/${GROUP_A_ID}/orders`)) return okJson({ orders: [] });
      if (url.endsWith(`/groups/${GROUP_A_ID}/pay/sessions`)) {
        return okJson({ sessions: [], demoNotice: 'Demo' });
      }
      if (url.endsWith(`/groups/${GROUP_A_ID}/voting`)) return okJson({ sessions: [] });
      if (url.endsWith(`/groups/${GROUP_A_ID}/recommendations`)) return okJson({ sessions: [] });
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={[`/groups/${GROUP_A_ID}`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText('Temporary group fetch failure.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    expect(
      await screen.findByRole('heading', { name: 'Friday Dinner Crew' })
    ).toBeInTheDocument();
  });
});
