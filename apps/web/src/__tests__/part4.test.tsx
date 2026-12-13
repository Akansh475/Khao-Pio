import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type {
  AuthUserDto,
  DiningCostEstimateDto,
  DiningPlanDto,
  GroupDetailDto,
  GroupPreferenceSummaryDto,
  GroupSummaryDto,
  RestaurantDto,
  VotingSessionDto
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
const PLAN_ID = '66666666-6666-4666-8666-666666666666';

const MOCK_RESTAURANT: RestaurantDto = {
  id: 'demo-olive-courtyard',
  externalId: 'demo-olive-courtyard',
  providerId: 'demo-curated-provider',
  isDemoData: true,
  sourceLabel: 'Demo Catalog (Simulated Data)',
  name: 'Olive & Ember Courtyard',
  description: 'Sunlit Mediterranean kitchen with shareable mezze and vegan bowls.',
  images: ['data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3C%2Fsvg%3E'],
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
  offers: [
    {
      id: 'offer-olive-10',
      title: 'Demo Group Mezze Offer (10% off)',
      description: 'Simulated 10% group table discount.',
      discountPercent: 10,
      discountFlatAmount: null,
      isDemoOffer: true,
      termsNote: 'Demo offer only.'
    }
  ],
  dietaryCompatibility: {
    vegetarianFriendlyVerified: true,
    veganOptionsVerified: true,
    supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
    supportedRestrictions: ['Halal', 'Gluten-Free', 'Dairy-Free'],
    allergenWarnings: [],
    keyIngredients: ['Olives']
  },
  ambienceTags: ['Group-Friendly Sharing'],
  reservationHandoff: {
    supportsExternalBooking: true,
    bookingProviderName: 'External Booking Partner (Demo Link)',
    bookingUrl: 'https://example.com/reserve/olive-and-ember-courtyard',
    websiteUrl: 'https://example.com/venues/olive-and-ember',
    phone: '+1 (555) 014-2280',
    handoffNotice:
      'Reservations are completed externally on the booking partner site. SquadChoice does not confirm table availability.'
  },
  costProfile: {
    estimatedFoodCostPerPerson: 22,
    taxRatePercent: 8.5,
    serviceChargePercent: 10,
    assumptions: ['Based on shared appetizer + main dish per diner.']
  }
};

const MOCK_COST_ESTIMATE: DiningCostEstimateDto = {
  currency: 'USD',
  partySize: 4,
  foodCostPerPerson: 22,
  taxRatePercent: 8.5,
  taxAmountPerPerson: 1.87,
  serviceChargePercent: 10,
  serviceChargePerPerson: 2.2,
  appliedOfferTitle: 'Demo Group Mezze Offer (10% off)',
  discountPerPerson: 2.2,
  totalEstimatedPerPerson: 23.87,
  estimatedGroupTotal: 95.48,
  isEstimate: true,
  isDemoEstimate: true,
  assumptions: [
    'Based on shared appetizer + main dish per diner.',
    'Payment split and settlement are handled separately in SquadPay (Part 6).'
  ]
};

const MOCK_GROUP_SUMMARY: GroupSummaryDto = {
  id: GROUP_ID,
  name: 'Friday Dinner Crew',
  description: 'Shared dining crew',
  maxBudgetPerPerson: 35,
  role: 'HOST',
  memberCount: 2,
  host: { userId: MOCK_HOST.id, fullName: 'Maya Host', avatarUrl: 'preset:coral' },
  activeInvitationCode: 'JOIN99',
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z'
};

const MOCK_GROUP_DETAIL: GroupDetailDto = {
  id: GROUP_ID,
  name: 'Friday Dinner Crew',
  description: 'Shared dining crew',
  maxBudgetPerPerson: 35,
  currentUserRole: 'HOST',
  host: { userId: MOCK_HOST.id, fullName: 'Maya Host', avatarUrl: 'preset:coral' },
  memberCount: 2,
  members: [],
  invitations: [],
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z'
};

const MOCK_PREF_SUMMARY: GroupPreferenceSummaryDto = {
  groupId: GROUP_ID,
  groupName: 'Friday Dinner Crew',
  totalMembers: 2,
  submittedCount: 2,
  compatibilityIndex: 88,
  hardConstraints: {
    allergies: ['Peanut Allergy'],
    strictDietaryRestrictions: ['Dairy-Free'],
    dietaryFloor: 'vegan',
    groupMaxBudgetPerPerson: 35,
    effectiveMaxBudgetPerPerson: 25,
    lowestIndividualBudget: 25,
    highestIndividualBudget: 35,
    excludedIngredients: ['Olives']
  },
  softPreferences: {
    rankedCuisines: [{ name: 'Mediterranean', count: 2, share: 100 }],
    rankedFoodCategories: [],
    rankedAmbience: [],
    additionalNotes: []
  },
  conflicts: [],
  memberPreferences: [],
  updatedAt: '2026-12-13T10:00:00.000Z'
};

const MOCK_TIE_VOTING: VotingSessionDto = {
  id: '77777777-7777-4777-8777-777777777777',
  groupId: GROUP_ID,
  createdByUserId: MOCK_HOST.id,
  title: 'Friday Dinner Vote',
  description: 'Pick one venue',
  ecosystem: 'squad-dine',
  status: 'CLOSED',
  singleChoice: true,
  closesAt: null,
  closedAt: '2026-12-13T11:00:00.000Z',
  isExpired: false,
  totalVotes: 2,
  eligibleVotersCount: 2,
  userVotedOptionId: 'opt-1',
  winningOptionIds: ['opt-1', 'opt-2'],
  options: [
    {
      id: 'opt-1',
      votingSessionId: '77777777-7777-4777-8777-777777777777',
      recommendationResultId: null,
      title: 'Olive & Ember Courtyard',
      description: 'Mediterranean • $23.87/person',
      sortOrder: 0,
      voteCount: 1,
      voteShare: 50
    },
    {
      id: 'opt-2',
      votingSessionId: '77777777-7777-4777-8777-777777777777',
      recommendationResultId: null,
      title: 'Greenleaf Harvest Table',
      description: 'American • $20.23/person',
      sortOrder: 1,
      voteCount: 1,
      voteShare: 50
    }
  ],
  createdAt: '2026-12-13T10:30:00.000Z'
};

const MOCK_PLAN_TIE: DiningPlanDto = {
  id: PLAN_ID,
  groupId: GROUP_ID,
  groupName: 'Friday Dinner Crew',
  createdByUserId: MOCK_HOST.id,
  title: 'Friday Team Dinner',
  diningDate: '2026-12-20',
  preferredTime: '19:30',
  locationArea: 'Downtown',
  partySize: 4,
  maxBudgetPerPerson: 28,
  effectiveBudgetCapPerPerson: 25,
  maxDistanceKm: 5,
  occasion: 'Sprint Launch',
  additionalRequirements: '',
  status: 'VOTING',
  recommendationSessionId: null,
  votingSessionId: MOCK_TIE_VOTING.id,
  votingSession: MOCK_TIE_VOTING,
  votingOutcome: 'TIE',
  tiedShortlistItemIds: ['item-1', 'item-2'],
  selectedShortlistItemId: null,
  selectedItem: null,
  handoffStatus: 'NOT_STARTED',
  handoffExternalUrl: null,
  handoffOpenedAt: null,
  handoffNotes: '',
  shortlist: [
    {
      id: 'item-1',
      diningPlanId: PLAN_ID,
      restaurantId: MOCK_RESTAURANT.id,
      votingOptionId: 'opt-1',
      rank: 1,
      restaurant: MOCK_RESTAURANT,
      costEstimate: MOCK_COST_ESTIMATE,
      overallCompatibilityScore: 91,
      fairnessScore: 94,
      budgetCompatibilityScore: 92,
      dietaryCompatibilityScore: 100,
      preferenceCompatibilityScore: 88,
      membersSatisfiedCount: 2,
      totalMembersEvaluated: 2,
      reasons: ['Matches Mediterranean preference for Maya, Sam.'],
      compromises: ['Sam dislikes Olives.'],
      excludedAllergens: ['Peanut Allergy'],
      hardConstraintsPassed: true,
      createdAt: '2026-12-13T10:15:00.000Z'
    },
    {
      id: 'item-2',
      diningPlanId: PLAN_ID,
      restaurantId: 'demo-greenleaf-table',
      votingOptionId: 'opt-2',
      rank: 2,
      restaurant: { ...MOCK_RESTAURANT, id: 'demo-greenleaf-table', name: 'Greenleaf Harvest Table' },
      costEstimate: { ...MOCK_COST_ESTIMATE, totalEstimatedPerPerson: 20.23 },
      overallCompatibilityScore: 86,
      fairnessScore: 89,
      budgetCompatibilityScore: 100,
      dietaryCompatibilityScore: 100,
      preferenceCompatibilityScore: 76,
      membersSatisfiedCount: 2,
      totalMembersEvaluated: 2,
      reasons: ['Nut-free and vegan safe.'],
      compromises: [],
      excludedAllergens: ['Peanut Allergy'],
      hardConstraintsPassed: true,
      createdAt: '2026-12-13T10:15:00.000Z'
    }
  ],
  preferenceSummary: MOCK_PREF_SUMMARY,
  aiMode: 'deterministic-fallback',
  aiProviderLabel: 'deterministic-engine',
  aiFallbackReason: 'AI_API_KEY is not configured; shortlisted using deterministic fairness scoring.',
  providerMeta: {
    providerId: 'demo-curated-provider',
    mode: 'demo',
    label: 'Demo Restaurant Catalog (Simulated Data)',
    isDemo: true,
    message: 'Displaying clearly labelled demo restaurants.'
  },
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:30:00.000Z'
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

describe('Part 4 — SquadDine Frontend Flows', () => {
  it('renders SquadDine dashboard with groups and dining plans', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_HOST });
      if (url.endsWith('/groups')) return okJson({ groups: [MOCK_GROUP_SUMMARY] });
      if (url.endsWith('/dine/plans')) return okJson({ plans: [MOCK_PLAN_TIE] });
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={['/dine']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText('Your Squad Dining Plans (1)')).toBeInTheDocument();
    expect(screen.getByText('Friday Team Dinner')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Dining Plan for Friday Dinner Crew/i })).toBeInTheDocument();
  });

  it('validates and submits the Create Dining Plan form', async () => {
    const createMock = vi.fn().mockResolvedValue(okJson({ plan: MOCK_PLAN_TIE }, 201));

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_HOST });
      if (url.endsWith('/groups')) return okJson({ groups: [MOCK_GROUP_SUMMARY] });
      if (url.endsWith(`/groups/${GROUP_ID}`)) return okJson({ group: MOCK_GROUP_DETAIL });
      if (url.endsWith(`/groups/${GROUP_ID}/dine/plans`) && init?.method === 'POST') {
        return createMock();
      }
      if (url.endsWith(`/groups/${GROUP_ID}/dine/plans/${PLAN_ID}`)) {
        return okJson({ plan: MOCK_PLAN_TIE });
      }
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={[`/groups/${GROUP_ID}/dine/new`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    const titleInput = await screen.findByLabelText(/Dining plan title/i);
    fireEvent.change(titleInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Dining Plan/i }));

    expect(
      await screen.findByText('Plan title must be at least 2 characters.')
    ).toBeInTheDocument();
    expect(createMock).not.toHaveBeenCalled();

    fireEvent.change(titleInput, { target: { value: 'Sprint Celebration Dinner' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Dining Plan/i }));

    expect(await screen.findByText(/SquadAI Group Constraints/i)).toBeInTheDocument();
    expect(createMock).toHaveBeenCalledTimes(1);
  });

  it('renders restaurant discovery filters, demo notices, and restaurant detail cost & handoff', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_HOST });
      if (url.includes('/dine/restaurants/demo-olive-courtyard')) {
        return okJson({
          restaurant: MOCK_RESTAURANT,
          provider: MOCK_PLAN_TIE.providerMeta,
          costEstimate: MOCK_COST_ESTIMATE
        });
      }
      if (url.includes('/dine/restaurants')) {
        return okJson({
          restaurants: [MOCK_RESTAURANT],
          totalCount: 1,
          provider: MOCK_PLAN_TIE.providerMeta
        });
      }
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={['/dine/discover']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText('Olive & Ember Courtyard')).toBeInTheDocument();
    expect(screen.getByText(/Demo Restaurant Data Notice/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /View Details/i }));

    expect(await screen.findByText(/Estimated Dining Cost/i)).toBeInTheDocument();
    expect(screen.getByText('$23.87')).toBeInTheDocument();
    expect(screen.getByText(/Completed Externally — No Automatic Confirmation/i)).toBeInTheDocument();
  });

  it('handles tie resolution, selected winner cost breakdown, and reservation handoff on DiningPlanDetailPage', async () => {
    const selectedPlan: DiningPlanDto = {
      ...MOCK_PLAN_TIE,
      status: 'RESTAURANT_SELECTED',
      votingOutcome: 'WINNER_SELECTED',
      tiedShortlistItemIds: [],
      selectedShortlistItemId: 'item-1',
      selectedItem: MOCK_PLAN_TIE.shortlist[0]
    };

    const handoffPlan: DiningPlanDto = {
      ...selectedPlan,
      status: 'HANDOFF_INITIATED',
      handoffStatus: 'EXTERNAL_LINK_OPENED',
      handoffExternalUrl: MOCK_RESTAURANT.reservationHandoff.bookingUrl,
      handoffOpenedAt: '2026-12-13T11:10:00.000Z'
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return okJson({ user: MOCK_HOST });
      if (url.endsWith(`/groups/${GROUP_ID}`)) return okJson({ group: MOCK_GROUP_DETAIL });
      if (url.endsWith(`/groups/${GROUP_ID}/dine/plans/${PLAN_ID}`)) {
        return okJson({ plan: MOCK_PLAN_TIE });
      }
      if (url.endsWith('/select-winner') && init?.method === 'POST') {
        return okJson({ plan: selectedPlan });
      }
      if (url.endsWith('/handoff') && init?.method === 'POST') {
        return okJson({ plan: handoffPlan });
      }
      return okJson({});
    });

    render(
      <MemoryRouter initialEntries={[`/groups/${GROUP_ID}/dine/${PLAN_ID}`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Voting Ended in a Tie/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Select Olive & Ember Courtyard/i }));

    expect(
      await screen.findByRole('heading', { name: /Selected Restaurant: Olive & Ember Courtyard/i })
    ).toBeInTheDocument();
    expect(screen.getByText('$95.48')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /Proceed to External Booking/i }));
    expect(await screen.findByText('Handoff Initiated (External)')).toBeInTheDocument();
  });
});
