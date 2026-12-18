import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, Layers, RefreshCw } from 'lucide-react';
import {
  PAYMENT_STRATEGY_OPTIONS,
  type PaymentSplitStrategy
} from '@squadchoice/shared';
import {
  SessionNavHeader,
  usePaymentSession
} from '../components/pay/SessionNavHeader';
import { AlertBanner, Button, Card, Container } from '../components/ui';
import { apiClient, ApiClientError } from '../services/apiClient';
import './SquadPayPages.css';

export function PaymentStrategyPage() {
  const { sessionId = '' } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { authStatus, session, setSession, isHost, loading, error, reload } =
    usePaymentSession(sessionId);

  const [selectedStrategy, setSelectedStrategy] =
    useState<PaymentSplitStrategy>('EQUAL_SPLIT');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (session) {
      setSelectedStrategy(session.splitStrategy);
    }
  }, [session]);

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

  const hasSucceededPayments =
    session?.attempts.some((a) => a.status === 'SUCCEEDED') === true;
  const strategyLocked =
    !session ||
    !['CREATED', 'ALLOCATED', 'AWAITING_PAYMENT'].includes(session.status) ||
    hasSucceededPayments;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!session || submitting || strategyLocked || !isHost) return;
    setSubmitting(true);
    setFormError(null);
    setSuccessMsg(null);
    try {
      const res = await apiClient.pay.selectStrategy(session.id, {
        splitStrategy: selectedStrategy,
        openForCheckout: true
      });
      setSession(res.session);
      setSuccessMsg(
        `Updated split strategy to ${selectedStrategy} (allocation v${res.session.allocationVersion}).`
      );
      navigate(`/pay/sessions/${session.id}/allocations`);
    } catch (err) {
      setFormError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to update split strategy.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="sc-pay-page" aria-labelledby="pay-strategy-heading">
      <Container>
        {loading ? (
          <Card>
            <p className="sc-text-muted">Loading split strategies…</p>
          </Card>
        ) : error && !session ? (
          <AlertBanner tone="error" title="Could not load split strategy">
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
              activeTab="split"
              headingId="pay-strategy-heading"
              title="Choose Payment Split Strategy"
            />

            {formError ? <AlertBanner tone="error">{formError}</AlertBanner> : null}
            {successMsg ? <AlertBanner tone="success">{successMsg}</AlertBanner> : null}
            {strategyLocked ? (
              <AlertBanner tone="warning" title="Split strategy locked">
                Strategy changes are locked once simulated payments succeed or the session moves to{' '}
                {session.status}. Refunds and ledger entries remain auditable.
              </AlertBanner>
            ) : null}
            {!isHost ? (
              <AlertBanner tone="warning" title="Host permission required">
                Only the group host can change the split strategy. You can review how each option
                works below.
              </AlertBanner>
            ) : null}

            <Card elevated>
              <form className="sc-pay-form" onSubmit={handleSubmit}>
                <fieldset className="sc-pay-fieldset" disabled={strategyLocked || !isHost}>
                  <legend>Available Split Strategies (Integer-Cent Exact Reconciliation)</legend>
                  {PAYMENT_STRATEGY_OPTIONS.map((opt) => {
                    const active = selectedStrategy === opt.value;
                    return (
                      <label
                        key={opt.value}
                        className={`sc-pay-radio-card${active ? ' sc-pay-radio-card--active' : ''}`}
                      >
                        <input
                          type="radio"
                          name="splitStrategy"
                          value={opt.value}
                          checked={active}
                          onChange={() => setSelectedStrategy(opt.value)}
                        />
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <strong>{opt.label}</strong>
                            {session.splitStrategy === opt.value ? (
                              <span className="sc-text-muted" style={{ fontSize: '0.78rem' }}>
                                (Current)
                              </span>
                            ) : null}
                          </div>
                          <p className="sc-text-muted" style={{ margin: '0.25rem 0 0', fontSize: 'var(--text-sm)' }}>
                            {opt.description}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </fieldset>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={submitting || strategyLocked || !isHost}
                  >
                    <Layers size={16} aria-hidden="true" />
                    {submitting ? 'Recalculating Allocations…' : 'Apply Strategy & Preview Split'}
                  </Button>
                  <Button to={`/pay/sessions/${session.id}/allocations`} variant="secondary">
                    <Check size={16} aria-hidden="true" />
                    View Current Allocations
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        ) : null}
      </Container>
    </section>
  );
}
