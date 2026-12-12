import { Badge } from './Badge';
import './SectionHeader.css';

interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: 'start' | 'center';
  headingId?: string;
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  align = 'start',
  headingId
}: SectionHeaderProps) {
  const classes = [
    'sc-section-header',
    align === 'center' ? 'sc-section-header--center' : ''
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes}>
      {eyebrow ? <Badge tone="neutral">{eyebrow}</Badge> : null}
      <h2 id={headingId}>{title}</h2>
      {description ? <p className="sc-section-header__description">{description}</p> : null}
    </div>
  );
}
