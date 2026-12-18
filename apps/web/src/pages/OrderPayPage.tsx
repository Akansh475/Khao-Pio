import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Receipt, RefreshCw } from 'lucide-react';
import {
  PAYMENT_STRATEGY_OPTIONS,
  type GroupOrderDto,
  type PaymentSessionDto,
  type PaymentSplitStrategy
} from '@squadchoice/shared';
import { DemoPaymentBanner } from '../components/pay/DemoPaymentBanner';
import { PaymentSessionStatusBadge } from '../components/pay/PaymentStatusBadge';
import { formatStrategyLabel } from '../components/pay/payFormat';
import { AlertBanner, Badge, Button, Card, Container } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useActiveGroup } from '../context/GroupContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import './SquadPayPages.css';

export function OrderPayPage() {
  const { orderId = '' } = useParams<{ orderId: string }>();
  const { user, status } = useAuth();
  const { setActiveGroupId } = useActiveGroup();
  const navigate = useNavigate();
  const expiryId = useId();

  const [order, setOrder] = useState<GroupOrderDto | null>(null);
  const [session, setSession] = useState<PaymentSessionDto | null>(null);
  const [myGroupRole, setMyGroupRole] = useState<'HOST' | 'MEMBER' | null>(null);
  const [strategy, setStrategy] = useState<PaymentSplitStrategy>('EQUAL_SPLIT');
  const [expiresInMinutes, setExpiresInMinutes] = useState(1440);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOrderPay = useCallback(
    async (signal?: AbortSignal) => {
      if (!orderId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.pay.getOrderPayment(orderId, signal);
        setOrder(res.order);
        setSession(res.session);
        setActiveGroupId(res.order.groupId);
        const groupRes = await apiClient.groups
          .getDetail(res.order.groupId, signal)
          .catch(() => null);
        if (groupRes) setMyGroupRole(groupRes.group.currentUserRole);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : 'Unable to load order payment details.'
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [orderId, setActiveGroupId]
  );

  useEffect(() => {
    if (status !== 'authenticated') return;
    const controller = new AbortController();
    void loadOrderPay(controller.signal);
    return () => controller.abort();
  }, [status, loadOrderPay]);

  const handleCreateSession = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!order || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiClient.pay.createSession({
        orderId: order.id,
        splitStrategy: strategy,
        expiresInMinutes
      });
      navigate(`/pay/sessions/${res.session.id}/allocations`);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to create payment session.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (status !== 'authenticated') {
    return (
      <section className="sc-pay-page">
        <Container>
          <DemoPaymentBanner />
          <Card>
            <h1>Sign in required</h1>
            <p className="sc-text-muted">Please sign in to access SquadPay for this group order.</p>
            <Button to="/login" variant="primary">
              Sign in
            </Button>
          </Card>
        </Container>
      </section>
    );
  }

  const isHost =
    myGroupRole === 'HOST' ||
    order?.participants.some((p) => p.userId === user?.id && p.role === 'HOST') === true;
  const hasActiveSession =
    session !== null && !['CANCELLED', 'EXPIRED', 'REFUNDED'].includes(session.status);
  const canCreateSession =
    order !== null &&
    ['PLACED', 'COMPLETED'].includes(order.status) &&
    order.costBreakdown.finalEstimatedTotal > 0 &&
    !hasActiveSession;

  return (
    <section className="sc-pay-page" aria-labelledby="order-pay-heading">
      <Container>
        <div className="sc-pay-top">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Button to="/pay" variant="secondary" size="sm">
              <ArrowLeft size={15} aria-hidden="true" />
              Back to SquadPay
            </Button>
            {order ? (
              <Button to={`/groups/${order.groupId}`} variant="ghost" size="sm">
                {order.groupName} Dashboard
              </Button>
            ) : null}
          </div>
          {order ? (
            <Button to={`/order/${order.id}`} variant="secondary" size="sm">
              Back to Group Order
            </Button>
          ) : null}
        </div>

        <DemoPaymentBanner />

        {loading ? (
          <Card>
            <p className="sc-text-muted">Loading order snapshot…</p>
          </Card>
        ) : error && !order ? (
          <AlertBanner tone="error" title="Could not load order payment details">
            <p style={{ margin: '0 0 var(--space-3)' }}>{error}</p>
            <Button type="button" variant="secondary" size="sm" onClick={() => void loadOrderPay()}>
              <RefreshCw size={14} aria-hidden="true" />
              Retry
            </Button>
          </AlertBanner>
        ) : order ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
            {error ? <AlertBanner tone="error">{error}</AlertBanner> : null}

            <Card elevated>
              <div className="sc-pay-hero__header">
                <div>
                  <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                    <Badge tone="cobalt">{order.groupName}</Badge>
                    <Badge tone="neutral">{order.status}</Badge>
                  </div>
                  <h1
                    id="order-pay-heading"
                    style={{ fontSize: 'var(--text-h2)', marginBlockStart: 'var(--space-2)' }}
                  >
                    SquadPay Setup: {order.title}
                  </h1>
                  <p className="sc-text-muted">
                    {order.restaurant.name} · {order.participants.length} participant(s)
                  </p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span className="sc-text-muted">Consolidated Order Total</span>
                  <div className="sc-pay-kpi-val">
                    ${order.costBreakdown.finalEstimatedTotal.toFixed(2)}
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(11rem, 1fr))',
                  gap: 'var(--space-3)',
                  marginBlockStart: 'var(--space-4)',
                  paddingBlockStart: 'var(--space-4)',
                  borderBlockStart: '1px solid var(--border-subtle)'
                }}
              >
                <div>
                  <span className="sc-text-muted">Items Subtotal</span>
                  <div><strong>${order.costBreakdown.itemSubtotal.toFixed(2)}</strong></div>
                </div>
                <div>
                  <span className="sc-text-muted">Estimated Tax</span>
                  <div><strong>${order.costBreakdown.estimatedTax.toFixed(2)}</strong></div>
                </div>
                <div>
                  <span className="sc-text-muted">Estimated Delivery</span>
                  <div><strong>${order.costBreakdown.estimatedDeliveryFee.toFixed(2)}</strong></div>
                </div>
                <div>
                  <span className="sc-text-muted">Packaging</span>
                  <div><strong>${order.costBreakdown.packagingFee.toFixed(2)}</strong></div>
                </div>
                <div>
                  <span className="sc-text-muted">Discount</span>
                  <div><strong>-${order.costBreakdown.discountAmount.toFixed(2)}</strong></div>
                </div>
              </div>
            </Card>

            {hasActiveSession && session ? (
              <Card elevated>
                <div className="sc-pay-hero__header">
                  <div>
                    <h2 style={{ margin: 0 }}>Active Payment Session Already Exists</h2>
                    <p className="sc-text-muted" style={{ margin: '0.25rem 0 0' }}>
                      Strategy: <strong>{formatStrategyLabel(session.splitStrategy)}</strong> (v
                      {session.allocationVersion})
                    </p>
                  </div>
                  <PaymentSessionStatusBadge status={session.status} />
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 'var(--space-3)',
                    marginBlockStart: 'var(--space-4)'
                  }}
                >
                  <Button to={`/pay/sessions/${session.id}`} variant="primary">
                    Open Session Dashboard
                    <ArrowRight size={16} aria-hidden="true" />
                  </Button>
                  <Button to={`/pay/sessions/${session.id}/allocations`} variant="secondary">
                    View Allocations
                  </Button>
                  <Button to={`/pay/sessions/${session.id}/checkout`} variant="secondary">
                    Simulated Checkout
                  </Button>
                </div>
              </Card>
            ) : !['PLACED', 'COMPLETED'].includes(order.status) ? (
              <AlertBanner tone="warning" title="Order not placed yet">
                A payment session can only be created once the host places the group order (current
                status: {order.status}). Return to the order page to lock and place it first.
              </AlertBanner>
            ) : order.costBreakdown.finalEstimatedTotal <= 0 ? (
              <AlertBanner tone="warning" title="Order total is $0.00">
                Add at least one item to the group cart before creating a SquadPay session.
              </AlertBanner>
            ) : !isHost ? (
              <Card>
                <h2>Waiting for Group Host</h2>
                <p className="sc-text-muted">
                  Only the group host can initiate a SquadPay session for this placed order. Check
                  back once the host selects a split strategy.
                </p>
              </Card>
            ) : canCreateSession ? (
              <Card elevated>
                <h2 style={{ marginBlockEnd: 'var(--space-3)' }}>
                  Create Payment Session from Immutable Order Snapshot
                </h2>
                <form className="sc-pay-form" onSubmit={handleCreateSession}>
                  <fieldset className="sc-pay-fieldset">
                    <legend>Select Split Strategy</legend>
                    {PAYMENT_STRATEGY_OPTIONS.map((opt) => {
                      const active = strategy === opt.value;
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
                            onChange={() => setStrategy(opt.value)}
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

                  <div className="sc-pay-field">
                    <label htmlFor={expiryId}>Session expiration window</label>
                    <select
                      id={expiryId}
                      name="expiresInMinutes"
                      className="sc-pay-select"
                      value={expiresInMinutes}
                      onChange={(e) => setExpiresInMinutes(Number(e.target.value))}
                    >
                      <option value={60}>1 hour</option>
                      <option value={360}>6 hours</option>
                      <option value={1440}>24 hours (Recommended)</option>
                      <option value={4320}>3 days</option>
                    </select>
                  </div>

                  <div>
                    <Button type="submit" variant="primary" disabled={submitting}>
                      <Receipt size={16} aria-hidden="true" />
                      {submitting
                        ? 'Creating Snapshot & Allocations…'
                        : `Create Payment Session ($${order.costBreakdown.finalEstimatedTotal.toFixed(2)} Demo)`}
                    </Button>
                  </div>
                </form>
              </Card>
            ) : null}
          </div>
        ) : null}
      </Container>
    </section>
  );
}
