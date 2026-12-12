export type ModuleId = 'squad-dine' | 'squad-order' | 'squad-ai' | 'squad-pay';

export type ModuleStage = 'foundation' | 'planned';

export type ModuleAccent = 'coral' | 'amber' | 'sage' | 'cobalt';

export interface SquadModuleDefinition {
  id: ModuleId;
  name: string;
  slug: string;
  route: string;
  summary: string;
  description: string;
  capabilities: readonly string[];
  stage: ModuleStage;
  accent: ModuleAccent;
}

export interface ProductIdentity {
  name: string;
  tagline: string;
  description: string;
}

export const PRODUCT_IDENTITY: ProductIdentity = {
  name: 'SquadChoice',
  tagline: 'Good food. Better decisions. Together.',
  description:
    'A collaborative food-decision platform uniting group restaurant discovery, shared ordering, AI-assisted consensus, and seamless payment orchestration.'
} as const;

export const SQUAD_MODULES: readonly SquadModuleDefinition[] = [
  {
    id: 'squad-dine',
    name: 'SquadDine',
    slug: 'dine',
    route: '/dine',
    summary: 'Group restaurant discovery.',
    description:
      'Explore neighborhood dining spots together with shared shortlists, dietary filters, and real-time group voting.',
    capabilities: [
      'Collaborative restaurant shortlists',
      'Group dietary & ambiance matching',
      'Structured consensus voting rounds'
    ],
    stage: 'foundation',
    accent: 'coral'
  },
  {
    id: 'squad-order',
    name: 'SquadOrder',
    slug: 'order',
    route: '/order',
    summary: 'Group online food ordering.',
    description:
      'Coordinate multi-person carts without endless chat threads—everyone picks what they crave in one synchronized session.',
    capabilities: [
      'Shared multi-member order carts',
      'Individual item customization tracking',
      'Unified delivery & pickup coordination'
    ],
    stage: 'foundation',
    accent: 'amber'
  },
  {
    id: 'squad-ai',
    name: 'SquadAI',
    slug: 'ai',
    route: '/ai',
    summary: 'Shared AI decision engine.',
    description:
      'Turn conflicting cravings, budgets, and schedules into tailored recommendations that balance the whole table.',
    capabilities: [
      'Preference & constraint synthesis',
      'Fairness-aware group ranking',
      'Explainable table recommendations'
    ],
    stage: 'foundation',
    accent: 'sage'
  },
  {
    id: 'squad-pay',
    name: 'SquadPay',
    slug: 'pay',
    route: '/pay',
    summary: 'Payment orchestration.',
    description:
      'Make settling up effortless with transparent per-person breakdowns, split rules, and coordinated checkout.',
    capabilities: [
      'Itemized & equal split orchestration',
      'Tax, tip, and fee allocation',
      'Transparent group settlement status'
    ],
    stage: 'foundation',
    accent: 'cobalt'
  }
] as const;

export type DatabaseConnectionState = 'unconfigured' | 'configured' | 'connected' | 'error';

export interface DatabaseStatus {
  provider: 'postgresql';
  state: DatabaseConnectionState;
  configured: boolean;
  poolMin: number;
  poolMax: number;
  ssl: boolean;
  message: string;
}

export interface ApiMeta {
  timestamp: string;
  requestId?: string;
  apiVersion: string;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  error: ApiErrorDetail | null;
  meta: ApiMeta;
}

export interface HealthCheckData {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  environment: string;
  uptimeSeconds: number;
  database: DatabaseStatus;
}

export interface PlatformMetaData {
  product: ProductIdentity;
  modules: readonly SquadModuleDefinition[];
  phase: {
    part: number;
    label: string;
    implementedCapabilities: readonly string[];
    upcomingCapabilities: readonly string[];
  };
}

// ==========================================
// Part 2: Authentication, Profiles & Groups
// ==========================================

export type GroupRole = 'HOST' | 'MEMBER';

export interface UserProfileDto {
  fullName: string;
  avatarUrl: string | null;
  foodBudget: number | null;
  dietaryPreferences: string[];
  favouriteCuisines: string[];
  foodRestrictions: string[];
  updatedAt: string;
}

export interface AuthUserDto {
  id: string;
  email: string;
  createdAt: string;
  profile: UserProfileDto;
}

export interface AuthSessionDto {
  user: AuthUserDto;
}

export interface GroupHostSummary {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
}

export interface GroupMemberDto {
  userId: string;
  role: GroupRole;
  joinedAt: string;
  profile: UserProfileDto;
}

export interface GroupInvitationDto {
  id: string;
  groupId: string;
  code: string;
  isActive: boolean;
  usesCount: number;
  maxUses: number | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface GroupSummaryDto {
  id: string;
  name: string;
  description: string;
  maxBudgetPerPerson: number;
  role: GroupRole;
  memberCount: number;
  host: GroupHostSummary;
  activeInvitationCode: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GroupDetailDto {
  id: string;
  name: string;
  description: string;
  maxBudgetPerPerson: number;
  currentUserRole: GroupRole;
  host: GroupHostSummary;
  memberCount: number;
  members: GroupMemberDto[];
  invitations: GroupInvitationDto[];
  createdAt: string;
  updatedAt: string;
}

export interface InvitationPreviewDto {
  code: string;
  groupId: string;
  groupName: string;
  groupDescription: string;
  maxBudgetPerPerson: number;
  memberCount: number;
  hostName: string;
  alreadyMember: boolean;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  avatarUrl?: string | null;
  foodBudget?: number | null;
  dietaryPreferences?: string[];
  favouriteCuisines?: string[];
  foodRestrictions?: string[];
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface UpdateProfilePayload {
  fullName: string;
  avatarUrl?: string | null;
  foodBudget?: number | null;
  dietaryPreferences: string[];
  favouriteCuisines: string[];
  foodRestrictions: string[];
}

export interface CreateGroupPayload {
  name: string;
  description?: string;
  maxBudgetPerPerson: number;
}

export interface UpdateGroupPayload {
  name?: string;
  description?: string;
  maxBudgetPerPerson?: number;
}

export interface JoinGroupPayload {
  code: string;
}

export interface CreateInvitationPayload {
  maxUses?: number | null;
  expiresInDays?: number | null;
}

export const DIETARY_PREFERENCE_OPTIONS = [
  'Vegetarian',
  'Vegan',
  'Pescatarian',
  'Halal',
  'Kosher',
  'Gluten-Free',
  'High-Protein',
  'Low-Carb'
] as const;

export const CUISINE_OPTIONS = [
  'Indian',
  'Italian',
  'Japanese',
  'Mexican',
  'Thai',
  'Mediterranean',
  'Chinese',
  'Korean',
  'American',
  'Middle Eastern'
] as const;

export const FOOD_RESTRICTION_OPTIONS = [
  'Peanut Allergy',
  'Tree Nut Allergy',
  'Dairy-Free',
  'Shellfish Allergy',
  'Egg-Free',
  'Soy-Free',
  'No Pork',
  'No Beef'
] as const;

export const AVATAR_PRESETS = [
  { id: 'coral', label: 'Saffron Coral', color: '#e85d35', initialsBg: 'preset:coral' },
  { id: 'amber', label: 'Golden Amber', color: '#d97706', initialsBg: 'preset:amber' },
  { id: 'sage', label: 'Fresh Sage', color: '#15803d', initialsBg: 'preset:sage' },
  { id: 'cobalt', label: 'Table Cobalt', color: '#2563eb', initialsBg: 'preset:cobalt' },
  { id: 'plum', label: 'Fig Plum', color: '#7c3aed', initialsBg: 'preset:plum' }
] as const;

// ==========================================
// Part 3: SquadAI Decision Engine & Voting
// ==========================================

export type DietaryStyle =
  | 'omnivore'
  | 'vegetarian'
  | 'vegan'
  | 'pescatarian'
  | 'eggetarian';

export type RecommendationEcosystem = 'shared' | 'squad-dine' | 'squad-order';

export type RecommendationGenerationMode = 'ai' | 'deterministic-fallback';

export type VotingSessionStatus = 'OPEN' | 'CLOSED';

export interface MemberGroupPreferenceDto {
  groupId: string;
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  role: GroupRole;
  preferredCuisines: string[];
  dietaryStyle: DietaryStyle;
  dietaryRestrictions: string[];
  foodAllergies: string[];
  maxIndividualBudget: number | null;
  preferredFoodCategories: string[];
  dislikedIngredients: string[];
  ambiencePreferences: string[];
  additionalNotes: string;
  hasCustomGroupPreferences: boolean;
  updatedAt: string;
}

export interface UpdateMemberPreferencePayload {
  preferredCuisines: string[];
  dietaryStyle: DietaryStyle;
  dietaryRestrictions: string[];
  foodAllergies: string[];
  maxIndividualBudget: number | null;
  preferredFoodCategories: string[];
  dislikedIngredients: string[];
  ambiencePreferences: string[];
  additionalNotes: string;
}

export interface RankedPreferenceItem {
  name: string;
  count: number;
  share: number;
}

export interface GroupConflictDto {
  id: string;
  type: 'dietary' | 'budget' | 'cuisine' | 'ingredient';
  severity: 'high' | 'medium' | 'low';
  summary: string;
  details: string;
}

export interface GroupHardConstraintsDto {
  allergies: string[];
  strictDietaryRestrictions: string[];
  dietaryFloor: DietaryStyle;
  groupMaxBudgetPerPerson: number;
  effectiveMaxBudgetPerPerson: number;
  lowestIndividualBudget: number | null;
  highestIndividualBudget: number | null;
  excludedIngredients: string[];
}

export interface GroupSoftPreferencesDto {
  rankedCuisines: RankedPreferenceItem[];
  rankedFoodCategories: RankedPreferenceItem[];
  rankedAmbience: RankedPreferenceItem[];
  additionalNotes: Array<{ memberName: string; note: string }>;
}

export interface GroupPreferenceSummaryDto {
  groupId: string;
  groupName: string;
  totalMembers: number;
  submittedCount: number;
  compatibilityIndex: number;
  hardConstraints: GroupHardConstraintsDto;
  softPreferences: GroupSoftPreferencesDto;
  conflicts: GroupConflictDto[];
  memberPreferences: MemberGroupPreferenceDto[];
  updatedAt: string;
}

export interface RecommendationItemDto {
  id: string;
  rank: number;
  title: string;
  cuisine: string;
  category: string;
  dietaryTags: string[];
  estimatedBudgetPerPerson: number;
  overallCompatibilityScore: number;
  membersSatisfiedCount: number;
  totalMembersEvaluated: number;
  budgetCompatibilityScore: number;
  dietaryCompatibilityScore: number;
  preferenceCompatibilityScore: number;
  fairnessScore: number;
  reasons: string[];
  compromises: string[];
  excludedAllergens: string[];
  hardConstraintsPassed: boolean;
}

export interface RecommendationSessionDto {
  id: string;
  groupId: string;
  createdByUserId: string;
  ecosystem: RecommendationEcosystem;
  mode: RecommendationGenerationMode;
  providerLabel: string;
  fallbackReason: string | null;
  summarySnapshot: GroupPreferenceSummaryDto;
  results: RecommendationItemDto[];
  createdAt: string;
}

export interface GenerateRecommendationsPayload {
  ecosystem?: RecommendationEcosystem;
  maxResults?: number;
}

export interface VotingOptionDto {
  id: string;
  votingSessionId: string;
  recommendationResultId: string | null;
  title: string;
  description: string;
  sortOrder: number;
  voteCount: number;
  voteShare: number;
}

export interface VotingSessionDto {
  id: string;
  groupId: string;
  createdByUserId: string;
  title: string;
  description: string;
  ecosystem: RecommendationEcosystem;
  status: VotingSessionStatus;
  singleChoice: true;
  closesAt: string | null;
  closedAt: string | null;
  isExpired: boolean;
  totalVotes: number;
  eligibleVotersCount: number;
  userVotedOptionId: string | null;
  winningOptionIds: string[];
  options: VotingOptionDto[];
  createdAt: string;
}

export interface CreateVotingOptionInput {
  title: string;
  description?: string;
  recommendationResultId?: string | null;
}

export interface CreateVotingSessionPayload {
  title: string;
  description?: string;
  ecosystem?: RecommendationEcosystem;
  durationMinutes?: number | null;
  options: CreateVotingOptionInput[];
}

export interface CastVotePayload {
  optionId: string;
}

export const DIETARY_STYLE_OPTIONS: ReadonlyArray<{
  value: DietaryStyle;
  label: string;
  description: string;
}> = [
  { value: 'omnivore', label: 'Omnivore', description: 'Open to all meats, seafood & plant foods' },
  { value: 'pescatarian', label: 'Pescatarian', description: 'Plant-based plus seafood, no poultry/meat' },
  { value: 'eggetarian', label: 'Eggetarian', description: 'Vegetarian plus eggs' },
  { value: 'vegetarian', label: 'Vegetarian', description: 'No meat, poultry, or seafood' },
  { value: 'vegan', label: 'Vegan', description: 'Strictly plant-based, no animal products' }
] as const;

export const FOOD_CATEGORY_OPTIONS = [
  'Bowls & Salads',
  'Noodles & Ramen',
  'Pizza & Flatbreads',
  'Curries & Rice',
  'Tacos & Wraps',
  'Grilled & Skewers',
  'Sushi & Poke',
  'Burgers & Sandwiches',
  'Small Plates & Mezze',
  'Soups & Comfort Food'
] as const;

export const DISLIKED_INGREDIENT_OPTIONS = [
  'Cilantro',
  'Mushrooms',
  'Olives',
  'Onions',
  'Bell Peppers',
  'Excessive Chili / Heat',
  'Mayo / Heavy Cream',
  'Seafood / Anchovies'
] as const;

export const AMBIENCE_PREFERENCE_OPTIONS = [
  'Casual & Quick',
  'Cozy Sit-Down',
  'Group-Friendly Sharing',
  'Quiet Conversation',
  'Outdoor / Patio',
  'Fast Delivery Friendly'
] as const;

