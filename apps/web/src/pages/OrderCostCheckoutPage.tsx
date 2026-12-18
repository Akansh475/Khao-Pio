import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Lock, RefreshCw, Truck } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import type { GroupDetailDto, GroupOrderDto } from '@squadchoice/shared';
import { OrderCostBreakdownCard } from '../components/order/OrderCostBreakdownCard';
import { OrderStatusBadge } from '../components/order/OrderStatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import { AlertBanner, Button, Card, Container } from '../components/ui';
import './SquadOrderPages.css';

export function OrderCostCheckoutPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [order, setOrder] = useState<GroupOrderDto | null>(null);
  const [group, setGroup] = useState<GroupDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCheckout = useCallback(
    async (signal?: AbortSignal) => {
      if (!orderId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.order.getOrder(orderId, signal);
        setOrder(res.order);
        const groupRes = await apiClient.groups
          .getDetail(res.order.groupId, signal)
          .catch(() => null);
        if (groupRes) setGroup(groupRes.group);
      } catch (err) {
        if (signal?.aborted) return;
        setError(err instanceof ApiClientError ? err.message : 'Unable to load cost summary.');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [orderId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadCheckout(controller.signal);
    return () => controller.abort();
  }, [loadCheckout]);

  const handleLock = async () => {
    if (!order) return;
    setBusy(true);
    try {
      const res = await apiClient.order.lockOrder(order.id);
      setOrder(res.order);
      notify('Order locked! Ready to place.', 'success');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Unable to lock order.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePlace = async () => {
    if (!order) return;
    setBusy(true);
    try {
      const res = await apiClient.order.placeOrder(order.id);
      setOrder(res.order);
      notify('Consolidated group order placed!', 'success');
      navigate(`/order/${order.id}/tracking`);
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Unable to place order.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <section className="sc-order-page">
        <Container narrow>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading order cost breakdown…</p>
          </Card>
        </Container>
      </section>
    );
  }

  if (error || !order) {
    return (
      <section className="sc-order-page">
        <Container narrow>
          <Button to={orderId ? `/order/${orderId}` : '/order'} variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back
          </Button>
          <div style={{ marginBlockStart: 'var(--space-4)' }}>
            <AlertBanner tone="error" title="Could not load cost summary">
              <p style={{ margin: '0 0 var(--space-3)' }}>{error ?? 'Order unavailable.'}</p>
              {orderId ? (
                <Button type="button" variant="secondary" size="sm" onClick={() => void loadCheckout()}>
                  <RefreshCw size={14} aria-hidden="true" />
                  Retry
                </Button>
              ) : null}
            </AlertBanner>
          </div>
        </Container>
      </section>
    );
  }

  const isHost = group?.currentUserRole === 'HOST' || order.createdByUserId === user?.id;

  return (
    <section className="sc-order-page" aria-labelledby="checkout-heading">
      <Container narrow>
        <div className="sc-order-top">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Button to={`/order/${order.id}/cart`} variant="ghost" size="sm">
              <ArrowLeft size={16} aria-hidden="true" />
              Back to Shared Cart
            </Button>
            <Button to={`/groups/${order.groupId}`} variant="ghost" size="sm">
              {order.groupName}
            </Button>
          </div>
          <OrderStatusBadge status={order.status} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          <Card elevated style={{ gap: 'var(--space-3)' }}>
            <h1 id="checkout-heading" style={{ fontSize: 'var(--text-h2)', margin: 0 }}>
              Consolidated Cost Review — {order.title}
            </h1>
            <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
              {order.restaurant.name} • {order.fulfillmentType}
              {order.deliveryAddress ? ` to ${order.deliveryAddress}` : ''}
            </p>
          </Card>

          <OrderCostBreakdownCard breakdown={order.costBreakdown} />

          <Card elevated style={{ gap: 'var(--space-3)' }}>
            <h2 style={{ margin: 0 }}>Member Subtotals</h2>
            {order.participants.map((p) => (
              <div
                key={p.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  paddingBlock: 'var(--space-2)',
                  borderBlockEnd: '1px dashed var(--border-subtle)'
                }}
              >
                <span>
                  {p.fullName} ({p.items.length} {p.items.length === 1 ? 'item' : 'items'})
                </span>
                <strong>${p.individualSubtotal.toFixed(2)}</strong>
              </div>
            ))}

            <AlertBanner tone="warning" title="No Payment Settlement in SquadOrder">
              SquadOrder coordinates the consolidated food order and cost breakdown only. Payment
              collection and splitting are handled in SquadPay (Part 6).
            </AlertBanner>

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
              {isHost && order.status === 'OPEN' ? (
                <Button type="button" variant="secondary" disabled={busy} onClick={() => void handleLock()}>
                  <Lock size={15} aria-hidden="true" />
                  Lock Order First
                </Button>
              ) : null}

              {isHost && order.status === 'LOCKED' ? (
                <Button
                  type="button"
                  variant="primary"
                  disabled={busy || order.costBreakdown.itemSubtotal <= 0}
                  onClick={() => void handlePlace()}
                >
                  <CheckCircle2 size={15} aria-hidden="true" />
                  Place Consolidated Order (Demo)
                </Button>
              ) : null}

              {order.status === 'PLACED' || order.status === 'COMPLETED' ? (
                <>
                  <Button to={`/pay/orders/${order.id}`} variant="secondary">
                    Proceed to SquadPay (Demo Split)
                  </Button>
                  <Button to={`/order/${order.id}/tracking`} variant="primary">
                    <Truck size={15} aria-hidden="true" />
                    Go to Delivery Tracking
                  </Button>
                </>
              ) : null}
            </div>
          </Card>
        </div>
      </Container>
    </section>
  );
}
