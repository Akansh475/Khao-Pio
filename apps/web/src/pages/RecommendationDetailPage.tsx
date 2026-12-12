import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useParams } from 'react-router-dom';
import type { RecommendationSessionDto } from '@squadchoice/shared';
import { apiClient, ApiClientError } from '../services/apiClient';
import { AlertBanner, Badge, Button, Card, Container } from '../components/ui';

export function RecommendationDetailPage() {
  const { groupId, sessionId } = useParams<{ groupId: string; sessionId: string }>();
  const [session, setSession] = useState<RecommendationSessionDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!groupId || !sessionId) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    apiClient.squadAi
      .getRecommendationSession(groupId, sessionId, controller.signal)
      .then((res) => setSession(res.session))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : 'Unable to load recommendation explanation.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [groupId, sessionId]);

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
            <AlertBanner tone="error">{error ?? 'Recommendation report not found.'}</AlertBanner>
          </div>
        </Container>
      </section>
    );
  }

  return (
    <section style={{ paddingBlock: 'clamp(2rem, 5vw, 4rem)' }} aria-labelledby="rec-detail-title">
      <Container narrow>
        <div style={{ marginBlockEnd: 'var(--space-5)' }}>
          <Button to={`/groups/${groupId}/ai`} variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to SquadAI Dashboard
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
            effective cap ${session.summarySnapshot.hardConstraints.effectiveMaxBudgetPerPerson}
            /person).
          </p>
        </Card>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          {session.results.map((item) => (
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
            </Card>
          ))}
        </div>
      </Container>
    </section>
  );
}
