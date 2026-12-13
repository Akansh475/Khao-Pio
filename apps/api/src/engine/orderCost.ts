import type {
  OrderCostBreakdownDto,
  OrderFulfillmentType,
  RestaurantDto
} from '@squadchoice/shared';
import { toCents } from './paymentAllocation.js';

export const SHARED_DELIVERY_FEE_USD = 4.99;
export const SHARED_PACKAGING_FEE_USD = 1.5;

export const SHARED_DELIVERY_FEE_CENTS = 499;
export const SHARED_PACKAGING_FEE_CENTS = 150;

function centsToUsd(cents: number): number {
  return Math.round(cents) / 100;
}

/**
 * Computes integer percentage of minor-unit cents using deterministic half-up rounding
 * (eliminates IEEE-754 float truncation on `.xx5` decimal boundaries such as 15% of $15.50).
 */
export function calculatePercentOfCents(baseCents: number, ratePercent: number): number {
  if (baseCents <= 0 || ratePercent <= 0) return 0;
  const basisPoints = Math.round(ratePercent * 100);
  return Math.floor((baseCents * basisPoints + 5000) / 10000);
}

/**
 * Computes the strict effective individual budget ceiling for a group order participant
 * using the tightest non-null constraint among order-wide cap and participant/profile budget.
 */
export function resolveParticipantEffectiveBudgetUsd(params: {
  orderMaxIndividualBudget: number | null;
  participantBudgetLimit: number | null;
  profileFoodBudget: number | null;
}): number | null {
  const personal = params.participantBudgetLimit ?? params.profileFoodBudget;
  if (params.orderMaxIndividualBudget !== null && personal !== null) {
    return Math.min(params.orderMaxIndividualBudget, personal);
  }
  return params.orderMaxIndividualBudget ?? personal ?? null;
}

function parseOfferMinimumCents(description: string, termsNote: string): number {
  const combined = `${description} ${termsNote}`;
  const match = combined.match(/\bover\s*\$(\d+(?:\.\d{1,2})?)/i);
  if (!match) return 0;
  return toCents(Number(match[1]));
}

export function calculateOrderCostBreakdown(params: {
  orderId: string;
  restaurant: RestaurantDto;
  fulfillmentType: OrderFulfillmentType;
  participantSubtotals: number[];
}): OrderCostBreakdownDto {
  const { orderId, restaurant, fulfillmentType, participantSubtotals } = params;
  const itemSubtotalCents = participantSubtotals.reduce(
    (sum, val) => sum + Math.max(0, toCents(val)),
    0
  );
  const participantCount = participantSubtotals.length;
  const now = new Date().toISOString();

  if (itemSubtotalCents <= 0) {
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
  const estimatedTaxCents = calculatePercentOfCents(itemSubtotalCents, taxRatePercent);
  const estimatedDeliveryFeeCents =
    fulfillmentType === 'DELIVERY' ? SHARED_DELIVERY_FEE_CENTS : 0;
  const packagingFeeCents = SHARED_PACKAGING_FEE_CENTS;

  let discountCents = 0;
  let appliedOfferTitle: string | null = null;
  let isDemoOffer = false;

  for (const offer of restaurant.offers) {
    const minSubtotalCents = parseOfferMinimumCents(offer.description, offer.termsNote);
    if (minSubtotalCents > 0 && itemSubtotalCents < minSubtotalCents) {
      continue;
    }

    let candidateCents = 0;
    if (offer.discountPercent !== null && offer.discountPercent > 0) {
      candidateCents = calculatePercentOfCents(itemSubtotalCents, offer.discountPercent);
    } else if (offer.discountFlatAmount !== null && offer.discountFlatAmount > 0) {
      candidateCents = Math.max(0, toCents(offer.discountFlatAmount));
    }
    if (candidateCents > discountCents) {
      discountCents = candidateCents;
      appliedOfferTitle = offer.title;
      isDemoOffer = offer.isDemoOffer;
    }
  }
  discountCents = Math.min(itemSubtotalCents, discountCents);

  const finalEstimatedTotalCents = Math.max(
    0,
    itemSubtotalCents +
      estimatedTaxCents +
      estimatedDeliveryFeeCents +
      packagingFeeCents -
      discountCents
  );

  const assumptions = [
    `Estimated tax rate: ${taxRatePercent}% applied to group item subtotal (integer-cent rounded).`,
    fulfillmentType === 'DELIVERY'
      ? `Shared delivery fee ($${SHARED_DELIVERY_FEE_USD.toFixed(2)}) applied once per group order, not per participant.`
      : 'Pickup selected: $0.00 delivery fee.',
    `Shared eco-packaging fee ($${SHARED_PACKAGING_FEE_USD.toFixed(2)}) applied once per group order.`,
    'Payment split and settlement are handled separately in SquadPay.'
  ];

  if (appliedOfferTitle) {
    assumptions.push(`Applied ${isDemoOffer ? 'demo ' : ''}offer "${appliedOfferTitle}".`);
  }

  return {
    orderId,
    currency: 'USD',
    itemSubtotal: centsToUsd(itemSubtotalCents),
    estimatedTax: centsToUsd(estimatedTaxCents),
    estimatedDeliveryFee: centsToUsd(estimatedDeliveryFeeCents),
    packagingFee: centsToUsd(packagingFeeCents),
    discountAmount: centsToUsd(discountCents),
    finalEstimatedTotal: centsToUsd(finalEstimatedTotalCents),
    participantCount,
    isEstimate: true,
    isDemoEstimate: restaurant.isDemoData,
    assumptions,
    updatedAt: now
  };
}
