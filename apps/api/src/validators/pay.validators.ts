import { z } from 'zod';

export const createPaymentSessionSchema = z.object({
  orderId: z.string().uuid('Provide a valid group order ID.'),
  splitStrategy: z.enum(['HOST_PAYS', 'EQUAL_SPLIT', 'ITEM_WISE']).default('EQUAL_SPLIT'),
  includeZeroItemParticipantsInEqualSplit: z.boolean().optional().default(true),
  expiresInMinutes: z.coerce.number().int().min(15).max(10080).optional().default(1440),
  openForCheckout: z.boolean().optional().default(true)
});

export const selectPaymentStrategySchema = z.object({
  splitStrategy: z.enum(['HOST_PAYS', 'EQUAL_SPLIT', 'ITEM_WISE']),
  includeZeroItemParticipantsInEqualSplit: z.boolean().optional().default(true),
  openForCheckout: z.boolean().optional().default(true)
});

export const simulateCheckoutSchema = z.object({
  paymentMethodPlaceholder: z
    .enum(['DEMO_INSTANT_PAY', 'DEMO_UPI_SIMULATOR', 'DEMO_CARD_SIMULATOR'])
    .default('DEMO_INSTANT_PAY'),
  simulateOutcome: z.enum(['success', 'failure']).default('success'),
  idempotencyKey: z
    .string()
    .trim()
    .min(4, 'Provide a valid idempotency key.')
    .max(120),
  failureReason: z.string().trim().max(240).optional()
});

export const createPaymentRefundSchema = z.object({
  targetUserId: z.string().uuid('Provide a valid participant user ID.'),
  amountCents: z.coerce.number().int().min(1).max(10000000).optional(),
  reason: z.string().trim().min(2, 'Provide a refund reason.').max(240),
  idempotencyKey: z.string().trim().min(4).max(120).optional()
});

export const cancelPaymentSessionSchema = z.object({
  reason: z.string().trim().max(240).optional().default('Cancelled by host')
});

export const createPaymentReminderSchema = z.object({
  targetUserId: z.string().uuid('Provide a valid participant user ID.'),
  message: z
    .string()
    .trim()
    .min(2, 'Reminder message must be at least 2 characters.')
    .max(240)
});
