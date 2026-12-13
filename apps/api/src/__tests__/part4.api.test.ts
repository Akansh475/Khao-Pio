import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { ExternalRestRestaurantProvider } from '../providers/restaurantProvider.js';
import { InMemoryTestStore } from '../repositories/memory.store.js';

describe('Part 4 — SquadDine End-to-End API Integration', () => {
  async function setupSquad() {
    const app = createApp({ dataStore: new InMemoryTestStore() });
    const hostAgent = request.agent(app);
    const memberAgent = request.agent(app);
    const outsiderAgent = request.agent(app);

    await hostAgent.post('/api/v1/auth/register').send({
      fullName: 'Maya Host',
      email: 'maya-dine@squad.test',
      password: 'Password123',
      foodBudget: 35,
      favouriteCuisines: ['Mediterranean', 'Mexican']
    });

    await memberAgent.post('/api/v1/auth/register').send({
      fullName: 'Sam Member',
      email: 'sam-dine@squad.test',
      password: 'Password123',
      foodBudget: 24,
      dietaryPreferences: ['Vegan'],
      foodRestrictions: ['Peanut Allergy']
    });

    await outsiderAgent.post('/api/v1/auth/register').send({
      fullName: 'Alex Outsider',
      email: 'alex-dine@squad.test',
      password: 'Password123'
    });

    const groupRes = await hostAgent.post('/api/v1/groups').send({
      name: 'Friday SquadDine Crew',
      description: 'Weekly dinner test squad',
      maxBudgetPerPerson: 35
    });
    const groupId = groupRes.body.data.group.id as string;
    const inviteCode = groupRes.body.data.group.invitations[0].code as string;
    await memberAgent.post('/api/v1/groups/join').send({ code: inviteCode });

    await memberAgent.put(`/api/v1/groups/${groupId}/preferences/me`).send({
      preferredCuisines: ['Mediterranean'],
      dietaryStyle: 'vegan',
      dietaryRestrictions: ['Dairy-Free'],
      foodAllergies: ['Peanut Allergy'],
      maxIndividualBudget: 24,
      preferredFoodCategories: ['Small Plates & Mezze'],
      dislikedIngredients: [],
      ambiencePreferences: ['Group-Friendly Sharing'],
      additionalNotes: ''
    });

    return { app, hostAgent, memberAgent, outsiderAgent, groupId };
  }

  it('validates dining plan inputs and enforces group HOST vs MEMBER vs outsider permissions', async () => {
    const { hostAgent, memberAgent, outsiderAgent, groupId } = await setupSquad();

    // Invalid payload rejected
    const badPlan = await hostAgent.post(`/api/v1/groups/${groupId}/dine/plans`).send({
      title: 'X',
      diningDate: 'not-a-date',
      preferredTime: '99:99',
      locationArea: '',
      partySize: 0,
      maxBudgetPerPerson: -5,
      maxDistanceKm: 0
    });
    expect(badPlan.status).toBe(400);
    expect(badPlan.body.error.code).toBe('VALIDATION_ERROR');

    // Member cannot create a dining plan
    const memberCreate = await memberAgent.post(`/api/v1/groups/${groupId}/dine/plans`).send({
      title: 'Member Attempt',
      diningDate: '2026-12-20',
      preferredTime: '19:30',
      locationArea: 'Downtown',
      partySize: 4,
      maxBudgetPerPerson: 28,
      maxDistanceKm: 5
    });
    expect(memberCreate.status).toBe(403);
    expect(memberCreate.body.error.code).toBe('HOST_PERMISSION_REQUIRED');

    // Host creates valid dining plan
    const created = await hostAgent.post(`/api/v1/groups/${groupId}/dine/plans`).send({
      title: 'Friday Team Dinner',
      diningDate: '2026-12-20',
      preferredTime: '19:30',
      locationArea: 'Downtown',
      partySize: 4,
      maxBudgetPerPerson: 26,
      maxDistanceKm: 5,
      occasion: 'Sprint Launch'
    });
    expect(created.status).toBe(201);
    const planId = created.body.data.plan.id as string;
    expect(created.body.data.plan.effectiveBudgetCapPerPerson).toBe(24);

    // Outsider blocked from reading plan
    const outsiderRead = await outsiderAgent.get(`/api/v1/groups/${groupId}/dine/plans/${planId}`);
    expect(outsiderRead.status).toBe(403);

    // Member can read plan
    const memberRead = await memberAgent.get(`/api/v1/groups/${groupId}/dine/plans/${planId}`);
    expect(memberRead.status).toBe(200);
    expect(memberRead.body.data.plan.title).toBe('Friday Team Dinner');
  });

  it('runs the full SquadDine flow: discovery, SquadAI shortlist, voting, duplicate-vote guard, cost estimate & reservation handoff', async () => {
    const { hostAgent, memberAgent, groupId } = await setupSquad();

    // Discovery search & restaurant detail
    const discoverRes = await hostAgent.get(
      '/api/v1/dine/restaurants?cuisine=Mediterranean&vegetarianFriendlyOnly=true'
    );
    expect(discoverRes.status).toBe(200);
    expect(discoverRes.body.data.provider.isDemo).toBe(true);
    expect(discoverRes.body.data.restaurants.length).toBeGreaterThan(0);

    const firstVenueId = discoverRes.body.data.restaurants[0].id as string;
    const detailRes = await hostAgent.get(`/api/v1/dine/restaurants/${firstVenueId}?partySize=4`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.costEstimate.partySize).toBe(4);
    expect(detailRes.body.data.restaurant.reservationHandoff.handoffNotice).toBeTruthy();

    // Create dining plan
    const planRes = await hostAgent.post(`/api/v1/groups/${groupId}/dine/plans`).send({
      title: 'SquadDine Integration Dinner',
      diningDate: '2026-12-21',
      preferredTime: '20:00',
      locationArea: 'Downtown',
      partySize: 4,
      maxBudgetPerPerson: 28,
      maxDistanceKm: 5
    });
    const planId = planRes.body.data.plan.id as string;

    // Generate SquadAI shortlist (member blocked, host succeeds)
    const memberShortlist = await memberAgent.post(
      `/api/v1/groups/${groupId}/dine/plans/${planId}/shortlist`
    );
    expect(memberShortlist.status).toBe(403);

    const shortlistRes = await hostAgent.post(
      `/api/v1/groups/${groupId}/dine/plans/${planId}/shortlist`
    );
    expect(shortlistRes.status).toBe(200);
    const shortlistedPlan = shortlistRes.body.data.plan;
    expect(shortlistedPlan.status).toBe('SHORTLISTED');
    expect(shortlistedPlan.shortlist.length).toBeGreaterThanOrEqual(2);
    for (const item of shortlistedPlan.shortlist) {
      expect(item.hardConstraintsPassed).toBe(true);
      expect(item.restaurant.estimatedPricePerPerson).toBeLessThanOrEqual(24);
      expect(item.reasons.length).toBeGreaterThan(0);
    }

    // Cannot record handoff before winner selected
    const earlyHandoff = await hostAgent
      .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/handoff`)
      .send({ action: 'external_link_opened' });
    expect(earlyHandoff.status).toBe(400);

    // Start group restaurant voting
    const voteStart = await hostAgent.post(
      `/api/v1/groups/${groupId}/dine/plans/${planId}/voting`
    );
    expect(voteStart.status).toBe(201);
    const votingSession = voteStart.body.data.plan.votingSession;
    expect(votingSession.status).toBe('OPEN');
    const firstOptId = votingSession.options[0].id as string;

    // Both host and member vote for option 0
    const hostVote = await hostAgent
      .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/voting/vote`)
      .send({ optionId: firstOptId });
    expect(hostVote.status).toBe(200);

    // Duplicate vote blocked
    const dupVote = await hostAgent
      .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/voting/vote`)
      .send({ optionId: firstOptId });
    expect(dupVote.status).toBe(409);
    expect(dupVote.body.error.code).toBe('DUPLICATE_VOTE');

    const memberVote = await memberAgent
      .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/voting/vote`)
      .send({ optionId: firstOptId });
    expect(memberVote.status).toBe(200);
    expect(memberVote.body.data.plan.votingSession.totalVotes).toBe(2);

    // Host closes voting -> single winner automatically selected
    const closeRes = await hostAgent.post(
      `/api/v1/groups/${groupId}/dine/plans/${planId}/voting/close`
    );
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.data.plan.status).toBe('RESTAURANT_SELECTED');
    expect(closeRes.body.data.plan.votingOutcome).toBe('WINNER_SELECTED');
    expect(closeRes.body.data.plan.selectedItem).not.toBeNull();
    expect(closeRes.body.data.plan.selectedItem.costEstimate.isEstimate).toBe(true);

    // Reservation handoff
    const handoffRes = await hostAgent
      .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/handoff`)
      .send({ action: 'external_link_opened', notes: 'Opened partner link' });
    expect(handoffRes.status).toBe(200);
    expect(handoffRes.body.data.plan.status).toBe('HANDOFF_INITIATED');
    expect(handoffRes.body.data.plan.handoffStatus).toBe('EXTERNAL_LINK_OPENED');
  });

  it('handles voting ties and no-vote situations cleanly', async () => {
    const { hostAgent, memberAgent, groupId } = await setupSquad();

    const planRes = await hostAgent.post(`/api/v1/groups/${groupId}/dine/plans`).send({
      title: 'Tie & No-Vote Test Plan',
      diningDate: '2026-12-22',
      preferredTime: '19:00',
      locationArea: 'Downtown',
      partySize: 2,
      maxBudgetPerPerson: 24,
      maxDistanceKm: 5
    });
    const planId = planRes.body.data.plan.id as string;

    const shortlistRes = await hostAgent.post(
      `/api/v1/groups/${groupId}/dine/plans/${planId}/shortlist`
    );
    const shortlist = shortlistRes.body.data.plan.shortlist;

    // 1. No-vote test: start and immediately close voting
    await hostAgent.post(`/api/v1/groups/${groupId}/dine/plans/${planId}/voting`);
    const noVoteClose = await hostAgent.post(
      `/api/v1/groups/${groupId}/dine/plans/${planId}/voting/close`
    );
    expect(noVoteClose.body.data.plan.votingOutcome).toBe('NO_VOTES');
    expect(noVoteClose.body.data.plan.selectedItem).toBeNull();

    // 2. Tie test: start a new voting round and split votes 1-1
    const tieStart = await hostAgent.post(
      `/api/v1/groups/${groupId}/dine/plans/${planId}/voting`
    );
    const opts = tieStart.body.data.plan.votingSession.options;
    await hostAgent
      .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/voting/vote`)
      .send({ optionId: opts[0].id });
    await memberAgent
      .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/voting/vote`)
      .send({ optionId: opts[1].id });

    const tieClose = await hostAgent.post(
      `/api/v1/groups/${groupId}/dine/plans/${planId}/voting/close`
    );
    expect(tieClose.body.data.plan.votingOutcome).toBe('TIE');
    expect(tieClose.body.data.plan.tiedShortlistItemIds).toHaveLength(2);
    expect(tieClose.body.data.plan.selectedItem).toBeNull();

    // Tie-breaker rejects a non-tied item if shortlist has >=3 items
    if (shortlist.length >= 3) {
      const nonTiedId = shortlist[2].id as string;
      const badTieBreak = await hostAgent
        .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/select-winner`)
        .send({ shortlistItemId: nonTiedId });
      expect(badTieBreak.status).toBe(400);
      expect(badTieBreak.body.error.code).toBe('INVALID_TIE_BREAKER_SELECTION');
    }

    // Host picks one of the tied items
    const tiedId = tieClose.body.data.plan.tiedShortlistItemIds[0] as string;
    const winRes = await hostAgent
      .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/select-winner`)
      .send({ shortlistItemId: tiedId });
    expect(winRes.status).toBe(200);
    expect(winRes.body.data.plan.votingOutcome).toBe('WINNER_SELECTED');
    expect(winRes.body.data.plan.selectedShortlistItemId).toBe(tiedId);
  });

  it('returns unavailable status gracefully when external restaurant provider fails', async () => {
    const failingFetch = vi.fn().mockRejectedValue(new Error('Network down'));
    const provider = new ExternalRestRestaurantProvider(
      { apiKey: 'secret-key', baseUrl: 'https://places.example.test', timeoutMs: 1000 },
      failingFetch
    );
    const app = createApp({
      dataStore: new InMemoryTestStore(),
      restaurantProvider: provider
    });

    const res = await request(app).get('/api/v1/dine/restaurants');
    expect(res.status).toBe(200);
    expect(res.body.data.restaurants).toEqual([]);
    expect(res.body.data.provider.mode).toBe('unavailable');
  });
});
