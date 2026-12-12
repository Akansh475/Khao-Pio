import { z } from 'zod';
import { ecosystemSchema } from './squadai.validators.js';

export const createVotingOptionSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Option title must be at least 2 characters.')
    .max(120, 'Option title must be at most 120 characters.'),
  description: z
    .string()
    .trim()
    .max(300, 'Option description must be at most 300 characters.')
    .optional()
    .default(''),
  recommendationResultId: z.string().uuid().nullable().optional()
});

export const createVotingSessionSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Voting title must be at least 3 characters.')
    .max(120, 'Voting title must be at most 120 characters.'),
  description: z
    .string()
    .trim()
    .max(300, 'Description must be at most 300 characters.')
    .optional()
    .default(''),
  ecosystem: ecosystemSchema.optional().default('shared'),
  durationMinutes: z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === null || val === '') return null;
      const num = typeof val === 'number' ? val : Number(val);
      if (!Number.isInteger(num) || num < 1 || num > 10080) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Duration must be between 1 minute and 7 days (10080 minutes).'
        });
        return z.NEVER;
      }
      return num;
    }),
  options: z
    .array(createVotingOptionSchema)
    .min(2, 'Provide at least 2 voting options.')
    .max(10, 'Maximum 10 voting options allowed.')
});

export const castVoteSchema = z.object({
  optionId: z.string().uuid('Invalid voting option ID.')
});
