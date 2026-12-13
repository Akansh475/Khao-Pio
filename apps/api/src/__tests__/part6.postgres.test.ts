import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { getDatabaseConfig } from '../config/database.js';
import { parseEnv } from '../config/env.js';
import { DatabaseClient } from '../db/client.js';
import { PostgresDataStore } from '../repositories/postgres.store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../../.env');

let databaseUrl = process.env.DATABASE_URL ?? '';
if (!databaseUrl && fs.existsSync(rootEnvPath)) {
  const parsed = dotenv.parse(fs.readFileSync(rootEnvPath, 'utf8'));
  databaseUrl = parsed.DATABASE_URL ?? '';
}

const describePg = databaseUrl.trim().length > 0 ? describe : describe.skip;

describePg('Part 6 — SquadPay Real PostgreSQL Persistence Integration', () => {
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
      throw new Error('Expected PostgreSQL pool to be initialized.');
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

  it('persists payment sessions, split allocations, simulated attempts, idempotency, refunds, reminders, and append-only ledger in PostgreSQL', async () => {
    const app = createApp({ dataStore: pgStore });
    const hostAgent = request.agent(app);
    const memberAgent = request.agent(app);
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    const hostReg = await hostAgent.post('/api/v1/auth/register').send({
      fullName: 'PG Pay Host',
      email: `pg-pay-host-${suffix}@squadchoice.test`,
      password: 'Password123',
      foodBudget: 50
    });
    expect(hostReg.status).toBe(201);
    const hostUserId = hostReg.body.data.user.id as string;
    createdUserIds.push(hostUserId);

    const memberReg = await memberAgent.post('/api/v1/auth/register').send({
      fullName: 'PG Pay Member',
      email: `pg-pay-member-${suffix}@squadchoice.test`,
      password: 'Password123',
      foodBudget: 35
    });
    expect(memberReg.status).toBe(201);
    const memberUserId = memberReg.body.data.user.id as string;
    createdUserIds.push(memberUserId);

    const groupRes = await hostAgent.post('/api/v1/groups').send({
      name: `PG SquadPay Group ${suffix}`,
      description: 'Real PostgreSQL SquadPay integration',
      maxBudgetPerPerson: 45
    });
    expect(groupRes.status).toBe(201);
    const groupId = groupRes.body.data.group.id as string;
    createdGroupIds.push(groupId);

    const inviteCode = groupRes.body.data.group.invitations[0].code as string;
    await memberAgent.post('/api/v1/groups/join').send({ code: inviteCode });

    const deadline = new Date(Date.now() + 3600_000).toISOString();
    const orderRes = await hostAgent.post('/api/v1/orders').send({
      groupId,
      restaurantId: 'demo-olive-courtyard',
      title: `PG Pay Order ${suffix}`,
      orderDeadline: deadline,
      fulfillmentType: 'DELIVERY',
      deliveryAddress: '700 Postgres Blvd'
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
      quantity: 2
    });
    await memberAgent.post(`/api/v1/orders/${orderId}/cart/items`).send({
      menuItemId: available[1].id,
      quantity: 1
    });

    await hostAgent.post(`/api/v1/orders/${orderId}/lock`).send({});
    await hostAgent.post(`/api/v1/orders/${orderId}/place`).send({});

    // Create payment session
    const sessionRes = await hostAgent.post('/api/v1/pay/sessions').send({
      orderId,
      splitStrategy: 'EQUAL_SPLIT'
    });
    expect(sessionRes.status).toBe(201);
    const sessionId = sessionRes.body.data.session.id as string;
    expect(sessionRes.body.data.session.reconciliation.isAllocationReconciled).toBe(true);

    // Partial unique index prevents duplicate active session
    const dupRes = await hostAgent.post('/api/v1/pay/sessions').send({
      orderId,
      splitStrategy: 'HOST_PAYS'
    });
    expect(dupRes.status).toBe(409);

    // Switch to ITEM_WISE
    const switchRes = await hostAgent
      .post(`/api/v1/pay/sessions/${sessionId}/strategy`)
      .send({ splitStrategy: 'ITEM_WISE' });
    expect(switchRes.status).toBe(200);
    expect(switchRes.body.data.session.allocationVersion).toBe(2);

    // Simulate payment failure + success retry + idempotency replay in PG
    const failRes = await memberAgent
      .post(`/api/v1/pay/sessions/${sessionId}/checkout`)
      .send({
        idempotencyKey: `pg-fail-${suffix}`,
        paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
        simulateOutcome: 'failure'
      });
    expect(failRes.status).toBe(200);
    expect(failRes.body.data.attempt.status).toBe('FAILED');

    const okKey = `pg-ok-${suffix}`;
    const okRes = await memberAgent
      .post(`/api/v1/pay/sessions/${sessionId}/checkout`)
      .send({
        idempotencyKey: okKey,
        paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
        simulateOutcome: 'success'
      });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.session.status).toBe('PARTIALLY_PAID');

    const replayRes = await memberAgent
      .post(`/api/v1/pay/sessions/${sessionId}/checkout`)
      .send({
        idempotencyKey: okKey,
        paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
        simulateOutcome: 'success'
      });
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.data.idempotentReplay).toBe(true);

    // Reminder + full payment + simulated refund
    const remRes = await hostAgent
      .post(`/api/v1/pay/sessions/${sessionId}/reminders`)
      .send({
        targetUserId: hostUserId,
        message: 'PG reminder check'
      });
    expect(remRes.status).toBe(201);

    const hostPayRes = await hostAgent
      .post(`/api/v1/pay/sessions/${sessionId}/checkout`)
      .send({
        idempotencyKey: `pg-host-${suffix}`,
        paymentMethodPlaceholder: 'DEMO_CARD_SIMULATOR',
        simulateOutcome: 'success'
      });
    expect(hostPayRes.status).toBe(200);
    expect(hostPayRes.body.data.session.status).toBe('PAID');

    const refundRes = await hostAgent
      .post(`/api/v1/pay/sessions/${sessionId}/refunds`)
      .send({
        targetUserId: memberUserId,
        amountCents: 150,
        reason: 'PG simulated partial refund'
      });
    expect(refundRes.status).toBe(201);
    expect(refundRes.body.data.session.refunds.length).toBe(1);

    // Verify PostgreSQL persisted rows directly
    const pool = dbClient.getPool()!;
    const dbCheck = await pool.query<{ ledger_count: string; attempt_count: string }>(
      `SELECT
         (SELECT COUNT(*) FROM payment_ledger_entries WHERE payment_session_id = $1) AS ledger_count,
         (SELECT COUNT(*) FROM payment_attempts WHERE payment_session_id = $1) AS attempt_count`,
      [sessionId]
    );
    expect(Number(dbCheck.rows[0].attempt_count)).toBe(3);
    expect(Number(dbCheck.rows[0].ledger_count)).toBeGreaterThanOrEqual(8);
  });
});
