import { useCallback, useEffect, useState } from 'react';
import { Briefcase, CheckCircle2, Clock, Users } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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

export default function TeamWorkloadTab({ refreshKey }) {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchWorkload = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/projects/workload/');
      const data = res.data;
      const list = Array.isArray(data) ? data : data?.members || data?.results || [];
      setMembers(list);
    } catch (err) {
      setError(err?.message || 'Unable to load team workload.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWorkload();
  }, [fetchWorkload, refreshKey]);

  const totalMembers = members.length;
  const totalPending = members.reduce((acc, m) => acc + Number(m.pending_tasks ?? 0), 0);
  const totalCompleted = members.reduce((acc, m) => acc + Number(m.completed_tasks ?? 0), 0);

  if (loading && members.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-12">
        <LoadingSpinner size="lg" label="Loading PROJECTS department workload..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error ? <ErrorAlert title="Workload Error" message={error} /> : null}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="PROJECTS Team"
          value={totalMembers}
          subtitle="Department members"
          icon={Users}
          accentColor="orange"
        />
        <StatCard
          title="Open Deliverables"
          value={totalPending}
          subtitle="Pending assigned tasks"
          icon={Clock}
          accentColor="warning"
        />
        <StatCard
          title="Completed Tasks"
          value={totalCompleted}
          subtitle="Finished across team"
          icon={CheckCircle2}
          accentColor="success"
        />
      </div>

      {members.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10">
          <EmptyState
            icon={Users}
            title="No PROJECTS team members found"
            description="Department members and their assigned task capacity will appear here."
          />
        </div>
      ) : (
        <>
          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
            <div className="mb-4">
              <h2 className="text-base font-bold text-reude-charcoal flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-reude-orange" />
                Workload Distribution (PROJECTS Department)
              </h2>
              <p className="text-xs text-gray-500">Pending vs completed deliverables per team member</p>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={members} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="full_name" tick={{ fontSize: 11, fill: '#6B7280' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#6B7280' }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="pending_tasks" name="Pending" stackId="a" fill="#FF6F03" />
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
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {members.map((m) => {
              const pending = Number(m.pending_tasks ?? 0);
              const completed = Number(m.completed_tasks ?? 0);
              const total = Number(m.total_tasks ?? pending + completed);
              const completionPct = total > 0 ? Math.round((completed / total) * 100) : 0;
              const loadVariant =
                pending >= 6 ? 'error' : pending >= 3 ? 'warning' : 'success';

              return (
                <div
                  key={m.user_id || m.id || m.email}
                  className="bg-white rounded-xl border border-gray-200 p-5 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-reude-charcoal truncate">
                        {m.full_name || m.email}
                      </h3>
                      <p className="text-xs text-gray-500 truncate">{m.email}</p>
                      {m.job_title ? (
                        <p className="text-[11px] text-reude-orange font-medium mt-0.5">
                          {m.job_title}
                        </p>
                      ) : null}
                    </div>
                    <StatusBadge
                      label={`${pending} open`}
                      variant={loadVariant}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center bg-gray-50 rounded-lg p-2.5 text-xs">
                    <div>
                      <span className="block text-gray-400">Projects</span>
                      <span className="font-bold text-reude-charcoal">
                        {m.active_projects ?? m.projects_count ?? 0}
                      </span>
                    </div>
                    <div>
                      <span className="block text-gray-400">Pending</span>
                      <span className="font-bold text-reude-orange">{pending}</span>
                    </div>
                    <div>
                      <span className="block text-gray-400">Done</span>
                      <span className="font-bold text-reude-success">{completed}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-gray-500">
                      <span>Completion Rate</span>
                      <span className="font-semibold text-reude-charcoal">{completionPct}%</span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-reude-success rounded-full"
                        style={{ width: `${completionPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
