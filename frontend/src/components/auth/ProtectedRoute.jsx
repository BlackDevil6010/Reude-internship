import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from '../common/LoadingSpinner';

/**
 * Route guard that:
 * 1. Waits for initial auth state hydration.
 * 2. Redirects unauthenticated users to /login (preserving intended location).
 * 3. Redirects authenticated users without required role/department to /unauthorized.
 */
export default function ProtectedRoute({
  children,
  superAdminOnly = false,
  allowedDepartments = [],
  allowedRoles = [],
}) {
  const { isAuthenticated, isLoading, mustChangePassword, canAccessPortal } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-reude-bg">
        <LoadingSpinner size="lg" label="Verifying REUDE session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }

  const authorized = canAccessPortal({
    superAdminOnly,
    departments: allowedDepartments,
    roles: allowedRoles,
  });

  if (!authorized) {
    return (
      <Navigate
        to="/unauthorized"
        state={{ from: location.pathname }}
        replace
      />
    );
  }

  return children;
}
