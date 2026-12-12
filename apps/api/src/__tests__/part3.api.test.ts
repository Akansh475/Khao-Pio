import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { InMemoryTestStore } from '../repositories/memory.store.js';

describe('Part 3 — SquadAI & Group Voting API Integration', () => {
  async function setupGroupWithUsers() {
    const app = createApp({ dataStore: new InMemoryTestStore() });
    const hostAgent = request.agent(app);
    const memberAgent = request.agent(app);
    const outsiderAgent = request.agent(app);

    const hostReg = await hostAgent.post('/api/v1/auth/register').send({
      fullName: 'Maya Host',
      email: 'maya@squad.test',
      password: 'Password123',
      foodBudget: 35,
      favouriteCuisines: ['Mediterranean', 'Indian']
    });
    const hostId = hostReg.body.data.user.id as string;

    const memberReg = await memberAgent.post('/api/v1/auth/register').send({
      fullName: 'Sam Member',
      email: 'sam@squad.test',
      password: 'Password123',
      foodBudget: 20,
      dietaryPreferences: ['Vegan'],
      foodRestrictions: ['Peanut Allergy']
    });
    const memberId = memberReg.body.data.user.id as string;

    await outsiderAgent.post('/api/v1/auth/register').send({
      fullName: 'Jordan Outsider',
      email: 'jordan@squad.test',
      password: 'Password123'
    });

    const groupRes = await hostAgent.post('/api/v1/groups').send({
      name: 'Product Team Lunch',
      description: 'Shared team lunch',
      maxBudgetPerPerson: 35
    });
    const groupId = groupRes.body.data.group.id as string;
    const inviteCode = groupRes.body.data.group.invitations[0].code as string;

    await memberAgent.post('/api/v1/groups/join').send({ code: inviteCode });

    return { app, hostAgent, memberAgent, outsiderAgent, hostId, memberId, groupId };
  }

  it('enforces member preference ownership, aggregates constraints, and persists recommendations', async () => {
    const { hostAgent, memberAgent, outsiderAgent, hostId, memberId, groupId } =
      await setupGroupWithUsers();

    // Outsider blocked from reading group preferences
    const outsiderPrefs = await outsiderAgent.get(`/api/v1/groups/${groupId}/preferences`);
    expect(outsiderPrefs.status).toBe(403);

    // Member cannot edit another member's preferences
    const crossEdit = await memberAgent
      .put(`/api/v1/groups/${groupId}/preferences/${hostId}`)
      .send({
        preferredCuisines: ['Thai'],
        dietaryStyle: 'omnivore'
      });
    expect(crossEdit.status).toBe(403);
    expect(crossEdit.body.error.code).toBe('PREFERENCE_MODIFICATION_FORBIDDEN');

    // Member updates own preferences
    const memberUpdate = await memberAgent
      .put(`/api/v1/groups/${groupId}/preferences/me`)
      .send({
        preferredCuisines: ['Mediterranean'],
        dietaryStyle: 'vegan',
        dietaryRestrictions: ['Dairy-Free'],
        foodAllergies: ['Peanut Allergy'],
        maxIndividualBudget: 18,
        preferredFoodCategories: ['Small Plates & Mezze'],
        dislikedIngredients: ['Mushrooms'],
        ambiencePreferences: ['Group-Friendly Sharing'],
        additionalNotes: 'Prefer mild spice'
      });
    expect(memberUpdate.status).toBe(200);
    expect(memberUpdate.body.data.preference.userId).toBe(memberId);
    expect(memberUpdate.body.data.summary.hardConstraints.effectiveMaxBudgetPerPerson).toBe(18);
    expect(memberUpdate.body.data.summary.hardConstraints.dietaryFloor).toBe('vegan');

    // Host updates own preferences
    const hostUpdate = await hostAgent
      .put(`/api/v1/groups/${groupId}/preferences/me`)
      .send({
        preferredCuisines: ['Mediterranean', 'Thai'],
        dietaryStyle: 'omnivore',
        dietaryRestrictions: [],
        foodAllergies: [],
        maxIndividualBudget: 32,
        preferredFoodCategories: ['Small Plates & Mezze'],
        dislikedIngredients: [],
        ambiencePreferences: ['Group-Friendly Sharing'],
        additionalNotes: ''
      });
    expect(hostUpdate.status).toBe(200);

    // Generate recommendations
    const recRes = await hostAgent
      .post(`/api/v1/groups/${groupId}/recommendations`)
      .send({ ecosystem: 'squad-dine', maxResults: 4 });
    expect(recRes.status).toBe(201);

    const session = recRes.body.data.session;
    expect(session.mode).toBe('deterministic-fallback');
    expect(session.results.length).toBeGreaterThan(0);
    expect(session.results[0].cuisine).toBe('Mediterranean');
    expect(session.results[0].estimatedBudgetPerPerson).toBeLessThanOrEqual(18);
    expect(session.results.some((r: { cuisine: string }) => r.cuisine === 'Thai')).toBe(false);

    // Fetch saved recommendation session by ID
    const detailRes = await memberAgent.get(
      `/api/v1/groups/${groupId}/recommendations/${session.id}`
    );
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.session.id).toBe(session.id);
  });

  it('enforces voting permissions, duplicate vote prevention, closing, and winner computation', async () => {
    const { hostAgent, memberAgent, outsiderAgent, groupId } = await setupGroupWithUsers();

    // MEMBER cannot create voting session
    const memberCreateVote = await memberAgent.post(`/api/v1/groups/${groupId}/voting`).send({
      title: 'Unauthorized Poll',
      options: [{ title: 'Option A' }, { title: 'Option B' }]
    });
    expect(memberCreateVote.status).toBe(403);
    expect(memberCreateVote.body.error.code).toBe('HOST_PERMISSION_REQUIRED');

    // HOST creates voting session
    const createRes = await hostAgent.post(`/api/v1/groups/${groupId}/voting`).send({
      title: 'Friday Lunch Final Call',
      description: 'Pick one option',
      ecosystem: 'shared',
      durationMinutes: 60,
      options: [
        { title: 'Mediterranean Mezze & Grill' },
        { title: 'Fresh Taco & Harvest Bowl' }
      ]
    });
    expect(createRes.status).toBe(201);
    const votingId = createRes.body.data.session.id as string;
    const optA = createRes.body.data.session.options[0].id as string;
    const optB = createRes.body.data.session.options[1].id as string;

    // Outsider cannot vote
    const outsiderVote = await outsiderAgent
      .post(`/api/v1/groups/${groupId}/voting/${votingId}/vote`)
      .send({ optionId: optA });
    expect(outsiderVote.status).toBe(403);

    // Host and Member vote for Option A
    const hostVote = await hostAgent
      .post(`/api/v1/groups/${groupId}/voting/${votingId}/vote`)
      .send({ optionId: optA });
    expect(hostVote.status).toBe(200);
    expect(hostVote.body.data.session.totalVotes).toBe(1);
    expect(hostVote.body.data.session.userVotedOptionId).toBe(optA);

    // Duplicate vote blocked
    const dupVote = await hostAgent
      .post(`/api/v1/groups/${groupId}/voting/${votingId}/vote`)
      .send({ optionId: optB });
    expect(dupVote.status).toBe(409);
    expect(dupVote.body.error.code).toBe('DUPLICATE_VOTE');

    // Member votes for Option A
    const memberVote = await memberAgent
      .post(`/api/v1/groups/${groupId}/voting/${votingId}/vote`)
      .send({ optionId: optA });
    expect(memberVote.status).toBe(200);
    expect(memberVote.body.data.session.totalVotes).toBe(2);
    expect(memberVote.body.data.session.options[0].voteCount).toBe(2);
    expect(memberVote.body.data.session.options[0].voteShare).toBe(100);

    // Member cannot close voting session
    const memberClose = await memberAgent.post(
      `/api/v1/groups/${groupId}/voting/${votingId}/close`
    );
    expect(memberClose.status).toBe(403);

    // Host closes voting session -> winner finalized
    const closeRes = await hostAgent.post(
      `/api/v1/groups/${groupId}/voting/${votingId}/close`
    );
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.data.session.status).toBe('CLOSED');
    expect(closeRes.body.data.session.winningOptionIds).toEqual([optA]);

    // Voting on closed session rejected
    const closedVote = await memberAgent
      .post(`/api/v1/groups/${groupId}/voting/${votingId}/vote`)
      .send({ optionId: optB });
    expect(closedVote.status).toBe(400);
    expect(closedVote.body.error.code).toBe('VOTING_SESSION_CLOSED');
  });
});
