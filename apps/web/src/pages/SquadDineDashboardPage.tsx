import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Compass,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
  Users,
  UtensilsCrossed
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { DiningPlanDto, GroupSummaryDto } from '@squadchoice/shared';
import { useAuth } from '../context/AuthContext';
import { useActiveGroup } from '../context/GroupContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Container,
  LoadingSkeleton
} from '../components/ui';
import './SquadDinePages.css';

function formatPlanStatusLabel(status: DiningPlanDto['status']): {
  label: string;
  tone: 'neutral' | 'coral' | 'amber' | 'sage' | 'cobalt';
} {
  switch (status) {
    case 'DRAFT':
      return { label: 'Plan Created', tone: 'neutral' };
    case 'SHORTLISTED':
      return { label: 'AI Shortlisted', tone: 'cobalt' };
    case 'VOTING':
      return { label: 'Voting Active', tone: 'amber' };
    case 'RESTAURANT_SELECTED':
      return { label: 'Winner Selected', tone: 'sage' };
    case 'HANDOFF_INITIATED':
      return { label: 'Booking Handoff', tone: 'coral' };
  }
}

export function SquadDineDashboardPage() {
  const { status } = useAuth();
  const { activeGroupId, setActiveGroupId } = useActiveGroup();
  const initialActiveGroupIdRef = useRef(activeGroupId);
  const navigate = useNavigate();
  const groupSelectId = useId();

  const [groups, setGroups] = useState<GroupSummaryDto[]>([]);
  const [plans, setPlans] = useState<DiningPlanDto[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [groupRes, planRes] = await Promise.all([
        apiClient.groups.list(signal),
        apiClient.dine.listMyPlans(signal)
      ]);
      const groupList = Array.isArray(groupRes?.groups) ? groupRes.groups : [];
      const planList = Array.isArray(planRes?.plans) ? planRes.plans : [];
      setGroups(groupList);
      setPlans(planList);
      const preferredId = initialActiveGroupIdRef.current;
      const preferred =
        (preferredId ? groupList.find((g) => g.id === preferredId) : undefined) ??
        groupList.find((g) => g.role === 'HOST') ??
        groupList[0];
      if (preferred) {
        setSelectedGroupId((prev) =>
          prev && groupList.some((g) => g.id === prev) ? prev : preferred.id
        );
      }
    } catch (err) {
      if (signal?.aborted) return;
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load SquadDine workspace.'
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

  const selectedGroup = groups.find((g) => g.id === selectedGroupId) ?? null;

  return (
    <section className="sc-dine-page" aria-labelledby="squaddine-heading">
      <Container>
        <Card elevated className="sc-dine-hero">
          <div className="sc-dine-hero__header">
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                <Badge tone="cobalt">SquadDine • Dining Orchestration</Badge>
                <Badge tone="sage">SquadAI Powered</Badge>
              </div>
              <h1
                id="squaddine-heading"
                style={{ fontSize: 'var(--text-h2)', marginBlockStart: 'var(--space-3)' }}
              >
                Group restaurant discovery, fair shortlists &amp; dining plans.
              </h1>
              <p
                style={{
                  color: 'var(--text-secondary)',
                  marginBlockStart: 'var(--space-2)',
                  maxInlineSize: '65ch'
                }}
              >
                Pick an existing squad, set your dining date and budget, gather member
                constraints with SquadAI, discover compatible venues, vote together, review
                estimated costs, and hand off to external booking.
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
              <Button to="/dine/discover" variant="secondary" size="md">
                <Compass size={16} aria-hidden="true" />
                Explore Restaurants
              </Button>
              {status === 'authenticated' && selectedGroup && selectedGroup.role === 'HOST' ? (
                <Button to={`/groups/${selectedGroup.id}/dine/new`} variant="primary" size="md">
                  <Plus size={16} aria-hidden="true" />
                  Create Dining Plan
                </Button>
              ) : null}
            </div>
          </div>

          <ol className="sc-dine-steps" aria-label="SquadDine workflow steps">
            <li className="sc-dine-step">
              <strong>1. Group &amp; Plan</strong>
              <span>Date, area, headcount &amp; budget</span>
            </li>
            <li className="sc-dine-step">
              <strong>2. SquadAI Constraints</strong>
              <span>Allergies, diets &amp; preferences</span>
            </li>
            <li className="sc-dine-step">
              <strong>3. Discover &amp; Shortlist</strong>
              <span>Hard-constraint safe venues</span>
            </li>
            <li className="sc-dine-step">
              <strong>4. Group Voting</strong>
              <span>One vote per squad member</span>
            </li>
            <li className="sc-dine-step">
              <strong>5. Cost &amp; Handoff</strong>
              <span>Estimates &amp; external booking</span>
            </li>
          </ol>
        </Card>

        {status !== 'authenticated' ? (
          <Card elevated style={{ gap: 'var(--space-4)' }}>
            <h2>Ready to plan dinner with your squad?</h2>
            <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
              Browse the restaurant catalog right now, or sign in to create a group dining plan,
              collect SquadAI dietary constraints, and run a group vote.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
              <Button to="/dine/discover" variant="secondary">
                <Compass size={16} aria-hidden="true" />
                Browse Restaurants
              </Button>
              <Button to="/login" variant="primary">
                Sign in to Continue
                <ArrowRight size={16} aria-hidden="true" />
              </Button>
            </div>
          </Card>
        ) : loading ? (
          <LoadingSkeleton cards={2} label="Loading your groups and dining plans" />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
            {error ? (
              <AlertBanner tone="error" title="Could not load SquadDine workspace">
                <p style={{ margin: '0 0 var(--space-2)' }}>{error}</p>
                <Button type="button" variant="secondary" size="sm" onClick={() => void loadWorkspace()}>
                  <RefreshCw size={14} aria-hidden="true" />
                  Retry
                </Button>
              </AlertBanner>
            ) : null}

            <Card elevated style={{ gap: 'var(--space-4)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <Users size={18} aria-hidden="true" />
                <h2 style={{ margin: 0 }}>Start a New Dining Plan</h2>
              </div>

              {groups.length === 0 ? (
                <AlertBanner tone="warning" title="No groups yet">
                  Create or join a squad first so SquadDine can gather member constraints and run
                  group voting.{' '}
                  <Button to="/groups" variant="secondary" size="sm" style={{ marginInlineStart: '0.5rem' }}>
                    Go to Groups
                  </Button>
                </AlertBanner>
              ) : (
                <div className="sc-dine-form-grid" style={{ alignItems: 'end' }}>
                  <div>
                    <label htmlFor={groupSelectId} className="sc-field__label" style={{ display: 'block', marginBlockEnd: '0.35rem' }}>
                      Select existing group
                    </label>
                    <select
                      id={groupSelectId}
                      className="sc-dine-select"
                      value={selectedGroupId}
                      onChange={(e) => {
                        setSelectedGroupId(e.target.value);
                        setActiveGroupId(e.target.value || null);
                      }}
                    >
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} ({g.memberCount} members • {g.role})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                    {selectedGroup?.role === 'HOST' ? (
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() => navigate(`/groups/${selectedGroup.id}/dine/new`)}
                      >
                        <Plus size={16} aria-hidden="true" />
                        Create Dining Plan for {selectedGroup.name}
                      </Button>
                    ) : (
                      <AlertBanner tone="warning">
                        Only the group HOST can create a new dining plan for{' '}
                        <strong>{selectedGroup?.name}</strong>. You can vote and participate in plans
                        started by the host.
                      </AlertBanner>
                    )}

                    {selectedGroup ? (
                      <>
                        <Button to={`/groups/${selectedGroup.id}/preferences`} variant="secondary">
                          <Sparkles size={15} aria-hidden="true" />
                          My Preferences
                        </Button>
                        <Button to={`/groups/${selectedGroup.id}`} variant="ghost">
                          Group Dashboard
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              )}
            </Card>

            <section aria-labelledby="active-plans-heading">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBlockEnd: 'var(--space-4)'
                }}
              >
                <h2 id="active-plans-heading" style={{ margin: 0 }}>
                  Your Squad Dining Plans ({plans.length})
                </h2>
              </div>

              {plans.length === 0 ? (
                <Card>
                  <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
                    No dining plans created yet. Pick a group above to launch your first SquadDine
                    session.
                  </p>
                </Card>
              ) : (
                <div className="sc-dine-grid-2">
                  {plans.map((plan) => {
                    const statusBadge = formatPlanStatusLabel(plan.status);
                    return (
                      <Card key={plan.id} elevated style={{ gap: 'var(--space-3)' }}>
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 'var(--space-2)'
                          }}
                        >
                          <Badge tone={statusBadge.tone}>{statusBadge.label}</Badge>
                          <Badge tone="neutral">{plan.groupName}</Badge>
                        </div>

                        <div>
                          <h3 style={{ margin: 0 }}>{plan.title}</h3>
                          {plan.occasion ? (
                            <p
                              style={{
                                margin: '0.25rem 0 0',
                                fontSize: 'var(--text-xs)',
                                color: 'var(--text-muted)'
                              }}
                            >
                              Occasion: {plan.occasion}
                            </p>
                          ) : null}
                        </div>

                        <div className="sc-restaurant-card__meta">
                          <span className="sc-restaurant-card__meta-item">
                            <Calendar size={14} aria-hidden="true" />
                            {plan.diningDate} at {plan.preferredTime}
                          </span>
                          <span className="sc-restaurant-card__meta-item">
                            <MapPin size={14} aria-hidden="true" />
                            {plan.locationArea} (≤ {plan.maxDistanceKm} km)
                          </span>
                          <span className="sc-restaurant-card__meta-item">
                            <UtensilsCrossed size={14} aria-hidden="true" />
                            {plan.partySize} guests • Cap ${plan.effectiveBudgetCapPerPerson}/person
                          </span>
                        </div>

                        {plan.selectedItem ? (
                          <div
                            style={{
                              padding: 'var(--space-2) var(--space-3)',
                              borderRadius: 'var(--radius-sm)',
                              background: 'var(--accent-sage-bg)',
                              fontSize: 'var(--text-sm)',
                              fontWeight: 600
                            }}
                          >
                            Winner: {plan.selectedItem.restaurant.name} (Est. $
                            {plan.selectedItem.costEstimate.totalEstimatedPerPerson.toFixed(2)}/person)
                          </div>
                        ) : null}

                        <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'auto' }}>
                          <Button
                            to={`/groups/${plan.groupId}/dine/${plan.id}`}
                            variant="primary"
                            size="sm"
                          >
                            Open Dining Plan
                            <ArrowRight size={14} aria-hidden="true" />
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </Container>
    </section>
  );
}
