import type { HTMLAttributes, ReactNode } from 'react';
import './Container.css';

interface ContainerProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  narrow?: boolean;
}

export function Container({ children, narrow = false, className = '', ...rest }: ContainerProps) {
  const classes = ['sc-container', narrow ? 'sc-container--narrow' : '', className]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  );
}
