import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock,
  DollarSign,
  Pencil,
  Plus,
  Target,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import api from '../../api/axios';
import {
  EmptyState,
  ErrorAlert,
  LoadingSpinner,
  StatCard,
  StatusBadge,
} from '../../components/common';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  unwrapList,
} from './salesUtils';

function defaultMonthBounds() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const lastDay = String(new Date(y, now.getMonth() + 1, 0).getDate()).padStart(2, '0');
  return {
    start: `${y}-${m}-01`,
    end: `${y}-${m}-${lastDay}`,
  };
}

export default function TargetsTab({ refreshKey, onDataChanged }) {
  const [targets, setTargets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(() => {
    const { start, end } = defaultMonthBounds();
    return {
      title: '',
      period_start: start,
      period_end: end,
      target_amount: '',
      notes: '',
    };
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchTargets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/sales/targets/');
      setTargets(unwrapList(res.data));
    } catch (err) {
      setError(
        err?.response?.data?.detail || err?.message || 'Unable to load sales targets.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTargets();
  }, [fetchTargets, refreshKey]);

  const stats = useMemo(() => {
    const totalValue = targets.reduce((s, t) => s + Number(t.target_amount || 0), 0);
    const actualRevenue = targets.reduce(
      (s, t) => s + Number(t.actual_revenue ?? t.achieved_amount ?? 0),
      0
    );
    const remaining = targets.reduce(
      (s, t) =>
        s +
        Number(
          t.remaining_amount ??
            Math.max(0, Number(t.target_amount || 0) - Number(t.achieved_amount || 0))
        ),
      0
    );
    return {
      count: targets.length,
      totalValue,
      actualRevenue,
      remaining,
    };
  }, [targets]);

  const openCreateModal = () => {
    const { start, end } = defaultMonthBounds();
    setEditing(null);
    setForm({
      title: '',
      period_start: start,
      period_end: end,
      target_amount: '',
      notes: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (target) => {
    setEditing(target);
    setForm({
      title: target.title || '',
      period_start: target.period_start ? String(target.period_start).slice(0, 10) : '',
      period_end: target.period_end ? String(target.period_end).slice(0, 10) : '',
      target_amount: target.target_amount ?? '',
      notes: target.notes || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const amt = Number(form.target_amount);
    if (!form.title.trim() || !form.period_start || !form.period_end) {
      setFormError('Title, start date, and end date are required.');
      return;
    }
    if (form.period_end < form.period_start) {
      setFormError('End date must be on or after start date.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError('Target amount must be greater than zero.');
      return;
    }

    setSaving(true);
    setFormError('');
    setNotice('');
    try {
      const payload = {
        title: form.title.trim(),
        period_start: form.period_start,
        period_end: form.period_end,
        target_amount: amt,
        notes: form.notes.trim(),
      };
      if (editing) {
        await api.patch(`/sales/targets/${editing.id}/`, payload);
        setNotice(`Target "${payload.title}" updated.`);
      } else {
        await api.post('/sales/targets/', payload);
        setNotice(`Target "${payload.title}" created.`);
      }
      setModalOpen(false);
      await fetchTargets();
      onDataChanged?.();
    } catch (err) {
      const data = err?.response?.data;
      const detail =
        data?.detail ||
        (data && typeof data === 'object' ? Object.values(data).flat().join(' ') : '') ||
        err?.message ||
        'Failed to save sales target.';
      setFormError(detail);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (target) => {
    if (!window.confirm(`Delete sales target "${target.title}"?`)) return;
    setError('');
    setNotice('');
    try {
      await api.delete(`/sales/targets/${target.id}/`);
      setNotice(`Target "${target.title}" deleted.`);
      await fetchTargets();
      onDataChanged?.();
    } catch (err) {
      setError(
        err?.response?.data?.detail || err?.message || 'Unable to delete target.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Sales Targets</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track completed revenue against target periods and quotas.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-reude-orange text-white text-xs font-semibold hover:bg-reude-orange-dark transition-colors shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Create Target
        </button>
      </div>

      {error ? <ErrorAlert message={error} onDismiss={() => setError('')} /> : null}
      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-emerald-600 hover:text-emerald-900 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Targets"
          value={String(stats.count)}
          subtitle="Configured target periods"
          icon={Target}
          accentColor="orange"
        />
        <StatCard
          title="Total Target Value"
          value={formatCompactCurrency(stats.totalValue)}
          subtitle="Combined target goal"
          icon={DollarSign}
          accentColor="info"
        />
        <StatCard
          title="Actual Revenue"
          value={formatCompactCurrency(stats.actualRevenue)}
          subtitle="Completed sales in periods"
          icon={TrendingUp}
          accentColor="success"
        />
        <StatCard
          title="Remaining"
          value={formatCompactCurrency(stats.remaining)}
          subtitle="Amount needed to meet goals"
          icon={Clock}
          accentColor="warning"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16">
            <LoadingSpinner size="lg" label="Loading sales targets..." />
          </div>
        ) : targets.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={Target}
              title="No sales targets yet"
              description="Create your first sales target to track revenue achievement."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <th className="px-5 py-3">Target</th>
                  <th className="px-5 py-3">Period</th>
                  <th className="px-5 py-3">Target Amount</th>
                  <th className="px-5 py-3">Actual Revenue</th>
                  <th className="px-5 py-3 min-w-[180px]">Progress</th>
                  <th className="px-5 py-3">Remaining</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {targets.map((t) => {
                  const targetAmt = Number(t.target_amount || 0);
                  const actualAmt = Number(t.actual_revenue ?? t.achieved_amount ?? 0);
                  const remainingAmt = Number(
                    t.remaining_amount ?? Math.max(0, targetAmt - actualAmt)
                  );
                  const pct =
                    t.achievement_percentage !== undefined
                      ? Math.max(0, Number(t.achievement_percentage))
                      : targetAmt > 0
                        ? (actualAmt / targetAmt) * 100
                        : 0;

                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-900">{t.title}</div>
                        {t.notes ? (
                          <div className="text-[11px] text-slate-500 truncate max-w-xs">
                            {t.notes}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">
                        {formatDate(t.period_start)} – {formatDate(t.period_end)}
                      </td>
                      <td className="px-5 py-3.5 font-bold text-slate-900 tabular-nums">
                        {formatCurrency(targetAmt)}
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-emerald-700 tabular-nums">
                        {formatCurrency(actualAmt)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-bold text-slate-800">{pct.toFixed(1)}%</span>
                          {pct >= 100 ? (
                            <StatusBadge label="Achieved" variant="success" showDot={false} />
                          ) : null}
                        </div>
                        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              pct >= 100 ? 'bg-emerald-500' : 'bg-reude-orange'
                            }`}
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700 tabular-nums">
                        {formatCurrency(remainingAmt)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(t)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-reude-orange hover:bg-orange-50 transition-colors cursor-pointer"
                            title="Edit target"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(t)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            title="Delete target"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editing ? 'Edit Sales Target' : 'Create Sales Target'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {formError ? (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              ) : null}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="Q4 Revenue Target"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Target Amount (INR) *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={form.target_amount}
                    onChange={(e) => setForm({ ...form, target_amount: e.target.value })}
                    placeholder="500000"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Period Start *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.period_start}
                    onChange={(e) => setForm({ ...form, period_start: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Period End *
                  </label>
                  <input
                    type="date"
                    required
                    min={form.period_start}
                    value={form.period_end}
                    onChange={(e) => setForm({ ...form, period_end: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional target notes..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-reude-orange text-white text-xs font-semibold hover:bg-reude-orange-dark disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Target'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
