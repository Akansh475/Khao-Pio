import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Layers, Server } from 'lucide-react';
import {
  PRODUCT_IDENTITY,
  SQUAD_MODULES,
  type HealthCheckData
} from '@squadchoice/shared';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../services/apiClient';
import {
  Badge,
  Button,
  Card,
  Container,
  ModuleIcon,
  SectionHeader
} from '../components/ui';
import './LandingPage.css';

interface ApiStatusState {
  loading: boolean;
  health: HealthCheckData | null;
  error: string | null;
}

const WORKFLOW_STEPS = [
  {
    step: '01 / GATHER',
    title: 'Align cravings & constraints',
    description:
      'Every squad member shares dietary needs, budget comfort, and dining mood in one place instead of scattered messages.'
  },
  {
    step: '02 / DECIDE',
    title: 'Synthesize fair options',
    description:
      'SquadDine and SquadAI narrow down choices that respect the whole table so decisions take minutes, not debates.'
  },
  {
    step: '03 / ORDER & SETTLE',
    title: 'Coordinate carts & splits',
    description:
      'SquadOrder unites group selections while SquadPay keeps itemized splits and settlement crystal clear.'
  }
] as const;

export function LandingPage() {
  const { status } = useAuth();
  const [apiState, setApiState] = useState<ApiStatusState>({
    loading: true,
    health: null,
    error: null
  });

  useEffect(() => {
    const controller = new AbortController();

    apiClient
      .getHealth(controller.signal)
      .then((health) => {
        setApiState({ loading: false, health, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message = err instanceof Error ? err.message : 'API unreachable';
        setApiState({ loading: false, health: null, error: message });
      });

    return () => controller.abort();
  }, []);

  return (
    <>
      <section className="sc-hero" aria-labelledby="hero-title">
        <div className="sc-hero__backdrop" aria-hidden="true" />
        <Container>
          <div className="sc-hero__grid">
            <div className="sc-hero__copy">
              <Badge tone="coral">Part 2 • Auth, Profiles &amp; Squads</Badge>
              <h1 id="hero-title">{PRODUCT_IDENTITY.tagline}</h1>
              <p className="sc-hero__lead">{PRODUCT_IDENTITY.description}</p>
              <div className="sc-hero__actions">
                {status === 'authenticated' ? (
                  <Button to="/groups" size="lg" variant="primary">
                    Open My Groups
                    <ArrowRight size={18} aria-hidden="true" />
                  </Button>
                ) : (
                  <Button to="/register" size="lg" variant="primary">
                    Create Your Squad
                    <ArrowRight size={18} aria-hidden="true" />
                  </Button>
                )}
                <Button href="#pillars" size="lg" variant="secondary">
                  Explore the 4 Pillars
                </Button>
              </div>
            </div>

            <aside className="sc-hero__board" aria-label="SquadChoice module ecosystem">
              <div className="sc-hero__board-head">
                <span className="sc-hero__board-title">SquadChoice Ecosystem</span>
                <Badge tone="sage">4 Modular Engines</Badge>
              </div>

              <ul className="sc-hero__flow-list">
                {SQUAD_MODULES.map((mod) => (
                  <li key={mod.id} className="sc-hero__flow-item">
                    <span className={`sc-hero__flow-icon sc-hero__flow-icon--${mod.accent}`}>
                      <ModuleIcon moduleId={mod.id} size={18} />
                    </span>
                    <div className="sc-hero__flow-meta">
                      <span className="sc-hero__flow-name">{mod.name}</span>
                      <span className="sc-hero__flow-summary">{mod.summary}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        </Container>
      </section>

      <section id="pillars" className="sc-section sc-section--tinted" aria-labelledby="pillars-heading">
        <Container>
          <SectionHeader
            eyebrow="Core Product Pillars"
            title="Four focused modules, built to work together"
            description="Each pillar has a clean domain boundary, shared TypeScript contracts, and dedicated routing ready for upcoming feature phases."
            headingId="pillars-heading"
          />

          <div className="sc-pillars-grid">
            {SQUAD_MODULES.map((mod) => (
              <Card key={mod.id} interactive className="sc-pillar-card">
                <div className="sc-pillar-card__top">
                  <div className="sc-pillar-card__head">
                    <span className={`sc-pillar-card__icon sc-pillar-card__icon--${mod.accent}`}>
                      <ModuleIcon moduleId={mod.id} size={22} />
                    </span>
                    <Badge tone={mod.accent}>{mod.stage === 'foundation' ? 'Scaffolded' : 'Planned'}</Badge>
                  </div>

                  <div>
                    <h3>{mod.name}</h3>
                    <p className="sc-pillar-card__summary">{mod.summary}</p>
                  </div>

                  <p className="sc-pillar-card__desc">{mod.description}</p>

                  <ul className="sc-pillar-card__list">
                    {mod.capabilities.map((cap) => (
                      <li key={cap} className="sc-pillar-card__list-item">
                        <CheckCircle2 size={14} aria-hidden="true" />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button to={mod.route} variant="secondary" size="sm">
                  Open {mod.name}
                  <ArrowRight size={14} aria-hidden="true" />
                </Button>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      <section id="workflow" className="sc-section" aria-labelledby="workflow-heading">
        <Container>
          <SectionHeader
            eyebrow="Shared Table Flow"
            title="Designed around how groups actually decide"
            description="No endless polls or fragmented receipts. SquadChoice structures the entire group meal journey from discovery to settlement."
            headingId="workflow-heading"
          />

          <div className="sc-workflow-grid">
            {WORKFLOW_STEPS.map((item) => (
              <Card key={item.step} className="sc-step-card">
                <span className="sc-step-card__num">{item.step}</span>
                <h3>{item.title}</h3>
                <p className="sc-step-card__desc">{item.description}</p>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      <section id="architecture" className="sc-section sc-section--tinted" aria-labelledby="arch-heading">
        <Container>
          <SectionHeader
            eyebrow="Part 1 Foundation"
            title="Modular full-stack architecture ready to scale"
            description="Frontend routing, layered design tokens, Express API structure, environment validation, and PostgreSQL configuration are wired and verified."
            headingId="arch-heading"
          />

          <div className="sc-arch-grid">
            <Card elevated>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                <Layers size={20} aria-hidden="true" />
                <h3>Workspace Architecture</h3>
              </div>
              <div className="sc-status-list">
                <div className="sc-status-row">
                  <span className="sc-status-row__label">Frontend</span>
                  <span className="sc-status-row__value">React 19 + Vite + TypeScript</span>
                </div>
                <div className="sc-status-row">
                  <span className="sc-status-row__label">Backend</span>
                  <span className="sc-status-row__value">Express 5 + Zod + TypeScript</span>
                </div>
                <div className="sc-status-row">
                  <span className="sc-status-row__label">Shared Contracts</span>
                  <span className="sc-status-row__value">@squadchoice/shared</span>
                </div>
                <div className="sc-status-row">
                  <span className="sc-status-row__label">Database Ready</span>
                  <span className="sc-status-row__value">PostgreSQL Pool Scaffold (pg)</span>
                </div>
              </div>
            </Card>

            <Card elevated>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                  <Server size={20} aria-hidden="true" />
                  <h3>API Health Probe</h3>
                </div>
                {apiState.loading ? (
                  <Badge tone="neutral">Checking…</Badge>
                ) : apiState.health ? (
                  <Badge tone="sage">Connected</Badge>
                ) : (
                  <Badge tone="amber">Standby</Badge>
                )}
              </div>

              <div className="sc-status-list">
                <div className="sc-status-row">
                  <span className="sc-status-row__label">Endpoint</span>
                  <span className="sc-status-row__value">GET /api/v1/health</span>
                </div>
                <div className="sc-status-row">
                  <span className="sc-status-row__label">API Status</span>
                  <span className="sc-status-row__value">
                    {apiState.loading
                      ? 'probing'
                      : apiState.health
                        ? `${apiState.health.status} (${apiState.health.environment})`
                        : 'offline / preview mode'}
                  </span>
                </div>
                <div className="sc-status-row">
                  <span className="sc-status-row__label">Database State</span>
                  <span className="sc-status-row__value">
                    {apiState.health ? apiState.health.database.state : 'unconfigured'}
                  </span>
                </div>
              </div>
            </Card>
          </div>
        </Container>
      </section>
    </>
  );
}
