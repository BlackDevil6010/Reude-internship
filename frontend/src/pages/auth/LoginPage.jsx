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
    <div className="relative min-h-screen flex flex-col justify-center overflow-hidden bg-slate-950 px-4 py-12 sm:px-6 lg:px-8">
      {/* Ambient gradient mesh & glowing orbs for glassmorphism depth */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-32 h-[28rem] w-[28rem] rounded-full bg-reude-orange/30 blur-[120px]" />
        <div className="absolute top-1/3 -right-32 h-[26rem] w-[26rem] rounded-full bg-amber-500/20 blur-[120px]" />
        <div className="absolute -bottom-40 left-1/3 h-[26rem] w-[26rem] rounded-full bg-indigo-500/25 blur-[130px]" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.6) 1px, transparent 0)',
            backgroundSize: '28px 28px',
          }}
        />
      </div>

      <div className="relative z-10 w-full mx-auto max-w-md sm:max-w-lg lg:max-w-xl">
        {/* Frosted glass brand header */}
        <div className="flex flex-col items-center">
          <div className="p-3 sm:p-3.5 rounded-2xl bg-white/90 backdrop-blur-md shadow-xl shadow-black/30 ring-1 ring-white/40">
            <img
              src="/logo.png"
              alt="REUDE TECHNOLOGIES"
              className="h-14 w-14 sm:h-16 sm:w-16 object-contain"
            />
          </div>
          <h1 className="mt-5 text-center text-3xl sm:text-4xl font-bold tracking-tight text-white drop-shadow-sm">
            Reude Technologies
          </h1>
          <p className="mt-2 text-center text-sm sm:text-base text-slate-300">
            Enterprise Workspace — Sign in to your portal
          </p>
        </div>

        {/* Glassmorphism card */}
        <div className="mt-8 relative rounded-3xl bg-white/[0.08] backdrop-blur-2xl border border-white/20 p-7 sm:p-10 lg:p-12 shadow-[0_24px_80px_-12px_rgba(0,0,0,0.65)] overflow-hidden">
          {/* Top specular highlight */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-reude-orange/90 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 h-48 w-48 rounded-full bg-white/10 blur-2xl"
          />

          {error ? (
            <ErrorAlert
              title="Sign-in Failed"
              message={error}
              onDismiss={() => setError('')}
              className="mb-6"
            />
          ) : null}

          <form onSubmit={handleSubmit} className="relative space-y-6">
            <div>
              <label
                htmlFor="email"
                className="block text-sm sm:text-base font-medium text-slate-200"
              >
                Work Email
              </label>
              <div className="mt-2 relative">
                <Mail className="h-4 w-4 sm:h-5 sm:w-5 text-slate-300/80 absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@reudetechnologies.com"
                  className="block w-full pl-10 sm:pl-12 pr-4 py-3 sm:py-3.5 rounded-xl bg-white/10 border border-white/20 text-sm sm:text-base text-white placeholder:text-slate-400 backdrop-blur-md transition-all focus:outline-none focus:bg-white/15 focus:ring-2 focus:ring-reude-orange/50 focus:border-reude-orange"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="block text-sm sm:text-base font-medium text-slate-200"
                >
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs sm:text-sm font-medium text-amber-300 hover:text-amber-200 transition-colors"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="mt-2 relative">
                <Lock className="h-4 w-4 sm:h-5 sm:w-5 text-slate-300/80 absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="block w-full pl-10 sm:pl-12 pr-11 py-3 sm:py-3.5 rounded-xl bg-white/10 border border-white/20 text-sm sm:text-base text-white placeholder:text-slate-400 backdrop-blur-md transition-all focus:outline-none focus:bg-white/15 focus:ring-2 focus:ring-reude-orange/50 focus:border-reude-orange"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-white transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4 sm:h-5 sm:w-5" />
                  ) : (
                    <Eye className="h-4 w-4 sm:h-5 sm:w-5" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 py-3.5 sm:py-4 px-5 rounded-xl bg-gradient-to-r from-reude-orange to-amber-500 hover:from-reude-orange-dark hover:to-reude-orange text-white font-semibold text-sm sm:text-base shadow-lg shadow-reude-orange/30 hover:shadow-reude-orange/50 transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed"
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

        <p className="mt-6 text-center text-xs sm:text-sm text-slate-400">
          Access is strictly provisioned by REUDE TECHNOLOGIES Administration.
        </p>
      </div>
    </div>
  );
}
