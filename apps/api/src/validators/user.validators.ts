import { z } from 'zod';
import {
  avatarUrlSchema,
  optionalNullableBudgetSchema,
  stringArraySchema
} from './common.validators.js';

export const updateProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(80, 'Full name must be at most 80 characters.')
      .optional(),
    avatarUrl: avatarUrlSchema,
    foodBudget: optionalNullableBudgetSchema,
    dietaryPreferences: stringArraySchema.optional(),
    favouriteCuisines: stringArraySchema.optional(),
    foodRestrictions: stringArraySchema.optional()
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'Provide at least one profile field to update.'
  });
