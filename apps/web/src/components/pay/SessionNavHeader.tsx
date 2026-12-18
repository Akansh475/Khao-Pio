import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { GroupRole, PaymentSessionDto } from '@squadchoice/shared';
import { Badge, Button, Card } from '../ui';
import { useAuth } from '../../context/AuthContext';
import { useActiveGroup } from '../../context/GroupContext';
import { apiClient, ApiClientError } from '../../services/apiClient';
import { DemoPaymentBanner } from './DemoPaymentBanner';
import { PaymentSessionStatusBadge } from './PaymentStatusBadge';
import { formatCents, formatStrategyLabel } from './payFormat';

export function usePaymentSession(sessionId: string) {
  const { user, status } = useAuth();
  const { setActiveGroupId } = useActiveGroup();
  const [session, setSession] = useState<PaymentSessionDto | null>(null);
  const [myRole, setMyRole] = useState<GroupRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(
    async (signal?: AbortSignal) => {
      if (!sessionId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.pay.getSession(sessionId, signal);
        setSession(res.session);
        setActiveGroupId(res.session.groupId);
        const groupRes = await apiClient.groups
          .getDetail(res.session.groupId, signal)
          .catch(() => null);
        if (groupRes) setMyRole(groupRes.group.currentUserRole);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : 'Unable to load payment session.'
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [sessionId, setActiveGroupId]
  );

  useEffect(() => {
    if (status !== 'authenticated') {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    void reload(controller.signal);
    return () => controller.abort();
  }, [status, reload]);

  const isHost =
    myRole === 'HOST' ||
    session?.orderSnapshot.participants.some(
      (p) => p.userId === user?.id && p.role === 'HOST'
    ) === true;

  return {
    user,
    authStatus: status,
    session,
    setSession,
    isHost,
    loading,
    error,
    setError,
    reload
  };
}

interface SessionNavHeaderProps {
  session: PaymentSessionDto;
  activeTab: 'hub' | 'split' | 'allocations' | 'checkout' | 'history' | 'refunds';
  headingId?: string;
  title: string;
}

export function SessionNavHeader({
  session,
  activeTab,
  headingId,
  title
}: SessionNavHeaderProps) {
  const tabs: Array<{
    key: SessionNavHeaderProps['activeTab'];
    label: string;
    to: string;
  }> = [
    { key: 'hub', label: 'Dashboard', to: `/pay/sessions/${session.id}` },
    { key: 'split', label: 'Split Strategy', to: `/pay/sessions/${session.id}/split` },
    { key: 'allocations', label: 'Allocations', to: `/pay/sessions/${session.id}/allocations` },
    { key: 'checkout', label: 'Checkout (Demo)', to: `/pay/sessions/${session.id}/checkout` },
    { key: 'history', label: 'Ledger & History', to: `/pay/sessions/${session.id}/history` },
    { key: 'refunds', label: 'Refunds & Cancel', to: `/pay/sessions/${session.id}/refunds` }
  ];

  return (
    <>
      <div className="sc-pay-top">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          <Button to="/pay" variant="secondary" size="sm">
            <ArrowLeft size={15} aria-hidden="true" />
            SquadPay Dashboard
          </Button>
          <Button to={`/groups/${session.groupId}`} variant="ghost" size="sm">
            {session.groupName} Dashboard
          </Button>
        </div>
        <Button to={`/order/${session.orderId}`} variant="secondary" size="sm">
          View Group Order
        </Button>
      </div>

      <DemoPaymentBanner providerId={session.providerId} />

      <Card elevated className="sc-pay-hero">
        <div className="sc-pay-hero__header">
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
              <Badge tone="cobalt">{session.groupName}</Badge>
              <Badge tone="neutral">
                {formatStrategyLabel(session.splitStrategy)} (v{session.allocationVersion})
              </Badge>
              <PaymentSessionStatusBadge status={session.status} />
            </div>
            <h1
              id={headingId}
              style={{ fontSize: 'var(--text-h2)', marginBlockStart: 'var(--space-2)' }}
            >
              {title}
            </h1>
            <p className="sc-text-muted" style={{ margin: 0 }}>
              {session.orderSnapshot.orderTitle} · {session.orderSnapshot.restaurantName} · Total{' '}
              <strong>{formatCents(session.totalAmountCents)}</strong>
            </p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span className="sc-text-muted">Collected (Demo)</span>
            <div className="sc-pay-kpi-val">
              {formatCents(session.reconciliation.netSimulatedCollectedCents)}
            </div>
            <span className="sc-text-muted" style={{ fontSize: 'var(--text-xs)' }}>
              Remaining: {formatCents(session.reconciliation.totalOutstandingCents)}
            </span>
          </div>
        </div>

        <nav className="sc-pay-subnav" aria-label="Payment session sections">
          {tabs.map((tab) => (
            <Button
              key={tab.key}
              to={tab.to}
              variant={activeTab === tab.key ? 'primary' : 'secondary'}
              size="sm"
              aria-current={activeTab === tab.key ? 'page' : undefined}
            >
              {tab.label}
            </Button>
          ))}
        </nav>
      </Card>
    </>
  );
}
