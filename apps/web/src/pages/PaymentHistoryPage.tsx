import { useId } from 'react';
import { useParams } from 'react-router-dom';
import { Bell, BookOpenCheck, History, RefreshCw } from 'lucide-react';
import {
  SessionNavHeader,
  usePaymentSession
} from '../components/pay/SessionNavHeader';
import { formatCents } from '../components/pay/payFormat';
import { AlertBanner, Badge, Button, Card, Container } from '../components/ui';
import './SquadPayPages.css';

export function PaymentHistoryPage() {
  const { sessionId = '' } = useParams<{ sessionId: string }>();
  const { authStatus, session, loading, error, reload } = usePaymentSession(sessionId);
  const ledgerCaptionId = useId();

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

  return (
    <section className="sc-pay-page" aria-labelledby="pay-history-heading">
      <Container>
        {loading ? (
          <Card>
            <p className="sc-text-muted">Loading payment ledger and history…</p>
          </Card>
        ) : error && !session ? (
          <AlertBanner tone="error" title="Could not load ledger history">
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
              activeTab="history"
              headingId="pay-history-heading"
              title="Auditable Payment Ledger &amp; History"
            />

            <div className="sc-pay-kpi-grid">
              <Card>
                <span className="sc-text-muted">Collected (Demo)</span>
                <div className="sc-pay-kpi-val">
                  {formatCents(session.reconciliation.totalCollectedSimulatedCents)}
                </div>
              </Card>
              <Card>
                <span className="sc-text-muted">Refunded (Demo)</span>
                <div className="sc-pay-kpi-val">
                  {formatCents(session.reconciliation.totalRefundedSimulatedCents)}
                </div>
              </Card>
              <Card>
                <span className="sc-text-muted">Net Simulated</span>
                <div className="sc-pay-kpi-val">
                  {formatCents(session.reconciliation.netSimulatedCollectedCents)}
                </div>
              </Card>
              <Card>
                <span className="sc-text-muted">Outstanding</span>
                <div className="sc-pay-kpi-val">
                  {formatCents(session.reconciliation.totalOutstandingCents)}
                </div>
              </Card>
            </div>

            <Card>
              <h2 id={ledgerCaptionId} style={{ marginBlockEnd: 'var(--space-3)' }}>
                <BookOpenCheck size={18} aria-hidden="true" /> Append-Only Payment Ledger (
                {session.ledgerEntries.length} entries)
              </h2>
              <p className="sc-text-muted" style={{ marginBlockEnd: 'var(--space-3)' }}>
                Historical ledger records are never deleted or overwritten. Refunds and
                cancellations append compensating simulated entries.
              </p>
              <div
                tabIndex={0}
                role="region"
                aria-labelledby={ledgerCaptionId}
                className="sc-pay-table-wrap"
              >
                <table className="sc-pay-table">
                  <thead>
                    <tr>
                      <th scope="col">Event</th>
                      <th scope="col">Participant</th>
                      <th scope="col" className="sc-pay-num">
                        Amount
                      </th>
                      <th scope="col">Reference</th>
                      <th scope="col">Status</th>
                      <th scope="col">Notes</th>
                      <th scope="col">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {session.ledgerEntries.map((entry) => (
                      <tr key={entry.id}>
                        <th scope="row">{entry.eventType}</th>
                        <td data-label="Participant">{entry.userName}</td>
                        <td data-label="Amount" className="sc-pay-num">
                          {formatCents(entry.amountCents)}
                        </td>
                        <td data-label="Reference">{entry.transactionReference}</td>
                        <td data-label="Status">
                          <Badge tone="neutral">{entry.status}</Badge>
                        </td>
                        <td data-label="Notes">{entry.notes}</td>
                        <td data-label="Timestamp">
                          {new Date(entry.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <div className="sc-pay-grid-2">
              <Card>
                <h2 style={{ marginBlockEnd: 'var(--space-3)' }}>
                  <History size={18} aria-hidden="true" /> Simulated Payment Attempts (
                  {session.attempts.length})
                </h2>
                {session.attempts.length === 0 ? (
                  <p className="sc-text-muted">No simulated payment attempts recorded yet.</p>
                ) : (
                  <ul className="sc-pay-timeline">
                    {session.attempts.map((a) => (
                      <li key={a.id} className="sc-pay-timeline__item">
                        <div className="sc-pay-hero__header">
                          <strong>
                            {a.userName} · {a.status} ({formatCents(a.amountCents)})
                          </strong>
                          <span className="sc-text-muted" style={{ fontSize: 'var(--text-xs)' }}>
                            {new Date(a.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="sc-text-muted" style={{ fontSize: 'var(--text-sm)' }}>
                          Ref: {a.transactionReference} · {a.paymentMethodPlaceholder}
                          {a.failureReason ? ` · ${a.failureReason}` : ''}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card>
                <h2 style={{ marginBlockEnd: 'var(--space-3)' }}>
                  <RefreshCw size={18} aria-hidden="true" /> Simulated Refunds &amp; In-App
                  Reminders
                </h2>
                <h3 style={{ fontSize: 'var(--text-base)', marginBlockEnd: 'var(--space-2)' }}>
                  Refunds ({session.refunds.length})
                </h3>
                {session.refunds.length === 0 ? (
                  <p className="sc-text-muted" style={{ marginBlockEnd: 'var(--space-4)' }}>
                    No simulated refunds issued.
                  </p>
                ) : (
                  <ul className="sc-pay-timeline" style={{ marginBlockEnd: 'var(--space-4)' }}>
                    {session.refunds.map((r) => (
                      <li key={r.id} className="sc-pay-timeline__item">
                        <strong>
                          {r.userName} · {formatCents(r.amountCents)} ({r.status} Demo)
                        </strong>
                        <div className="sc-text-muted" style={{ fontSize: 'var(--text-sm)' }}>
                          Ref: {r.transactionReference} · {r.reason}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <h3 style={{ fontSize: 'var(--text-base)', marginBlockEnd: 'var(--space-2)' }}>
                  <Bell size={15} aria-hidden="true" /> In-App Reminders ({session.reminders.length})
                </h3>
                {session.reminders.length === 0 ? (
                  <p className="sc-text-muted">No reminders logged yet.</p>
                ) : (
                  <ul className="sc-pay-timeline">
                    {session.reminders.map((rem) => (
                      <li key={rem.id} className="sc-pay-timeline__item">
                        <strong>
                          To {rem.targetUserName} ({formatCents(rem.outstandingCents)} pending)
                        </strong>
                        <div className="sc-text-muted" style={{ fontSize: 'var(--text-sm)' }}>
                          &ldquo;{rem.message}&rdquo; · {rem.channel} ·{' '}
                          {new Date(rem.createdAt).toLocaleString()}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        ) : null}
      </Container>
    </section>
  );
}
