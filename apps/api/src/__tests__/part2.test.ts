import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { InMemoryTestStore } from '../repositories/memory.store.js';

describe('Part 2 — Authentication, Profiles & Group Management API', () => {
  it('returns 503 DATABASE_NOT_CONFIGURED when PostgreSQL is not configured', async () => {
    const appWithoutDb = createApp();
    const res = await request(appWithoutDb).post('/api/v1/auth/register').send({
      fullName: 'No DB User',
      email: 'nodb@example.com',
      password: 'Password123'
    });

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('DATABASE_NOT_CONFIGURED');
  });

  it('supports registration, login, session persistence, logout, and profile updates', async () => {
    const app = createApp({ dataStore: new InMemoryTestStore() });
    const agent = request.agent(app);

    // Invalid registration payload -> 400 validation error
    const badReg = await agent.post('/api/v1/auth/register').send({
      fullName: 'A',
      email: 'not-an-email',
      password: 'short'
    });
    expect(badReg.status).toBe(400);
    expect(badReg.body.error.code).toBe('VALIDATION_ERROR');

    // Valid registration
    const reg = await agent.post('/api/v1/auth/register').send({
      fullName: 'Alex Rivera',
      email: 'alex@squadchoice.dev',
      password: 'Password123',
      foodBudget: 30,
      dietaryPreferences: ['Vegetarian'],
      favouriteCuisines: ['Indian', 'Italian']
    });
    expect(reg.status).toBe(201);
    expect(reg.body.success).toBe(true);
    expect(reg.body.data.user.email).toBe('alex@squadchoice.dev');
    expect(reg.body.data.user.passwordHash).toBeUndefined();
    expect(reg.body.data.user.profile.foodBudget).toBe(30);

    // Duplicate email -> 409
    const dupReg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Alex Clone',
      email: 'ALEX@squadchoice.dev',
      password: 'Password123'
    });
    expect(dupReg.status).toBe(409);
    expect(dupReg.body.error.code).toBe('EMAIL_ALREADY_EXISTS');

    // Persistent session cookie works on /auth/me
    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.profile.fullName).toBe('Alex Rivera');

    // Update profile
    const profilePatch = await agent.patch('/api/v1/users/me').send({
      fullName: 'Alex Rivera Jr',
      avatarUrl: 'preset:sage',
      foodBudget: 42.5,
      dietaryPreferences: ['Vegetarian', 'Gluten-Free'],
      favouriteCuisines: ['Japanese'],
      foodRestrictions: ['Peanut Allergy']
    });
    expect(profilePatch.status).toBe(200);
    expect(profilePatch.body.data.user.profile).toMatchObject({
      fullName: 'Alex Rivera Jr',
      avatarUrl: 'preset:sage',
      foodBudget: 42.5,
      dietaryPreferences: ['Vegetarian', 'Gluten-Free'],
      favouriteCuisines: ['Japanese'],
      foodRestrictions: ['Peanut Allergy']
    });

    // Logout clears session
    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.data.loggedOut).toBe(true);

    const meAfterLogout = await agent.get('/api/v1/auth/me');
    expect(meAfterLogout.status).toBe(401);

    // Wrong password rejected
    const badLogin = await agent.post('/api/v1/auth/login').send({
      email: 'alex@squadchoice.dev',
      password: 'WrongPassword1'
    });
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.error.code).toBe('INVALID_CREDENTIALS');

    // Valid login restores session
    const goodLogin = await agent.post('/api/v1/auth/login').send({
      email: 'alex@squadchoice.dev',
      password: 'Password123'
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.data.user.profile.fullName).toBe('Alex Rivera Jr');
  });

  it('enforces group creation, invitation joining, HOST vs MEMBER roles, removal, and leaving', async () => {
    const app = createApp({ dataStore: new InMemoryTestStore() });
    const hostAgent = request.agent(app);
    const memberAgent = request.agent(app);
    const outsiderAgent = request.agent(app);

    // Register Host, Member, and Outsider
    const hostReg = await hostAgent.post('/api/v1/auth/register').send({
      fullName: 'Maya Host',
      email: 'maya@squadchoice.dev',
      password: 'Password123',
      foodBudget: 35,
      dietaryPreferences: ['Halal']
    });
    const hostId = hostReg.body.data.user.id as string;

    const memberReg = await memberAgent.post('/api/v1/auth/register').send({
      fullName: 'Sam Member',
      email: 'sam@squadchoice.dev',
      password: 'Password123',
      foodBudget: 25,
      foodRestrictions: ['Shellfish Allergy']
    });
    const memberId = memberReg.body.data.user.id as string;

    await outsiderAgent.post('/api/v1/auth/register').send({
      fullName: 'Jordan Outsider',
      email: 'jordan@squadchoice.dev',
      password: 'Password123'
    });

    // Host creates a group
    const createGroup = await hostAgent.post('/api/v1/groups').send({
      name: 'Friday Dinner Crew',
      description: 'Weekly team dinner',
      maxBudgetPerPerson: 40
    });
    expect(createGroup.status).toBe(201);
    const groupId = createGroup.body.data.group.id as string;
    const initialCode = createGroup.body.data.group.invitations[0].code as string;
    const initialInviteId = createGroup.body.data.group.invitations[0].id as string;
    expect(createGroup.body.data.group.currentUserRole).toBe('HOST');
    expect(initialCode).toMatch(/^SQD-/);

    // Outsider cannot read group
    const outsiderGet = await outsiderAgent.get(`/api/v1/groups/${groupId}`);
    expect(outsiderGet.status).toBe(403);
    expect(outsiderGet.body.error.code).toBe('GROUP_ACCESS_DENIED');

    // Member previews invitation and joins
    const preview = await memberAgent.get(`/api/v1/invitations/${initialCode}`);
    expect(preview.status).toBe(200);
    expect(preview.body.data.invitation.groupName).toBe('Friday Dinner Crew');
    expect(preview.body.data.invitation.alreadyMember).toBe(false);

    const joinRes = await memberAgent.post('/api/v1/groups/join').send({ code: initialCode });
    expect(joinRes.status).toBe(200);
    expect(joinRes.body.data.group.currentUserRole).toBe('MEMBER');
    expect(joinRes.body.data.group.memberCount).toBe(2);

    // Duplicate join rejected
    const dupJoin = await memberAgent.post('/api/v1/groups/join').send({ code: initialCode });
    expect(dupJoin.status).toBe(409);
    expect(dupJoin.body.error.code).toBe('ALREADY_GROUP_MEMBER');

    // MEMBER is blocked from HOST actions on backend
    const memberPatchGroup = await memberAgent.patch(`/api/v1/groups/${groupId}`).send({
      name: 'Hijacked Group'
    });
    expect(memberPatchGroup.status).toBe(403);
    expect(memberPatchGroup.body.error.code).toBe('HOST_PERMISSION_REQUIRED');

    const memberCreateInvite = await memberAgent
      .post(`/api/v1/groups/${groupId}/invitations`)
      .send({});
    expect(memberCreateInvite.status).toBe(403);

    const memberRemoveHost = await memberAgent.delete(
      `/api/v1/groups/${groupId}/members/${hostId}`
    );
    expect(memberRemoveHost.status).toBe(403);

    // HOST updates group settings
    const hostPatch = await hostAgent.patch(`/api/v1/groups/${groupId}`).send({
      name: 'Friday Feast Squad',
      maxBudgetPerPerson: 45
    });
    expect(hostPatch.status).toBe(200);
    expect(hostPatch.body.data.group.name).toBe('Friday Feast Squad');
    expect(hostPatch.body.data.group.maxBudgetPerPerson).toBe(45);

    // HOST generates a new invitation and revokes the old one
    const newInviteRes = await hostAgent
      .post(`/api/v1/groups/${groupId}/invitations`)
      .send({});
    expect(newInviteRes.status).toBe(201);
    const secondCode = newInviteRes.body.data.invitation.code as string;

    const revokeRes = await hostAgent.patch(
      `/api/v1/groups/${groupId}/invitations/${initialInviteId}/revoke`
    );
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.data.invitation.isActive).toBe(false);

    // Outsider cannot join using revoked code
    const revokedJoin = await outsiderAgent.post('/api/v1/groups/join').send({ code: initialCode });
    expect(revokedJoin.status).toBe(410);
    expect(revokedJoin.body.error.code).toBe('INVITATION_REVOKED');

    // Host cannot leave while other members exist
    const hostLeaveBlocked = await hostAgent.post(`/api/v1/groups/${groupId}/leave`);
    expect(hostLeaveBlocked.status).toBe(400);
    expect(hostLeaveBlocked.body.error.code).toBe('HOST_CANNOT_LEAVE_WITH_MEMBERS');

    // Host removes member
    const removeRes = await hostAgent.delete(`/api/v1/groups/${groupId}/members/${memberId}`);
    expect(removeRes.status).toBe(200);
    expect(removeRes.body.data.group.memberCount).toBe(1);

    const removedAccess = await memberAgent.get(`/api/v1/groups/${groupId}`);
    expect(removedAccess.status).toBe(403);

    // Member rejoins with active second code and leaves voluntarily
    const rejoin = await memberAgent.post('/api/v1/groups/join').send({ code: secondCode });
    expect(rejoin.status).toBe(200);

    const leaveRes = await memberAgent.post(`/api/v1/groups/${groupId}/leave`);
    expect(leaveRes.status).toBe(200);
    expect(leaveRes.body.data).toEqual({ left: true, groupDeleted: false });

    // Host disbands group
    const deleteRes = await hostAgent.delete(`/api/v1/groups/${groupId}`);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.data.deleted).toBe(true);
  });
});
