import { z } from 'zod';

const budgetSchema = z
  .union([z.number(), z.string()])
  .transform((val, ctx) => {
    const num = typeof val === 'number' ? val : Number(val);
    if (!Number.isFinite(num) || num <= 0 || num > 100000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Max budget per person must be greater than 0 and up to 100,000.'
      });
      return z.NEVER;
    }
    return Math.round(num * 100) / 100;
  });

export const createGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Group name must be at least 2 characters.')
    .max(80, 'Group name must be at most 80 characters.'),
  description: z
    .string()
    .trim()
    .max(300, 'Description must be at most 300 characters.')
    .optional()
    .default(''),
  maxBudgetPerPerson: budgetSchema
});

export const updateGroupSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Group name must be at least 2 characters.')
      .max(80, 'Group name must be at most 80 characters.')
      .optional(),
    description: z
      .string()
      .trim()
      .max(300, 'Description must be at most 300 characters.')
      .optional(),
    maxBudgetPerPerson: budgetSchema.optional()
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.maxBudgetPerPerson !== undefined,
    {
      message: 'Provide at least one field to update.'
    }
  );

export const joinGroupSchema = z.object({
  code: z
    .string()
    .trim()
    .min(4, 'Invitation code is required.')
    .max(32, 'Invitation code is invalid.')
});

export const createInvitationSchema = z.object({
  maxUses: z
    .number()
    .int()
    .min(1, 'Max uses must be at least 1.')
    .max(500, 'Max uses cannot exceed 500.')
    .nullable()
    .optional(),
  expiresInDays: z
    .number()
    .int()
    .min(1, 'Expiration must be at least 1 day.')
    .max(90, 'Expiration cannot exceed 90 days.')
    .nullable()
    .optional()
});

export const uuidSchema = z.string().uuid('Invalid identifier format.');
