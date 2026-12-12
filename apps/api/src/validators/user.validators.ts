import { z } from 'zod';
import {
  avatarUrlSchema,
  nullableBudgetSchema,
  stringArraySchema
} from './common.validators.js';

export const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(80, 'Full name must be at most 80 characters.'),
  avatarUrl: avatarUrlSchema,
  foodBudget: nullableBudgetSchema,
  dietaryPreferences: stringArraySchema.default([]),
  favouriteCuisines: stringArraySchema.default([]),
  foodRestrictions: stringArraySchema.default([])
});
