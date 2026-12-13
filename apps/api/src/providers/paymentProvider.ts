import crypto from 'node:crypto';
import type { PaymentMethodPlaceholder } from '@squadchoice/shared';

export interface SimulatedPaymentInput {
  sessionId: string;
  userId: string;
  amountCents: number;
  currency: 'USD';
  method: PaymentMethodPlaceholder;
  idempotencyKey: string;
  simulateOutcome: 'success' | 'failure';
  failureReason?: string;
}

export interface SimulatedPaymentResult {
  status: 'SUCCEEDED' | 'FAILED';
  transactionReference: string;
  failureReason: string | null;
  providerPayload: Record<string, unknown>;
}

export interface SimulatedRefundInput {
  sessionId: string;
  userId: string;
  amountCents: number;
  currency: 'USD';
  originalTransactionRef: string;
  reason: string;
}

export interface SimulatedRefundResult {
  status: 'COMPLETED' | 'FAILED';
  transactionReference: string;
  providerPayload: Record<string, unknown>;
}

/**
 * Modular payment provider abstraction prepared for future authorized gateways
 * (such as Stripe or Razorpay). Real payment execution is disabled in Part 6.
 */
export interface PaymentProvider {
  readonly providerId: string;
  readonly isSimulated: boolean;
  executePayment(input: SimulatedPaymentInput): Promise<SimulatedPaymentResult>;
  executeRefund(input: SimulatedRefundInput): Promise<SimulatedRefundResult>;
}

export class DemoSimulatedPaymentProvider implements PaymentProvider {
  public readonly providerId = 'demo-simulated-gateway';
  public readonly isSimulated = true;

  public async executePayment(
    input: SimulatedPaymentInput
  ): Promise<SimulatedPaymentResult> {
    const token = crypto.randomBytes(4).toString('hex').toUpperCase();
    const transactionReference = `SIM-PAY-${token}`;

    if (input.simulateOutcome === 'failure') {
      const reason =
        input.failureReason?.trim() ||
        'Simulated payment declined by demo gateway (no real funds involved).';
      return {
        status: 'FAILED',
        transactionReference,
        failureReason: reason,
        providerPayload: {
          mode: 'demo-simulated',
          methodPlaceholder: input.method,
          amountCents: input.amountCents,
          outcome: 'failure',
          notice: 'Simulated failure only; no real money charged.'
        }
      };
    }

    return {
      status: 'SUCCEEDED',
      transactionReference,
      failureReason: null,
      providerPayload: {
        mode: 'demo-simulated',
        methodPlaceholder: input.method,
        amountCents: input.amountCents,
        outcome: 'success',
        notice: 'Simulated checkout succeeded; no real money was charged or transferred.'
      }
    };
  }

  public async executeRefund(input: SimulatedRefundInput): Promise<SimulatedRefundResult> {
    const token = crypto.randomBytes(4).toString('hex').toUpperCase();
    return {
      status: 'COMPLETED',
      transactionReference: `SIM-REF-${token}`,
      providerPayload: {
        mode: 'demo-simulated',
        amountCents: input.amountCents,
        originalTransactionRef: input.originalTransactionRef,
        reason: input.reason,
        notice: 'Simulated refund recorded; no real bank or UPI transfer occurred.'
      }
    };
  }
}

export function createConfiguredPaymentProvider(): PaymentProvider {
  return new DemoSimulatedPaymentProvider();
}
