import { useId } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Users,
  UtensilsCrossed
} from 'lucide-react';
import { SQUAD_MODULES } from '@squadchoice/shared';
import { useAuth } from '../context/AuthContext';
import { useActiveGroup } from '../context/GroupContext';
import { AlertBanner, Badge, Button, Card, Container, ModuleIcon } from '../components/ui';
import './ModulePreviewPage.css';

const SQUAD_AI_MODULE = SQUAD_MODULES.find((m) => m.id === 'squad-ai')!;

export function SquadAiHubPage() {
  const { status } = useAuth();
  const { groups, activeGroup, activeGroupId, setActiveGroupId, loadingGroups, groupsError, refreshGroups } =
    useActiveGroup();
  const selectId = useId();

  const selectedGroup = activeGroup ?? groups[0] ?? null;

  return (
    <section className="sc-module-page" aria-labelledby="module-title">
      <Container narrow>
        <div className="sc-module-page__header">
          <Badge tone={SQUAD_AI_MODULE.accent}>
            <ModuleIcon moduleId={SQUAD_AI_MODULE.id} size={14} />
            {SQUAD_AI_MODULE.name} • Active Decision Engine
          </Badge>

          <h1 id="module-title">{SQUAD_AI_MODULE.summary}</h1>
          <p className="sc-module-page__lead">{SQUAD_AI_MODULE.description}</p>
        </div>

        <div className="sc-module-page__grid">
          <Card elevated style={{ gap: 'var(--space-4)' }}>
            <h2>Launch SquadAI for Your Group</h2>
            {status !== 'authenticated' ? (
              <>
                <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
                  Sign in to aggregate group preferences, enforce strict allergies and individual
                  budget ceilings, and send recommendations directly into SquadDine or SquadOrder.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                  <Button to="/login?redirect=%2Fai" variant="primary" size="sm">
                    Sign in to Use SquadAI
                    <ArrowRight size={15} aria-hidden="true" />
                  </Button>
                  <Button to="/register?redirect=%2Fai" variant="secondary" size="sm">
                    Create Account
                  </Button>
                </div>
              </>
            ) : loadingGroups ? (
              <p style={{ color: 'var(--text-secondary)', margin: 0 }}>Loading your groups…</p>
            ) : groupsError ? (
              <AlertBanner tone="error" title="Could not load groups">
                <p style={{ margin: '0 0 var(--space-2)' }}>{groupsError}</p>
                <Button type="button" variant="secondary" size="sm" onClick={() => void refreshGroups()}>
                  Retry
                </Button>
              </AlertBanner>
            ) : groups.length === 0 || !selectedGroup ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
                  Create or join a group first so SquadAI can combine everyone&apos;s dietary
                  constraints, budgets, and cravings.
                </p>
                <div>
                  <Button to="/groups" variant="primary" size="sm">
                    <Users size={15} aria-hidden="true" />
                    Go to Groups
                  </Button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <div>
                  <label
                    htmlFor={selectId}
                    className="sc-field__label"
                    style={{ display: 'block', marginBlockEnd: '0.35rem' }}
                  >
                    Active Squad
                  </label>
                  <select
                    id={selectId}
                    className="sc-dine-select"
                    value={activeGroupId ?? selectedGroup.id}
                    onChange={(e) => setActiveGroupId(e.target.value)}
                  >
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.memberCount} members • {g.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                  <Button to={`/groups/${selectedGroup.id}/ai`} variant="primary" size="sm">
                    <Sparkles size={15} aria-hidden="true" />
                    Open {selectedGroup.name} SquadAI
                  </Button>
                  <Button to={`/groups/${selectedGroup.id}/preferences`} variant="secondary" size="sm">
                    <SlidersHorizontal size={15} aria-hidden="true" />
                    My Preferences
                  </Button>
                  <Button to={`/groups/${selectedGroup.id}`} variant="ghost" size="sm">
                    Group Dashboard
                  </Button>
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 'var(--space-2)',
                    paddingBlockStart: 'var(--space-3)',
                    borderBlockStart: '1px solid var(--border-subtle)'
                  }}
                >
                  <Button
                    to={
                      selectedGroup.role === 'HOST'
                        ? `/groups/${selectedGroup.id}/dine/new`
                        : '/dine'
                    }
                    variant="secondary"
                    size="sm"
                  >
                    <UtensilsCrossed size={14} aria-hidden="true" />
                    SquadDine
                  </Button>
                  <Button
                    to={
                      selectedGroup.role === 'HOST'
                        ? `/groups/${selectedGroup.id}/order/new`
                        : '/order'
                    }
                    variant="secondary"
                    size="sm"
                  >
                    <ShoppingBag size={14} aria-hidden="true" />
                    SquadOrder
                  </Button>
                </div>
              </div>
            )}
          </Card>

          <Card style={{ gap: 'var(--space-4)' }}>
            <h2>How SquadAI Integrates</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', margin: 0 }}>
              Hard constraints—allergies, strict dietary restrictions, and the lowest individual
              budget—are enforced deterministically before scoring options for SquadDine shortlists,
              group voting, and SquadOrder menus.
            </p>
            <ul className="sc-module-page__list">
              {SQUAD_AI_MODULE.capabilities.map((cap) => (
                <li key={cap} className="sc-module-page__list-item">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>{cap}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </Container>
    </section>
  );
}
