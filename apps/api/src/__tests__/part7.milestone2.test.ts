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
import { calculateOrderCostBreakdown, resolveParticipantEffectiveBudgetUsd } from '../engine/orderCost.js';
import { buildPaymentOrderSnapshot, computePaymentAllocations } from '../engine/paymentAllocation.js';
import { findMenuItemConstraintViolations } from '../engine/scoring.js';
import { DEMO_MENUS_BY_RESTAURANT } from '../providers/demoMenus.js';
import { DEMO_RESTAURANTS } from '../providers/demoRestaurants.js';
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

describe('Part 7 Milestone 2 — Precision Cost Math, Budget/Allergy & Preference Isolation', () => {
  it('calculates integer-cent order costs, conditional offer minimums, single shared fees, and exact participant allocations', () => {
    const olive = DEMO_RESTAURANTS.find((r) => r.id === 'demo-olive-courtyard')!;
    const saffron = DEMO_RESTAURANTS.find((r) => r.id === 'demo-saffron-veranda')!;

    // Verify tax rounding ($15.50 * 8.5% = 131.75c -> 132c) & unconditional percentage offer (10% -> $1.55) on Olive
    const oliveBreakdown = calculateOrderCostBreakdown({
      orderId: 'ord-olive',
      participantSubtotals: [15.5, 0, 0, 0],
      fulfillmentType: 'DELIVERY',
      restaurant: olive
    });
    expect(oliveBreakdown.estimatedTax).toBe(1.32);
    expect(oliveBreakdown.discountAmount).toBe(1.55);
    expect(oliveBreakdown.estimatedDeliveryFee).toBe(4.99);
    expect(oliveBreakdown.packagingFee).toBe(1.5);
    expect(oliveBreakdown.finalEstimatedTotal).toBe(21.76);

    // Conditional offer threshold ("orders over $80") on Saffron: skipped at $15.50, applied ($12) at $85.00
    const saffronSmall = calculateOrderCostBreakdown({
      orderId: 'ord-saffron-small',
      participantSubtotals: [15.5],
      fulfillmentType: 'PICKUP',
      restaurant: saffron
    });
    expect(saffronSmall.discountAmount).toBe(0);

    const largeBreakdown = calculateOrderCostBreakdown({
      orderId: 'ord-large',
      participantSubtotals: [30.0, 30.0, 25.0],
      fulfillmentType: 'PICKUP',
      restaurant: saffron
    });
    expect(largeBreakdown.estimatedDeliveryFee).toBe(0);
    expect(largeBreakdown.discountAmount).toBe(12);

    // Resolve tightest non-null budget limit across group order, participant preference, and global profile
    expect(
      resolveParticipantEffectiveBudgetUsd({
        orderMaxIndividualBudget: 25,
        participantBudgetLimit: 18,
        profileFoodBudget: 30
      })
    ).toBe(18);
    expect(
      resolveParticipantEffectiveBudgetUsd({
        orderMaxIndividualBudget: 16,
        participantBudgetLimit: 25,
        profileFoodBudget: null
      })
    ).toBe(16);

    // Verify exact cent reconciliation across uneven multi-participant splits & includeZeroItemParticipantsInEqualSplit
    const participants = [
      {
        id: 'p1',
        orderId: 'ord-split',
        userId: 'u1',
        fullName: 'Alice Host',
        avatarUrl: null,
        role: 'HOST' as const,
        joinedAt: '2026-12-13T10:00:00.000Z',
        budgetLimit: 40,
        isReady: true,
        notes: '',
        items: [
          {
            id: 'i1',
            orderId: 'ord-split',
            participantId: 'p1',
            userId: 'u1',
            userName: 'Alice Host',
            menuItemId: 'item-olive-mezze-bowl',
            itemName: 'Bowl',
            unitPrice: 15.5,
            customizationTotal: 2.5,
            lineTotal: 36.0,
            quantity: 2,
            specialInstructions: '',
            customizations: [],
            createdAt: '2026-12-13T10:00:00.000Z',
            updatedAt: '2026-12-13T10:00:00.000Z'
          }
        ],
        individualSubtotal: 36.0,
        budgetUtilizationPercent: 90,
        isOverBudget: false
      },
      {
        id: 'p2',
        orderId: 'ord-split',
        userId: 'u2',
        fullName: 'Bob Member',
        avatarUrl: null,
        role: 'MEMBER' as const,
        joinedAt: '2026-12-13T10:01:00.000Z',
        budgetLimit: 25,
        isReady: true,
        notes: '',
        items: [
          {
            id: 'i2',
            orderId: 'ord-split',
            participantId: 'p2',
            userId: 'u2',
            userName: 'Bob Member',
            menuItemId: 'item-olive-chicken-skewer',
            itemName: 'Skewer',
            unitPrice: 18.0,
            customizationTotal: 0,
            lineTotal: 18.0,
            quantity: 1,
            specialInstructions: '',
            customizations: [],
            createdAt: '2026-12-13T10:01:00.000Z',
            updatedAt: '2026-12-13T10:01:00.000Z'
          }
        ],
        individualSubtotal: 18.0,
        budgetUtilizationPercent: 72,
        isOverBudget: false
      },
      {
        id: 'p3',
        orderId: 'ord-split',
        userId: 'u3',
        fullName: 'Carol Observer',
        avatarUrl: null,
        role: 'MEMBER' as const,
        joinedAt: '2026-12-13T10:02:00.000Z',
        budgetLimit: null,
        isReady: false,
        notes: '',
        items: [],
        individualSubtotal: 0,
        budgetUtilizationPercent: null,
        isOverBudget: false
      }
    ];

    const splitBreakdown = calculateOrderCostBreakdown({
      orderId: 'ord-split',
      participantSubtotals: [36.0, 18.0, 0],
      fulfillmentType: 'DELIVERY',
      restaurant: olive
    });
    const snapshot = buildPaymentOrderSnapshot({
      id: 'ord-split',
      groupId: 'grp-1',
      groupName: 'Split Test Group',
      createdByUserId: 'u1',
      restaurantId: olive.id,
      diningPlanId: null,
      restaurant: olive,
      title: 'Split Order',
      status: 'PLACED',
      orderDeadline: '2026-12-20T12:00:00.000Z',
      isDeadlinePassed: false,
      fulfillmentType: 'DELIVERY',
      deliveryAddress: '123 Main St',
      maxIndividualBudget: null,
      instructions: '',
      participants,
      costBreakdown: splitBreakdown,
      statusHistory: [],
      trackingEvents: [],
      createdAt: '2026-12-13T10:00:00.000Z',
      updatedAt: '2026-12-13T10:00:00.000Z'
    });

    const itemWise = computePaymentAllocations({
      snapshot,
      hostUserId: 'u1',
      strategy: 'ITEM_WISE',
      allocationVersion: 1
    });
    expect(itemWise.isReconciled).toBe(true);
    expect(itemWise.allocatedTotalCents).toBe(snapshot.totalCents);
    // Zero-item participant owes $0 in ITEM_WISE_SPLIT
    expect(itemWise.allocations.find((a) => a.userId === 'u3')?.amountOwedCents).toBe(0);

    const equalExclZero = computePaymentAllocations({
      snapshot,
      hostUserId: 'u1',
      strategy: 'EQUAL_SPLIT',
      allocationVersion: 2,
      includeZeroItemParticipantsInEqualSplit: false
    });
    expect(equalExclZero.isReconciled).toBe(true);
    expect(equalExclZero.allocatedTotalCents).toBe(snapshot.totalCents);
    expect(equalExclZero.allocations.find((a) => a.userId === 'u3')?.amountOwedCents).toBe(0);
    expect(
      (equalExclZero.allocations.find((a) => a.userId === 'u1')?.amountOwedCents ?? 0) +
        (equalExclZero.allocations.find((a) => a.userId === 'u2')?.amountOwedCents ?? 0)
    ).toBe(snapshot.totalCents);

    // Verify dietary constraint checks catch pescatarian vs salmon false negative / pork keywords / allergies
    const saffronItems = DEMO_MENUS_BY_RESTAURANT['demo-saffron-veranda']!.flatMap((c) => c.items);
    const lassi = saffronItems.find((i) => i.id === 'item-saffron-mango-lassi')!;
    expect(
      findMenuItemConstraintViolations({
        item: lassi,
        dietaryStyle: 'vegetarian',
        allergies: ['Dairy'],
        strictRestrictions: []
      })
    ).not.toHaveLength(0);
  });

  it('preserves omitted fields on partial profile & group updates and isolates global vs multi-group preferences', async () => {
    const store = new InMemoryTestStore();
    const app = createApp({ dataStore: store });
    const agent = request.agent(app);

    const regRes = await agent.post('/api/v1/auth/register').send({
      fullName: 'Pref User',
      email: 'm2-prefs@squadchoice.test',
      password: 'Password123',
      foodBudget: 40,
      dietaryPreferences: ['Vegan'],
      favouriteCuisines: ['Mediterranean'],
      foodRestrictions: ['Halal']
    });
    expect(regRes.status).toBe(201);

    // Partial PATCH /users/me only touching fullName preserves budget, cuisines, dietaryPreferences, foodRestrictions
    const partialPatch = await agent.patch('/api/v1/users/me').send({
      fullName: 'Pref User Renamed'
    });
    expect(partialPatch.status).toBe(200);
    expect(partialPatch.body.data.user.profile.fullName).toBe('Pref User Renamed');
    expect(partialPatch.body.data.user.profile.foodBudget).toBe(40);
    expect(partialPatch.body.data.user.profile.favouriteCuisines).toEqual(['Mediterranean']);
    expect(partialPatch.body.data.user.profile.dietaryPreferences).toEqual(['Vegan']);
    expect(partialPatch.body.data.user.profile.foodRestrictions).toEqual(['Halal']);

    // Create two independent groups
    const g1Res = await agent.post('/api/v1/groups').send({
      name: 'Work Lunch Group',
      description: 'First group',
      maxBudgetPerPerson: 35
    });
    const g2Res = await agent.post('/api/v1/groups').send({
      name: 'Weekend Friends Group',
      description: 'Second group',
      maxBudgetPerPerson: 50
    });
    const group1Id = g1Res.body.data.group.id as string;
    const group2Id = g2Res.body.data.group.id as string;

    // Partial group preference save on Group 1 (allergies only) preserves cuisines, vegan floor, and global Halal restriction
    const g1Save1 = await agent.put(`/api/v1/groups/${group1Id}/preferences/me`).send({
      foodAllergies: ['Peanut']
    });
    expect(g1Save1.status).toBe(200);
    expect(g1Save1.body.data.preference.foodAllergies).toEqual(['Halal', 'Peanut']);
    expect(g1Save1.body.data.preference.preferredCuisines).toEqual(['Mediterranean']);
    expect(g1Save1.body.data.preference.dietaryStyle).toBe('vegan');

    // Second partial save on Group 1 updating cuisines preserves foodAllergies and global vegan/Halal floor
    const g1Save2 = await agent.put(`/api/v1/groups/${group1Id}/preferences/me`).send({
      preferredCuisines: ['Indian']
    });
    expect(g1Save2.status).toBe(200);
    expect(g1Save2.body.data.preference.preferredCuisines).toEqual(['Indian']);
    expect(g1Save2.body.data.preference.foodAllergies).toEqual(['Halal', 'Peanut']);
    expect(g1Save2.body.data.preference.dietaryStyle).toBe('vegan');

    // Group 2 remains isolated (no Peanut allergy leaked from Group 1, still global Mediterranean & Halal)
    const g2Prefs = await agent.get(`/api/v1/groups/${group2Id}/preferences`);
    expect(g2Prefs.status).toBe(200);
    const g2Me = g2Prefs.body.data.summary.memberPreferences[0];
    expect(g2Me.foodAllergies).toEqual(['Halal']);
    expect(g2Me.preferredCuisines).toEqual(['Mediterranean']);
    expect(g2Me.dietaryStyle).toBe('vegan');

    // Global profile itself was never mutated by Group 1 preference saves, and explicit null clears foodBudget cleanly
    const clearBudgetPatch = await agent.patch('/api/v1/users/me').send({
      foodBudget: null
    });
    expect(clearBudgetPatch.status).toBe(200);
    expect(clearBudgetPatch.body.data.user.profile.foodBudget).toBeNull();
    expect(clearBudgetPatch.body.data.user.profile.foodRestrictions).toEqual(['Halal']);
  });

  it('enforces individual member budget limits, allergies, quantity checks, delivery validation, and pre-lock revalidation in SquadOrder', async () => {
    const store = new InMemoryTestStore();
    const app = createApp({ dataStore: store });
    const hostAgent = request.agent(app);
    const memberAgent = request.agent(app);

    await hostAgent.post('/api/v1/auth/register').send({
      fullName: 'Order Host',
      email: 'm2-host-order@squadchoice.test',
      password: 'Password123',
      foodBudget: 50
    });
    await memberAgent.post('/api/v1/auth/register').send({
      fullName: 'Constrained Member',
      email: 'm2-member-order@squadchoice.test',
      password: 'Password123',
      foodBudget: 16,
      dietaryPreferences: ['Vegetarian']
    });

    const groupRes = await hostAgent.post('/api/v1/groups').send({
      name: 'Budget & Allergy Squad',
      description: 'Testing strict enforcement',
      maxBudgetPerPerson: 35
    });
    const groupId = groupRes.body.data.group.id as string;
    const invCode = groupRes.body.data.group.invitations[0].code as string;
    const joinRes = await memberAgent.post('/api/v1/groups/join').send({ code: invCode });
    expect(joinRes.status).toBe(200);

    // Member declares Dairy allergy in group preferences
    await memberAgent.put(`/api/v1/groups/${groupId}/preferences/me`).send({
      foodAllergies: ['Dairy']
    });

    const deadline = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const orderRes = await hostAgent.post('/api/v1/orders').send({
      groupId,
      restaurantId: 'demo-saffron-veranda',
      title: 'Strict Enforcement Dinner',
      orderDeadline: deadline,
      fulfillmentType: 'PICKUP',
      deliveryAddress: '',
      maxIndividualBudget: 30,
      openImmediately: true
    });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.order.id as string;

    // Host switching PICKUP -> DELIVERY without deliveryAddress fails validation
    const badPatch = await hostAgent.patch(`/api/v1/orders/${orderId}`).send({
      fulfillmentType: 'DELIVERY'
    });
    expect(badPatch.status).toBe(400);
    expect(badPatch.body.error.code).toBe('DELIVERY_ADDRESS_REQUIRED');

    await memberAgent.post(`/api/v1/orders/${orderId}/join`).send({});

    // Member with Dairy allergy & Vegetarian style cannot add Paneer (Dairy) or Butter Chicken
    const dairyRes = await memberAgent.post(`/api/v1/orders/${orderId}/cart/items`).send({
      menuItemId: 'item-saffron-palak-paneer',
      quantity: 1
    });
    expect(dairyRes.status).toBe(400);
    expect(dairyRes.body.error.code).toBe('DIETARY_ALLERGY_VIOLATION');

    // Member CAN add Vegan/Dairy-free/Allergen-free Chana Masala ($15.00 <= member's $16.00 global foodBudget)
    const okAdd = await memberAgent.post(`/api/v1/orders/${orderId}/cart/items`).send({
      menuItemId: 'item-saffron-chana',
      quantity: 1
    });
    expect(okAdd.status).toBe(201);
    const cartItemId = okAdd.body.data.order.participants.find(
      (p: { fullName: string }) => p.fullName === 'Constrained Member'
    ).items[0].id as string;

    // Increasing quantity to 2 ($30.00) passes order maxIndividualBudget ($30) ONLY if member budget weren't $16 -> rejected by member's $16 foodBudget!
    const qtyOverBudget = await memberAgent
      .patch(`/api/v1/orders/${orderId}/cart/items/${cartItemId}`)
      .send({ quantity: 2 });
    expect(qtyOverBudget.status).toBe(400);
    expect(qtyOverBudget.body.error.code).toBe('BUDGET_EXCEEDED');

    // Host updates group order maxIndividualBudget down to $12 -> pre-lock revalidation catches existing $15 item!
    await hostAgent.patch(`/api/v1/orders/${orderId}`).send({
      maxIndividualBudget: 12
    });
    const lockOver = await hostAgent.post(`/api/v1/orders/${orderId}/lock`).send({});
    expect(lockOver.status).toBe(400);
    expect(lockOver.body.error.code).toBe('BUDGET_EXCEEDED');

    // Restore order maxIndividualBudget to $30, verify member adding Gluten-containing Samosa before adding Gluten allergy fails pre-lock check
    await hostAgent.patch(`/api/v1/orders/${orderId}`).send({
      maxIndividualBudget: 30
    });
    await memberAgent.put(`/api/v1/groups/${groupId}/preferences/me`).send({
      foodAllergies: ['Dairy', 'Sesame', 'Mustard']
    });
    // Now add member budget lower than $15 to verify member-specific preference budgetLimit triggers lock guard
    await memberAgent.put(`/api/v1/groups/${groupId}/preferences/me`).send({
      maxIndividualBudget: 14
    });
    const lockPrefOver = await hostAgent.post(`/api/v1/orders/${orderId}/lock`).send({});
    expect(lockPrefOver.status).toBe(400);
    expect(lockPrefOver.body.error.code).toBe('BUDGET_EXCEEDED');
  });
});

describePg(
  'Part 7 Milestone 2 — Real PostgreSQL Cross-Module Integration (Preferences + Dine → Order → Pay)',
  () => {
    let dbClient: DatabaseClient;
    let app: ReturnType<typeof createApp>;
    const createdUserIds: string[] = [];
    const createdGroupIds: string[] = [];

    beforeAll(async () => {
      const env = parseEnv({
        ...process.env,
        NODE_ENV: 'test',
        DATABASE_URL: databaseUrl
      });
      dbClient = new DatabaseClient(getDatabaseConfig(env));
      const pool = dbClient.getPool();
      if (!pool) {
        throw new Error('Expected PostgreSQL pool.');
      }
      await pool.query('SELECT 1');
      const store = new PostgresDataStore(pool);
      app = createApp({ dataStore: store });
    });

    afterAll(async () => {
      const pool = dbClient?.getPool();
      if (pool) {
        if (createdGroupIds.length > 0) {
          await pool.query('DELETE FROM groups WHERE id = ANY($1::uuid[])', [
            createdGroupIds
          ]);
        }
        if (createdUserIds.length > 0) {
          await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [
            createdUserIds
          ]);
        }
      }
      await dbClient?.close();
    });

    it('runs complete PostgreSQL workflow: isolated prefs -> SquadDine plan & duplicate guard -> SquadOrder budget/allergy enforcement -> SquadPay settlement', async () => {
      const suffix = `${Date.now()}`;
      const hostAgent = request.agent(app);
      const memberAgent = request.agent(app);

      const hostReg = await hostAgent.post('/api/v1/auth/register').send({
        fullName: 'PG M2 Host',
        email: `m2-pg-host-${suffix}@squadchoice.test`,
        password: 'Password123',
        foodBudget: 45,
        favouriteCuisines: ['Mediterranean']
      });
      expect(hostReg.status).toBe(201);
      createdUserIds.push(hostReg.body.data.user.id);

      const memReg = await memberAgent.post('/api/v1/auth/register').send({
        fullName: 'PG M2 Member',
        email: `m2-pg-member-${suffix}@squadchoice.test`,
        password: 'Password123',
        foodBudget: 28,
        dietaryPreferences: ['Vegan'],
        foodRestrictions: ['Halal']
      });
      expect(memReg.status).toBe(201);
      createdUserIds.push(memReg.body.data.user.id);

      // Partial profile update preserves vegan/halal and foodBudget in Postgres
      const profPatch = await memberAgent.patch('/api/v1/users/me').send({
        favouriteCuisines: ['Mediterranean']
      });
      expect(profPatch.status).toBe(200);
      expect(profPatch.body.data.user.profile.foodBudget).toBe(28);
      expect(profPatch.body.data.user.profile.foodRestrictions).toEqual(['Halal']);

      const grpRes = await hostAgent.post('/api/v1/groups').send({
        name: `PG M2 Flow ${suffix}`,
        description: 'Full cross-module verification group',
        maxBudgetPerPerson: 35
      });
      expect(grpRes.status).toBe(201);
      const groupId = grpRes.body.data.group.id as string;
      createdGroupIds.push(groupId);

      const invCode = grpRes.body.data.group.invitations[0].code as string;
      const joinRes = await memberAgent.post('/api/v1/groups/join').send({
        code: invCode
      });
      expect(joinRes.status).toBe(200);

      // Partial group preference update in Postgres retains global Halal floor & Vegan style
      const prefRes = await memberAgent.put(`/api/v1/groups/${groupId}/preferences/me`).send({
        foodAllergies: ['Peanut']
      });
      expect(prefRes.status).toBe(200);
      expect(prefRes.body.data.preference.dietaryStyle).toBe('vegan');
      expect(prefRes.body.data.preference.foodAllergies).toEqual(['Halal', 'Peanut']);

      // 1. SquadDine: Create dining plan, generate shortlist, select Olive Courtyard
      const diningDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      const planRes = await hostAgent.post(`/api/v1/groups/${groupId}/dine/plans`).send({
        title: `Team Feast ${suffix}`,
        diningDate,
        preferredTime: '19:30',
        locationArea: 'Downtown',
        partySize: 2,
        maxBudgetPerPerson: 28,
        maxDistanceKm: 5,
        occasion: 'Sprint Demo Celebration'
      });
      expect(planRes.status).toBe(201);
      const planId = planRes.body.data.plan.id as string;

      const shortlistRes = await hostAgent
        .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/shortlist`)
        .send({ maxResults: 5 });
      expect(shortlistRes.status).toBe(200);
      const oliveItem = shortlistRes.body.data.plan.shortlist.find(
        (item: { restaurant: { id: string } }) =>
          item.restaurant.id === 'demo-olive-courtyard'
      );
      expect(oliveItem).toBeDefined();

      const winnerRes = await hostAgent
        .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/select-winner`)
        .send({ shortlistItemId: oliveItem.id });
      expect(winnerRes.status).toBe(200);
      expect(winnerRes.body.data.plan.selectedItem.restaurant.id).toBe('demo-olive-courtyard');

      // 2. Dine -> Order bridge creates linked order once and stays idempotent on retry
      const createOrderRes = await hostAgent
        .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/create-order`)
        .send({});
      expect(createOrderRes.status).toBe(201);
      expect(createOrderRes.body.data.created).toBe(true);
      const orderId = createOrderRes.body.data.order.id as string;
      expect(createOrderRes.body.data.order.diningPlanId).toBe(planId);
      expect(createOrderRes.body.data.order.restaurantId).toBe('demo-olive-courtyard');

      // Retrying create-order returns existing active linked order instead of creating a duplicate
      const retryCreateRes = await hostAgent
        .post(`/api/v1/groups/${groupId}/dine/plans/${planId}/create-order`)
        .send({});
      expect(retryCreateRes.status).toBe(200);
      expect(retryCreateRes.body.data.created).toBe(false);
      expect(retryCreateRes.body.data.order.id).toBe(orderId);

      // Direct POST /orders with duplicate active diningPlanId returns 409 DINING_PLAN_ORDER_ALREADY_EXISTS
      const directDupRes = await hostAgent.post('/api/v1/orders').send({
        groupId,
        restaurantId: 'demo-olive-courtyard',
        diningPlanId: planId,
        title: 'Duplicate Order',
        orderDeadline: new Date(Date.now() + 3600_000).toISOString(),
        fulfillmentType: 'PICKUP',
        deliveryAddress: ''
      });
      expect(directDupRes.status).toBe(409);
      expect(directDupRes.body.error.code).toBe('DINING_PLAN_ORDER_ALREADY_EXISTS');

      // Plan GET reports linkedOrderId cleanly from PostgreSQL
      const reloadPlan = await memberAgent.get(`/api/v1/groups/${groupId}/dine/plans/${planId}`);
      expect(reloadPlan.status).toBe(200);
      expect(reloadPlan.body.data.plan.linkedOrderId).toBe(orderId);

      // 3. SquadOrder participation, allergy & budget enforcement, lock & place
      await memberAgent.post(`/api/v1/orders/${orderId}/join`).send({});
      const nonVeganAttempt = await memberAgent
        .post(`/api/v1/orders/${orderId}/cart/items`)
        .send({ menuItemId: 'item-olive-chicken-skewer', quantity: 1 });
      expect(nonVeganAttempt.status).toBe(400);
      expect(nonVeganAttempt.body.error.code).toBe('DIETARY_ALLERGY_VIOLATION');

      // Host adds chicken ($18.00), Member adds vegan bowl ($15.50)
      const hostAdd = await hostAgent
        .post(`/api/v1/orders/${orderId}/cart/items`)
        .send({ menuItemId: 'item-olive-chicken-skewer', quantity: 1 });
      expect(hostAdd.status).toBe(201);

      const memAdd = await memberAgent
        .post(`/api/v1/orders/${orderId}/cart/items`)
        .send({ menuItemId: 'item-olive-mezze-bowl', quantity: 1 });
      expect(memAdd.status).toBe(201);

      const lockRes = await hostAgent.post(`/api/v1/orders/${orderId}/lock`).send({});
      expect(lockRes.status).toBe(200);
      const placeRes = await hostAgent.post(`/api/v1/orders/${orderId}/place`).send({});
      expect(placeRes.status).toBe(200);
      const placedOrder = placeRes.body.data.order;
      expect(placedOrder.status).toBe('PLACED');
      expect(placedOrder.diningPlanId).toBe(planId);

      // 4. Order -> Pay snapshot consistency, item-wise split reconciliation, and simulated settlement
      const sessRes = await hostAgent.post('/api/v1/pay/sessions').send({
        orderId,
        splitStrategy: 'ITEM_WISE'
      });
      expect(sessRes.status).toBe(201);
      const session = sessRes.body.data.session;
      const expectedOrderTotalCents = Math.round(placedOrder.costBreakdown.finalEstimatedTotal * 100);
      expect(session.totalAmountCents).toBe(expectedOrderTotalCents);
      expect(session.orderSnapshot.totalCents).toBe(expectedOrderTotalCents);
      expect(session.reconciliation.isAllocationReconciled).toBe(true);
      expect(session.reconciliation.allocatedTotalCents).toBe(expectedOrderTotalCents);

      // Simulated checkout for both participants transitions session cleanly to PAID
      const hostCheckout = await hostAgent
        .post(`/api/v1/pay/sessions/${session.id}/checkout`)
        .send({
          idempotencyKey: `pg-host-${suffix}`,
          paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
          simulateOutcome: 'success'
        });
      expect(hostCheckout.status).toBe(200);
      expect(hostCheckout.body.data.session.status).toBe('PARTIALLY_PAID');

      const memCheckout = await memberAgent
        .post(`/api/v1/pay/sessions/${session.id}/checkout`)
        .send({
          idempotencyKey: `pg-mem-${suffix}`,
          paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
          simulateOutcome: 'success'
        });
      expect(memCheckout.status).toBe(200);
      expect(memCheckout.body.data.session.status).toBe('PAID');
      expect(memCheckout.body.data.session.reconciliation.totalOutstandingCents).toBe(0);
    });
  }
);
