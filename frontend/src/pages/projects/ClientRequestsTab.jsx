import { useCallback, useEffect, useState } from 'react';
import {
  Inbox,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import api from '../../api/axios';
import {
  EmptyState,
  ErrorAlert,
  LoadingSpinner,
  StatusBadge,
} from '../../components/common';
import {
  PRIORITIES,
  ProjectModal,
  REQUEST_STATUSES,
  formatDateTime,
  getPriorityVariant,
  getProjectStatusVariant,
  unwrapList,
} from './projectUtils';

const EMPTY_REQUEST = {
  title: '',
  client_name: '',
  description: '',
  priority: 'MEDIUM',
  status: 'NEW',
  project: '',
};

export default function ClientRequestsTab({ refreshKey, onDataChanged }) {
  const [requests, setRequests] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_REQUEST);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [reqRes, projRes] = await Promise.all([
        api.get('/projects/client-requests/'),
        api.get('/projects/'),
      ]);
      setRequests(unwrapList(reqRes.data));
      setProjects(unwrapList(projRes.data));
    } catch (err) {
      setError(err?.message || 'Unable to load client requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll, refreshKey]);

  const projectMap = Object.fromEntries(projects.map((p) => [String(p.id), p]));

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_REQUEST);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (req) => {
    setEditing(req);
    setForm({
      title: req.title || '',
      client_name: req.client_name || '',
      description: req.description || '',
      priority: req.priority || 'MEDIUM',
      status: req.status || 'NEW',
      project: req.project || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.client_name.trim()) {
      setFormError('Request title and client name are required.');
      return;
    }
    setSaving(true);
    setFormError('');
    const payload = {
      title: form.title.trim(),
      client_name: form.client_name.trim(),
      description: form.description,
      priority: form.priority,
      status: form.status,
      project: form.project || null,
    };
    try {
      if (editing) {
        await api.patch(`/projects/client-requests/${editing.id}/`, payload);
      } else {
        await api.post('/projects/client-requests/', payload);
      }
      setModalOpen(false);
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setFormError(err?.message || 'Unable to save client request.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (req, newStatus) => {
    try {
      await api.patch(`/projects/client-requests/${req.id}/`, { status: newStatus });
      setRequests((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: newStatus } : r))
      );
      onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'Unable to update request status.');
    }
  };

  const handleDelete = async (req) => {
    if (!window.confirm(`Delete client request "${req.title}"?`)) return;
    try {
      await api.delete(`/projects/client-requests/${req.id}/`);
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'Unable to delete client request.');
    }
  };

  const filtered = requests.filter((r) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      r.title?.toLowerCase().includes(q) ||
      r.client_name?.toLowerCase().includes(q) ||
      r.description?.toLowerCase().includes(q);
    const matchStatus = !statusFilter || r.status === statusFilter;
    const matchPriority = !priorityFilter || r.priority === priorityFilter;
    return matchSearch && matchStatus && matchPriority;
  });

  if (loading && requests.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-12">
        <LoadingSpinner size="lg" label="Loading client requests..." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error ? <ErrorAlert title="Client Requests Error" message={error} /> : null}

      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search client or request..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-reude-orange/40"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white"
          >
            <option value="">All Statuses</option>
            {REQUEST_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white"
          >
            <option value="">All Priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white text-sm font-semibold shadow-sm transition-colors"
        >
          <Plus className="h-4 w-4" />
          New Request
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10">
          <EmptyState
            icon={Inbox}
            title="No client requests"
            description="Log incoming client requests and link them to active projects."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((req) => {
            const linkedProj = req.project ? projectMap[String(req.project)] : null;
            return (
              <div
                key={req.id}
                className="bg-white rounded-xl border border-gray-200 p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-reude-orange">
                      {req.client_name}
                    </span>
                    <StatusBadge
                      label={req.priority}
                      variant={getPriorityVariant(req.priority)}
                    />
                  </div>
                  <h3 className="text-sm font-bold text-reude-charcoal">{req.title}</h3>
                  {req.description ? (
                    <p className="text-xs text-gray-500 line-clamp-3">{req.description}</p>
                  ) : null}
                  {linkedProj ? (
                    <p className="text-xs text-gray-600 bg-gray-50 px-2.5 py-1 rounded-lg border border-gray-100">
                      Linked: <span className="font-mono text-gray-400">{linkedProj.code}</span>{' '}
                      <span className="font-medium">{linkedProj.name}</span>
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2 pt-2 border-t border-gray-100">
                  <div className="flex items-center justify-between text-[11px] text-gray-400">
                    <span>{formatDateTime(req.created_at)}</span>
                    <StatusBadge
                      label={req.status}
                      variant={getProjectStatusVariant(req.status)}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={req.status}
                      onChange={(e) => handleStatusChange(req, e.target.value)}
                      className="text-xs px-2 py-1 rounded border border-gray-200 bg-gray-50 text-reude-charcoal font-medium"
                    >
                      {REQUEST_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(req)}
                        className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100"
                        title="Edit Request"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(req)}
                        className="p-1.5 rounded-lg text-gray-400 hover:bg-red-50 hover:text-reude-error"
                        title="Delete Request"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ProjectModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Client Request' : 'New Client Request'}
        subtitle="Capture client intake requests and route them to projects"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError ? <ErrorAlert title="Validation Error" message={formError} /> : null}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Request Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300"
              placeholder="e.g. SSO Integration for Client Portal"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Client Name *</label>
            <input
              type="text"
              required
              value={form.client_name}
              onChange={(e) => setForm({ ...form, client_name: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300"
              placeholder="e.g. Acme Corp"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white"
              >
                {PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white"
              >
                {REQUEST_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Linked Project (optional)
            </label>
            <select
              value={form.project}
              onChange={(e) => setForm({ ...form, project: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white"
            >
              <option value="">Unassigned</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-gray-700 rounded-lg border border-gray-300 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-white rounded-lg bg-reude-orange hover:bg-reude-orange-dark disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Request'}
            </button>
          </div>
        </form>
      </ProjectModal>
    </div>
  );
}
