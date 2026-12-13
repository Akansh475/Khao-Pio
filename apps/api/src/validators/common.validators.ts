import { z } from 'zod';
import { AppError } from '../utils/apiResponse.js';

export function parseWithSchema<T extends z.ZodTypeAny>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
      if (!fieldErrors[key]) {
        fieldErrors[key] = [];
      }
      fieldErrors[key].push(issue.message);
    }

    const firstMessage = result.error.issues[0]?.message ?? 'Validation failed.';
    throw new AppError(firstMessage, 400, 'VALIDATION_ERROR', { fields: fieldErrors });
  }
  return result.data;
}

export const stringArraySchema = z
  .array(z.string().trim().min(1, 'Tag cannot be empty').max(48, 'Tag is too long'))
  .max(20, 'Maximum 20 entries allowed')
  .transform((items) => {
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const item of items) {
      const normalized = item.toLowerCase();
      if (!seen.has(normalized)) {
        seen.add(normalized);
        unique.push(item);
      }
    }
    return unique;
  });

export const avatarUrlSchema = z
  .string()
  .trim()
  .max(500, 'Avatar reference is too long')
  .refine(
    (value) =>
      value === '' ||
      value.startsWith('preset:') ||
      /^https?:\/\/.+/i.test(value),
    'Avatar must be a preset or an http(s) URL.'
  )
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional();

export const nullableBudgetSchema = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((val, ctx) => {
    if (val === undefined || val === null || val === '') return null;
    const num = typeof val === 'number' ? val : Number(val);
    if (!Number.isFinite(num) || num < 0 || num > 100000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Food budget must be a valid non-negative number up to 100,000.'
      });
      return z.NEVER;
    }
    return Math.round(num * 100) / 100;
  });

export const optionalNullableBudgetSchema = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((val, ctx) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    const num = typeof val === 'number' ? val : Number(val);
    if (!Number.isFinite(num) || num < 0 || num > 100000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Budget must be a valid non-negative number up to 100,000.'
      });
      return z.NEVER;
    }
    return Math.round(num * 100) / 100;
  });
