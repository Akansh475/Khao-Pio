import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type {
  AuthUserDto,
  GroupOrderDto,
  GroupSummaryDto,
  OrderAiRecommendationResultDto,
  RestaurantDto,
  RestaurantMenuDto
} from '@squadchoice/shared';
import { AppRoutes } from '../App';

const MOCK_HOST: AuthUserDto = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'maya@squadchoice.dev',
  createdAt: '2026-12-13T10:00:00.000Z',
  profile: {
    fullName: 'Maya Host',
    avatarUrl: 'preset:coral',
    foodBudget: 35,
    dietaryPreferences: [],
    favouriteCuisines: ['Mediterranean'],
    foodRestrictions: [],
    updatedAt: '2026-12-13T10:00:00.000Z'
  }
};

const GROUP_ID = '22222222-2222-4222-8222-222222222222';
const ORDER_ID = '88888888-8888-4888-8888-888888888888';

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
    supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
    supportedRestrictions: ['Halal', 'Gluten-Free', 'Dairy-Free'],
    allergenWarnings: [],
    keyIngredients: []
  },
  ambienceTags: ['Group-Friendly Sharing'],
  reservationHandoff: {
    supportsExternalBooking: false,
    bookingProviderName: null,
    bookingUrl: null,
    websiteUrl: null,
    phone: null,
    handoffNotice: 'Demo venue'
  },
  costProfile: {
    estimatedFoodCostPerPerson: 22,
    taxRatePercent: 8.5,
    serviceChargePercent: 10,
    assumptions: []
  }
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
    message: 'Demo restaurant and menu data.'
  },
  categories: [
    {
      id: 'cat-olive-bowls',
      restaurantId: 'demo-olive-courtyard',
      name: 'Signature Bowls',
      description: 'Nut-free bowls',
      sortOrder: 0,
      items: [
        {
          id: 'item-olive-mezze-bowl',
          restaurantId: 'demo-olive-courtyard',
          categoryId: 'cat-olive-bowls',
          categoryName: 'Signature Bowls',
          name: 'Charred Herb Falafel & Quinoa Bowl',
          description: 'Crisp falafel with hummus and rice.',
          price: 15.5,
          imageUrl: null,
          isVegetarian: true,
          isVegan: true,
          dietaryLabels: ['Vegan', 'Halal', 'Gluten-Free'],
          allergens: [],
          isAvailable: true,
          isDemoData: true,
          sortOrder: 0,
          customizations: [
            {
              id: 'cust-olive-avocado',
              menuItemId: 'item-olive-mezze-bowl',
              groupName: 'Add-Ons',
              optionName: 'Sliced Avocado',
              priceDelta: 2.5,
              isRequired: false,
              maxSelections: 2,
              isAvailable: true
            }
          ]
        }
      ]
    }
  ]
};

const MOCK_ORDER: GroupOrderDto = {
  id: ORDER_ID,
  groupId: GROUP_ID,
  groupName: 'Engineering Lunch Squad',
  createdByUserId: MOCK_HOST.id,
  restaurantId: MOCK_RESTAURANT.id,
  restaurant: MOCK_RESTAURANT,
  title: 'Friday Team Lunch Order',
  orderDeadline: new Date(Date.now() + 3600_000).toISOString(),
  isDeadlinePassed: false,
  fulfillmentType: 'DELIVERY',
  deliveryAddress: '420 Innovation Way',
  maxIndividualBudget: 25,
  instructions: 'Label containers',
  status: 'OPEN',
  lockedAt: null,
  placedAt: null,
  completedAt: null,
  cancelledAt: null,
  participants: [
    {
      id: 'part-1',
      orderId: ORDER_ID,
      userId: MOCK_HOST.id,
      fullName: 'Maya Host',
      avatarUrl: 'preset:coral',
      role: 'HOST',
      joinedAt: '2026-12-13T10:00:00.000Z',
      budgetLimit: 25,
      isReady: false,
      notes: '',
      items: [
        {
          id: 'ci-1',
          orderId: ORDER_ID,
          participantId: 'part-1',
          userId: MOCK_HOST.id,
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
      budgetUtilizationPercent: 62,
      isOverBudget: false
    }
  ],
  costBreakdown: {
    orderId: ORDER_ID,
    currency: 'USD',
    itemSubtotal: 15.5,
    estimatedTax: 1.32,
    estimatedDeliveryFee: 4.99,
    packagingFee: 1.5,
    discountAmount: 0,
    finalEstimatedTotal: 23.31,
    participantCount: 1,
    isEstimate: true,
    isDemoEstimate: true,
    assumptions: ['Shared delivery fee applied once per group order.'],
    updatedAt: '2026-12-13T10:05:00.000Z'
  },
  statusHistory: [
    {
      id: 'hist-1',
      orderId: ORDER_ID,
      fromStatus: 'DRAFT',
      toStatus: 'OPEN',
      changedByUserId: MOCK_HOST.id,
      changedByName: 'Maya Host',
      reason: 'Opened immediately',
      createdAt: '2026-12-13T10:00:00.000Z'
    }
  ],
  trackingEvents: [],
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:05:00.000Z'
};

const MOCK_RECS: OrderAiRecommendationResultDto = {
  mode: 'deterministic-fallback',
  providerLabel: 'deterministic-engine',
  fallbackReason: 'AI_API_KEY is not configured; using deterministic fairness engine.',
  restaurantRecommendations: [
    {
      restaurant: MOCK_RESTAURANT,
      compatibilityScore: 95,
      fairnessScore: 96,
      reasons: ['Matches Mediterranean preference.'],
      compromises: []
    }
  ],
  groupSafeMenuItems: [
    {
      menuItemId: 'item-olive-mezze-bowl',
      menuItemName: 'Charred Herb Falafel & Quinoa Bowl',
      categoryName: 'Signature Bowls',
      price: 15.5,
      compatibilityScore: 98,
      fairnessScore: 99,
      isGroupSafe: true,
      isPersonalMatch: true,
      reasons: ['Verified Vegan-friendly option.'],
      warnings: [],
      dietaryLabels: ['Vegan'],
      allergens: []
    }
  ],
  personalMenuItems: []
};

const MOCK_GROUP: GroupSummaryDto = {
  id: GROUP_ID,
  name: 'Engineering Lunch Squad',
  description: 'Lunch group',
  maxBudgetPerPerson: 30,
  role: 'HOST',
  memberCount: 2,
  host: { userId: MOCK_HOST.id, fullName: 'Maya Host', avatarUrl: 'preset:coral' },
  activeInvitationCode: 'LUNCH1',
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z'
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

describe('Part 5 — SquadOrder Frontend Flows', () => {
  it('renders SquadOrder dashboard with active group orders and deadlines', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_HOST });
      if (url.endsWith('/groups')) return okJson({ groups: [MOCK_GROUP] });
      if (url.endsWith('/orders')) return okJson({ orders: [MOCK_ORDER] });
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={['/order']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText('Active Group Orders (1)')).toBeInTheDocument();
    expect(screen.getByText('Friday Team Lunch Order')).toBeInTheDocument();
    expect(screen.getByText(/Est\. Total: \$23\.31/i)).toBeInTheDocument();
  });

  it('validates CreateGroupOrderPage and creates a new group order', async () => {
    const createOrderSpy = vi.fn().mockResolvedValue(okJson({ order: MOCK_ORDER }, 201));

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_HOST });
      if (url.endsWith('/groups')) return okJson({ groups: [MOCK_GROUP] });
      if (url.includes('/order/restaurants')) {
        return okJson({
          restaurants: [MOCK_RESTAURANT],
          totalCount: 1,
          provider: MOCK_MENU.provider
        });
      }
      if (url.endsWith(`/groups/${GROUP_ID}/orders/recommendations`)) {
        return okJson({ recommendations: MOCK_RECS });
      }
      if (url.endsWith('/orders') && init?.method === 'POST') return createOrderSpy();
      if (url.endsWith(`/orders/${ORDER_ID}`)) return okJson({ order: MOCK_ORDER });
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={['/order/new']}>
        <AppRoutes />
      </MemoryRouter>
    );

    const addressInput = await screen.findByLabelText(/Delivery address/i);
    fireEvent.click(screen.getByRole('button', { name: /Create Group Order/i }));
    expect(
      await screen.findByText('Enter a delivery address for delivery orders.')
    ).toBeInTheDocument();

    fireEvent.change(addressInput, { target: { value: '420 Innovation Way' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Group Order/i }));

    expect(await screen.findByText('Friday Team Lunch Order')).toBeInTheDocument();
    expect(createOrderSpy).toHaveBeenCalledTimes(1);
  });

  it('supports menu browsing, SquadAI picks, adding items, and shared cart cost breakdown', async () => {
    const updatedOrder: GroupOrderDto = {
      ...MOCK_ORDER,
      costBreakdown: {
        ...MOCK_ORDER.costBreakdown,
        itemSubtotal: 33.5,
        finalEstimatedTotal: 42.84
      }
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_HOST });
      if (url.endsWith(`/orders/${ORDER_ID}`)) return okJson({ order: MOCK_ORDER });
      if (url.includes('/order/restaurants/demo-olive-courtyard/menu')) {
        return okJson({ menu: MOCK_MENU });
      }
      if (url.endsWith(`/orders/${ORDER_ID}/recommendations`)) {
        return okJson({ recommendations: MOCK_RECS });
      }
      if (url.endsWith(`/orders/${ORDER_ID}/cart/items`) && init?.method === 'POST') {
        return okJson({ order: updatedOrder }, 201);
      }
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={[`/order/${ORDER_ID}/menu`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText('SquadAI Menu Recommendations')).toBeInTheDocument();
    const addBtn = screen.getByRole('button', { name: /Add \$15\.50/i });
    fireEvent.click(addBtn);

    expect(await screen.findByText(/Shared Cart \(\$33\.50\)/i)).toBeInTheDocument();
  });

  it('renders shared cart, checkout review, and clearly labelled demo delivery tracking', async () => {
    const placedOrder: GroupOrderDto = {
      ...MOCK_ORDER,
      status: 'PLACED',
      placedAt: '2026-12-13T10:30:00.000Z',
      trackingEvents: [
        {
          id: 'tr-1',
          orderId: ORDER_ID,
          stage: 'ORDER_CONFIRMED',
          title: 'Order confirmed (Demo)',
          description: 'Simulated confirmation.',
          isDemoTracking: true,
          providerTrackingRef: null,
          occurredAt: '2026-12-13T10:30:00.000Z'
        }
      ]
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_HOST });
      if (url.endsWith(`/orders/${ORDER_ID}`)) return okJson({ order: placedOrder });
      if (url.endsWith(`/orders/${ORDER_ID}/tracking/advance`) && init?.method === 'POST') {
        return okJson({
          order: {
            ...placedOrder,
            trackingEvents: [
              ...placedOrder.trackingEvents,
              {
                id: 'tr-2',
                orderId: ORDER_ID,
                stage: 'PREPARING',
                title: 'Kitchen preparing items (Demo)',
                description: 'Simulated kitchen prep.',
                isDemoTracking: true,
                providerTrackingRef: null,
                occurredAt: '2026-12-13T10:32:00.000Z'
              }
            ]
          }
        });
      }
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={[`/order/${ORDER_ID}/tracking`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Demonstration Tracking Only/i)).toBeInTheDocument();
    expect(screen.getByText(/Simulated confirmation\./i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Advance Demo Tracking/i }));
    expect(await screen.findByText(/Simulated kitchen prep\./i)).toBeInTheDocument();
  });
});
