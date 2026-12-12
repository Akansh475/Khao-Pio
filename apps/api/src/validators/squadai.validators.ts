import { z } from 'zod';
import { nullableBudgetSchema, stringArraySchema } from './common.validators.js';

export const dietaryStyleSchema = z.enum([
  'omnivore',
  'vegetarian',
  'vegan',
  'pescatarian',
  'eggetarian'
]);

export const ecosystemSchema = z.enum(['shared', 'squad-dine', 'squad-order']);

export const updateMemberPreferenceSchema = z.object({
  preferredCuisines: stringArraySchema.default([]),
  dietaryStyle: dietaryStyleSchema.default('omnivore'),
  dietaryRestrictions: stringArraySchema.default([]),
  foodAllergies: stringArraySchema.default([]),
  maxIndividualBudget: nullableBudgetSchema,
  preferredFoodCategories: stringArraySchema.default([]),
  dislikedIngredients: stringArraySchema.default([]),
  ambiencePreferences: stringArraySchema.default([]),
  additionalNotes: z
    .string()
    .trim()
    .max(400, 'Additional preferences must be at most 400 characters.')
    .default('')
});

export const generateRecommendationsSchema = z.object({
  ecosystem: ecosystemSchema.optional().default('shared'),
  maxResults: z.coerce.number().int().min(1).max(8).optional().default(5)
});
