import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, Lock } from 'lucide-react';
import api from '../../api/axios';
import { getDefaultPortalPath, useAuth } from '../../context/AuthContext';
import { ErrorAlert, LoadingSpinner } from '../../components/common';

export default function ChangePasswordPage() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/auth/change-password/', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      const updatedUser = res.data?.user || (await refreshUser());
      navigate(getDefaultPortalPath(updatedUser), { replace: true });
    } catch (err) {
      setError(err?.message || 'Failed to update password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-gradient-to-br from-reude-bg via-white to-reude-orange-light/40 px-4 py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <div className="h-14 w-14 rounded-2xl bg-reude-orange/10 border border-reude-orange/20 flex items-center justify-center text-reude-orange">
            <KeyRound className="h-7 w-7" />
          </div>
        </div>
        <h1 className="mt-4 text-center text-2xl font-bold tracking-tight text-reude-charcoal">
          Update Your Password
        </h1>
        <p className="mt-1 text-center text-sm text-gray-500">
          {user?.must_change_password
            ? 'For security, you must change your temporary password before continuing.'
            : 'Set a new strong password for your REUDE account.'}
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-lg shadow-gray-200/60 rounded-2xl border border-gray-200/90 sm:px-10 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-reude-orange via-reude-orange-dark to-reude-orange" />
          {error ? (
            <ErrorAlert
              title="Password Update Failed"
              message={error}
              onDismiss={() => setError('')}
              className="mb-6"
            />
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-reude-charcoal">
                Current / Temporary Password
              </label>
              <div className="mt-1 relative">
                <Lock className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-reude-orange"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-reude-charcoal">
                New Password (min 8 chars)
              </label>
              <div className="mt-1 relative">
                <Lock className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-reude-orange"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-reude-charcoal">
                Confirm New Password
              </label>
              <div className="mt-1 relative">
                <Lock className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-reude-orange"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white font-semibold text-sm shadow-sm transition-colors disabled:opacity-60"
            >
              {submitting ? <LoadingSpinner size="sm" /> : 'Save New Password & Continue'}
            </button>

            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/login', { replace: true });
              }}
              className="w-full py-2 text-xs text-gray-500 hover:text-gray-700"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
