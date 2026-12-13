import { z } from 'zod';
import { optionalNullableBudgetSchema } from './common.validators.js';

const dietaryStyleSchema = z.enum([
  'omnivore',
  'vegetarian',
  'vegan',
  'pescatarian',
  'eggetarian'
]);

const dateStringSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Dining date must use YYYY-MM-DD format.')
  .refine((val) => {
    const [year, month, day] = val.split('-').map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return (
      parsed.getUTCFullYear() === year &&
      parsed.getUTCMonth() === month - 1 &&
      parsed.getUTCDate() === day
    );
  }, 'Dining date must be a valid calendar date.');

const timeStringSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Preferred time must use 24-hour HH:MM format.');

export const restaurantSearchQuerySchema = z.object({
  query: z.string().trim().max(120).optional(),
  locationArea: z.string().trim().max(100).optional(),
  cuisine: z.string().trim().max(60).optional(),
  maxBudgetPerPerson: z.coerce.number().min(1).max(10000).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  maxDistanceKm: z.coerce.number().min(0.1).max(200).optional(),
  dietaryStyle: dietaryStyleSchema.optional(),
  vegetarianFriendlyOnly: z
    .union([z.boolean(), z.string()])
    .transform((val) => {
      if (typeof val === 'boolean') return val;
      return val.trim().toLowerCase() === 'true';
    })
    .optional(),
  requiredRestrictions: z
    .union([z.string(), z.array(z.string())])
    .transform((val) =>
      (Array.isArray(val) ? val : val.split(','))
        .map((s) => s.trim())
        .filter(Boolean)
    )
    .optional(),
  excludedAllergens: z
    .union([z.string(), z.array(z.string())])
    .transform((val) =>
      (Array.isArray(val) ? val : val.split(','))
        .map((s) => s.trim())
        .filter(Boolean)
    )
    .optional(),
  preferredTime: z.string().trim().max(16).optional(),
  partySize: z.coerce.number().int().min(1).max(100).optional()
});

export const createDiningPlanSchema = z.object({
  title: z.string().trim().min(2, 'Plan title must be at least 2 characters.').max(120),
  diningDate: dateStringSchema,
  preferredTime: timeStringSchema,
  locationArea: z.string().trim().min(2, 'Location or area is required.').max(120),
  partySize: z.coerce.number().int().min(1, 'Party size must be at least 1.').max(100),
  maxBudgetPerPerson: z.coerce
    .number()
    .min(1, 'Max budget per person must be at least $1.')
    .max(10000),
  maxDistanceKm: z.coerce
    .number()
    .min(0.5, 'Preferred travel distance must be at least 0.5 km.')
    .max(100),
  occasion: z.string().trim().max(120).optional().default(''),
  additionalRequirements: z.string().trim().max(600).optional().default('')
});

export const updateDiningPlanSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    diningDate: dateStringSchema.optional(),
    preferredTime: timeStringSchema.optional(),
    locationArea: z.string().trim().min(2).max(120).optional(),
    partySize: z.coerce.number().int().min(1).max(100).optional(),
    maxBudgetPerPerson: z.coerce.number().min(1).max(10000).optional(),
    maxDistanceKm: z.coerce.number().min(0.5).max(100).optional(),
    occasion: z.string().trim().max(120).optional(),
    additionalRequirements: z.string().trim().max(600).optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.'
  });

export const generateDiningShortlistSchema = z.object({
  cuisineFilter: z.string().trim().max(60).optional(),
  maxResults: z.coerce.number().int().min(2).max(8).optional().default(5)
});

export const startDiningVoteSchema = z.object({
  title: z.string().trim().min(3).max(140).optional(),
  description: z.string().trim().max(400).optional(),
  durationMinutes: z.coerce.number().int().min(1).max(10080).nullable().optional(),
  shortlistItemIds: z.array(z.string().uuid()).min(2).max(8).optional()
});

export const selectDiningWinnerSchema = z.object({
  shortlistItemId: z.string().uuid(),
  reason: z.string().trim().max(240).optional()
});

export const recordDiningHandoffSchema = z.object({
  action: z.enum(['external_link_opened', 'contact_copied']),
  notes: z.string().trim().max(300).optional().default('')
});

export const createOrderFromDiningPlanSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  fulfillmentType: z.enum(['DELIVERY', 'PICKUP']).optional(),
  deliveryAddress: z.string().trim().max(240).optional(),
  orderDeadline: z.string().trim().min(10).optional(),
  maxIndividualBudget: optionalNullableBudgetSchema,
  instructions: z.string().trim().max(600).optional()
});
