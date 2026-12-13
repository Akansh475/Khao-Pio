import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { InMemoryTestStore } from '../repositories/memory.store.js';

async function setupPlacedOrderFixture(app: ReturnType<typeof createApp>) {
  const hostAgent = request.agent(app);
  const memberAgent = request.agent(app);
  const outsiderAgent = request.agent(app);

  const hostRes = await hostAgent.post('/api/v1/auth/register').send({
    fullName: 'Pay Host',
    email: 'pay-host@squadchoice.test',
    password: 'Password123',
    foodBudget: 45
  });
  const memberRes = await memberAgent.post('/api/v1/auth/register').send({
    fullName: 'Pay Member',
    email: 'pay-member@squadchoice.test',
    password: 'Password123',
    foodBudget: 35
  });
  await outsiderAgent.post('/api/v1/auth/register').send({
    fullName: 'Outsider',
    email: 'pay-outsider@squadchoice.test',
    password: 'Password123'
  });

  const groupRes = await hostAgent.post('/api/v1/groups').send({
    name: 'SquadPay Lunch Team',
    description: 'Testing bill splits',
    maxBudgetPerPerson: 40
  });
  const groupId = groupRes.body.data.group.id as string;
  const inviteCode = groupRes.body.data.group.invitations[0].code as string;
  await memberAgent.post('/api/v1/groups/join').send({ code: inviteCode });

  const deadline = new Date(Date.now() + 3600_000).toISOString();
  const orderRes = await hostAgent.post('/api/v1/orders').send({
    groupId,
    restaurantId: 'demo-olive-courtyard',
    title: 'Team Mezze Lunch',
    orderDeadline: deadline,
    fulfillmentType: 'DELIVERY',
    deliveryAddress: '400 Squad Way'
  });
  const orderId = orderRes.body.data.order.id as string;

  await memberAgent.post(`/api/v1/orders/${orderId}/join`).send({});

  const menuRes = await hostAgent.get('/api/v1/order/restaurants/demo-olive-courtyard/menu');
  const allItems = menuRes.body.data.menu.categories.flatMap(
    (c: { items: Array<{ id: string; isAvailable: boolean }> }) => c.items
  );
  const availableItems = allItems.filter((i: { isAvailable: boolean }) => i.isAvailable);

  await hostAgent.post(`/api/v1/orders/${orderId}/cart/items`).send({
    menuItemId: availableItems[0].id,
    quantity: 2
  });
  await memberAgent.post(`/api/v1/orders/${orderId}/cart/items`).send({
    menuItemId: availableItems[1].id,
    quantity: 1
  });

  await hostAgent.post(`/api/v1/orders/${orderId}/lock`).send({});
  const placedRes = await hostAgent.post(`/api/v1/orders/${orderId}/place`).send({});

  return {
    groupId,
    orderId,
    hostUserId: hostRes.body.data.user.id as string,
    memberUserId: memberRes.body.data.user.id as string,
    totalCents: Math.round(
      placedRes.body.data.order.costBreakdown.finalEstimatedTotal * 100
    ),
    hostAgent,
    memberAgent,
    outsiderAgent
  };
}

describe('Part 6 — SquadPay Payment Sessions, Split Strategies, Ledger & Simulated Checkout API', () => {
  it('enforces order placement prerequisite, host permissions, duplicate prevention, and strategy locking', async () => {
    const store = new InMemoryTestStore();
    const app = createApp({ dataStore: store });
    const fixture = await setupPlacedOrderFixture(app);

    // Non-host cannot create payment session
    const memberCreate = await fixture.memberAgent.post('/api/v1/pay/sessions').send({
      orderId: fixture.orderId,
      splitStrategy: 'EQUAL_SPLIT'
    });
    expect(memberCreate.status).toBe(403);
    expect(memberCreate.body.error.code).toBe('HOST_PERMISSION_REQUIRED');

    // Host creates payment session with HOST_PAYS
    const createRes = await fixture.hostAgent.post('/api/v1/pay/sessions').send({
      orderId: fixture.orderId,
      splitStrategy: 'HOST_PAYS'
    });
    expect(createRes.status).toBe(201);
    const session = createRes.body.data.session;
    expect(session.splitStrategy).toBe('HOST_PAYS');
    expect(session.totalAmountCents).toBe(fixture.totalCents);
    expect(session.reconciliation.isAllocationReconciled).toBe(true);
    expect(session.isDemoMode).toBe(true);

    // Duplicate active payment session blocked
    const dupRes = await fixture.hostAgent.post('/api/v1/pay/sessions').send({
      orderId: fixture.orderId,
      splitStrategy: 'EQUAL_SPLIT'
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('PAYMENT_SESSION_ALREADY_EXISTS');

    // Outsider denied access
    const outsiderRes = await fixture.outsiderAgent.get(
      `/api/v1/pay/sessions/${session.id}`
    );
    expect(outsiderRes.status).toBe(403);

    // Zero-obligation member cannot simulate payment while HOST_PAYS is active
    const memberZeroPay = await fixture.memberAgent
      .post(`/api/v1/pay/sessions/${session.id}/checkout`)
      .send({
        idempotencyKey: 'member-zero-try-1',
        paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
        simulateOutcome: 'success'
      });
    expect(memberZeroPay.status).toBe(400);
    expect(memberZeroPay.body.error.code).toBe('ZERO_PAYMENT_OBLIGATION');

    // Host switches strategy to ITEM_WISE -> version bumps to 2
    const switchRes = await fixture.hostAgent
      .post(`/api/v1/pay/sessions/${session.id}/strategy`)
      .send({ splitStrategy: 'ITEM_WISE' });
    expect(switchRes.status).toBe(200);
    expect(switchRes.body.data.session.splitStrategy).toBe('ITEM_WISE');
    expect(switchRes.body.data.session.allocationVersion).toBe(2);
    expect(switchRes.body.data.session.reconciliation.isAllocationReconciled).toBe(true);

    // Simulated failure then retry with idempotency
    const failRes = await fixture.memberAgent
      .post(`/api/v1/pay/sessions/${session.id}/checkout`)
      .send({
        idempotencyKey: 'member-fail-key-1',
        paymentMethodPlaceholder: 'DEMO_UPI_SIMULATOR',
        simulateOutcome: 'failure'
      });
    expect(failRes.status).toBe(200);
    expect(failRes.body.data.attempt.status).toBe('FAILED');
    expect(failRes.body.data.session.status).toBe('AWAITING_PAYMENT');

    const retryRes = await fixture.memberAgent
      .post(`/api/v1/pay/sessions/${session.id}/checkout`)
      .send({
        idempotencyKey: 'member-retry-key-2',
        paymentMethodPlaceholder: 'DEMO_UPI_SIMULATOR',
        simulateOutcome: 'success'
      });
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.attempt.status).toBe('SUCCEEDED');
    expect(retryRes.body.data.session.status).toBe('PARTIALLY_PAID');

    // Idempotent replay with same key returns same attempt without double charging
    const replayRes = await fixture.memberAgent
      .post(`/api/v1/pay/sessions/${session.id}/checkout`)
      .send({
        idempotencyKey: 'member-retry-key-2',
        paymentMethodPlaceholder: 'DEMO_UPI_SIMULATOR',
        simulateOutcome: 'success'
      });
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.data.idempotentReplay).toBe(true);

    // New key after already settled is blocked
    const doublePayRes = await fixture.memberAgent
      .post(`/api/v1/pay/sessions/${session.id}/checkout`)
      .send({
        idempotencyKey: 'member-extra-key-3',
        paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
        simulateOutcome: 'success'
      });
    expect(doublePayRes.status).toBe(409);
    expect(doublePayRes.body.error.code).toBe('ALREADY_PAID');

    // Strategy cannot be changed after a simulated payment succeeded
    const lockedStratRes = await fixture.hostAgent
      .post(`/api/v1/pay/sessions/${session.id}/strategy`)
      .send({ splitStrategy: 'EQUAL_SPLIT' });
    expect(lockedStratRes.status).toBe(409);
    expect(lockedStratRes.body.error.code).toBe('STRATEGY_LOCKED_AFTER_PAYMENT');

    // Reminder cooldown check on host unpaid obligation (or remind host? Let's remind host!)
    const rem1 = await fixture.hostAgent
      .post(`/api/v1/pay/sessions/${session.id}/reminders`)
      .send({
        targetUserId: fixture.hostUserId,
        message: 'Reminder to complete host split'
      });
    expect(rem1.status).toBe(201);
    const remSpam = await fixture.hostAgent
      .post(`/api/v1/pay/sessions/${session.id}/reminders`)
      .send({
        targetUserId: fixture.hostUserId,
        message: 'Duplicate immediate reminder'
      });
    expect(remSpam.status).toBe(429);

    // Host completes payment -> PAID
    const hostPayRes = await fixture.hostAgent
      .post(`/api/v1/pay/sessions/${session.id}/checkout`)
      .send({
        idempotencyKey: 'host-pay-key-1',
        paymentMethodPlaceholder: 'DEMO_CARD_SIMULATOR',
        simulateOutcome: 'success'
      });
    expect(hostPayRes.status).toBe(200);
    expect(hostPayRes.body.data.session.status).toBe('PAID');
    expect(
      hostPayRes.body.data.session.reconciliation.totalCollectedSimulatedCents
    ).toBe(fixture.totalCents);

    // Host issues partial simulated refund to member
    const partialRefundRes = await fixture.hostAgent
      .post(`/api/v1/pay/sessions/${session.id}/refunds`)
      .send({
        targetUserId: fixture.memberUserId,
        amountCents: 200,
        reason: 'Missing drink adjustment (Demo)'
      });
    expect(partialRefundRes.status).toBe(201);
    expect(
      partialRefundRes.body.data.session.reconciliation.totalRefundedSimulatedCents
    ).toBe(200);
    const memberAlloc = partialRefundRes.body.data.session.allocations.find(
      (a: { userId: string }) => a.userId === fixture.memberUserId
    );
    expect(memberAlloc.paymentStatus).toBe('PARTIALLY_REFUNDED');

    // Ledger retains full append-only audit trail
    const ledgerRes = await fixture.memberAgent.get(
      `/api/v1/pay/sessions/${session.id}/ledger`
    );
    expect(ledgerRes.status).toBe(200);
    const types = ledgerRes.body.data.ledgerEntries.map(
      (e: { eventType: string }) => e.eventType
    );
    expect(types).toContain('OBLIGATION_CREATED');
    expect(types).toContain('PAYMENT_ATTEMPT_INITIATED');
    expect(types).toContain('PAYMENT_SIMULATION_FAILED');
    expect(types).toContain('PAYMENT_SIMULATION_SUCCEEDED');
    expect(types).toContain('PAYMENT_REFUNDED');
  });

  it('auto-refunds partial simulated payments when host cancels a session before full settlement', async () => {
    const store = new InMemoryTestStore();
    const app = createApp({ dataStore: store });
    const fixture = await setupPlacedOrderFixture(app);

    const createRes = await fixture.hostAgent.post('/api/v1/pay/sessions').send({
      orderId: fixture.orderId,
      splitStrategy: 'EQUAL_SPLIT'
    });
    const sessionId = createRes.body.data.session.id as string;

    await fixture.memberAgent.post(`/api/v1/pay/sessions/${sessionId}/checkout`).send({
      idempotencyKey: 'partial-pay-cancel-1',
      paymentMethodPlaceholder: 'DEMO_INSTANT_PAY',
      simulateOutcome: 'success'
    });

    const cancelRes = await fixture.hostAgent
      .post(`/api/v1/pay/sessions/${sessionId}/cancel`)
      .send({ reason: 'Restaurant ran out of platter' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.session.status).toBe('CANCELLED');
    expect(cancelRes.body.data.session.refunds.length).toBe(1);
    expect(
      cancelRes.body.data.session.reconciliation.netSimulatedCollectedCents
    ).toBe(0);
  });
});
