import crypto from 'node:crypto';
import type {
  GroupPreferenceSummaryDto,
  MemberGroupPreferenceDto,
  RecommendationEcosystem,
  RecommendationItemDto
} from '@squadchoice/shared';
import { CULINARY_CONCEPT_CATALOG, type CulinaryConcept } from './catalog.js';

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

export function satisfiesHardConstraints(
  concept: CulinaryConcept,
  summary: GroupPreferenceSummaryDto
): { passed: boolean; excludedAllergens: string[]; estimatedBudget: number } {
  const { hardConstraints } = summary;

  // 1. Strict dietary style floor (vegan > vegetarian > eggetarian > pescatarian > omnivore)
  if (!concept.supportedDietaryStyles.includes(hardConstraints.dietaryFloor)) {
    return { passed: false, excludedAllergens: [], estimatedBudget: concept.standardBudgetPerPerson };
  }

  // 2. Hard allergy exclusion (never compromise on food allergies)
  for (const allergy of hardConstraints.allergies) {
    const hitsCoreAllergen = concept.coreAllergens.some((core) =>
      matchesAllergyToken(allergy, core)
    );
    if (hitsCoreAllergen) {
      return { passed: false, excludedAllergens: [], estimatedBudget: concept.standardBudgetPerPerson };
    }
  }

  // 3. Strict dietary restriction verification (Halal, Kosher, Gluten-Free, Dairy-Free, etc.)
  const supportedSet = new Set(concept.supportedRestrictions.map(normalize));
  for (const restriction of hardConstraints.strictDietaryRestrictions) {
    const norm = normalize(restriction);

    if (norm === 'vegan' && !concept.supportedDietaryStyles.includes('vegan')) {
      return { passed: false, excludedAllergens: [], estimatedBudget: concept.standardBudgetPerPerson };
    }
    if (norm === 'vegetarian' && !concept.supportedDietaryStyles.includes('vegetarian')) {
      return { passed: false, excludedAllergens: [], estimatedBudget: concept.standardBudgetPerPerson };
    }

    const hitsAllergen = concept.coreAllergens.some((core) =>
      matchesAllergyToken(restriction, core)
    );
    if (hitsAllergen && !supportedSet.has(norm)) {
      return { passed: false, excludedAllergens: [], estimatedBudget: concept.standardBudgetPerPerson };
    }

    if (
      ['halal', 'kosher', 'gluten-free', 'dairy-free', 'egg-free', 'soy-free', 'no pork', 'no beef'].includes(norm) &&
      !supportedSet.has(norm)
    ) {
      return { passed: false, excludedAllergens: [], estimatedBudget: concept.standardBudgetPerPerson };
    }
  }

  // 4. Hard budget ceiling check
  const effectiveCap = hardConstraints.effectiveMaxBudgetPerPerson;
  if (concept.minBudgetPerPerson > effectiveCap) {
    return { passed: false, excludedAllergens: [], estimatedBudget: concept.standardBudgetPerPerson };
  }

  const estimatedBudget =
    concept.standardBudgetPerPerson <= effectiveCap
      ? concept.standardBudgetPerPerson
      : Math.max(concept.minBudgetPerPerson, effectiveCap);

  return {
    passed: true,
    excludedAllergens: [...hardConstraints.allergies],
    estimatedBudget
  };
}

function computeMemberSatisfaction(
  member: MemberGroupPreferenceDto,
  concept: CulinaryConcept,
  estimatedBudget: number
): { score: number; matchedCuisine: boolean; matchedCategory: boolean; dislikedHits: string[] } {
  let score = 46;

  const cuisineSet = new Set(member.preferredCuisines.map(normalize));
  const matchedCuisine = cuisineSet.has(normalize(concept.cuisine));
  if (cuisineSet.size === 0) {
    score += 14;
  } else if (matchedCuisine) {
    score += 28;
  }

  const categorySet = new Set(member.preferredFoodCategories.map(normalize));
  const matchedCategory = categorySet.has(normalize(concept.category));
  if (categorySet.size === 0) {
    score += 9;
  } else if (matchedCategory) {
    score += 18;
  }

  const ambienceSet = new Set(member.ambiencePreferences.map(normalize));
  const matchedAmbience = concept.ambienceTags.some((tag) => ambienceSet.has(normalize(tag)));
  if (ambienceSet.size === 0) {
    score += 5;
  } else if (matchedAmbience) {
    score += 8;
  }

  const dislikedHits = member.dislikedIngredients.filter((ing) =>
    concept.keyIngredients.some((ki) => normalize(ki) === normalize(ing))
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

function computeJainsFairness(scores: number[]): number {
  if (scores.length === 0) return 100;
  if (scores.length === 1) return Math.round(scores[0]);

  const sum = scores.reduce((acc, s) => acc + s, 0);
  const sumSq = scores.reduce((acc, s) => acc + s * s, 0);
  if (sumSq === 0) return 0;

  const jain = (sum * sum) / (scores.length * sumSq);
  const minScore = Math.min(...scores);
  return Math.round(0.6 * (jain * 100) + 0.4 * minScore);
}

function computeBudgetScore(estimatedBudget: number, effectiveCap: number): number {
  if (effectiveCap <= 0) return estimatedBudget === 0 ? 100 : 0;
  const ratio = estimatedBudget / effectiveCap;
  if (ratio <= 0.78) return 100;
  if (ratio <= 0.92) return 92;
  if (ratio <= 1.0) return 82;
  return Math.max(0, Math.round(80 - (ratio - 1) * 120));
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

    const memberBreakdowns = summary.memberPreferences.map((member) => ({
      member,
      ...computeMemberSatisfaction(member, concept, hardCheck.estimatedBudget)
    }));

    const memberScores = memberBreakdowns.map((b) => b.score);
    const preferenceCompatibilityScore =
      memberScores.length > 0
        ? Math.round(memberScores.reduce((a, b) => a + b, 0) / memberScores.length)
        : 75;

    const fairnessScore = computeJainsFairness(memberScores);
    const budgetCompatibilityScore = computeBudgetScore(
      hardCheck.estimatedBudget,
      summary.hardConstraints.effectiveMaxBudgetPerPerson
    );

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
      reasons.push(`Matches ${concept.cuisine} preference for ${cuisineFans.join(', ')}.`);
    }

    const categoryFans = memberBreakdowns
      .filter((b) => b.matchedCategory)
      .map((b) => b.member.fullName.split(' ')[0]);
    if (categoryFans.length > 0) {
      reasons.push(`Fits ${concept.category} interest for ${categoryFans.join(', ')}.`);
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
      `Estimated $${hardCheck.estimatedBudget}/person stays within the $${summary.hardConstraints.effectiveMaxBudgetPerPerson} effective cap.`
    );

    const compromises: string[] = [];
    const nonMatchingCuisineMembers = memberBreakdowns
      .filter((b) => b.member.preferredCuisines.length > 0 && !b.matchedCuisine)
      .map((b) => b.member.fullName.split(' ')[0]);
    if (nonMatchingCuisineMembers.length > 0) {
      compromises.push(
        `${nonMatchingCuisineMembers.join(', ')} did not list ${concept.cuisine} as a top cuisine, balanced via flexible category options.`
      );
    }

    const dislikedSummary = memberBreakdowns.flatMap((b) =>
      b.dislikedHits.map((ing) => `${b.member.fullName.split(' ')[0]} dislikes ${ing}`)
    );
    if (dislikedSummary.length > 0) {
      compromises.push(`Requires omitting or customizing: ${dislikedSummary.join('; ')}.`);
    }

    if (
      hardCheck.estimatedBudget === summary.hardConstraints.effectiveMaxBudgetPerPerson &&
      concept.standardBudgetPerPerson > summary.hardConstraints.effectiveMaxBudgetPerPerson
    ) {
      compromises.push('Requires opting for standard/value selections to stay under budget.');
    }

    evaluated.push({
      id: crypto.randomUUID(),
      rank: 0,
      title: concept.title,
      cuisine: concept.cuisine,
      category: concept.category,
      dietaryTags: [...concept.dietaryTags],
      estimatedBudgetPerPerson: hardCheck.estimatedBudget,
      overallCompatibilityScore,
      membersSatisfiedCount,
      totalMembersEvaluated: summary.totalMembers,
      budgetCompatibilityScore,
      dietaryCompatibilityScore,
      preferenceCompatibilityScore,
      fairnessScore,
      reasons,
      compromises,
      excludedAllergens: hardCheck.excludedAllergens,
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
