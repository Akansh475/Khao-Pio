import { useParams } from 'react-router-dom';
import { CreditCard, RefreshCw } from 'lucide-react';
import { AllocationTable } from '../components/pay/AllocationTable';
import {
  SessionNavHeader,
  usePaymentSession
} from '../components/pay/SessionNavHeader';
import { formatCents } from '../components/pay/payFormat';
import { AlertBanner, Button, Card, Container } from '../components/ui';
import './SquadPayPages.css';

export function PaymentAllocationsPage() {
  const { sessionId = '' } = useParams<{ sessionId: string }>();
  const { user, authStatus, session, loading, error, reload } = usePaymentSession(sessionId);

  if (authStatus !== 'authenticated') {
    return (
      <section className="sc-pay-page">
        <Container>
          <Card>
            <h1>Sign in required</h1>
            <Button to="/login" variant="primary">
              Sign in
            </Button>
          </Card>
        </Container>
      </section>
    );
  }

  const myAllocation = session?.allocations.find((a) => a.userId === user?.id) ?? null;

  return (
    <section className="sc-pay-page" aria-labelledby="pay-allocations-heading">
      <Container>
        {loading ? (
          <Card>
            <p className="sc-text-muted">Loading allocation breakdown…</p>
          </Card>
        ) : error && !session ? (
          <AlertBanner tone="error" title="Could not load allocations">
            <p style={{ margin: '0 0 var(--space-3)' }}>{error}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
              <Button type="button" variant="secondary" size="sm" onClick={() => void reload()}>
                <RefreshCw size={14} aria-hidden="true" />
                Retry
              </Button>
              <Button to="/pay" variant="ghost" size="sm">
                Back to SquadPay
              </Button>
            </div>
          </AlertBanner>
        ) : session ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
            <SessionNavHeader
              session={session}
              activeTab="allocations"
              headingId="pay-allocations-heading"
              title="Allocation Preview & Reconciliation"
            />

            <AllocationTable
              allocations={session.allocations}
              reconciliation={session.reconciliation}
              splitStrategy={session.splitStrategy}
              currentUserId={user?.id}
            />

            <div className="sc-pay-grid-2">
              <Card>
                <h2 style={{ marginBlockEnd: 'var(--space-3)' }}>
                  Immutable Order Snapshot Charges
                </h2>
                <div className="sc-pay-summary-row">
                  <span>Items Subtotal</span>
                  <strong>{formatCents(session.orderSnapshot.itemSubtotalCents)}</strong>
                </div>
                <div className="sc-pay-summary-row">
                  <span>Estimated Tax</span>
                  <strong>{formatCents(session.orderSnapshot.taxCents)}</strong>
                </div>
                <div className="sc-pay-summary-row">
                  <span>Estimated Delivery</span>
                  <strong>{formatCents(session.orderSnapshot.deliveryFeeCents)}</strong>
                </div>
                <div className="sc-pay-summary-row">
                  <span>Packaging</span>
                  <strong>{formatCents(session.orderSnapshot.packagingFeeCents)}</strong>
                </div>
                <div className="sc-pay-summary-row">
                  <span>Order Discount</span>
                  <strong>-{formatCents(session.orderSnapshot.discountCents)}</strong>
                </div>
                <div className="sc-pay-summary-row">
                  <span>Snapshot Total</span>
                  <strong>{formatCents(session.orderSnapshot.totalCents)}</strong>
                </div>
              </Card>

              <Card elevated>
                <h2 style={{ marginBlockEnd: 'var(--space-3)' }}>Your Allocation Summary</h2>
                {myAllocation ? (
                  <>
                    <div className="sc-pay-summary-row">
                      <span>Your Ordered Items</span>
                      <strong>{formatCents(myAllocation.itemSubtotalCents)}</strong>
                    </div>
                    <div className="sc-pay-summary-row">
                      <span>Tax + Shared Fees - Discount</span>
                      <strong>
                        {formatCents(
                          myAllocation.taxAllocationCents +
                            myAllocation.deliveryAllocationCents +
                            myAllocation.packagingAllocationCents -
                            myAllocation.discountAllocationCents
                        )}
                      </strong>
                    </div>
                    <div className="sc-pay-summary-row">
                      <span>Final Amount Owed</span>
                      <strong>{formatCents(myAllocation.amountOwedCents)}</strong>
                    </div>
                    <div className="sc-pay-summary-row">
                      <span>Remaining Obligation</span>
                      <strong>{formatCents(myAllocation.outstandingCents)}</strong>
                    </div>
                    {myAllocation.outstandingCents > 0 ? (
                      <div style={{ marginBlockStart: 'var(--space-4)' }}>
                        <Button
                          to={`/pay/sessions/${session.id}/checkout`}
                          variant="primary"
                        >
                          <CreditCard size={16} aria-hidden="true" />
                          Proceed to Simulated Checkout
                        </Button>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <p className="sc-text-muted">
                    You have no direct allocation line in this order snapshot.
                  </p>
                )}
              </Card>
            </div>
          </div>
        ) : null}
      </Container>
    </section>
  );
}
