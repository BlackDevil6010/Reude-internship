import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileBarChart2,
  Flag,
  RefreshCw,
} from 'lucide-react';
import api from '../../api/axios';
import {
  EmptyState,
  ErrorAlert,
  LoadingSpinner,
  StatusBadge,
} from '../../components/common';
import {
  formatCurrency,
  formatDateTime,
  getProjectStatusVariant,
} from './projectUtils';

export default function ReportsTab({ refreshKey }) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/projects/reports/');
      setReport(res.data);
    } catch (err) {
      setError(err?.message || 'Unable to load project reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReport();
  }, [fetchReport, refreshKey]);

  const handleExportCsv = () => {
    const rows = report?.budget_summary || [];
    if (rows.length === 0) return;
    const headers = [
      'Code',
      'Project Name',
      'Status',
      'Allocated',
      'Spent',
      'Remaining',
      'Utilization %',
    ];
    const csvLines = [
      headers.join(','),
      ...rows.map((r) =>
        [
          `"${String(r.code || '').replace(/"/g, '""')}"`,
          `"${String(r.name || '').replace(/"/g, '""')}"`,
          r.status || '',
          r.budget_allocated ?? 0,
          r.budget_spent ?? 0,
          r.budget_remaining ?? 0,
          r.utilization_pct ?? 0,
        ].join(',')
      ),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `reude-projects-report-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (loading && !report) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-12">
        <LoadingSpinner size="lg" label="Generating project reports..." />
      </div>
    );
  }

  const milestoneSummary = report?.milestone_summary || { total: 0, completed: 0, pending: 0 };
  const milestonePct =
    milestoneSummary.total > 0
      ? Math.round((milestoneSummary.completed / milestoneSummary.total) * 100)
      : 0;
  const budgetRows = report?.budget_summary || [];

  return (
    <div className="space-y-6">
      {error ? <ErrorAlert title="Reports Notice" message={error} /> : null}

      {/* Report Header */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FileBarChart2 className="w-4 h-4 text-reude-orange" />
            Executive Project & Budget Report
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Generated: {formatDateTime(report?.generated_at)}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={budgetRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white text-xs font-semibold shadow-xs disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Milestone & Overdue Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Flag className="w-3.5 h-3.5 text-reude-orange" />
              Milestone Completion
            </h3>
            <span className="text-sm font-bold text-slate-900">{milestonePct}%</span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden mb-3">
            <div
              className="h-full bg-reude-orange rounded-full transition-all"
              style={{ width: `${milestonePct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>{milestoneSummary.completed} completed</span>
            <span>{milestoneSummary.pending} pending ({milestoneSummary.total} total)</span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-xs flex items-center justify-between">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              Overdue Deliverables
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Open tasks with due dates earlier than today
            </p>
          </div>
          <div className="text-3xl font-extrabold text-slate-900">
            {report?.overdue_tasks_count ?? 0}
          </div>
        </div>
      </div>

      {/* Budget Summary Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <h3 className="text-sm font-bold text-slate-900">Project Budget Utilization Summary</h3>
          <p className="text-xs text-slate-500">Allocated vs. spent breakdown across all projects</p>
        </div>

        {budgetRows.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={FileBarChart2}
              title="No project budgets available"
              description="Create projects with budget allocations to populate this report."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Code</th>
                  <th className="px-4 py-3 text-left font-semibold">Project</th>
                  <th className="px-4 py-3 text-left font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Allocated</th>
                  <th className="px-4 py-3 text-right font-semibold">Spent</th>
                  <th className="px-4 py-3 text-right font-semibold">Remaining</th>
                  <th className="px-4 py-3 text-right font-semibold">Utilization</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {budgetRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-700">{row.code}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{row.name}</td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={row.status}
                        variant={getProjectStatusVariant(row.status)}
                      />
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700">
                      {formatCurrency(row.budget_allocated)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700">
                      {formatCurrency(row.budget_spent)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">
                      {formatCurrency(row.budget_remaining)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="font-mono font-semibold text-slate-800">
                        {row.utilization_pct ?? 0}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
