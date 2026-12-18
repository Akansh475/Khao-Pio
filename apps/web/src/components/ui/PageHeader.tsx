import type { ReactNode } from 'react';
import './PageHeader.css';

interface PageHeaderProps {
  eyebrow?: ReactNode;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  backSlot?: ReactNode;
}

export function PageHeader({ eyebrow, title, subtitle, actions, backSlot }: PageHeaderProps) {
  return (
    <header className="sc-page-header">
      {backSlot ? <div className="sc-page-header__top">{backSlot}</div> : null}
      <div className="sc-page-header__main">
        <div className="sc-page-header__copy">
          {eyebrow ? <div className="sc-page-header__eyebrow">{eyebrow}</div> : null}
          <h1 className="sc-page-header__title">{title}</h1>
          {subtitle ? <p className="sc-page-header__subtitle">{subtitle}</p> : null}
        </div>
        {actions ? <div className="sc-page-header__actions">{actions}</div> : null}
      </div>
    </header>
  );
}
