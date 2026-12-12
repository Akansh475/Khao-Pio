import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { SQUAD_MODULES, type SquadModuleDefinition } from '@squadchoice/shared';
import { Badge, Button, Card, Container, ModuleIcon } from '../components/ui';
import './ModulePreviewPage.css';

interface ModulePreviewPageProps {
  module: SquadModuleDefinition;
}

export function ModulePreviewPage({ module }: ModulePreviewPageProps) {
  const otherModules = SQUAD_MODULES.filter((item) => item.id !== module.id);

  return (
    <section className="sc-module-page" aria-labelledby="module-title">
      <Container narrow>
        <div className="sc-module-page__header">
          <Button to="/" variant="ghost" size="sm">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to SquadChoice Overview
          </Button>

          <Badge tone={module.accent}>
            <ModuleIcon moduleId={module.id} size={14} />
            {module.name} • Foundation Route
          </Badge>

          <h1 id="module-title">{module.summary}</h1>
          <p className="sc-module-page__lead">{module.description}</p>
        </div>

        <div className="sc-module-page__grid">
          <Card elevated>
            <h2>Planned Module Scope</h2>
            <p style={{ color: 'var(--text-secondary)', marginBlockStart: 'var(--space-2)' }}>
              This route is initialized as part of Part 1 routing and design-system scaffolding.
              Domain workflows will plug into this module cleanly in upcoming milestones.
            </p>
            <ul className="sc-module-page__list">
              {module.capabilities.map((cap) => (
                <li key={cap} className="sc-module-page__list-item">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>{cap}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <h2>Phase Status</h2>
            <p
              style={{
                color: 'var(--text-secondary)',
                fontSize: 'var(--text-sm)',
                marginBlockStart: 'var(--space-2)'
              }}
            >
              {module.id === 'squad-ai'
                ? 'SquadAI is live inside every group workspace—collecting member preferences, enforcing hard dietary & allergy constraints, scoring fair options, and powering group votes.'
                : 'This module route is prepared for upcoming phases while SquadAI decision intelligence and group voting are active inside your groups.'}
            </p>

            {module.id === 'squad-ai' ? (
              <div style={{ marginBlockStart: 'var(--space-4)' }}>
                <Button to="/groups" variant="primary" size="sm">
                  Open My Groups to Use SquadAI
                </Button>
              </div>
            ) : null}

            <h3 style={{ marginBlockStart: 'var(--space-6)', fontSize: 'var(--text-base)' }}>
              Explore Other Pillars
            </h3>
            <div className="sc-module-page__siblings">
              {otherModules.map((sibling) => (
                <Button key={sibling.id} to={sibling.route} variant="secondary" size="sm">
                  {sibling.name}
                </Button>
              ))}
            </div>
          </Card>
        </div>
      </Container>
    </section>
  );
}
