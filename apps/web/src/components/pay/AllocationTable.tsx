import { useId } from 'react';
import type {
  PaymentAllocationDto,
  PaymentReconciliationDto,
  PaymentSplitStrategy
} from '@squadchoice/shared';
import { PaymentSessionStatusBadge, ParticipantPaymentStatusBadge } from './PaymentStatusBadge';
import { formatCents, formatStrategyLabel } from './payFormat';
import './PayComponents.css';

interface AllocationTableProps {
  allocations: PaymentAllocationDto[];
  reconciliation: PaymentReconciliationDto;
  splitStrategy: PaymentSplitStrategy;
  currentUserId?: string;
  caption?: string;
}

export function AllocationTable({
  allocations,
  reconciliation,
  splitStrategy,
  currentUserId,
  caption
}: AllocationTableProps) {
  const captionId = useId();
  const title =
    caption ??
    `Participant Split Breakdown (${formatStrategyLabel(splitStrategy)})`;

  return (
    <div
      tabIndex={0}
      role="region"
      aria-labelledby={captionId}
      className="sc-pay-table-wrap"
    >
      <table className="sc-pay-table">
        <caption id={captionId}>
          {title} — Reconciliation:{' '}
          {reconciliation.isAllocationReconciled
            ? 'Exact match'
            : 'Mismatch detected'}{' '}
          ({formatCents(reconciliation.allocatedTotalCents)} /{' '}
          {formatCents(reconciliation.orderTotalCents)})
        </caption>
        <thead>
          <tr>
            <th scope="col">Participant</th>
            <th scope="col" className="sc-pay-num">
              Items
            </th>
            <th scope="col" className="sc-pay-num">
              Tax
            </th>
            <th scope="col" className="sc-pay-num">
              Shared Fees
            </th>
            <th scope="col" className="sc-pay-num">
              Discount
            </th>
            <th scope="col" className="sc-pay-num">
              Owed
            </th>
            <th scope="col" className="sc-pay-num">
              Paid (Demo)
            </th>
            <th scope="col" className="sc-pay-num">
              Remaining
            </th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {allocations.map((alloc) => {
            const sharedFees =
              alloc.deliveryAllocationCents + alloc.packagingAllocationCents;
            const isMe = alloc.userId === currentUserId;
            return (
              <tr key={alloc.id}>
                <th scope="row">
                  <div>
                    {alloc.fullName}
                    {isMe ? ' (You)' : ''}
                  </div>
                  <div className="sc-text-muted" style={{ fontWeight: 400, fontSize: '0.78rem' }}>
                    {alloc.role}
                    {alloc.lineItems.length > 0
                      ? ` · ${alloc.lineItems.map((i) => `${i.quantity}× ${i.itemName}`).join(', ')}`
                      : ' · No cart items'}
                  </div>
                </th>
                <td data-label="Items" className="sc-pay-num">
                  {formatCents(alloc.itemSubtotalCents)}
                </td>
                <td data-label="Tax" className="sc-pay-num">
                  {formatCents(alloc.taxAllocationCents)}
                </td>
                <td data-label="Shared Fees" className="sc-pay-num">
                  {formatCents(sharedFees)}
                </td>
                <td data-label="Discount" className="sc-pay-num">
                  -{formatCents(alloc.discountAllocationCents)}
                </td>
                <td data-label="Owed" className="sc-pay-num">
                  <strong>{formatCents(alloc.amountOwedCents)}</strong>
                </td>
                <td data-label="Paid (Demo)" className="sc-pay-num">
                  {formatCents(alloc.amountPaidCents)}
                </td>
                <td data-label="Remaining" className="sc-pay-num">
                  {formatCents(alloc.outstandingCents)}
                </td>
                <td data-label="Status">
                  <ParticipantPaymentStatusBadge status={alloc.paymentStatus} />
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Group Total</th>
            <td data-label="Items" className="sc-pay-num">
              {formatCents(allocations.reduce((s, a) => s + a.itemSubtotalCents, 0))}
            </td>
            <td data-label="Tax" className="sc-pay-num">
              {formatCents(allocations.reduce((s, a) => s + a.taxAllocationCents, 0))}
            </td>
            <td data-label="Shared Fees" className="sc-pay-num">
              {formatCents(
                allocations.reduce(
                  (s, a) => s + a.deliveryAllocationCents + a.packagingAllocationCents,
                  0
                )
              )}
            </td>
            <td data-label="Discount" className="sc-pay-num">
              -{formatCents(allocations.reduce((s, a) => s + a.discountAllocationCents, 0))}
            </td>
            <td data-label="Owed" className="sc-pay-num">
              {formatCents(reconciliation.allocatedTotalCents)}
            </td>
            <td data-label="Paid (Demo)" className="sc-pay-num">
              {formatCents(reconciliation.totalCollectedSimulatedCents)}
            </td>
            <td data-label="Remaining" className="sc-pay-num">
              {formatCents(reconciliation.totalOutstandingCents)}
            </td>
            <td data-label="Reconciliation">
              {reconciliation.isAllocationReconciled ? 'Balanced' : 'Check variance'}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export { PaymentSessionStatusBadge };
