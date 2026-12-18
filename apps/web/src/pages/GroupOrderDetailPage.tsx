import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Calculator,
  CheckCircle2,
  Clock,
  CreditCard,
  Lock,
  Play,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  Truck,
  UserPlus,
  Users
} from 'lucide-react';
import { useParams } from 'react-router-dom';
import type { GroupDetailDto, GroupOrderDto } from '@squadchoice/shared';
import { OrderCostBreakdownCard } from '../components/order/OrderCostBreakdownCard';
import { OrderStatusBadge } from '../components/order/OrderStatusBadge';
import { useAuth } from '../context/AuthContext';
import { useActiveGroup } from '../context/GroupContext';
import { useToast } from '../context/ToastContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import { AlertBanner, Avatar, Badge, Button, Card, Container } from '../components/ui';
import './SquadOrderPages.css';

export function GroupOrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { user } = useAuth();
  const { setActiveGroupId } = useActiveGroup();
  const { notify } = useToast();

  const [order, setOrder] = useState<GroupOrderDto | null>(null);
  const [group, setGroup] = useState<GroupDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOrder = useCallback(
    async (signal?: AbortSignal) => {
      if (!orderId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.order.getOrder(orderId, signal);
        setOrder(res.order);
        setActiveGroupId(res.order.groupId);
        const groupRes = await apiClient.groups
          .getDetail(res.order.groupId, signal)
          .catch(() => null);
        if (groupRes) setGroup(groupRes.group);
      } catch (err) {
        if (signal?.aborted) return;
        setError(err instanceof ApiClientError ? err.message : 'Unable to load group order.');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [orderId, setActiveGroupId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadOrder(controller.signal);
    return () => controller.abort();
  }, [loadOrder]);

  const runAction = async (
    key: string,
    fn: () => Promise<{ order: GroupOrderDto }>,
    msg: string
  ) => {
    setBusyAction(key);
    try {
      const res = await fn();
      setOrder(res.order);
      notify(msg, 'success');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Action failed.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <section className="sc-order-page">
        <Container>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading group order details…</p>
          </Card>
        </Container>
      </section>
    );
  }

  if (error || !order) {
    return (
      <section className="sc-order-page">
        <Container narrow>
          <Button to="/order" variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to SquadOrder
          </Button>
          <div style={{ marginBlockStart: 'var(--space-4)' }}>
            <AlertBanner tone="error" title="Could not load group order">
              <p style={{ margin: '0 0 var(--space-3)' }}>{error ?? 'Group order not found.'}</p>
              {orderId ? (
                <Button type="button" variant="secondary" size="sm" onClick={() => void loadOrder()}>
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

  const isHost =
    group?.currentUserRole === 'HOST' || order.createdByUserId === user?.id;
  const isParticipant = order.participants.some((p) => p.userId === user?.id);
  const canEditCart = order.status === 'OPEN' && !order.isDeadlinePassed;

  return (
    <section className="sc-order-page" aria-labelledby="order-detail-heading">
      <Container>
        <div className="sc-order-top">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Button to="/order" variant="ghost" size="sm">
              <ArrowLeft size={16} aria-hidden="true" />
              All Group Orders
            </Button>
            <Button to={`/groups/${order.groupId}`} variant="ghost" size="sm">
              {order.groupName} Dashboard
            </Button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Button to={`/order/${order.id}/menu`} variant="secondary" size="sm">
              <ShoppingBag size={15} aria-hidden="true" />
              {canEditCart ? 'Browse Menu & Order' : 'View Menu'}
            </Button>
            <Button to={`/order/${order.id}/cart`} variant="secondary" size="sm">
              <ShoppingCart size={15} aria-hidden="true" />
              Shared Cart
            </Button>
            <Button to={`/order/${order.id}/checkout`} variant="secondary" size="sm">
              <Calculator size={15} aria-hidden="true" />
              Cost &amp; Checkout
            </Button>
            <Button to={`/order/${order.id}/tracking`} variant="secondary" size="sm">
              <Truck size={15} aria-hidden="true" />
              Tracking
            </Button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
          <Card elevated className="sc-order-hero">
            <div className="sc-order-hero__header">
              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                  <OrderStatusBadge status={order.status} />
                  <Badge tone="neutral">{order.groupName}</Badge>
                  <Badge tone={order.restaurant.isDemoData ? 'amber' : 'sage'}>
                    {order.restaurant.isDemoData ? 'Demo Venue' : 'Live Venue'}
                  </Badge>
                  <Badge tone="cobalt">{order.fulfillmentType}</Badge>
                  {order.diningPlanId ? (
                    <Badge tone="sage">From SquadDine Plan</Badge>
                  ) : null}
                </div>
                <h1 id="order-detail-heading" style={{ fontSize: 'var(--text-h2)', marginBlockStart: 'var(--space-3)' }}>
                  {order.title}
                </h1>
                <p style={{ margin: '0.25rem 0 0', color: 'var(--text-secondary)' }}>
                  Restaurant: <strong>{order.restaurant.name}</strong> ({order.restaurant.cuisine})
                </p>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                {!isParticipant && canEditCart ? (
                  <Button
                    type="button"
                    variant="primary"
                    disabled={busyAction === 'join'}
                    onClick={() =>
                      void runAction(
                        'join',
                        () => apiClient.order.joinOrder(order.id, order.maxIndividualBudget),
                        'You joined the group order!'
                      )
                    }
                  >
                    <UserPlus size={15} aria-hidden="true" />
                    {busyAction === 'join' ? 'Joining…' : 'Join Group Order'}
                  </Button>
                ) : null}

                {isHost && order.status === 'DRAFT' ? (
                  <Button
                    type="button"
                    variant="primary"
                    disabled={busyAction === 'open'}
                    onClick={() =>
                      void runAction(
                        'open',
                        () => apiClient.order.openOrder(order.id),
                        'Order opened for squad participation!'
                      )
                    }
                  >
                    <Play size={15} aria-hidden="true" />
                    Open Ordering
                  </Button>
                ) : null}

                {isHost && order.status === 'OPEN' ? (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busyAction === 'lock'}
                    onClick={() =>
                      void runAction(
                        'lock',
                        () => apiClient.order.lockOrder(order.id),
                        'Group order locked! No further cart edits allowed.'
                      )
                    }
                  >
                    <Lock size={15} aria-hidden="true" />
                    Lock Order Early
                  </Button>
                ) : null}

                {isHost && order.status === 'LOCKED' ? (
                  <Button
                    type="button"
                    variant="primary"
                    disabled={busyAction === 'place'}
                    onClick={() =>
                      void runAction(
                        'place',
                        () => apiClient.order.placeOrder(order.id),
                        'Consolidated order placed! Tracking started.'
                      )
                    }
                  >
                    <CheckCircle2 size={15} aria-hidden="true" />
                    Place Order
                  </Button>
                ) : null}

                {isHost && order.status === 'PLACED' ? (
                  <Button
                    type="button"
                    variant="primary"
                    disabled={busyAction === 'complete'}
                    onClick={() =>
                      void runAction(
                        'complete',
                        () => apiClient.order.completeOrder(order.id),
                        'Order marked completed!'
                      )
                    }
                  >
                    <CheckCircle2 size={15} aria-hidden="true" />
                    Mark Completed
                  </Button>
                ) : null}

                {order.status === 'PLACED' || order.status === 'COMPLETED' ? (
                  <Button
                    to={`/pay/orders/${order.id}`}
                    variant={isHost && order.status === 'PLACED' ? 'secondary' : 'primary'}
                    size="sm"
                  >
                    <CreditCard size={15} aria-hidden="true" />
                    Proceed to SquadPay
                  </Button>
                ) : null}

                {order.diningPlanId ? (
                  <Button
                    to={`/groups/${order.groupId}/dine/${order.diningPlanId}`}
                    variant="ghost"
                    size="sm"
                  >
                    View SquadDine Plan
                  </Button>
                ) : null}

                {isHost && ['DRAFT', 'OPEN', 'LOCKED'].includes(order.status) ? (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={busyAction === 'cancel'}
                    onClick={() =>
                      void runAction(
                        'cancel',
                        () => apiClient.order.cancelOrder(order.id),
                        'Group order cancelled.'
                      )
                    }
                  >
                    <Ban size={15} aria-hidden="true" />
                    Cancel Order
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="sc-restaurant-card__meta">
              <span className="sc-restaurant-card__meta-item">
                <Clock size={15} aria-hidden="true" />
                Deadline (Local): {new Date(order.orderDeadline).toLocaleString()}
                {order.isDeadlinePassed ? ' (Expired)' : ''}
              </span>
              <span className="sc-restaurant-card__meta-item">
                <Users size={15} aria-hidden="true" />
                {order.participants.length} participating members
              </span>
              {order.maxIndividualBudget !== null ? (
                <span>Max individual budget: ${order.maxIndividualBudget.toFixed(2)}</span>
              ) : null}
            </div>

            {order.deliveryAddress ? (
              <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                <strong>Delivery Address:</strong> {order.deliveryAddress}
              </p>
            ) : null}
            {order.instructions ? (
              <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                <strong>Instructions:</strong> {order.instructions}
              </p>
            ) : null}
          </Card>

          <div className="sc-order-grid-2">
            <Card elevated style={{ gap: 'var(--space-4)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0 }}>Participants &amp; Selections ({order.participants.length})</h2>
                <Button to={`/order/${order.id}/cart`} variant="ghost" size="sm">
                  Manage Cart
                </Button>
              </div>

              {order.participants.map((p) => (
                <div key={p.id} className="sc-order-participant">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                      <Avatar name={p.fullName} avatarUrl={p.avatarUrl} size="sm" />
                      <div>
                        <strong>{p.fullName}</strong>
                        <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          {p.items.length} {p.items.length === 1 ? 'item' : 'items'}
                        </span>
                      </div>
                    </div>
                    <strong>${p.individualSubtotal.toFixed(2)}</strong>
                  </div>

                  {p.items.length > 0 ? (
                    <ul style={{ margin: 0, paddingInlineStart: '1.1rem', fontSize: 'var(--text-sm)' }}>
                      {p.items.map((item) => (
                        <li key={item.id}>
                          {item.quantity}× {item.itemName} (${item.lineTotal.toFixed(2)})
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                      No items selected yet.
                    </span>
                  )}
                </div>
              ))}
            </Card>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
              <OrderCostBreakdownCard breakdown={order.costBreakdown} />

              <Card elevated style={{ gap: 'var(--space-3)' }}>
                <h2 style={{ margin: 0 }}>Order Status Timeline</h2>
                <ul className="sc-order-timeline">
                  {order.statusHistory.map((ev) => (
                    <li key={ev.id} className="sc-order-timeline__item">
                      <div>
                        <strong>
                          {ev.fromStatus ? `${ev.fromStatus} → ${ev.toStatus}` : ev.toStatus}
                        </strong>
                        <p style={{ margin: '0.2rem 0 0', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                          {ev.reason} • by {ev.changedByName} on{' '}
                          {new Date(ev.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
