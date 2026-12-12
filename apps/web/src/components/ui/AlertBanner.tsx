import type { ReactNode } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react';
import './AlertBanner.css';

interface AlertBannerProps {
  tone?: 'error' | 'success' | 'warning';
  title?: string;
  children: ReactNode;
  className?: string;
}

export function AlertBanner({
  tone = 'error',
  title,
  children,
  className = ''
}: AlertBannerProps) {
  const classes = ['sc-alert', `sc-alert--${tone}`, className].filter(Boolean).join(' ');
  const role = tone === 'error' ? 'alert' : 'status';

  return (
    <div className={classes} role={role}>
      <span className="sc-alert__icon" aria-hidden="true">
        {tone === 'success' ? (
          <CheckCircle2 size={18} />
        ) : tone === 'warning' ? (
          <AlertTriangle size={18} />
        ) : (
          <AlertCircle size={18} />
        )}
      </span>
      <div className="sc-alert__content">
        {title ? <strong className="sc-alert__title">{title}</strong> : null}
        <div>{children}</div>
      </div>
    </div>
  );
}
