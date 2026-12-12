import type { HTMLAttributes, ReactNode } from 'react';
import './Card.css';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  interactive?: boolean;
  elevated?: boolean;
}

export function Card({
  children,
  interactive = false,
  elevated = false,
  className = '',
  ...rest
}: CardProps) {
  const classes = [
    'sc-card',
    interactive ? 'sc-card--interactive' : '',
    elevated ? 'sc-card--elevated' : '',
    className
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  );
}
