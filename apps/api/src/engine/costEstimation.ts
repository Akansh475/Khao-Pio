import type { DiningCostEstimateDto, RestaurantDto, RestaurantOfferDto } from '@squadchoice/shared';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function selectBestOffer(
  offers: RestaurantOfferDto[],
  foodCostPerPerson: number,
  partySize: number
): { offer: RestaurantOfferDto | null; discountPerPerson: number } {
  if (offers.length === 0 || foodCostPerPerson <= 0) {
    return { offer: null, discountPerPerson: 0 };
  }

  let bestOffer: RestaurantOfferDto | null = null;
  let bestDiscount = 0;

  for (const offer of offers) {
    let candidateDiscount = 0;
    if (offer.discountPercent !== null && offer.discountPercent > 0) {
      candidateDiscount = round2(foodCostPerPerson * (offer.discountPercent / 100));
    } else if (offer.discountFlatAmount !== null && offer.discountFlatAmount > 0) {
      candidateDiscount = round2(offer.discountFlatAmount / Math.max(1, partySize));
    }

    if (candidateDiscount > bestDiscount) {
      bestDiscount = candidateDiscount;
      bestOffer = offer;
    }
  }

  return {
    offer: bestOffer,
    discountPerPerson: Math.min(foodCostPerPerson, bestDiscount)
  };
}

export function calculateDiningCostEstimate(
  restaurant: RestaurantDto,
  partySize: number
): DiningCostEstimateDto {
  const safePartySize = Math.max(1, Math.round(partySize));
  const foodCostPerPerson = round2(Math.max(0, restaurant.costProfile.estimatedFoodCostPerPerson));
  const taxRatePercent = round2(Math.max(0, restaurant.costProfile.taxRatePercent));
  const serviceChargePercent = round2(Math.max(0, restaurant.costProfile.serviceChargePercent));

  const taxAmountPerPerson = round2(foodCostPerPerson * (taxRatePercent / 100));
  const serviceChargePerPerson = round2(foodCostPerPerson * (serviceChargePercent / 100));

  const { offer, discountPerPerson } = selectBestOffer(
    restaurant.offers,
    foodCostPerPerson,
    safePartySize
  );

  const totalEstimatedPerPerson = round2(
    Math.max(0, foodCostPerPerson + taxAmountPerPerson + serviceChargePerPerson - discountPerPerson)
  );
  const estimatedGroupTotal = round2(totalEstimatedPerPerson * safePartySize);

  const assumptions = [
    ...restaurant.costProfile.assumptions,
    `Calculated for a party size of ${safePartySize} ${safePartySize === 1 ? 'guest' : 'guests'}.`,
    'Amounts are estimates only and depend on actual items ordered at the venue.',
    'Payment split and settlement are handled separately in SquadPay (Part 6).'
  ];

  if (offer) {
    assumptions.push(
      `Applied ${offer.isDemoOffer ? 'demo ' : ''}offer "${offer.title}" (${offer.termsNote}).`
    );
  }

  return {
    currency: 'USD',
    partySize: safePartySize,
    foodCostPerPerson,
    taxRatePercent,
    taxAmountPerPerson,
    serviceChargePercent,
    serviceChargePerPerson,
    appliedOfferTitle: offer ? offer.title : null,
    discountPerPerson,
    totalEstimatedPerPerson,
    estimatedGroupTotal,
    isEstimate: true,
    isDemoEstimate: restaurant.isDemoData || Boolean(offer?.isDemoOffer),
    assumptions
  };
}
