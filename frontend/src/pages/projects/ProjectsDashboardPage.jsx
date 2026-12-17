import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  FolderKanban,
  PiggyBank,
  Users,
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
  LoadingSpinner,
  PortalHeader,
  StatCard,
  StatusBadge,
} from '../../components/common';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency, getProjectStatusVariant } from './projectUtils';

const STATUS_COLORS = [
  { key: 'planning', label: 'Planning', color: '#2563EB' },
  { key: 'active', label: 'Active', color: '#FF6F03' },
  { key: 'on_hold', label: 'On Hold', color: '#D97706' },
  { key: 'completed', label: 'Completed', color: '#16A34A' },
  { key: 'delayed', label: 'Delayed', color: '#DC2626' },
];

export default function ProjectsDashboardPage() {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiStatus, setApiStatus] = useState('checking');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [error, setError] = useState('');

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setApiStatus('checking');
    setError('');
    try {
      const res = await api.get('/projects/dashboard/');
      setDashboard(res.data);
      setApiStatus('online');
      setLastSyncedAt(new Date().toLocaleTimeString());
    } catch (err) {
      setApiStatus('degraded');
      setError(err?.message || 'Unable to load Project Management dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const statusChartData = dashboard
    ? STATUS_COLORS.map((s) => ({
        name: s.label,
        value: Number(dashboard[s.key] || 0),
        color: s.color,
      })).filter((d) => d.value > 0)
    : [];

  const workloadData = dashboard?.employee_workload || [];
  const budgetUtil = dashboard?.budget_utilization || {
    total_allocated: 0,
    total_spent: 0,
    remaining: 0,
    utilization_pct: 0,
    projects: [],
  };

  return (
    <div className="space-y-6">
      <PortalHeader
        title="Project Management Portal"
        subtitle={`Projects, milestones, workload, and budget execution — ${user?.email || ''}`}
        badgeLabel="PROJECTS"
        apiStatus={apiStatus}
        lastSyncedAt={lastSyncedAt}
        error={error}
        onRefresh={fetchDashboard}
      />

      {loading && !dashboard ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12">
          <LoadingSpinner size="lg" label="Loading project metrics..." />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Active Projects"
              value={dashboard?.active ?? 0}
              subtitle={`${dashboard?.total ?? 0} total • ${dashboard?.delayed ?? 0} delayed`}
              icon={FolderKanban}
              accentColor="orange"
            />
            <StatCard
              title="Task Completion"
              value={`${dashboard?.completion_pct ?? 0}%`}
              subtitle={`${dashboard?.completed_tasks ?? 0} of ${dashboard?.total_tasks ?? 0} done`}
              icon={CheckSquare}
              accentColor="success"
            />
            <StatCard
              title="Pending Tasks"
              value={dashboard?.pending_tasks ?? 0}
              subtitle="Open deliverables"
              icon={AlertTriangle}
              accentColor="warning"
            />
            <StatCard
              title="Budget Utilization"
              value={`${budgetUtil.utilization_pct ?? 0}%`}
              subtitle={`${formatCurrency(budgetUtil.total_spent)} / ${formatCurrency(budgetUtil.total_allocated)}`}
              icon={PiggyBank}
              accentColor="info"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="mb-4">
                <h2 className="text-base font-bold text-reude-charcoal flex items-center gap-2">
                  <FolderKanban className="h-4 w-4 text-reude-orange" />
                  Projects by Status
                </h2>
                <p className="text-xs text-gray-500">Portfolio distribution across lifecycle stages</p>
              </div>

              {statusChartData.length === 0 ? (
                <EmptyState
                  icon={FolderKanban}
                  title="No projects yet"
                  description="Create your first project to view lifecycle status analytics."
                />
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusChartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={95}
                        paddingAngle={3}
                      >
                        {statusChartData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="mb-4">
                <h2 className="text-base font-bold text-reude-charcoal flex items-center gap-2">
                  <Users className="h-4 w-4 text-reude-orange" />
                  Employee Task Workload
                </h2>
                <p className="text-xs text-gray-500">Pending vs completed tasks per team member</p>
              </div>

              {workloadData.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No assigned tasks yet"
                  description="Assign tasks to team members to track individual workload."
                />
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={workloadData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="full_name" tick={{ fontSize: 11, fill: '#6B7280' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#6B7280' }} />
                      <Tooltip />
                      <Legend />
                      <Bar
                        dataKey="pending_tasks"
                        name="Pending"
                        stackId="a"
                        fill="#FF6F03"
                        radius={[0, 0, 0, 0]}
                      />
                      <Bar
                        dataKey="completed_tasks"
                        name="Completed"
                        stackId="a"
                        fill="#16A34A"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {budgetUtil.projects && budgetUtil.projects.length > 0 ? (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
                <h3 className="text-sm font-bold text-reude-charcoal">Project Budget Utilization</h3>
                <span className="text-xs text-gray-500">
                  Remaining Portfolio Budget: {formatCurrency(budgetUtil.remaining)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">
                        Project
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">
                        Status
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase text-gray-500">
                        Allocated
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase text-gray-500">
                        Spent
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">
                        Utilization
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {budgetUtil.projects.map((p) => {
                      const pct = Math.min(100, Number(p.utilization_pct || 0));
                      const barColor =
                        pct >= 95 ? 'bg-reude-error' : pct >= 75 ? 'bg-reude-warning' : 'bg-reude-success';
                      return (
                        <tr key={p.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3">
                            <span className="font-mono text-xs text-gray-400 mr-2">{p.code}</span>
                            <span className="font-semibold text-reude-charcoal">{p.name}</span>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              label={p.status}
                              variant={getProjectStatusVariant(p.status)}
                            />
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-reude-charcoal">
                            {formatCurrency(p.budget_allocated)}
                          </td>
                          <td className="px-4 py-3 text-right text-gray-700">
                            {formatCurrency(p.budget_spent)}
                          </td>
                          <td className="px-4 py-3 w-48">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                                <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
                              </div>
                              <span className="text-xs font-semibold text-gray-600 w-12 text-right">
                                {p.utilization_pct}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
