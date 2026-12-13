import type {
  CreatePaymentReminderPayload,
  CreatePaymentRefundPayload,
  CreatePaymentSessionPayload,
  GroupOrderDto,
  PaymentAllocationDto,
  PaymentAttemptDto,
  PaymentLedgerEntryDto,
  PaymentReconciliationDto,
  PaymentReminderDto,
  PaymentSessionDto,
  SelectPaymentStrategyPayload,
  SimulateCheckoutPayload
} from '@squadchoice/shared';
import {
  buildPaymentOrderSnapshot,
  computePaymentAllocations
} from '../engine/paymentAllocation.js';
import {
  createConfiguredPaymentProvider,
  type PaymentProvider
} from '../providers/paymentProvider.js';
import type { DataStore } from '../repositories/index.js';
import { AppError } from '../utils/apiResponse.js';

export class SquadPayService {
  constructor(
    private readonly getStore: () => DataStore,
    private readonly paymentProvider: PaymentProvider = createConfiguredPaymentProvider()
  ) {}

  private async assertMembership(groupId: string, userId: string) {
    const store = this.getStore();
    const membership = await store.getMembership(groupId, userId);
    if (!membership) {
      throw new AppError(
        'You do not have access to this group.',
        403,
        'GROUP_ACCESS_DENIED'
      );
    }
    return membership;
  }

  private async assertHost(groupId: string, userId: string) {
    const membership = await this.assertMembership(groupId, userId);
    if (membership.role !== 'HOST') {
      throw new AppError(
        'Only the group host can manage payment sessions, split strategies, refunds, or reminders.',
        403,
        'HOST_PERMISSION_REQUIRED'
      );
    }
    return membership;
  }

  private async loadAuthorizedSession(sessionId: string, actorUserId: string) {
    const store = this.getStore();
    const session = await store.getPaymentSession(sessionId);
    if (!session) {
      throw new AppError('Payment session not found.', 404, 'PAYMENT_SESSION_NOT_FOUND');
    }
    const membership = await this.assertMembership(session.groupId, actorUserId);
    return { session, membership };
  }

  public async listSessionsForUser(actorUserId: string): Promise<PaymentSessionDto[]> {
    return this.getStore().listPaymentSessionsForUser(actorUserId);
  }

  public async listSessionsForGroup(
    groupId: string,
    actorUserId: string
  ): Promise<PaymentSessionDto[]> {
    await this.assertMembership(groupId, actorUserId);
    return this.getStore().listPaymentSessionsForGroup(groupId);
  }

  public async getSessionByOrderId(
    orderId: string,
    actorUserId: string
  ): Promise<{ order: GroupOrderDto; session: PaymentSessionDto | null }> {
    const store = this.getStore();
    const order = await store.getGroupOrder(orderId);
    if (!order) {
      throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
    }
    await this.assertMembership(order.groupId, actorUserId);
    const session = await store.getPaymentSessionByOrderId(orderId);
    return { order, session };
  }

  public async createSession(
    actorUserId: string,
    input: CreatePaymentSessionPayload
  ): Promise<PaymentSessionDto> {
    const store = this.getStore();
    const order = await store.getGroupOrder(input.orderId);
    if (!order) {
      throw new AppError('Group order not found.', 404, 'ORDER_NOT_FOUND');
    }
    await this.assertHost(order.groupId, actorUserId);

    if (!['PLACED', 'COMPLETED'].includes(order.status)) {
      throw new AppError(
        `A payment session can only be created once the order is PLACED or COMPLETED (current status: ${order.status}).`,
        409,
        'ORDER_NOT_READY_FOR_PAYMENT'
      );
    }

    const orderSnapshot = buildPaymentOrderSnapshot(order);
    if (orderSnapshot.participants.length === 0 || orderSnapshot.totalCents <= 0) {
      throw new AppError(
        'Cannot create a payment session for an order with zero total amount or no participants.',
        400,
        'EMPTY_ORDER_TOTAL'
      );
    }

    const strategy = input.splitStrategy ?? 'EQUAL_SPLIT';
    const hostUserId =
      orderSnapshot.participants.find((p) => p.role === 'HOST')?.userId ??
      order.createdByUserId;

    const computed = computePaymentAllocations({
      snapshot: orderSnapshot,
      hostUserId,
      strategy,
      allocationVersion: 1,
      includeZeroItemParticipantsInEqualSplit:
        input.includeZeroItemParticipantsInEqualSplit ?? true
    });

    if (!computed.isReconciled || computed.allocatedTotalCents !== orderSnapshot.totalCents) {
      throw new AppError(
        'Computed payment allocations failed strict total reconciliation.',
        500,
        'ALLOCATION_RECONCILIATION_FAILED'
      );
    }

    const expiresInMinutes = input.expiresInMinutes ?? 1440;
    const expiresAt = new Date(Date.now() + expiresInMinutes * 60_000).toISOString();

    return store.createPaymentSession({
      orderId: order.id,
      groupId: order.groupId,
      createdByUserId: actorUserId,
      splitStrategy: strategy,
      initialStatus: 'AWAITING_PAYMENT',
      providerId: this.paymentProvider.providerId,
      expiresAt,
      orderSnapshot,
      allocations: computed.allocations
    });
  }

  public async getSession(
    sessionId: string,
    actorUserId: string
  ): Promise<PaymentSessionDto> {
    const { session } = await this.loadAuthorizedSession(sessionId, actorUserId);
    return session;
  }

  public async getAllocations(
    sessionId: string,
    actorUserId: string
  ): Promise<{
    sessionId: string;
    splitStrategy: PaymentSessionDto['splitStrategy'];
    allocationVersion: number;
    totalAmountCents: number;
    allocations: PaymentAllocationDto[];
    myAllocation: PaymentAllocationDto | null;
    reconciliation: PaymentReconciliationDto;
  }> {
    const { session } = await this.loadAuthorizedSession(sessionId, actorUserId);
    return {
      sessionId: session.id,
      splitStrategy: session.splitStrategy,
      allocationVersion: session.allocationVersion,
      totalAmountCents: session.totalAmountCents,
      allocations: session.allocations,
      myAllocation: session.allocations.find((a) => a.userId === actorUserId) ?? null,
      reconciliation: session.reconciliation
    };
  }

  public async selectStrategy(
    sessionId: string,
    actorUserId: string,
    input: SelectPaymentStrategyPayload
  ): Promise<PaymentSessionDto> {
    const { session } = await this.loadAuthorizedSession(sessionId, actorUserId);
    await this.assertHost(session.groupId, actorUserId);

    const hostParticipant = session.orderSnapshot.participants.find(
      (p) => p.role === 'HOST'
    );
    const hostUserId = hostParticipant?.userId ?? session.createdByUserId;
    const nextVersion = session.allocationVersion + 1;

    const computed = computePaymentAllocations({
      snapshot: session.orderSnapshot,
      hostUserId,
      strategy: input.splitStrategy,
      allocationVersion: nextVersion,
      includeZeroItemParticipantsInEqualSplit:
        input.includeZeroItemParticipantsInEqualSplit ?? true
    });

    if (!computed.isReconciled || computed.allocatedTotalCents !== session.totalAmountCents) {
      throw new AppError(
        'Recomputed payment allocations failed strict total reconciliation.',
        500,
        'ALLOCATION_RECONCILIATION_FAILED'
      );
    }

    return this.getStore().applyPaymentStrategyAllocations({
      sessionId: session.id,
      actorUserId,
      splitStrategy: input.splitStrategy,
      openForCheckout: input.openForCheckout ?? true,
      allocations: computed.allocations
    });
  }

  public async simulateCheckout(
    sessionId: string,
    actorUserId: string,
    input: SimulateCheckoutPayload
  ): Promise<{
    session: PaymentSessionDto;
    attempt: PaymentAttemptDto;
    idempotentReplay: boolean;
  }> {
    const { session } = await this.loadAuthorizedSession(sessionId, actorUserId);
    const paymentMethodPlaceholder =
      input.paymentMethodPlaceholder ?? 'DEMO_INSTANT_PAY';
    const simulateOutcome = input.simulateOutcome ?? 'success';

    return this.getStore().recordPaymentAttempt({
      sessionId: session.id,
      userId: actorUserId,
      providerId: this.paymentProvider.providerId,
      paymentMethodPlaceholder,
      idempotencyKey: input.idempotencyKey,
      executeSimulation: (amountCents) =>
        this.paymentProvider.executePayment({
          sessionId: session.id,
          userId: actorUserId,
          amountCents,
          currency: 'USD',
          method: paymentMethodPlaceholder,
          idempotencyKey: input.idempotencyKey,
          simulateOutcome,
          failureReason: input.failureReason
        })
    });
  }

  public async refundAllocation(
    sessionId: string,
    actorUserId: string,
    input: CreatePaymentRefundPayload
  ): Promise<PaymentSessionDto> {
    const { session } = await this.loadAuthorizedSession(sessionId, actorUserId);
    await this.assertHost(session.groupId, actorUserId);

    const trimmedReason = input.reason.trim();
    if (trimmedReason.length < 2) {
      throw new AppError(
        'Provide a refund reason of at least 2 characters.',
        400,
        'INVALID_REFUND_REASON'
      );
    }

    return this.getStore().refundPaymentAllocation({
      sessionId: session.id,
      initiatedByUserId: actorUserId,
      targetUserId: input.targetUserId,
      amountCents: input.amountCents,
      reason: trimmedReason,
      idempotencyKey: input.idempotencyKey?.trim() || undefined,
      executeRefund: ({ amountCents, originalTransactionRef }) =>
        this.paymentProvider.executeRefund({
          sessionId: session.id,
          userId: input.targetUserId,
          amountCents,
          currency: 'USD',
          originalTransactionRef,
          reason: trimmedReason
        })
    });
  }

  public async cancelSession(
    sessionId: string,
    actorUserId: string,
    input: { reason?: string }
  ): Promise<PaymentSessionDto> {
    const { session } = await this.loadAuthorizedSession(sessionId, actorUserId);
    await this.assertHost(session.groupId, actorUserId);

    const reason = input.reason?.trim() || 'Cancelled by host';
    return this.getStore().cancelPaymentSession({
      sessionId: session.id,
      actorUserId,
      reason,
      executeRefund: ({ userId, amountCents, originalTransactionRef }) =>
        this.paymentProvider.executeRefund({
          sessionId: session.id,
          userId,
          amountCents,
          currency: 'USD',
          originalTransactionRef,
          reason
        })
    });
  }

  public async listReminders(
    sessionId: string,
    actorUserId: string
  ): Promise<{ reminders: PaymentReminderDto[]; reconciliation: PaymentReconciliationDto }> {
    const { session } = await this.loadAuthorizedSession(sessionId, actorUserId);
    return {
      reminders: session.reminders,
      reconciliation: session.reconciliation
    };
  }

  public async createReminder(
    sessionId: string,
    actorUserId: string,
    input: CreatePaymentReminderPayload
  ): Promise<PaymentReminderDto> {
    const { session } = await this.loadAuthorizedSession(sessionId, actorUserId);
    await this.assertHost(session.groupId, actorUserId);

    return this.getStore().createPaymentReminder({
      sessionId: session.id,
      sentByUserId: actorUserId,
      targetUserId: input.targetUserId,
      message:
        input.message?.trim() ||
        'Friendly reminder to complete your simulated group order split in SquadPay.'
    });
  }

  public async getLedger(
    sessionId: string,
    actorUserId: string
  ): Promise<{
    sessionId: string;
    currency: 'USD';
    isSimulated: true;
    ledgerEntries: PaymentLedgerEntryDto[];
    reconciliation: PaymentReconciliationDto;
  }> {
    const { session } = await this.loadAuthorizedSession(sessionId, actorUserId);
    return {
      sessionId: session.id,
      currency: 'USD',
      isSimulated: true,
      ledgerEntries: session.ledgerEntries,
      reconciliation: session.reconciliation
    };
  }
}
