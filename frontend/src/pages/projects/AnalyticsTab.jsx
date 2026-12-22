import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckSquare,
  FolderKanban,
  PiggyBank,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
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
} from '../../components/common';
import { formatCurrency } from './projectUtils';

const PIE_COLORS = ['#FF6F03', '#2563EB', '#16A34A', '#D97706', '#DC2626', '#64748B'];

export default function AnalyticsTab({ refreshKey }) {
  const [dashboard, setDashboard] = useState(null);
  const [reports, setReports] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, repRes] = await Promise.all([
        api.get('/projects/dashboard/'),
        api.get('/projects/reports/'),
      ]);
      setDashboard(dashRes.data);
      setReports(repRes.data);
    } catch (err) {
      setError(err?.message || 'Unable to load project analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics, refreshKey]);

  if (loading && !dashboard) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-12">
        <LoadingSpinner size="lg" label="Loading project analytics..." />
      </div>
    );
  }

  const projectStatusData = (reports?.projects_by_status || []).map((row) => ({
    name: String(row.status || '').replace('_', ' '),
    count: Number(row.count || 0),
  }));

  const taskStatusData = (reports?.tasks_by_status || []).map((row) => ({
    name: String(row.status || '').replace('_', ' '),
    count: Number(row.count || 0),
  }));

  const priorityData = (reports?.tasks_by_priority || []).map((row) => ({
    priority: row.priority || 'MEDIUM',
    tasks: Number(row.count || 0),
  }));

  const budgetChartData = (reports?.budget_summary || []).slice(0, 8).map((b) => ({
    name: b.code || b.name,
    Allocated: Number(b.budget_allocated || 0),
    Spent: Number(b.budget_spent || 0),
  }));

  const budgetUtil = dashboard?.budget_utilization || {};

  return (
    <div className="space-y-6">
      {error ? <ErrorAlert title="Analytics Notice" message={error} /> : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Portfolio Projects"
          value={dashboard?.total ?? 0}
          subtitle={`${dashboard?.active ?? 0} active • ${dashboard?.completed ?? 0} completed`}
          icon={FolderKanban}
          accentColor="orange"
        />
        <StatCard
          title="Task Completion"
          value={`${dashboard?.completion_pct ?? 0}%`}
          subtitle={`${dashboard?.completed_tasks ?? 0} / ${dashboard?.total_tasks ?? 0} tasks`}
          icon={CheckSquare}
          accentColor="success"
        />
        <StatCard
          title="Overdue Tasks"
          value={reports?.overdue_tasks_count ?? 0}
          subtitle="Past due date and open"
          icon={AlertTriangle}
          accentColor="warning"
        />
        <StatCard
          title="Budget Utilization"
          value={`${budgetUtil.utilization_pct ?? 0}%`}
          subtitle={`${formatCurrency(budgetUtil.total_spent)} spent`}
          icon={PiggyBank}
          accentColor="info"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-1">
            <Activity className="w-4 h-4 text-reude-orange" />
            Projects by Lifecycle Status
          </h3>
          <p className="text-xs text-slate-500 mb-4">Distribution across planning, active, and delivery stages</p>
          {projectStatusData.length === 0 ? (
            <EmptyState icon={FolderKanban} title="No project data" description="Create projects to view status analytics." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={projectStatusData}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={86}
                    paddingAngle={3}
                  >
                    {projectStatusData.map((entry, idx) => (
                      <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-1">
            <BarChart3 className="w-4 h-4 text-reude-orange" />
            Tasks by Workflow Stage
          </h3>
          <p className="text-xs text-slate-500 mb-4">Current task volume across board columns</p>
          {taskStatusData.length === 0 ? (
            <EmptyState icon={CheckSquare} title="No task data" description="Add tasks to view workflow analytics." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={taskStatusData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Tasks" fill="#0F172A" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-1">Budget Allocated vs. Spent</h3>
          <p className="text-xs text-slate-500 mb-4">Top projects financial burn comparison</p>
          {budgetChartData.length === 0 ? (
            <EmptyState icon={PiggyBank} title="No budget data" description="Add project budgets to view financial analytics." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={budgetChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatCurrency(val)} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Allocated" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Spent" fill="#FF6F03" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-1">Task Priority Distribution</h3>
          <p className="text-xs text-slate-500 mb-4">Workload urgency across active deliverables</p>
          {priorityData.length === 0 ? (
            <EmptyState icon={AlertTriangle} title="No priority data" description="Create tasks to view priority metrics." />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={priorityData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="priority" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="tasks" name="Tasks" fill="#FF6F03" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
