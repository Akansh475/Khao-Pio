import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Bell, CheckCircle2, CreditCard, RefreshCw, ShieldAlert } from 'lucide-react';
import { AllocationTable } from '../components/pay/AllocationTable';
import { ParticipantPaymentStatusBadge } from '../components/pay/PaymentStatusBadge';
import {
  SessionNavHeader,
  usePaymentSession
} from '../components/pay/SessionNavHeader';
import { formatCents } from '../components/pay/payFormat';
import { AlertBanner, Badge, Button, Card, Container } from '../components/ui';
import { apiClient, ApiClientError } from '../services/apiClient';
import './SquadPayPages.css';

export function PaymentSessionHubPage() {
  const { sessionId = '' } = useParams<{ sessionId: string }>();
  const { user, authStatus, session, setSession, isHost, loading, error, reload } =
    usePaymentSession(sessionId);
  const [remindingUserId, setRemindingUserId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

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

  const handleSendReminder = async (targetUserId: string, fullName: string) => {
    if (!session || remindingUserId) return;
    setRemindingUserId(targetUserId);
    setActionErr(null);
    setActionMsg(null);
    try {
      await apiClient.pay.createReminder(session.id, {
        targetUserId,
        message: `Friendly in-app reminder: please complete your simulated split for "${session.orderSnapshot.orderTitle}".`
      });
      await reload();
      setActionMsg(`In-app reminder recorded for ${fullName} (no external SMS/email sent).`);
    } catch (err) {
      setActionErr(
        err instanceof ApiClientError ? err.message : 'Unable to create in-app reminder.'
      );
    } finally {
      setRemindingUserId(null);
    }
  };

  const handleSyncRefresh = async () => {
    if (!session) return;
    setActionErr(null);
    try {
      const res = await apiClient.pay.getSession(session.id);
      setSession(res.session);
    } catch (err) {
      setActionErr(
        err instanceof ApiClientError ? err.message : 'Unable to refresh session status.'
      );
    }
  };

  return (
    <section className="sc-pay-page" aria-labelledby="pay-hub-heading">
      <Container>
        {loading ? (
          <Card>
            <p className="sc-text-muted">Loading SquadPay session dashboard…</p>
          </Card>
        ) : error && !session ? (
          <AlertBanner tone="error" title="Could not load payment session">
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
              activeTab="hub"
              headingId="pay-hub-heading"
              title="Payment Session Dashboard"
            />

            {actionErr ? <AlertBanner tone="error">{actionErr}</AlertBanner> : null}
            {actionMsg ? <AlertBanner tone="success">{actionMsg}</AlertBanner> : null}

            <div className="sc-pay-kpi-grid">
              <Card>
                <span className="sc-text-muted">Total Order Snapshot</span>
                <div className="sc-pay-kpi-val">{formatCents(session.totalAmountCents)}</div>
              </Card>
              <Card>
                <span className="sc-text-muted">Simulated Collected</span>
                <div className="sc-pay-kpi-val">
                  {formatCents(session.reconciliation.totalCollectedSimulatedCents)}
                </div>
              </Card>
              <Card>
                <span className="sc-text-muted">Remaining Simulated</span>
                <div className="sc-pay-kpi-val">
                  {formatCents(session.reconciliation.totalOutstandingCents)}
                </div>
              </Card>
              <Card>
                <span className="sc-text-muted">Reconciliation</span>
                <div className="sc-pay-kpi-val">
                  {session.reconciliation.isAllocationReconciled ? 'Balanced' : 'Mismatch'}
                </div>
              </Card>
            </div>

            {myAllocation ? (
              <Card elevated>
                <div className="sc-pay-hero__header">
                  <div>
                    <h2 style={{ margin: 0 }}>Your Simulated Obligation</h2>
                    <p className="sc-text-muted" style={{ margin: '0.25rem 0 0' }}>
                      Status:{' '}
                      <ParticipantPaymentStatusBadge status={myAllocation.paymentStatus} /> ·
                      Items: {formatCents(myAllocation.itemSubtotalCents)} · Owed:{' '}
                      <strong>{formatCents(myAllocation.amountOwedCents)}</strong> · Remaining:{' '}
                      <strong>{formatCents(myAllocation.outstandingCents)}</strong>
                    </p>
                  </div>
                  {myAllocation.outstandingCents > 0 &&
                  ['ALLOCATED', 'AWAITING_PAYMENT', 'PARTIALLY_PAID'].includes(session.status) ? (
                    <Button to={`/pay/sessions/${session.id}/checkout`} variant="primary">
                      <CreditCard size={16} aria-hidden="true" />
                      Simulate Pay {formatCents(myAllocation.outstandingCents)}
                    </Button>
                  ) : myAllocation.paymentStatus === 'PAID' ? (
                    <Badge tone="sage">
                      <CheckCircle2 size={14} aria-hidden="true" /> Simulated Payment Complete
                    </Badge>
                  ) : null}
                </div>
              </Card>
            ) : null}

            <AllocationTable
              allocations={session.allocations}
              reconciliation={session.reconciliation}
              splitStrategy={session.splitStrategy}
              currentUserId={user?.id}
            />

            {isHost ? (
              <Card elevated>
                <div className="sc-pay-hero__header">
                  <div>
                    <h2 style={{ margin: 0 }}>Host Payment Controls &amp; In-App Reminders</h2>
                    <p className="sc-text-muted" style={{ margin: '0.25rem 0 0' }}>
                      Record in-app payment reminders for participants with remaining balances.
                      Reminders stay strictly inside SquadChoice (no external SMS/email is sent).
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleSyncRefresh}
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    Refresh Status
                  </Button>
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 'var(--space-3)',
                    marginBlockStart: 'var(--space-4)'
                  }}
                >
                  {session.allocations
                    .filter((a) => a.outstandingCents > 0)
                    .map((alloc) => (
                      <div key={alloc.id} className="sc-pay-summary-row">
                        <div>
                          <strong>{alloc.fullName}</strong>{' '}
                          <span className="sc-text-muted">
                            owes {formatCents(alloc.outstandingCents)}
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={remindingUserId === alloc.userId}
                          onClick={() => handleSendReminder(alloc.userId, alloc.fullName)}
                        >
                          <Bell size={14} aria-hidden="true" />
                          {remindingUserId === alloc.userId
                            ? 'Recording…'
                            : 'Send In-App Reminder'}
                        </Button>
                      </div>
                    ))}
                  {session.allocations.every((a) => a.outstandingCents <= 0) ? (
                    <p className="sc-text-muted" style={{ margin: 0 }}>
                      <ShieldAlert size={14} aria-hidden="true" /> No participants currently have
                      outstanding simulated obligations.
                    </p>
                  ) : null}
                </div>
              </Card>
            ) : null}
          </div>
        ) : null}
      </Container>
    </section>
  );
}
