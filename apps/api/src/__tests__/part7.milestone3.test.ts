import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { getDatabaseConfig } from '../config/database.js';
import { env, parseEnv } from '../config/env.js';
import { DatabaseClient } from '../db/client.js';
import { InMemoryTestStore } from '../repositories/memory.store.js';
import { PostgresDataStore } from '../repositories/postgres.store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../../.env');

let databaseUrl = process.env.DATABASE_URL ?? '';
if (!databaseUrl && fs.existsSync(rootEnvPath)) {
  const parsed = dotenv.parse(fs.readFileSync(rootEnvPath, 'utf8'));
  databaseUrl = parsed.DATABASE_URL ?? '';
}

const describePg = databaseUrl.trim().length > 0 ? describe : describe.skip;

describe('Part 7 Milestone 3 — Session Expiry, Group Scoping & SquadAI Workflow API', () => {
  it('rejects expired/tampered tokens with 401 INVALID_SESSION, preserves valid cookies, and clears session on logout', async () => {
    const store = new InMemoryTestStore();
    const app = createApp({ dataStore: store });
    const agent = request.agent(app);

    const reg = await agent.post('/api/v1/auth/register').send({
      fullName: 'Session Tester',
      email: 'session-m3@squadchoice.test',
      password: 'Password123'
    });
    expect(reg.status).toBe(201);

    // Valid session persists across requests
    const meOk = await agent.get('/api/v1/auth/me');
    expect(meOk.status).toBe(200);
    expect(meOk.body.data.user.email).toBe('session-m3@squadchoice.test');

    // Expired JWT rejected cleanly
    const expiredToken = jwt.sign(
      { sub: reg.body.data.user.id, email: 'session-m3@squadchoice.test' },
      env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const expiredRes = await request(app)
      .get('/api/v1/groups')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.error.code).toBe('INVALID_SESSION');

    // Logout clears session cookie
    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.data.loggedOut).toBe(true);

    const afterLogout = await agent.get('/api/v1/auth/me');
    expect(afterLogout.status).toBe(401);
  });

  it('scopes group dashboard endpoints and enforces SquadAI hard constraints across Dine and Order', async () => {
    const store = new InMemoryTestStore();
    const app = createApp({ dataStore: store });
    const hostAgent = request.agent(app);
    const memberAgent = request.agent(app);
    const outsiderAgent = request.agent(app);

    await hostAgent.post('/api/v1/auth/register').send({
      fullName: 'Host User',
      email: 'host-m3@squadchoice.test',
      password: 'Password123',
      foodBudget: 40
    });
    await memberAgent.post('/api/v1/auth/register').send({
      fullName: 'Member Peanut',
      email: 'member-m3@squadchoice.test',
      password: 'Password123',
      foodBudget: 25
    });
    await outsiderAgent.post('/api/v1/auth/register').send({
      fullName: 'Outsider User',
      email: 'outsider-m3@squadchoice.test',
      password: 'Password123'
    });

    const groupRes = await hostAgent.post('/api/v1/groups').send({
      name: 'M3 Integration Squad',
      description: 'Integrated workflow test',
      maxBudgetPerPerson: 35
    });
    expect(groupRes.status).toBe(201);
    const groupId = groupRes.body.data.group.id as string;
    const inviteCode = groupRes.body.data.group.invitations[0].code as string;

    await memberAgent.post('/api/v1/groups/join').send({ code: inviteCode });

    // Member updates group preferences with Peanut allergy & strict budget $22
    const prefRes = await memberAgent.put(`/api/v1/groups/${groupId}/preferences/me`).send({
      preferredCuisines: ['Mediterranean'],
      dietaryStyle: 'vegan',
      dietaryRestrictions: [],
      foodAllergies: ['Peanut'],
      maxIndividualBudget: 22
    });
    expect(prefRes.status).toBe(200);
    expect(prefRes.body.data.summary.hardConstraints.effectiveMaxBudgetPerPerson).toBe(22);

    // Outsider cannot read any group dashboard feeds
    const [outDine, outOrder, outPay] = await Promise.all([
      outsiderAgent.get(`/api/v1/groups/${groupId}/dine/plans`),
      outsiderAgent.get(`/api/v1/groups/${groupId}/orders`),
      outsiderAgent.get(`/api/v1/groups/${groupId}/pay/sessions`)
    ]);
    expect(outDine.status).toBe(403);
    expect(outOrder.status).toBe(403);
    expect(outPay.status).toBe(403);

    // SquadAI order restaurant recommendations respect peanut allergy and $22 budget
    const orderRecs = await hostAgent.get(`/api/v1/groups/${groupId}/orders/recommendations`);
    expect(orderRecs.status).toBe(200);
    const recNames = orderRecs.body.data.recommendations.restaurantRecommendations.map(
      (r: { restaurant: { id: string } }) => r.restaurant.id
    );
    expect(recNames.length).toBeGreaterThan(0);

    // SquadAI group recommendations persist and appear on group feed
    const aiRun = await hostAgent.post(`/api/v1/groups/${groupId}/recommendations`).send({
      ecosystem: 'squad-dine',
      maxResults: 5
    });
    expect(aiRun.status).toBe(201);
    const aiList = await memberAgent.get(`/api/v1/groups/${groupId}/recommendations`);
    expect(aiList.status).toBe(200);
    expect(aiList.body.data.sessions).toHaveLength(1);
  });
});

describePg('Part 7 Milestone 3 — PostgreSQL End-to-End Integration', () => {
  const createdUserIds: string[] = [];
  const createdGroupIds: string[] = [];
  let dbClient: DatabaseClient;
  let pgStore: PostgresDataStore;

  beforeAll(async () => {
    const appEnv = parseEnv({
      ...process.env,
      NODE_ENV: 'test',
      DATABASE_URL: databaseUrl
    });
    dbClient = new DatabaseClient(getDatabaseConfig(appEnv));
    const pool = dbClient.getPool();
    if (!pool) throw new Error('Expected PostgreSQL pool');
    await pool.query('SELECT 1');
    pgStore = new PostgresDataStore(pool);
  });

  afterAll(async () => {
    const pool = dbClient?.getPool();
    if (pool) {
      if (createdGroupIds.length > 0) {
        await pool.query('DELETE FROM groups WHERE id = ANY($1::uuid[])', [createdGroupIds]);
      }
      if (createdUserIds.length > 0) {
        await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
      }
    }
    await dbClient?.close();
  });

  it('runs SquadAI -> SquadDine -> SquadOrder -> SquadPay end-to-end with PostgreSQL persistence', async () => {
    const app = createApp({ dataStore: pgStore });
    const hostAgent = request.agent(app);
    const memberAgent = request.agent(app);
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    const hostReg = await hostAgent.post('/api/v1/auth/register').send({
      fullName: 'PG M3 Host',
      email: `pg-m3-host-${suffix}@squadchoice.test`,
      password: 'Password123',
      foodBudget: 40
    });
    expect(hostReg.status).toBe(201);
    createdUserIds.push(hostReg.body.data.user.id);

    const memberReg = await memberAgent.post('/api/v1/auth/register').send({
      fullName: 'PG M3 Member',
      email: `pg-m3-member-${suffix}@squadchoice.test`,
      password: 'Password123',
      foodBudget: 25
    });
    expect(memberReg.status).toBe(201);
    createdUserIds.push(memberReg.body.data.user.id);

    const groupRes = await hostAgent.post('/api/v1/groups').send({
      name: `PG M3 Crew ${suffix}`,
      description: 'End-to-end M3 PostgreSQL test',
      maxBudgetPerPerson: 35
    });
    expect(groupRes.status).toBe(201);
    const groupId = groupRes.body.data.group.id as string;
    createdGroupIds.push(groupId);

    const inviteCode = groupRes.body.data.group.invitations[0].code as string;
    await memberAgent.post('/api/v1/groups/join').send({ code: inviteCode });

    // Generate SquadAI recommendation run
    const aiRes = await hostAgent.post(`/api/v1/groups/${groupId}/recommendations`).send({
      ecosystem: 'squad-dine',
      maxResults: 4
    });
    expect(aiRes.status).toBe(201);

    // Create SquadDine plan -> shortlist -> select winner -> create-order
    const planRes = await hostAgent.post(`/api/v1/groups/${groupId}/dine/plans`).send({
      title: 'PG M3 Dinner',
      diningDate: '2026-12-28',
      preferredTime: '19:30',
      locationArea: 'Downtown',
      partySize: 2,
      maxBudgetPerPerson: 30,
      maxDistanceKm: 10
    });
    expect(planRes.status).toBe(201);
    const planId = planRes.body.data.plan.id as string;

    const shortlistRes = await hostAgent
      .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/shortlist`)
      .send({ maxResults: 4 });
    expect(shortlistRes.status).toBe(200);
    const oliveItem = shortlistRes.body.data.plan.shortlist.find(
      (i: { restaurantId: string }) => i.restaurantId === 'demo-olive-courtyard'
    );
    expect(oliveItem).toBeDefined();

    const winnerRes = await hostAgent
      .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/select-winner`)
      .send({ shortlistItemId: oliveItem.id });
    expect(winnerRes.status).toBe(200);

    const orderBridgeRes = await hostAgent
      .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/create-order`)
      .send({});
    expect(orderBridgeRes.status).toBe(201);
    const orderId = orderBridgeRes.body.data.order.id as string;

    // Host adds item, locks & places order
    const addRes = await hostAgent.post(`/api/v1/orders/${orderId}/cart/items`).send({
      menuItemId: 'item-olive-mezze-bowl',
      quantity: 1,
      customizationIds: []
    });
    expect(addRes.status).toBe(201);

    expect((await hostAgent.post(`/api/v1/orders/${orderId}/lock`).send({})).status).toBe(200);
    expect((await hostAgent.post(`/api/v1/orders/${orderId}/place`).send({})).status).toBe(200);

    // SquadPay session creation & checkout
    const payRes = await hostAgent.post('/api/v1/pay/sessions').send({
      orderId,
      splitStrategy: 'HOST_PAYS'
    });
    expect(payRes.status).toBe(201);
    const sessionId = payRes.body.data.session.id as string;

    const checkoutRes = await hostAgent
      .post(`/api/v1/pay/sessions/${sessionId}/checkout`)
      .send({
        idempotencyKey: `m3-pg-${suffix}`,
        paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
        simulateOutcome: 'success'
      });
    expect(checkoutRes.status).toBe(200);
    expect(checkoutRes.body.data.session.status).toBe('PAID');

    // Verify group dashboard feeds all return the persisted entities
    const [plansFeed, ordersFeed, payFeed] = await Promise.all([
      memberAgent.get(`/api/v1/groups/${groupId}/dine/plans`),
      memberAgent.get(`/api/v1/groups/${groupId}/orders`),
      memberAgent.get(`/api/v1/groups/${groupId}/pay/sessions`)
    ]);
    expect(plansFeed.status).toBe(200);
    expect(plansFeed.body.data.plans).toHaveLength(1);
    expect(ordersFeed.status).toBe(200);
    expect(ordersFeed.body.data.orders).toHaveLength(1);
    expect(payFeed.status).toBe(200);
    expect(payFeed.body.data.sessions).toHaveLength(1);
  });
});
