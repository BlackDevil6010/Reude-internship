import { useCallback, useEffect, useState } from 'react';
import { Lightbulb, RefreshCw, Sparkles } from 'lucide-react';
import api from '../../api/axios';
import {
  EmptyState,
  ErrorAlert,
  LoadingSpinner,
  StatusBadge,
} from '../../components/common';

const STATUS_OPTIONS = ['NEW', 'REVIEWED', 'IN_PROGRESS', 'RESOLVED'];

const PRIORITY_VARIANT = {
  HIGH: 'error',
  CRITICAL: 'error',
  MEDIUM: 'warning',
  LOW: 'info',
};

const STATUS_VARIANT = {
  NEW: 'brand',
  REVIEWED: 'info',
  IN_PROGRESS: 'warning',
  RESOLVED: 'success',
};

export default function GrowthIntelligencePage() {
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const fetchRecommendations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/analytics/recommendations/');
      const items = Array.isArray(res.data)
        ? res.data
        : res.data?.results || res.data?.recommendations || [];
      setRecommendations(items);
    } catch (err) {
      setError(err?.message || 'Unable to load Growth Intelligence recommendations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRecommendations();
  }, [fetchRecommendations]);

  const handleRunAnalysis = async () => {
    setGenerating(true);
    setError('');
    try {
      await api.post('/analytics/recommendations/generate/');
      await fetchRecommendations();
    } catch (err) {
      setError(err?.message || 'Analysis trigger failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleStatusChange = async (recId, nextStatus) => {
    setError('');
    try {
      await api.patch(`/analytics/recommendations/${recId}/`, {
        status: nextStatus,
      });
      setRecommendations((prev) =>
        prev.map((r) => (r.id === recId ? { ...r, status: nextStatus } : r))
      );
    } catch (err) {
      setError(err?.message || 'Failed to update recommendation status.');
    }
  };

  const filtered =
    statusFilter === 'ALL'
      ? recommendations
      : recommendations.filter(
          (r) => String(r.status || 'NEW').toUpperCase() === statusFilter
        );

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-sm p-5 sm:p-6 relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-reude-orange via-reude-orange-dark to-reude-orange/40" />
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold tracking-tight text-reude-charcoal">
                Company Growth Intelligence
              </h1>
              <StatusBadge label="Analytical BI" variant="brand" />
            </div>
            <p className="mt-1 text-sm text-gray-500">
              Rule-based operational insights, risk alerts, and revenue opportunities
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRunAnalysis}
              disabled={generating}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white text-xs font-semibold shadow-sm transition-all disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {generating ? 'Analyzing...' : 'Run Analysis'}
            </button>
            <button
              type="button"
              onClick={fetchRecommendations}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-reude-charcoal transition-all"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Status Filter */}
      <div className="flex flex-wrap gap-2">
        {['ALL', ...STATUS_OPTIONS].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              statusFilter === st
                ? 'bg-reude-charcoal text-white'
                : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            {st.replace('_', ' ')}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorAlert
          title="Intelligence Engine Notice"
          message={error}
          onDismiss={() => setError('')}
        />
      ) : null}

      {loading ? (
        <div className="py-16 flex justify-center">
          <LoadingSpinner size="lg" label="Evaluating company intelligence..." />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Lightbulb}
          title="No Recommendations Found"
          description="Click 'Run Analysis' to evaluate live company metrics across all departments."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filtered.map((rec) => {
            const priority = String(rec.priority || 'MEDIUM').toUpperCase();
            const status = String(rec.status || 'NEW').toUpperCase();
            return (
              <div
                key={rec.id}
                className="bg-white rounded-xl border border-gray-200/90 p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4"
              >
                <div className="space-y-2 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusBadge
                      label={priority}
                      variant={PRIORITY_VARIANT[priority] || 'neutral'}
                    />
                    <StatusBadge
                      label={status.replace('_', ' ')}
                      variant={STATUS_VARIANT[status] || 'neutral'}
                    />
                    {rec.category || rec.department ? (
                      <StatusBadge
                        label={rec.category || rec.department}
                        variant="neutral"
                        showDot={false}
                      />
                    ) : null}
                  </div>

                  <h2 className="text-base font-semibold text-reude-charcoal">
                    {rec.title}
                  </h2>
                  <p className="text-sm text-gray-600">
                    {rec.description || rec.summary}
                  </p>

                  {rec.impact || rec.supporting_data ? (
                    <div className="mt-2 p-3 rounded-lg bg-gray-50 border border-gray-100 text-xs text-gray-600 space-y-1">
                      {rec.impact ? (
                        <p>
                          <span className="font-semibold text-reude-charcoal">
                            Expected Impact:
                          </span>{' '}
                          {rec.impact}
                        </p>
                      ) : null}
                      {rec.supporting_data ? (
                        <p className="font-mono text-[11px] text-gray-500">
                          Data:{' '}
                          {typeof rec.supporting_data === 'string'
                            ? rec.supporting_data
                            : JSON.stringify(rec.supporting_data)}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  <label className="text-xs font-medium text-gray-500">
                    Status:
                  </label>
                  <select
                    value={status}
                    onChange={(e) => handleStatusChange(rec.id, e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold bg-white text-reude-charcoal focus:ring-2 focus:ring-reude-orange focus:border-reude-orange outline-none"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt.replace('_', ' ')}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
