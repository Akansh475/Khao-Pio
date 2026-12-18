import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { SQUAD_MODULES } from '@squadchoice/shared';
import { ProtectedRoute, GuestOnlyRoute } from './components/auth/RouteGuards';
import { PageShell } from './components/layout/PageShell';
import { AppErrorBoundary } from './components/ui/AppErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import { ActiveGroupProvider } from './context/GroupContext';
import { ToastProvider } from './context/ToastContext';
import { CreateDiningPlanPage } from './pages/CreateDiningPlanPage';
import { CreateGroupOrderPage } from './pages/CreateGroupOrderPage';
import { DiningPlanDetailPage } from './pages/DiningPlanDetailPage';
import { GroupDashboardPage } from './pages/GroupDashboardPage';
import { GroupOrderDetailPage } from './pages/GroupOrderDetailPage';
import { GroupPreferencesPage } from './pages/GroupPreferencesPage';
import { GroupsPage } from './pages/GroupsPage';
import { GroupVotingPage } from './pages/GroupVotingPage';
import { JoinGroupPage } from './pages/JoinGroupPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { ModulePreviewPage } from './pages/ModulePreviewPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OrderCostCheckoutPage } from './pages/OrderCostCheckoutPage';
import { OrderMenuPage } from './pages/OrderMenuPage';
import { OrderPayPage } from './pages/OrderPayPage';
import { OrderRestaurantDiscoveryPage } from './pages/OrderRestaurantDiscoveryPage';
import { OrderSharedCartPage } from './pages/OrderSharedCartPage';
import { OrderTrackingPage } from './pages/OrderTrackingPage';
import { PaymentAllocationsPage } from './pages/PaymentAllocationsPage';
import { PaymentCheckoutPage } from './pages/PaymentCheckoutPage';
import { PaymentHistoryPage } from './pages/PaymentHistoryPage';
import { PaymentRefundsPage } from './pages/PaymentRefundsPage';
import { PaymentSessionHubPage } from './pages/PaymentSessionHubPage';
import { PaymentStrategyPage } from './pages/PaymentStrategyPage';
import { ProfilePage } from './pages/ProfilePage';
import { RecommendationDetailPage } from './pages/RecommendationDetailPage';
import { RegisterPage } from './pages/RegisterPage';
import { RestaurantDetailPage } from './pages/RestaurantDetailPage';
import { RestaurantDiscoveryPage } from './pages/RestaurantDiscoveryPage';
import { SquadAiDashboardPage } from './pages/SquadAiDashboardPage';
import { SquadAiHubPage } from './pages/SquadAiHubPage';
import { SquadDineDashboardPage } from './pages/SquadDineDashboardPage';
import { SquadOrderDashboardPage } from './pages/SquadOrderDashboardPage';
import { SquadPayDashboardPage } from './pages/SquadPayDashboardPage';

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
            </AppErrorBoundary>
          </PageShell>
        </ActiveGroupProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

export default AppRoutes;
