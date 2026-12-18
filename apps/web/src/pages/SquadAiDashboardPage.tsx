import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Compass,
  RefreshCw,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  UtensilsCrossed,
  Vote
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type {
  GroupPreferenceSummaryDto,
  OrderAiRecommendationResultDto,
  RecommendationEcosystem,
  RecommendationSessionDto
} from '@squadchoice/shared';
import { useAuth } from '../context/AuthContext';
import { useActiveGroup } from '../context/GroupContext';
import { useToast } from '../context/ToastContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import {
  AlertBanner,
  Avatar,
  Badge,
  Button,
  Card,
  Container
} from '../components/ui';
import './SquadAiDashboardPage.css';

const ECOSYSTEM_OPTIONS: ReadonlyArray<{
  value: RecommendationEcosystem;
  label: string;
}> = [
  { value: 'shared', label: 'Shared Decision' },
  { value: 'squad-dine', label: 'SquadDine Context' },
  { value: 'squad-order', label: 'SquadOrder Context' }
];

export function SquadAiDashboardPage() {
  const { groupId } = useParams<{ groupId: string }>();
  const { user } = useAuth();
  const { setActiveGroupId } = useActiveGroup();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [summary, setSummary] = useState<GroupPreferenceSummaryDto | null>(null);
  const [sessions, setSessions] = useState<RecommendationSessionDto[]>([]);
  const [orderRecs, setOrderRecs] = useState<OrderAiRecommendationResultDto | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [ecosystem, setEcosystem] = useState<RecommendationEcosystem>('shared');

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [launchingVote, setLaunchingVote] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (signal?: AbortSignal) => {
      if (!groupId) return;
      setLoading(true);
      setError(null);
      setActiveGroupId(groupId);
      try {
        const [prefRes, recRes, orderRecRes] = await Promise.all([
          apiClient.squadAi.getPreferences(groupId, signal),
          apiClient.squadAi.listRecommendations(groupId, signal),
          apiClient.order.getGroupRestaurantRecommendations(groupId, signal).catch(() => null)
        ]);
        setSummary(prefRes.summary);
        const recSessions = Array.isArray(recRes?.sessions) ? recRes.sessions : [];
        setSessions(recSessions);
        if (orderRecRes?.recommendations) {
          setOrderRecs(orderRecRes.recommendations);
        }
        if (recSessions.length > 0) {
          setActiveSessionId((prev) => prev ?? recSessions[0].id);
        }
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : 'Unable to load SquadAI dashboard.'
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
    void loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard]);

  const handleGenerate = async () => {
    if (!groupId) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await apiClient.squadAi.generateRecommendations(groupId, {
        ecosystem,
        maxResults: 5
      });
      setSessions((prev) => [res.session, ...prev]);
      setActiveSessionId(res.session.id);
      setSummary(res.session.summarySnapshot);
      notify('SquadAI generated fair group recommendations.', 'success');
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : 'Failed to generate recommendations.';
      setError(msg);
      notify(msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null;

  const currentMember = summary?.memberPreferences.find((m) => m.userId === user?.id);
  const isHost = currentMember?.role === 'HOST';

  const handleCreateVoteFromResults = async () => {
    if (!groupId || !activeSession || activeSession.results.length < 2) return;
    setLaunchingVote(true);
    try {
      const topOptions = activeSession.results.slice(0, 4).map((item) => ({
        title: item.title,
        description: `${item.cuisine} • $${item.estimatedBudgetPerPerson}/person • ${item.overallCompatibilityScore}% match`,
        recommendationResultId: item.id
      }));
      await apiClient.voting.create(groupId, {
        title: `${summary?.groupName ?? 'Squad'} Decision Vote`,
        description: `Vote on top SquadAI recommendations (${activeSession.ecosystem}).`,
        ecosystem: activeSession.ecosystem,
        options: topOptions
      });
      notify('Voting session created from SquadAI recommendations!', 'success');
      navigate(`/groups/${groupId}/voting`);
    } catch (err) {
      notify(
        err instanceof ApiClientError ? err.message : 'Unable to start voting session.',
        'error'
      );
    } finally {
      setLaunchingVote(false);
    }
  };

  if (loading) {
    return (
      <section className="sc-ai-page">
        <Container>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Analyzing squad preferences…</p>
          </Card>
        </Container>
      </section>
    );
  }

  if (error && !summary) {
    return (
      <section className="sc-ai-page">
        <Container narrow>
          <Button to={groupId ? `/groups/${groupId}` : '/groups'} variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back
          </Button>
          <div style={{ marginBlockStart: 'var(--space-4)' }}>
            <AlertBanner tone="error" title="Could not load SquadAI dashboard">
              <p style={{ margin: '0 0 var(--space-3)' }}>{error}</p>
              <Button type="button" variant="secondary" size="sm" onClick={() => void loadDashboard()}>
                <RefreshCw size={14} aria-hidden="true" />
                Retry
              </Button>
            </AlertBanner>
          </div>
        </Container>
      </section>
    );
  }

  if (!summary || !groupId) return null;

  return (
    <section className="sc-ai-page" aria-labelledby="squadai-title">
      <Container>
        <div className="sc-ai-top">
          <Button to={`/groups/${groupId}`} variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to {summary.groupName}
          </Button>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Button to={`/groups/${groupId}/preferences`} variant="secondary" size="sm">
              <SlidersHorizontal size={15} aria-hidden="true" />
              Edit My Preferences
            </Button>
            <Button to={`/groups/${groupId}/voting`} variant="secondary" size="sm">
              <Vote size={15} aria-hidden="true" />
              Group Voting
            </Button>
          </div>
        </div>

        <Card elevated className="sc-ai-hero">
          <div className="sc-ai-hero__head">
            <div>
              <Badge tone="sage">SquadAI • Shared Decision Engine</Badge>
              <h1
                id="squadai-title"
                style={{ fontSize: 'var(--text-h2)', marginBlockStart: 'var(--space-2)' }}
              >
                {summary.groupName} Compatibility &amp; Recommendations
              </h1>
              <p style={{ color: 'var(--text-secondary)', marginBlockStart: 'var(--space-1)', maxInlineSize: '64ch' }}>
                Hard constraints (allergies, strict diets, and lowest individual budget) are
                enforced before fairness scoring evaluates the whole table.
              </p>
            </div>
          </div>

          <div className="sc-ai-controls">
            <div className="sc-ai-ecosystem-pills" role="group" aria-label="Target ecosystem">
              {ECOSYSTEM_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`sc-chip ${ecosystem === opt.value ? 'sc-chip--selected' : ''}`.trim()}
                  aria-pressed={ecosystem === opt.value}
                  onClick={() => setEcosystem(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <Button
              type="button"
              variant="primary"
              disabled={generating}
              onClick={handleGenerate}
            >
              <Sparkles size={16} aria-hidden="true" />
              {generating ? 'Evaluating squad…' : 'Generate Recommendations'}
            </Button>
          </div>
        </Card>

        {error ? (
          <div style={{ marginBlockEnd: 'var(--space-6)' }}>
            <AlertBanner tone="error">{error}</AlertBanner>
          </div>
        ) : null}

        <div className="sc-ai-metrics-grid">
          <Card className="sc-ai-metric-card">
            <span className="sc-ai-metric-card__label">Compatibility Index</span>
            <span className="sc-ai-metric-card__value">{summary.compatibilityIndex}%</span>
            <div className="sc-meter-track">
              <div
                className="sc-meter-fill sc-meter-fill--sage"
                style={{ inlineSize: `${summary.compatibilityIndex}%` }}
              />
            </div>
          </Card>

          <Card className="sc-ai-metric-card">
            <span className="sc-ai-metric-card__label">Effective Budget Ceiling</span>
            <span className="sc-ai-metric-card__value">
              ${summary.hardConstraints.effectiveMaxBudgetPerPerson} / person
            </span>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              Group cap: ${summary.hardConstraints.groupMaxBudgetPerPerson}
              {summary.hardConstraints.lowestIndividualBudget !== null
                ? ` • Lowest individual: $${summary.hardConstraints.lowestIndividualBudget}`
                : ''}
            </span>
          </Card>

          <Card className="sc-ai-metric-card">
            <span className="sc-ai-metric-card__label">Strictest Dietary Floor</span>
            <span className="sc-ai-metric-card__value" style={{ textTransform: 'capitalize' }}>
              {summary.hardConstraints.dietaryFloor}
            </span>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              {summary.submittedCount} of {summary.totalMembers} members submitted preferences
            </span>
          </Card>

          <Card className="sc-ai-metric-card">
            <span className="sc-ai-metric-card__label">Hard Allergies &amp; Rules</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBlockStart: '0.25rem' }}>
              {[
                ...summary.hardConstraints.allergies,
                ...summary.hardConstraints.strictDietaryRestrictions
              ].length > 0 ? (
                [
                  ...summary.hardConstraints.allergies,
                  ...summary.hardConstraints.strictDietaryRestrictions
                ].map((rule) => (
                  <Badge key={rule} tone="coral">
                    {rule}
                  </Badge>
                ))
              ) : (
                <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                  None reported
                </span>
              )}
            </div>
          </Card>
        </div>

        <div className="sc-ai-two-col">
          <Card elevated style={{ gap: 'var(--space-4)' }}>
            <h2>Group Soft Preferences</h2>
            <div className="sc-freq-list">
              {summary.softPreferences.rankedCuisines.length > 0 ? (
                summary.softPreferences.rankedCuisines.slice(0, 6).map((item) => (
                  <div key={item.name} className="sc-freq-row">
                    <div className="sc-freq-row__head">
                      <strong>{item.name}</strong>
                      <span>
                        {item.count}/{summary.totalMembers} ({item.share}%)
                      </span>
                    </div>
                    <div className="sc-meter-track">
                      <div className="sc-meter-fill" style={{ inlineSize: `${item.share}%` }} />
                    </div>
                  </div>
                ))
              ) : (
                <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>
                  No cuisine preferences submitted yet. Encourage members to fill in their
                  preferences.
                </p>
              )}
            </div>

            {summary.softPreferences.rankedFoodCategories.length > 0 ? (
              <div style={{ paddingBlockStart: 'var(--space-3)', borderBlockStart: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--text-muted)' }}>
                  Preferred Categories
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBlockStart: 'var(--space-2)' }}>
                  {summary.softPreferences.rankedFoodCategories.map((cat) => (
                    <Badge key={cat.name} tone="amber">
                      {cat.name} ({cat.count})
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
          </Card>

          <Card elevated style={{ gap: 'var(--space-4)' }}>
            <h2>Conflicting Preferences &amp; Constraints</h2>
            {summary.conflicts.length === 0 ? (
              <AlertBanner tone="success">
                No major preference conflicts detected across your group.
              </AlertBanner>
            ) : (
              <div className="sc-conflict-list">
                {summary.conflicts.map((conflict) => (
                  <div key={conflict.id} className="sc-conflict-item">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
                      <strong style={{ fontSize: 'var(--text-sm)' }}>{conflict.summary}</strong>
                      <Badge
                        tone={
                          conflict.severity === 'high'
                            ? 'coral'
                            : conflict.severity === 'medium'
                              ? 'amber'
                              : 'neutral'
                        }
                      >
                        {conflict.severity}
                      </Badge>
                    </div>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                      {conflict.details}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div style={{ marginBlockEnd: 'var(--space-8)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)', marginBlockEnd: 'var(--space-4)' }}>
            <div>
              <h2>Recommendation Results</h2>
              {activeSession ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)', marginBlockStart: 'var(--space-1)' }}>
                  <Badge tone={activeSession.mode === 'ai' ? 'sage' : 'amber'}>
                    {activeSession.mode === 'ai'
                      ? `AI Provider (${activeSession.providerLabel})`
                      : 'Deterministic Fallback Engine'}
                  </Badge>
                  <Badge tone="neutral">{activeSession.ecosystem}</Badge>
                </div>
              ) : null}
            </div>

            {isHost && activeSession && activeSession.results.length >= 2 ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={launchingVote}
                onClick={handleCreateVoteFromResults}
              >
                <Vote size={15} aria-hidden="true" />
                {launchingVote ? 'Creating vote…' : 'Send Top Options to Vote'}
              </Button>
            ) : null}
          </div>

          {activeSession?.fallbackReason ? (
            <div style={{ marginBlockEnd: 'var(--space-4)' }}>
              <AlertBanner tone="warning" title="Deterministic Engine Active">
                {activeSession.fallbackReason}
              </AlertBanner>
            </div>
          ) : null}

          {!activeSession ? (
            <Card style={{ gap: 'var(--space-3)', alignItems: 'flex-start' }}>
              <h3>No recommendation runs yet</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>
                Click &ldquo;Generate Recommendations&rdquo; above to score compatible options for
                your group with full constraint safety and fairness explanations.
              </p>
            </Card>
          ) : activeSession.results.length === 0 ? (
            <AlertBanner tone="warning" title="No safe options matched every constraint">
              The combined allergies, strict restrictions, and budget ceiling excluded all
              concepts. Try adjusting budget or reviewing individual restrictions.
            </AlertBanner>
          ) : (
            <div className="sc-rec-list">
              {activeSession.results.map((item) => (
                <Card key={item.id} elevated className="sc-rec-card">
                  <div className="sc-rec-card__head">
                    <div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
                        <Badge tone="coral">#{item.rank}</Badge>
                        <Badge tone="neutral">{item.cuisine}</Badge>
                        <Badge tone="neutral">{item.category}</Badge>
                        <Badge tone="cobalt">~${item.estimatedBudgetPerPerson}/person</Badge>
                      </div>
                      <h3 style={{ marginBlockStart: 'var(--space-2)' }}>{item.title}</h3>
                      <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBlockStart: '0.25rem' }}>
                        Satisfies {item.membersSatisfiedCount} of {item.totalMembersEvaluated} members
                        {item.excludedAllergens.length > 0
                          ? ` • Allergen-safe (${item.excludedAllergens.join(', ')})`
                          : ''}
                      </p>
                    </div>

                    <div className="sc-rec-score-pill">
                      <strong>{item.overallCompatibilityScore}%</strong>
                      <span>Match</span>
                    </div>
                  </div>

                  <div className="sc-rec-breakdown">
                    <div className="sc-rec-breakdown__item">
                      <span>Preference Fit: <strong>{item.preferenceCompatibilityScore}%</strong></span>
                      <div className="sc-meter-track">
                        <div
                          className="sc-meter-fill"
                          style={{ inlineSize: `${item.preferenceCompatibilityScore}%` }}
                        />
                      </div>
                    </div>
                    <div className="sc-rec-breakdown__item">
                      <span>Fairness Score: <strong>{item.fairnessScore}%</strong></span>
                      <div className="sc-meter-track">
                        <div
                          className="sc-meter-fill sc-meter-fill--sage"
                          style={{ inlineSize: `${item.fairnessScore}%` }}
                        />
                      </div>
                    </div>
                    <div className="sc-rec-breakdown__item">
                      <span>Budget Fit: <strong>{item.budgetCompatibilityScore}%</strong></span>
                      <div className="sc-meter-track">
                        <div
                          className="sc-meter-fill sc-meter-fill--cobalt"
                          style={{ inlineSize: `${item.budgetCompatibilityScore}%` }}
                        />
                      </div>
                    </div>
                    <div className="sc-rec-breakdown__item">
                      <span>Dietary Fit: <strong>{item.dietaryCompatibilityScore}%</strong></span>
                      <div className="sc-meter-track">
                        <div
                          className="sc-meter-fill sc-meter-fill--amber"
                          style={{ inlineSize: `${item.dietaryCompatibilityScore}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="sc-rec-explain-grid">
                    <div>
                      <strong style={{ fontSize: 'var(--text-xs)', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                        Why Recommended
                      </strong>
                      <ul className="sc-rec-explain-list" style={{ marginBlockStart: 'var(--space-2)' }}>
                        {item.reasons.map((reason) => (
                          <li key={reason} style={{ display: 'flex', gap: 'var(--space-2)' }}>
                            <CheckCircle2 size={15} aria-hidden="true" style={{ flexShrink: 0, marginBlockStart: '0.2rem', color: 'var(--accent-sage)' }} />
                            <span>{reason}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <strong style={{ fontSize: 'var(--text-xs)', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                        Compromises &amp; Trade-offs
                      </strong>
                      {item.compromises.length > 0 ? (
                        <ul className="sc-rec-explain-list" style={{ marginBlockStart: 'var(--space-2)' }}>
                          {item.compromises.map((comp) => (
                            <li key={comp} style={{ display: 'flex', gap: 'var(--space-2)' }}>
                              <AlertTriangle size={15} aria-hidden="true" style={{ flexShrink: 0, marginBlockStart: '0.2rem', color: 'var(--accent-amber)' }} />
                              <span>{comp}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', marginBlockStart: 'var(--space-2)' }}>
                          No major compromises required for this option.
                        </p>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)', paddingBlockStart: 'var(--space-3)', borderBlockStart: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                      {(() => {
                        const effectiveCap = summary.hardConstraints.effectiveMaxBudgetPerPerson;
                        const dineQs = new URLSearchParams({
                          cuisine: item.cuisine,
                          budget: String(effectiveCap),
                          recSessionId: activeSession.id,
                          recTitle: item.title
                        }).toString();
                        const discoverQs = new URLSearchParams({
                          groupId,
                          cuisine: item.cuisine,
                          maxBudget: String(effectiveCap),
                          ...(summary.hardConstraints.dietaryFloor !== 'omnivore'
                            ? { dietaryStyle: summary.hardConstraints.dietaryFloor }
                            : {}),
                          ...(summary.hardConstraints.allergies.length > 0
                            ? { excludedAllergens: summary.hardConstraints.allergies.join(',') }
                            : {})
                        }).toString();
                        const matchedRestaurant = orderRecs?.restaurantRecommendations.find(
                          (rec) =>
                            rec.restaurant.cuisine.toLowerCase() === item.cuisine.toLowerCase()
                        );
                        const orderDiscoverQs = new URLSearchParams({
                          groupId,
                          cuisine: item.cuisine,
                          maxBudget: String(effectiveCap)
                        }).toString();

                        return (
                          <>
                            {isHost ? (
                              <Button
                                to={`/groups/${groupId}/dine/new?${dineQs}`}
                                variant="primary"
                                size="sm"
                              >
                                <UtensilsCrossed size={14} aria-hidden="true" />
                                Plan in SquadDine
                              </Button>
                            ) : null}
                            <Button
                              to={`/dine/discover?${discoverQs}`}
                              variant="secondary"
                              size="sm"
                            >
                              <Compass size={14} aria-hidden="true" />
                              Discover Venues
                            </Button>
                            {isHost && matchedRestaurant ? (
                              <Button
                                to={`/groups/${groupId}/order/new?restaurantId=${encodeURIComponent(matchedRestaurant.restaurant.id)}&recSessionId=${encodeURIComponent(activeSession.id)}`}
                                variant="secondary"
                                size="sm"
                              >
                                <ShoppingBag size={14} aria-hidden="true" />
                                Order from {matchedRestaurant.restaurant.name}
                              </Button>
                            ) : (
                              <Button
                                to={`/order/discover?${orderDiscoverQs}`}
                                variant="ghost"
                                size="sm"
                              >
                                <ShoppingBag size={14} aria-hidden="true" />
                                Order Menus
                              </Button>
                            )}
                          </>
                        );
                      })()}
                    </div>

                    <Link
                      to={`/groups/${groupId}/ai/recommendations/${activeSession.id}`}
                      style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--accent-primary)' }}
                    >
                      View full session report →
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>

        {orderRecs && orderRecs.restaurantRecommendations.length > 0 ? (
          <div style={{ marginBlockEnd: 'var(--space-8)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)', marginBlockEnd: 'var(--space-4)' }}>
              <div>
                <h2 style={{ margin: 0 }}>Constraint-Verified Venue Matches</h2>
                <p style={{ margin: '0.25rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                  Restaurants verified against {summary.groupName}&apos;s allergies, dietary floor, and $
                  {summary.hardConstraints.effectiveMaxBudgetPerPerson}/person ceiling.
                </p>
              </div>
            </div>

            <div style={{ display: 'grid', gap: 'var(--space-4)', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 19rem), 1fr))' }}>
              {orderRecs.restaurantRecommendations.slice(0, 3).map((rec) => (
                <Card key={rec.restaurant.id} elevated style={{ gap: 'var(--space-3)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)' }}>
                    <Badge tone="sage">{rec.compatibilityScore}% Match</Badge>
                    <Badge tone="neutral">{rec.restaurant.cuisine}</Badge>
                  </div>
                  <div>
                    <h3 style={{ margin: 0 }}>{rec.restaurant.name}</h3>
                    <p style={{ margin: '0.25rem 0 0', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                      ~${rec.restaurant.estimatedPricePerPerson}/person • {rec.reasons[0] ?? 'Safe for group constraints'}
                    </p>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginTop: 'auto' }}>
                    {isHost ? (
                      <Button
                        to={`/groups/${groupId}/order/new?restaurantId=${encodeURIComponent(rec.restaurant.id)}`}
                        variant="primary"
                        size="sm"
                      >
                        <ShoppingBag size={14} aria-hidden="true" />
                        Start SquadOrder
                      </Button>
                    ) : null}
                    {isHost ? (
                      <Button
                        to={`/groups/${groupId}/dine/new?cuisine=${encodeURIComponent(rec.restaurant.cuisine)}&budget=${summary.hardConstraints.effectiveMaxBudgetPerPerson}&recTitle=${encodeURIComponent(rec.restaurant.name)}`}
                        variant="secondary"
                        size="sm"
                      >
                        <UtensilsCrossed size={14} aria-hidden="true" />
                        Plan SquadDine
                      </Button>
                    ) : null}
                    <Button
                      to={`/dine/restaurants/${encodeURIComponent(rec.restaurant.id)}?groupId=${groupId}`}
                      variant="ghost"
                      size="sm"
                    >
                      Details
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        ) : null}

        <div>
          <h2 style={{ marginBlockEnd: 'var(--space-4)' }}>Individual Member Summaries</h2>
          <div style={{ display: 'grid', gap: 'var(--space-4)', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 17rem), 1fr))' }}>
            {summary.memberPreferences.map((member) => (
              <Card key={member.userId} style={{ gap: 'var(--space-2)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                    <Avatar name={member.fullName} avatarUrl={member.avatarUrl} size="sm" />
                    <strong>{member.fullName}</strong>
                  </div>
                  <Badge tone="neutral">{member.dietaryStyle}</Badge>
                </div>
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                  Budget:{' '}
                  {member.maxIndividualBudget !== null
                    ? `$${member.maxIndividualBudget}`
                    : 'Group default'}
                </span>
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                  Cuisines:{' '}
                  {member.preferredCuisines.length > 0
                    ? member.preferredCuisines.join(', ')
                    : 'Flexible'}
                </span>
              </Card>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}
