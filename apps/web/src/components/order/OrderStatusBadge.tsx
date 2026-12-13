import type { GroupOrderStatus } from '@squadchoice/shared';
import { Badge, type BadgeTone } from '../ui/Badge';

const STATUS_META: Record<GroupOrderStatus, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  OPEN: { label: 'Open for Ordering', tone: 'sage' },
  LOCKED: { label: 'Locked', tone: 'amber' },
  PLACED: { label: 'Placed', tone: 'cobalt' },
  COMPLETED: { label: 'Completed', tone: 'sage' },
  CANCELLED: { label: 'Cancelled', tone: 'coral' }
};

export function OrderStatusBadge({ status }: { status: GroupOrderStatus }) {
  const meta = STATUS_META[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}
