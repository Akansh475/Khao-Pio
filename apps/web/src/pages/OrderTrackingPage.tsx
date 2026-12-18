import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, CreditCard, FastForward, RefreshCw, Truck } from 'lucide-react';
import { useParams } from 'react-router-dom';
import type { GroupDetailDto, GroupOrderDto } from '@squadchoice/shared';
import { OrderStatusBadge } from '../components/order/OrderStatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import { AlertBanner, Badge, Button, Card, Container } from '../components/ui';
import './SquadOrderPages.css';

const DELIVERY_STAGES = [
  'ORDER_CONFIRMED',
  'PREPARING',
  'PACKED',
  'DISPATCHED',
  'OUT_FOR_DELIVERY',
  'DELIVERED'
] as const;

const PICKUP_STAGES = [
  'ORDER_CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'COMPLETED'
] as const;

export function OrderTrackingPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { user } = useAuth();
  const { notify } = useToast();

  const [order, setOrder] = useState<GroupOrderDto | null>(null);
  const [group, setGroup] = useState<GroupDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTracking = useCallback(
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
        setError(err instanceof ApiClientError ? err.message : 'Unable to load tracking.');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [orderId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadTracking(controller.signal);
    return () => controller.abort();
  }, [loadTracking]);

  const handleAdvanceDemo = async () => {
    if (!order) return;
    setBusy(true);
    try {
      const res = await apiClient.order.advanceTracking(order.id);
      setOrder(res.order);
      notify('Demo tracking stage updated.', 'success');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Unable to advance tracking.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <section className="sc-order-page">
        <Container narrow>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading order tracking…</p>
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
            <AlertBanner tone="error" title="Could not load order tracking">
              <p style={{ margin: '0 0 var(--space-3)' }}>{error ?? 'Tracking unavailable.'}</p>
              {orderId ? (
                <Button type="button" variant="secondary" size="sm" onClick={() => void loadTracking()}>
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
  const stages = order.fulfillmentType === 'PICKUP' ? PICKUP_STAGES : DELIVERY_STAGES;
  const reachedStages = new Set(order.trackingEvents.map((e) => e.stage));

  return (
    <section className="sc-order-page" aria-labelledby="tracking-heading">
      <Container narrow>
        <div className="sc-order-top">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Button to={`/order/${order.id}`} variant="ghost" size="sm">
              <ArrowLeft size={16} aria-hidden="true" />
              Back to {order.title}
            </Button>
            <Button to={`/groups/${order.groupId}`} variant="ghost" size="sm">
              {order.groupName}
            </Button>
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
            <OrderStatusBadge status={order.status} />
            <Badge tone="amber">Demo Tracking Flow</Badge>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          <Card elevated style={{ gap: 'var(--space-4)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-3)' }}>
              <div>
                <h1 id="tracking-heading" style={{ fontSize: 'var(--text-h2)', margin: 0 }}>
                  {order.fulfillmentType === 'PICKUP' ? 'Pickup' : 'Delivery'} Tracking —{' '}
                  {order.restaurant.name}
                </h1>
                <p style={{ margin: '0.25rem 0 0', color: 'var(--text-secondary)' }}>
                  Order: {order.title}
                </p>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                {order.status === 'PLACED' || order.status === 'COMPLETED' ? (
                  <Button to={`/pay/orders/${order.id}`} variant="secondary" size="sm">
                    <CreditCard size={15} aria-hidden="true" />
                    Proceed to SquadPay
                  </Button>
                ) : null}
                {isHost && order.status === 'PLACED' ? (
                  <Button type="button" variant="primary" disabled={busy} onClick={() => void handleAdvanceDemo()}>
                    <FastForward size={15} aria-hidden="true" />
                    {busy ? 'Updating…' : 'Advance Demo Tracking'}
                  </Button>
                ) : null}
              </div>
            </div>

            <AlertBanner tone="warning" title="Demonstration Tracking Only">
              No external delivery provider is connected. Tracking stages below are clearly labelled
              simulated steps and do not represent a live courier dispatch.
            </AlertBanner>

            <ul className="sc-order-timeline" aria-label="Order stage progress">
              {stages.map((stage) => {
                const reached = reachedStages.has(stage);
                const event = order.trackingEvents.find((e) => e.stage === stage);
                return (
                  <li
                    key={stage}
                    className={`sc-order-timeline__item ${reached ? 'sc-order-timeline__item--active' : ''}`}
                  >
                    <span aria-hidden="true" style={{ marginTop: '2px' }}>
                      {reached ? <CheckCircle2 size={18} /> : <Clock size={18} />}
                    </span>
                    <div>
                      <strong>{stage.replace(/_/g, ' ')}</strong>
                      {event ? (
                        <p style={{ margin: '0.2rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                          {event.description} • {new Date(event.occurredAt).toLocaleString()}
                        </p>
                      ) : (
                        <p style={{ margin: '0.2rem 0 0', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          Pending
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card elevated style={{ gap: 'var(--space-3)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <Truck size={18} aria-hidden="true" />
              <h2 style={{ margin: 0 }}>Status History</h2>
            </div>
            <ul className="sc-order-timeline">
              {order.statusHistory.map((h) => (
                <li key={h.id} className="sc-order-timeline__item">
                  <div>
                    <strong>
                      {h.fromStatus ? `${h.fromStatus} → ${h.toStatus}` : h.toStatus}
                    </strong>
                    <p style={{ margin: '0.2rem 0 0', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                      {h.reason} • {h.changedByName} • {new Date(h.createdAt).toLocaleString()}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </Container>
    </section>
  );
}
