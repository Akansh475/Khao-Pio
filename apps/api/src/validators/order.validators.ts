import { z } from 'zod';

const isoDatetimeSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Order deadline must be a valid date/time.');

export const createGroupOrderSchema = z.object({
  groupId: z.string().uuid('Select a valid group.'),
  restaurantId: z.string().trim().min(1, 'Select a restaurant.'),
  diningPlanId: z.string().uuid('Provide a valid dining plan ID.').nullable().optional(),
  title: z.string().trim().min(2, 'Order title must be at least 2 characters.').max(120),
  orderDeadline: isoDatetimeSchema,
  fulfillmentType: z.enum(['DELIVERY', 'PICKUP']).default('DELIVERY'),
  deliveryAddress: z.string().trim().max(240).optional().default(''),
  maxIndividualBudget: z.coerce.number().min(1).max(5000).nullable().optional().default(null),
  instructions: z.string().trim().max(500).optional().default(''),
  openImmediately: z.boolean().optional().default(true)
});

export const updateGroupOrderSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    orderDeadline: isoDatetimeSchema.optional(),
    fulfillmentType: z.enum(['DELIVERY', 'PICKUP']).optional(),
    deliveryAddress: z.string().trim().max(240).optional(),
    maxIndividualBudget: z.coerce.number().min(1).max(5000).nullable().optional(),
    instructions: z.string().trim().max(500).optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.'
  });

export const joinGroupOrderSchema = z.object({
  budgetLimit: z.coerce.number().min(1).max(5000).nullable().optional().default(null)
});

export const orderStatusReasonSchema = z.object({
  reason: z.string().trim().max(240).optional().default('')
});

export const menuSearchQuerySchema = z.object({
  query: z.string().trim().max(100).optional(),
  categoryId: z.string().trim().max(100).optional(),
  vegetarianOnly: z
    .union([z.boolean(), z.string()])
    .transform((v) => (typeof v === 'boolean' ? v : v.trim().toLowerCase() === 'true'))
    .optional(),
  veganOnly: z
    .union([z.boolean(), z.string()])
    .transform((v) => (typeof v === 'boolean' ? v : v.trim().toLowerCase() === 'true'))
    .optional(),
  maxPrice: z.coerce.number().min(0.5).max(5000).optional(),
  availableOnly: z
    .union([z.boolean(), z.string()])
    .transform((v) => (typeof v === 'boolean' ? v : v.trim().toLowerCase() === 'true'))
    .optional()
});

export const addOrderCartItemSchema = z.object({
  menuItemId: z.string().trim().min(1, 'Menu item ID is required.'),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1.').max(50),
  customizationIds: z.array(z.string().trim().min(1)).max(15).optional().default([]),
  specialInstructions: z.string().trim().max(240).optional().default('')
});

export const updateOrderCartItemSchema = z
  .object({
    quantity: z.coerce.number().int().min(1).max(50).optional(),
    customizationIds: z.array(z.string().trim().min(1)).max(15).optional(),
    specialInstructions: z.string().trim().max(240).optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.'
  });
