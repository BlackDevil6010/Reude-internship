import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FolderKanban,
  Handshake,
  Pencil,
  Search,
  Send,
} from 'lucide-react';
import api from '../../api/axios';
import {
  EmptyState,
  ErrorAlert,
  LoadingSpinner,
  StatusBadge,
} from '../../components/common';
import { useAuth } from '../../context/AuthContext';
import {
  PRIORITIES,
  ProjectModal,
  getPriorityVariant,
  unwrapList,
} from './projectUtils';

const CONNECT_STATUSES = [
  'PENDING',
  'IN_REVIEW',
  'ACCEPTED',
  'IN_PROGRESS',
  'COMPLETED',
  'REJECTED',
];

const STATUS_BADGE_MAP = {
  PENDING: 'warning',
  IN_REVIEW: 'info',
  ACCEPTED: 'info',
  IN_PROGRESS: 'brand',
  COMPLETED: 'success',
  REJECTED: 'danger',
};

export default function SalesConnectTab({ refreshKey, onDataChanged }) {
  const { isSuperAdmin } = useAuth();
  const [requests, setRequests] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({
    status: 'IN_REVIEW',
    project: '',
    project_notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (priorityFilter) params.priority = priorityFilter;
      if (search.trim()) params.search = search.trim();

      const [reqRes, projRes] = await Promise.all([
        api.get('/projects/sales-connect/', { params }),
        api.get('/projects/'),
      ]);
      setRequests(unwrapList(reqRes.data));
      setProjects(unwrapList(projRes.data));
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || 'Failed to load Sales Connect requests.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, priorityFilter, search]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll, refreshKey]);

  const stats = useMemo(() => {
    const total = requests.length;
    const pending = requests.filter((r) => r.status === 'PENDING').length;
    const active = requests.filter((r) =>
      ['IN_REVIEW', 'ACCEPTED', 'IN_PROGRESS'].includes(r.status)
    ).length;
    const completed = requests.filter((r) => r.status === 'COMPLETED').length;
    return { total, pending, active, completed };
  }, [requests]);

  const openReviewModal = (item) => {
    setSelected(item);
    setForm({
      status: item.status || 'IN_REVIEW',
      project: item.project || '',
      project_notes: item.project_notes || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!selected) return;

    setSaving(true);
    setFormError('');
    try {
      await api.patch(`/projects/sales-connect/${selected.id}/`, {
        status: form.status,
        project: form.project || null,
        project_notes: form.project_notes.trim(),
      });
      setModalOpen(false);
      await fetchAll();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      setFormError(
        err?.response?.data?.detail || err?.message || 'Failed to update Sales Connect handoff.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Sales Connect</h2>
          <p className="text-xs text-slate-500">
            Review incoming client project handoffs from Sales, link them to Projects, and post delivery updates.
          </p>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <Send className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Total Handoffs</div>
            <div className="text-xl font-bold text-slate-900">{stats.total}</div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Pending Review</div>
            <div className="text-xl font-bold text-slate-900">{stats.pending}</div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-orange-50 text-reude-orange flex items-center justify-center">
            <FolderKanban className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Active Delivery</div>
            <div className="text-xl font-bold text-slate-900">{stats.active}</div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Completed</div>
            <div className="text-xl font-bold text-slate-900">{stats.completed}</div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by SPR #, title, client, SO #, or linked project..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-reude-orange/30 focus:border-reude-orange"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="">All Statuses</option>
          {CONNECT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace('_', ' ')}
            </option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="">All Priorities</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      {error && <ErrorAlert message={error} onRetry={fetchAll} />}

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="py-16">
            <LoadingSpinner size="lg" label="Loading Sales Connect handoffs..." />
          </div>
        ) : requests.length === 0 ? (
          <div className="py-12">
            <EmptyState
              icon={Handshake}
              title="No incoming Sales handoffs"
              description="When the Sales team submits a Project Connect request, it will appear here for review."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-left">Request #</th>
                  <th className="px-4 py-3 text-left">Title & Client</th>
                  <th className="px-4 py-3 text-left">Sales Order</th>
                  <th className="px-4 py-3 text-left">Priority</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Linked Project</th>
                  <th className="px-4 py-3 text-left">Target Date</th>
                  <th className="px-4 py-3 text-left">Requested By</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {item.request_number}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{item.title}</div>
                      <div className="text-xs text-slate-500">{item.client_name}</div>
                      {item.description && (
                        <div className="text-xs text-slate-400 line-clamp-1 mt-0.5">
                          {item.description}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-600">
                      {item.sales_order_number || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={item.priority}
                        variant={getPriorityVariant(item.priority)}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={item.status.replace('_', ' ')}
                        variant={STATUS_BADGE_MAP[item.status] || 'neutral'}
                      />
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {item.project_name ? (
                        <div>
                          <div className="font-semibold text-slate-800">{item.project_name}</div>
                          {item.project_code && (
                            <div className="text-slate-400 font-mono">{item.project_code}</div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {item.target_delivery_date || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {item.created_by_email || '—'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {!isSuperAdmin ? (
                        <button
                          type="button"
                          onClick={() => openReviewModal(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:border-reude-orange hover:text-reude-orange hover:bg-orange-50 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Update
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Read-only</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review / Link Project Modal */}
      {modalOpen && selected && (
        <ProjectModal
          title={`Update Sales Handoff (${selected.request_number})`}
          onClose={() => setModalOpen(false)}
        >
          <form onSubmit={handleUpdate} className="space-y-4">
            {formError && <ErrorAlert message={formError} />}
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
              <div className="font-semibold text-slate-900">{selected.title}</div>
              <div className="text-slate-600">
                Client: <span className="font-medium">{selected.client_name}</span>
                {selected.sales_order_number ? ` · SO: ${selected.sales_order_number}` : ''}
              </div>
              {selected.description && (
                <p className="text-slate-500 pt-1">{selected.description}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Handoff Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {CONNECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Link to Project (Optional)
              </label>
              <select
                value={form.project}
                onChange={(e) => setForm({ ...form, project: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">— No project linked —</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code ? `[${p.code}] ` : ''}
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Notes for Sales Team
              </label>
              <textarea
                rows={3}
                value={form.project_notes}
                onChange={(e) => setForm({ ...form, project_notes: e.target.value })}
                placeholder="Share intake status, assigned project timeline, or blockers with Sales..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-reude-orange/30 focus:border-reude-orange"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-reude-orange text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Updating...' : 'Save Update'}
              </button>
            </div>
          </form>
        </ProjectModal>
      )}
    </div>
  );
}
