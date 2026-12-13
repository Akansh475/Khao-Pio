import { z } from 'zod';
import {
  optionalNullableBudgetSchema,
  stringArraySchema
} from './common.validators.js';

export const dietaryStyleSchema = z.enum([
  'omnivore',
  'vegetarian',
  'vegan',
  'pescatarian',
  'eggetarian'
]);

export const ecosystemSchema = z.enum(['shared', 'squad-dine', 'squad-order']);

export const updateMemberPreferenceSchema = z.object({
  preferredCuisines: stringArraySchema.optional(),
  dietaryStyle: dietaryStyleSchema.optional(),
  dietaryRestrictions: stringArraySchema.optional(),
  foodAllergies: stringArraySchema.optional(),
  maxIndividualBudget: optionalNullableBudgetSchema,
  preferredFoodCategories: stringArraySchema.optional(),
  dislikedIngredients: stringArraySchema.optional(),
  ambiencePreferences: stringArraySchema.optional(),
  additionalNotes: z
    .string()
    .trim()
    .max(400, 'Additional preferences must be at most 400 characters.')
    .optional()
});

export const generateRecommendationsSchema = z.object({
  ecosystem: ecosystemSchema.optional().default('shared'),
  maxResults: z.coerce.number().int().min(1).max(8).optional().default(5)
});
