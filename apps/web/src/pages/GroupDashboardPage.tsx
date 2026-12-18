import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Ban,
  Copy,
  CreditCard,
  Link2,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserMinus,
  UtensilsCrossed,
  Vote
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type {
  DiningPlanDto,
  GroupDetailDto,
  GroupOrderDto,
  PaymentSessionDto,
  RecommendationSessionDto,
  VotingSessionDto
} from '@squadchoice/shared';
import { useAuth } from '../context/AuthContext';
import { useActiveGroup } from '../context/GroupContext';
import { useToast } from '../context/ToastContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import { formatCents } from '../components/pay/payFormat';
import {
  AlertBanner,
  Avatar,
  Badge,
  Button,
  Card,
  Container,
  FormField
} from '../components/ui';
import './GroupDashboardPage.css';

export function GroupDashboardPage() {
  const { groupId } = useParams<{ groupId: string }>();
  const { user } = useAuth();
  const { setActiveGroupId, refreshGroups } = useActiveGroup();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [group, setGroup] = useState<GroupDetailDto | null>(null);
  const [diningPlans, setDiningPlans] = useState<DiningPlanDto[]>([]);
  const [groupOrders, setGroupOrders] = useState<GroupOrderDto[]>([]);
  const [paymentSessions, setPaymentSessions] = useState<PaymentSessionDto[]>([]);
  const [votingSessions, setVotingSessions] = useState<VotingSessionDto[]>([]);
  const [aiSessions, setAiSessions] = useState<RecommendationSessionDto[]>([]);
  const [activityError, setActivityError] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Host settings form state
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editBudget, setEditBudget] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Action busy state
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmRemoveUserId, setConfirmRemoveUserId] = useState<string | null>(null);
  const [confirmDisband, setConfirmDisband] = useState(false);

  const syncFormFields = (detail: GroupDetailDto) => {
    setEditName(detail.name);
    setEditDescription(detail.description);
    setEditBudget(String(detail.maxBudgetPerPerson));
  };

  const loadGroup = useCallback(
    async (signal?: AbortSignal) => {
      if (!groupId) return;
      setLoading(true);
      setError(null);
      setActivityError(null);
      try {
        const res = await apiClient.groups.getDetail(groupId, signal);
        setGroup(res.group);
        syncFormFields(res.group);
        setActiveGroupId(res.group.id);

        const [plansRes, ordersRes, payRes, voteRes, aiRes] = await Promise.allSettled([
          apiClient.dine.listGroupPlans(groupId, signal),
          apiClient.order.listGroupOrders(groupId, signal),
          apiClient.pay.listGroupSessions(groupId, signal),
          apiClient.voting.list(groupId, signal),
          apiClient.squadAi.listRecommendations(groupId, signal)
        ]);

        if (signal?.aborted) return;

        let failedCount = 0;
        if (plansRes.status === 'fulfilled') {
          setDiningPlans(Array.isArray(plansRes.value?.plans) ? plansRes.value.plans : []);
        } else {
          failedCount += 1;
        }
        if (ordersRes.status === 'fulfilled') {
          setGroupOrders(Array.isArray(ordersRes.value?.orders) ? ordersRes.value.orders : []);
        } else {
          failedCount += 1;
        }
        if (payRes.status === 'fulfilled') {
          setPaymentSessions(
            Array.isArray(payRes.value?.sessions) ? payRes.value.sessions : []
          );
        } else {
          failedCount += 1;
        }
        if (voteRes.status === 'fulfilled') {
          setVotingSessions(
            Array.isArray(voteRes.value?.sessions) ? voteRes.value.sessions : []
          );
        } else {
          failedCount += 1;
        }
        if (aiRes.status === 'fulfilled') {
          setAiSessions(Array.isArray(aiRes.value?.sessions) ? aiRes.value.sessions : []);
        } else {
          failedCount += 1;
        }

        if (failedCount > 0) {
          setActivityError(
            'Some group module activity could not be loaded right now. Try refreshing.'
          );
        }
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiClientError ? err.message : 'Unable to load group dashboard.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [groupId, setActiveGroupId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadGroup(controller.signal);
    return () => controller.abort();
  }, [loadGroup]);

  const recentActivity = useMemo(() => {
    const events: Array<{
      id: string;
      kind: 'SquadDine' | 'SquadOrder' | 'SquadPay' | 'Voting' | 'SquadAI';
      title: string;
      detail: string;
      timestamp: string;
      to: string;
    }> = [];

    for (const plan of diningPlans) {
      events.push({
        id: `plan-${plan.id}`,
        kind: 'SquadDine',
        title: plan.title,
        detail: `${plan.status.replace(/_/g, ' ')} • ${plan.diningDate} (${plan.locationArea})`,
        timestamp: plan.updatedAt || plan.createdAt,
        to: `/groups/${plan.groupId}/dine/${plan.id}`
      });
    }
    for (const order of groupOrders) {
      events.push({
        id: `order-${order.id}`,
        kind: 'SquadOrder',
        title: order.title,
        detail: `${order.status} • ${order.restaurant.name} ($${order.costBreakdown.finalEstimatedTotal.toFixed(2)})`,
        timestamp: order.updatedAt || order.createdAt,
        to: `/order/${order.id}`
      });
    }
    for (const pay of paymentSessions) {
      events.push({
        id: `pay-${pay.id}`,
        kind: 'SquadPay',
        title: pay.orderSnapshot.orderTitle,
        detail: `${pay.status.replace(/_/g, ' ')} • Collected ${formatCents(pay.reconciliation.netSimulatedCollectedCents)} / ${formatCents(pay.totalAmountCents)}`,
        timestamp: pay.updatedAt || pay.createdAt,
        to: `/pay/sessions/${pay.id}`
      });
    }
    for (const vote of votingSessions) {
      events.push({
        id: `vote-${vote.id}`,
        kind: 'Voting',
        title: vote.title,
        detail: `${vote.status} • ${vote.totalVotes}/${vote.eligibleVotersCount} voted`,
        timestamp: vote.closedAt || vote.createdAt,
        to: `/groups/${vote.groupId}/voting`
      });
    }
    for (const rec of aiSessions) {
      events.push({
        id: `ai-${rec.id}`,
        kind: 'SquadAI',
        title: `SquadAI Run (${rec.ecosystem})`,
        detail: `${rec.results.length} recommendation(s) • ${rec.mode === 'ai' ? rec.providerLabel : 'Deterministic Engine'}`,
        timestamp: rec.createdAt,
        to: `/groups/${rec.groupId}/ai/recommendations/${rec.id}`
      });
    }

    return events
      .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
      .slice(0, 8);
  }, [diningPlans, groupOrders, paymentSessions, votingSessions, aiSessions]);

  const activeInvitations = group?.invitations.filter((inv) => inv.isActive) ?? [];
  const primaryInvite = activeInvitations[0] ?? null;

  const copyText = async (value: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(value);
      notify(successMessage, 'success');
    } catch {
      notify(value, 'info');
    }
  };

  const handleSaveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!group) return;
    setSettingsError(null);

    if (editName.trim().length < 2) {
      setSettingsError('Group name must be at least 2 characters.');
      return;
    }

    const parsedBudget = Number(editBudget);
    if (!Number.isFinite(parsedBudget) || parsedBudget <= 0) {
      setSettingsError('Max budget per person must be greater than 0.');
      return;
    }

    setSavingSettings(true);
    try {
      const res = await apiClient.groups.update(group.id, {
        name: editName.trim(),
        description: editDescription.trim(),
        maxBudgetPerPerson: parsedBudget
      });
      setGroup(res.group);
      syncFormFields(res.group);
      notify('Group settings updated.', 'success');
    } catch (err) {
      setSettingsError(
        err instanceof ApiClientError ? err.message : 'Unable to update group settings.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleGenerateInvitation = async () => {
    if (!group) return;
    setBusyAction('new-invite');
    try {
      await apiClient.groups.createInvitation(group.id, {});
      await loadGroup();
      notify('New invitation code generated.', 'success');
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Could not generate invitation.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevokeInvitation = async (invitationId: string) => {
    if (!group) return;
    setBusyAction(`revoke-${invitationId}`);
    try {
      await apiClient.groups.revokeInvitation(group.id, invitationId);
      await loadGroup();
      notify('Invitation code revoked.', 'info');
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Could not revoke invitation.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveMember = async (memberUserId: string) => {
    if (!group) return;
    setBusyAction(`remove-${memberUserId}`);
    try {
      const res = await apiClient.groups.removeMember(group.id, memberUserId);
      setGroup(res.group);
      setConfirmRemoveUserId(null);
      notify('Member removed from group.', 'info');
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Could not remove member.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleLeaveGroup = async () => {
    if (!group) return;
    setBusyAction('leave');
    try {
      const result = await apiClient.groups.leave(group.id);
      setActiveGroupId(null);
      void refreshGroups();
      notify(
        result.groupDeleted ? 'Group disbanded.' : `You left "${group.name}".`,
        'info'
      );
      navigate('/groups', { replace: true });
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Unable to leave this group.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisbandGroup = async () => {
    if (!group) return;
    setBusyAction('disband');
    try {
      await apiClient.groups.delete(group.id);
      setActiveGroupId(null);
      void refreshGroups();
      notify(`"${group.name}" has been disbanded.`, 'info');
      navigate('/groups', { replace: true });
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Unable to disband group.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <section className="sc-dashboard">
        <Container>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading group dashboard…</p>
          </Card>
        </Container>
      </section>
    );
  }

  if (error || !group) {
    return (
      <section className="sc-dashboard">
        <Container narrow>
          <div style={{ marginBlockEnd: 'var(--space-4)' }}>
            <Button to="/groups" variant="ghost" size="sm">
              <ArrowLeft size={16} aria-hidden="true" />
              Back to Groups
            </Button>
          </div>
          <AlertBanner tone="error" title="Group unavailable">
            <p style={{ margin: '0 0 var(--space-3)' }}>{error ?? 'Could not load this group.'}</p>
            <Button type="button" variant="secondary" size="sm" onClick={() => void loadGroup()}>
              <RefreshCw size={14} aria-hidden="true" />
              Retry
            </Button>
          </AlertBanner>
        </Container>
      </section>
    );
  }

  const isHost = group.currentUserRole === 'HOST';

  return (
    <section className="sc-dashboard" aria-labelledby="group-dashboard-title">
      <Container>
        <div className="sc-dashboard__top-bar">
          <Button to="/groups" variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            All Groups
          </Button>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            {isHost ? (
              <Button to={`/groups/${group.id}/dine/new`} variant="primary" size="sm">
                <UtensilsCrossed size={15} aria-hidden="true" />
                Plan SquadDine
              </Button>
            ) : (
              <Button to="/dine" variant="secondary" size="sm">
                <UtensilsCrossed size={15} aria-hidden="true" />
                SquadDine
              </Button>
            )}
            <Button
              to={isHost ? `/groups/${group.id}/order/new` : '/order'}
              variant="secondary"
              size="sm"
            >
              <ShoppingBag size={15} aria-hidden="true" />
              SquadOrder
            </Button>
            <Button
              to={
                paymentSessions[0]
                  ? `/pay/sessions/${paymentSessions[0].id}`
                  : '/pay'
              }
              variant="secondary"
              size="sm"
            >
              <CreditCard size={15} aria-hidden="true" />
              SquadPay
            </Button>
            <Button to={`/groups/${group.id}/ai`} variant={isHost ? 'secondary' : 'primary'} size="sm">
              <Sparkles size={15} aria-hidden="true" />
              SquadAI Decision
            </Button>
            <Button to={`/groups/${group.id}/preferences`} variant="secondary" size="sm">
              <SlidersHorizontal size={15} aria-hidden="true" />
              Group Preferences
            </Button>
            <Button to={`/groups/${group.id}/voting`} variant="secondary" size="sm">
              <Vote size={15} aria-hidden="true" />
              Voting
            </Button>
            <Button to="/profile" variant="ghost" size="sm">
              My Profile
            </Button>
            {!isHost || group.memberCount === 1 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busyAction === 'leave'}
                onClick={handleLeaveGroup}
              >
                <LogOut size={15} aria-hidden="true" />
                {busyAction === 'leave' ? 'Leaving…' : 'Leave Group'}
              </Button>
            ) : null}
          </div>
        </div>

        <Card elevated className="sc-dashboard__hero-card">
          <div className="sc-dashboard__title-row">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <Badge tone={isHost ? 'coral' : 'cobalt'}>Role: {group.currentUserRole}</Badge>
                <Badge tone="neutral">
                  {group.memberCount} {group.memberCount === 1 ? 'Member' : 'Members'}
                </Badge>
              </div>
              <h1
                id="group-dashboard-title"
                style={{ fontSize: 'var(--text-h2)', marginBlockStart: 'var(--space-3)' }}
              >
                {group.name}
              </h1>
              {group.description ? (
                <p style={{ color: 'var(--text-secondary)', marginBlockStart: 'var(--space-2)', maxInlineSize: '65ch' }}>
                  {group.description}
                </p>
              ) : null}
            </div>

            <div className="sc-avatar-stack" aria-label="Group member avatars">
              {group.members.map((member) => (
                <Avatar
                  key={member.userId}
                  name={member.profile.fullName}
                  avatarUrl={member.profile.avatarUrl}
                  size="md"
                />
              ))}
            </div>
          </div>

          <div className="sc-dashboard__stats">
            <div className="sc-stat-box">
              <span className="sc-stat-box__label">Max Budget / Person</span>
              <span className="sc-stat-box__value">${group.maxBudgetPerPerson}</span>
            </div>

            <div className="sc-stat-box">
              <span className="sc-stat-box__label">Group Host</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBlockStart: '0.25rem' }}>
                <Avatar
                  name={group.host.fullName}
                  avatarUrl={group.host.avatarUrl}
                  size="sm"
                />
                <span style={{ fontWeight: 700 }}>{group.host.fullName}</span>
              </div>
            </div>

            <div className="sc-stat-box">
              <span className="sc-stat-box__label">Total Members</span>
              <span className="sc-stat-box__value">{group.memberCount}</span>
            </div>
          </div>
        </Card>

        {activityError ? (
          <div style={{ marginBlockEnd: 'var(--space-6)' }}>
            <AlertBanner tone="warning" title="Partial dashboard load">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-3)' }}>
                <span>{activityError}</span>
                <Button type="button" variant="secondary" size="sm" onClick={() => void loadGroup()}>
                  <RefreshCw size={14} aria-hidden="true" />
                  Retry
                </Button>
              </div>
            </AlertBanner>
          </div>
        ) : null}

        <div className="sc-dashboard__workspace-grid" aria-label="Group plans, orders, and payments">
          <Card elevated style={{ gap: 'var(--space-4)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <UtensilsCrossed size={18} aria-hidden="true" />
                <h2 style={{ margin: 0 }}>Active Dining Plans ({diningPlans.length})</h2>
              </div>
              {isHost ? (
                <Button to={`/groups/${group.id}/dine/new`} variant="secondary" size="sm">
                  <Plus size={14} aria-hidden="true" />
                  New Plan
                </Button>
              ) : (
                <Button to="/dine" variant="ghost" size="sm">
                  SquadDine
                </Button>
              )}
            </div>

            {diningPlans.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', margin: 0 }}>
                No dining plans for this group yet.{' '}
                {isHost
                  ? 'Create a SquadDine plan or launch one from SquadAI recommendations.'
                  : 'Plans created by the group host will appear here.'}
              </p>
            ) : (
              <div className="sc-dashboard__item-list">
                {diningPlans.slice(0, 4).map((plan) => (
                  <div key={plan.id} className="sc-dashboard__item-row">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)' }}>
                      <strong>{plan.title}</strong>
                      <Badge tone={plan.selectedItem ? 'sage' : 'cobalt'}>
                        {plan.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                      {plan.diningDate} at {plan.preferredTime} • {plan.locationArea} • Cap $
                      {plan.effectiveBudgetCapPerPerson}/person
                    </span>
                    {plan.selectedItem ? (
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--accent-sage)', fontWeight: 600 }}>
                        Winner: {plan.selectedItem.restaurant.name}
                      </span>
                    ) : null}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                      <Button to={`/groups/${group.id}/dine/${plan.id}`} variant="primary" size="sm">
                        Open Plan
                        <ArrowRight size={13} aria-hidden="true" />
                      </Button>
                      {plan.linkedOrderId ? (
                        <Button to={`/order/${plan.linkedOrderId}`} variant="secondary" size="sm">
                          Linked Order
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card elevated style={{ gap: 'var(--space-4)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <ShoppingBag size={18} aria-hidden="true" />
                <h2 style={{ margin: 0 }}>Group Orders ({groupOrders.length})</h2>
              </div>
              {isHost ? (
                <Button to={`/groups/${group.id}/order/new`} variant="secondary" size="sm">
                  <Plus size={14} aria-hidden="true" />
                  New Order
                </Button>
              ) : (
                <Button to="/order" variant="ghost" size="sm">
                  SquadOrder
                </Button>
              )}
            </div>

            {groupOrders.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', margin: 0 }}>
                No group food orders yet. Start one directly or convert a winning SquadDine plan
                into a shared cart.
              </p>
            ) : (
              <div className="sc-dashboard__item-list">
                {groupOrders.slice(0, 4).map((order) => (
                  <div key={order.id} className="sc-dashboard__item-row">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)' }}>
                      <strong>{order.title}</strong>
                      <Badge tone={order.status === 'OPEN' ? 'sage' : 'amber'}>
                        {order.status}
                      </Badge>
                    </div>
                    <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                      {order.restaurant.name} • {order.participants.length} participating • Est. $
                      {order.costBreakdown.finalEstimatedTotal.toFixed(2)}
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                      <Button to={`/order/${order.id}`} variant="primary" size="sm">
                        Open Order
                      </Button>
                      {order.status === 'OPEN' && !order.isDeadlinePassed ? (
                        <Button to={`/order/${order.id}/menu`} variant="secondary" size="sm">
                          Browse Menu
                        </Button>
                      ) : null}
                      {order.status === 'PLACED' || order.status === 'COMPLETED' ? (
                        <Button to={`/pay/orders/${order.id}`} variant="secondary" size="sm">
                          SquadPay
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card elevated style={{ gap: 'var(--space-4)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <CreditCard size={18} aria-hidden="true" />
                <h2 style={{ margin: 0 }}>SquadPay Sessions ({paymentSessions.length})</h2>
              </div>
              <Button to="/pay" variant="ghost" size="sm">
                SquadPay Hub
              </Button>
            </div>

            {paymentSessions.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', margin: 0 }}>
                No bill split sessions yet. Once a group order is placed, launch SquadPay from the
                order page.
              </p>
            ) : (
              <div className="sc-dashboard__item-list">
                {paymentSessions.slice(0, 4).map((ps) => (
                  <div key={ps.id} className="sc-dashboard__item-row">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)' }}>
                      <strong>{ps.orderSnapshot.orderTitle}</strong>
                      <Badge tone={ps.status === 'PAID' ? 'sage' : 'cobalt'}>
                        {ps.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                      Collected {formatCents(ps.reconciliation.netSimulatedCollectedCents)} /{' '}
                      {formatCents(ps.totalAmountCents)} • {ps.reconciliation.pendingParticipantsCount} pending
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                      <Button to={`/pay/sessions/${ps.id}`} variant="primary" size="sm">
                        Open Split
                      </Button>
                      <Button to={`/pay/sessions/${ps.id}/checkout`} variant="secondary" size="sm">
                        Checkout (Demo)
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card elevated style={{ gap: 'var(--space-4)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <Activity size={18} aria-hidden="true" />
                <h2 style={{ margin: 0 }}>Recent Group Activity</h2>
              </div>
              <Button to={`/groups/${group.id}/ai`} variant="ghost" size="sm">
                <Sparkles size={14} aria-hidden="true" />
                SquadAI
              </Button>
            </div>

            {recentActivity.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', margin: 0 }}>
                No dining plans, group orders, votes, or SquadAI runs recorded yet for this squad.
              </p>
            ) : (
              <div>
                {recentActivity.map((ev) => (
                  <div key={ev.id} className="sc-dashboard__activity-row">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                        <Badge tone="neutral">{ev.kind}</Badge>
                        <strong>{ev.title}</strong>
                      </div>
                      <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginBlockStart: '0.2rem' }}>
                        {ev.detail} • {new Date(ev.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <Link
                      to={ev.to}
                      style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--accent-primary)' }}
                    >
                      Open →
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="sc-dashboard__grid">
          <Card elevated style={{ gap: 'var(--space-4)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
              <div>
                <h2>Group Invitations</h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>
                  Share the code or invitation link so friends can join this squad.
                </p>
              </div>
              {isHost ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busyAction === 'new-invite'}
                  onClick={handleGenerateInvitation}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  {busyAction === 'new-invite' ? 'Generating…' : 'New Code'}
                </Button>
              ) : null}
            </div>

            {primaryInvite ? (
              <div className="sc-invite-box">
                <div>
                  <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    Active Invitation Code
                  </span>
                  <span className="sc-invite-code">{primaryInvite.code}</span>
                </div>

                <div className="sc-invite-actions">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => copyText(primaryInvite.code, 'Invitation code copied.')}
                  >
                    <Copy size={14} aria-hidden="true" />
                    Copy Code
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      copyText(
                        `${window.location.origin}/join/${primaryInvite.code}`,
                        'Invitation link copied to clipboard.'
                      )
                    }
                  >
                    <Link2 size={14} aria-hidden="true" />
                    Copy Invite Link
                  </Button>
                </div>
              </div>
            ) : (
              <AlertBanner tone="warning">
                No active invitation codes right now.{' '}
                {isHost ? 'Generate a new code to invite members.' : 'Ask the host for a new code.'}
              </AlertBanner>
            )}

            {group.invitations.length > 0 ? (
              <div className="sc-invite-history">
                <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--text-muted)' }}>
                  Invitation Codes ({group.invitations.length})
                </span>
                {group.invitations.map((inv) => (
                  <div key={inv.id} className="sc-invite-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                      <code style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>{inv.code}</code>
                      <Badge tone={inv.isActive ? 'sage' : 'neutral'}>
                        {inv.isActive ? 'Active' : 'Revoked'}
                      </Badge>
                      <span style={{ color: 'var(--text-muted)' }}>
                        {inv.usesCount} {inv.usesCount === 1 ? 'join' : 'joins'}
                      </span>
                    </div>

                    {isHost && inv.isActive ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busyAction === `revoke-${inv.id}`}
                        onClick={() => handleRevokeInvitation(inv.id)}
                      >
                        <Ban size={13} aria-hidden="true" />
                        Revoke
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </Card>

          {isHost ? (
            <Card elevated style={{ gap: 'var(--space-4)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <Settings size={18} aria-hidden="true" />
                <h2>Host Settings</h2>
              </div>

              {settingsError ? <AlertBanner tone="error">{settingsError}</AlertBanner> : null}

              <form
                onSubmit={handleSaveSettings}
                style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
                noValidate
              >
                <FormField
                  label="Group name"
                  name="editGroupName"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />

                <FormField
                  label="Description"
                  name="editGroupDescription"
                  multiline
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                />

                <FormField
                  label="Max budget per person"
                  name="editGroupBudget"
                  type="number"
                  min="1"
                  step="1"
                  inputMode="decimal"
                  value={editBudget}
                  onChange={(e) => setEditBudget(e.target.value)}
                  required
                />

                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 'var(--space-3)', marginBlockStart: 'var(--space-2)' }}>
                  <Button type="submit" variant="primary" size="sm" disabled={savingSettings}>
                    <Save size={15} aria-hidden="true" />
                    {savingSettings ? 'Saving…' : 'Save Settings'}
                  </Button>

                  {!confirmDisband ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmDisband(true)}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      Disband Group
                    </Button>
                  ) : (
                    <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setConfirmDisband(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={busyAction === 'disband'}
                        onClick={handleDisbandGroup}
                      >
                        Confirm Disband
                      </Button>
                    </div>
                  )}
                </div>
              </form>
            </Card>
          ) : (
            <Card elevated style={{ gap: 'var(--space-3)' }}>
              <h2>Member Permissions</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>
                You joined this group as a <strong>MEMBER</strong>. You can view group details,
                share active invitations, update your own food preferences in your profile, or leave
                the group anytime.
              </p>
              <div>
                <Button to="/profile" variant="secondary" size="sm">
                  Edit My Preferences
                </Button>
              </div>
            </Card>
          )}
        </div>

        <h2 style={{ marginBlockEnd: 'var(--space-4)' }}>
          Members &amp; Individual Preferences ({group.memberCount})
        </h2>

        <div className="sc-members-grid">
          {group.members.map((member) => {
            const isSelf = member.userId === user?.id;
            const canRemove = isHost && member.role === 'MEMBER' && !isSelf;

            return (
              <Card key={member.userId} className="sc-member-card">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                  <div className="sc-member-card__header">
                    <div className="sc-member-card__identity">
                      <Avatar
                        name={member.profile.fullName}
                        avatarUrl={member.profile.avatarUrl}
                        size="md"
                      />
                      <div>
                        <strong style={{ display: 'block' }}>
                          {member.profile.fullName} {isSelf ? '(You)' : ''}
                        </strong>
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          {member.profile.foodBudget !== null
                            ? `Personal budget: $${member.profile.foodBudget}`
                            : 'Personal budget: flexible'}
                        </span>
                      </div>
                    </div>

                    <Badge tone={member.role === 'HOST' ? 'coral' : 'cobalt'}>
                      {member.role}
                    </Badge>
                  </div>

                  <div className="sc-member-card__prefs">
                    <div className="sc-pref-group">
                      <span className="sc-pref-group__label">Dietary Preferences</span>
                      <div className="sc-pref-pills">
                        {member.profile.dietaryPreferences.length > 0 ? (
                          member.profile.dietaryPreferences.map((pref) => (
                            <span key={pref} className="sc-pref-pill">
                              {pref}
                            </span>
                          ))
                        ) : (
                          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                            None listed
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="sc-pref-group">
                      <span className="sc-pref-group__label">Favourite Cuisines</span>
                      <div className="sc-pref-pills">
                        {member.profile.favouriteCuisines.length > 0 ? (
                          member.profile.favouriteCuisines.map((cuisine) => (
                            <span key={cuisine} className="sc-pref-pill">
                              {cuisine}
                            </span>
                          ))
                        ) : (
                          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                            Open to anything
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="sc-pref-group">
                      <span className="sc-pref-group__label">Food Restrictions</span>
                      <div className="sc-pref-pills">
                        {member.profile.foodRestrictions.length > 0 ? (
                          member.profile.foodRestrictions.map((restriction) => (
                            <span
                              key={restriction}
                              className="sc-pref-pill sc-pref-pill--restriction"
                            >
                              {restriction}
                            </span>
                          ))
                        ) : (
                          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                            None reported
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {canRemove ? (
                  <div style={{ paddingBlockStart: 'var(--space-2)', borderBlockStart: '1px solid var(--border-subtle)' }}>
                    {confirmRemoveUserId === member.userId ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                          Remove {member.profile.fullName}?
                        </span>
                        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmRemoveUserId(null)}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            disabled={busyAction === `remove-${member.userId}`}
                            onClick={() => handleRemoveMember(member.userId)}
                          >
                            Confirm
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmRemoveUserId(member.userId)}
                      >
                        <UserMinus size={14} aria-hidden="true" />
                        Remove member
                      </Button>
                    )}
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
