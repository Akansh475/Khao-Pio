import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  RotateCcw,
  ShieldCheck
} from 'lucide-react';
import type {
  PaymentAttemptDto,
  PaymentMethodPlaceholder
} from '@squadchoice/shared';
import { ParticipantPaymentStatusBadge } from '../components/pay/PaymentStatusBadge';
import {
  SessionNavHeader,
  usePaymentSession
} from '../components/pay/SessionNavHeader';
import {
  createClientIdempotencyKey,
  formatCents
} from '../components/pay/payFormat';
import { AlertBanner, Button, Card, Container } from '../components/ui';
import { apiClient, ApiClientError } from '../services/apiClient';
import './SquadPayPages.css';

const METHOD_PLACEHOLDERS: ReadonlyArray<{
  value: PaymentMethodPlaceholder;
  label: string;
  description: string;
}> = [
  {
    value: 'DEMO_INSTANT_PAY',
    label: 'Demo Instant Pay Placeholder',
    description: 'Simulates an instant wallet authorization without credentials.'
  },
  {
    value: 'DEMO_UPI_SIMULATOR',
    label: 'Demo UPI Simulator',
    description: 'Simulates UPI confirmation status (no UPI ID or PIN collected).'
  },
  {
    value: 'DEMO_CARD_SIMULATOR',
    label: 'Demo Card Gateway Simulator',
    description: 'Simulates tokenized card checkout (never collects PAN or CVV).'
  }
];

export function PaymentCheckoutPage() {
  const { sessionId = '' } = useParams<{ sessionId: string }>();
  const { user, authStatus, session, setSession, loading, error, reload } =
    usePaymentSession(sessionId);

  const [method, setMethod] = useState<PaymentMethodPlaceholder>('DEMO_INSTANT_PAY');
  const [processing, setProcessing] = useState(false);
  const [lastAttempt, setLastAttempt] = useState<PaymentAttemptDto | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    createClientIdempotencyKey(sessionId, user?.id ?? 'member')
  );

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
  const canPay =
    session !== null &&
    myAllocation !== null &&
    myAllocation.outstandingCents > 0 &&
    ['ALLOCATED', 'AWAITING_PAYMENT', 'PARTIALLY_PAID'].includes(session.status);

  const runSimulation = async (simulateOutcome: 'success' | 'failure') => {
    if (!session || !user || !canPay || processing) return;
    setProcessing(true);
    setCheckoutError(null);
    setStatusMessage(null);
    try {
      const res = await apiClient.pay.simulateCheckout(session.id, {
        idempotencyKey,
        paymentMethodPlaceholder: method,
        simulateOutcome
      });
      setSession(res.session);
      setLastAttempt(res.attempt);
      if (res.attempt.status === 'SUCCEEDED') {
        setStatusMessage(
          `Simulated payment succeeded (Ref: ${res.attempt.transactionReference}). This is a simulated payment; no real money was charged or transferred.`
        );
      } else {
        setStatusMessage(
          `Simulated payment declined (${res.attempt.failureReason ?? 'Demo failure'}). Generate a retry key below to test retry.`
        );
      }
      setIdempotencyKey(createClientIdempotencyKey(session.id, user.id));
    } catch (err) {
      setCheckoutError(
        err instanceof ApiClientError
          ? err.message
          : 'Simulated checkout request failed.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleSubmitSuccess = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void runSimulation('success');
  };

  const myAttempts =
    session?.attempts.filter((a) => a.userId === user?.id) ?? [];

  return (
    <section className="sc-pay-page" aria-labelledby="pay-checkout-heading">
      <Container>
        {loading ? (
          <Card>
            <p className="sc-text-muted">Loading simulated checkout…</p>
          </Card>
        ) : error && !session ? (
          <AlertBanner tone="error" title="Could not load checkout">
            <p style={{ margin: '0 0 var(--space-3)' }}>{error}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
              <Button type="button" variant="secondary" size="sm" onClick={() => void reload()}>
                <RotateCcw size={14} aria-hidden="true" />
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
              activeTab="checkout"
              headingId="pay-checkout-heading"
              title="Simulated Member Checkout"
            />

            <div role="status" aria-live="polite">
              {checkoutError ? <AlertBanner tone="error">{checkoutError}</AlertBanner> : null}
              {statusMessage ? (
                <AlertBanner
                  tone={lastAttempt?.status === 'FAILED' ? 'warning' : 'success'}
                >
                  {statusMessage}
                </AlertBanner>
              ) : null}
            </div>

            <div className="sc-pay-grid-2">
              <Card elevated>
                <h2 style={{ marginBlockEnd: 'var(--space-3)' }}>Your Payment Obligation</h2>
                {myAllocation ? (
                  <>
                    <div className="sc-pay-summary-row">
                      <span>Member</span>
                      <strong>{myAllocation.fullName}</strong>
                    </div>
                    <div className="sc-pay-summary-row">
                      <span>Status</span>
                      <ParticipantPaymentStatusBadge status={myAllocation.paymentStatus} />
                    </div>
                    <div className="sc-pay-summary-row">
                      <span>Amount Owed (Server Snapshot)</span>
                      <strong>{formatCents(myAllocation.amountOwedCents)}</strong>
                    </div>
                    <div className="sc-pay-summary-row">
                      <span>Already Paid (Simulated)</span>
                      <strong>{formatCents(myAllocation.amountPaidCents)}</strong>
                    </div>
                    <div className="sc-pay-summary-row">
                      <span>Amount Due Now</span>
                      <strong style={{ fontSize: 'var(--text-lg)' }}>
                        {formatCents(myAllocation.outstandingCents)}
                      </strong>
                    </div>
                    <p
                      className="sc-text-muted"
                      style={{ marginBlockStart: 'var(--space-3)', fontSize: 'var(--text-sm)' }}
                    >
                      <ShieldCheck size={14} aria-hidden="true" /> Totals are computed
                      exclusively on the backend from immutable order snapshots. No card numbers,
                      CVVs, or PINs are collected.
                    </p>
                  </>
                ) : (
                  <p className="sc-text-muted">
                    You do not have a payment allocation in this session.
                  </p>
                )}
              </Card>

              <Card elevated>
                <h2 style={{ marginBlockEnd: 'var(--space-3)' }}>
                  Demo Checkout Simulator
                </h2>
                {canPay && myAllocation ? (
                  <form className="sc-pay-form" onSubmit={handleSubmitSuccess}>
                    <fieldset className="sc-pay-fieldset" disabled={processing}>
                      <legend>Select Demo Method Placeholder</legend>
                      {METHOD_PLACEHOLDERS.map((opt) => {
                        const active = method === opt.value;
                        return (
                          <label
                            key={opt.value}
                            className={`sc-pay-radio-card${active ? ' sc-pay-radio-card--active' : ''}`}
                          >
                            <input
                              type="radio"
                              name="paymentMethodPlaceholder"
                              value={opt.value}
                              checked={active}
                              onChange={() => setMethod(opt.value)}
                            />
                            <div>
                              <strong>{opt.label}</strong>
                              <div className="sc-text-muted" style={{ fontSize: 'var(--text-sm)' }}>
                                {opt.description}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </fieldset>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
                      <Button type="submit" variant="primary" disabled={processing}>
                        <CreditCard size={16} aria-hidden="true" />
                        {processing
                          ? 'Processing Simulation…'
                          : `Simulate Pay ${formatCents(myAllocation.outstandingCents)} (Demo)`}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={processing}
                        onClick={() => void runSimulation('failure')}
                      >
                        <AlertTriangle size={16} aria-hidden="true" />
                        Simulate Payment Failure
                      </Button>
                    </div>
                  </form>
                ) : myAllocation?.paymentStatus === 'PAID' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                    <AlertBanner tone="success" title="Settled in Demo Mode">
                      <CheckCircle2 size={15} aria-hidden="true" /> Your simulated share of{' '}
                      {formatCents(myAllocation.amountOwedCents)} has been recorded.
                    </AlertBanner>
                    <Button to={`/pay/sessions/${session.id}/history`} variant="secondary">
                      View Ledger &amp; Receipt History
                    </Button>
                  </div>
                ) : (
                  <p className="sc-text-muted">
                    No payable balance is currently open for your account in this session (
                    {myAllocation ? myAllocation.paymentStatus : 'no allocation'}).
                  </p>
                )}
              </Card>
            </div>

            {myAttempts.length > 0 ? (
              <Card>
                <div className="sc-pay-hero__header">
                  <h2 style={{ margin: 0 }}>Your Simulated Attempts ({myAttempts.length})</h2>
                  {myAllocation?.paymentStatus === 'FAILED' && canPay ? (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={processing}
                      onClick={() => void runSimulation('success')}
                    >
                      <RotateCcw size={14} aria-hidden="true" />
                      Retry Simulated Payment
                    </Button>
                  ) : null}
                </div>
                <ul className="sc-pay-timeline" style={{ marginBlockStart: 'var(--space-4)' }}>
                  {myAttempts.map((attempt) => (
                    <li key={attempt.id} className="sc-pay-timeline__item">
                      <div className="sc-pay-hero__header">
                        <strong>
                          {attempt.status} · {formatCents(attempt.amountCents)}
                        </strong>
                        <span className="sc-text-muted" style={{ fontSize: 'var(--text-xs)' }}>
                          {new Date(attempt.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="sc-text-muted" style={{ fontSize: 'var(--text-sm)' }}>
                        Ref: {attempt.transactionReference} · Method: {attempt.paymentMethodPlaceholder}{' '}
                        · Key: {attempt.idempotencyKey}
                        {attempt.failureReason ? ` · Reason: ${attempt.failureReason}` : ''}
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}
          </div>
        ) : null}
      </Container>
    </section>
  );
}
