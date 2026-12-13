import type {
  ParticipantPaymentStatus,
  PaymentSessionStatus
} from '@squadchoice/shared';
import { Badge, type BadgeTone } from '../ui/Badge';

const SESSION_META: Record<PaymentSessionStatus, { label: string; tone: BadgeTone }> = {
  CREATED: { label: 'Created', tone: 'neutral' },
  ALLOCATED: { label: 'Allocated', tone: 'cobalt' },
  AWAITING_PAYMENT: { label: 'Awaiting Payment', tone: 'amber' },
  PARTIALLY_PAID: { label: 'Partially Paid', tone: 'amber' },
  PAID: { label: 'Paid (Simulated)', tone: 'sage' },
  PARTIALLY_REFUNDED: { label: 'Partially Refunded (Demo)', tone: 'cobalt' },
  REFUNDED: { label: 'Refunded (Demo)', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'coral' },
  EXPIRED: { label: 'Expired', tone: 'coral' },
  FAILED: { label: 'Failed', tone: 'coral' }
};

const PARTICIPANT_META: Record<
  ParticipantPaymentStatus,
  { label: string; tone: BadgeTone }
> = {
  NOT_REQUIRED: { label: 'Not Required', tone: 'neutral' },
  PENDING: { label: 'Pending', tone: 'amber' },
  PROCESSING: { label: 'Processing', tone: 'cobalt' },
  PAID: { label: 'Paid (Demo)', tone: 'sage' },
  FAILED: { label: 'Failed', tone: 'coral' },
  PARTIALLY_REFUNDED: { label: 'Partially Refunded', tone: 'cobalt' },
  REFUNDED: { label: 'Refunded', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'coral' }
};

export function PaymentSessionStatusBadge({ status }: { status: PaymentSessionStatus }) {
  const meta = SESSION_META[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function ParticipantPaymentStatusBadge({
  status
}: {
  status: ParticipantPaymentStatus;
}) {
  const meta = PARTICIPANT_META[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}
