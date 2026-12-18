import { Card } from './Card';
import './LoadingSkeleton.css';

interface LoadingSkeletonProps {
  label?: string;
  lines?: number;
  cards?: number;
}

export function LoadingSkeleton({
  label = 'Loading content',
  lines = 3,
  cards = 0
}: LoadingSkeletonProps) {
  if (cards > 0) {
    return (
      <div className="sc-skeleton-grid" role="status" aria-live="polite" aria-label={label}>
        {Array.from({ length: cards }).map((_, cardIndex) => (
          <Card key={cardIndex} className="sc-skeleton-card">
            <span className="sc-skeleton-bar sc-skeleton-bar--title" aria-hidden="true" />
            <span className="sc-skeleton-bar" aria-hidden="true" />
            <span className="sc-skeleton-bar sc-skeleton-bar--short" aria-hidden="true" />
          </Card>
        ))}
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  return (
    <Card className="sc-skeleton-card" role="status" aria-live="polite" aria-label={label}>
      <span className="sc-skeleton-bar sc-skeleton-bar--title" aria-hidden="true" />
      {Array.from({ length: Math.max(1, lines - 1) }).map((_, index) => (
        <span
          key={index}
          className={`sc-skeleton-bar ${index === lines - 2 ? 'sc-skeleton-bar--short' : ''}`}
          aria-hidden="true"
        />
      ))}
      <span className="sr-only">{label}</span>
    </Card>
  );
}
