import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getSafeRedirectTarget } from '../../utils/navigation';
import { AlertBanner, Button, Card, Container } from '../ui';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { status, sessionError, retrySessionCheck } = useAuth();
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

  if (status === 'unauthenticated' && sessionError) {
    const target = `${location.pathname}${location.search}`;
    return (
      <section style={{ paddingBlock: 'var(--space-16)' }}>
        <Container narrow>
          <Card elevated style={{ gap: 'var(--space-4)' }}>
            <AlertBanner tone="error" title="Session verification unavailable">
              {sessionError}
            </AlertBanner>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
              <Button type="button" variant="primary" size="sm" onClick={() => void retrySessionCheck()}>
                <RefreshCw size={15} aria-hidden="true" />
                Retry Session Check
              </Button>
              <Button to={`/login?redirect=${encodeURIComponent(target)}`} variant="secondary" size="sm">
                Go to Sign In
              </Button>
            </div>
          </Card>
        </Container>
      </section>
    );
  }

  if (status === 'unauthenticated') {
    const rawTarget = `${location.pathname}${location.search}`;
    const safeTarget =
      location.pathname === '/login' || location.pathname === '/register'
        ? '/groups'
        : rawTarget;
    return <Navigate to={`/login?redirect=${encodeURIComponent(safeTarget)}`} replace />;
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
    return <Navigate to={getSafeRedirectTarget(location.search, '/groups')} replace />;
  }

  return <>{children}</>;
}
