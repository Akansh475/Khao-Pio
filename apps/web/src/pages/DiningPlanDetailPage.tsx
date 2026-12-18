import { useCallback, useEffect, useId, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Compass,
  Lock,
  MapPin,
  RefreshCw,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Users,
  Vote
} from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  CUISINE_OPTIONS,
  type DiningPlanDto,
  type GroupDetailDto
} from '@squadchoice/shared';
import { CostEstimateCard } from '../components/dine/CostEstimateCard';
import { ReservationHandoffCard } from '../components/dine/ReservationHandoffCard';
import { useAuth } from '../context/AuthContext';
import { useActiveGroup } from '../context/GroupContext';
import { useToast } from '../context/ToastContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Container
} from '../components/ui';
import './SquadDinePages.css';

export function DiningPlanDetailPage() {
  const { groupId, planId } = useParams<{ groupId: string; planId: string }>();
  const [searchParams] = useSearchParams();
  const initialCuisine = searchParams.get('cuisine') ?? '';
  const navigate = useNavigate();
  const { user } = useAuth();
  const { setActiveGroupId } = useActiveGroup();
  const { notify } = useToast();
  const cuisineSelectId = useId();

  const [group, setGroup] = useState<GroupDetailDto | null>(null);
  const [plan, setPlan] = useState<DiningPlanDto | null>(null);
  const [cuisineFilter, setCuisineFilter] = useState(
    CUISINE_OPTIONS.includes(initialCuisine as (typeof CUISINE_OPTIONS)[number])
      ? initialCuisine
      : ''
  );
  const [selectedVoteOptionId, setSelectedVoteOptionId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPlan = useCallback(
    async (signal?: AbortSignal) => {
      if (!groupId || !planId) return;
      setLoading(true);
      setError(null);
      setActiveGroupId(groupId);
      try {
        const [groupRes, planRes] = await Promise.all([
          apiClient.groups.getDetail(groupId, signal),
          apiClient.dine.getPlan(groupId, planId, signal)
        ]);
        setGroup(groupRes.group);
        setPlan(planRes.plan);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiClientError ? err.message : 'Unable to load dining plan.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [groupId, planId, setActiveGroupId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadPlan(controller.signal);
    return () => controller.abort();
  }, [loadPlan]);

  const isHost = group?.currentUserRole === 'HOST' || plan?.createdByUserId === user?.id;

  const handleGenerateShortlist = async () => {
    if (!groupId || !planId) return;
    setBusyAction('shortlist');
    try {
      const res = await apiClient.dine.generateShortlist(groupId, planId, {
        cuisineFilter: cuisineFilter || undefined,
        maxResults: 5
      });
      setPlan(res.plan);
      if (res.plan.shortlist.length === 0) {
        notify('No restaurants passed all hard constraints for this plan.', 'info');
      } else {
        notify(`SquadAI shortlisted ${res.plan.shortlist.length} compatible restaurants!`, 'success');
      }
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Could not generate shortlist.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartVoting = async () => {
    if (!groupId || !planId) return;
    setBusyAction('start-vote');
    try {
      const res = await apiClient.dine.startVoting(groupId, planId, {});
      setPlan(res.plan);
      setSelectedVoteOptionId('');
      notify('Restaurant voting session started!', 'success');
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Unable to start voting.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCastVote = async () => {
    if (!groupId || !planId) return;
    if (!selectedVoteOptionId) {
      notify('Select a shortlisted restaurant before submitting your vote.', 'error');
      return;
    }
    setBusyAction('cast-vote');
    try {
      const res = await apiClient.dine.castVote(groupId, planId, {
        optionId: selectedVoteOptionId
      });
      setPlan(res.plan);
      notify('Your vote has been recorded!', 'success');
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Unable to record vote.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCloseVoting = async () => {
    if (!groupId || !planId) return;
    setBusyAction('close-vote');
    try {
      const res = await apiClient.dine.closeVoting(groupId, planId);
      setPlan(res.plan);
      if (res.plan.votingOutcome === 'WINNER_SELECTED') {
        notify('Voting closed — winning restaurant selected!', 'success');
      } else if (res.plan.votingOutcome === 'TIE') {
        notify('Voting closed in a tie — host can choose the tie-breaker.', 'info');
      } else {
        notify('Voting closed with no votes cast.', 'info');
      }
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Unable to close voting.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSelectWinner = async (shortlistItemId: string) => {
    if (!groupId || !planId) return;
    setBusyAction(`winner-${shortlistItemId}`);
    try {
      const res = await apiClient.dine.selectWinner(groupId, planId, { shortlistItemId });
      setPlan(res.plan);
      notify('Winning restaurant confirmed for this dining plan!', 'success');
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Unable to select winning restaurant.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleHandoffAction = async (action: 'external_link_opened' | 'contact_copied') => {
    if (!groupId || !planId) return;
    setBusyAction('handoff');
    try {
      const res = await apiClient.dine.recordHandoff(groupId, planId, { action });
      setPlan(res.plan);
      notify('External reservation handoff recorded.', 'success');
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Unable to record handoff.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyContact = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('Venue contact details copied.', 'success');
    } catch {
      notify(text, 'info');
    }
  };

  const handleCreateOrderFromPlan = async () => {
    if (!groupId || !planId) return;
    setBusyAction('create-order');
    try {
      const res = await apiClient.dine.createOrderFromPlan(groupId, planId);
      notify(
        res.created
          ? 'Group order started from this dining plan!'
          : 'Opening existing linked SquadOrder.',
        'success'
      );
      navigate(`/order/${res.order.id}`);
    } catch (err) {
      notify(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to start a SquadOrder from this plan.',
        'error'
      );
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <section className="sc-dine-page">
        <Container>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading SquadDine dining plan…</p>
          </Card>
        </Container>
      </section>
    );
  }

  if (error || !plan || !groupId) {
    return (
      <section className="sc-dine-page">
        <Container narrow>
          <Button to={groupId ? `/groups/${groupId}` : '/dine'} variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back
          </Button>
          <div style={{ marginBlockStart: 'var(--space-4)' }}>
            <AlertBanner tone="error" title="Could not load dining plan">
              <p style={{ margin: '0 0 var(--space-3)' }}>{error ?? 'Dining plan unavailable.'}</p>
              {groupId && planId ? (
                <Button type="button" variant="secondary" size="sm" onClick={() => void loadPlan()}>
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

  const summary = plan.preferenceSummary;
  const votingSession = plan.votingSession;
  const tiedItems = plan.shortlist.filter((item) => plan.tiedShortlistItemIds.includes(item.id));

  return (
    <section className="sc-dine-page" aria-labelledby="dining-plan-title">
      <Container>
        <div className="sc-dine-top">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Button to={`/groups/${groupId}`} variant="ghost" size="sm">
              <ArrowLeft size={16} aria-hidden="true" />
              Back to {plan.groupName}
            </Button>
            <Button to="/dine" variant="ghost" size="sm">
              SquadDine Hub
            </Button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Button to={`/groups/${groupId}/preferences`} variant="secondary" size="sm">
              <SlidersHorizontal size={15} aria-hidden="true" />
              Update My Preferences
            </Button>
            <Button to={`/groups/${groupId}/dine/${plan.id}/discover`} variant="secondary" size="sm">
              <Compass size={15} aria-hidden="true" />
              Explore Restaurants
            </Button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
          <Card elevated className="sc-dine-hero">
            <div className="sc-dine-hero__header">
              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                  <Badge tone="coral">{plan.groupName}</Badge>
                  <Badge tone="cobalt">Status: {plan.status.replace(/_/g, ' ')}</Badge>
                  {plan.occasion ? <Badge tone="amber">{plan.occasion}</Badge> : null}
                </div>
                <h1 id="dining-plan-title" style={{ fontSize: 'var(--text-h2)', marginBlockStart: 'var(--space-3)' }}>
                  {plan.title}
                </h1>
              </div>
            </div>

            <div className="sc-restaurant-card__meta">
              <span className="sc-restaurant-card__meta-item">
                <Calendar size={15} aria-hidden="true" />
                {plan.diningDate} at {plan.preferredTime}
              </span>
              <span className="sc-restaurant-card__meta-item">
                <MapPin size={15} aria-hidden="true" />
                {plan.locationArea} (max {plan.maxDistanceKm} km)
              </span>
              <span className="sc-restaurant-card__meta-item">
                <Users size={15} aria-hidden="true" />
                {plan.partySize} guests • Plan cap ${plan.maxBudgetPerPerson}/person (Effective cap: $
                {plan.effectiveBudgetCapPerPerson}/person)
              </span>
            </div>

            {plan.additionalRequirements ? (
              <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                <strong>Notes:</strong> {plan.additionalRequirements}
              </p>
            ) : null}

            <ol className="sc-dine-steps" aria-label="Dining plan progress">
              <li className="sc-dine-step sc-dine-step--done">
                <strong>1. Plan Created</strong>
                <span>Constraints &amp; schedule set</span>
              </li>
              <li className={`sc-dine-step ${summary ? 'sc-dine-step--done' : 'sc-dine-step--active'}`}>
                <strong>2. SquadAI Synthesis</strong>
                <span>{summary ? `${summary.submittedCount}/${summary.totalMembers} prefs collected` : 'Ready'}</span>
              </li>
              <li
                className={`sc-dine-step ${
                  plan.shortlist.length > 0
                    ? 'sc-dine-step--done'
                    : plan.status === 'DRAFT'
                      ? 'sc-dine-step--active'
                      : ''
                }`}
              >
                <strong>3. AI Shortlist</strong>
                <span>{plan.shortlist.length} venues shortlisted</span>
              </li>
              <li
                className={`sc-dine-step ${
                  plan.votingOutcome === 'WINNER_SELECTED'
                    ? 'sc-dine-step--done'
                    : plan.status === 'VOTING'
                      ? 'sc-dine-step--active'
                      : ''
                }`}
              >
                <strong>4. Group Vote</strong>
                <span>
                  {votingSession
                    ? `${votingSession.totalVotes}/${votingSession.eligibleVotersCount} voted`
                    : 'Not started'}
                </span>
              </li>
              <li
                className={`sc-dine-step ${
                  plan.handoffStatus !== 'NOT_STARTED'
                    ? 'sc-dine-step--done'
                    : plan.selectedItem
                      ? 'sc-dine-step--active'
                      : ''
                }`}
              >
                <strong>5. Cost &amp; Booking</strong>
                <span>{plan.selectedItem ? plan.selectedItem.restaurant.name : 'Pending winner'}</span>
              </li>
            </ol>
          </Card>

          {summary ? (
            <Card elevated style={{ gap: 'var(--space-4)' }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 'var(--space-2)'
                }}
              >
                <div>
                  <h2 style={{ margin: 0 }}>SquadAI Group Constraints</h2>
                  <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', margin: '0.25rem 0 0' }}>
                    Hard constraints (allergies, dietary floor, strict restrictions, and tightest
                    budget) are never overridden by voting or popularity.
                  </p>
                </div>
                <Badge tone="sage">Compatibility Index: {summary.compatibilityIndex}%</Badge>
              </div>

              <div className="sc-dine-score-strip">
                <div className="sc-dine-score-cell">
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Dietary Floor</span>
                  <strong style={{ textTransform: 'capitalize' }}>{summary.hardConstraints.dietaryFloor}</strong>
                </div>
                <div className="sc-dine-score-cell">
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Effective Cap</span>
                  <strong>${plan.effectiveBudgetCapPerPerson}/person</strong>
                </div>
                <div className="sc-dine-score-cell">
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Group Allergies</span>
                  <strong>
                    {summary.hardConstraints.allergies.length > 0
                      ? summary.hardConstraints.allergies.join(', ')
                      : 'None'}
                  </strong>
                </div>
                <div className="sc-dine-score-cell">
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Strict Restrictions</span>
                  <strong>
                    {summary.hardConstraints.strictDietaryRestrictions.length > 0
                      ? summary.hardConstraints.strictDietaryRestrictions.join(', ')
                      : 'None'}
                  </strong>
                </div>
              </div>

              {summary.conflicts.length > 0 ? (
                <AlertBanner tone="warning" title="Detected Group Preference Tensions">
                  <ul style={{ margin: '0.25rem 0 0', paddingInlineStart: '1.1rem' }}>
                    {summary.conflicts.map((c) => (
                      <li key={c.id}>
                        <strong>{c.summary}:</strong> {c.details}
                      </li>
                    ))}
                  </ul>
                </AlertBanner>
              ) : null}
            </Card>
          ) : null}

          <Card elevated style={{ gap: 'var(--space-4)' }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 'var(--space-3)'
              }}
            >
              <div>
                <h2 style={{ margin: 0 }}>SquadAI Restaurant Shortlist</h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', margin: '0.25rem 0 0' }}>
                  Ranked by group compatibility, individual satisfaction, budget fit, dietary safety, and fairness.
                </p>
              </div>

              {isHost ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', alignItems: 'center' }}>
                  <label htmlFor={cuisineSelectId} className="visually-hidden">
                    Optional cuisine focus
                  </label>
                  <select
                    id={cuisineSelectId}
                    className="sc-dine-select"
                    style={{ width: 'auto' }}
                    value={cuisineFilter}
                    onChange={(e) => setCuisineFilter(e.target.value)}
                  >
                    <option value="">All Compatible Cuisines</option>
                    {CUISINE_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="primary"
                    disabled={busyAction === 'shortlist'}
                    onClick={handleGenerateShortlist}
                  >
                    <Sparkles size={16} aria-hidden="true" />
                    {busyAction === 'shortlist'
                      ? 'Shortlisting…'
                      : plan.shortlist.length > 0
                        ? 'Refresh SquadAI Shortlist'
                        : 'Generate SquadAI Shortlist'}
                  </Button>
                </div>
              ) : null}
            </div>

            {plan.aiFallbackReason ? (
              <AlertBanner tone="warning" title={`Engine: ${plan.aiProviderLabel ?? 'Deterministic Engine'}`}>
                {plan.aiFallbackReason}
              </AlertBanner>
            ) : null}

            {plan.providerMeta?.isDemo ? (
              <AlertBanner tone="warning" title="Demo Restaurant Data Notice">
                {plan.providerMeta.message}
              </AlertBanner>
            ) : null}

            {plan.shortlist.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
                {isHost
                  ? 'Click "Generate SquadAI Shortlist" to filter venues by group hard constraints and score the best options.'
                  : 'Waiting for the group host to generate the SquadAI restaurant shortlist.'}
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                {plan.shortlist.map((item) => (
                  <article
                    key={item.id}
                    className="sc-card sc-dine-shortlist-card"
                    style={{ borderColor: plan.selectedShortlistItemId === item.id ? 'var(--accent-sage)' : undefined }}
                  >
                    <div className="sc-dine-shortlist-header">
                      <div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                          <Badge tone="coral">Rank #{item.rank}</Badge>
                          <Badge tone={item.restaurant.isDemoData ? 'amber' : 'sage'}>
                            {item.restaurant.isDemoData ? 'Demo Venue' : 'Live API'}
                          </Badge>
                          <Badge tone="neutral">{item.restaurant.cuisine}</Badge>
                          <Badge tone="sage">
                            Est. ${item.costEstimate.totalEstimatedPerPerson.toFixed(2)}/person
                          </Badge>
                        </div>
                        <h3 style={{ margin: '0.5rem 0 0' }}>{item.restaurant.name}</h3>
                        <p style={{ margin: '0.25rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                          {item.restaurant.locationArea}
                          {item.restaurant.distanceKm !== null ? ` • ${item.restaurant.distanceKm} km` : ''}
                          {item.restaurant.rating !== null ? ` • ${item.restaurant.rating.toFixed(1)}★` : ''}
                        </p>
                      </div>

                      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                        <Button
                          to={`/dine/restaurants/${encodeURIComponent(item.restaurant.id)}?groupId=${encodeURIComponent(groupId)}&planId=${encodeURIComponent(plan.id)}`}
                          variant="secondary"
                          size="sm"
                        >
                          Restaurant Details
                        </Button>
                      </div>
                    </div>

                    <div className="sc-dine-score-strip">
                      <div className="sc-dine-score-cell">
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Compatibility</span>
                        <strong>{item.overallCompatibilityScore}%</strong>
                      </div>
                      <div className="sc-dine-score-cell">
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Fairness</span>
                        <strong>{item.fairnessScore}%</strong>
                      </div>
                      <div className="sc-dine-score-cell">
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Members Satisfied</span>
                        <strong>
                          {item.membersSatisfiedCount} / {item.totalMembersEvaluated}
                        </strong>
                      </div>
                      <div className="sc-dine-score-cell">
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Budget Fit</span>
                        <strong>{item.budgetCompatibilityScore}%</strong>
                      </div>
                      <div className="sc-dine-score-cell">
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Dietary Safety</span>
                        <strong>{item.dietaryCompatibilityScore}%</strong>
                      </div>
                    </div>

                    <div className="sc-dine-grid-2">
                      <div>
                        <strong style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          Why SquadAI Recommended This
                        </strong>
                        <ul style={{ margin: '0.35rem 0 0', paddingInlineStart: '1.1rem', fontSize: 'var(--text-sm)' }}>
                          {item.reasons.map((reason) => (
                            <li key={reason}>{reason}</li>
                          ))}
                        </ul>
                      </div>

                      <div>
                        <strong style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          Compromises &amp; Notes
                        </strong>
                        {item.compromises.length > 0 ? (
                          <ul style={{ margin: '0.35rem 0 0', paddingInlineStart: '1.1rem', fontSize: 'var(--text-sm)' }}>
                            {item.compromises.map((comp) => (
                              <li key={comp}>{comp}</li>
                            ))}
                          </ul>
                        ) : (
                          <p style={{ margin: '0.35rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--accent-sage)' }}>
                            No major compromises across member preferences!
                          </p>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </Card>

          {plan.shortlist.length >= 2 ? (
            <Card elevated style={{ gap: 'var(--space-4)' }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 'var(--space-3)'
                }}
              >
                <div>
                  <h2 style={{ margin: 0 }}>Group Restaurant Voting</h2>
                  <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', margin: '0.25rem 0 0' }}>
                    One vote per squad member on the SquadAI-verified shortlist.
                  </p>
                </div>

                {isHost && !votingSession ? (
                  <Button
                    type="button"
                    variant="primary"
                    disabled={busyAction === 'start-vote'}
                    onClick={handleStartVoting}
                  >
                    <Vote size={16} aria-hidden="true" />
                    {busyAction === 'start-vote' ? 'Starting Vote…' : 'Start Restaurant Voting'}
                  </Button>
                ) : null}
              </div>

              {!votingSession ? (
                <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
                  {isHost
                    ? 'Ready! Click "Start Restaurant Voting" so every member can cast their vote.'
                    : 'Waiting for the host to open voting on the shortlisted restaurants.'}
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                      <Badge tone={votingSession.status === 'OPEN' ? 'sage' : 'neutral'}>
                        {votingSession.status}
                      </Badge>
                      <Badge tone="cobalt">
                        Participation: {votingSession.totalVotes} / {votingSession.eligibleVotersCount} members
                      </Badge>
                    </div>

                    {isHost && votingSession.status === 'OPEN' ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={busyAction === 'close-vote'}
                        onClick={handleCloseVoting}
                      >
                        <Lock size={14} aria-hidden="true" />
                        {busyAction === 'close-vote' ? 'Closing…' : 'Close Voting'}
                      </Button>
                    ) : null}
                  </div>

                  {votingSession.status === 'OPEN' && !votingSession.userVotedOptionId ? (
                    <fieldset style={{ border: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                      <legend className="sc-field__label" style={{ marginBlockEnd: 'var(--space-2)' }}>
                        Choose one shortlisted restaurant
                      </legend>
                      {votingSession.options.map((opt) => (
                        <label
                          key={opt.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 'var(--space-3)',
                            padding: 'var(--space-3)',
                            borderRadius: 'var(--radius-md)',
                            border:
                              selectedVoteOptionId === opt.id
                                ? '2px solid var(--accent-coral)'
                                : '1px solid var(--border-subtle)',
                            cursor: 'pointer'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                            <input
                              type="radio"
                              name="dining-vote-option"
                              value={opt.id}
                              checked={selectedVoteOptionId === opt.id}
                              onChange={() => setSelectedVoteOptionId(opt.id)}
                            />
                            <div>
                              <strong>{opt.title}</strong>
                              <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                                {opt.description}
                              </span>
                            </div>
                          </div>
                          <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700 }}>
                            {opt.voteCount} {opt.voteCount === 1 ? 'vote' : 'votes'}
                          </span>
                        </label>
                      ))}
                      <div>
                        <Button
                          type="button"
                          variant="primary"
                          disabled={busyAction === 'cast-vote'}
                          onClick={handleCastVote}
                        >
                          <Vote size={15} aria-hidden="true" />
                          {busyAction === 'cast-vote' ? 'Submitting Vote…' : 'Cast Vote'}
                        </Button>
                      </div>
                    </fieldset>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                      {votingSession.userVotedOptionId ? (
                        <AlertBanner tone="success">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <CheckCircle2 size={16} aria-hidden="true" />
                            <span>
                              Your vote is recorded for{' '}
                              <strong>
                                {
                                  votingSession.options.find(
                                    (o) => o.id === votingSession.userVotedOptionId
                                  )?.title
                                }
                              </strong>
                              . Duplicate votes are blocked.
                            </span>
                          </div>
                        </AlertBanner>
                      ) : null}

                      {votingSession.options.map((opt) => {
                        const isWinningOpt = votingSession.winningOptionIds.includes(opt.id);
                        return (
                          <div
                            key={opt.id}
                            style={{
                              padding: 'var(--space-3)',
                              borderRadius: 'var(--radius-md)',
                              border: isWinningOpt
                                ? '2px solid var(--accent-sage)'
                                : '1px solid var(--border-subtle)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 'var(--space-2)'
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
                              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                {opt.title}
                                {isWinningOpt ? (
                                  <Trophy
                                    size={14}
                                    aria-label="Leading choice"
                                    style={{ color: 'var(--status-success)' }}
                                  />
                                ) : null}
                              </strong>
                              <span style={{ fontSize: 'var(--text-sm)', fontWeight: 700 }}>
                                {opt.voteCount} ({opt.voteShare}%)
                              </span>
                            </div>
                            <div className="sc-dine-vote-bar">
                              <div
                                className="sc-dine-vote-fill"
                                style={{ width: `${opt.voteShare}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {plan.votingOutcome === 'TIE' && !plan.selectedItem ? (
                    <AlertBanner tone="warning" title="Voting Ended in a Tie">
                      <p style={{ margin: '0.25rem 0 0' }}>
                        Multiple restaurants tied for first place.{' '}
                        {isHost
                          ? 'As the host, select the tie-breaker winner below:'
                          : 'Waiting for the host to break the tie.'}
                      </p>
                      {isHost && tiedItems.length > 0 ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBlockStart: 'var(--space-3)' }}>
                          {tiedItems.map((tied) => (
                            <Button
                              key={tied.id}
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={busyAction === `winner-${tied.id}`}
                              onClick={() => void handleSelectWinner(tied.id)}
                            >
                              Select {tied.restaurant.name}
                            </Button>
                          ))}
                        </div>
                      ) : null}
                    </AlertBanner>
                  ) : null}

                  {plan.votingOutcome === 'NO_VOTES' && !plan.selectedItem ? (
                    <AlertBanner tone="warning" title="Voting Closed with No Votes Cast">
                      <p style={{ margin: '0.25rem 0 0' }}>
                        No members cast a vote before closing.{' '}
                        {isHost
                          ? 'You can restart the vote or confirm the #1 SquadAI recommendation directly.'
                          : 'Ask the host to restart voting or confirm a venue.'}
                      </p>
                      {isHost ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBlockStart: 'var(--space-3)' }}>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={busyAction === 'start-vote'}
                            onClick={handleStartVoting}
                          >
                            Restart Group Vote
                          </Button>
                          {plan.shortlist[0] ? (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={busyAction === `winner-${plan.shortlist[0].id}`}
                              onClick={() => void handleSelectWinner(plan.shortlist[0].id)}
                            >
                              Confirm #1 Match ({plan.shortlist[0].restaurant.name})
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
                    </AlertBanner>
                  ) : null}
                </div>
              )}
            </Card>
          ) : null}

          {plan.selectedItem ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
              <Card elevated style={{ gap: 'var(--space-3)', borderColor: 'var(--accent-sage)' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                    <Trophy size={20} aria-hidden="true" />
                    <h2 style={{ margin: 0 }}>
                      Selected Restaurant: {plan.selectedItem.restaurant.name}
                    </h2>
                  </div>
                  <Badge tone="sage">{plan.selectedItem.overallCompatibilityScore}% SquadAI Match</Badge>
                </div>

                <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                  {plan.selectedItem.restaurant.description}
                </p>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                  {plan.linkedOrderId ? (
                    <Button
                      to={`/order/${plan.linkedOrderId}`}
                      variant="primary"
                      size="sm"
                    >
                      <ShoppingBag size={15} aria-hidden="true" />
                      Open Linked SquadOrder
                    </Button>
                  ) : isHost ? (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={busyAction === 'create-order'}
                      onClick={() => void handleCreateOrderFromPlan()}
                    >
                      <ShoppingBag size={15} aria-hidden="true" />
                      {busyAction === 'create-order'
                        ? 'Starting SquadOrder…'
                        : 'Start SquadOrder from Plan'}
                    </Button>
                  ) : null}
                  <Button
                    to={`/dine/restaurants/${encodeURIComponent(plan.selectedItem.restaurant.id)}?groupId=${encodeURIComponent(groupId)}&planId=${encodeURIComponent(plan.id)}`}
                    variant="secondary"
                    size="sm"
                  >
                    View Full Restaurant Profile
                  </Button>
                  <Link
                    to={`/groups/${groupId}/ai`}
                    className="sc-button sc-button--ghost sc-button--sm"
                  >
                    <AlertTriangle size={14} aria-hidden="true" />
                    Review SquadAI Decision Log
                  </Link>
                </div>
              </Card>

              <div className="sc-dine-grid-2">
                <CostEstimateCard
                  estimate={plan.selectedItem.costEstimate}
                  restaurantName={plan.selectedItem.restaurant.name}
                />

                <ReservationHandoffCard
                  restaurant={plan.selectedItem.restaurant}
                  handoffStatus={plan.handoffStatus}
                  handoffOpenedAt={plan.handoffOpenedAt}
                  busy={busyAction === 'handoff'}
                  onHandoffAction={(action) => void handleHandoffAction(action)}
                  onCopyContact={(text) => void handleCopyContact(text)}
                />
              </div>
            </div>
          ) : null}
        </div>
      </Container>
    </section>
  );
}
