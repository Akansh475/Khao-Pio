import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  AuthUserDto,
  GroupDetailDto,
  GroupOrderDto,
  PaymentSessionDto
} from '@squadchoice/shared';
import { AppRoutes } from '../App';

const HOST_ID = '11111111-1111-4111-8111-111111111111';
const MEMBER_ID = '33333333-3333-4333-8333-333333333333';
const GROUP_ID = '22222222-2222-4222-8222-222222222222';
const ORDER_ID = '88888888-8888-4888-8888-888888888888';
const SESSION_ID = '99999999-9999-4999-8999-999999999999';

const MOCK_HOST: AuthUserDto = {
  id: HOST_ID,
  email: 'maya@squadchoice.dev',
  createdAt: '2026-12-13T10:00:00.000Z',
  profile: {
    fullName: 'Maya Host',
    avatarUrl: 'preset:coral',
    foodBudget: 45,
    dietaryPreferences: [],
    favouriteCuisines: ['Mediterranean'],
    foodRestrictions: [],
    updatedAt: '2026-12-13T10:00:00.000Z'
  }
};

const MOCK_GROUP_DETAIL: GroupDetailDto = {
  id: GROUP_ID,
  name: 'Friday Lunch Crew',
  description: 'Weekly team meal',
  maxBudgetPerPerson: 35,
  currentUserRole: 'HOST',
  host: {
    userId: HOST_ID,
    fullName: 'Maya Host',
    avatarUrl: 'preset:coral'
  },
  memberCount: 2,
  members: [],
  invitations: [],
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z'
};

const MOCK_PLACED_ORDER: GroupOrderDto = {
  id: ORDER_ID,
  groupId: GROUP_ID,
  groupName: 'Friday Lunch Crew',
  createdByUserId: HOST_ID,
  title: 'Olive Courtyard Placed Order',
  restaurantId: 'demo-olive-courtyard',
  restaurant: {
    id: 'demo-olive-courtyard',
    externalId: 'demo-olive-courtyard',
    providerId: 'demo-curated-provider',
    isDemoData: true,
    sourceLabel: 'Demo Catalog (Simulated Data)',
    name: 'Olive & Ember Courtyard',
    description: 'Mediterranean kitchen',
    images: [],
    locationArea: 'Downtown',
    address: '214 Market St',
    distanceKm: 1.2,
    cuisine: 'Mediterranean',
    cuisines: ['Mediterranean'],
    category: 'Mezze',
    priceTier: '$$',
    estimatedPricePerPerson: 22,
    rating: 4.7,
    reviewCount: 318,
    openingHours: '11:30 - 22:30',
    isOpenAtPreferredTime: true,
    offers: [],
    dietaryCompatibility: {
      vegetarianFriendlyVerified: true,
      veganOptionsVerified: true,
      supportedDietaryStyles: ['omnivore', 'vegetarian', 'vegan'],
      supportedRestrictions: [],
      allergenWarnings: [],
      keyIngredients: []
    },
    ambienceTags: [],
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
  },
  status: 'PLACED',
  fulfillmentType: 'DELIVERY',
  deliveryAddress: '100 Main St',
  instructions: '',
  orderDeadline: '2026-12-14T18:00:00.000Z',
  maxIndividualBudget: 35,
  isDeadlinePassed: false,
  participants: [],
  costBreakdown: {
    orderId: ORDER_ID,
    currency: 'USD',
    itemSubtotal: 40,
    estimatedTax: 3.4,
    estimatedDeliveryFee: 4.99,
    packagingFee: 1.5,
    discountAmount: 0,
    finalEstimatedTotal: 49.89,
    participantCount: 2,
    isEstimate: true,
    isDemoEstimate: true,
    assumptions: [],
    updatedAt: '2026-12-13T10:00:00.000Z'
  },
  statusHistory: [],
  trackingEvents: [],
  lockedAt: '2026-12-13T10:15:00.000Z',
  placedAt: '2026-12-13T10:20:00.000Z',
  completedAt: null,
  cancelledAt: null,
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:20:00.000Z'
};

const BASE_SESSION: PaymentSessionDto = {
  id: SESSION_ID,
  orderId: ORDER_ID,
  groupId: GROUP_ID,
  groupName: 'Friday Lunch Crew',
  createdByUserId: HOST_ID,
  currency: 'USD',
  splitStrategy: 'EQUAL_SPLIT',
  allocationVersion: 1,
  status: 'AWAITING_PAYMENT',
  isDemoMode: true,
  demoNotice:
    'DEMO PAYMENT MODE: This is a simulated payment. No real money will be charged or transferred.',
  providerId: 'demo-simulated-gateway',
  totalAmountCents: 4989,
  expiresAt: '2026-12-14T10:20:00.000Z',
  isExpired: false,
  orderSnapshot: {
    orderId: ORDER_ID,
    groupId: GROUP_ID,
    groupName: 'Friday Lunch Crew',
    orderTitle: 'Olive Courtyard Placed Order',
    restaurantId: 'demo-olive-courtyard',
    restaurantName: 'Olive & Ember Courtyard',
    fulfillmentType: 'DELIVERY',
    currency: 'USD',
    itemSubtotalCents: 4000,
    taxCents: 340,
    deliveryFeeCents: 499,
    packagingFeeCents: 150,
    discountCents: 0,
    totalCents: 4989,
    participants: [
      {
        userId: HOST_ID,
        fullName: 'Maya Host',
        avatarUrl: null,
        role: 'HOST',
        joinedAt: '2026-12-13T10:00:00.000Z',
        itemSubtotalCents: 2500,
        items: [
          {
            menuItemId: 'm1',
            itemName: 'Mezze Feast',
            quantity: 1,
            unitPriceCents: 2500,
            customizationTotalCents: 0,
            lineTotalCents: 2500
          }
        ]
      },
      {
        userId: MEMBER_ID,
        fullName: 'Sam Member',
        avatarUrl: null,
        role: 'MEMBER',
        joinedAt: '2026-12-13T10:01:00.000Z',
        itemSubtotalCents: 1500,
        items: [
          {
            menuItemId: 'm2',
            itemName: 'Falafel Plate',
            quantity: 1,
            unitPriceCents: 1500,
            customizationTotalCents: 0,
            lineTotalCents: 1500
          }
        ]
      }
    ],
    capturedAt: '2026-12-13T10:25:00.000Z'
  },
  allocations: [
    {
      id: 'alloc-1',
      paymentSessionId: SESSION_ID,
      userId: HOST_ID,
      fullName: 'Maya Host',
      avatarUrl: null,
      role: 'HOST',
      strategy: 'EQUAL_SPLIT',
      allocationVersion: 1,
      itemSubtotalCents: 2500,
      taxAllocationCents: 170,
      deliveryAllocationCents: 250,
      packagingAllocationCents: 75,
      discountAllocationCents: 0,
      amountOwedCents: 2495,
      amountPaidCents: 0,
      amountRefundedCents: 0,
      outstandingCents: 2495,
      paymentStatus: 'PENDING',
      lineItems: [],
      createdAt: '2026-12-13T10:25:00.000Z',
      updatedAt: '2026-12-13T10:25:00.000Z'
    },
    {
      id: 'alloc-2',
      paymentSessionId: SESSION_ID,
      userId: MEMBER_ID,
      fullName: 'Sam Member',
      avatarUrl: null,
      role: 'MEMBER',
      strategy: 'EQUAL_SPLIT',
      allocationVersion: 1,
      itemSubtotalCents: 1500,
      taxAllocationCents: 170,
      deliveryAllocationCents: 249,
      packagingAllocationCents: 75,
      discountAllocationCents: 0,
      amountOwedCents: 2494,
      amountPaidCents: 0,
      amountRefundedCents: 0,
      outstandingCents: 2494,
      paymentStatus: 'PENDING',
      lineItems: [],
      createdAt: '2026-12-13T10:25:00.000Z',
      updatedAt: '2026-12-13T10:25:00.000Z'
    }
  ],
  attempts: [],
  ledgerEntries: [
    {
      id: 'led-1',
      paymentSessionId: SESSION_ID,
      userId: HOST_ID,
      userName: 'Maya Host',
      paymentAttemptId: null,
      eventType: 'OBLIGATION_CREATED',
      amountCents: 2495,
      currency: 'USD',
      transactionReference: 'OBL-V1-111111',
      status: 'RECORDED',
      idempotencyKey: null,
      notes: 'Initial EQUAL_SPLIT allocation v1 created',
      isSimulated: true,
      createdAt: '2026-12-13T10:25:00.000Z'
    }
  ],
  refunds: [],
  reminders: [],
  reconciliation: {
    orderTotalCents: 4989,
    allocatedTotalCents: 4989,
    isAllocationReconciled: true,
    totalCollectedSimulatedCents: 0,
    totalRefundedSimulatedCents: 0,
    netSimulatedCollectedCents: 0,
    totalOutstandingCents: 4989,
    paidParticipantsCount: 0,
    pendingParticipantsCount: 2,
    isDemoMode: true
  },
  createdAt: '2026-12-13T10:25:00.000Z',
  updatedAt: '2026-12-13T10:25:00.000Z'
};

function okJson(data: unknown, status = 200) {
  return new Response(
    JSON.stringify({ success: true, data, requestId: 'req-pay-test' }),
    { status, headers: { 'Content-Type': 'application/json' } }
  );
}

describe('Part 6 — SquadPay Frontend Flows', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders SquadPay dashboard with demo payment banner, outstanding obligations, and session links', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_HOST });
      if (url.endsWith('/pay/sessions')) return okJson({ sessions: [BASE_SESSION] });
      if (url.endsWith('/orders')) return okJson({ orders: [MOCK_PLACED_ORDER] });
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={['/pay']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByText(/Your Outstanding Simulated Obligations \(1\)/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /This is a simulated payment\. No real money will be charged or transferred\./i
      )
    ).toBeInTheDocument();
    expect(screen.getAllByText('$24.95').length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByRole('link', { name: /Simulate Pay \$24\.95/i })
    ).toBeInTheDocument();
  });

  it('lets host switch split strategy and preview reconciled participant allocations', async () => {
    let currentSession: PaymentSessionDto = structuredClone(BASE_SESSION);
    const itemWiseSession: PaymentSessionDto = {
      ...structuredClone(BASE_SESSION),
      splitStrategy: 'ITEM_WISE',
      allocationVersion: 2
    };

    const strategySpy = vi.fn().mockImplementation(() => {
      currentSession = itemWiseSession;
      return Promise.resolve(okJson({ session: itemWiseSession }));
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_HOST });
      if (url.endsWith(`/groups/${GROUP_ID}`)) return okJson({ group: MOCK_GROUP_DETAIL });
      if (url.endsWith(`/pay/sessions/${SESSION_ID}`)) return okJson({ session: currentSession });
      if (url.endsWith(`/pay/sessions/${SESSION_ID}/strategy`) && init?.method === 'POST') {
        return strategySpy();
      }
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={[`/pay/sessions/${SESSION_ID}/split`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    const itemWiseRadio = await screen.findByLabelText(/Item-wise Split/i);
    fireEvent.click(itemWiseRadio);
    fireEvent.click(
      screen.getByRole('button', { name: /Apply Strategy & Preview Split/i })
    );

    expect(
      await screen.findByText('Allocation Preview & Reconciliation')
    ).toBeInTheDocument();
    expect(strategySpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Exact match \(\$49\.89 \/ \$49\.89\)/i)).toBeInTheDocument();
  });

  it('handles simulated payment failure, retry, and success without collecting sensitive card credentials', async () => {
    let currentSession: PaymentSessionDto = structuredClone(BASE_SESSION);

    const checkoutSpy = vi.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      if (body.simulateOutcome === 'failure') {
        currentSession = {
          ...currentSession,
          allocations: currentSession.allocations.map((a) =>
            a.userId === HOST_ID ? { ...a, paymentStatus: 'FAILED' } : a
          ),
          attempts: [
            {
              id: 'att-fail',
              paymentSessionId: SESSION_ID,
              allocationId: 'alloc-1',
              userId: HOST_ID,
              userName: 'Maya Host',
              amountCents: 2495,
              currency: 'USD',
              providerId: 'demo-simulated-gateway',
              paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
              idempotencyKey: body.idempotencyKey,
              transactionReference: 'SIM-PAY-FAIL1',
              status: 'FAILED',
              failureReason: 'Simulated decline',
              isSimulated: true,
              createdAt: '2026-12-13T10:30:00.000Z',
              completedAt: '2026-12-13T10:30:00.000Z'
            }
          ]
        };
        return okJson({
          session: currentSession,
          attempt: currentSession.attempts[0],
          idempotentReplay: false
        });
      }

      currentSession = {
        ...currentSession,
        status: 'PARTIALLY_PAID',
        allocations: currentSession.allocations.map((a) =>
          a.userId === HOST_ID
            ? { ...a, paymentStatus: 'PAID', amountPaidCents: 2495, outstandingCents: 0 }
            : a
        ),
        attempts: [
          {
            id: 'att-ok',
            paymentSessionId: SESSION_ID,
            allocationId: 'alloc-1',
            userId: HOST_ID,
            userName: 'Maya Host',
            amountCents: 2495,
            currency: 'USD',
            providerId: 'demo-simulated-gateway',
            paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
            idempotencyKey: body.idempotencyKey,
            transactionReference: 'SIM-PAY-OK99',
            status: 'SUCCEEDED',
            failureReason: null,
            isSimulated: true,
            createdAt: '2026-12-13T10:31:00.000Z',
            completedAt: '2026-12-13T10:31:00.000Z'
          },
          ...currentSession.attempts
        ]
      };
      return okJson({
        session: currentSession,
        attempt: currentSession.attempts[0],
        idempotentReplay: false
      });
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_HOST });
      if (url.endsWith(`/groups/${GROUP_ID}`)) return okJson({ group: MOCK_GROUP_DETAIL });
      if (url.endsWith(`/pay/sessions/${SESSION_ID}`)) return okJson({ session: currentSession });
      if (url.endsWith(`/pay/sessions/${SESSION_ID}/checkout`) && init?.method === 'POST') {
        return checkoutSpy(url, init);
      }
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={[`/pay/sessions/${SESSION_ID}/checkout`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    const failBtn = await screen.findByRole('button', { name: /Simulate Payment Failure/i });
    expect(document.querySelectorAll('input:not([type="radio"])')).toHaveLength(0);
    expect(document.querySelector('input[autocomplete*="cc-"]')).toBeNull();

    fireEvent.click(failBtn);
    expect(await screen.findByText(/Simulated payment declined/i)).toBeInTheDocument();

    const retryBtn = await screen.findByRole('button', {
      name: /Retry Simulated Payment/i
    });
    fireEvent.click(retryBtn);
    const refs = await screen.findAllByText(/SIM-PAY-OK99/i);
    expect(refs.length).toBeGreaterThanOrEqual(1);
  });

  it('displays append-only ledger history and lets host issue a simulated refund', async () => {
    const paidSession: PaymentSessionDto = {
      ...structuredClone(BASE_SESSION),
      status: 'PARTIALLY_PAID',
      allocations: BASE_SESSION.allocations.map((a) =>
        a.userId === HOST_ID
          ? { ...a, amountPaidCents: 2495, outstandingCents: 0, paymentStatus: 'PAID' }
          : a
      ),
      reconciliation: {
        ...BASE_SESSION.reconciliation,
        totalCollectedSimulatedCents: 2495,
        netSimulatedCollectedCents: 2495,
        totalOutstandingCents: 2494,
        paidParticipantsCount: 1,
        pendingParticipantsCount: 1
      }
    };

    const refundedSession: PaymentSessionDto = {
      ...paidSession,
      refunds: [
        {
          id: 'ref-1',
          paymentSessionId: SESSION_ID,
          allocationId: 'alloc-1',
          userId: HOST_ID,
          userName: 'Maya Host',
          paymentAttemptId: 'att-ok',
          initiatedByUserId: HOST_ID,
          amountCents: 500,
          currency: 'USD',
          reason: 'Demo adjustment',
          status: 'COMPLETED',
          transactionReference: 'SIM-REF-1234',
          isSimulated: true,
          createdAt: '2026-12-13T10:35:00.000Z'
        }
      ]
    };

    let current = paidSession;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_HOST });
      if (url.endsWith(`/groups/${GROUP_ID}`)) return okJson({ group: MOCK_GROUP_DETAIL });
      if (url.endsWith(`/pay/sessions/${SESSION_ID}`)) return okJson({ session: current });
      if (url.endsWith(`/pay/sessions/${SESSION_ID}/refunds`) && init?.method === 'POST') {
        current = refundedSession;
        return okJson({ session: refundedSession }, 201);
      }
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={[`/pay/sessions/${SESSION_ID}/refunds`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    const submitRefundBtn = await screen.findByRole('button', {
      name: /Record Simulated Refund/i
    });
    fireEvent.click(submitRefundBtn);
    expect(await screen.findByText(/SIM-REF-1234/i)).toBeInTheDocument();
  });
});
