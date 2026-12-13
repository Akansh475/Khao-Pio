import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { getDatabaseConfig } from '../config/database.js';
import { parseEnv } from '../config/env.js';
import { DatabaseClient } from '../db/client.js';
import { errorHandler, isDatabaseUnavailableError } from '../middleware/errorHandler.js';
import type { PaymentProvider } from '../providers/paymentProvider.js';
import { InMemoryTestStore } from '../repositories/memory.store.js';
import { PostgresDataStore } from '../repositories/postgres.store.js';
import type { DataStore } from '../repositories/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../../.env');

let databaseUrl = process.env.DATABASE_URL ?? '';
if (!databaseUrl && fs.existsSync(rootEnvPath)) {
  const parsed = dotenv.parse(fs.readFileSync(rootEnvPath, 'utf8'));
  databaseUrl = parsed.DATABASE_URL ?? '';
}

const describePg = databaseUrl.trim().length > 0 ? describe : describe.skip;

async function setupPlacedOrder(
  app: ReturnType<typeof createApp>,
  suffix: string,
  track?: { userIds: string[]; groupIds: string[] }
) {
  const hostAgent = request.agent(app);
  const memberAgent = request.agent(app);

  const hostRes = await hostAgent.post('/api/v1/auth/register').send({
    fullName: 'M1 Host',
    email: `m1-host-${suffix}@squadchoice.test`,
    password: 'Password123',
    foodBudget: 60
  });
  expect(hostRes.status).toBe(201);
  const hostUserId = hostRes.body.data.user.id as string;
  track?.userIds.push(hostUserId);

  const memberRes = await memberAgent.post('/api/v1/auth/register').send({
    fullName: 'M1 Member',
    email: `m1-member-${suffix}@squadchoice.test`,
    password: 'Password123',
    foodBudget: 40
  });
  expect(memberRes.status).toBe(201);
  const memberUserId = memberRes.body.data.user.id as string;
  track?.userIds.push(memberUserId);

  const groupRes = await hostAgent.post('/api/v1/groups').send({
    name: `M1 Group ${suffix}`,
    description: 'Milestone 1 test group',
    maxBudgetPerPerson: 50
  });
  expect(groupRes.status).toBe(201);
  const groupId = groupRes.body.data.group.id as string;
  track?.groupIds.push(groupId);

  const inviteCode = groupRes.body.data.group.invitations[0].code as string;
  await memberAgent.post('/api/v1/groups/join').send({ code: inviteCode });

  const deadline = new Date(Date.now() + 3600_000).toISOString();
  const orderRes = await hostAgent.post('/api/v1/orders').send({
    groupId,
    restaurantId: 'demo-olive-courtyard',
    title: `M1 Order ${suffix}`,
    orderDeadline: deadline,
    fulfillmentType: 'DELIVERY',
    deliveryAddress: '101 Integrity Ave'
  });
  expect(orderRes.status).toBe(201);
  const orderId = orderRes.body.data.order.id as string;

  await memberAgent.post(`/api/v1/orders/${orderId}/join`).send({});
  const menuRes = await hostAgent.get('/api/v1/order/restaurants/demo-olive-courtyard/menu');
  const available = menuRes.body.data.menu.categories
    .flatMap((c: { items: Array<{ id: string; isAvailable: boolean }> }) => c.items)
    .filter((i: { isAvailable: boolean }) => i.isAvailable);

  await hostAgent.post(`/api/v1/orders/${orderId}/cart/items`).send({
    menuItemId: available[0].id,
    quantity: 1
  });
  await memberAgent.post(`/api/v1/orders/${orderId}/cart/items`).send({
    menuItemId: available[1].id,
    quantity: 1
  });

  await hostAgent.post(`/api/v1/orders/${orderId}/lock`).send({});
  await hostAgent.post(`/api/v1/orders/${orderId}/place`).send({});

  return { groupId, orderId, hostUserId, memberUserId, hostAgent, memberAgent };
}

describe('Part 7 Milestone 1 — Backend Resilience, Refund & Expiration Consistency (InMemory & Unit)', () => {
  it('registers single pg.Pool error listener without crashing and maps unreachable DB errors to 503 DATABASE_UNAVAILABLE', async () => {
    const appEnv = parseEnv({
      ...process.env,
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://postgres:secretpass@127.0.0.1:5999/squadchoice'
    });
    const client = new DatabaseClient(getDatabaseConfig(appEnv));
    const pool1 = client.getPool()!;
    const pool2 = client.getPool()!;
    expect(pool1).toBe(pool2);
    expect(pool1.listenerCount('error')).toBe(1);

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    pool1.emit('error', new Error('simulated idle disconnect postgresql://postgres:secretpass@localhost'));
    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(String(errSpy.mock.calls[0][0])).not.toContain('secretpass');
    errSpy.mockRestore();
    await client.close();

    // Unreachable DB error detection (direct ECONNREFUSED, PG 57P01, and AggregateError)
    const connRefused = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5999'), {
      code: 'ECONNREFUSED'
    });
    const pgShutdown = Object.assign(new Error('terminating connection due to administrator command'), {
      code: '57P01'
    });
    const aggErr = new AggregateError([connRefused], 'All connection attempts failed');
    expect(isDatabaseUnavailableError(connRefused)).toBe(true);
    expect(isDatabaseUnavailableError(pgShutdown)).toBe(true);
    expect(isDatabaseUnavailableError(aggErr)).toBe(true);

    // Express middleware returns HTTP 503 DATABASE_UNAVAILABLE without leaking internals
    const mockErrApp = express();
    mockErrApp.get('/boom', (_req, _res, next) => next(aggErr));
    mockErrApp.use(errorHandler);
    const res = await request(mockErrApp).get('/boom');
    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('DATABASE_UNAVAILABLE');
  });

  it('rejects invalid or failed provider refund statuses without mutating balances or ledger', async () => {
    const store = new InMemoryTestStore();
    const failingRefundProvider: PaymentProvider = {
      providerId: 'test-refund-fail-provider',
      isSimulated: true,
      async executePayment(input) {
        return {
          status: 'SUCCEEDED',
          transactionReference: `SIM-PAY-${input.idempotencyKey}`,
          failureReason: null,
          providerPayload: {}
        };
      },
      async executeRefund() {
        return {
          status: 'FAILED',
          transactionReference: 'SIM-REF-FAIL',
          providerPayload: {}
        };
      }
    };
    const app = createApp({ dataStore: store, paymentProvider: failingRefundProvider });
    const fixture = await setupPlacedOrder(app, 'inmem-fail-refund');

    const sessRes = await fixture.hostAgent.post('/api/v1/pay/sessions').send({
      orderId: fixture.orderId,
      splitStrategy: 'HOST_PAYS'
    });
    const sessionId = sessRes.body.data.session.id as string;

    await fixture.hostAgent.post(`/api/v1/pay/sessions/${sessionId}/checkout`).send({
      idempotencyKey: 'host-pays-ok-1',
      paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
      simulateOutcome: 'success'
    });

    const badRefund = await fixture.hostAgent
      .post(`/api/v1/pay/sessions/${sessionId}/refunds`)
      .send({
        targetUserId: fixture.hostUserId,
        amountCents: 100,
        reason: 'Attempt failing refund'
      });
    expect(badRefund.status).toBe(502);
    expect(badRefund.body.error.code).toBe('INVALID_REFUND_STATUS');

    const checkSess = await fixture.hostAgent.get(`/api/v1/pay/sessions/${sessionId}`);
    expect(checkSess.body.data.session.status).toBe('PAID');
    expect(checkSess.body.data.session.reconciliation.totalRefundedSimulatedCents).toBe(0);
    expect(checkSess.body.data.session.refunds).toHaveLength(0);
  });

  it('keeps refund transitions, idempotent refunds, and expiration materialization consistent in InMemoryTestStore', async () => {
    const store = new InMemoryTestStore();
    const app = createApp({ dataStore: store });
    const fixture = await setupPlacedOrder(app, 'inmem-consistency');

    const sessRes = await fixture.hostAgent.post('/api/v1/pay/sessions').send({
      orderId: fixture.orderId,
      splitStrategy: 'EQUAL_SPLIT'
    });
    const sessionId = sessRes.body.data.session.id as string;

    // Member pays first -> PARTIALLY_PAID
    await fixture.memberAgent.post(`/api/v1/pay/sessions/${sessionId}/checkout`).send({
      idempotencyKey: 'mem-pay-1',
      paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
      simulateOutcome: 'success'
    });

    // Full refund of Member's partial payment while Host hasn't paid -> reverts to AWAITING_PAYMENT
    const partFullRefund = await fixture.hostAgent
      .post(`/api/v1/pay/sessions/${sessionId}/refunds`)
      .send({
        targetUserId: fixture.memberUserId,
        reason: 'Member dropped out before settlement',
        idempotencyKey: 'ref-key-mem-1'
      });
    expect(partFullRefund.status).toBe(201);
    expect(partFullRefund.body.data.session.status).toBe('AWAITING_PAYMENT');
    expect(partFullRefund.body.data.session.reconciliation.netSimulatedCollectedCents).toBe(0);

    // Duplicate refund with same idempotencyKey returns cleanly without double-refund
    const dupRefund = await fixture.hostAgent
      .post(`/api/v1/pay/sessions/${sessionId}/refunds`)
      .send({
        targetUserId: fixture.memberUserId,
        reason: 'Member dropped out before settlement',
        idempotencyKey: 'ref-key-mem-1'
      });
    expect(dupRefund.status).toBe(201);
    expect(dupRefund.body.data.session.refunds).toHaveLength(1);

    // Voting expiration materializes on write without mutating already CLOSED sessions
    const voting = await store.createVotingSession({
      groupId: fixture.groupId,
      createdByUserId: fixture.hostUserId,
      title: 'Quick Vote',
      description: 'Expire test',
      ecosystem: 'shared',
      closesAt: new Date(Date.now() - 10_000).toISOString(),
      options: [{ title: 'A' }, { title: 'B' }]
    });
    await expect(
      store.castVote(fixture.groupId, voting.id, fixture.memberUserId, voting.options[0].id)
    ).rejects.toMatchObject({ statusCode: 400, code: 'VOTING_SESSION_CLOSED' });

    const swept = await store.materializeExpiredSessions();
    expect(swept.closedVotingSessions).toBe(0); // already materialized on castVote
  });

  it('defines migration 006_part7_integrity_and_links.sql safely with ON DELETE CASCADE refund FK and dining_plan_id link', async () => {
    const sql = await fsp.readFile(
      path.resolve(__dirname, '../db/migrations/006_part7_integrity_and_links.sql'),
      'utf8'
    );
    expect(sql).toContain('payment_refunds_payment_attempt_id_fkey');
    expect(sql).toContain('ON DELETE CASCADE');
    expect(sql).toContain('PARTIALLY_REFUNDED');
    expect(sql).toContain('REFUNDED');
    expect(sql).toContain('dining_plan_id');
  });
});

describePg('Part 7 Milestone 1 — Real PostgreSQL Integrity, Locking, Expiration & Refund Verification', () => {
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
    if (!pool) {
      throw new Error('Expected PostgreSQL pool.');
    }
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

  it('verifies migration 006 applied cleanly, prevents PAID sessions from expiring, handles concurrent checkout idempotency, and reconciles full/partial refunds & group cascade in PostgreSQL', async () => {
    const pool = dbClient.getPool()!;
    const migRes = await pool.query<{ filename: string }>(
      "SELECT filename FROM schema_migrations WHERE filename = '006_part7_integrity_and_links.sql'"
    );
    expect(migRes.rowCount).toBe(1);

    const app = createApp({ dataStore: pgStore });
    const suffix = `pg-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const fixture = await setupPlacedOrder(app, suffix, {
      userIds: createdUserIds,
      groupIds: createdGroupIds
    });

    // 1. Test expired unpaid payment session materialization + replacement session creation
    const s1Res = await fixture.hostAgent.post('/api/v1/pay/sessions').send({
      orderId: fixture.orderId,
      splitStrategy: 'EQUAL_SPLIT'
    });
    expect(s1Res.status).toBe(201);
    const s1Id = s1Res.body.data.session.id as string;

    // Backdate expires_at in DB to simulate elapsed deadline while stored status is still AWAITING_PAYMENT
    await pool.query(
      "UPDATE payment_sessions SET expires_at = now() - interval '5 minutes' WHERE id = $1",
      [s1Id]
    );

    // Ordinary GET reports EXPIRED without mutating DB status
    const getExp = await fixture.hostAgent.get(`/api/v1/pay/sessions/${s1Id}`);
    expect(getExp.status).toBe(200);
    expect(getExp.body.data.session.status).toBe('EXPIRED');
    const rawAfterGet = await pool.query<{ status: string }>(
      'SELECT status FROM payment_sessions WHERE id = $1',
      [s1Id]
    );
    expect(rawAfterGet.rows[0].status).toBe('AWAITING_PAYMENT');

    // Write action (createPaymentSession replacement OR checkout) materializes EXPIRED & allows replacement
    const checkoutExp = await fixture.memberAgent
      .post(`/api/v1/pay/sessions/${s1Id}/checkout`)
      .send({
        idempotencyKey: `exp-try-${suffix}`,
        paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
        simulateOutcome: 'success'
      });
    expect(checkoutExp.status).toBe(409);
    expect(checkoutExp.body.error.code).toBe('PAYMENT_SESSION_EXPIRED');

    const rawAfterWrite = await pool.query<{ status: string }>(
      'SELECT status FROM payment_sessions WHERE id = $1',
      [s1Id]
    );
    expect(rawAfterWrite.rows[0].status).toBe('EXPIRED');

    // Replacement session succeeds cleanly after prior expired session
    const s2Res = await fixture.hostAgent.post('/api/v1/pay/sessions').send({
      orderId: fixture.orderId,
      splitStrategy: 'EQUAL_SPLIT'
    });
    expect(s2Res.status).toBe(201);
    const s2Id = s2Res.body.data.session.id as string;

    // 2. Concurrent identical idempotencyKey checkout attempts -> no 500/23505, single attempt persisted
    const concurrentKey = `conc-ok-${suffix}`;
    const [r1, r2] = await Promise.all([
      fixture.memberAgent.post(`/api/v1/pay/sessions/${s2Id}/checkout`).send({
        idempotencyKey: concurrentKey,
        paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
        simulateOutcome: 'success'
      }),
      fixture.memberAgent.post(`/api/v1/pay/sessions/${s2Id}/checkout`).send({
        idempotencyKey: concurrentKey,
        paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
        simulateOutcome: 'success'
      })
    ]);
    expect([r1.status, r2.status]).toEqual([200, 200]);
    expect(r1.body.data.idempotentReplay || r2.body.data.idempotentReplay).toBe(true);

    const attemptCountRes = await pool.query<{ cnt: string }>(
      'SELECT count(*)::text AS cnt FROM payment_attempts WHERE payment_session_id = $1 AND user_id = $2',
      [s2Id, fixture.memberUserId]
    );
    expect(Number(attemptCountRes.rows[0].cnt)).toBe(1);

    // Host completes settlement -> PAID
    const hostPayRes = await fixture.hostAgent
      .post(`/api/v1/pay/sessions/${s2Id}/checkout`)
      .send({
        idempotencyKey: `host-ok-${suffix}`,
        paymentMethodPlaceholder: 'DEMO_CARD_SIMULATOR',
        simulateOutcome: 'success'
      });
    expect(hostPayRes.status).toBe(200);
    expect(hostPayRes.body.data.session.status).toBe('PAID');

    // 3. CRITICAL P0 FIX: Backdate expires_at on PAID session -> MUST stay PAID, NOT overwrite to EXPIRED, and block duplicate session
    await pool.query(
      "UPDATE payment_sessions SET expires_at = now() - interval '10 minutes' WHERE id = $1",
      [s2Id]
    );
    const payAfterExp = await fixture.memberAgent
      .post(`/api/v1/pay/sessions/${s2Id}/checkout`)
      .send({
        idempotencyKey: `paid-after-exp-${suffix}`,
        paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
        simulateOutcome: 'success'
      });
    expect(payAfterExp.status).toBe(409);
    expect(payAfterExp.body.error.code).toBe('PAYMENT_SESSION_NOT_PAYABLE');

    const stratAfterExp = await fixture.hostAgent
      .post(`/api/v1/pay/sessions/${s2Id}/strategy`)
      .send({ splitStrategy: 'HOST_PAYS' });
    expect(stratAfterExp.status).toBe(409);
    expect(stratAfterExp.body.error.code).toBe('STRATEGY_LOCKED_AFTER_PAYMENT');

    const rawPaidCheck = await pool.query<{ status: string }>(
      'SELECT status FROM payment_sessions WHERE id = $1',
      [s2Id]
    );
    expect(rawPaidCheck.rows[0].status).toBe('PAID');

    const dupPaidOrderSession = await fixture.hostAgent.post('/api/v1/pay/sessions').send({
      orderId: fixture.orderId,
      splitStrategy: 'HOST_PAYS'
    });
    expect(dupPaidOrderSession.status).toBe(409);

    // 4. Partial & Full refunds update session status (PAID -> PARTIALLY_REFUNDED -> REFUNDED) & append ledger
    const partialRef = await fixture.hostAgent
      .post(`/api/v1/pay/sessions/${s2Id}/refunds`)
      .send({
        targetUserId: fixture.memberUserId,
        amountCents: 100,
        reason: 'Partial test refund'
      });
    expect(partialRef.status).toBe(201);
    expect(partialRef.body.data.session.status).toBe('PARTIALLY_REFUNDED');

    await fixture.hostAgent.post(`/api/v1/pay/sessions/${s2Id}/refunds`).send({
      targetUserId: fixture.memberUserId,
      reason: 'Finish member refund'
    });
    const fullRef = await fixture.hostAgent
      .post(`/api/v1/pay/sessions/${s2Id}/refunds`)
      .send({
        targetUserId: fixture.hostUserId,
        reason: 'Full refund host'
      });
    expect(fullRef.status).toBe(201);
    expect(fullRef.body.data.session.status).toBe('REFUNDED');
    expect(fullRef.body.data.session.reconciliation.netSimulatedCollectedCents).toBe(0);

    // 5. Expired VotingSession transitions cleanly to CLOSED on materializeExpiredSessions in PG
    const voteSession = await pgStore.createVotingSession({
      groupId: fixture.groupId,
      createdByUserId: fixture.hostUserId,
      title: `PG Exp Vote ${suffix}`,
      description: 'Test PG vote materialization',
      ecosystem: 'shared',
      closesAt: new Date(Date.now() + 60_000).toISOString(),
      options: [{ title: 'Opt 1' }, { title: 'Opt 2' }]
    });
    await pool.query(
      "UPDATE voting_sessions SET closes_at = now() - interval '2 minutes' WHERE id = $1",
      [voteSession.id]
    );
    const sweepRes = await (pgStore as DataStore).materializeExpiredSessions();
    expect(sweepRes.closedVotingSessions).toBeGreaterThanOrEqual(1);
    const voteRow = await pool.query<{ status: string; closed_at: Date | null }>(
      'SELECT status, closed_at FROM voting_sessions WHERE id = $1',
      [voteSession.id]
    );
    expect(voteRow.rows[0].status).toBe('CLOSED');
    expect(voteRow.rows[0].closed_at).not.toBeNull();

    // 6. Group deletion cascades cleanly even with payment_refunds present (006 ON DELETE CASCADE fix)
    const delGroupRes = await fixture.hostAgent.delete(`/api/v1/groups/${fixture.groupId}`);
    expect(delGroupRes.status).toBe(200);
  });
});
