import { z } from 'zod';
import {
  avatarUrlSchema,
  nullableBudgetSchema,
  stringArraySchema
} from './common.validators.js';

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(80, 'Full name must be at most 80 characters.'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please enter a valid email address.')
    .max(254, 'Email address is too long.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128, 'Password must be at most 128 characters.')
    .refine((val) => /[A-Za-z]/.test(val) && /\d/.test(val), {
      message: 'Password must include at least one letter and one number.'
    }),
  avatarUrl: avatarUrlSchema,
  foodBudget: nullableBudgetSchema,
  dietaryPreferences: stringArraySchema.optional().default([]),
  favouriteCuisines: stringArraySchema.optional().default([]),
  foodRestrictions: stringArraySchema.optional().default([])
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.')
});
