import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import api from '../../api/axios';
import {
  EmptyState,
  ErrorAlert,
  LoadingSpinner,
  PortalHeader,
  StatCard,
  StatusBadge,
} from '../../components/common';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency, unwrapList } from './salesUtils';

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
const STATUSES = ['PENDING', 'IN_REVIEW', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED'];

const STATUS_BADGE_MAP = {
  PENDING: 'warning',
  IN_REVIEW: 'info',
  ACCEPTED: 'info',
  IN_PROGRESS: 'brand',
  COMPLETED: 'success',
  REJECTED: 'danger',
};

const PRIORITY_BADGE_MAP = {
  LOW: 'neutral',
  MEDIUM: 'info',
  HIGH: 'warning',
  URGENT: 'danger',
};

const EMPTY_FORM = {
  title: '',
  client_name: '',
  sales_order_number: '',
  priority: 'MEDIUM',
  target_delivery_date: '',
  estimated_budget: '',
  description: '',
};

export default function SalesProjectConnectPage() {
  const { user, isSuperAdmin } = useAuth();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiStatus, setApiStatus] = useState('checking');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    setApiStatus('checking');
    setError('');
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (priorityFilter) params.priority = priorityFilter;
      if (search.trim()) params.search = search.trim();

      const res = await api.get('/sales/project-connect/', { params });
      setRequests(unwrapList(res.data));
      setApiStatus('online');
      setLastSyncedAt(new Date().toLocaleTimeString());
    } catch (err) {
      setApiStatus('degraded');
      setError(err?.response?.data?.detail || err?.message || 'Unable to load Project Connect requests.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, priorityFilter, search]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const stats = useMemo(() => {
    const total = requests.length;
    const pending = requests.filter((r) => r.status === 'PENDING').length;
    const active = requests.filter((r) =>
      ['IN_REVIEW', 'ACCEPTED', 'IN_PROGRESS'].includes(r.status)
    ).length;
    const completed = requests.filter((r) => r.status === 'COMPLETED').length;
    return { total, pending, active, completed };
  }, [requests]);

  const openCreateModal = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditing(item);
    setForm({
      title: item.title || '',
      client_name: item.client_name || '',
      sales_order_number: item.sales_order_number || '',
      priority: item.priority || 'MEDIUM',
      target_delivery_date: item.target_delivery_date || '',
      estimated_budget: item.estimated_budget ?? '',
      description: item.description || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.client_name.trim()) {
      setFormError('Title and Client Name are required.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const payload = {
        title: form.title.trim(),
        client_name: form.client_name.trim(),
        sales_order_number: form.sales_order_number.trim(),
        priority: form.priority,
        target_delivery_date: form.target_delivery_date || null,
        estimated_budget: form.estimated_budget !== '' ? form.estimated_budget : null,
        description: form.description.trim(),
      };

      if (editing) {
        await api.patch(`/sales/project-connect/${editing.id}/`, payload);
      } else {
        await api.post('/sales/project-connect/', payload);
      }
      setModalOpen(false);
      await fetchRequests();
    } catch (err) {
      setFormError(
        err?.response?.data?.detail ||
          err?.message ||
          'Failed to save Project Connect handoff.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Withdraw pending handoff "${item.title}" (${item.request_number})?`)) {
      return;
    }
    try {
      await api.delete(`/sales/project-connect/${item.id}/`);
      await fetchRequests();
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || 'Unable to withdraw request.');
    }
  };

  return (
    <div className="space-y-6">
      <PortalHeader
        title="Project Connect"
        subtitle={`Send client project handoffs to the Projects team and track delivery status — ${user?.email || ''}`}
        badgeLabel="SALES ↔ PROJECTS"
        apiStatus={apiStatus}
        lastSyncedAt={lastSyncedAt}
        error={error}
        onRefresh={fetchRequests}
        actions={
          <div className="flex items-center gap-2">
            <Link
              to="/sales"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-reude-charcoal hover:border-reude-orange hover:text-reude-orange transition-colors shadow-sm"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Sales
            </Link>
            {!isSuperAdmin && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-reude-orange text-white text-xs font-semibold hover:bg-orange-600 transition-colors shadow-sm cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                New Project Handoff
              </button>
            )}
          </div>
        }
      />

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Handoffs"
          value={stats.total}
          subtitle="All Sales → Projects requests"
          icon={Send}
          color="blue"
        />
        <StatCard
          title="Pending Review"
          value={stats.pending}
          subtitle="Awaiting Projects intake"
          icon={Clock}
          color="amber"
        />
        <StatCard
          title="Active Delivery"
          value={stats.active}
          subtitle="In Review / Accepted / In Progress"
          icon={FolderKanban}
          color="orange"
        />
        <StatCard
          title="Completed"
          value={stats.completed}
          subtitle="Delivered by Projects team"
          icon={CheckCircle2}
          color="emerald"
        />
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by SPR #, title, client, SO #, or project..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-reude-orange/30 focus:border-reude-orange"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-reude-orange/30"
        >
          <option value="">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace('_', ' ')}
            </option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-reude-orange/30"
        >
          <option value="">All Priorities</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      {error && <ErrorAlert message={error} onRetry={fetchRequests} />}

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16">
            <LoadingSpinner size="lg" label="Loading Project Connect handoffs..." />
          </div>
        ) : requests.length === 0 ? (
          <div className="py-12">
            <EmptyState
              icon={FolderKanban}
              title="No Project Connect handoffs yet"
              description="Submit a project handoff to connect a client deal or sales order with the Projects team."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-500">
                <tr>
                  <th className="px-4 py-3 text-left">Request #</th>
                  <th className="px-4 py-3 text-left">Title & Client</th>
                  <th className="px-4 py-3 text-left">Sales Order</th>
                  <th className="px-4 py-3 text-left">Priority</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Linked Project</th>
                  <th className="px-4 py-3 text-left">Target Date / Budget</th>
                  <th className="px-4 py-3 text-left">Projects Notes</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {requests.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-reude-charcoal whitespace-nowrap">
                      {item.request_number}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-reude-charcoal">{item.title}</div>
                      <div className="text-xs text-gray-500">{item.client_name}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600 font-mono">
                      {item.sales_order_number || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={item.priority}
                        variant={PRIORITY_BADGE_MAP[item.priority] || 'neutral'}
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
                          <div className="font-semibold text-reude-charcoal">{item.project_name}</div>
                          {item.project_code && (
                            <div className="text-gray-400 font-mono">{item.project_code}</div>
                          )}
                        </div>
                      ) : (
                        <span className="text-gray-400">Not linked yet</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600 whitespace-nowrap">
                      <div>{item.target_delivery_date || '—'}</div>
                      {item.estimated_budget != null && (
                        <div className="font-semibold text-emerald-700">
                          {formatCurrency(item.estimated_budget)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600 max-w-[220px]">
                      {item.project_notes ? (
                        <p className="line-clamp-2">{item.project_notes}</p>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {item.status === 'PENDING' && !isSuperAdmin ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="p-1.5 rounded-lg text-gray-500 hover:text-reude-orange hover:bg-orange-50 transition-colors cursor-pointer"
                            title="Edit pending handoff"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            title="Withdraw pending handoff"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-gray-400">Locked</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-base font-bold text-reude-charcoal">
                {editing ? `Edit Handoff (${editing.request_number})` : 'New Project Handoff'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && <ErrorAlert message={formError} />}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Project / Deliverable Title *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g., Enterprise CRM Rollout for Acme Corp"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-reude-orange/30 focus:border-reude-orange"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Client Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.client_name}
                    onChange={(e) => setForm({ ...form, client_name: e.target.value })}
                    placeholder="Acme Corp"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-reude-orange/30 focus:border-reude-orange"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Sales Order # (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.sales_order_number}
                    onChange={(e) => setForm({ ...form, sales_order_number: e.target.value })}
                    placeholder="SO-2026-001"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-reude-orange/30 focus:border-reude-orange"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Priority</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Target Delivery
                  </label>
                  <input
                    type="date"
                    value={form.target_delivery_date}
                    onChange={(e) => setForm({ ...form, target_delivery_date: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Est. Budget
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.estimated_budget}
                    onChange={(e) => setForm({ ...form, estimated_budget: e.target.value })}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Scope & Handoff Notes
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Key client requirements, deliverables, and timeline expectations..."
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-reude-orange/30 focus:border-reude-orange"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-reude-orange text-white text-xs font-semibold hover:bg-orange-600 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Send to Projects'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
