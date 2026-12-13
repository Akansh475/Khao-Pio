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

describePg('Part 5 — SquadOrder Real PostgreSQL Persistence Integration', () => {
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

  it('persists group orders, menus, participants, cart items, cost breakdowns, history, and tracking in PostgreSQL', async () => {
    const app = createApp({ dataStore: pgStore });
    const hostAgent = request.agent(app);
    const memberAgent = request.agent(app);
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    const hostReg = await hostAgent.post('/api/v1/auth/register').send({
      fullName: 'PG Host',
      email: `pg-host-${suffix}@squadchoice.test`,
      password: 'Password123',
      foodBudget: 40
    });
    expect(hostReg.status).toBe(201);
    createdUserIds.push(hostReg.body.data.user.id);

    const memberReg = await memberAgent.post('/api/v1/auth/register').send({
      fullName: 'PG Member',
      email: `pg-member-${suffix}@squadchoice.test`,
      password: 'Password123',
      foodBudget: 25,
      dietaryPreferences: ['Vegan']
    });
    expect(memberReg.status).toBe(201);
    createdUserIds.push(memberReg.body.data.user.id);

    const groupRes = await hostAgent.post('/api/v1/groups').send({
      name: `PG Order Squad ${suffix}`,
      description: 'Real PostgreSQL integration squad',
      maxBudgetPerPerson: 35
    });
    expect(groupRes.status).toBe(201);
    const groupId = groupRes.body.data.group.id as string;
    createdGroupIds.push(groupId);

    const inviteCode = groupRes.body.data.group.invitations[0].code as string;
    await memberAgent.post('/api/v1/groups/join').send({ code: inviteCode });

    const deadline = new Date(Date.now() + 3600_000).toISOString();
    const createOrderRes = await hostAgent.post('/api/v1/orders').send({
      groupId,
      restaurantId: 'demo-olive-courtyard',
      title: 'PG Real Persistence Order',
      orderDeadline: deadline,
      fulfillmentType: 'DELIVERY',
      deliveryAddress: '100 Postgres Plaza',
      maxIndividualBudget: 25,
      openImmediately: true
    });
    expect(createOrderRes.status).toBe(201);
    const orderId = createOrderRes.body.data.order.id as string;

    // Duplicate join blocked by PostgreSQL UNIQUE constraint
    await memberAgent.post(`/api/v1/orders/${orderId}/join`).send({});
    const dupJoin = await memberAgent.post(`/api/v1/orders/${orderId}/join`).send({});
    expect(dupJoin.status).toBe(409);
    expect(dupJoin.body.error.code).toBe('ALREADY_PARTICIPATING');

    // Add items from both members
    const addMember = await memberAgent.post(`/api/v1/orders/${orderId}/cart/items`).send({
      menuItemId: 'item-olive-mezze-bowl',
      quantity: 1,
      customizationIds: ['cust-olive-avocado']
    });
    expect(addMember.status).toBe(201);

    const addHost = await hostAgent.post(`/api/v1/orders/${orderId}/cart/items`).send({
      menuItemId: 'item-olive-chicken-skewer',
      quantity: 1
    });
    expect(addHost.status).toBe(201);
    expect(addHost.body.data.order.costBreakdown.itemSubtotal).toBe(36);
    expect(addHost.body.data.order.costBreakdown.estimatedDeliveryFee).toBe(4.99);

    // Lock -> Place -> Advance Demo Tracking
    const locked = await hostAgent.post(`/api/v1/orders/${orderId}/lock`).send({});
    expect(locked.status).toBe(200);
    expect(locked.body.data.order.status).toBe('LOCKED');

    const blockedAdd = await memberAgent.post(`/api/v1/orders/${orderId}/cart/items`).send({
      menuItemId: 'item-olive-hummus',
      quantity: 1
    });
    expect(blockedAdd.status).toBe(409);

    const placed = await hostAgent.post(`/api/v1/orders/${orderId}/place`).send({});
    expect(placed.status).toBe(200);
    expect(placed.body.data.order.status).toBe('PLACED');

    const tracked = await hostAgent.post(`/api/v1/orders/${orderId}/tracking/advance`).send({});
    expect(tracked.status).toBe(200);
    expect(tracked.body.data.order.trackingEvents).toHaveLength(2);

    // Verify directly in PostgreSQL tables
    const pool = dbClient.getPool()!;
    const dbCheck = await pool.query<{ status: string }>(
      'SELECT status FROM group_orders WHERE id = $1',
      [orderId]
    );
    expect(dbCheck.rows[0].status).toBe('PLACED');

    const costCheck = await pool.query<{ item_subtotal: string }>(
      'SELECT item_subtotal FROM order_cost_breakdowns WHERE order_id = $1',
      [orderId]
    );
    expect(Number(costCheck.rows[0].item_subtotal)).toBe(36);
  });
});
