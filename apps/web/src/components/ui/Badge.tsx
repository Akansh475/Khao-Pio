import type { HTMLAttributes, ReactNode } from 'react';
import type { ModuleAccent } from '@squadchoice/shared';
import './Badge.css';

export type BadgeTone = 'neutral' | ModuleAccent;

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', className = '', children, ...rest }: BadgeProps) {
  const classes = ['sc-badge', `sc-badge--${tone}`, className].filter(Boolean).join(' ');
  return (
    <span className={classes} {...rest}>
      {children}
    </span>
  );
}
