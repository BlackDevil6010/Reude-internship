import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, DEPARTMENT_CODES, useAuth } from './context/AuthContext';
import ProtectedRoute from './components/auth/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';
import { LoadingSpinner } from './components/common';
import LoginPage from './pages/auth/LoginPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import ChangePasswordPage from './pages/auth/ChangePasswordPage';
import UnauthorizedPage from './pages/UnauthorizedPage';
import {
  CompanyOverviewPage,
  GrowthIntelligencePage,
  TeamPage,
} from './pages/admin';
import { SalesDashboardPage, SalesProjectConnectPage } from './pages/sales';
import { FinanceDashboardPage } from './pages/finance';
import { ProjectsDashboardPage, ProjectsPortalApp } from './pages/projects';
import InventoryInternApp from './pages/inventory/intern/InventoryInternApp';
import { CommunicationsPage } from './pages/communications';

function RootRedirect() {
  const { isAuthenticated, isLoading, defaultPortalPath } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-reude-bg">
        <LoadingSpinner size="lg" label="Loading Reude Technologies..." />
      </div>
    );
  }

  return <Navigate to={isAuthenticated ? defaultPortalPath : '/login'} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public Auth & Error Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route
            path="/change-password"
            element={
              <ProtectedRoute>
                <ChangePasswordPage />
              </ProtectedRoute>
            }
          />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />

          {/* Protected Enterprise Shell Routes */}
          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            {/* Admin Portal */}
            <Route
              path="/admin"
              element={<Navigate to="/admin/overview" replace />}
            />
            <Route
              path="/admin/overview"
              element={
                <ProtectedRoute superAdminOnly>
                  <CompanyOverviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/team"
              element={
                <ProtectedRoute superAdminOnly>
                  <TeamPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/intelligence"
              element={
                <ProtectedRoute superAdminOnly>
                  <GrowthIntelligencePage />
                </ProtectedRoute>
              }
            />

            {/* Department Dashboards (inside AppLayout) */}
            <Route
              path="/sales"
              element={
                <ProtectedRoute
                  allowedDepartments={[DEPARTMENT_CODES.SALES_MARKETING]}
                >
                  <SalesDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/sales/project-connect"
              element={
                <ProtectedRoute
                  allowedDepartments={[DEPARTMENT_CODES.SALES_MARKETING]}
                >
                  <SalesProjectConnectPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/finance"
              element={
                <ProtectedRoute allowedDepartments={[DEPARTMENT_CODES.FINANCE]}>
                  <FinanceDashboardPage />
                </ProtectedRoute>
              }
            />

            {/* Internal Communications (all authenticated users) */}
            <Route path="/communications" element={<CommunicationsPage />} />
          </Route>

          {/* Full Projects Portal (has its own Sidebar & Header) */}
          <Route
            path="/projects/*"
            element={
              <ProtectedRoute allowedDepartments={[DEPARTMENT_CODES.PROJECTS]}>
                <ProjectsPortalApp />
              </ProtectedRoute>
            }
          />

          {/* Full Reude_Intern Inventory Portal (has its own Sidebar, TopHeader, Footer) */}
          <Route
            path="/inventory/*"
            element={
              <ProtectedRoute allowedDepartments={[DEPARTMENT_CODES.INVENTORY]}>
                <InventoryInternApp />
              </ProtectedRoute>
            }
          />

          {/* Root & Catch-all */}
          <Route path="/" element={<RootRedirect />} />
          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
