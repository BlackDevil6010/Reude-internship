import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import api from '../../api/axios';
import { ErrorAlert, LoadingSpinner } from '../../components/common';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await api.post('/auth/password-reset/', { email: email.trim() });
      setSubmitted(true);
    } catch (err) {
      setError(
        err?.message ||
          'Unable to submit password reset request. Please contact your administrator.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-reude-bg px-4 py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <img
            src="/logo.png"
            alt="REUDE TECHNOLOGIES"
            className="h-14 w-14 rounded-2xl bg-white p-2 shadow-sm border border-gray-200 object-contain"
          />
        </div>
        <h1 className="mt-4 text-center text-2xl font-bold text-reude-charcoal">
          Reset Password
        </h1>
        <p className="mt-1 text-center text-sm text-gray-500">
          Enter your REUDE work email to receive reset instructions
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-sm rounded-2xl border border-gray-200 sm:px-10">
          {submitted ? (
            <div className="text-center space-y-4">
              <div className="mx-auto h-12 w-12 rounded-full bg-green-50 text-reude-success flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="text-base font-semibold text-reude-charcoal">
                Reset Request Sent
              </h2>
              <p className="text-sm text-gray-600">
                If an account exists for <span className="font-medium">{email}</span>,
                password reset instructions have been dispatched.
              </p>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 text-sm font-semibold text-reude-orange hover:text-reude-orange-dark"
              >
                <ArrowLeft className="h-4 w-4" />
                Return to Sign in
              </Link>
            </div>
          ) : (
            <>
              {error ? (
                <ErrorAlert
                  title="Request Failed"
                  message={error}
                  onDismiss={() => setError('')}
                  className="mb-6"
                />
              ) : null}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label
                    htmlFor="reset-email"
                    className="block text-sm font-medium text-reude-charcoal"
                  >
                    Work Email
                  </label>
                  <div className="mt-1.5 relative">
                    <Mail className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="reset-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@reude.com"
                      className="block w-full pl-10 pr-3 py-2.5 rounded-lg border border-gray-300 text-sm text-reude-charcoal placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-reude-orange focus:border-reude-orange"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white font-semibold text-sm shadow-sm transition-colors disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <LoadingSpinner size="sm" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    'Send Reset Instructions'
                  )}
                </button>
              </form>

              <div className="mt-6 text-center">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-reude-orange"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back to Sign in
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
