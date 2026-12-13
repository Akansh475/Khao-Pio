import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type {
  AuthUserDto,
  DiningPlanDto,
  GroupDetailDto,
  GroupOrderDto,
  GroupSummaryDto,
  OrderAiRecommendationResultDto,
  RestaurantDto
} from '@squadchoice/shared';
import { AppRoutes } from '../App';

const HOST_ID = '11111111-1111-4111-8111-111111111111';
const GROUP_ID = '22222222-2222-4222-8222-222222222222';
const PLAN_ID = '33333333-3333-4333-8333-333333333333';
const ORDER_ID = '44444444-4444-4444-8444-444444444444';

const MOCK_HOST: AuthUserDto = {
  id: HOST_ID,
  email: 'maya@squadchoice.dev',
  createdAt: '2026-12-13T10:00:00.000Z',
  profile: {
    fullName: 'Maya Host',
    avatarUrl: 'preset:coral',
    foodBudget: 40,
    dietaryPreferences: [],
    favouriteCuisines: ['Mediterranean'],
    foodRestrictions: [],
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

const MOCK_GROUP_SUMMARY: GroupSummaryDto = {
  id: GROUP_ID,
  name: 'Engineering Lunch Squad',
  description: 'Lunch squad',
  maxBudgetPerPerson: 30,
  role: 'HOST',
  memberCount: 2,
  host: { userId: HOST_ID, fullName: 'Maya Host', avatarUrl: 'preset:coral' },
  activeInvitationCode: 'LUNCH1',
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z'
};

const MOCK_GROUP_DETAIL: GroupDetailDto = {
  id: GROUP_ID,
  name: 'Engineering Lunch Squad',
  description: 'Lunch squad',
  maxBudgetPerPerson: 30,
  currentUserRole: 'HOST',
  host: MOCK_GROUP_SUMMARY.host,
  memberCount: 2,
  members: [
    {
      userId: HOST_ID,
      role: 'HOST',
      joinedAt: '2026-12-13T10:00:00.000Z',
      profile: MOCK_HOST.profile
    }
  ],
  invitations: [],
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z'
};

const SELECTED_ITEM = {
  id: '55555555-5555-4555-8555-555555555555',
  diningPlanId: PLAN_ID,
  restaurantId: MOCK_RESTAURANT.id,
  votingOptionId: null,
  rank: 1,
  restaurant: MOCK_RESTAURANT,
  overallCompatibilityScore: 94,
  fairnessScore: 95,
  dietaryCompatibilityScore: 100,
  budgetCompatibilityScore: 92,
  preferenceCompatibilityScore: 90,
  membersSatisfiedCount: 2,
  totalMembersEvaluated: 2,
  reasons: ['All members satisfied.'],
  compromises: [],
  excludedAllergens: [],
  hardConstraintsPassed: true,
  createdAt: '2026-12-13T10:00:00.000Z',
  costEstimate: {
    currency: 'USD' as const,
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
    isEstimate: true as const,
    isDemoEstimate: true,
    assumptions: ['Estimated per person split evenly.']
  }
};

function makePlan(linkedOrderId: string | null): DiningPlanDto {
  return {
    id: PLAN_ID,
    groupId: GROUP_ID,
    groupName: 'Engineering Lunch Squad',
    createdByUserId: HOST_ID,
    title: 'Sprint Celebration Dinner',
    diningDate: '2026-12-20',
    preferredTime: '19:30',
    locationArea: 'Downtown',
    partySize: 2,
    maxBudgetPerPerson: 30,
    effectiveBudgetCapPerPerson: 30,
    maxDistanceKm: 5,
    occasion: 'Team Win',
    additionalRequirements: '',
    status: 'RESTAURANT_SELECTED',
    recommendationSessionId: null,
    votingSessionId: null,
    votingSession: null,
    votingOutcome: 'WINNER_SELECTED',
    tiedShortlistItemIds: [],
    selectedShortlistItemId: SELECTED_ITEM.id,
    selectedItem: SELECTED_ITEM,
    linkedOrderId,
    handoffStatus: 'NOT_STARTED',
    handoffExternalUrl: null,
    handoffOpenedAt: null,
    handoffNotes: '',
    shortlist: [SELECTED_ITEM],
    preferenceSummary: null,
    aiMode: 'deterministic-fallback',
    aiProviderLabel: 'deterministic-engine',
    aiFallbackReason: 'Mocked',
    providerMeta: null,
    createdAt: '2026-12-13T10:00:00.000Z',
    updatedAt: '2026-12-13T10:00:00.000Z'
  };
}

const MOCK_ORDER: GroupOrderDto = {
  id: ORDER_ID,
  groupId: GROUP_ID,
  groupName: 'Engineering Lunch Squad',
  createdByUserId: HOST_ID,
  restaurantId: MOCK_RESTAURANT.id,
  diningPlanId: PLAN_ID,
  restaurant: MOCK_RESTAURANT,
  title: 'Sprint Celebration Dinner — Group Order',
  status: 'PLACED',
  orderDeadline: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
  isDeadlinePassed: false,
  fulfillmentType: 'PICKUP',
  deliveryAddress: 'Downtown',
  maxIndividualBudget: 30,
  instructions: '',
  participants: [
    {
      id: 'part-1',
      orderId: ORDER_ID,
      userId: HOST_ID,
      fullName: 'Maya Host',
      avatarUrl: 'preset:coral',
      role: 'HOST',
      joinedAt: '2026-12-13T10:00:00.000Z',
      budgetLimit: 30,
      isReady: true,
      notes: '',
      items: [
        {
          id: 'ci-1',
          orderId: ORDER_ID,
          participantId: 'part-1',
          userId: HOST_ID,
          userName: 'Maya Host',
          menuItemId: 'item-olive-mezze-bowl',
          itemName: 'Charred Herb Falafel & Quinoa Bowl',
          unitPrice: 15.5,
          customizationTotal: 0,
          lineTotal: 15.5,
          quantity: 1,
          specialInstructions: '',
          customizations: [],
          createdAt: '2026-12-13T10:05:00.000Z',
          updatedAt: '2026-12-13T10:05:00.000Z'
        }
      ],
      individualSubtotal: 15.5,
      budgetUtilizationPercent: 52,
      isOverBudget: false
    }
  ],
  costBreakdown: {
    orderId: ORDER_ID,
    currency: 'USD',
    itemSubtotal: 15.5,
    estimatedTax: 1.32,
    estimatedDeliveryFee: 0,
    packagingFee: 1.5,
    discountAmount: 0,
    finalEstimatedTotal: 18.32,
    participantCount: 1,
    isEstimate: true,
    isDemoEstimate: true,
    assumptions: [],
    updatedAt: '2026-12-13T10:05:00.000Z'
  },
  statusHistory: [],
  trackingEvents: [],
  lockedAt: '2026-12-13T10:06:00.000Z',
  placedAt: '2026-12-13T10:07:00.000Z',
  completedAt: null,
  cancelledAt: null,
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:05:00.000Z'
};

const EMPTY_RECS: OrderAiRecommendationResultDto = {
  mode: 'deterministic-fallback',
  providerLabel: 'deterministic-engine',
  fallbackReason: 'Mocked',
  restaurantRecommendations: [],
  groupSafeMenuItems: [],
  personalMenuItems: []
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

describe('Part 7 Milestone 2 — Cross-Module Dine → Order → Pay UI Integration', () => {
  it('starts a linked SquadOrder from DiningPlanDetailPage and transitions cleanly to /order/:id', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_HOST });
      if (url.endsWith(`/groups/${GROUP_ID}`)) return okJson({ group: MOCK_GROUP_DETAIL });
      if (url.endsWith(`/groups/${GROUP_ID}/dine/plans/${PLAN_ID}`)) {
        return okJson({ plan: makePlan(null) });
      }
      if (url.endsWith(`/groups/${GROUP_ID}/dine/plans/${PLAN_ID}/create-order`) && init?.method === 'POST') {
        return okJson({ order: MOCK_ORDER, created: true }, 201);
      }
      if (url.endsWith(`/orders/${ORDER_ID}`)) return okJson({ order: MOCK_ORDER });
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={[`/groups/${GROUP_ID}/dine/${PLAN_ID}`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    const startBtn = await screen.findByRole('button', { name: /Start SquadOrder from Plan/i });
    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining(`/groups/${GROUP_ID}/dine/plans/${PLAN_ID}/create-order`),
        expect.objectContaining({ method: 'POST' })
      );
    });

    expect(await screen.findByText('Sprint Celebration Dinner — Group Order')).toBeInTheDocument();
  });

  it('shows Open Linked SquadOrder when linkedOrderId exists and shows Proceed to SquadPay on GroupOrderDetailPage & OrderTrackingPage', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_HOST });
      if (url.endsWith(`/groups/${GROUP_ID}`)) return okJson({ group: MOCK_GROUP_DETAIL });
      if (url.endsWith(`/groups/${GROUP_ID}/dine/plans/${PLAN_ID}`)) {
        return okJson({ plan: makePlan(ORDER_ID) });
      }
      if (url.endsWith(`/orders/${ORDER_ID}`)) return okJson({ order: MOCK_ORDER });
      return okJson({});
    });

    const view = render(
      <MemoryRouter initialEntries={[`/groups/${GROUP_ID}/dine/${PLAN_ID}`]}>
        <AppRoutes />
      </MemoryRouter>
    );
    const linkedBtn = await screen.findByRole('link', { name: /Open Linked SquadOrder/i });
    expect(linkedBtn).toHaveAttribute('href', `/order/${ORDER_ID}`);
    view.unmount();

    const orderView = render(
      <MemoryRouter initialEntries={[`/order/${ORDER_ID}`]}>
        <AppRoutes />
      </MemoryRouter>
    );
    expect(await screen.findByText('From SquadDine Plan')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /View SquadDine Plan/i })).toHaveAttribute(
      'href',
      `/groups/${GROUP_ID}/dine/${PLAN_ID}`
    );
    expect(screen.getByRole('link', { name: /Proceed to SquadPay/i })).toHaveAttribute(
      'href',
      `/pay/orders/${ORDER_ID}`
    );
    orderView.unmount();

    render(
      <MemoryRouter initialEntries={[`/order/${ORDER_ID}/tracking`]}>
        <AppRoutes />
      </MemoryRouter>
    );
    expect(await screen.findByRole('link', { name: /Proceed to SquadPay/i })).toHaveAttribute(
      'href',
      `/pay/orders/${ORDER_ID}`
    );
  });

  it('forwards diningPlanId query parameter when creating an order via CreateGroupOrderPage', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_HOST });
      if (url.endsWith('/groups')) return okJson({ groups: [MOCK_GROUP_SUMMARY] });
      if (url.includes('/order/restaurants') && url.endsWith('/recommendations')) {
        return okJson({ recommendations: EMPTY_RECS });
      }
      if (url.includes('/order/restaurants')) {
        return okJson({ restaurants: [MOCK_RESTAURANT] });
      }
      if (url.endsWith('/orders') && init?.method === 'POST') {
        return okJson({ order: MOCK_ORDER }, 201);
      }
      if (url.endsWith(`/orders/${ORDER_ID}`)) return okJson({ order: MOCK_ORDER });
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={[`/order/new?diningPlanId=${PLAN_ID}`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText('Linked to SquadDine Plan')).toBeInTheDocument();
    const deliveryInput = screen.getByLabelText(/Delivery Address/i);
    fireEvent.change(deliveryInput, { target: { value: '214 Market St, Downtown' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Group Order/i }));

    await waitFor(() => {
      const postCall = fetchMock.mock.calls.find(
        ([callInput, callInit]) =>
          callInput.toString().endsWith('/orders') && callInit?.method === 'POST'
      );
      expect(postCall).toBeDefined();
      const body = JSON.parse((postCall![1]!.body as string) || '{}');
      expect(body.diningPlanId).toBe(PLAN_ID);
    });
  });
});
