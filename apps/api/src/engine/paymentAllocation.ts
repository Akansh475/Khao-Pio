import type {
  GroupOrderDto,
  ParticipantPaymentStatus,
  PaymentOrderSnapshotDto,
  PaymentOrderSnapshotItemDto,
  PaymentOrderSnapshotParticipantDto,
  PaymentSplitStrategy
} from '@squadchoice/shared';

export function toCents(amountUsd: number): number {
  if (!Number.isFinite(amountUsd)) return 0;
  return Math.round(amountUsd * 100);
}

export function buildPaymentOrderSnapshot(order: GroupOrderDto): PaymentOrderSnapshotDto {
  const participants: PaymentOrderSnapshotParticipantDto[] = order.participants.map((p) => {
    const items: PaymentOrderSnapshotItemDto[] = p.items.map((item) => {
      const unitPriceCents = toCents(item.unitPrice);
      const customizationTotalCents = toCents(item.customizationTotal);
      const lineTotalCents = (unitPriceCents + customizationTotalCents) * item.quantity;
      return {
        menuItemId: item.menuItemId,
        itemName: item.itemName,
        quantity: item.quantity,
        unitPriceCents,
        customizationTotalCents,
        lineTotalCents
      };
    });
    const itemSubtotalCents = items.reduce((sum, i) => sum + i.lineTotalCents, 0);
    return {
      userId: p.userId,
      fullName: p.fullName,
      avatarUrl: p.avatarUrl,
      role: p.role,
      joinedAt: p.joinedAt,
      itemSubtotalCents,
      items
    };
  });

  const itemSubtotalCents = participants.reduce((sum, p) => sum + p.itemSubtotalCents, 0);
  const taxCents = toCents(order.costBreakdown.estimatedTax);
  const deliveryFeeCents = toCents(order.costBreakdown.estimatedDeliveryFee);
  const packagingFeeCents = toCents(order.costBreakdown.packagingFee);
  const discountCents = Math.min(
    itemSubtotalCents,
    toCents(order.costBreakdown.discountAmount)
  );
  const totalCents = Math.max(
    0,
    itemSubtotalCents + taxCents + deliveryFeeCents + packagingFeeCents - discountCents
  );

  return {
    orderId: order.id,
    groupId: order.groupId,
    groupName: order.groupName,
    orderTitle: order.title,
    restaurantId: order.restaurantId,
    restaurantName: order.restaurant.name,
    fulfillmentType: order.fulfillmentType,
    currency: 'USD',
    itemSubtotalCents,
    taxCents,
    deliveryFeeCents,
    packagingFeeCents,
    discountCents,
    totalCents,
    participants,
    capturedAt: new Date().toISOString()
  };
}

/**
 * Distributes an integer cent total equally across `count` buckets.
 * Any remainder cents (+1 cent) go to the first `totalCents % count` buckets.
 */
export function distributeEquallyCents(totalCents: number, count: number): number[] {
  if (count <= 0) return [];
  const safeTotal = Math.max(0, Math.trunc(totalCents));
  const base = Math.floor(safeTotal / count);
  const remainder = safeTotal - base * count;
  return Array.from({ length: count }, (_, idx) => base + (idx < remainder ? 1 : 0));
}

/**
 * Distributes an integer cent total proportionally by integer weights using the
 * Largest Remainder (Hamilton) method so the sum strictly equals `totalCents`.
 */
export function distributeProportionallyCents(
  totalCents: number,
  weights: number[]
): number[] {
  if (weights.length === 0) return [];
  const safeTotal = Math.max(0, Math.trunc(totalCents));
  const weightSum = weights.reduce((acc, w) => acc + Math.max(0, Math.trunc(w)), 0);

  if (safeTotal === 0) {
    return weights.map(() => 0);
  }
  if (weightSum === 0) {
    return distributeEquallyCents(safeTotal, weights.length);
  }

  const shares = weights.map((w) => {
    const cleanW = Math.max(0, Math.trunc(w));
    const exact = safeTotal * cleanW;
    return {
      floor: Math.floor(exact / weightSum),
      rem: exact % weightSum
    };
  });

  const allocated = shares.reduce((sum, s) => sum + s.floor, 0);
  const leftover = safeTotal - allocated;

  const order = shares
    .map((s, idx) => ({ idx, rem: s.rem }))
    .sort((a, b) => b.rem - a.rem || a.idx - b.idx);

  const out = shares.map((s) => s.floor);
  for (let i = 0; i < leftover; i += 1) {
    out[order[i].idx] += 1;
  }
  return out;
}

export interface ComputedAllocationLine {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  role: PaymentOrderSnapshotParticipantDto['role'];
  strategy: PaymentSplitStrategy;
  allocationVersion: number;
  itemSubtotalCents: number;
  taxAllocationCents: number;
  deliveryAllocationCents: number;
  packagingAllocationCents: number;
  discountAllocationCents: number;
  amountOwedCents: number;
  paymentStatus: ParticipantPaymentStatus;
  lineItems: PaymentOrderSnapshotItemDto[];
}

export function computePaymentAllocations(params: {
  snapshot: PaymentOrderSnapshotDto;
  hostUserId: string;
  strategy: PaymentSplitStrategy;
  allocationVersion: number;
  includeZeroItemParticipantsInEqualSplit?: boolean;
}): {
  allocations: ComputedAllocationLine[];
  allocatedTotalCents: number;
  isReconciled: boolean;
} {
  const {
    snapshot,
    hostUserId,
    strategy,
    allocationVersion,
    includeZeroItemParticipantsInEqualSplit = true
  } = params;

  const sorted = snapshot.participants.slice().sort((a, b) => {
    const aHost = a.userId === hostUserId || a.role === 'HOST' ? 0 : 1;
    const bHost = b.userId === hostUserId || b.role === 'HOST' ? 0 : 1;
    if (aHost !== bHost) return aHost - bHost;
    const joinedCmp = a.joinedAt.localeCompare(b.joinedAt);
    if (joinedCmp !== 0) return joinedCmp;
    return a.userId.localeCompare(b.userId);
  });

  if (sorted.length === 0) {
    return {
      allocations: [],
      allocatedTotalCents: 0,
      isReconciled: snapshot.totalCents === 0
    };
  }

  let allocations: ComputedAllocationLine[];

  if (strategy === 'HOST_PAYS') {
    const hostIdx = Math.max(
      0,
      sorted.findIndex((p) => p.userId === hostUserId || p.role === 'HOST')
    );
    allocations = sorted.map((p, idx) => {
      const isResponsible = idx === hostIdx;
      const owed = isResponsible ? snapshot.totalCents : 0;
      return {
        userId: p.userId,
        fullName: p.fullName,
        avatarUrl: p.avatarUrl,
        role: p.role,
        strategy,
        allocationVersion,
        itemSubtotalCents: p.itemSubtotalCents,
        taxAllocationCents: isResponsible ? snapshot.taxCents : 0,
        deliveryAllocationCents: isResponsible ? snapshot.deliveryFeeCents : 0,
        packagingAllocationCents: isResponsible ? snapshot.packagingFeeCents : 0,
        discountAllocationCents: isResponsible ? snapshot.discountCents : 0,
        amountOwedCents: owed,
        paymentStatus: owed > 0 ? 'PENDING' : 'NOT_REQUIRED',
        lineItems: p.items.map((item) => ({ ...item }))
      };
    });
  } else if (strategy === 'EQUAL_SPLIT') {
    const activeIndices = sorted
      .map((p, idx) => ({ p, idx }))
      .filter(({ p }) => includeZeroItemParticipantsInEqualSplit || p.itemSubtotalCents > 0)
      .map(({ idx }) => idx);

    const eligibleIndices =
      activeIndices.length > 0 ? activeIndices : sorted.map((_, idx) => idx);

    const equalTotals = distributeEquallyCents(snapshot.totalCents, eligibleIndices.length);
    const equalTaxes = distributeEquallyCents(snapshot.taxCents, eligibleIndices.length);
    const equalDeliveries = distributeEquallyCents(
      snapshot.deliveryFeeCents,
      eligibleIndices.length
    );
    const equalPackaging = distributeEquallyCents(
      snapshot.packagingFeeCents,
      eligibleIndices.length
    );
    const equalDiscounts = distributeEquallyCents(
      snapshot.discountCents,
      eligibleIndices.length
    );

    const eligiblePosByIdx = new Map(eligibleIndices.map((idx, pos) => [idx, pos]));

    allocations = sorted.map((p, idx) => {
      const pos = eligiblePosByIdx.get(idx);
      const owed = pos !== undefined ? equalTotals[pos] : 0;
      return {
        userId: p.userId,
        fullName: p.fullName,
        avatarUrl: p.avatarUrl,
        role: p.role,
        strategy,
        allocationVersion,
        itemSubtotalCents: p.itemSubtotalCents,
        taxAllocationCents: pos !== undefined ? equalTaxes[pos] : 0,
        deliveryAllocationCents: pos !== undefined ? equalDeliveries[pos] : 0,
        packagingAllocationCents: pos !== undefined ? equalPackaging[pos] : 0,
        discountAllocationCents: pos !== undefined ? equalDiscounts[pos] : 0,
        amountOwedCents: owed,
        paymentStatus: owed > 0 ? 'PENDING' : 'NOT_REQUIRED',
        lineItems: p.items.map((item) => ({ ...item }))
      };
    });
  } else {
    // ITEM_WISE split
    if (snapshot.itemSubtotalCents === 0) {
      const equalTotals = distributeEquallyCents(snapshot.totalCents, sorted.length);
      const equalTaxes = distributeEquallyCents(snapshot.taxCents, sorted.length);
      const equalDeliveries = distributeEquallyCents(snapshot.deliveryFeeCents, sorted.length);
      const equalPackaging = distributeEquallyCents(snapshot.packagingFeeCents, sorted.length);
      const equalDiscounts = distributeEquallyCents(snapshot.discountCents, sorted.length);
      allocations = sorted.map((p, idx) => ({
        userId: p.userId,
        fullName: p.fullName,
        avatarUrl: p.avatarUrl,
        role: p.role,
        strategy,
        allocationVersion,
        itemSubtotalCents: 0,
        taxAllocationCents: equalTaxes[idx],
        deliveryAllocationCents: equalDeliveries[idx],
        packagingAllocationCents: equalPackaging[idx],
        discountAllocationCents: equalDiscounts[idx],
        amountOwedCents: equalTotals[idx],
        paymentStatus: equalTotals[idx] > 0 ? 'PENDING' : 'NOT_REQUIRED',
        lineItems: []
      }));
    } else {
      const weights = sorted.map((p) => p.itemSubtotalCents);
      const taxShares = distributeProportionallyCents(snapshot.taxCents, weights);
      const discountShares = distributeProportionallyCents(snapshot.discountCents, weights);

      const orderingIndices = sorted
        .map((p, idx) => (p.itemSubtotalCents > 0 ? idx : -1))
        .filter((idx) => idx >= 0);

      const deliveryShares = distributeEquallyCents(
        snapshot.deliveryFeeCents,
        orderingIndices.length
      );
      const packagingShares = distributeEquallyCents(
        snapshot.packagingFeeCents,
        orderingIndices.length
      );
      const orderingPosByIdx = new Map(orderingIndices.map((idx, pos) => [idx, pos]));

      allocations = sorted.map((p, idx) => {
        const pos = orderingPosByIdx.get(idx);
        const tax = taxShares[idx];
        const delivery = pos !== undefined ? deliveryShares[pos] : 0;
        const packaging = pos !== undefined ? packagingShares[pos] : 0;
        const discount = discountShares[idx];
        const owed = Math.max(0, p.itemSubtotalCents + tax + delivery + packaging - discount);
        return {
          userId: p.userId,
          fullName: p.fullName,
          avatarUrl: p.avatarUrl,
          role: p.role,
          strategy,
          allocationVersion,
          itemSubtotalCents: p.itemSubtotalCents,
          taxAllocationCents: tax,
          deliveryAllocationCents: delivery,
          packagingAllocationCents: packaging,
          discountAllocationCents: discount,
          amountOwedCents: owed,
          paymentStatus: owed > 0 ? 'PENDING' : 'NOT_REQUIRED',
          lineItems: p.items.map((item) => ({ ...item }))
        };
      });
    }
  }

  const allocatedTotalCents = allocations.reduce((sum, a) => sum + a.amountOwedCents, 0);
  return {
    allocations,
    allocatedTotalCents,
    isReconciled: allocatedTotalCents === snapshot.totalCents
  };
}
