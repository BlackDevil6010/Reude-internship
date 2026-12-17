import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function UnauthorizedPage() {
  const { user, defaultPortalPath, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const attemptedPath = location.state?.from;

  const handleGoHome = () => {
    if (defaultPortalPath && defaultPortalPath !== '/unauthorized') {
      navigate(defaultPortalPath, { replace: true });
    } else {
      navigate('/login', { replace: true });
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-reude-bg px-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-gray-200 shadow-sm p-8 text-center">
        <div className="mx-auto h-14 w-14 rounded-full bg-red-50 text-reude-error flex items-center justify-center">
          <ShieldAlert className="h-7 w-7" />
        </div>

        <h1 className="mt-4 text-xl font-bold text-reude-charcoal">
          Access Restricted (403)
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          Your account ({user?.email || 'unassigned'}) does not have permission to access
          {attemptedPath ? (
            <span className="font-mono text-xs bg-gray-100 px-1.5 py-0.5 rounded mx-1">
              {attemptedPath}
            </span>
          ) : (
            ' this portal'
          )}
          .
        </p>

        <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
          {defaultPortalPath && defaultPortalPath !== '/unauthorized' ? (
            <button
              type="button"
              onClick={handleGoHome}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white text-sm font-semibold transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              Go to My Portal
            </button>
          ) : null}

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-reude-charcoal text-sm font-semibold transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
