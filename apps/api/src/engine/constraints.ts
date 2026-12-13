import type {
  DietaryStyle,
  GroupConflictDto,
  GroupPreferenceSummaryDto,
  GroupRole,
  MemberGroupPreferenceDto,
  RankedPreferenceItem,
  UpdateMemberPreferencePayload,
  UserProfileDto
} from '@squadchoice/shared';
import { inferDietaryStyleFromProfile } from '../repositories/types.js';

const DIETARY_STRICTNESS: Record<DietaryStyle, number> = {
  omnivore: 0,
  pescatarian: 1,
  eggetarian: 2,
  vegetarian: 3,
  vegan: 4
};

function dedupePreservingCase(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

function rankFrequencies(
  lists: string[][],
  denominator: number
): RankedPreferenceItem[] {
  const counts = new Map<string, { label: string; count: number }>();

  for (const list of lists) {
    const uniquePerMember = dedupePreservingCase(list);
    for (const item of uniquePerMember) {
      const key = item.toLowerCase();
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, { label: item, count: 1 });
      }
    }
  }

  const denom = Math.max(1, denominator);
  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .map((entry) => ({
      name: entry.label,
      count: entry.count,
      share: Math.round((entry.count / denom) * 100)
    }));
}

export function getStrictestDietaryStyle(styles: DietaryStyle[]): DietaryStyle {
  let strictest: DietaryStyle = 'omnivore';
  for (const style of styles) {
    if (DIETARY_STRICTNESS[style] > DIETARY_STRICTNESS[strictest]) {
      strictest = style;
    }
  }
  return strictest;
}

const STYLE_LABELS = new Set(['vegan', 'vegetarian', 'pescatarian', 'eggetarian', 'omnivore']);

/**
 * Builds effective member group preferences by layering group-specific choices over
 * global profile baselines while NEVER dropping global profile allergies or relaxing below
 * global profile dietary style restrictions.
 */
export function buildEffectiveMemberPreference(params: {
  groupId: string;
  userId: string;
  role: GroupRole;
  profile: UserProfileDto;
  custom?: {
    preferredCuisines: string[];
    dietaryStyle: DietaryStyle;
    dietaryRestrictions: string[];
    foodAllergies: string[];
    maxIndividualBudget: number | null;
    preferredFoodCategories: string[];
    dislikedIngredients: string[];
    ambiencePreferences: string[];
    additionalNotes: string;
    updatedAt: string;
  } | null;
}): MemberGroupPreferenceDto {
  const { groupId, userId, role, profile, custom } = params;
  const profileStyle = inferDietaryStyleFromProfile(profile.dietaryPreferences);
  const profileRestrictions = profile.dietaryPreferences.filter(
    (d) => !STYLE_LABELS.has(d.trim().toLowerCase())
  );

  if (!custom) {
    return {
      groupId,
      userId,
      fullName: profile.fullName,
      avatarUrl: profile.avatarUrl,
      role,
      preferredCuisines: [...profile.favouriteCuisines],
      dietaryStyle: profileStyle,
      dietaryRestrictions: profileRestrictions,
      foodAllergies: dedupePreservingCase(profile.foodRestrictions),
      maxIndividualBudget: profile.foodBudget,
      preferredFoodCategories: [],
      dislikedIngredients: [],
      ambiencePreferences: [],
      additionalNotes: '',
      hasCustomGroupPreferences: false,
      updatedAt: profile.updatedAt
    };
  }

  return {
    groupId,
    userId,
    fullName: profile.fullName,
    avatarUrl: profile.avatarUrl,
    role,
    preferredCuisines: [...custom.preferredCuisines],
    dietaryStyle: getStrictestDietaryStyle([profileStyle, custom.dietaryStyle]),
    dietaryRestrictions: dedupePreservingCase([
      ...profileRestrictions,
      ...custom.dietaryRestrictions
    ]),
    foodAllergies: dedupePreservingCase([
      ...profile.foodRestrictions,
      ...custom.foodAllergies
    ]),
    maxIndividualBudget: custom.maxIndividualBudget,
    preferredFoodCategories: [...custom.preferredFoodCategories],
    dislikedIngredients: [...custom.dislikedIngredients],
    ambiencePreferences: [...custom.ambiencePreferences],
    additionalNotes: custom.additionalNotes,
    hasCustomGroupPreferences: true,
    updatedAt: custom.updatedAt
  };
}

/**
 * Resolves a partial `UpdateMemberPreferencePayload` against the member's current effective
 * preference state so omitted fields are preserved rather than overwritten by defaults.
 */
export function resolveMergedMemberPreferenceUpdate(
  current: MemberGroupPreferenceDto,
  input: UpdateMemberPreferencePayload
): {
  preferredCuisines: string[];
  dietaryStyle: DietaryStyle;
  dietaryRestrictions: string[];
  foodAllergies: string[];
  maxIndividualBudget: number | null;
  preferredFoodCategories: string[];
  dislikedIngredients: string[];
  ambiencePreferences: string[];
  additionalNotes: string;
} {
  return {
    preferredCuisines: input.preferredCuisines ?? [...current.preferredCuisines],
    dietaryStyle: input.dietaryStyle ?? current.dietaryStyle,
    dietaryRestrictions: input.dietaryRestrictions ?? [...current.dietaryRestrictions],
    foodAllergies: input.foodAllergies ?? [...current.foodAllergies],
    maxIndividualBudget:
      input.maxIndividualBudget !== undefined
        ? input.maxIndividualBudget
        : current.maxIndividualBudget,
    preferredFoodCategories:
      input.preferredFoodCategories ?? [...current.preferredFoodCategories],
    dislikedIngredients: input.dislikedIngredients ?? [...current.dislikedIngredients],
    ambiencePreferences: input.ambiencePreferences ?? [...current.ambiencePreferences],
    additionalNotes: input.additionalNotes ?? current.additionalNotes
  };
}

export function buildGroupPreferenceSummary(params: {
  groupId: string;
  groupName: string;
  groupMaxBudgetPerPerson: number;
  members: MemberGroupPreferenceDto[];
}): GroupPreferenceSummaryDto {
  const { groupId, groupName, groupMaxBudgetPerPerson, members } = params;
  const totalMembers = members.length;

  const submittedCount = members.filter(
    (m) =>
      m.hasCustomGroupPreferences ||
      m.dietaryStyle !== 'omnivore' ||
      m.preferredCuisines.length > 0 ||
      m.dietaryRestrictions.length > 0 ||
      m.foodAllergies.length > 0 ||
      m.preferredFoodCategories.length > 0 ||
      m.dislikedIngredients.length > 0 ||
      m.ambiencePreferences.length > 0 ||
      m.additionalNotes.trim().length > 0 ||
      m.maxIndividualBudget !== null
  ).length;

  const allergies = dedupePreservingCase(members.flatMap((m) => m.foodAllergies));
  const strictDietaryRestrictions = dedupePreservingCase(
    members.flatMap((m) => m.dietaryRestrictions)
  );
  const dietaryFloor = getStrictestDietaryStyle(members.map((m) => m.dietaryStyle));

  const validIndividualBudgets = members
    .map((m) => m.maxIndividualBudget)
    .filter((b): b is number => b !== null && Number.isFinite(b) && b >= 0);

  const lowestIndividualBudget =
    validIndividualBudgets.length > 0 ? Math.min(...validIndividualBudgets) : null;
  const highestIndividualBudget =
    validIndividualBudgets.length > 0 ? Math.max(...validIndividualBudgets) : null;

  const effectiveMaxBudgetPerPerson =
    lowestIndividualBudget !== null
      ? Math.min(groupMaxBudgetPerPerson, lowestIndividualBudget)
      : groupMaxBudgetPerPerson;

  const excludedIngredients = dedupePreservingCase(
    members.flatMap((m) => m.dislikedIngredients)
  );

  const rankedCuisines = rankFrequencies(
    members.map((m) => m.preferredCuisines),
    totalMembers
  );
  const rankedFoodCategories = rankFrequencies(
    members.map((m) => m.preferredFoodCategories),
    totalMembers
  );
  const rankedAmbience = rankFrequencies(
    members.map((m) => m.ambiencePreferences),
    totalMembers
  );
  const additionalNotes = members
    .filter((m) => m.additionalNotes.trim().length > 0)
    .map((m) => ({
      memberName: m.fullName,
      note: m.additionalNotes.trim()
    }));

  const conflicts: GroupConflictDto[] = [];

  // 1. Dietary divergence detection
  const uniqueStyles = new Set(members.map((m) => m.dietaryStyle));
  if (
    uniqueStyles.size > 1 &&
    (uniqueStyles.has('vegan') || uniqueStyles.has('vegetarian')) &&
    uniqueStyles.has('omnivore')
  ) {
    conflicts.push({
      id: 'dietary-style-mix',
      type: 'dietary',
      severity: uniqueStyles.has('vegan') ? 'high' : 'medium',
      summary: 'Mixed plant-based and omnivore dining styles',
      details: `Group includes ${dietaryFloor} and omnivore members. Options must guarantee dedicated ${dietaryFloor} dishes without cross-contamination.`
    });
  }

  // 2. Budget divergence detection
  if (lowestIndividualBudget !== null && lowestIndividualBudget < groupMaxBudgetPerPerson * 0.75) {
    conflicts.push({
      id: 'budget-ceiling-tight',
      type: 'budget',
      severity: 'medium',
      summary: `Individual budget ($${lowestIndividualBudget}) is below group cap ($${groupMaxBudgetPerPerson})`,
      details: `Effective per-person recommendation ceiling is tightened to $${effectiveMaxBudgetPerPerson} so every member remains comfortable.`
    });
  } else if (
    lowestIndividualBudget !== null &&
    highestIndividualBudget !== null &&
    highestIndividualBudget - lowestIndividualBudget >= 15
  ) {
    conflicts.push({
      id: 'budget-spread',
      type: 'budget',
      severity: 'low',
      summary: `Budget spread from $${lowestIndividualBudget} to $${highestIndividualBudget} per person`,
      details: `Recommendations prioritize $${effectiveMaxBudgetPerPerson} or below to respect everyone's budget.`
    });
  }

  // 3. Cuisine fragmentation detection
  const membersWithCuisines = members.filter((m) => m.preferredCuisines.length > 0);
  if (membersWithCuisines.length >= 2) {
    const topCuisine = rankedCuisines[0];
    if (topCuisine && topCuisine.count === 1) {
      conflicts.push({
        id: 'cuisine-no-overlap',
        type: 'cuisine',
        severity: 'low',
        summary: 'No shared cuisine overlap across members yet',
        details:
          'Members listed different favourite cuisines; fairness scoring will balance flexible multi-cuisine concepts so no single person dominates.'
      });
    }
  }

  // 4. Allergy/disliked ingredient vs category tension
  const hasSeafoodAllergy = allergies.some((a) =>
    /shellfish|seafood|fish|shrimp|crab/i.test(a)
  );
  const wantsSeafoodCategory = members.some((m) =>
    m.preferredFoodCategories.some((c) => /sushi|poke|seafood/i.test(c)) ||
    m.preferredCuisines.some((c) => /japanese/i.test(c))
  );
  if (hasSeafoodAllergy && wantsSeafoodCategory) {
    conflicts.push({
      id: 'allergy-seafood-tension',
      type: 'ingredient',
      severity: 'high',
      summary: 'Seafood allergy conflicts with Sushi / Japanese preferences',
      details:
        'Seafood/shellfish allergens are treated as hard constraints; seafood-centric concepts will be excluded unless strictly allergen-safe.'
    });
  }

  // Compatibility index calculation (20..100)
  let compatibilityIndex = 92;
  for (const conflict of conflicts) {
    if (conflict.severity === 'high') compatibilityIndex -= 14;
    else if (conflict.severity === 'medium') compatibilityIndex -= 9;
    else compatibilityIndex -= 5;
  }
  if (membersWithCuisines.length >= 2 && rankedCuisines[0]) {
    compatibilityIndex += Math.round((rankedCuisines[0].share / 100) * 8);
  }
  compatibilityIndex = Math.max(20, Math.min(100, compatibilityIndex));

  return {
    groupId,
    groupName,
    totalMembers,
    submittedCount,
    compatibilityIndex,
    hardConstraints: {
      allergies,
      strictDietaryRestrictions,
      dietaryFloor,
      groupMaxBudgetPerPerson,
      effectiveMaxBudgetPerPerson,
      lowestIndividualBudget,
      highestIndividualBudget,
      excludedIngredients
    },
    softPreferences: {
      rankedCuisines,
      rankedFoodCategories,
      rankedAmbience,
      additionalNotes
    },
    conflicts,
    memberPreferences: members,
    updatedAt: new Date().toISOString()
  };
}
