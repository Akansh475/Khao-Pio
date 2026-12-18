import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Compass,
  Plus,
  RefreshCw,
  ShoppingBag,
  Truck,
  Users
} from 'lucide-react';
import type { GroupOrderDto, GroupSummaryDto } from '@squadchoice/shared';
import { OrderStatusBadge } from '../components/order/OrderStatusBadge';
import { useAuth } from '../context/AuthContext';
import { useActiveGroup } from '../context/GroupContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import { AlertBanner, Badge, Button, Card, Container } from '../components/ui';
import './SquadOrderPages.css';

export function SquadOrderDashboardPage() {
  const { user, status } = useAuth();
  const { activeGroup } = useActiveGroup();
  const [groups, setGroups] = useState<GroupSummaryDto[]>([]);
  const [orders, setOrders] = useState<GroupOrderDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [groupRes, orderRes] = await Promise.all([
        apiClient.groups.list(signal),
        apiClient.order.listMyOrders(signal)
      ]);
      setGroups(Array.isArray(groupRes?.groups) ? groupRes.groups : []);
      setOrders(Array.isArray(orderRes?.orders) ? orderRes.orders : []);
    } catch (err) {
      if (signal?.aborted) return;
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load SquadOrder workspace.'
      );
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (status !== 'authenticated') return;
    const controller = new AbortController();
    void loadWorkspace(controller.signal);
    return () => controller.abort();
  }, [status, loadWorkspace]);

  const activeOrders = orders.filter(
    (o) => o.status !== 'COMPLETED' && o.status !== 'CANCELLED'
  );
  const pastOrders = orders.filter(
    (o) => o.status === 'COMPLETED' || o.status === 'CANCELLED'
  );
  const hasHostGroup = groups.some((g) => g.role === 'HOST');

  return (
    <section className="sc-order-page" aria-labelledby="squadorder-heading">
      <Container>
        <Card elevated className="sc-order-hero">
          <div className="sc-order-hero__header">
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                <Badge tone="amber">SquadOrder • Part 5</Badge>
                <Badge tone="sage">SquadAI Assisted</Badge>
              </div>
              <h1
                id="squadorder-heading"
                style={{ fontSize: 'var(--text-h2)', marginBlockStart: 'var(--space-3)' }}
              >
                Group food ordering, shared carts &amp; live order tracking.
              </h1>
              <p
                style={{
                  color: 'var(--text-secondary)',
                  marginBlockStart: 'var(--space-2)',
                  maxInlineSize: '65ch'
                }}
              >
                Coordinate one shared restaurant order with your squad: set a deadline, customize
                individual dishes within budget, lock the consolidated cart, review estimated
                charges, and track order progress.
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
              <Button to="/order/discover" variant="secondary" size="md">
                <Compass size={16} aria-hidden="true" />
                Browse Restaurants &amp; Menus
              </Button>
              {status === 'authenticated' && activeGroup ? (
                <Button to={`/groups/${activeGroup.id}`} variant="ghost" size="md">
                  {activeGroup.name} Dashboard
                </Button>
              ) : null}
              {status === 'authenticated' && hasHostGroup ? (
                <Button
                  to={
                    activeGroup?.role === 'HOST'
                      ? `/groups/${activeGroup.id}/order/new`
                      : '/order/new'
                  }
                  variant="primary"
                  size="md"
                >
                  <Plus size={16} aria-hidden="true" />
                  Create Group Order
                </Button>
              ) : null}
            </div>
          </div>
        </Card>

        {status !== 'authenticated' ? (
          <Card elevated style={{ gap: 'var(--space-4)' }}>
            <h2>Start ordering together</h2>
            <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
              Browse restaurants and menus right now, or sign in to create and join group food
              orders with your squad.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
              <Button to="/order/discover" variant="secondary">
                <Compass size={16} aria-hidden="true" />
                Discover Restaurants
              </Button>
              <Button to="/login" variant="primary">
                Sign in to Continue
                <ArrowRight size={16} aria-hidden="true" />
              </Button>
            </div>
          </Card>
        ) : loading ? (
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading your group orders…</p>
          </Card>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
            {error ? (
              <AlertBanner tone="error" title="Could not load SquadOrder workspace">
                <p style={{ margin: '0 0 var(--space-2)' }}>{error}</p>
                <Button type="button" variant="secondary" size="sm" onClick={() => void loadWorkspace()}>
                  <RefreshCw size={14} aria-hidden="true" />
                  Retry
                </Button>
              </AlertBanner>
            ) : null}

            <section aria-labelledby="active-orders-heading">
              <h2 id="active-orders-heading" style={{ marginBlockEnd: 'var(--space-4)' }}>
                Active Group Orders ({activeOrders.length})
              </h2>

              {activeOrders.length === 0 ? (
                <Card>
                  <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
                    No active group orders right now.{' '}
                    {hasHostGroup
                      ? 'Create a new group order to invite your squad to add items.'
                      : 'Ask a group host to start a group order, or create your own group first.'}
                  </p>
                </Card>
              ) : (
                <div className="sc-order-grid-2">
                  {activeOrders.map((order) => {
                    const isParticipant = order.participants.some(
                      (p) => p.userId === user?.id
                    );
                    return (
                      <Card key={order.id} elevated style={{ gap: 'var(--space-3)' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
                          <OrderStatusBadge status={order.status} />
                          <Badge tone="neutral">{order.groupName}</Badge>
                        </div>

                        <div>
                          <h3 style={{ margin: 0 }}>{order.title}</h3>
                          <p style={{ margin: '0.25rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                            {order.restaurant.name} • {order.fulfillmentType}
                          </p>
                        </div>

                        <div className="sc-restaurant-card__meta">
                          <span className="sc-restaurant-card__meta-item">
                            <Clock size={14} aria-hidden="true" />
                            Deadline: {new Date(order.orderDeadline).toLocaleString()}
                          </span>
                          <span className="sc-restaurant-card__meta-item">
                            <Users size={14} aria-hidden="true" />
                            {order.participants.length} participating{' '}
                            {isParticipant ? '(You joined)' : '(Not joined yet)'}
                          </span>
                          <span className="sc-restaurant-card__meta-item">
                            <ShoppingBag size={14} aria-hidden="true" />
                            Est. Total: ${order.costBreakdown.finalEstimatedTotal.toFixed(2)}
                          </span>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginTop: 'auto' }}>
                          <Button to={`/order/${order.id}`} variant="primary" size="sm">
                            Open Order
                          </Button>
                          {order.status === 'OPEN' && !order.isDeadlinePassed ? (
                            <Button to={`/order/${order.id}/menu`} variant="secondary" size="sm">
                              Browse Menu
                            </Button>
                          ) : null}
                          <Button to={`/order/${order.id}/cart`} variant="ghost" size="sm">
                            Shared Cart
                          </Button>
                          {order.status === 'PLACED' ? (
                            <Button to={`/order/${order.id}/tracking`} variant="secondary" size="sm">
                              <Truck size={14} aria-hidden="true" />
                              Tracking
                            </Button>
                          ) : null}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>

            <section aria-labelledby="past-orders-heading">
              <h2 id="past-orders-heading" style={{ marginBlockEnd: 'var(--space-4)' }}>
                Past &amp; Cancelled Orders ({pastOrders.length})
              </h2>

              {pastOrders.length === 0 ? (
                <Card>
                  <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
                    Completed and cancelled group orders will appear here.
                  </p>
                </Card>
              ) : (
                <div className="sc-order-grid-2">
                  {pastOrders.map((order) => (
                    <Card key={order.id} style={{ gap: 'var(--space-3)' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
                        <OrderStatusBadge status={order.status} />
                        <Badge tone="neutral">{order.groupName}</Badge>
                      </div>
                      <div>
                        <h3 style={{ margin: 0 }}>{order.title}</h3>
                        <p style={{ margin: '0.25rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                          {order.restaurant.name} • Final Est. $
                          {order.costBreakdown.finalEstimatedTotal.toFixed(2)}
                        </p>
                      </div>
                      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                        <Button to={`/order/${order.id}`} variant="secondary" size="sm">
                          View Summary
                        </Button>
                        <Button to={`/order/${order.id}/tracking`} variant="ghost" size="sm">
                          Timeline
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </Container>
    </section>
  );
}
