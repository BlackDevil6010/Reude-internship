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
  AdminDepartmentDashboard,
  CompanyOverviewPage,
  GrowthIntelligencePage,
  TeamPage,
} from './pages/admin';
import { SalesPortalApp } from './pages/sales';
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

function DepartmentPortalSwitch({ department, portal }) {
  const { isSuperAdmin } = useAuth();
  if (isSuperAdmin) {
    return (
      <AppLayout>
        <AdminDepartmentDashboard department={department} />
      </AppLayout>
    );
  }
  return portal;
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

          {/* Sales & Marketing: Admin sees read-only dashboard inside AppLayout; dept users get full portal */}
          <Route
            path="/sales/*"
            element={
              <ProtectedRoute allowedDepartments={[DEPARTMENT_CODES.SALES_MARKETING]}>
                <DepartmentPortalSwitch
                  department="sales"
                  portal={<SalesPortalApp />}
                />
              </ProtectedRoute>
            }
          />

          {/* Projects: Admin sees read-only dashboard inside AppLayout; dept users get full portal */}
          <Route
            path="/projects/*"
            element={
              <ProtectedRoute allowedDepartments={[DEPARTMENT_CODES.PROJECTS]}>
                <DepartmentPortalSwitch
                  department="projects"
                  portal={<ProjectsPortalApp />}
                />
              </ProtectedRoute>
            }
          />

          {/* Inventory: Admin sees read-only dashboard inside AppLayout; dept users get full portal */}
          <Route
            path="/inventory/*"
            element={
              <ProtectedRoute allowedDepartments={[DEPARTMENT_CODES.INVENTORY]}>
                <DepartmentPortalSwitch
                  department="inventory"
                  portal={<InventoryInternApp />}
                />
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
