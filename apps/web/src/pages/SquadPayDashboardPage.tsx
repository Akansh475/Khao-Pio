import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  History,
  Layers,
  Receipt,
  RefreshCw,
  Users
} from 'lucide-react';
import type { GroupOrderDto, PaymentSessionDto } from '@squadchoice/shared';
import { DemoPaymentBanner } from '../components/pay/DemoPaymentBanner';
import { PaymentSessionStatusBadge } from '../components/pay/PaymentStatusBadge';
import { formatCents, formatStrategyLabel } from '../components/pay/payFormat';
import { AlertBanner, Badge, Button, Card, Container } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useActiveGroup } from '../context/GroupContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import './SquadPayPages.css';

export function SquadPayDashboardPage() {
  const { user, status } = useAuth();
  const { activeGroup } = useActiveGroup();
  const [sessions, setSessions] = useState<PaymentSessionDto[]>([]);
  const [orders, setOrders] = useState<GroupOrderDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [payRes, orderRes] = await Promise.all([
        apiClient.pay.listMySessions(signal),
        apiClient.order.listMyOrders(signal)
      ]);
      setSessions(Array.isArray(payRes?.sessions) ? payRes.sessions : []);
      setOrders(Array.isArray(orderRes?.orders) ? orderRes.orders : []);
    } catch (err) {
      if (signal?.aborted) return;
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load SquadPay workspace.'
      );
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status !== 'authenticated') return;
    const controller = new AbortController();
    void loadWorkspace(controller.signal);
    return () => controller.abort();
  }, [status, loadWorkspace]);

  const activeSessions = sessions.filter(
    (s) =>
      !['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED', 'CANCELLED', 'EXPIRED'].includes(
        s.status
      )
  );
  const settledSessions = sessions.filter((s) =>
    ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED', 'CANCELLED', 'EXPIRED'].includes(s.status)
  );

  const activeOrderIds = new Set(
    sessions
      .filter((s) => !['CANCELLED', 'EXPIRED', 'REFUNDED'].includes(s.status))
      .map((s) => s.orderId)
  );
  const ordersReadyForPay = orders.filter(
    (o) =>
      ['PLACED', 'COMPLETED'].includes(o.status) &&
      !activeOrderIds.has(o.id) &&
      o.costBreakdown.finalEstimatedTotal > 0
  );

  const myOutstandingSessions = activeSessions.filter((s) => {
    const mine = s.allocations.find((a) => a.userId === user?.id);
    return mine ? mine.outstandingCents > 0 : false;
  });

  const myTotalOutstandingCents = myOutstandingSessions.reduce((sum, s) => {
    const mine = s.allocations.find((a) => a.userId === user?.id);
    return sum + (mine?.outstandingCents ?? 0);
  }, 0);

  const myCompletedSimulatedCents = sessions.reduce((sum, s) => {
    const mine = s.allocations.find((a) => a.userId === user?.id);
    return sum + (mine ? Math.max(0, mine.amountPaidCents - mine.amountRefundedCents) : 0);
  }, 0);

  return (
    <section className="sc-pay-page" aria-labelledby="squadpay-heading">
      <Container>
        <DemoPaymentBanner />

        <Card elevated className="sc-pay-hero">
          <div className="sc-pay-hero__header">
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                <Badge tone="cobalt">SquadPay • Part 6</Badge>
                <Badge tone="amber">Demo Simulation Mode</Badge>
                <Badge tone="sage">Ledger &amp; Split Engine</Badge>
              </div>
              <h1
                id="squadpay-heading"
                style={{ fontSize: 'var(--text-h2)', marginBlockStart: 'var(--space-3)' }}
              >
                Split group bills, verify every cent &amp; simulate checkout.
              </h1>
              <p
                style={{
                  color: 'var(--text-secondary)',
                  marginBlockStart: 'var(--space-2)',
                  maxInlineSize: '65ch'
                }}
              >
                Orchestrate Host Pays, Equal Split, or Item-wise Split on immutable SquadOrder
                snapshots with integer-cent reconciliation, an append-only ledger, simulated
                refunds, and in-app payment reminders.
              </p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
              {status === 'authenticated' && activeGroup ? (
                <Button to={`/groups/${activeGroup.id}`} variant="ghost" size="md">
                  {activeGroup.name} Dashboard
                </Button>
              ) : null}
              <Button to="/order" variant="secondary" size="md">
                View SquadOrder Orders
              </Button>
            </div>
          </div>
        </Card>

        {status !== 'authenticated' ? (
          <Card elevated style={{ gap: 'var(--space-4)' }}>
            <h2>Sign in to manage group payments</h2>
            <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
              View your group payment obligations, test split strategies, and inspect
              simulated ledger entries after signing in.
            </p>
            <div>
              <Button to="/login" variant="primary">
                Sign in to Continue
                <ArrowRight size={16} aria-hidden="true" />
              </Button>
            </div>
          </Card>
        ) : loading ? (
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading SquadPay sessions…</p>
          </Card>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
            {error ? (
              <AlertBanner tone="error" title="Could not load SquadPay workspace">
                <p style={{ margin: '0 0 var(--space-2)' }}>{error}</p>
                <Button type="button" variant="secondary" size="sm" onClick={() => void loadWorkspace()}>
                  <RefreshCw size={14} aria-hidden="true" />
                  Retry
                </Button>
              </AlertBanner>
            ) : null}

            <div className="sc-pay-kpi-grid" aria-label="SquadPay summary metrics">
              <Card>
                <span className="sc-text-muted">Active Sessions</span>
                <div className="sc-pay-kpi-val">{activeSessions.length}</div>
              </Card>
              <Card>
                <span className="sc-text-muted">Your Outstanding (Demo)</span>
                <div className="sc-pay-kpi-val">{formatCents(myTotalOutstandingCents)}</div>
              </Card>
              <Card>
                <span className="sc-text-muted">Your Net Simulated Paid</span>
                <div className="sc-pay-kpi-val">{formatCents(myCompletedSimulatedCents)}</div>
              </Card>
              <Card>
                <span className="sc-text-muted">Placed Orders Ready</span>
                <div className="sc-pay-kpi-val">{ordersReadyForPay.length}</div>
              </Card>
            </div>

            {myOutstandingSessions.length > 0 ? (
              <section aria-labelledby="outstanding-heading">
                <h2 id="outstanding-heading" style={{ marginBlockEnd: 'var(--space-4)' }}>
                  Your Outstanding Simulated Obligations ({myOutstandingSessions.length})
                </h2>
                <div className="sc-pay-grid-2">
                  {myOutstandingSessions.map((session) => {
                    const mine = session.allocations.find((a) => a.userId === user?.id);
                    return (
                      <Card key={session.id} elevated>
                        <div className="sc-pay-hero__header">
                          <div>
                            <h3 style={{ margin: 0 }}>{session.orderSnapshot.orderTitle}</h3>
                            <p className="sc-text-muted" style={{ margin: '0.25rem 0 0' }}>
                              {session.groupName} · {session.orderSnapshot.restaurantName}
                            </p>
                          </div>
                          <PaymentSessionStatusBadge status={session.status} />
                        </div>
                        <p style={{ margin: 'var(--space-3) 0' }}>
                          Your remaining simulated share:{' '}
                          <strong>{formatCents(mine?.outstandingCents ?? 0)}</strong> (
                          {formatStrategyLabel(session.splitStrategy)})
                        </p>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                          <Button
                            to={`/pay/sessions/${session.id}/checkout`}
                            variant="primary"
                            size="sm"
                          >
                            <CreditCard size={15} aria-hidden="true" />
                            Simulate Pay {formatCents(mine?.outstandingCents ?? 0)}
                          </Button>
                          <Button
                            to={`/pay/sessions/${session.id}/allocations`}
                            variant="secondary"
                            size="sm"
                          >
                            View Split
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {ordersReadyForPay.length > 0 ? (
              <section aria-labelledby="ready-orders-heading">
                <h2 id="ready-orders-heading" style={{ marginBlockEnd: 'var(--space-4)' }}>
                  Placed Group Orders Ready for SquadPay ({ordersReadyForPay.length})
                </h2>
                <div className="sc-pay-grid-2">
                  {ordersReadyForPay.map((order) => (
                    <Card key={order.id}>
                      <div className="sc-pay-hero__header">
                        <div>
                          <h3 style={{ margin: 0 }}>{order.title}</h3>
                          <p className="sc-text-muted" style={{ margin: '0.25rem 0 0' }}>
                            {order.groupName} · {order.restaurant.name}
                          </p>
                        </div>
                        <Badge tone="cobalt">{order.status}</Badge>
                      </div>
                      <p style={{ margin: 'var(--space-3) 0' }}>
                        Order Total:{' '}
                        <strong>${order.costBreakdown.finalEstimatedTotal.toFixed(2)}</strong> ·{' '}
                        {order.participants.length} participant(s)
                      </p>
                      <Button to={`/pay/orders/${order.id}`} variant="primary" size="sm">
                        <Receipt size={15} aria-hidden="true" />
                        Set Up SquadPay Session
                      </Button>
                    </Card>
                  ))}
                </div>
              </section>
            ) : null}

            <section aria-labelledby="active-sessions-heading">
              <h2 id="active-sessions-heading" style={{ marginBlockEnd: 'var(--space-4)' }}>
                Active Payment Sessions ({activeSessions.length})
              </h2>
              {activeSessions.length === 0 ? (
                <Card>
                  <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
                    No active SquadPay sessions yet. Place a group order in SquadOrder, then click
                    &ldquo;Proceed to SquadPay&rdquo; to split the bill.
                  </p>
                </Card>
              ) : (
                <div className="sc-pay-grid-2">
                  {activeSessions.map((session) => (
                    <SessionCard key={session.id} session={session} currentUserId={user?.id} />
                  ))}
                </div>
              )}
            </section>

            {settledSessions.length > 0 ? (
              <section aria-labelledby="settled-sessions-heading">
                <h2 id="settled-sessions-heading" style={{ marginBlockEnd: 'var(--space-4)' }}>
                  Completed &amp; Closed Sessions ({settledSessions.length})
                </h2>
                <div className="sc-pay-grid-2">
                  {settledSessions.map((session) => (
                    <SessionCard key={session.id} session={session} currentUserId={user?.id} />
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        )}
      </Container>
    </section>
  );
}

function SessionCard({
  session,
  currentUserId
}: {
  session: PaymentSessionDto;
  currentUserId?: string;
}) {
  const mine = session.allocations.find((a) => a.userId === currentUserId);
  return (
    <Card>
      <div className="sc-pay-hero__header">
        <div>
          <h3 style={{ margin: 0 }}>{session.orderSnapshot.orderTitle}</h3>
          <p className="sc-text-muted" style={{ margin: '0.25rem 0 0' }}>
            {session.groupName} · {session.orderSnapshot.restaurantName}
          </p>
        </div>
        <PaymentSessionStatusBadge status={session.status} />
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 'var(--space-3)',
          marginBlock: 'var(--space-3)',
          fontSize: 'var(--text-sm)'
        }}
      >
        <span>
          <Layers size={14} aria-hidden="true" /> {formatStrategyLabel(session.splitStrategy)} (v
          {session.allocationVersion})
        </span>
        <span>
          <Users size={14} aria-hidden="true" /> {session.reconciliation.paidParticipantsCount} paid ·{' '}
          {session.reconciliation.pendingParticipantsCount} pending
        </span>
        <span>
          <CheckCircle2 size={14} aria-hidden="true" /> Collected:{' '}
          {formatCents(session.reconciliation.netSimulatedCollectedCents)} /{' '}
          {formatCents(session.totalAmountCents)}
        </span>
        {session.expiresAt ? (
          <span>
            <Clock size={14} aria-hidden="true" /> Expires:{' '}
            {new Date(session.expiresAt).toLocaleString()}
          </span>
        ) : null}
      </div>

      {mine ? (
        <p className="sc-text-muted" style={{ margin: '0 0 var(--space-3)', fontSize: 'var(--text-sm)' }}>
          Your share: <strong>{formatCents(mine.amountOwedCents)}</strong> · Remaining:{' '}
          <strong>{formatCents(mine.outstandingCents)}</strong>
        </p>
      ) : null}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
        <Button to={`/pay/sessions/${session.id}`} variant="primary" size="sm">
          Open Dashboard
        </Button>
        <Button to={`/pay/sessions/${session.id}/allocations`} variant="secondary" size="sm">
          Allocations
        </Button>
        <Button to={`/pay/sessions/${session.id}/history`} variant="secondary" size="sm">
          <History size={14} aria-hidden="true" />
          Ledger
        </Button>
        <Button to={`/pay/sessions/${session.id}/refunds`} variant="secondary" size="sm">
          <RefreshCw size={14} aria-hidden="true" />
          Refunds
        </Button>
      </div>
    </Card>
  );
}
