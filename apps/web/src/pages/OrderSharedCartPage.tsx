import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Calculator, Lock, Minus, Plus, RefreshCw, ShoppingBag, Trash2 } from 'lucide-react';
import { useParams } from 'react-router-dom';
import type { GroupDetailDto, GroupOrderDto } from '@squadchoice/shared';
import { OrderCostBreakdownCard } from '../components/order/OrderCostBreakdownCard';
import { OrderStatusBadge } from '../components/order/OrderStatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import { AlertBanner, Avatar, Badge, Button, Card, Container } from '../components/ui';
import './SquadOrderPages.css';

export function OrderSharedCartPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { user } = useAuth();
  const { notify } = useToast();

  const [order, setOrder] = useState<GroupOrderDto | null>(null);
  const [group, setGroup] = useState<GroupDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCart = useCallback(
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
        setError(err instanceof ApiClientError ? err.message : 'Unable to load shared cart.');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [orderId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadCart(controller.signal);
    return () => controller.abort();
  }, [loadCart]);

  const handleUpdateQty = async (cartItemId: string, quantity: number) => {
    if (!orderId) return;
    setBusyItemId(cartItemId);
    try {
      const res = await apiClient.order.updateCartItem(orderId, cartItemId, { quantity });
      setOrder(res.order);
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Unable to update item.', 'error');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleRemove = async (cartItemId: string) => {
    if (!orderId) return;
    setBusyItemId(cartItemId);
    try {
      const res = await apiClient.order.removeCartItem(orderId, cartItemId);
      setOrder(res.order);
      notify('Item removed from shared cart.', 'info');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Unable to remove item.', 'error');
    } finally {
      setBusyItemId(null);
    }
  };

  if (loading) {
    return (
      <section className="sc-order-page">
        <Container>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading shared group cart…</p>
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
            <AlertBanner tone="error" title="Could not load shared cart">
              <p style={{ margin: '0 0 var(--space-3)' }}>{error ?? 'Shared cart unavailable.'}</p>
              {orderId ? (
                <Button type="button" variant="secondary" size="sm" onClick={() => void loadCart()}>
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
  const canEditOrder = order.status === 'OPEN' && !order.isDeadlinePassed;

  return (
    <section className="sc-order-page" aria-labelledby="shared-cart-heading">
      <Container>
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
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <OrderStatusBadge status={order.status} />
            <Button to={`/order/${order.id}/menu`} variant="secondary" size="sm">
              <ShoppingBag size={15} aria-hidden="true" />
              Add More Items
            </Button>
            <Button to={`/order/${order.id}/checkout`} variant="primary" size="sm">
              <Calculator size={15} aria-hidden="true" />
              Review &amp; Checkout
            </Button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
          <Card elevated>
            <h1 id="shared-cart-heading" style={{ fontSize: 'var(--text-h2)', margin: 0 }}>
              Shared Group Cart — {order.restaurant.name}
            </h1>
            <p style={{ margin: '0.35rem 0 0', color: 'var(--text-secondary)' }}>
              Order deadline: {new Date(order.orderDeadline).toLocaleString()} • Group subtotal: $
              {order.costBreakdown.itemSubtotal.toFixed(2)}
            </p>
            {!canEditOrder ? (
              <div style={{ marginBlockStart: 'var(--space-3)' }}>
                <AlertBanner tone="warning" title="Cart Locked">
                  <Lock size={14} aria-hidden="true" style={{ marginInlineEnd: '0.35rem' }} />
                  {order.isDeadlinePassed
                    ? 'The deadline has passed. No further changes can be made.'
                    : `Order is ${order.status}. Selections are frozen.`}
                </AlertBanner>
              </div>
            ) : null}
          </Card>

          <div className="sc-order-grid-2">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              {order.participants.map((p) => {
                const canModifyMember = canEditOrder && (p.userId === user?.id || isHost);
                return (
                  <Card key={p.id} elevated style={{ gap: 'var(--space-3)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                        <Avatar name={p.fullName} avatarUrl={p.avatarUrl} size="sm" />
                        <div>
                          <strong>
                            {p.fullName} {p.userId === user?.id ? '(You)' : ''}
                          </strong>
                          <div style={{ display: 'flex', gap: 'var(--space-2)', marginBlockStart: '0.15rem' }}>
                            <Badge tone={p.role === 'HOST' ? 'coral' : 'cobalt'}>{p.role}</Badge>
                            {p.budgetUtilizationPercent !== null ? (
                              <Badge tone={p.isOverBudget ? 'coral' : 'sage'}>
                                {p.budgetUtilizationPercent}% of ${p.budgetLimit?.toFixed(2)} cap
                              </Badge>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      <strong style={{ fontSize: 'var(--text-lg)' }}>
                        ${p.individualSubtotal.toFixed(2)}
                      </strong>
                    </div>

                    {p.items.length === 0 ? (
                      <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                        No items added yet.
                      </p>
                    ) : (
                      p.items.map((item) => (
                        <div key={item.id} className="sc-order-cart-row">
                          <div>
                            <strong>{item.itemName}</strong>
                            <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                              ${item.unitPrice.toFixed(2)}
                              {item.customizationTotal > 0
                                ? ` + $${item.customizationTotal.toFixed(2)} options`
                                : ''}
                              {item.customizations.length > 0
                                ? ` (${item.customizations.map((c) => c.optionName).join(', ')})`
                                : ''}
                              {item.specialInstructions ? ` • "${item.specialInstructions}"` : ''}
                            </span>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                            <span style={{ fontWeight: 700 }}>${item.lineTotal.toFixed(2)}</span>
                            {canModifyMember ? (
                              <>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  disabled={busyItemId === item.id || item.quantity <= 1}
                                  onClick={() => void handleUpdateQty(item.id, item.quantity - 1)}
                                >
                                  <Minus size={13} aria-hidden="true" />
                                </Button>
                                <span>{item.quantity}</span>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  disabled={busyItemId === item.id}
                                  onClick={() => void handleUpdateQty(item.id, item.quantity + 1)}
                                >
                                  <Plus size={13} aria-hidden="true" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={busyItemId === item.id}
                                  aria-label={`Remove ${item.itemName}`}
                                  onClick={() => void handleRemove(item.id)}
                                >
                                  <Trash2 size={14} aria-hidden="true" />
                                </Button>
                              </>
                            ) : (
                              <Badge tone="neutral">Qty {item.quantity}</Badge>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </Card>
                );
              })}
            </div>

            <div>
              <OrderCostBreakdownCard breakdown={order.costBreakdown} />
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
