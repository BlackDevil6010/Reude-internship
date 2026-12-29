import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  DollarSign,
  Download,
  Receipt,
  RefreshCw,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../../api/axios';
import {
  EmptyState,
  ErrorAlert,
  LoadingSpinner,
  StatCard,
  StatusBadge,
} from '../../components/common';
import {
  displayMonth,
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  getStatusVariant,
} from './salesUtils';

function fmtDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getPresetRange(preset) {
  const today = new Date();
  if (preset === 'last-month') {
    return {
      start: fmtDate(new Date(today.getFullYear(), today.getMonth() - 1, 1)),
      end: fmtDate(new Date(today.getFullYear(), today.getMonth(), 0)),
    };
  }
  if (preset === 'last-3-months') {
    return {
      start: fmtDate(new Date(today.getFullYear(), today.getMonth() - 2, 1)),
      end: fmtDate(new Date(today.getFullYear(), today.getMonth() + 1, 0)),
    };
  }
  if (preset === 'this-year') {
    return {
      start: fmtDate(new Date(today.getFullYear(), 0, 1)),
      end: fmtDate(new Date(today.getFullYear(), 11, 31)),
    };
  }
  return {
    start: fmtDate(new Date(today.getFullYear(), today.getMonth(), 1)),
    end: fmtDate(new Date(today.getFullYear(), today.getMonth() + 1, 0)),
  };
}

export default function ReportsTab({ refreshKey }) {
  const [range, setRange] = useState('this-month');
  const [customStart, setCustomStart] = useState(() => getPresetRange('this-month').start);
  const [customEnd, setCustomEnd] = useState(() => getPresetRange('this-month').end);

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const effectiveDates = useMemo(() => {
    if (range === 'custom') {
      return { start: customStart, end: customEnd };
    }
    return getPresetRange(range);
  }, [range, customStart, customEnd]);

  const fetchReports = useCallback(async () => {
    if (effectiveDates.start > effectiveDates.end) {
      setError('Start date must be on or before end date.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/sales/reports/', {
        params: {
          start_date: effectiveDates.start,
          end_date: effectiveDates.end,
        },
      });
      setReport(res.data || {});
    } catch (err) {
      setError(
        err?.response?.data?.detail || err?.message || 'Unable to load sales reports.'
      );
    } finally {
      setLoading(false);
    }
  }, [effectiveDates.start, effectiveDates.end]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports, refreshKey]);

  const summary = useMemo(() => {
    const s = report?.summary || {};
    return {
      total_sales: Number(s.total_sales ?? 0),
      completed_sales: Number(s.completed_sales ?? 0),
      completed_revenue: Number(s.completed_revenue ?? 0),
      average_completed_sale: Number(s.average_completed_sale ?? 0),
      total_target_value: Number(s.total_target_value ?? 0),
    };
  }, [report]);

  const monthlySales = useMemo(() => {
    const list = Array.isArray(report?.monthly_sales) ? report.monthly_sales : [];
    return list.map((m) => ({
      month: m.month,
      label: displayMonth(m.month),
      revenue: Number(m.revenue || 0),
    }));
  }, [report]);

  const salesStatus = useMemo(() => {
    if (Array.isArray(report?.sales_status)) return report.sales_status;
    if (report?.sales_status && typeof report.sales_status === 'object') {
      return Object.entries(report.sales_status).map(([st, val]) => ({
        status: st,
        count: typeof val === 'object' ? Number(val.count || 0) : Number(val || 0),
        amount: typeof val === 'object' ? Number(val.amount || 0) : 0,
      }));
    }
    return [];
  }, [report]);

  const targetPerformance = useMemo(
    () => (Array.isArray(report?.target_performance) ? report.target_performance : []),
    [report]
  );

  const exportCsv = () => {
    if (!report) return;
    const rows = [
      [
        'Report Section',
        'Name',
        'Period / Status',
        'Count',
        'Target Amount (INR)',
        'Revenue / Amount (INR)',
        'Remaining (INR)',
        'Achievement (%)',
      ],
      [
        'Summary',
        'Total sales',
        `${effectiveDates.start} to ${effectiveDates.end}`,
        summary.total_sales,
        '',
        '',
        '',
        '',
      ],
      [
        'Summary',
        'Completed sales',
        `${effectiveDates.start} to ${effectiveDates.end}`,
        summary.completed_sales,
        '',
        '',
        '',
        '',
      ],
      [
        'Summary',
        'Completed revenue',
        `${effectiveDates.start} to ${effectiveDates.end}`,
        '',
        '',
        summary.completed_revenue,
        '',
        '',
      ],
      [
        'Summary',
        'Average completed sale',
        `${effectiveDates.start} to ${effectiveDates.end}`,
        '',
        '',
        summary.average_completed_sale,
        '',
        '',
      ],
      [
        'Summary',
        'Total target value',
        `${effectiveDates.start} to ${effectiveDates.end}`,
        '',
        summary.total_target_value,
        '',
        '',
        '',
      ],
      ...monthlySales.map((m) => [
        'Monthly revenue',
        m.label,
        m.month,
        '',
        '',
        m.revenue,
        '',
        '',
      ]),
      ...salesStatus.map((s) => [
        'Sales status',
        s.status,
        `${effectiveDates.start} to ${effectiveDates.end}`,
        s.count,
        '',
        Number(s.amount || 0),
        '',
        '',
      ]),
      ...targetPerformance.map((t) => [
        'Target performance',
        t.title || t.name || 'Target',
        `${t.period_start} to ${t.period_end}`,
        '',
        Number(t.target_amount || 0),
        Number(t.actual_revenue || 0),
        Number(t.remaining_amount || 0),
        Number(t.achievement_percentage || 0),
      ]),
    ];

    const csv = rows
      .map((row) =>
        row.map((val) => `"${String(val ?? '').replace(/"/g, '""')}"`).join(',')
      )
      .join('\r\n');
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reude-sales-report-${effectiveDates.start}-to-${effectiveDates.end}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setNotice('Sales report exported as CSV.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Sales Reports</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Revenue analytics, sales status breakdown, target performance, and CSV export.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchReports}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-reude-orange hover:text-reude-orange transition-colors shadow-sm cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={!report || loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-reude-orange text-white text-xs font-semibold hover:bg-reude-orange-dark transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>

      {error ? <ErrorAlert message={error} onDismiss={() => setError('')} /> : null}
      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {notice}
        </div>
      ) : null}

      {/* Date Range Filter */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Date Range
          </label>
          <select
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
          >
            <option value="this-month">This month</option>
            <option value="last-month">Last month</option>
            <option value="last-3-months">Last 3 months</option>
            <option value="this-year">This year</option>
            <option value="custom">Custom range</option>
          </select>
        </div>
        {range === 'custom' ? (
          <>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={customStart}
                max={customEnd}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                End Date
              </label>
              <input
                type="date"
                value={customEnd}
                min={customStart}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-reude-orange/25 focus:border-reude-orange"
              />
            </div>
          </>
        ) : null}
        <div className="text-xs font-medium text-slate-500 pb-2">
          Showing: <strong className="text-slate-800">{formatDate(effectiveDates.start)}</strong> –{' '}
          <strong className="text-slate-800">{formatDate(effectiveDates.end)}</strong>
        </div>
      </div>

      {loading && !report ? (
        <div className="py-16">
          <LoadingSpinner size="lg" label="Generating sales report..." />
        </div>
      ) : (
        <>
          {/* Summary KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <StatCard
              title="Total Sales"
              value={String(summary.total_sales)}
              subtitle="In selected period"
              icon={Receipt}
              accentColor="info"
            />
            <StatCard
              title="Completed Sales"
              value={String(summary.completed_sales)}
              subtitle="Closed transactions"
              icon={CheckCircle2}
              accentColor="success"
            />
            <StatCard
              title="Completed Revenue"
              value={formatCompactCurrency(summary.completed_revenue)}
              subtitle="Period revenue"
              icon={DollarSign}
              accentColor="orange"
            />
            <StatCard
              title="Avg Completed Sale"
              value={formatCompactCurrency(summary.average_completed_sale)}
              subtitle="Per completed deal"
              icon={TrendingUp}
              accentColor="warning"
            />
            <StatCard
              title="Target Value"
              value={formatCompactCurrency(summary.total_target_value)}
              subtitle="Overlapping targets"
              icon={Target}
              accentColor="orange"
            />
          </div>

          {/* Monthly Sales Revenue Chart & Table */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Monthly Sales Revenue</h3>
              <p className="text-xs text-slate-500">Completed revenue grouped by month</p>
            </div>
            {monthlySales.length === 0 ? (
              <EmptyState
                icon={BarChart3}
                title="No monthly revenue data"
                description="No completed sales fall within the selected date range."
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlySales}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                      <Tooltip formatter={(val) => formatCurrency(val)} />
                      <Bar
                        dataKey="revenue"
                        name="Revenue"
                        fill="#FF6F03"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="overflow-x-auto border border-slate-100 rounded-xl">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                        <th className="px-4 py-2.5">Month</th>
                        <th className="px-4 py-2.5 text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {monthlySales.map((m) => (
                        <tr key={m.month}>
                          <td className="px-4 py-2.5 font-medium text-slate-800">{m.label}</td>
                          <td className="px-4 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                            {formatCurrency(m.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Sales Status Breakdown */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Sales Status Breakdown</h3>
              <p className="text-xs text-slate-500">
                Sales in selected date range grouped by status
              </p>
            </div>
            {salesStatus.length === 0 ? (
              <div className="p-6 text-xs text-slate-500">No status breakdown available.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Number of Sales</th>
                      <th className="px-5 py-3">Total Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {salesStatus.map((s) => (
                      <tr key={s.status}>
                        <td className="px-5 py-3">
                          <StatusBadge label={s.status} variant={getStatusVariant(s.status)} />
                        </td>
                        <td className="px-5 py-3 font-semibold text-slate-800">{s.count}</td>
                        <td className="px-5 py-3 font-bold text-slate-900 tabular-nums">
                          {formatCurrency(s.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Target Performance Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Target Performance</h3>
              <p className="text-xs text-slate-500">
                Targets overlapping the selected date range
              </p>
            </div>
            {targetPerformance.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Target}
                  title="No overlapping targets"
                  description="No sales targets overlap the selected date range."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                      <th className="px-5 py-3">Target</th>
                      <th className="px-5 py-3">Period</th>
                      <th className="px-5 py-3">Target Value</th>
                      <th className="px-5 py-3">Actual Revenue</th>
                      <th className="px-5 py-3 min-w-[160px]">Achievement</th>
                      <th className="px-5 py-3">Remaining</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {targetPerformance.map((t, idx) => {
                      const pct = Math.max(0, Number(t.achievement_percentage || 0));
                      return (
                        <tr key={t.id || t.target_id || idx}>
                          <td className="px-5 py-3.5 font-semibold text-slate-900">
                            {t.title || t.name || `Target #${idx + 1}`}
                          </td>
                          <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">
                            {formatDate(t.period_start)} – {formatDate(t.period_end)}
                          </td>
                          <td className="px-5 py-3.5 font-bold text-slate-900 tabular-nums">
                            {formatCurrency(t.target_amount)}
                          </td>
                          <td className="px-5 py-3.5 font-semibold text-emerald-700 tabular-nums">
                            {formatCurrency(t.actual_revenue)}
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-bold text-slate-800">{pct.toFixed(1)}%</span>
                            </div>
                            <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  pct >= 100 ? 'bg-emerald-500' : 'bg-reude-orange'
                                }`}
                                style={{ width: `${Math.min(100, pct)}%` }}
                              />
                            </div>
                          </td>
                          <td className="px-5 py-3.5 text-slate-700 tabular-nums">
                            {formatCurrency(t.remaining_amount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
