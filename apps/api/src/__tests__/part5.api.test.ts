import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { InMemoryTestStore } from '../repositories/memory.store.js';

describe('Part 5 — SquadOrder REST API Integration', () => {
  async function setupOrderSquad() {
    const store = new InMemoryTestStore();
    const app = createApp({ dataStore: store });
    const hostAgent = request.agent(app);
    const memberAgent = request.agent(app);
    const outsiderAgent = request.agent(app);

    await hostAgent.post('/api/v1/auth/register').send({
      fullName: 'Maya Host',
      email: 'maya-order@squad.test',
      password: 'Password123',
      foodBudget: 35
    });

    await memberAgent.post('/api/v1/auth/register').send({
      fullName: 'Sam Member',
      email: 'sam-order@squad.test',
      password: 'Password123',
      foodBudget: 20,
      dietaryPreferences: ['Vegan']
    });

    await outsiderAgent.post('/api/v1/auth/register').send({
      fullName: 'Jordan Outsider',
      email: 'jordan-order@squad.test',
      password: 'Password123'
    });

    const groupRes = await hostAgent.post('/api/v1/groups').send({
      name: 'Engineering Lunch Squad',
      description: 'Daily group lunch',
      maxBudgetPerPerson: 30
    });
    const groupId = groupRes.body.data.group.id as string;
    const code = groupRes.body.data.group.invitations[0].code as string;
    await memberAgent.post('/api/v1/groups/join').send({ code });

    return { app, store, hostAgent, memberAgent, outsiderAgent, groupId };
  }

  it('enforces group permissions, order creation validation, duplicate join prevention, and menu discovery', async () => {
    const { hostAgent, memberAgent, outsiderAgent, groupId } = await setupOrderSquad();

    // Public discovery + menu endpoints work
    const restRes = await hostAgent.get('/api/v1/order/restaurants?cuisine=Mediterranean');
    expect(restRes.status).toBe(200);
    expect(restRes.body.data.restaurants.length).toBeGreaterThan(0);

    const menuRes = await hostAgent.get('/api/v1/order/restaurants/demo-olive-courtyard/menu');
    expect(menuRes.status).toBe(200);
    expect(menuRes.body.data.menu.categories.length).toBeGreaterThan(0);

    const futureDeadline = new Date(Date.now() + 3600_000).toISOString();
    const pastDeadline = new Date(Date.now() - 3600_000).toISOString();

    // Past deadline rejected
    const badDeadline = await hostAgent.post('/api/v1/orders').send({
      groupId,
      restaurantId: 'demo-olive-courtyard',
      title: 'Past Order',
      orderDeadline: pastDeadline,
      fulfillmentType: 'DELIVERY',
      deliveryAddress: '100 Main St'
    });
    expect(badDeadline.status).toBe(400);
    expect(badDeadline.body.error.code).toBe('INVALID_ORDER_DEADLINE');

    // Member cannot create group order
    const memberCreate = await memberAgent.post('/api/v1/orders').send({
      groupId,
      restaurantId: 'demo-olive-courtyard',
      title: 'Member Order',
      orderDeadline: futureDeadline,
      fulfillmentType: 'PICKUP'
    });
    expect(memberCreate.status).toBe(403);
    expect(memberCreate.body.error.code).toBe('HOST_PERMISSION_REQUIRED');

    // Host creates open group order
    const created = await hostAgent.post('/api/v1/orders').send({
      groupId,
      restaurantId: 'demo-olive-courtyard',
      title: 'Friday Lunch Order',
      orderDeadline: futureDeadline,
      fulfillmentType: 'DELIVERY',
      deliveryAddress: '420 Innovation Way',
      maxIndividualBudget: 25,
      openImmediately: true
    });
    expect(created.status).toBe(201);
    const orderId = created.body.data.order.id as string;
    expect(created.body.data.order.status).toBe('OPEN');

    // Outsider cannot access order
    const outsiderRead = await outsiderAgent.get(`/api/v1/orders/${orderId}`);
    expect(outsiderRead.status).toBe(403);

    // Member joins order once; second join rejected
    const join1 = await memberAgent.post(`/api/v1/orders/${orderId}/join`).send({});
    expect(join1.status).toBe(200);

    const join2 = await memberAgent.post(`/api/v1/orders/${orderId}/join`).send({});
    expect(join2.status).toBe(409);
    expect(join2.body.error.code).toBe('ALREADY_PARTICIPATING');
  });

  it('enforces server-side prices, budget limits, item ownership, locking, lifecycle, and demo tracking', async () => {
    const { hostAgent, memberAgent, groupId } = await setupOrderSquad();
    const futureDeadline = new Date(Date.now() + 3600_000).toISOString();

    const created = await hostAgent.post('/api/v1/orders').send({
      groupId,
      restaurantId: 'demo-olive-courtyard',
      title: 'Sprint Lunch Order',
      orderDeadline: futureDeadline,
      fulfillmentType: 'DELIVERY',
      deliveryAddress: '420 Innovation Way',
      maxIndividualBudget: 22,
      openImmediately: true
    });
    const orderId = created.body.data.order.id as string;

    // Unavailable item rejected
    const unavailRes = await memberAgent.post(`/api/v1/orders/${orderId}/cart/items`).send({
      menuItemId: 'item-olive-lamb-special',
      quantity: 1
    });
    expect(unavailRes.status).toBe(400);
    expect(unavailRes.body.error.code).toBe('MENU_ITEM_UNAVAILABLE');

    // Member adds available item with customization (server resolves $15.50 + $2.50 = $18.00)
    // Even if client passes fake unitPrice, server ignores it
    const addRes = await memberAgent.post(`/api/v1/orders/${orderId}/cart/items`).send({
      menuItemId: 'item-olive-mezze-bowl',
      quantity: 1,
      customizationIds: ['cust-olive-avocado'],
      specialInstructions: 'Extra lemon',
      unitPrice: 0.01
    });
    expect(addRes.status).toBe(201);
    const memberParticipant = addRes.body.data.order.participants.find(
      (p: { fullName: string }) => p.fullName === 'Sam Member'
    );
    expect(memberParticipant.individualSubtotal).toBe(18);
    const memberItemId = memberParticipant.items[0].id as string;

    // Exceeding maxIndividualBudget ($22) rejected
    const overBudget = await memberAgent.post(`/api/v1/orders/${orderId}/cart/items`).send({
      menuItemId: 'item-olive-hummus',
      quantity: 1
    });
    expect(overBudget.status).toBe(400);
    expect(overBudget.body.error.code).toBe('BUDGET_EXCEEDED');

    // Host adds item
    const hostAdd = await hostAgent.post(`/api/v1/orders/${orderId}/cart/items`).send({
      menuItemId: 'item-olive-chicken-skewer',
      quantity: 1
    });
    expect(hostAdd.status).toBe(201);
    const hostParticipant = hostAdd.body.data.order.participants.find(
      (p: { fullName: string }) => p.fullName === 'Maya Host'
    );
    const hostItemId = hostParticipant.items[0].id as string;

    // Member cannot remove host's cart item
    const forbiddenDelete = await memberAgent.delete(
      `/api/v1/orders/${orderId}/cart/items/${hostItemId}`
    );
    expect(forbiddenDelete.status).toBe(403);
    expect(forbiddenDelete.body.error.code).toBe('CART_ITEM_FORBIDDEN');

    // SquadAI recommendations endpoint works
    const recRes = await memberAgent.get(`/api/v1/orders/${orderId}/recommendations`);
    expect(recRes.status).toBe(200);
    expect(recRes.body.data.recommendations.groupSafeMenuItems.length).toBeGreaterThan(0);

    // Host locks order -> member cannot update or add items
    const lockRes = await hostAgent.post(`/api/v1/orders/${orderId}/lock`).send({});
    expect(lockRes.status).toBe(200);
    expect(lockRes.body.data.order.status).toBe('LOCKED');

    const lockedEdit = await memberAgent
      .patch(`/api/v1/orders/${orderId}/cart/items/${memberItemId}`)
      .send({ quantity: 2 });
    expect(lockedEdit.status).toBe(409);
    expect(lockedEdit.body.error.code).toBe('ORDER_LOCKED');

    // Host places order & advances demo tracking to completion
    const placeRes = await hostAgent.post(`/api/v1/orders/${orderId}/place`).send({});
    expect(placeRes.status).toBe(200);
    expect(placeRes.body.data.order.status).toBe('PLACED');
    expect(placeRes.body.data.order.trackingEvents).toHaveLength(1);
    expect(placeRes.body.data.order.trackingEvents[0].isDemoTracking).toBe(true);

    // Cannot cancel after PLACED
    const cancelPlaced = await hostAgent.post(`/api/v1/orders/${orderId}/cancel`).send({});
    expect(cancelPlaced.status).toBe(409);
    expect(cancelPlaced.body.error.code).toBe('INVALID_ORDER_TRANSITION');

    // Advance tracking through remaining 5 stages -> completes order
    let latestStatus = 'PLACED';
    for (let i = 0; i < 5; i += 1) {
      const adv = await hostAgent.post(`/api/v1/orders/${orderId}/tracking/advance`).send({});
      expect(adv.status).toBe(200);
      latestStatus = adv.body.data.order.status;
    }
    expect(latestStatus).toBe('COMPLETED');
  });

  it('rejects cart submissions once the ordering deadline has passed and supports cancellation', async () => {
    const { store, hostAgent, memberAgent, groupId } = await setupOrderSquad();
    const soonDeadline = new Date(Date.now() + 60_000).toISOString();

    const created = await hostAgent.post('/api/v1/orders').send({
      groupId,
      restaurantId: 'demo-olive-courtyard',
      title: 'Deadline Test Order',
      orderDeadline: soonDeadline,
      fulfillmentType: 'PICKUP',
      openImmediately: true
    });
    const orderId = created.body.data.order.id as string;

    // Force deadline into the past directly in store to simulate clock expiry
    const rawOrder = (store as unknown as { groupOrders: Map<string, { orderDeadline: string }> })
      .groupOrders.get(orderId)!;
    rawOrder.orderDeadline = new Date(Date.now() - 5000).toISOString();

    const lateAdd = await memberAgent.post(`/api/v1/orders/${orderId}/cart/items`).send({
      menuItemId: 'item-olive-mezze-bowl',
      quantity: 1
    });
    expect(lateAdd.status).toBe(409);
    expect(lateAdd.body.error.code).toBe('ORDER_DEADLINE_PASSED');

    const cancelRes = await hostAgent.post(`/api/v1/orders/${orderId}/cancel`).send({
      reason: 'Missed deadline'
    });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.order.status).toBe('CANCELLED');
  });
});
