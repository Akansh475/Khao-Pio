import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { getDatabaseConfig } from '../config/database.js';
import { parseEnv } from '../config/env.js';
import { DatabaseClient } from '../db/client.js';
import { ExternalRestRestaurantProvider } from '../providers/restaurantProvider.js';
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

describe('Part 7 Milestone 5 — Security, Production Env & Edge-Case Verification', () => {
  it('enforces production env rules (custom 32+ char JWT secret, DATABASE_URL, explicit non-wildcard CORS, valid URLs)', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        DATABASE_URL: '',
        JWT_SECRET: 'short-secret',
        CORS_ORIGIN: '*'
      })
    ).toThrow(/Invalid environment configuration/i);

    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/squadchoice',
        JWT_SECRET: 'a-very-strong-production-secret-over-32-chars',
        CORS_ORIGIN: 'https://app.squadchoice.example',
        AI_BASE_URL: 'not-a-valid-url'
      })
    ).toThrow(/AI_BASE_URL/i);

    const validProd = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/squadchoice',
      JWT_SECRET: 'a-very-strong-production-secret-over-32-chars',
      CORS_ORIGIN: 'https://app.squadchoice.example'
    });
    expect(validProd.DB_SSL_REJECT_UNAUTHORIZED).toBe(true);
    expect(validProd.CORS_ORIGIN).toBe('https://app.squadchoice.example');
  });

  it('rejects unconfigured CORS origins and enforces 429 rate limits when enabled', async () => {
    const store = new InMemoryTestStore();
    const app = createApp({
      dataStore: store,
      enableRateLimit: true,
      rateLimitMaxAuth: 2,
      rateLimitWindowMs: 60_000
    });

    // CORS should NOT reflect unconfigured origin
    const corsRes = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://evil-attacker.example');
    expect(corsRes.headers['access-control-allow-origin']).toBeUndefined();

    // First 2 login calls allowed (return 401 invalid credentials), 3rd is throttled (429)
    const r1 = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'Password123' });
    expect(r1.status).toBe(401);

    const r2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'Password123' });
    expect(r2.status).toBe(401);

    const r3 = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'Password123' });
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(r3.headers['retry-after']).toBeDefined();
  });

  it('sanitizes unsafe javascript: reservation URLs returned by an external restaurant provider', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          restaurants: [
            {
              id: 'ext-1',
              externalId: 'ext-1',
              name: 'External Bistro',
              description: 'Test',
              images: [],
              locationArea: 'Downtown',
              address: '100 Main St',
              distanceKm: 1.5,
              cuisine: 'Italian',
              cuisines: ['Italian'],
              category: 'Casual',
              priceTier: '$$',
              estimatedPricePerPerson: 22,
              rating: 4.5,
              reviewCount: 40,
              dietaryTags: [],
              supportedDiets: ['omnivore'],
              allergenExclusions: [],
              menuHighlights: ['Pasta'],
              offers: [],
              supportsDineIn: true,
              supportsDelivery: true,
              deliveryFee: 3,
              estimatedTaxRate: 0.08,
              packagingFee: 1,
              reservationHandoff: {
                supportsExternalBooking: true,
                bookingProviderName: 'Partner',
                bookingUrl: 'javascript:alert(1)',
                websiteUrl: 'data:text/html,<script>alert(1)</script>',
                phone: '555-0100',
                handoffNotice: 'Demo'
              }
            }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const provider = new ExternalRestRestaurantProvider(
      { apiKey: 'key', baseUrl: 'https://api.partner.example', timeoutMs: 3000 },
      mockFetch
    );
    const result = await provider.searchRestaurants({});
    expect(result.restaurants).toHaveLength(1);
    expect(result.restaurants[0].reservationHandoff.bookingUrl).toBeNull();
    expect(result.restaurants[0].reservationHandoff.websiteUrl).toBeNull();
  });

  it('handles concurrent create-order requests idempotently, voting expiration, and order cancellation', async () => {
    const store = new InMemoryTestStore();
    const app = createApp({ dataStore: store });
    const hostAgent = request.agent(app);
    const memberAgent = request.agent(app);

    await hostAgent.post('/api/v1/auth/register').send({
      fullName: 'Race Host',
      email: 'race-host@squadchoice.test',
      password: 'Password123',
      foodBudget: 40
    });
    await memberAgent.post('/api/v1/auth/register').send({
      fullName: 'Race Member',
      email: 'race-member@squadchoice.test',
      password: 'Password123',
      foodBudget: 40
    });

    const grp = await hostAgent.post('/api/v1/groups').send({
      name: 'Concurrency Crew',
      description: 'Race & lifecycle tests',
      maxBudgetPerPerson: 40
    });
    const groupId = grp.body.data.group.id as string;
    const inviteCode = grp.body.data.group.invitations[0].code as string;
    await memberAgent.post('/api/v1/groups/join').send({ code: inviteCode });

    // Create dining plan & run voting with expiry materialization
    const planRes = await hostAgent.post(`/api/v1/groups/${groupId}/dine/plans`).send({
      title: 'Friday Lunch',
      diningDate: '2026-12-26',
      preferredTime: '13:00',
      locationArea: 'Downtown',
      partySize: 2,
      maxBudgetPerPerson: 30,
      maxDistanceKm: 5
    });
    const planId = planRes.body.data.plan.id as string;
    const shortlistRes = await hostAgent.post(
      `/api/v1/groups/${groupId}/dine/plans/${planId}/shortlist`
    );
    const firstItemId = shortlistRes.body.data.plan.shortlist[0].id as string;

    await hostAgent
      .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/select-winner`)
      .send({ shortlistItemId: firstItemId });

    // Concurrent duplicate create-order calls must resolve cleanly without throwing 409
    const [o1, o2] = await Promise.all([
      hostAgent
        .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/create-order`)
        .send({ fulfillmentType: 'PICKUP' }),
      hostAgent
        .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/create-order`)
        .send({ fulfillmentType: 'PICKUP' })
    ]);
    expect([200, 201]).toContain(o1.status);
    expect([200, 201]).toContain(o2.status);
    expect(o1.body.data.order.id).toBe(o2.body.data.order.id);
    expect([o1.body.data.created, o2.body.data.created].filter(Boolean)).toHaveLength(1);

    // Cancel the order and confirm cart mutations are rejected cleanly
    const orderId = o1.body.data.order.id as string;
    const cancelRes = await hostAgent
      .post(`/api/v1/orders/${orderId}/cancel`)
      .send({ reason: 'Squad rescheduled' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.order.status).toBe('CANCELLED');

    const lockCancelled = await hostAgent.post(`/api/v1/orders/${orderId}/lock`).send({});
    expect(lockCancelled.status).toBe(409);

    // Standalone group voting expiration via materializeExpiredSessions
    const voteSessionRes = await hostAgent.post(`/api/v1/groups/${groupId}/voting`).send({
      title: 'Quick Snack Poll',
      durationMinutes: 1,
      options: [{ title: 'Tacos' }, { title: 'Bowls' }]
    });
    const votingSessionId = voteSessionRes.body.data.session.id as string;
    const rawSession = store.votingSessions.get(votingSessionId)!;
    rawSession.closesAt = new Date(Date.now() - 5000).toISOString();
    await store.materializeExpiredSessions();

    const fetchedPoll = await hostAgent.get(`/api/v1/groups/${groupId}/voting/${votingSessionId}`);
    expect(fetchedPoll.body.data.session.status).toBe('CLOSED');
    expect(fetchedPoll.body.data.session.isExpired).toBe(true);
  });
});

describePg('Part 7 Milestone 5 — Complete End-to-End Multi-User PostgreSQL Journey', () => {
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

  it('executes full E2E flow across Auth, Groups, SquadAI, SquadDine, Voting, SquadOrder, and SquadPay in PostgreSQL', async () => {
    const app = createApp({ dataStore: pgStore });
    const hostAgent = request.agent(app);
    const memberAgent = request.agent(app);
    const guestAgent = request.agent(app);
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    // A. Auth: Register, unauthorized guard, logout, login with invalid + valid credentials
    const unauthRes = await request(app).get('/api/v1/groups');
    expect(unauthRes.status).toBe(401);

    const hostReg = await hostAgent.post('/api/v1/auth/register').send({
      fullName: 'E2E Host',
      email: `e2e-host-${suffix}@squadchoice.test`,
      password: 'Password123',
      foodBudget: 40
    });
    expect(hostReg.status).toBe(201);
    const hostId = hostReg.body.data.user.id as string;
    createdUserIds.push(hostId);

    // Logout & re-login verify
    const logoutRes = await hostAgent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);
    const afterLogout = await hostAgent.get('/api/v1/auth/me');
    expect(afterLogout.status).toBe(401);

    const badLogin = await hostAgent.post('/api/v1/auth/login').send({
      email: `e2e-host-${suffix}@squadchoice.test`,
      password: 'WrongPassword123'
    });
    expect(badLogin.status).toBe(401);

    const goodLogin = await hostAgent.post('/api/v1/auth/login').send({
      email: `e2e-host-${suffix}@squadchoice.test`,
      password: 'Password123'
    });
    expect(goodLogin.status).toBe(200);

    const memberReg = await memberAgent.post('/api/v1/auth/register').send({
      fullName: 'E2E Vegan Member',
      email: `e2e-member-${suffix}@squadchoice.test`,
      password: 'Password123',
      foodBudget: 25
    });
    expect(memberReg.status).toBe(201);
    const memberId = memberReg.body.data.user.id as string;
    createdUserIds.push(memberId);

    const guestReg = await guestAgent.post('/api/v1/auth/register').send({
      fullName: 'E2E Leaving Guest',
      email: `e2e-guest-${suffix}@squadchoice.test`,
      password: 'Password123',
      foodBudget: 35
    });
    expect(guestReg.status).toBe(201);
    const guestId = guestReg.body.data.user.id as string;
    createdUserIds.push(guestId);

    // B. Groups: Create, Join via invite, HOST vs MEMBER, remove/leave, preferences
    const grpRes = await hostAgent.post('/api/v1/groups').send({
      name: `E2E Dinner Squad ${suffix}`,
      description: 'Complete Milestone 5 verification group',
      maxBudgetPerPerson: 35
    });
    expect(grpRes.status).toBe(201);
    const groupId = grpRes.body.data.group.id as string;
    createdGroupIds.push(groupId);
    const inviteCode = grpRes.body.data.group.invitations[0].code as string;

    const previewRes = await memberAgent.get(`/api/v1/invitations/${inviteCode}`);
    expect(previewRes.status).toBe(200);

    expect((await memberAgent.post('/api/v1/groups/join').send({ code: inviteCode })).status).toBe(200);
    expect((await guestAgent.post('/api/v1/groups/join').send({ code: inviteCode })).status).toBe(200);

    // Non-host cannot update group settings
    expect(
      (await memberAgent.patch(`/api/v1/groups/${groupId}`).send({ name: 'Hijacked' })).status
    ).toBe(403);

    // Guest leaves cleanly
    expect((await guestAgent.post(`/api/v1/groups/${groupId}/leave`)).status).toBe(200);

    // C. Group Preferences & SquadAI
    const prefRes = await memberAgent.put(`/api/v1/groups/${groupId}/preferences/me`).send({
      dietaryStyle: 'vegan',
      foodAllergies: ['Peanut'],
      preferredCuisines: ['Mediterranean'],
      maxIndividualBudget: 25
    });
    expect(prefRes.status).toBe(200);

    const summaryRes = await hostAgent.get(`/api/v1/groups/${groupId}/preferences`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.summary.hardConstraints.dietaryFloor).toBe('vegan');
    expect(summaryRes.body.data.summary.hardConstraints.effectiveMaxBudgetPerPerson).toBe(25);
    expect(summaryRes.body.data.summary.hardConstraints.allergies).toContain('Peanut');

    const aiRecRes = await hostAgent
      .post(`/api/v1/groups/${groupId}/recommendations`)
      .send({ ecosystem: 'shared' });
    expect(aiRecRes.status).toBe(201);
    expect(aiRecRes.body.data.session.results.length).toBeGreaterThan(0);

    // D. SquadDine: Plan -> Discover -> Shortlist -> Voting -> Winner -> SquadOrder Handoff
    const planRes = await hostAgent.post(`/api/v1/groups/${groupId}/dine/plans`).send({
      title: 'Friday Night Feast',
      diningDate: '2026-12-27',
      preferredTime: '19:30',
      locationArea: 'Downtown',
      partySize: 2,
      maxBudgetPerPerson: 25,
      maxDistanceKm: 10
    });
    expect(planRes.status).toBe(201);
    const planId = planRes.body.data.plan.id as string;

    const discoverRes = await hostAgent.get('/api/v1/dine/restaurants?cuisine=Mediterranean');
    expect(discoverRes.status).toBe(200);
    expect(discoverRes.body.data.restaurants.length).toBeGreaterThan(0);

    const shortlistRes = await hostAgent.post(
      `/api/v1/groups/${groupId}/dine/plans/${planId}/shortlist`
    );
    expect(shortlistRes.status).toBe(200);
    const shortlist = shortlistRes.body.data.plan.shortlist as Array<{
      id: string;
      restaurant: { id: string };
    }>;
    expect(shortlist.length).toBeGreaterThanOrEqual(2);

    const voteStartRes = await hostAgent.post(
      `/api/v1/groups/${groupId}/dine/plans/${planId}/voting`
    );
    expect(voteStartRes.status).toBe(201);
    const voteOptions = voteStartRes.body.data.plan.votingSession.options as Array<{ id: string }>;

    expect(
      (
        await hostAgent
          .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/voting/vote`)
          .send({ optionId: voteOptions[0].id })
      ).status
    ).toBe(200);
    expect(
      (
        await memberAgent
          .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/voting/vote`)
          .send({ optionId: voteOptions[0].id })
      ).status
    ).toBe(200);
    // Duplicate vote blocked
    expect(
      (
        await memberAgent
          .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/voting/vote`)
          .send({ optionId: voteOptions[1].id })
      ).status
    ).toBe(409);

    const closeVoteRes = await hostAgent.post(
      `/api/v1/groups/${groupId}/dine/plans/${planId}/voting/close`
    );
    expect(closeVoteRes.status).toBe(200);
    expect(closeVoteRes.body.data.plan.votingOutcome).toBe('WINNER_SELECTED');

    // Hand off dining plan into SquadOrder
    const createOrderRes = await hostAgent
      .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/create-order`)
      .send({ fulfillmentType: 'DELIVERY', deliveryAddress: '450 E2E Oak Ave' });
    expect([200, 201]).toContain(createOrderRes.status);
    const orderId = createOrderRes.body.data.order.id as string;
    const restaurantId = createOrderRes.body.data.order.restaurant.id as string;

    // E. SquadOrder: Join -> Add/Update/Delete cart -> Allergy & Budget checks -> Lock -> Place -> Tracking
    await memberAgent.post(`/api/v1/orders/${orderId}/join`).send({});
    const menuRes = await hostAgent.get(`/api/v1/order/restaurants/${restaurantId}/menu`);
    const allItems = (
      menuRes.body.data.menu.categories as Array<{
        items: Array<{
          id: string;
          name: string;
          price: number;
          isAvailable: boolean;
          isVegan: boolean;
          allergens: string[];
        }>;
      }>
    ).flatMap((c) => c.items);

    const sortedItems = [...allItems].sort((a, b) => a.price - b.price);
    const memberSafeItem = sortedItems.find(
      (i) => i.isAvailable && i.isVegan && !i.allergens.some((a) => /peanut/i.test(a)) && i.price <= 25
    )!;
    const hostSafeItem = sortedItems.find((i) => i.isAvailable && i.price * 2 <= 25)!;
    expect(memberSafeItem).toBeDefined();
    expect(hostSafeItem).toBeDefined();

    // Non-vegan item blocked for vegan member
    const nonVeganItem = allItems.find((i) => i.isAvailable && !i.isVegan);
    if (nonVeganItem) {
      const blockedDietary = await memberAgent
        .post(`/api/v1/orders/${orderId}/cart/items`)
        .send({ menuItemId: nonVeganItem.id, quantity: 1 });
      expect(blockedDietary.status).toBeGreaterThanOrEqual(400);
    }

    // Add, update, remove cart item flow
    const addHost = await hostAgent
      .post(`/api/v1/orders/${orderId}/cart/items`)
      .send({ menuItemId: hostSafeItem.id, quantity: 1 });
    expect(addHost.status).toBe(201);
    const hostCartRes = await hostAgent.get(`/api/v1/orders/${orderId}/cart/me`);
    expect(hostCartRes.status).toBe(200);
    const hostCartItemId = hostCartRes.body.data.participant.items[0].id as string;

    const addMember = await memberAgent
      .post(`/api/v1/orders/${orderId}/cart/items`)
      .send({ menuItemId: memberSafeItem.id, quantity: 1 });
    expect(addMember.status).toBe(201);
    const memberCartRes = await memberAgent.get(`/api/v1/orders/${orderId}/cart/me`);
    expect(memberCartRes.status).toBe(200);
    const memberCartItemId = memberCartRes.body.data.participant.items[0].id as string;

    // Budget cap enforcement: adding huge quantity exceeding $25 individual budget fails
    const overBudget = await memberAgent
      .patch(`/api/v1/orders/${orderId}/cart/items/${memberCartItemId}`)
      .send({ quantity: 5 });
    expect(overBudget.status).toBeGreaterThanOrEqual(400);

    // Update & delete test item on Host, then re-add 2
    expect(
      (
        await hostAgent
          .patch(`/api/v1/orders/${orderId}/cart/items/${hostCartItemId}`)
          .send({ quantity: 2 })
      ).status
    ).toBe(200);
    expect(
      (await hostAgent.delete(`/api/v1/orders/${orderId}/cart/items/${hostCartItemId}`)).status
    ).toBe(200);
    expect(
      (
        await hostAgent
          .post(`/api/v1/orders/${orderId}/cart/items`)
          .send({ menuItemId: hostSafeItem.id, quantity: 1 })
      ).status
    ).toBe(201);

    // Cost breakdown, lock, late mutation rejection, place, tracking advance
    const breakdownRes = await hostAgent.get(`/api/v1/orders/${orderId}/cost-breakdown`);
    expect(breakdownRes.status).toBe(200);
    expect(breakdownRes.body.data.costBreakdown.finalEstimatedTotal).toBeGreaterThan(0);

    const lockRes = await hostAgent.post(`/api/v1/orders/${orderId}/lock`).send({});
    expect(lockRes.status).toBe(200);
    expect(lockRes.body.data.order.status).toBe('LOCKED');

    const postLockEdit = await memberAgent
      .post(`/api/v1/orders/${orderId}/cart/items`)
      .send({ menuItemId: memberSafeItem.id, quantity: 1 });
    expect(postLockEdit.status).toBe(409);

    const placeRes = await hostAgent.post(`/api/v1/orders/${orderId}/place`).send({});
    expect(placeRes.status).toBe(200);
    expect(placeRes.body.data.order.status).toBe('PLACED');

    const advRes = await hostAgent.post(`/api/v1/orders/${orderId}/tracking/advance`).send({});
    expect(advRes.status).toBe(200);

    // F. SquadPay: Create session -> Switch strategies -> Reminders -> Fail/Retry/Success -> Duplicate Checkout -> Partial Refund -> Ledger
    const payCreate = await hostAgent.post('/api/v1/pay/sessions').send({
      orderId,
      splitStrategy: 'EQUAL_SPLIT'
    });
    expect(payCreate.status).toBe(201);
    const paySessionId = payCreate.body.data.session.id as string;
    expect(payCreate.body.data.session.reconciliation.isAllocationReconciled).toBe(true);

    // Switch through HOST_PAYS and ITEM_WISE cleanly before payments
    const hostPaysRes = await hostAgent
      .post(`/api/v1/pay/sessions/${paySessionId}/strategy`)
      .send({ splitStrategy: 'HOST_PAYS' });
    expect(hostPaysRes.status).toBe(200);
    expect(hostPaysRes.body.data.session.reconciliation.isAllocationReconciled).toBe(true);

    const itemWiseRes = await hostAgent
      .post(`/api/v1/pay/sessions/${paySessionId}/strategy`)
      .send({ splitStrategy: 'ITEM_WISE' });
    expect(itemWiseRes.status).toBe(200);
    expect(itemWiseRes.body.data.session.reconciliation.isAllocationReconciled).toBe(true);

    // Reminder + failed payment + retry success + idempotent replay
    expect(
      (
        await hostAgent
          .post(`/api/v1/pay/sessions/${paySessionId}/reminders`)
          .send({ targetUserId: memberId, message: 'Friendly nudge' })
      ).status
    ).toBe(201);

    const failPay = await memberAgent
      .post(`/api/v1/pay/sessions/${paySessionId}/checkout`)
      .send({
        idempotencyKey: `e2e-fail-${suffix}`,
        paymentMethodPlaceholder: 'DEMO_UPI_SIMULATOR',
        simulateOutcome: 'failure'
      });
    expect(failPay.status).toBe(200);
    expect(failPay.body.data.attempt.status).toBe('FAILED');

    const memberOkKey = `e2e-member-ok-${suffix}`;
    const memberOk = await memberAgent
      .post(`/api/v1/pay/sessions/${paySessionId}/checkout`)
      .send({
        idempotencyKey: memberOkKey,
        paymentMethodPlaceholder: 'DEMO_UPI_SIMULATOR',
        simulateOutcome: 'success'
      });
    expect(memberOk.status).toBe(200);
    expect(memberOk.body.data.session.status).toBe('PARTIALLY_PAID');

    // Duplicate checkout with a NEW key for an already-settled allocation must fail cleanly
    const dupPay = await memberAgent
      .post(`/api/v1/pay/sessions/${paySessionId}/checkout`)
      .send({
        idempotencyKey: `e2e-member-dup-${suffix}`,
        paymentMethodPlaceholder: 'DEMO_UPI_SIMULATOR',
        simulateOutcome: 'success'
      });
    expect(dupPay.status).toBe(409);

    const hostOk = await hostAgent
      .post(`/api/v1/pay/sessions/${paySessionId}/checkout`)
      .send({
        idempotencyKey: `e2e-host-ok-${suffix}`,
        paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
        simulateOutcome: 'success'
      });
    expect(hostOk.status).toBe(200);
    expect(hostOk.body.data.session.status).toBe('PAID');

    // Simulated partial refund with idempotency key
    const refundKey = `e2e-refund-${suffix}`;
    const refundRes = await hostAgent
      .post(`/api/v1/pay/sessions/${paySessionId}/refunds`)
      .send({
        targetUserId: memberId,
        amountCents: 100,
        reason: 'E2E partial refund check',
        idempotencyKey: refundKey
      });
    expect(refundRes.status).toBe(201);
    expect(refundRes.body.data.session.status).toBe('PARTIALLY_REFUNDED');

    // Ledger audit verification
    const ledgerRes = await hostAgent.get(`/api/v1/pay/sessions/${paySessionId}/ledger`);
    expect(ledgerRes.status).toBe(200);
    const eventTypes = ledgerRes.body.data.ledgerEntries.map((e: { eventType: string }) => e.eventType);
    expect(eventTypes).toContain('OBLIGATION_CREATED');
    expect(eventTypes).toContain('PAYMENT_SIMULATION_FAILED');
    expect(eventTypes).toContain('PAYMENT_SIMULATION_SUCCEEDED');
    expect(eventTypes).toContain('PAYMENT_REFUNDED');
  });
});
