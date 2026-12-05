import React, { useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import { PageSpinner } from './components/Spinner';

// Pages
import LandingPage      from './pages/LandingPage';
import LoginPage        from './pages/LoginPage';
import RegisterPage     from './pages/RegisterPage';
import UnauthorizedPage from './pages/UnauthorizedPage';

// Role dashboards
import FarmerDashboard    from './pages/farmer/FarmerDashboard';
import FPODashboard       from './pages/fpo/FPODashboard';
import BuyerDashboard     from './pages/buyer/BuyerDashboard';
import LogisticsDashboard from './pages/logistics/LogisticsDashboard';
import AdminDashboard     from './pages/admin/AdminDashboard';
import AdminLayout        from './pages/admin/AdminLayout';
import AdminOverviewPage  from './pages/admin/AdminOverviewPage';
import AdminFleetPage     from './pages/admin/AdminFleetPage';
import AdminUsersPage     from './pages/admin/AdminUsersPage';
import AdminDisputesPage      from './pages/admin/AdminDisputesPage';
import AdminAuditLogsPage     from './pages/admin/AdminAuditLogsPage';
import AdminQualityAssaysPage from './pages/admin/AdminQualityAssaysPage';
import AdminConfigPage        from './pages/admin/AdminConfigPage';
import AdminLoginPage         from './pages/admin/AdminLoginPage';
import MarketIntelligencePage from './pages/MarketIntelligencePage';

// Buyer auth pages (Phase 1)
import BuyerLoginPage     from './pages/buyer/auth/BuyerLoginPage';
import BuyerRegisterPage  from './pages/buyer/auth/BuyerRegisterPage';
import ForgotPasswordPage from './pages/buyer/auth/ForgotPasswordPage';
import ResetPasswordPage  from './pages/buyer/auth/ResetPasswordPage';
import LogisticsLoginPage from './pages/logistics/auth/LogisticsLoginPage';

/**
 * Auto-redirect authenticated users from / to their role dashboard.
 */
function HomeRedirect() {
  const { isAuthenticated, isLoading, user } = useAuth();
  if (isLoading) return <PageSpinner />;
  if (!isAuthenticated) return <LandingPage />;
  const map = { FARMER: '/farmer', FPO: '/fpo', BUYER: '/buyer', LOGISTICS: '/logistics', ADMIN: '/admin' };
  return <Navigate to={map[user?.role] ?? '/'} replace />;
}

export default function App() {
  const [logisticsNavOpen, setLogisticsNavOpen] = useState(false);

  return (
    <>
      <Navbar
        logisticsNavOpen={logisticsNavOpen}
        onToggleLogisticsNav={() => setLogisticsNavOpen((open) => !open)}
        onCloseLogisticsNav={() => setLogisticsNavOpen(false)}
      />
      <Routes>
        {/* Public Auth & Marketing */}
        <Route path="/"            element={<HomeRedirect />} />
        <Route path="/login"       element={<LoginPage />} />
        <Route path="/register"    element={<RegisterPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />

        {/* Protected AI Market Intelligence (Accessible across all authenticated roles) */}
        <Route
          path="/market-intelligence"
          element={
            <ProtectedRoute roles={['FARMER', 'BUYER', 'ADMIN', 'FPO', 'LOGISTICS']}>
              <MarketIntelligencePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/prices"
          element={
            <ProtectedRoute roles={['FARMER', 'BUYER', 'ADMIN', 'FPO', 'LOGISTICS']}>
              <MarketIntelligencePage />
            </ProtectedRoute>
          }
        />

        {/* ── Buyer auth routes (Phase 1) ─────────────────────────── */}
        <Route path="/buyer/login"          element={<BuyerLoginPage />} />
        <Route path="/buyer/register"       element={<BuyerRegisterPage />} />
        <Route path="/buyer/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/buyer/reset-password" element={<ResetPasswordPage />} />

        {/* ── Logistics auth routes ─────────────────────────────────── */}
        <Route path="/logistics/login"      element={<LogisticsLoginPage />} />
        <Route path="/logistics/register"   element={<RegisterPage />} />

        {/* ── Isolated Admin Auth route (no public website navigation) ─ */}
        <Route path="/admin/login"          element={<AdminLoginPage />} />

        {/* Farmer — Member 2 will add child routes */}
        <Route
          path="/farmer/*"
          element={
            <ProtectedRoute roles={['FARMER']}>
              <FarmerDashboard />
            </ProtectedRoute>
          }
        />

        {/* FPO — Member 2 */}
        <Route
          path="/fpo/*"
          element={
            <ProtectedRoute roles={['FPO']}>
              <FPODashboard />
            </ProtectedRoute>
          }
        />

        {/* Buyer — protected dashboard (auth routes above are public) */}
        <Route
          path="/buyer/*"
          element={
            <ProtectedRoute roles={['BUYER']}>
              <BuyerDashboard />
            </ProtectedRoute>
          }
        />

        {/* Logistics Operations Center — Dedicated Independent Portal */}
        <Route
          path="/logistics/*"
          element={
            <ProtectedRoute roles={['LOGISTICS', 'ADMIN']}>
              <LogisticsDashboard
                navOpen={logisticsNavOpen}
                onCloseNav={() => setLogisticsNavOpen(false)}
              />
            </ProtectedRoute>
          }
        />

        {/* Admin — Members 1 (API) & 2 (UI) */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminOverviewPage />} />
          <Route path="overview" element={<AdminOverviewPage />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="quality-assays" element={<AdminQualityAssaysPage />} />
          <Route path="fleet" element={<AdminFleetPage />} />
          <Route path="disputes" element={<AdminDisputesPage />} />
          <Route path="governance-config" element={<AdminConfigPage />} />
          <Route path="config" element={<Navigate to="/admin/governance-config" replace />} />
          <Route path="audit-logs" element={<AdminAuditLogsPage />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>

        {/* 404 */}
        <Route path="*" element={
          <div className="empty-state" style={{ minHeight: '60vh' }}>
            <h1 className="heading-2">404 — Page not found</h1>
            <a href="/" className="btn btn-primary mt-4">Go Home</a>
          </div>
        } />
      </Routes>
    </>
  );
}
