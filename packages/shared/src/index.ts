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
  fullName?: string;
  avatarUrl?: string | null;
  foodBudget?: number | null;
  dietaryPreferences?: string[];
  favouriteCuisines?: string[];
  foodRestrictions?: string[];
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
  preferredCuisines?: string[];
  dietaryStyle?: DietaryStyle;
  dietaryRestrictions?: string[];
  foodAllergies?: string[];
  maxIndividualBudget?: number | null;
  preferredFoodCategories?: string[];
  dislikedIngredients?: string[];
  ambiencePreferences?: string[];
  additionalNotes?: string;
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

// ==========================================
// Part 4: SquadDine Restaurant Discovery & Group Dining
// ==========================================

export type DiningPlanStatus =
  | 'DRAFT'
  | 'SHORTLISTED'
  | 'VOTING'
  | 'RESTAURANT_SELECTED'
  | 'HANDOFF_INITIATED';

export type DiningHandoffStatus =
  | 'NOT_STARTED'
  | 'EXTERNAL_LINK_OPENED'
  | 'CONTACT_COPIED';

export type DiningVotingOutcome =
  | 'NONE'
  | 'IN_PROGRESS'
  | 'WINNER_SELECTED'
  | 'TIE'
  | 'NO_VOTES';

export type RestaurantPriceTier = '$' | '$$' | '$$$' | '$$$$';

export type RestaurantProviderMode = 'live' | 'demo' | 'unavailable';

export interface RestaurantOfferDto {
  id: string;
  title: string;
  description: string;
  discountPercent: number | null;
  discountFlatAmount: number | null;
  isDemoOffer: boolean;
  termsNote: string;
}

export interface RestaurantDietaryCompatibilityDto {
  vegetarianFriendlyVerified: boolean;
  veganOptionsVerified: boolean;
  supportedDietaryStyles: DietaryStyle[];
  supportedRestrictions: string[];
  allergenWarnings: string[];
  keyIngredients: string[];
}

export interface RestaurantReservationHandoffDto {
  supportsExternalBooking: boolean;
  bookingProviderName: string | null;
  bookingUrl: string | null;
  websiteUrl: string | null;
  phone: string | null;
  handoffNotice: string;
}

export interface RestaurantCostProfileDto {
  estimatedFoodCostPerPerson: number;
  taxRatePercent: number;
  serviceChargePercent: number;
  assumptions: string[];
}

export interface RestaurantDto {
  id: string;
  externalId: string;
  providerId: string;
  isDemoData: boolean;
  sourceLabel: string;
  name: string;
  description: string;
  images: string[];
  locationArea: string;
  address: string;
  distanceKm: number | null;
  cuisine: string;
  cuisines: string[];
  category: string;
  priceTier: RestaurantPriceTier;
  estimatedPricePerPerson: number;
  rating: number | null;
  reviewCount: number | null;
  openingHours: string | null;
  isOpenAtPreferredTime: boolean | null;
  offers: RestaurantOfferDto[];
  dietaryCompatibility: RestaurantDietaryCompatibilityDto;
  ambienceTags: string[];
  reservationHandoff: RestaurantReservationHandoffDto;
  costProfile: RestaurantCostProfileDto;
}

export interface RestaurantProviderMetaDto {
  providerId: string;
  mode: RestaurantProviderMode;
  label: string;
  isDemo: boolean;
  message: string | null;
}

export interface RestaurantSearchParams {
  query?: string;
  locationArea?: string;
  cuisine?: string;
  maxBudgetPerPerson?: number;
  minRating?: number;
  maxDistanceKm?: number;
  dietaryStyle?: DietaryStyle;
  vegetarianFriendlyOnly?: boolean;
  requiredRestrictions?: string[];
  excludedAllergens?: string[];
  preferredTime?: string;
}

export interface RestaurantSearchResultDto {
  restaurants: RestaurantDto[];
  totalCount: number;
  provider: RestaurantProviderMetaDto;
}

export interface DiningCostEstimateDto {
  currency: 'USD';
  partySize: number;
  foodCostPerPerson: number;
  taxRatePercent: number;
  taxAmountPerPerson: number;
  serviceChargePercent: number;
  serviceChargePerPerson: number;
  appliedOfferTitle: string | null;
  discountPerPerson: number;
  totalEstimatedPerPerson: number;
  estimatedGroupTotal: number;
  isEstimate: true;
  isDemoEstimate: boolean;
  assumptions: string[];
}

export interface DiningShortlistItemDto {
  id: string;
  diningPlanId: string;
  restaurantId: string;
  votingOptionId: string | null;
  rank: number;
  restaurant: RestaurantDto;
  costEstimate: DiningCostEstimateDto;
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
  hardConstraintsPassed: boolean;
  createdAt: string;
}

export interface DiningPlanDto {
  id: string;
  groupId: string;
  groupName: string;
  createdByUserId: string;
  title: string;
  diningDate: string;
  preferredTime: string;
  locationArea: string;
  partySize: number;
  maxBudgetPerPerson: number;
  effectiveBudgetCapPerPerson: number;
  maxDistanceKm: number;
  occasion: string;
  additionalRequirements: string;
  status: DiningPlanStatus;
  recommendationSessionId: string | null;
  votingSessionId: string | null;
  votingSession: VotingSessionDto | null;
  votingOutcome: DiningVotingOutcome;
  tiedShortlistItemIds: string[];
  selectedShortlistItemId: string | null;
  selectedItem: DiningShortlistItemDto | null;
  linkedOrderId?: string | null;
  handoffStatus: DiningHandoffStatus;
  handoffExternalUrl: string | null;
  handoffOpenedAt: string | null;
  handoffNotes: string;
  shortlist: DiningShortlistItemDto[];
  preferenceSummary: GroupPreferenceSummaryDto | null;
  aiMode: RecommendationGenerationMode | null;
  aiProviderLabel: string | null;
  aiFallbackReason: string | null;
  providerMeta: RestaurantProviderMetaDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDiningPlanPayload {
  title: string;
  diningDate: string;
  preferredTime: string;
  locationArea: string;
  partySize: number;
  maxBudgetPerPerson: number;
  maxDistanceKm: number;
  occasion?: string;
  additionalRequirements?: string;
}

export interface UpdateDiningPlanPayload {
  title?: string;
  diningDate?: string;
  preferredTime?: string;
  locationArea?: string;
  partySize?: number;
  maxBudgetPerPerson?: number;
  maxDistanceKm?: number;
  occasion?: string;
  additionalRequirements?: string;
}

export interface GenerateDiningShortlistPayload {
  cuisineFilter?: string;
  maxResults?: number;
}

export interface StartDiningVotePayload {
  title?: string;
  description?: string;
  durationMinutes?: number | null;
  shortlistItemIds?: string[];
}

export interface SelectDiningWinnerPayload {
  shortlistItemId: string;
  reason?: string;
}

export interface RecordDiningHandoffPayload {
  action: 'external_link_opened' | 'contact_copied';
  notes?: string;
}

export interface CreateOrderFromDiningPlanPayload {
  title?: string;
  fulfillmentType?: OrderFulfillmentType;
  deliveryAddress?: string;
  orderDeadline?: string;
  maxIndividualBudget?: number | null;
  instructions?: string;
}

export const DINING_TIME_SLOTS = [
  '12:00',
  '13:00',
  '18:30',
  '19:00',
  '19:30',
  '20:00',
  '20:30',
  '21:00'
] as const;

export const PRICE_TIER_OPTIONS: ReadonlyArray<{
  value: RestaurantPriceTier;
  label: string;
  hint: string;
}> = [
  { value: '$', label: '$ (Under $16)', hint: 'Casual & budget-friendly' },
  { value: '$$', label: '$$ ($16–$28)', hint: 'Mid-range neighborhood dining' },
  { value: '$$$', label: '$$$ ($29–$45)', hint: 'Upscale shared plates & bistros' },
  { value: '$$$$', label: '$$$$ ($46+)', hint: 'Fine dining & tasting menus' }
] as const;

// ==========================================
// Part 5: SquadOrder Group Food Ordering & Tracking
// ==========================================

export type GroupOrderStatus =
  | 'DRAFT'
  | 'OPEN'
  | 'LOCKED'
  | 'PLACED'
  | 'COMPLETED'
  | 'CANCELLED';

export type OrderFulfillmentType = 'DELIVERY' | 'PICKUP';

export type DeliveryTrackingStage =
  | 'ORDER_CONFIRMED'
  | 'PREPARING'
  | 'PACKED'
  | 'DISPATCHED'
  | 'OUT_FOR_DELIVERY'
  | 'READY_FOR_PICKUP'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED';

export interface MenuItemCustomizationDto {
  id: string;
  menuItemId: string;
  groupName: string;
  optionName: string;
  priceDelta: number;
  isRequired: boolean;
  maxSelections: number;
  isAvailable: boolean;
}

export interface MenuItemDto {
  id: string;
  restaurantId: string;
  categoryId: string;
  categoryName: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string | null;
  isVegetarian: boolean;
  isVegan: boolean;
  dietaryLabels: string[];
  allergens: string[];
  isAvailable: boolean;
  isDemoData: boolean;
  sortOrder: number;
  customizations: MenuItemCustomizationDto[];
}

export interface MenuCategoryDto {
  id: string;
  restaurantId: string;
  name: string;
  description: string;
  sortOrder: number;
  items: MenuItemDto[];
}

export interface RestaurantMenuDto {
  restaurant: RestaurantDto;
  categories: MenuCategoryDto[];
  provider: RestaurantProviderMetaDto;
  isDemoData: boolean;
  totalItems: number;
}

export interface MenuSearchParams {
  query?: string;
  categoryId?: string;
  vegetarianOnly?: boolean;
  veganOnly?: boolean;
  maxPrice?: number;
  availableOnly?: boolean;
}

export interface CartItemCustomizationSelectionDto {
  id: string;
  customizationId: string;
  groupName: string;
  optionName: string;
  priceDelta: number;
}

export interface OrderCartItemDto {
  id: string;
  orderId: string;
  participantId: string;
  userId: string;
  userName: string;
  menuItemId: string;
  itemName: string;
  unitPrice: number;
  customizationTotal: number;
  lineTotal: number;
  quantity: number;
  specialInstructions: string;
  customizations: CartItemCustomizationSelectionDto[];
  createdAt: string;
  updatedAt: string;
}

export interface OrderParticipantSummaryDto {
  id: string;
  orderId: string;
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  role: GroupRole;
  joinedAt: string;
  budgetLimit: number | null;
  isReady: boolean;
  notes: string;
  items: OrderCartItemDto[];
  individualSubtotal: number;
  budgetUtilizationPercent: number | null;
  isOverBudget: boolean;
}

export interface OrderCostBreakdownDto {
  orderId: string;
  currency: 'USD';
  itemSubtotal: number;
  estimatedTax: number;
  estimatedDeliveryFee: number;
  packagingFee: number;
  discountAmount: number;
  finalEstimatedTotal: number;
  participantCount: number;
  isEstimate: true;
  isDemoEstimate: boolean;
  assumptions: string[];
  updatedAt: string;
}

export interface OrderStatusHistoryDto {
  id: string;
  orderId: string;
  fromStatus: GroupOrderStatus | null;
  toStatus: GroupOrderStatus;
  changedByUserId: string;
  changedByName: string;
  reason: string;
  createdAt: string;
}

export interface DeliveryTrackingEventDto {
  id: string;
  orderId: string;
  stage: DeliveryTrackingStage;
  title: string;
  description: string;
  isDemoTracking: boolean;
  providerTrackingRef: string | null;
  occurredAt: string;
}

export interface GroupOrderDto {
  id: string;
  groupId: string;
  groupName: string;
  diningPlanId?: string | null;
  createdByUserId: string;
  restaurantId: string;
  restaurant: RestaurantDto;
  title: string;
  orderDeadline: string;
  isDeadlinePassed: boolean;
  fulfillmentType: OrderFulfillmentType;
  deliveryAddress: string;
  maxIndividualBudget: number | null;
  instructions: string;
  status: GroupOrderStatus;
  lockedAt: string | null;
  placedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  participants: OrderParticipantSummaryDto[];
  costBreakdown: OrderCostBreakdownDto;
  statusHistory: OrderStatusHistoryDto[];
  trackingEvents: DeliveryTrackingEventDto[];
  createdAt: string;
  updatedAt: string;
}

export interface OrderMenuRecommendationItemDto {
  menuItemId: string;
  menuItemName: string;
  categoryName: string;
  price: number;
  compatibilityScore: number;
  fairnessScore: number;
  isGroupSafe: boolean;
  isPersonalMatch: boolean;
  reasons: string[];
  warnings: string[];
  dietaryLabels: string[];
  allergens: string[];
}

export interface OrderAiRecommendationResultDto {
  mode: RecommendationGenerationMode;
  providerLabel: string;
  fallbackReason: string | null;
  restaurantRecommendations: Array<{
    restaurant: RestaurantDto;
    compatibilityScore: number;
    fairnessScore: number;
    reasons: string[];
    compromises: string[];
  }>;
  groupSafeMenuItems: OrderMenuRecommendationItemDto[];
  personalMenuItems: OrderMenuRecommendationItemDto[];
}

export interface CreateGroupOrderPayload {
  groupId: string;
  restaurantId: string;
  diningPlanId?: string | null;
  title: string;
  orderDeadline: string;
  fulfillmentType?: OrderFulfillmentType;
  deliveryAddress?: string;
  maxIndividualBudget?: number | null;
  instructions?: string;
  openImmediately?: boolean;
}

export interface UpdateGroupOrderPayload {
  title?: string;
  orderDeadline?: string;
  fulfillmentType?: OrderFulfillmentType;
  deliveryAddress?: string;
  maxIndividualBudget?: number | null;
  instructions?: string;
}

export interface AddOrderCartItemPayload {
  menuItemId: string;
  quantity: number;
  customizationIds?: string[];
  specialInstructions?: string;
}

export interface UpdateOrderCartItemPayload {
  quantity?: number;
  customizationIds?: string[];
  specialInstructions?: string;
}

export interface UpdateOrderStatusPayload {
  reason?: string;
}

// ==========================================
// Part 6: SquadPay Payment Orchestration, Ledger & Simulated Checkout
// ==========================================

export type PaymentSplitStrategy = 'HOST_PAYS' | 'EQUAL_SPLIT' | 'ITEM_WISE';

export type PaymentSessionStatus =
  | 'CREATED'
  | 'ALLOCATED'
  | 'AWAITING_PAYMENT'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'FAILED';

export type ParticipantPaymentStatus =
  | 'NOT_REQUIRED'
  | 'PENDING'
  | 'PROCESSING'
  | 'PAID'
  | 'FAILED'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED'
  | 'CANCELLED';

export type PaymentAttemptStatus = 'INITIATED' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED';

export type PaymentLedgerEventType =
  | 'OBLIGATION_CREATED'
  | 'PAYMENT_ATTEMPT_INITIATED'
  | 'PAYMENT_SIMULATION_SUCCEEDED'
  | 'PAYMENT_SIMULATION_FAILED'
  | 'PAYMENT_REFUNDED'
  | 'PAYMENT_CANCELLED'
  | 'PAYMENT_ADJUSTMENT';

export type PaymentRefundStatus = 'COMPLETED' | 'FAILED';

export type PaymentMethodPlaceholder =
  | 'DEMO_INSTANT_PAY'
  | 'DEMO_UPI_SIMULATOR'
  | 'DEMO_CARD_SIMULATOR';

export interface PaymentOrderSnapshotItemDto {
  menuItemId: string;
  itemName: string;
  quantity: number;
  unitPriceCents: number;
  customizationTotalCents: number;
  lineTotalCents: number;
}

export interface PaymentOrderSnapshotParticipantDto {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  role: GroupRole;
  joinedAt: string;
  itemSubtotalCents: number;
  items: PaymentOrderSnapshotItemDto[];
}

export interface PaymentOrderSnapshotDto {
  orderId: string;
  groupId: string;
  groupName: string;
  orderTitle: string;
  restaurantId: string;
  restaurantName: string;
  fulfillmentType: OrderFulfillmentType;
  currency: 'USD';
  itemSubtotalCents: number;
  taxCents: number;
  deliveryFeeCents: number;
  packagingFeeCents: number;
  discountCents: number;
  totalCents: number;
  participants: PaymentOrderSnapshotParticipantDto[];
  capturedAt: string;
}

export interface PaymentAllocationDto {
  id: string;
  paymentSessionId: string;
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  role: GroupRole;
  strategy: PaymentSplitStrategy;
  allocationVersion: number;
  itemSubtotalCents: number;
  taxAllocationCents: number;
  deliveryAllocationCents: number;
  packagingAllocationCents: number;
  discountAllocationCents: number;
  amountOwedCents: number;
  amountPaidCents: number;
  amountRefundedCents: number;
  outstandingCents: number;
  paymentStatus: ParticipantPaymentStatus;
  lineItems: PaymentOrderSnapshotItemDto[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentAttemptDto {
  id: string;
  paymentSessionId: string;
  allocationId: string;
  userId: string;
  userName: string;
  amountCents: number;
  currency: 'USD';
  providerId: string;
  paymentMethodPlaceholder: PaymentMethodPlaceholder;
  idempotencyKey: string;
  transactionReference: string;
  status: PaymentAttemptStatus;
  failureReason: string | null;
  isSimulated: true;
  createdAt: string;
  completedAt: string | null;
}

export interface PaymentLedgerEntryDto {
  id: string;
  paymentSessionId: string;
  userId: string;
  userName: string;
  paymentAttemptId: string | null;
  eventType: PaymentLedgerEventType;
  amountCents: number;
  currency: 'USD';
  transactionReference: string;
  status: string;
  idempotencyKey: string | null;
  notes: string;
  isSimulated: true;
  createdAt: string;
}

export interface PaymentRefundDto {
  id: string;
  paymentSessionId: string;
  allocationId: string;
  userId: string;
  userName: string;
  paymentAttemptId: string;
  initiatedByUserId: string;
  amountCents: number;
  currency: 'USD';
  reason: string;
  status: PaymentRefundStatus;
  transactionReference: string;
  isSimulated: true;
  createdAt: string;
}

export interface PaymentReminderDto {
  id: string;
  paymentSessionId: string;
  targetUserId: string;
  targetUserName: string;
  sentByUserId: string;
  sentByUserName: string;
  outstandingCents: number;
  message: string;
  channel: 'IN_APP_ONLY';
  createdAt: string;
}

export interface PaymentReconciliationDto {
  orderTotalCents: number;
  allocatedTotalCents: number;
  isAllocationReconciled: boolean;
  totalCollectedSimulatedCents: number;
  totalRefundedSimulatedCents: number;
  netSimulatedCollectedCents: number;
  totalOutstandingCents: number;
  paidParticipantsCount: number;
  pendingParticipantsCount: number;
  isDemoMode: true;
}

export interface PaymentSessionDto {
  id: string;
  orderId: string;
  groupId: string;
  groupName: string;
  createdByUserId: string;
  currency: 'USD';
  splitStrategy: PaymentSplitStrategy;
  allocationVersion: number;
  status: PaymentSessionStatus;
  isDemoMode: true;
  demoNotice: string;
  providerId: string;
  totalAmountCents: number;
  expiresAt: string | null;
  isExpired: boolean;
  orderSnapshot: PaymentOrderSnapshotDto;
  allocations: PaymentAllocationDto[];
  attempts: PaymentAttemptDto[];
  ledgerEntries: PaymentLedgerEntryDto[];
  refunds: PaymentRefundDto[];
  reminders: PaymentReminderDto[];
  reconciliation: PaymentReconciliationDto;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePaymentSessionPayload {
  orderId: string;
  splitStrategy?: PaymentSplitStrategy;
  includeZeroItemParticipantsInEqualSplit?: boolean;
  expiresInMinutes?: number | null;
}

export interface SelectPaymentStrategyPayload {
  splitStrategy: PaymentSplitStrategy;
  includeZeroItemParticipantsInEqualSplit?: boolean;
  openForCheckout?: boolean;
}

export interface SimulateCheckoutPayload {
  idempotencyKey: string;
  paymentMethodPlaceholder?: PaymentMethodPlaceholder;
  simulateOutcome?: 'success' | 'failure';
  failureReason?: string;
}

export interface CreatePaymentRefundPayload {
  targetUserId: string;
  amountCents?: number;
  reason: string;
  idempotencyKey?: string;
}

export interface CreatePaymentReminderPayload {
  targetUserId: string;
  message?: string;
}

export const PAYMENT_STRATEGY_OPTIONS: ReadonlyArray<{
  value: PaymentSplitStrategy;
  label: string;
  description: string;
}> = [
  {
    value: 'HOST_PAYS',
    label: 'Host Pays',
    description: 'The group host covers 100% of the consolidated bill; other members owe $0.00.'
  },
  {
    value: 'EQUAL_SPLIT',
    label: 'Equal Split',
    description:
      'Divides the consolidated order total equally in integer cents, assigning any extra cent deterministically.'
  },
  {
    value: 'ITEM_WISE',
    label: 'Item-wise Split',
    description:
      'Each member pays for their own items and customizations, plus proportional tax/discounts and an equal share of shared delivery & packaging.'
  }
] as const;

export const DEMO_PAYMENT_NOTICE =
  'DEMO PAYMENT MODE: This is a simulated payment. No real money will be charged or transferred.';




