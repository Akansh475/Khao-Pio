import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Card, Container } from '../ui';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <section style={{ paddingBlock: 'var(--space-16)' }}>
        <Container narrow>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Checking your SquadChoice session…</p>
          </Card>
        </Container>
      </section>
    );
  }

  if (status === 'unauthenticated') {
    const target = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(target)}`} replace />;
  }

  return <>{children}</>;
}

export function GuestOnlyRoute({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <section style={{ paddingBlock: 'var(--space-16)' }}>
        <Container narrow>
          <Card>
            <p style={{ color: 'var(--text-secondary)' }}>Loading…</p>
          </Card>
        </Container>
      </section>
    );
  }

  if (status === 'authenticated') {
    const params = new URLSearchParams(location.search);
    const redirect = params.get('redirect');
    const safeRedirect = redirect && redirect.startsWith('/') ? redirect : '/groups';
    return <Navigate to={safeRedirect} replace />;
  }

  return <>{children}</>;
}
