import type {
  OrderCostBreakdownDto,
  OrderFulfillmentType,
  RestaurantDto
} from '@squadchoice/shared';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export const SHARED_DELIVERY_FEE_USD = 4.99;
export const SHARED_PACKAGING_FEE_USD = 1.5;

export function calculateOrderCostBreakdown(params: {
  orderId: string;
  restaurant: RestaurantDto;
  fulfillmentType: OrderFulfillmentType;
  participantSubtotals: number[];
}): OrderCostBreakdownDto {
  const { orderId, restaurant, fulfillmentType, participantSubtotals } = params;
  const itemSubtotal = round2(
    participantSubtotals.reduce((sum, val) => sum + Math.max(0, val), 0)
  );
  const participantCount = participantSubtotals.length;
  const now = new Date().toISOString();

  if (itemSubtotal <= 0) {
    return {
      orderId,
      currency: 'USD',
      itemSubtotal: 0,
      estimatedTax: 0,
      estimatedDeliveryFee: 0,
      packagingFee: 0,
      discountAmount: 0,
      finalEstimatedTotal: 0,
      participantCount,
      isEstimate: true,
      isDemoEstimate: restaurant.isDemoData,
      assumptions: [
        'No items have been added to the group cart yet.',
        'Shared delivery and packaging fees are applied once per group order once items are added.',
        'Payment settlement is handled in SquadPay (Part 6).'
      ],
      updatedAt: now
    };
  }

  const taxRatePercent = Math.max(0, restaurant.costProfile.taxRatePercent);
  const estimatedTax = round2(itemSubtotal * (taxRatePercent / 100));
  const estimatedDeliveryFee =
    fulfillmentType === 'DELIVERY' ? SHARED_DELIVERY_FEE_USD : 0;
  const packagingFee = SHARED_PACKAGING_FEE_USD;

  let discountAmount = 0;
  let appliedOfferTitle: string | null = null;
  let isDemoOffer = false;

  for (const offer of restaurant.offers) {
    let candidate = 0;
    if (offer.discountPercent !== null && offer.discountPercent > 0) {
      candidate = round2(itemSubtotal * (offer.discountPercent / 100));
    } else if (offer.discountFlatAmount !== null && offer.discountFlatAmount > 0) {
      candidate = round2(offer.discountFlatAmount);
    }
    if (candidate > discountAmount) {
      discountAmount = candidate;
      appliedOfferTitle = offer.title;
      isDemoOffer = offer.isDemoOffer;
    }
  }
  discountAmount = Math.min(itemSubtotal, discountAmount);

  const finalEstimatedTotal = round2(
    Math.max(
      0,
      itemSubtotal + estimatedTax + estimatedDeliveryFee + packagingFee - discountAmount
    )
  );

  const assumptions = [
    `Estimated tax rate: ${taxRatePercent}% applied to group item subtotal.`,
    fulfillmentType === 'DELIVERY'
      ? `Shared delivery fee ($${SHARED_DELIVERY_FEE_USD.toFixed(2)}) applied once per group order, not per participant.`
      : 'Pickup selected: $0.00 delivery fee.',
    `Shared eco-packaging fee ($${SHARED_PACKAGING_FEE_USD.toFixed(2)}) applied once per group order.`,
    'Payment split and settlement are handled separately in SquadPay (Part 6).'
  ];

  if (appliedOfferTitle) {
    assumptions.push(`Applied ${isDemoOffer ? 'demo ' : ''}offer "${appliedOfferTitle}".`);
  }

  return {
    orderId,
    currency: 'USD',
    itemSubtotal,
    estimatedTax,
    estimatedDeliveryFee,
    packagingFee,
    discountAmount,
    finalEstimatedTotal,
    participantCount,
    isEstimate: true,
    isDemoEstimate: restaurant.isDemoData || isDemoOffer,
    assumptions,
    updatedAt: now
  };
}
