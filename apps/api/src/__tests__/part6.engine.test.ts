import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { PaymentOrderSnapshotDto } from '@squadchoice/shared';
import {
  computePaymentAllocations,
  distributeEquallyCents,
  distributeProportionallyCents
} from '../engine/paymentAllocation.js';

function makeSnapshot(
  overrides: Partial<PaymentOrderSnapshotDto> = {}
): PaymentOrderSnapshotDto {
  return {
    orderId: '00000000-0000-4000-8000-000000000601',
    groupId: '00000000-0000-4000-8000-000000000602',
    groupName: 'Friday Lunch Crew',
    orderTitle: 'Olive Courtyard Group Order',
    restaurantId: 'demo-olive-courtyard',
    restaurantName: 'The Olive Courtyard',
    fulfillmentType: 'DELIVERY',
    currency: 'USD',
    itemSubtotalCents: 10000,
    taxCents: 850,
    deliveryFeeCents: 1000,
    packagingFeeCents: 0,
    discountCents: 0,
    totalCents: 11850,
    participants: [
      {
        userId: 'user-host',
        fullName: 'Host User',
        avatarUrl: null,
        role: 'HOST',
        joinedAt: '2026-12-13T10:00:00.000Z',
        itemSubtotalCents: 6000,
        items: [
          {
            menuItemId: 'm1',
            itemName: 'Mezze Platter',
            quantity: 2,
            unitPriceCents: 2500,
            customizationTotalCents: 500,
            lineTotalCents: 6000
          }
        ]
      },
      {
        userId: 'user-member',
        fullName: 'Member User',
        avatarUrl: null,
        role: 'MEMBER',
        joinedAt: '2026-12-13T10:01:00.000Z',
        itemSubtotalCents: 4000,
        items: [
          {
            menuItemId: 'm2',
            itemName: 'Falafel Wrap',
            quantity: 2,
            unitPriceCents: 2000,
            customizationTotalCents: 0,
            lineTotalCents: 4000
          }
        ]
      }
    ],
    capturedAt: '2026-12-13T10:05:00.000Z',
    ...overrides
  };
}

describe('Part 6 — SquadPay Integer-Cent Allocation Engine & Migration', () => {
  it('assigns 100% of total to the host in HOST_PAYS and $0.00 to other members', () => {
    const snapshot = makeSnapshot({ totalCents: 17629 });
    const res = computePaymentAllocations({
      snapshot,
      hostUserId: 'user-host',
      strategy: 'HOST_PAYS',
      allocationVersion: 1
    });

    expect(res.isReconciled).toBe(true);
    expect(res.allocatedTotalCents).toBe(17629);
    const host = res.allocations.find((a) => a.userId === 'user-host')!;
    const member = res.allocations.find((a) => a.userId === 'user-member')!;
    expect(host.amountOwedCents).toBe(17629);
    expect(host.paymentStatus).toBe('PENDING');
    expect(member.amountOwedCents).toBe(0);
    expect(member.paymentStatus).toBe('NOT_REQUIRED');
  });

  it('distributes Equal Split deterministically down to the single cent ($176.29 across 3 & $0.01 across 3)', () => {
    expect(distributeEquallyCents(17629, 3)).toEqual([5877, 5876, 5876]);
    expect(distributeEquallyCents(1, 3)).toEqual([1, 0, 0]);

    const snapshot = makeSnapshot({
      itemSubtotalCents: 15000,
      taxCents: 1275,
      deliveryFeeCents: 1204,
      packagingFeeCents: 150,
      discountCents: 0,
      totalCents: 17629,
      participants: [
        {
          userId: 'u1',
          fullName: 'A',
          avatarUrl: null,
          role: 'HOST',
          joinedAt: '2026-12-13T10:00:00.000Z',
          itemSubtotalCents: 5000,
          items: []
        },
        {
          userId: 'u2',
          fullName: 'B',
          avatarUrl: null,
          role: 'MEMBER',
          joinedAt: '2026-12-13T10:01:00.000Z',
          itemSubtotalCents: 5000,
          items: []
        },
        {
          userId: 'u3',
          fullName: 'C',
          avatarUrl: null,
          role: 'MEMBER',
          joinedAt: '2026-12-13T10:02:00.000Z',
          itemSubtotalCents: 5000,
          items: []
        }
      ]
    });

    const res = computePaymentAllocations({
      snapshot,
      hostUserId: 'u1',
      strategy: 'EQUAL_SPLIT',
      allocationVersion: 1
    });

    expect(res.isReconciled).toBe(true);
    expect(res.allocatedTotalCents).toBe(17629);
    expect(res.allocations.map((a) => a.amountOwedCents)).toEqual([5877, 5876, 5876]);
  });

  it('computes ITEM_WISE split with proportional taxes/discounts, shared fees, zero-item member, and Hamilton rounding', () => {
    // Host has $60 items, Member A has $40 items, Member B joined with $0 items.
    // Shared delivery $10 is split equally between ordering participants ($5 each), tax $8.50 split 60/40 ($5.10 / $3.40).
    const snapshot = makeSnapshot({
      participants: [
        ...makeSnapshot().participants,
        {
          userId: 'user-zero',
          fullName: 'Zero Item Member',
          avatarUrl: null,
          role: 'MEMBER',
          joinedAt: '2026-12-13T10:02:00.000Z',
          itemSubtotalCents: 0,
          items: []
        }
      ]
    });

    const res = computePaymentAllocations({
      snapshot,
      hostUserId: 'user-host',
      strategy: 'ITEM_WISE',
      allocationVersion: 2
    });

    expect(res.isReconciled).toBe(true);
    expect(res.allocatedTotalCents).toBe(11850);

    const host = res.allocations.find((a) => a.userId === 'user-host')!;
    const member = res.allocations.find((a) => a.userId === 'user-member')!;
    const zero = res.allocations.find((a) => a.userId === 'user-zero')!;

    expect(host.itemSubtotalCents).toBe(6000);
    expect(host.taxAllocationCents).toBe(510);
    expect(host.deliveryAllocationCents).toBe(500);
    expect(host.amountOwedCents).toBe(7010);

    expect(member.itemSubtotalCents).toBe(4000);
    expect(member.taxAllocationCents).toBe(340);
    expect(member.deliveryAllocationCents).toBe(500);
    expect(member.amountOwedCents).toBe(4840);

    expect(zero.amountOwedCents).toBe(0);
    expect(zero.paymentStatus).toBe('NOT_REQUIRED');

    // Largest remainder checks for uneven weights + discounts
    expect(distributeProportionallyCents(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(distributeProportionallyCents(0, [300, 700])).toEqual([0, 0]);
  });

  it('handles discounts and empty carts safely without losing or creating cents', () => {
    const discounted = makeSnapshot({
      itemSubtotalCents: 10000,
      taxCents: 851,
      deliveryFeeCents: 499,
      packagingFeeCents: 150,
      discountCents: 1001,
      totalCents: 10499
    });
    const res = computePaymentAllocations({
      snapshot: discounted,
      hostUserId: 'user-host',
      strategy: 'ITEM_WISE',
      allocationVersion: 1
    });
    expect(res.isReconciled).toBe(true);
    expect(
      res.allocations.reduce((sum, a) => sum + a.amountOwedCents, 0)
    ).toBe(10499);

    const empty = makeSnapshot({
      itemSubtotalCents: 0,
      taxCents: 0,
      deliveryFeeCents: 0,
      packagingFeeCents: 0,
      discountCents: 0,
      totalCents: 0,
      participants: []
    });
    const emptyRes = computePaymentAllocations({
      snapshot: empty,
      hostUserId: 'user-host',
      strategy: 'ITEM_WISE',
      allocationVersion: 1
    });
    expect(emptyRes.isReconciled).toBe(true);
    expect(emptyRes.allocatedTotalCents).toBe(0);
  });

  it('includes complete PostgreSQL schema for all 7 SquadPay entities in 005_part6_squadpay.sql', async () => {
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const sql = await fs.readFile(
      path.resolve(__dirname, '../db/migrations/005_part6_squadpay.sql'),
      'utf8'
    );
    for (const table of [
      'payment_sessions',
      'payment_allocations',
      'payment_attempts',
      'payment_ledger_entries',
      'payment_refunds',
      'payment_reminders',
      'payment_provider_events'
    ]) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
  });
});
