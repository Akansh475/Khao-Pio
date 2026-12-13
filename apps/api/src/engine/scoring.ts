import crypto from 'node:crypto';
import type {
  DietaryStyle,
  DiningCostEstimateDto,
  GroupPreferenceSummaryDto,
  MemberGroupPreferenceDto,
  MenuCategoryDto,
  MenuItemDto,
  OrderMenuRecommendationItemDto,
  RecommendationEcosystem,
  RecommendationItemDto,
  RestaurantDto
} from '@squadchoice/shared';
import { CULINARY_CONCEPT_CATALOG, type CulinaryConcept } from './catalog.js';
import { calculateDiningCostEstimate } from './costEstimation.js';

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function matchesAllergyToken(allergy: string, allergenToken: string): boolean {
  const a = normalize(allergy);
  const t = normalize(allergenToken);
  if (a.includes(t) || t.includes(a)) return true;
  if (t === 'peanut' && /nut/.test(a) && !/tree nut/.test(a)) return true;
  if (t === 'tree nut' && /nut/.test(a)) return true;
  if ((t === 'shellfish' || t === 'fish') && /seafood/.test(a)) return true;
  return false;
}

export interface HardConstraintCandidateProfile {
  supportedDietaryStyles: DietaryStyle[];
  supportedRestrictions: string[];
  coreAllergens: string[];
  minBudgetPerPerson: number;
  standardBudgetPerPerson: number;
}

export interface SoftPreferenceCandidateProfile {
  cuisine: string;
  cuisines?: string[];
  category: string;
  ambienceTags: string[];
  keyIngredients: string[];
}

function checkCandidateHardConstraints(
  candidate: HardConstraintCandidateProfile,
  summary: GroupPreferenceSummaryDto,
  budgetCapOverride?: number
): { passed: boolean; excludedAllergens: string[]; estimatedBudget: number } {
  const { hardConstraints } = summary;
  const effectiveCap =
    budgetCapOverride !== undefined
      ? Math.min(budgetCapOverride, hardConstraints.effectiveMaxBudgetPerPerson)
      : hardConstraints.effectiveMaxBudgetPerPerson;

  // 1. Strict dietary style floor (vegan > vegetarian > eggetarian > pescatarian > omnivore)
  if (!candidate.supportedDietaryStyles.includes(hardConstraints.dietaryFloor)) {
    return {
      passed: false,
      excludedAllergens: [],
      estimatedBudget: candidate.standardBudgetPerPerson
    };
  }

  // 2. Hard allergy exclusion (never compromise on food allergies)
  for (const allergy of hardConstraints.allergies) {
    const hitsCoreAllergen = candidate.coreAllergens.some((core) =>
      matchesAllergyToken(allergy, core)
    );
    if (hitsCoreAllergen) {
      return {
        passed: false,
        excludedAllergens: [],
        estimatedBudget: candidate.standardBudgetPerPerson
      };
    }
  }

  // 3. Strict dietary restriction verification (Halal, Kosher, Gluten-Free, Dairy-Free, etc.)
  const supportedSet = new Set(candidate.supportedRestrictions.map(normalize));
  for (const restriction of hardConstraints.strictDietaryRestrictions) {
    const norm = normalize(restriction);

    if (norm === 'vegan' && !candidate.supportedDietaryStyles.includes('vegan')) {
      return {
        passed: false,
        excludedAllergens: [],
        estimatedBudget: candidate.standardBudgetPerPerson
      };
    }
    if (norm === 'vegetarian' && !candidate.supportedDietaryStyles.includes('vegetarian')) {
      return {
        passed: false,
        excludedAllergens: [],
        estimatedBudget: candidate.standardBudgetPerPerson
      };
    }

    const hitsAllergen = candidate.coreAllergens.some((core) =>
      matchesAllergyToken(restriction, core)
    );
    if (hitsAllergen && !supportedSet.has(norm)) {
      return {
        passed: false,
        excludedAllergens: [],
        estimatedBudget: candidate.standardBudgetPerPerson
      };
    }

    if (
      [
        'halal',
        'kosher',
        'gluten-free',
        'dairy-free',
        'egg-free',
        'soy-free',
        'no pork',
        'no beef'
      ].includes(norm) &&
      !supportedSet.has(norm)
    ) {
      return {
        passed: false,
        excludedAllergens: [],
        estimatedBudget: candidate.standardBudgetPerPerson
      };
    }
  }

  // 4. Hard budget ceiling check
  if (candidate.minBudgetPerPerson > effectiveCap) {
    return {
      passed: false,
      excludedAllergens: [],
      estimatedBudget: candidate.standardBudgetPerPerson
    };
  }

  const estimatedBudget =
    candidate.standardBudgetPerPerson <= effectiveCap
      ? candidate.standardBudgetPerPerson
      : Math.max(candidate.minBudgetPerPerson, effectiveCap);

  return {
    passed: true,
    excludedAllergens: [...hardConstraints.allergies],
    estimatedBudget
  };
}

export function satisfiesHardConstraints(
  concept: CulinaryConcept,
  summary: GroupPreferenceSummaryDto
): { passed: boolean; excludedAllergens: string[]; estimatedBudget: number } {
  return checkCandidateHardConstraints(concept, summary);
}

function computeMemberSatisfaction(
  member: MemberGroupPreferenceDto,
  candidate: SoftPreferenceCandidateProfile,
  estimatedBudget: number
): { score: number; matchedCuisine: boolean; matchedCategory: boolean; dislikedHits: string[] } {
  let score = 46;

  const candidateCuisines = [candidate.cuisine, ...(candidate.cuisines ?? [])].map(normalize);
  const cuisineSet = new Set(member.preferredCuisines.map(normalize));
  const matchedCuisine = candidateCuisines.some((c) => cuisineSet.has(c));
  if (cuisineSet.size === 0) {
    score += 14;
  } else if (matchedCuisine) {
    score += 28;
  }

  const categorySet = new Set(member.preferredFoodCategories.map(normalize));
  const matchedCategory = categorySet.has(normalize(candidate.category));
  if (categorySet.size === 0) {
    score += 9;
  } else if (matchedCategory) {
    score += 18;
  }

  const ambienceSet = new Set(member.ambiencePreferences.map(normalize));
  const matchedAmbience = candidate.ambienceTags.some((tag) => ambienceSet.has(normalize(tag)));
  if (ambienceSet.size === 0) {
    score += 5;
  } else if (matchedAmbience) {
    score += 8;
  }

  const dislikedHits = member.dislikedIngredients.filter((ing) =>
    candidate.keyIngredients.some((ki) => normalize(ki) === normalize(ing))
  );
  score -= dislikedHits.length * 16;

  if (member.maxIndividualBudget !== null && estimatedBudget > member.maxIndividualBudget) {
    score -= 25;
  }

  return {
    score: Math.max(0, Math.min(100, score)),
    matchedCuisine,
    matchedCategory,
    dislikedHits
  };
}

export function computeJainsFairness(scores: number[]): number {
  if (scores.length === 0) return 100;
  if (scores.length === 1) return Math.round(scores[0]);

  const sum = scores.reduce((acc, s) => acc + s, 0);
  const sumSq = scores.reduce((acc, s) => acc + s * s, 0);
  if (sumSq === 0) return 0;

  const jain = (sum * sum) / (scores.length * sumSq);
  const minScore = Math.min(...scores);
  return Math.round(0.6 * (jain * 100) + 0.4 * minScore);
}

export function computeBudgetScore(estimatedBudget: number, effectiveCap: number): number {
  if (effectiveCap <= 0) return estimatedBudget === 0 ? 100 : 0;
  const ratio = estimatedBudget / effectiveCap;
  if (ratio <= 0.78) return 100;
  if (ratio <= 0.92) return 92;
  if (ratio <= 1.0) return 82;
  return Math.max(0, Math.round(80 - (ratio - 1) * 120));
}

function buildExplanationsAndScores(params: {
  candidate: SoftPreferenceCandidateProfile;
  summary: GroupPreferenceSummaryDto;
  estimatedBudget: number;
  standardBudgetPerPerson: number;
  effectiveCap: number;
  excludedAllergens: string[];
}) {
  const {
    candidate,
    summary,
    estimatedBudget,
    standardBudgetPerPerson,
    effectiveCap,
    excludedAllergens
  } = params;

  const memberBreakdowns = summary.memberPreferences.map((member) => ({
    member,
    ...computeMemberSatisfaction(member, candidate, estimatedBudget)
  }));

  const memberScores = memberBreakdowns.map((b) => b.score);
  const preferenceCompatibilityScore =
    memberScores.length > 0
      ? Math.round(memberScores.reduce((a, b) => a + b, 0) / memberScores.length)
      : 75;

  const fairnessScore = computeJainsFairness(memberScores);
  const budgetCompatibilityScore = computeBudgetScore(estimatedBudget, effectiveCap);

  const hasOmnivoreAndPlantMix =
    summary.hardConstraints.dietaryFloor === 'vegan' &&
    summary.memberPreferences.some((m) => m.dietaryStyle === 'omnivore');
  const dietaryCompatibilityScore = hasOmnivoreAndPlantMix ? 92 : 100;

  const overallCompatibilityScore = Math.round(
    0.34 * preferenceCompatibilityScore +
      0.26 * fairnessScore +
      0.22 * budgetCompatibilityScore +
      0.18 * dietaryCompatibilityScore
  );

  const membersSatisfiedCount = memberBreakdowns.filter((b) => b.score >= 58).length;

  const reasons: string[] = [];
  const cuisineFans = memberBreakdowns
    .filter((b) => b.matchedCuisine)
    .map((b) => b.member.fullName.split(' ')[0]);
  if (cuisineFans.length > 0) {
    reasons.push(`Matches ${candidate.cuisine} preference for ${cuisineFans.join(', ')}.`);
  }

  const categoryFans = memberBreakdowns
    .filter((b) => b.matchedCategory)
    .map((b) => b.member.fullName.split(' ')[0]);
  if (categoryFans.length > 0) {
    reasons.push(`Fits ${candidate.category} interest for ${categoryFans.join(', ')}.`);
  }

  if (summary.hardConstraints.allergies.length > 0) {
    reasons.push(
      `Safely avoids group allergens (${summary.hardConstraints.allergies.join(', ')}).`
    );
  }

  if (summary.hardConstraints.strictDietaryRestrictions.length > 0) {
    reasons.push(
      `Supports ${summary.hardConstraints.strictDietaryRestrictions.join(', ')} requirements.`
    );
  }

  reasons.push(
    `Estimated $${estimatedBudget}/person stays within the $${effectiveCap} effective cap.`
  );

  const compromises: string[] = [];
  const nonMatchingCuisineMembers = memberBreakdowns
    .filter((b) => b.member.preferredCuisines.length > 0 && !b.matchedCuisine)
    .map((b) => b.member.fullName.split(' ')[0]);
  if (nonMatchingCuisineMembers.length > 0) {
    compromises.push(
      `${nonMatchingCuisineMembers.join(', ')} did not list ${candidate.cuisine} as a top cuisine, balanced via flexible options.`
    );
  }

  const dislikedSummary = memberBreakdowns.flatMap((b) =>
    b.dislikedHits.map((ing) => `${b.member.fullName.split(' ')[0]} dislikes ${ing}`)
  );
  if (dislikedSummary.length > 0) {
    compromises.push(`Requires omitting or customizing: ${dislikedSummary.join('; ')}.`);
  }

  if (estimatedBudget === effectiveCap && standardBudgetPerPerson > effectiveCap) {
    compromises.push('Requires opting for standard/value selections to stay under budget.');
  }

  return {
    overallCompatibilityScore,
    membersSatisfiedCount,
    totalMembersEvaluated: summary.totalMembers,
    budgetCompatibilityScore,
    dietaryCompatibilityScore,
    preferenceCompatibilityScore,
    fairnessScore,
    reasons,
    compromises,
    excludedAllergens
  };
}

export function generateDeterministicRecommendations(params: {
  summary: GroupPreferenceSummaryDto;
  ecosystem: RecommendationEcosystem;
  maxResults?: number;
  catalog?: readonly CulinaryConcept[];
}): RecommendationItemDto[] {
  const {
    summary,
    ecosystem,
    maxResults = 5,
    catalog = CULINARY_CONCEPT_CATALOG
  } = params;

  const evaluated: RecommendationItemDto[] = [];

  for (const concept of catalog) {
    if (!concept.ecosystems.includes(ecosystem) && ecosystem !== 'shared') {
      continue;
    }

    const hardCheck = satisfiesHardConstraints(concept, summary);
    if (!hardCheck.passed) {
      continue;
    }

    const scored = buildExplanationsAndScores({
      candidate: concept,
      summary,
      estimatedBudget: hardCheck.estimatedBudget,
      standardBudgetPerPerson: concept.standardBudgetPerPerson,
      effectiveCap: summary.hardConstraints.effectiveMaxBudgetPerPerson,
      excludedAllergens: hardCheck.excludedAllergens
    });

    evaluated.push({
      id: crypto.randomUUID(),
      rank: 0,
      title: concept.title,
      cuisine: concept.cuisine,
      category: concept.category,
      dietaryTags: [...concept.dietaryTags],
      estimatedBudgetPerPerson: hardCheck.estimatedBudget,
      ...scored,
      hardConstraintsPassed: true
    });
  }

  evaluated.sort(
    (a, b) =>
      b.overallCompatibilityScore - a.overallCompatibilityScore ||
      b.fairnessScore - a.fairnessScore ||
      b.membersSatisfiedCount - a.membersSatisfiedCount ||
      a.estimatedBudgetPerPerson - b.estimatedBudgetPerPerson
  );

  return evaluated.slice(0, maxResults).map((item, idx) => ({
    ...item,
    rank: idx + 1
  }));
}

export interface ScoredRestaurantCandidate {
  restaurant: RestaurantDto;
  costEstimate: DiningCostEstimateDto;
  rank: number;
  overallCompatibilityScore: number;
  fairnessScore: number;
  budgetCompatibilityScore: number;
  dietaryCompatibilityScore: number;
  preferenceCompatibilityScore: number;
  membersSatisfiedCount: number;
  totalMembersEvaluated: number;
  reasons: string[];
  compromises: string[];
  excludedAllergens: string[];
  hardConstraintsPassed: true;
}

export function evaluateRestaurantShortlist(params: {
  restaurants: readonly RestaurantDto[];
  summary: GroupPreferenceSummaryDto;
  planMaxBudgetPerPerson: number;
  maxDistanceKm: number;
  partySize: number;
  maxResults?: number;
}): ScoredRestaurantCandidate[] {
  const {
    restaurants,
    summary,
    planMaxBudgetPerPerson,
    maxDistanceKm,
    partySize,
    maxResults = 6
  } = params;

  const effectiveCap = Math.min(
    planMaxBudgetPerPerson,
    summary.hardConstraints.effectiveMaxBudgetPerPerson
  );

  const evaluated: ScoredRestaurantCandidate[] = [];

  for (const restaurant of restaurants) {
    if (restaurant.distanceKm !== null && restaurant.distanceKm > maxDistanceKm) {
      continue;
    }

    const hardCheck = checkCandidateHardConstraints(
      {
        supportedDietaryStyles: restaurant.dietaryCompatibility.supportedDietaryStyles,
        supportedRestrictions: restaurant.dietaryCompatibility.supportedRestrictions,
        coreAllergens: restaurant.dietaryCompatibility.allergenWarnings,
        minBudgetPerPerson: restaurant.estimatedPricePerPerson,
        standardBudgetPerPerson: restaurant.estimatedPricePerPerson
      },
      summary,
      effectiveCap
    );

    if (!hardCheck.passed) {
      continue;
    }

    const scored = buildExplanationsAndScores({
      candidate: {
        cuisine: restaurant.cuisine,
        cuisines: restaurant.cuisines,
        category: restaurant.category,
        ambienceTags: restaurant.ambienceTags,
        keyIngredients: restaurant.dietaryCompatibility.keyIngredients
      },
      summary,
      estimatedBudget: hardCheck.estimatedBudget,
      standardBudgetPerPerson: restaurant.estimatedPricePerPerson,
      effectiveCap,
      excludedAllergens: hardCheck.excludedAllergens
    });

    if (restaurant.distanceKm !== null) {
      scored.reasons.push(
        `Located ${restaurant.distanceKm} km away in ${restaurant.locationArea} (within ${maxDistanceKm} km limit).`
      );
    }

    if (restaurant.dietaryCompatibility.vegetarianFriendlyVerified) {
      scored.reasons.push('Verified vegetarian-friendly options available.');
    }

    if (restaurant.offers.length > 0) {
      scored.reasons.push(
        `Includes ${restaurant.offers[0].isDemoOffer ? 'demo ' : ''}offer: ${restaurant.offers[0].title}.`
      );
    }

    evaluated.push({
      restaurant,
      costEstimate: calculateDiningCostEstimate(restaurant, partySize),
      rank: 0,
      ...scored,
      hardConstraintsPassed: true
    });
  }

  evaluated.sort(
    (a, b) =>
      b.overallCompatibilityScore - a.overallCompatibilityScore ||
      b.fairnessScore - a.fairnessScore ||
      b.membersSatisfiedCount - a.membersSatisfiedCount ||
      (b.restaurant.rating ?? 0) - (a.restaurant.rating ?? 0) ||
      (a.restaurant.distanceKm ?? 999) - (b.restaurant.distanceKm ?? 999)
  );

  return evaluated.slice(0, maxResults).map((item, idx) => ({
    ...item,
    rank: idx + 1
  }));
}

function menuItemPassesDietaryAndAllergies(params: {
  item: MenuItemDto;
  dietaryStyle: DietaryStyle;
  allergies: string[];
  strictRestrictions: string[];
}): { passed: boolean; reasons: string[] } {
  const { item, dietaryStyle, allergies, strictRestrictions } = params;
  const reasons: string[] = [];

  if (!item.isAvailable) {
    return { passed: false, reasons: [] };
  }

  if (dietaryStyle === 'vegan' && !item.isVegan) {
    return { passed: false, reasons: [] };
  }
  if (dietaryStyle === 'vegetarian' && !item.isVegetarian && !item.isVegan) {
    return { passed: false, reasons: [] };
  }

  const labelSet = new Set(item.dietaryLabels.map(normalize));
  if (dietaryStyle === 'eggetarian' && !item.isVegetarian && !labelSet.has('eggetarian')) {
    return { passed: false, reasons: [] };
  }
  if (
    dietaryStyle === 'pescatarian' &&
    !item.isVegetarian &&
    !item.isVegan &&
    !labelSet.has('pescatarian')
  ) {
    return { passed: false, reasons: [] };
  }

  for (const allergy of allergies) {
    const hitsAllergen = item.allergens.some((a) => matchesAllergyToken(allergy, a));
    if (hitsAllergen) {
      return { passed: false, reasons: [] };
    }
  }

  for (const restriction of strictRestrictions) {
    const norm = normalize(restriction);
    if (norm === 'vegan' && !item.isVegan) return { passed: false, reasons: [] };
    if (norm === 'vegetarian' && !item.isVegetarian && !item.isVegan) {
      return { passed: false, reasons: [] };
    }
    const hitsAllergen = item.allergens.some((a) => matchesAllergyToken(restriction, a));
    if (hitsAllergen && !labelSet.has(norm)) {
      return { passed: false, reasons: [] };
    }
    if (
      ['halal', 'kosher', 'gluten-free', 'dairy-free', 'egg-free', 'soy-free', 'no pork', 'no beef'].includes(norm) &&
      !item.isVegetarian &&
      !item.isVegan &&
      !labelSet.has(norm)
    ) {
      return { passed: false, reasons: [] };
    }
  }

  if (allergies.length > 0) {
    reasons.push(`Free of group allergens (${allergies.join(', ')}).`);
  }
  if (item.isVegan) reasons.push('Verified Vegan-friendly option.');
  else if (item.isVegetarian) reasons.push('Vegetarian-friendly selection.');

  return { passed: true, reasons };
}

/**
 * Validates whether a specific menu item violates an individual member's declared
 * allergies or strict dietary style/restrictions before cart addition or checkout.
 */
export function findMenuItemConstraintViolations(params: {
  item: MenuItemDto;
  dietaryStyle: DietaryStyle;
  allergies: string[];
  strictRestrictions: string[];
}): string[] {
  const { item, dietaryStyle, allergies, strictRestrictions } = params;
  const violations: string[] = [];
  const labelSet = new Set(item.dietaryLabels.map(normalize));

  if (dietaryStyle === 'vegan' && !item.isVegan) {
    violations.push('Requires Vegan diet.');
  } else if (dietaryStyle === 'vegetarian' && !item.isVegetarian && !item.isVegan) {
    violations.push('Requires Vegetarian diet.');
  } else if (
    dietaryStyle === 'eggetarian' &&
    !item.isVegetarian &&
    !item.isVegan &&
    !labelSet.has('eggetarian')
  ) {
    violations.push('Requires Eggetarian-compatible dish.');
  } else if (
    dietaryStyle === 'pescatarian' &&
    !item.isVegetarian &&
    !item.isVegan &&
    !labelSet.has('pescatarian')
  ) {
    violations.push('Requires Pescatarian-compatible dish.');
  }

  for (const allergy of allergies) {
    const matched = item.allergens.filter((a) => matchesAllergyToken(allergy, a));
    if (matched.length > 0) {
      violations.push(
        `Contains declared allergen "${allergy}" (${matched.join(', ')}).`
      );
    }
  }

  for (const restriction of strictRestrictions) {
    const norm = normalize(restriction);
    if (norm === 'vegan' && !item.isVegan) {
      violations.push('Violates Vegan dietary restriction.');
    } else if (norm === 'vegetarian' && !item.isVegetarian && !item.isVegan) {
      violations.push('Violates Vegetarian dietary restriction.');
    } else if (
      item.allergens.some((a) => matchesAllergyToken(restriction, a)) &&
      !labelSet.has(norm)
    ) {
      violations.push(`Contains restricted allergen/ingredient "${restriction}".`);
    } else if (
      ['no pork', 'no beef'].includes(norm) &&
      !item.isVegetarian &&
      !item.isVegan &&
      !labelSet.has(norm)
    ) {
      violations.push(`Item is not verified "${restriction}".`);
    }
  }

  return Array.from(new Set(violations));
}

export function evaluateOrderMenuRecommendations(params: {
  categories: MenuCategoryDto[];
  summary: GroupPreferenceSummaryDto;
  memberUserId: string;
  maxIndividualBudget: number | null;
}): {
  groupSafeMenuItems: OrderMenuRecommendationItemDto[];
  personalMenuItems: OrderMenuRecommendationItemDto[];
} {
  const { categories, summary, memberUserId, maxIndividualBudget } = params;
  const allItems = categories.flatMap((c) => c.items);
  const member =
    summary.memberPreferences.find((m) => m.userId === memberUserId) ?? null;

  const groupBudgetCap =
    maxIndividualBudget !== null
      ? Math.min(maxIndividualBudget, summary.hardConstraints.effectiveMaxBudgetPerPerson)
      : summary.hardConstraints.effectiveMaxBudgetPerPerson;

  const personalBudgetCap =
    member?.maxIndividualBudget !== null && member?.maxIndividualBudget !== undefined
      ? maxIndividualBudget !== null
        ? Math.min(maxIndividualBudget, member.maxIndividualBudget)
        : member.maxIndividualBudget
      : maxIndividualBudget;

  const groupSafeMenuItems: OrderMenuRecommendationItemDto[] = [];
  const personalMenuItems: OrderMenuRecommendationItemDto[] = [];

  for (const item of allItems) {
    const groupCheck = menuItemPassesDietaryAndAllergies({
      item,
      dietaryStyle: summary.hardConstraints.dietaryFloor,
      allergies: summary.hardConstraints.allergies,
      strictRestrictions: summary.hardConstraints.strictDietaryRestrictions
    });

    const memberCheck = menuItemPassesDietaryAndAllergies({
      item,
      dietaryStyle: member?.dietaryStyle ?? 'omnivore',
      allergies: member?.foodAllergies ?? [],
      strictRestrictions: member?.dietaryRestrictions ?? []
    });

    const dislikedHits = (member?.dislikedIngredients ?? []).filter((ing) =>
      `${item.name} ${item.description}`.toLowerCase().includes(normalize(ing))
    );

    if (groupCheck.passed && item.price <= groupBudgetCap) {
      const budgetScore = computeBudgetScore(item.price, groupBudgetCap);
      const compatibilityScore = Math.min(100, Math.round(78 + budgetScore * 0.22));
      const fairnessScore = Math.min(100, Math.round(80 + budgetScore * 0.2));
      const reasons = [
        ...groupCheck.reasons,
        `Fits within the $${groupBudgetCap.toFixed(2)} effective group cap.`
      ];
      groupSafeMenuItems.push({
        menuItemId: item.id,
        menuItemName: item.name,
        categoryName: item.categoryName,
        price: item.price,
        compatibilityScore,
        fairnessScore,
        isGroupSafe: true,
        isPersonalMatch: memberCheck.passed,
        reasons,
        warnings:
          dislikedHits.length > 0
            ? [`Contains member-disliked ingredient(s): ${dislikedHits.join(', ')}.`]
            : [],
        dietaryLabels: [...item.dietaryLabels],
        allergens: [...item.allergens]
      });
    }

    if (memberCheck.passed && (personalBudgetCap === null || item.price <= personalBudgetCap)) {
      let score = 74;
      const reasons = [...memberCheck.reasons];
      if (personalBudgetCap !== null) {
        score += Math.round(computeBudgetScore(item.price, personalBudgetCap) * 0.2);
        reasons.push(`Within your $${personalBudgetCap.toFixed(2)} individual budget.`);
      } else {
        score += 16;
      }
      if (dislikedHits.length > 0) {
        score -= dislikedHits.length * 18;
      }
      if (groupCheck.passed) {
        reasons.push('Also safe for the entire group dietary floor.');
      }

      personalMenuItems.push({
        menuItemId: item.id,
        menuItemName: item.name,
        categoryName: item.categoryName,
        price: item.price,
        compatibilityScore: Math.max(0, Math.min(100, score)),
        fairnessScore: groupCheck.passed ? 95 : 70,
        isGroupSafe: groupCheck.passed,
        isPersonalMatch: true,
        reasons,
        warnings:
          dislikedHits.length > 0
            ? [`Note: includes ${dislikedHits.join(', ')}.`]
            : [],
        dietaryLabels: [...item.dietaryLabels],
        allergens: [...item.allergens]
      });
    }
  }

  groupSafeMenuItems.sort((a, b) => b.compatibilityScore - a.compatibilityScore || a.price - b.price);
  personalMenuItems.sort((a, b) => b.compatibilityScore - a.compatibilityScore || a.price - b.price);

  return {
    groupSafeMenuItems: groupSafeMenuItems.slice(0, 5),
    personalMenuItems: personalMenuItems.slice(0, 5)
  };
}
