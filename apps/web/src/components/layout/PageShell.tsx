import type { ReactNode } from 'react';
import { Footer } from './Footer';
import { Navbar } from './Navbar';
import './PageShell.css';

interface PageShellProps {
  children: ReactNode;
}

export function PageShell({ children }: PageShellProps) {
  return (
    <div className="sc-shell">
      <a href="#content" className="skip-link">
        Skip to main content
      </a>
      <Navbar />
      <main id="content" tabIndex={-1} className="sc-shell__main">
        {children}
      </main>
      <Footer />
    </div>
  );
}
