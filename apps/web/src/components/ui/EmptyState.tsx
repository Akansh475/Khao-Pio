import type { ReactNode } from 'react';
import { Card } from './Card';
import './EmptyState.css';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  asCard?: boolean;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  asCard = true
}: EmptyStateProps) {
  const inner = (
    <div className="sc-empty-state">
      {icon ? (
        <div className="sc-empty-state__icon" aria-hidden="true">
          {icon}
        </div>
      ) : null}
      <h2 className="sc-empty-state__title">{title}</h2>
      <p className="sc-empty-state__desc">{description}</p>
      {action ? <div className="sc-empty-state__action">{action}</div> : null}
    </div>
  );

  return asCard ? <Card>{inner}</Card> : inner;
}
