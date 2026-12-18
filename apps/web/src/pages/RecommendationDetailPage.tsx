import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Compass, RefreshCw, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import { useParams } from 'react-router-dom';
import type { RecommendationSessionDto } from '@squadchoice/shared';
import { useActiveGroup } from '../context/GroupContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import { AlertBanner, Badge, Button, Card, Container } from '../components/ui';

export function RecommendationDetailPage() {
  const { groupId, sessionId } = useParams<{ groupId: string; sessionId: string }>();
  const { activeGroup, setActiveGroupId } = useActiveGroup();
  const [session, setSession] = useState<RecommendationSessionDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSession = useCallback(
    async (signal?: AbortSignal) => {
      if (!groupId || !sessionId) return;
      setLoading(true);
      setError(null);
      setActiveGroupId(groupId);
      try {
        const res = await apiClient.squadAi.getRecommendationSession(groupId, sessionId, signal);
        setSession(res.session);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : 'Unable to load recommendation explanation.'
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [groupId, sessionId, setActiveGroupId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadSession(controller.signal);
    return () => controller.abort();
  }, [loadSession]);

  if (loading) {
    return (
      <section style={{ paddingBlock: 'var(--space-12)' }}>
        <Container narrow>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading recommendation report…</p>
          </Card>
        </Container>
      </section>
    );
  }

  if (error || !session || !groupId) {
    return (
      <section style={{ paddingBlock: 'var(--space-12)' }}>
        <Container narrow>
          <Button to={groupId ? `/groups/${groupId}/ai` : '/groups'} variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to SquadAI
          </Button>
          <div style={{ marginBlockStart: 'var(--space-4)' }}>
            <AlertBanner tone="error" title="Could not load recommendation report">
              <p style={{ margin: '0 0 var(--space-3)' }}>
                {error ?? 'Recommendation report not found.'}
              </p>
              {groupId && sessionId ? (
                <Button type="button" variant="secondary" size="sm" onClick={() => void loadSession()}>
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

  const effectiveCap = session.summarySnapshot.hardConstraints.effectiveMaxBudgetPerPerson;
  const isHost = activeGroup?.id === groupId ? activeGroup.role === 'HOST' : true;

  return (
    <section style={{ paddingBlock: 'clamp(2rem, 5vw, 4rem)' }} aria-labelledby="rec-detail-title">
      <Container narrow>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 'var(--space-2)', marginBlockEnd: 'var(--space-5)' }}>
          <Button to={`/groups/${groupId}/ai`} variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to SquadAI Dashboard
          </Button>
          <Button to={`/groups/${groupId}`} variant="ghost" size="sm">
            Group Dashboard
          </Button>
        </div>

        <Card elevated style={{ gap: 'var(--space-4)', marginBlockEnd: 'var(--space-6)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Badge tone={session.mode === 'ai' ? 'sage' : 'amber'}>
              {session.mode === 'ai' ? session.providerLabel : 'Deterministic Fallback Engine'}
            </Badge>
            <Badge tone="neutral">{session.ecosystem}</Badge>
          </div>

          <h1 id="rec-detail-title" style={{ fontSize: 'var(--text-h2)' }}>
            Recommendation Session Breakdown
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>
            Generated on {new Date(session.createdAt).toLocaleString()} for{' '}
            {session.summarySnapshot.groupName} ({session.summarySnapshot.totalMembers} members,
            effective cap ${effectiveCap}/person).
          </p>
        </Card>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          {session.results.map((item) => {
            const dineQs = new URLSearchParams({
              cuisine: item.cuisine,
              budget: String(effectiveCap),
              recSessionId: session.id,
              recTitle: item.title
            }).toString();
            const discoverQs = new URLSearchParams({
              groupId,
              cuisine: item.cuisine,
              maxBudget: String(effectiveCap)
            }).toString();

            return (
              <Card key={item.id} style={{ gap: 'var(--space-3)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)' }}>
                  <strong>
                    #{item.rank} {item.title}
                  </strong>
                  <Badge tone="sage">{item.overallCompatibilityScore}% overall</Badge>
                </div>
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  Preference: {item.preferenceCompatibilityScore}% • Fairness: {item.fairnessScore}%
                  • Budget: {item.budgetCompatibilityScore}% • Dietary:{' '}
                  {item.dietaryCompatibilityScore}%
                </p>
                <ul style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                  {item.reasons.map((r) => (
                    <li key={r}>• {r}</li>
                  ))}
                </ul>
                {item.compromises.length > 0 ? (
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--accent-amber)' }}>
                    Compromises: {item.compromises.join(' ')}
                  </p>
                ) : null}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', paddingBlockStart: 'var(--space-2)', borderBlockStart: '1px solid var(--border-subtle)' }}>
                  {isHost ? (
                    <Button to={`/groups/${groupId}/dine/new?${dineQs}`} variant="primary" size="sm">
                      <UtensilsCrossed size={14} aria-hidden="true" />
                      Plan in SquadDine
                    </Button>
                  ) : null}
                  <Button to={`/dine/discover?${discoverQs}`} variant="secondary" size="sm">
                    <Compass size={14} aria-hidden="true" />
                    Discover Venues
                  </Button>
                  <Button to={`/order/discover?${discoverQs}`} variant="ghost" size="sm">
                    <ShoppingBag size={14} aria-hidden="true" />
                    Order Menus
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
