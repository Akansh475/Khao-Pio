import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { SQUAD_MODULES } from '@squadchoice/shared';
import { GuestOnlyRoute, ProtectedRoute } from './components/auth/RouteGuards';
import { PageShell } from './components/layout/PageShell';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { GroupDashboardPage } from './pages/GroupDashboardPage';
import { GroupPreferencesPage } from './pages/GroupPreferencesPage';
import { GroupsPage } from './pages/GroupsPage';
import { GroupVotingPage } from './pages/GroupVotingPage';
import { JoinGroupPage } from './pages/JoinGroupPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { ModulePreviewPage } from './pages/ModulePreviewPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ProfilePage } from './pages/ProfilePage';
import { RecommendationDetailPage } from './pages/RecommendationDetailPage';
import { RegisterPage } from './pages/RegisterPage';
import { SquadAiDashboardPage } from './pages/SquadAiDashboardPage';

function ScrollManager() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView();
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  return null;
}

export function AppRoutes() {
  return (
    <ToastProvider>
      <AuthProvider>
        <PageShell>
          <ScrollManager />
          <Routes>
            <Route path="/" element={<LandingPage />} />
            {SQUAD_MODULES.map((mod) => (
              <Route
                key={mod.id}
                path={mod.route}
                element={<ModulePreviewPage module={mod} />}
              />
            ))}

            <Route
              path="/login"
              element={
                <GuestOnlyRoute>
                  <LoginPage />
                </GuestOnlyRoute>
              }
            />
            <Route
              path="/register"
              element={
                <GuestOnlyRoute>
                  <RegisterPage />
                </GuestOnlyRoute>
              }
            />

            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/groups"
              element={
                <ProtectedRoute>
                  <GroupsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/groups/:groupId"
              element={
                <ProtectedRoute>
                  <GroupDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/groups/:groupId/preferences"
              element={
                <ProtectedRoute>
                  <GroupPreferencesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/groups/:groupId/ai"
              element={
                <ProtectedRoute>
                  <SquadAiDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/groups/:groupId/ai/recommendations/:sessionId"
              element={
                <ProtectedRoute>
                  <RecommendationDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/groups/:groupId/voting"
              element={
                <ProtectedRoute>
                  <GroupVotingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/join"
              element={
                <ProtectedRoute>
                  <JoinGroupPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/join/:code"
              element={
                <ProtectedRoute>
                  <JoinGroupPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </PageShell>
      </AuthProvider>
    </ToastProvider>
  );
}

export default AppRoutes;
