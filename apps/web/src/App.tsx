import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { SQUAD_MODULES } from '@squadchoice/shared';
import { ProtectedRoute, GuestOnlyRoute } from './components/auth/RouteGuards';
import { PageShell } from './components/layout/PageShell';
import { Container, LoadingSkeleton } from './components/ui';
import { AppErrorBoundary } from './components/ui/AppErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import { ActiveGroupProvider } from './context/GroupContext';
import { ToastProvider } from './context/ToastContext';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { ModulePreviewPage } from './pages/ModulePreviewPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RegisterPage } from './pages/RegisterPage';
import { SquadAiHubPage } from './pages/SquadAiHubPage';

const CreateDiningPlanPage = lazy(() =>
  import('./pages/CreateDiningPlanPage').then((m) => ({ default: m.CreateDiningPlanPage }))
);
const CreateGroupOrderPage = lazy(() =>
  import('./pages/CreateGroupOrderPage').then((m) => ({ default: m.CreateGroupOrderPage }))
);
const DiningPlanDetailPage = lazy(() =>
  import('./pages/DiningPlanDetailPage').then((m) => ({ default: m.DiningPlanDetailPage }))
);
const GroupDashboardPage = lazy(() =>
  import('./pages/GroupDashboardPage').then((m) => ({ default: m.GroupDashboardPage }))
);
const GroupOrderDetailPage = lazy(() =>
  import('./pages/GroupOrderDetailPage').then((m) => ({ default: m.GroupOrderDetailPage }))
);
const GroupPreferencesPage = lazy(() =>
  import('./pages/GroupPreferencesPage').then((m) => ({ default: m.GroupPreferencesPage }))
);
const GroupsPage = lazy(() =>
  import('./pages/GroupsPage').then((m) => ({ default: m.GroupsPage }))
);
const GroupVotingPage = lazy(() =>
  import('./pages/GroupVotingPage').then((m) => ({ default: m.GroupVotingPage }))
);
const JoinGroupPage = lazy(() =>
  import('./pages/JoinGroupPage').then((m) => ({ default: m.JoinGroupPage }))
);
const OrderCostCheckoutPage = lazy(() =>
  import('./pages/OrderCostCheckoutPage').then((m) => ({ default: m.OrderCostCheckoutPage }))
);
const OrderMenuPage = lazy(() =>
  import('./pages/OrderMenuPage').then((m) => ({ default: m.OrderMenuPage }))
);
const OrderPayPage = lazy(() =>
  import('./pages/OrderPayPage').then((m) => ({ default: m.OrderPayPage }))
);
const OrderRestaurantDiscoveryPage = lazy(() =>
  import('./pages/OrderRestaurantDiscoveryPage').then((m) => ({
    default: m.OrderRestaurantDiscoveryPage
  }))
);
const OrderSharedCartPage = lazy(() =>
  import('./pages/OrderSharedCartPage').then((m) => ({ default: m.OrderSharedCartPage }))
);
const OrderTrackingPage = lazy(() =>
  import('./pages/OrderTrackingPage').then((m) => ({ default: m.OrderTrackingPage }))
);
const PaymentAllocationsPage = lazy(() =>
  import('./pages/PaymentAllocationsPage').then((m) => ({ default: m.PaymentAllocationsPage }))
);
const PaymentCheckoutPage = lazy(() =>
  import('./pages/PaymentCheckoutPage').then((m) => ({ default: m.PaymentCheckoutPage }))
);
const PaymentHistoryPage = lazy(() =>
  import('./pages/PaymentHistoryPage').then((m) => ({ default: m.PaymentHistoryPage }))
);
const PaymentRefundsPage = lazy(() =>
  import('./pages/PaymentRefundsPage').then((m) => ({ default: m.PaymentRefundsPage }))
);
const PaymentSessionHubPage = lazy(() =>
  import('./pages/PaymentSessionHubPage').then((m) => ({ default: m.PaymentSessionHubPage }))
);
const PaymentStrategyPage = lazy(() =>
  import('./pages/PaymentStrategyPage').then((m) => ({ default: m.PaymentStrategyPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const RecommendationDetailPage = lazy(() =>
  import('./pages/RecommendationDetailPage').then((m) => ({ default: m.RecommendationDetailPage }))
);
const RestaurantDetailPage = lazy(() =>
  import('./pages/RestaurantDetailPage').then((m) => ({ default: m.RestaurantDetailPage }))
);
const RestaurantDiscoveryPage = lazy(() =>
  import('./pages/RestaurantDiscoveryPage').then((m) => ({ default: m.RestaurantDiscoveryPage }))
);
const SquadAiDashboardPage = lazy(() =>
  import('./pages/SquadAiDashboardPage').then((m) => ({ default: m.SquadAiDashboardPage }))
);
const SquadDineDashboardPage = lazy(() =>
  import('./pages/SquadDineDashboardPage').then((m) => ({ default: m.SquadDineDashboardPage }))
);
const SquadOrderDashboardPage = lazy(() =>
  import('./pages/SquadOrderDashboardPage').then((m) => ({ default: m.SquadOrderDashboardPage }))
);
const SquadPayDashboardPage = lazy(() =>
  import('./pages/SquadPayDashboardPage').then((m) => ({ default: m.SquadPayDashboardPage }))
);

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
        <ActiveGroupProvider>
          <PageShell>
            <ScrollManager />
            <AppErrorBoundary>
              <Suspense
                fallback={
                  <section style={{ paddingBlock: 'var(--space-10)' }}>
                    <Container>
                      <LoadingSkeleton cards={3} label="Loading page" />
                    </Container>
                  </section>
                }
              >
                <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/dine" element={<SquadDineDashboardPage />} />
            <Route path="/dine/discover" element={<RestaurantDiscoveryPage />} />
            <Route path="/dine/restaurants/:restaurantId" element={<RestaurantDetailPage />} />
            <Route
              path="/dine/new"
              element={
                <ProtectedRoute>
                  <CreateDiningPlanPage />
                </ProtectedRoute>
              }
            />
            <Route path="/order" element={<SquadOrderDashboardPage />} />
            <Route path="/order/discover" element={<OrderRestaurantDiscoveryPage />} />
            <Route
              path="/order/new"
              element={
                <ProtectedRoute>
                  <CreateGroupOrderPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/order/:orderId"
              element={
                <ProtectedRoute>
                  <GroupOrderDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/order/:orderId/menu"
              element={
                <ProtectedRoute>
                  <OrderMenuPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/order/:orderId/cart"
              element={
                <ProtectedRoute>
                  <OrderSharedCartPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/order/:orderId/checkout"
              element={
                <ProtectedRoute>
                  <OrderCostCheckoutPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/order/:orderId/tracking"
              element={
                <ProtectedRoute>
                  <OrderTrackingPage />
                </ProtectedRoute>
              }
            />
            <Route path="/ai" element={<SquadAiHubPage />} />
            {SQUAD_MODULES.filter(
              (mod) =>
                mod.id !== 'squad-dine' &&
                mod.id !== 'squad-order' &&
                mod.id !== 'squad-pay' &&
                mod.id !== 'squad-ai'
            ).map((mod) => (
              <Route
                key={mod.id}
                path={mod.route}
                element={<ModulePreviewPage module={mod} />}
              />
            ))}
            <Route path="/pay" element={<SquadPayDashboardPage />} />
            <Route
              path="/pay/orders/:orderId"
              element={
                <ProtectedRoute>
                  <OrderPayPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/pay/sessions/:sessionId"
              element={
                <ProtectedRoute>
                  <PaymentSessionHubPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/pay/sessions/:sessionId/split"
              element={
                <ProtectedRoute>
                  <PaymentStrategyPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/pay/sessions/:sessionId/allocations"
              element={
                <ProtectedRoute>
                  <PaymentAllocationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/pay/sessions/:sessionId/checkout"
              element={
                <ProtectedRoute>
                  <PaymentCheckoutPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/pay/sessions/:sessionId/history"
              element={
                <ProtectedRoute>
                  <PaymentHistoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/pay/sessions/:sessionId/refunds"
              element={
                <ProtectedRoute>
                  <PaymentRefundsPage />
                </ProtectedRoute>
              }
            />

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
              path="/groups/:groupId/dine/new"
              element={
                <ProtectedRoute>
                  <CreateDiningPlanPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/groups/:groupId/dine/:planId"
              element={
                <ProtectedRoute>
                  <DiningPlanDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/groups/:groupId/dine/:planId/results"
              element={
                <ProtectedRoute>
                  <DiningPlanDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/groups/:groupId/dine/:planId/discover"
              element={
                <ProtectedRoute>
                  <RestaurantDiscoveryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/groups/:groupId/order/new"
              element={
                <ProtectedRoute>
                  <CreateGroupOrderPage />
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
              </Suspense>
            </AppErrorBoundary>
          </PageShell>
        </ActiveGroupProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

export default AppRoutes;
