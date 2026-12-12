import type {
  DietaryStyle,
  RecommendationEcosystem
} from '@squadchoice/shared';

export interface CulinaryConcept {
  id: string;
  title: string;
  cuisine: string;
  category: string;
  dietaryTags: string[];
  supportedDietaryStyles: DietaryStyle[];
  supportedRestrictions: string[];
  coreAllergens: string[];
  keyIngredients: string[];
  ambienceTags: string[];
  minBudgetPerPerson: number;
  standardBudgetPerPerson: number;
  ecosystems: RecommendationEcosystem[];
}

export const CULINARY_CONCEPT_CATALOG: readonly CulinaryConcept[] = [
  {
    id: 'concept-mediterranean-mezze',
    title: 'Customizable Mediterranean Mezze & Grill Bowls',
    cuisine: 'Mediterranean',
    category: 'Small Plates & Mezze',
    dietaryTags: ['Vegan-Friendly', 'Vegetarian', 'Halal-Friendly', 'Gluten-Free Options'],
    supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
    supportedRestrictions: ['Halal', 'Kosher', 'Gluten-Free', 'Dairy-Free', 'Egg-Free', 'Soy-Free', 'No Pork', 'No Beef'],
    coreAllergens: [],
    keyIngredients: ['Olives', 'Onions'],
    ambienceTags: ['Group-Friendly Sharing', 'Cozy Sit-Down', 'Fast Delivery Friendly'],
    minBudgetPerPerson: 14,
    standardBudgetPerPerson: 22,
    ecosystems: ['shared', 'squad-dine', 'squad-order']
  },
  {
    id: 'concept-indian-curry-tandoor',
    title: 'Regional Indian Curry, Lentil & Tandoor Table',
    cuisine: 'Indian',
    category: 'Curries & Rice',
    dietaryTags: ['Vegetarian Rich', 'Vegan Options', 'Halal-Friendly', 'Gluten-Free Curries'],
    supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
    supportedRestrictions: ['Halal', 'Gluten-Free', 'Egg-Free', 'Soy-Free', 'No Pork', 'No Beef'],
    coreAllergens: [],
    keyIngredients: ['Onions', 'Cilantro', 'Excessive Chili / Heat'],
    ambienceTags: ['Group-Friendly Sharing', 'Cozy Sit-Down', 'Fast Delivery Friendly'],
    minBudgetPerPerson: 13,
    standardBudgetPerPerson: 21,
    ecosystems: ['shared', 'squad-dine', 'squad-order']
  },
  {
    id: 'concept-asian-noodle-broth',
    title: 'Build-Your-Own Asian Noodle & Rice Bowls',
    cuisine: 'Chinese',
    category: 'Noodles & Ramen',
    dietaryTags: ['Customizable Protein', 'Vegan Broth Option', 'Dairy-Free'],
    supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
    supportedRestrictions: ['Dairy-Free', 'Egg-Free', 'No Pork', 'No Beef'],
    coreAllergens: ['Soy'],
    keyIngredients: ['Mushrooms', 'Onions'],
    ambienceTags: ['Casual & Quick', 'Fast Delivery Friendly'],
    minBudgetPerPerson: 12,
    standardBudgetPerPerson: 18,
    ecosystems: ['shared', 'squad-dine', 'squad-order']
  },
  {
    id: 'concept-mexican-taco-bowl',
    title: 'Fresh Taco, Fajita & Harvest Bowl Bar',
    cuisine: 'Mexican',
    category: 'Tacos & Wraps',
    dietaryTags: ['Corn-Tortilla Gluten-Free', 'Vegan Black Bean', 'Dairy-Optional'],
    supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
    supportedRestrictions: ['Halal', 'Gluten-Free', 'Dairy-Free', 'Egg-Free', 'Soy-Free', 'No Pork'],
    coreAllergens: [],
    keyIngredients: ['Cilantro', 'Onions', 'Bell Peppers'],
    ambienceTags: ['Casual & Quick', 'Group-Friendly Sharing', 'Outdoor / Patio', 'Fast Delivery Friendly'],
    minBudgetPerPerson: 11,
    standardBudgetPerPerson: 17,
    ecosystems: ['shared', 'squad-dine', 'squad-order']
  },
  {
    id: 'concept-plant-harvest-bowls',
    title: 'Plant-Forward Grain, Roasted Veg & Protein Bowls',
    cuisine: 'American',
    category: 'Bowls & Salads',
    dietaryTags: ['100% Vegan Base', 'Allergen-Conscious', 'Gluten-Free', 'Dairy-Free'],
    supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
    supportedRestrictions: ['Halal', 'Kosher', 'Gluten-Free', 'Dairy-Free', 'Egg-Free', 'Soy-Free', 'No Pork', 'No Beef'],
    coreAllergens: [],
    keyIngredients: [],
    ambienceTags: ['Casual & Quick', 'Quiet Conversation', 'Fast Delivery Friendly'],
    minBudgetPerPerson: 12,
    standardBudgetPerPerson: 18,
    ecosystems: ['shared', 'squad-dine', 'squad-order']
  },
  {
    id: 'concept-italian-flatbread-pasta',
    title: 'Artisanal Wood-Fired Flatbreads & Herb Pasta Kitchen',
    cuisine: 'Italian',
    category: 'Pizza & Flatbreads',
    dietaryTags: ['Vegetarian Classics', 'Vegan Cheese Option', 'Shareable Pies'],
    supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
    supportedRestrictions: ['Halal', 'No Pork', 'No Beef', 'Soy-Free'],
    coreAllergens: ['Dairy', 'Gluten'],
    keyIngredients: ['Mushrooms', 'Olives', 'Onions'],
    ambienceTags: ['Cozy Sit-Down', 'Group-Friendly Sharing', 'Outdoor / Patio'],
    minBudgetPerPerson: 15,
    standardBudgetPerPerson: 24,
    ecosystems: ['shared', 'squad-dine', 'squad-order']
  },
  {
    id: 'concept-japanese-sushi-ramen',
    title: 'Japanese Sushi, Poke & Vegetable Ramen Counter',
    cuisine: 'Japanese',
    category: 'Sushi & Poke',
    dietaryTags: ['Pescatarian Ideal', 'Seaweed & Tofu Options', 'Dairy-Free'],
    supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
    supportedRestrictions: ['Dairy-Free', 'No Pork', 'No Beef'],
    coreAllergens: ['Shellfish', 'Fish', 'Soy'],
    keyIngredients: ['Seafood / Anchovies', 'Mushrooms'],
    ambienceTags: ['Quiet Conversation', 'Cozy Sit-Down', 'Fast Delivery Friendly'],
    minBudgetPerPerson: 16,
    standardBudgetPerPerson: 28,
    ecosystems: ['shared', 'squad-dine', 'squad-order']
  },
  {
    id: 'concept-thai-coconut-curry',
    title: 'Thai Herb, Stir-Fry & Coconut Curry Kitchen',
    cuisine: 'Thai',
    category: 'Curries & Rice',
    dietaryTags: ['Naturally Dairy-Free', 'Vegan Tofu Options', 'Rice Noodle GF'],
    supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
    supportedRestrictions: ['Dairy-Free', 'Gluten-Free', 'No Pork', 'No Beef'],
    coreAllergens: ['Peanut', 'Tree Nut'],
    keyIngredients: ['Cilantro', 'Bell Peppers', 'Excessive Chili / Heat'],
    ambienceTags: ['Cozy Sit-Down', 'Group-Friendly Sharing', 'Fast Delivery Friendly'],
    minBudgetPerPerson: 14,
    standardBudgetPerPerson: 22,
    ecosystems: ['shared', 'squad-dine', 'squad-order']
  },
  {
    id: 'concept-middle-eastern-skewers',
    title: 'Middle Eastern Grill, Falafel & Hummus Platter',
    cuisine: 'Middle Eastern',
    category: 'Grilled & Skewers',
    dietaryTags: ['Halal Core', 'Vegan Falafel', 'Dairy-Free Friendly'],
    supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
    supportedRestrictions: ['Halal', 'Kosher', 'Dairy-Free', 'Egg-Free', 'Soy-Free', 'No Pork'],
    coreAllergens: [],
    keyIngredients: ['Onions', 'Cilantro'],
    ambienceTags: ['Group-Friendly Sharing', 'Casual & Quick', 'Outdoor / Patio'],
    minBudgetPerPerson: 13,
    standardBudgetPerPerson: 20,
    ecosystems: ['shared', 'squad-dine', 'squad-order']
  },
  {
    id: 'concept-korean-bibimbap-table',
    title: 'Korean Bibimbap, Rice Bowls & Tabletop Sides',
    cuisine: 'Korean',
    category: 'Bowls & Salads',
    dietaryTags: ['Customizable Toppings', 'Dairy-Free', 'Vegetarian Tofu'],
    supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
    supportedRestrictions: ['Dairy-Free', 'No Pork'],
    coreAllergens: ['Soy'],
    keyIngredients: ['Excessive Chili / Heat', 'Mushrooms'],
    ambienceTags: ['Group-Friendly Sharing', 'Cozy Sit-Down', 'Fast Delivery Friendly'],
    minBudgetPerPerson: 15,
    standardBudgetPerPerson: 23,
    ecosystems: ['shared', 'squad-dine', 'squad-order']
  },
  {
    id: 'concept-comfort-bistro-burgers',
    title: 'Classic Comfort Bistro, Craft Burgers & Plant Patties',
    cuisine: 'American',
    category: 'Burgers & Sandwiches',
    dietaryTags: ['Plant-Based Patty Option', 'Group Crowd-Pleaser'],
    supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian'],
    supportedRestrictions: ['No Pork'],
    coreAllergens: ['Gluten', 'Dairy'],
    keyIngredients: ['Onions', 'Mayo / Heavy Cream'],
    ambienceTags: ['Casual & Quick', 'Outdoor / Patio', 'Fast Delivery Friendly'],
    minBudgetPerPerson: 14,
    standardBudgetPerPerson: 21,
    ecosystems: ['shared', 'squad-dine', 'squad-order']
  },
  {
    id: 'concept-wholesome-soups-wraps',
    title: 'Warm Broth Soups, Artisan Wraps & Bento Kitchen',
    cuisine: 'Mediterranean',
    category: 'Soups & Comfort Food',
    dietaryTags: ['Allergy-Conscious', 'Light & Balanced', 'Vegan Friendly'],
    supportedDietaryStyles: ['omnivore', 'pescatarian', 'eggetarian', 'vegetarian', 'vegan'],
    supportedRestrictions: ['Halal', 'Gluten-Free', 'Dairy-Free', 'Egg-Free', 'Soy-Free', 'No Pork', 'No Beef'],
    coreAllergens: [],
    keyIngredients: [],
    ambienceTags: ['Quiet Conversation', 'Casual & Quick', 'Fast Delivery Friendly'],
    minBudgetPerPerson: 11,
    standardBudgetPerPerson: 16,
    ecosystems: ['shared', 'squad-dine', 'squad-order']
  }
] as const;
