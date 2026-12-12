import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type {
  AuthUserDto,
  GroupDetailDto,
  GroupPreferenceSummaryDto,
  RecommendationSessionDto,
  VotingSessionDto
} from '@squadchoice/shared';
import { AppRoutes } from '../App';

const MOCK_HOST: AuthUserDto = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'maya@squadchoice.dev',
  createdAt: '2026-12-12T10:00:00.000Z',
  profile: {
    fullName: 'Maya Host',
    avatarUrl: 'preset:coral',
    foodBudget: 35,
    dietaryPreferences: [],
    favouriteCuisines: ['Mediterranean'],
    foodRestrictions: [],
    updatedAt: '2026-12-12T10:00:00.000Z'
  }
};

const GROUP_ID = '22222222-2222-4222-8222-222222222222';

const MOCK_SUMMARY: GroupPreferenceSummaryDto = {
  groupId: GROUP_ID,
  groupName: 'Friday Dinner Crew',
  totalMembers: 2,
  submittedCount: 2,
  compatibilityIndex: 78,
  hardConstraints: {
    allergies: ['Peanut Allergy'],
    strictDietaryRestrictions: ['Dairy-Free'],
    dietaryFloor: 'vegan',
    groupMaxBudgetPerPerson: 40,
    effectiveMaxBudgetPerPerson: 22,
    lowestIndividualBudget: 22,
    highestIndividualBudget: 35,
    excludedIngredients: ['Mushrooms']
  },
  softPreferences: {
    rankedCuisines: [{ name: 'Mediterranean', count: 2, share: 100 }],
    rankedFoodCategories: [{ name: 'Small Plates & Mezze', count: 2, share: 100 }],
    rankedAmbience: [{ name: 'Group-Friendly Sharing', count: 1, share: 50 }],
    additionalNotes: []
  },
  conflicts: [
    {
      id: 'dietary-style-mix',
      type: 'dietary',
      severity: 'high',
      summary: 'Mixed plant-based and omnivore dining styles',
      details: 'Group includes vegan and omnivore members.'
    }
  ],
  memberPreferences: [
    {
      groupId: GROUP_ID,
      userId: MOCK_HOST.id,
      fullName: 'Maya Host',
      avatarUrl: 'preset:coral',
      role: 'HOST',
      preferredCuisines: ['Mediterranean'],
      dietaryStyle: 'omnivore',
      dietaryRestrictions: [],
      foodAllergies: [],
      maxIndividualBudget: 35,
      preferredFoodCategories: ['Small Plates & Mezze'],
      dislikedIngredients: [],
      ambiencePreferences: ['Group-Friendly Sharing'],
      additionalNotes: '',
      hasCustomGroupPreferences: true,
      updatedAt: '2026-12-12T10:00:00.000Z'
    },
    {
      groupId: GROUP_ID,
      userId: '33333333-3333-4333-8333-333333333333',
      fullName: 'Sam Vegan',
      avatarUrl: 'preset:sage',
      role: 'MEMBER',
      preferredCuisines: ['Mediterranean'],
      dietaryStyle: 'vegan',
      dietaryRestrictions: ['Dairy-Free'],
      foodAllergies: ['Peanut Allergy'],
      maxIndividualBudget: 22,
      preferredFoodCategories: ['Small Plates & Mezze'],
      dislikedIngredients: ['Mushrooms'],
      ambiencePreferences: [],
      additionalNotes: '',
      hasCustomGroupPreferences: true,
      updatedAt: '2026-12-12T10:05:00.000Z'
    }
  ],
  updatedAt: '2026-12-12T10:05:00.000Z'
};

const MOCK_REC_SESSION: RecommendationSessionDto = {
  id: '44444444-4444-4444-8444-444444444444',
  groupId: GROUP_ID,
  createdByUserId: MOCK_HOST.id,
  ecosystem: 'shared',
  mode: 'deterministic-fallback',
  providerLabel: 'deterministic-engine',
  fallbackReason: 'AI_API_KEY is not configured; generated using the deterministic fairness scoring engine.',
  summarySnapshot: MOCK_SUMMARY,
  results: [
    {
      id: '55555555-5555-4555-8555-555555555555',
      rank: 1,
      title: 'Customizable Mediterranean Mezze & Grill Bowls',
      cuisine: 'Mediterranean',
      category: 'Small Plates & Mezze',
      dietaryTags: ['Vegan-Friendly', 'Dairy-Free'],
      estimatedBudgetPerPerson: 22,
      overallCompatibilityScore: 93,
      membersSatisfiedCount: 2,
      totalMembersEvaluated: 2,
      budgetCompatibilityScore: 82,
      dietaryCompatibilityScore: 92,
      preferenceCompatibilityScore: 98,
      fairnessScore: 97,
      reasons: ['Matches Mediterranean preference for Maya, Sam.'],
      compromises: [],
      excludedAllergens: ['Peanut Allergy'],
      hardConstraintsPassed: true
    }
  ],
  createdAt: '2026-12-12T10:10:00.000Z'
};

const MOCK_GROUP_DETAIL: GroupDetailDto = {
  id: GROUP_ID,
  name: 'Friday Dinner Crew',
  description: 'Shared dining crew',
  maxBudgetPerPerson: 40,
  currentUserRole: 'HOST',
  host: {
    userId: MOCK_HOST.id,
    fullName: 'Maya Host',
    avatarUrl: 'preset:coral'
  },
  memberCount: 2,
  members: [],
  invitations: [],
  createdAt: '2026-12-12T10:00:00.000Z',
  updatedAt: '2026-12-12T10:00:00.000Z'
};

const MOCK_VOTE_OPEN: VotingSessionDto = {
  id: '66666666-6666-4666-8666-666666666666',
  groupId: GROUP_ID,
  createdByUserId: MOCK_HOST.id,
  title: 'Friday Dinner Concept Vote',
  description: 'Pick one option',
  ecosystem: 'shared',
  status: 'OPEN',
  singleChoice: true,
  closesAt: null,
  closedAt: null,
  isExpired: false,
  totalVotes: 0,
  eligibleVotersCount: 2,
  userVotedOptionId: null,
  winningOptionIds: [],
  options: [
    {
      id: '77777777-7777-4777-8777-777777777771',
      votingSessionId: '66666666-6666-4666-8666-666666666666',
      recommendationResultId: null,
      title: 'Mediterranean Mezze & Grill Bowls',
      description: '93% compatibility',
      sortOrder: 0,
      voteCount: 0,
      voteShare: 0
    },
    {
      id: '77777777-7777-4777-8777-777777777772',
      votingSessionId: '66666666-6666-4666-8666-666666666666',
      recommendationResultId: null,
      title: 'Fresh Taco & Harvest Bowl Bar',
      description: '84% compatibility',
      sortOrder: 1,
      voteCount: 0,
      voteShare: 0
    }
  ],
  createdAt: '2026-12-12T10:15:00.000Z'
};

function ok<T>(data: T, status = 200) {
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

describe('Part 3 — SquadAI Preferences, Dashboard & Voting UI', () => {
  it('allows a member to submit group preferences on /groups/:groupId/preferences', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return ok({ user: MOCK_HOST });
      if (url.endsWith(`/groups/${GROUP_ID}/preferences`)) {
        return ok({ summary: MOCK_SUMMARY });
      }
      if (url.endsWith(`/groups/${GROUP_ID}/preferences/me`) && init?.method === 'PUT') {
        return ok({ preference: MOCK_SUMMARY.memberPreferences[0], summary: MOCK_SUMMARY });
      }
      return ok({});
    });

    render(
      <MemoryRouter initialEntries={[`/groups/${GROUP_ID}/preferences`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('heading', { name: 'My preferences for Friday Dinner Crew' })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Save My Group Preferences/i }));

    expect(
      await screen.findByText(/Preferences saved\. SquadAI group compatibility has been recalculated\./i)
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(`/groups/${GROUP_ID}/preferences/me`),
      expect.objectContaining({ method: 'PUT' })
    );
  });

  it('displays SquadAI compatibility, conflicts, and generates explainable recommendations', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return ok({ user: MOCK_HOST });
      if (url.endsWith(`/groups/${GROUP_ID}/preferences`)) {
        return ok({ summary: MOCK_SUMMARY });
      }
      if (url.endsWith(`/groups/${GROUP_ID}/recommendations`) && init?.method === 'POST') {
        return ok({ session: MOCK_REC_SESSION }, 201);
      }
      if (url.endsWith(`/groups/${GROUP_ID}/recommendations`)) {
        return ok({ sessions: [] });
      }
      return ok({});
    });

    render(
      <MemoryRouter initialEntries={[`/groups/${GROUP_ID}/ai`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('heading', {
        name: 'Friday Dinner Crew Compatibility & Recommendations'
      })
    ).toBeInTheDocument();

    expect(screen.getByText('78%')).toBeInTheDocument();
    expect(screen.getByText('$22 / person')).toBeInTheDocument();
    expect(screen.getByText('Mixed plant-based and omnivore dining styles')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Generate Recommendations/i }));

    expect(
      await screen.findByText('Customizable Mediterranean Mezze & Grill Bowls')
    ).toBeInTheDocument();
    expect(screen.getByText('Deterministic Engine Active')).toBeInTheDocument();
    expect(screen.getByText('93%')).toBeInTheDocument();
  });

  it('allows casting a vote and closing a voting session to reveal the winner', async () => {
    const votedSession: VotingSessionDto = {
      ...MOCK_VOTE_OPEN,
      totalVotes: 1,
      userVotedOptionId: MOCK_VOTE_OPEN.options[0].id,
      options: [
        { ...MOCK_VOTE_OPEN.options[0], voteCount: 1, voteShare: 100 },
        MOCK_VOTE_OPEN.options[1]
      ]
    };
    const closedSession: VotingSessionDto = {
      ...votedSession,
      status: 'CLOSED',
      closedAt: '2026-12-12T10:20:00.000Z',
      winningOptionIds: [MOCK_VOTE_OPEN.options[0].id]
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/auth/me')) return ok({ user: MOCK_HOST });
      if (url.endsWith(`/groups/${GROUP_ID}`)) return ok({ group: MOCK_GROUP_DETAIL });
      if (url.endsWith(`/groups/${GROUP_ID}/voting`)) return ok({ sessions: [MOCK_VOTE_OPEN] });
      if (url.endsWith(`/vote`) && init?.method === 'POST') return ok({ session: votedSession });
      if (url.endsWith(`/close`) && init?.method === 'POST') return ok({ session: closedSession });
      return ok({});
    });

    render(
      <MemoryRouter initialEntries={[`/groups/${GROUP_ID}/voting`]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('heading', { name: 'Friday Dinner Crew Voting Sessions' })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: /Mediterranean Mezze & Grill Bowls/i }));
    fireEvent.click(screen.getByRole('button', { name: /Submit Vote/i }));

    expect(await screen.findByText('Vote recorded')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Close Voting/i }));
    expect(await screen.findByText('Winning Option')).toBeInTheDocument();
  });
});
