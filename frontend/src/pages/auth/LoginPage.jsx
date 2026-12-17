import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ErrorAlert, LoadingSpinner } from '../../components/common';

export default function LoginPage() {
  const { isAuthenticated, defaultPortalPath, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated) {
    return <Navigate to={defaultPortalPath} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const { redirectPath } = await login({ email: email.trim(), password });
      const intended = location.state?.from?.pathname;
      navigate(intended || redirectPath, { replace: true });
    } catch (err) {
      setError(err?.message || 'Invalid credentials. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-gradient-to-br from-reude-bg via-white to-reude-orange-light/40 px-4 py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <img
            src="/logo.png"
            alt="REUDE TECHNOLOGIES"
            className="h-16 w-16 rounded-2xl bg-white p-2 shadow-md border border-gray-200/80 object-contain"
          />
        </div>
        <h1 className="mt-4 text-center text-2xl font-bold tracking-tight text-reude-charcoal">
          Reude Technologies
        </h1>
        <p className="mt-1 text-center text-sm text-gray-500">
          Enterprise Workspace — Sign in to your portal
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-lg shadow-gray-200/60 rounded-2xl border border-gray-200/90 sm:px-10 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-reude-orange via-reude-orange-dark to-reude-orange" />
          {error ? (
            <ErrorAlert
              title="Sign-in Failed"
              message={error}
              onDismiss={() => setError('')}
              className="mb-6"
            />
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-reude-charcoal"
              >
                Work Email
              </label>
              <div className="mt-1.5 relative">
                <Mail className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@reude.com"
                  className="block w-full pl-10 pr-3 py-2.5 rounded-lg border border-gray-300 text-sm text-reude-charcoal placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-reude-orange focus:border-reude-orange"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-reude-charcoal"
                >
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-reude-orange hover:text-reude-orange-dark"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="mt-1.5 relative">
                <Lock className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="block w-full pl-10 pr-10 py-2.5 rounded-lg border border-gray-300 text-sm text-reude-charcoal placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-reude-orange focus:border-reude-orange"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white font-semibold text-sm shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <>
                  <LoadingSpinner size="sm" />
                  <span>Signing in...</span>
                </>
              ) : (
                'Sign in to Reude Technologies'
              )}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-gray-500">
          Access is strictly provisioned by REUDE TECHNOLOGIES Administration.
        </p>
      </div>
    </div>
  );
}
