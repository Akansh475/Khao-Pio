import { useId, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { Ban, RefreshCw } from 'lucide-react';
import {
  SessionNavHeader,
  usePaymentSession
} from '../components/pay/SessionNavHeader';
import { formatCents } from '../components/pay/payFormat';
import { AlertBanner, Badge, Button, Card, Container } from '../components/ui';
import { apiClient, ApiClientError } from '../services/apiClient';
import './SquadPayPages.css';

export function PaymentRefundsPage() {
  const { sessionId = '' } = useParams<{ sessionId: string }>();
  const { authStatus, session, setSession, isHost, loading, error, reload } =
    usePaymentSession(sessionId);

  const targetId = useId();
  const amountId = useId();
  const reasonId = useId();
  const cancelReasonId = useId();

  const [targetUserId, setTargetUserId] = useState('');
  const [amountUsd, setAmountUsd] = useState('');
  const [refundReason, setRefundReason] = useState('Host approved demo order adjustment');
  const [cancelReason, setCancelReason] = useState('Group order payment session cancelled');
  const [busy, setBusy] = useState(false);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const refundableAllocations =
    session?.allocations.filter((a) => a.amountPaidCents - a.amountRefundedCents > 0) ?? [];
  const effectiveTargetUserId = refundableAllocations.some(
    (a) => a.userId === targetUserId
  )
    ? targetUserId
    : (refundableAllocations[0]?.userId ?? '');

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

  const handleRefundSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!session || !isHost || !effectiveTargetUserId || busy) return;
    setBusy(true);
    setActionErr(null);
    setActionMsg(null);
    try {
      const parsedUsd = amountUsd.trim() ? Number(amountUsd.trim()) : undefined;
      const amountCents =
        parsedUsd !== undefined && Number.isFinite(parsedUsd) && parsedUsd > 0
          ? Math.round(parsedUsd * 100)
          : undefined;
      const res = await apiClient.pay.createRefund(session.id, {
        targetUserId: effectiveTargetUserId,
        amountCents,
        reason: refundReason.trim()
      });
      setSession(res.session);
      setAmountUsd('');
      setActionMsg(
        'Simulated refund recorded in the ledger. Remember: no real bank or UPI transfer occurs in demo mode.'
      );
    } catch (err) {
      setActionErr(
        err instanceof ApiClientError ? err.message : 'Unable to process simulated refund.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCancelSession = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!session || !isHost || busy) return;
    setBusy(true);
    setActionErr(null);
    setActionMsg(null);
    try {
      const res = await apiClient.pay.cancelSession(session.id, cancelReason.trim());
      setSession(res.session);
      setActionMsg(
        'Payment session cancelled. Any partially collected simulated amounts were automatically marked refunded in the ledger.'
      );
    } catch (err) {
      setActionErr(
        err instanceof ApiClientError ? err.message : 'Unable to cancel payment session.'
      );
    } finally {
      setBusy(false);
    }
  };

  const canCancel =
    session !== null &&
    !['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED', 'CANCELLED', 'EXPIRED'].includes(
      session.status
    );

  return (
    <section className="sc-pay-page" aria-labelledby="pay-refunds-heading">
      <Container>
        {loading ? (
          <Card>
            <p className="sc-text-muted">Loading refunds and cancellation controls…</p>
          </Card>
        ) : error && !session ? (
          <AlertBanner tone="error" title="Could not load refunds workspace">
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
              activeTab="refunds"
              headingId="pay-refunds-heading"
              title="Simulated Refunds &amp; Session Cancellation"
            />

            {actionErr ? <AlertBanner tone="error">{actionErr}</AlertBanner> : null}
            {actionMsg ? <AlertBanner tone="success">{actionMsg}</AlertBanner> : null}

            {!isHost ? (
              <AlertBanner tone="warning" title="Host permission required">
                Only the group host can initiate simulated refunds or cancel a payment session.
              </AlertBanner>
            ) : null}

            <div className="sc-pay-grid-2">
              <Card elevated>
                <h2 style={{ marginBlockEnd: 'var(--space-3)' }}>
                  <RefreshCw size={18} aria-hidden="true" /> Issue Simulated Refund
                </h2>
                {refundableAllocations.length === 0 ? (
                  <p className="sc-text-muted">
                    No participants currently hold a refundable simulated payment balance.
                  </p>
                ) : (
                  <form className="sc-pay-form" onSubmit={handleRefundSubmit}>
                    <div className="sc-pay-field">
                      <label htmlFor={targetId}>Participant with simulated payment</label>
                      <select
                        id={targetId}
                        name="targetUserId"
                        className="sc-pay-select"
                        value={effectiveTargetUserId}
                        disabled={!isHost || busy}
                        onChange={(e) => setTargetUserId(e.target.value)}
                      >
                        {refundableAllocations.map((alloc) => (
                          <option key={alloc.userId} value={alloc.userId}>
                            {alloc.fullName} — Refundable:{' '}
                            {formatCents(alloc.amountPaidCents - alloc.amountRefundedCents)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sc-pay-field">
                      <label htmlFor={amountId}>
                        Partial refund USD (optional — leave blank for full refund)
                      </label>
                      <input
                        id={amountId}
                        name="amountUsd"
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="Full refundable balance"
                        className="sc-pay-input"
                        value={amountUsd}
                        disabled={!isHost || busy}
                        onChange={(e) => setAmountUsd(e.target.value)}
                      />
                    </div>

                    <div className="sc-pay-field">
                      <label htmlFor={reasonId}>Refund reason</label>
                      <input
                        id={reasonId}
                        name="reason"
                        type="text"
                        required
                        minLength={2}
                        maxLength={240}
                        className="sc-pay-input"
                        value={refundReason}
                        disabled={!isHost || busy}
                        onChange={(e) => setRefundReason(e.target.value)}
                      />
                    </div>

                    <Button type="submit" variant="primary" disabled={!isHost || busy}>
                      <RefreshCw size={16} aria-hidden="true" />
                      {busy ? 'Processing Demo Refund…' : 'Record Simulated Refund'}
                    </Button>
                  </form>
                )}
              </Card>

              <Card>
                <h2 style={{ marginBlockEnd: 'var(--space-3)' }}>
                  <Ban size={18} aria-hidden="true" /> Cancel Payment Session
                </h2>
                <p className="sc-text-muted" style={{ marginBlockEnd: 'var(--space-3)' }}>
                  Cancel before payment or after partial payment. Any partially paid simulated
                  obligations will receive compensating simulated refund ledger entries.
                </p>
                {canCancel ? (
                  <form className="sc-pay-form" onSubmit={handleCancelSession}>
                    <div className="sc-pay-field">
                      <label htmlFor={cancelReasonId}>Cancellation reason</label>
                      <input
                        id={cancelReasonId}
                        name="cancelReason"
                        type="text"
                        maxLength={240}
                        className="sc-pay-input"
                        value={cancelReason}
                        disabled={!isHost || busy}
                        onChange={(e) => setCancelReason(e.target.value)}
                      />
                    </div>
                    <Button type="submit" variant="secondary" disabled={!isHost || busy}>
                      <Ban size={16} aria-hidden="true" />
                      {busy ? 'Cancelling Session…' : 'Cancel Payment Session'}
                    </Button>
                  </form>
                ) : (
                  <AlertBanner tone="warning">
                    This session is already in <strong>{session.status}</strong> state and cannot
                    be cancelled.
                  </AlertBanner>
                )}
              </Card>
            </div>

            <Card>
              <h2 style={{ marginBlockEnd: 'var(--space-3)' }}>
                Refund History ({session.refunds.length})
              </h2>
              {session.refunds.length === 0 ? (
                <p className="sc-text-muted">No simulated refunds have been issued yet.</p>
              ) : (
                <ul className="sc-pay-timeline">
                  {session.refunds.map((refund) => (
                    <li key={refund.id} className="sc-pay-timeline__item">
                      <div className="sc-pay-hero__header">
                        <div>
                          <strong>
                            {refund.userName} · {formatCents(refund.amountCents)}
                          </strong>{' '}
                          <Badge tone="cobalt">{refund.status} (Simulated)</Badge>
                        </div>
                        <span className="sc-text-muted" style={{ fontSize: 'var(--text-xs)' }}>
                          {new Date(refund.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="sc-text-muted" style={{ fontSize: 'var(--text-sm)' }}>
                        Ref: {refund.transactionReference} · Reason: {refund.reason}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        ) : null}
      </Container>
    </section>
  );
}
