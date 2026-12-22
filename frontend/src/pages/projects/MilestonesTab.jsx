import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Flag,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import api from '../../api/axios';
import {
  EmptyState,
  ErrorAlert,
  LoadingSpinner,
  StatusBadge,
} from '../../components/common';
import { ProjectModal, formatDate, unwrapList } from './projectUtils';

const EMPTY_MILESTONE = {
  project: '',
  title: '',
  description: '',
  due_date: '',
  is_completed: false,
};

export default function MilestonesTab({ refreshKey, onDataChanged }) {
  const [milestones, setMilestones] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_MILESTONE);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [mRes, pRes] = await Promise.all([
        api.get('/projects/milestones/'),
        api.get('/projects/'),
      ]);
      setMilestones(unwrapList(mRes.data));
      setProjects(unwrapList(pRes.data));
    } catch (err) {
      setError(err?.message || 'Unable to load milestones.');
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
    setForm({
      ...EMPTY_MILESTONE,
      project: projectFilter || (projects[0]?.id ?? ''),
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (m) => {
    setEditing(m);
    setForm({
      project: m.project || '',
      title: m.title || '',
      description: m.description || '',
      due_date: m.due_date || '',
      is_completed: Boolean(m.is_completed),
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.project) {
      setFormError('Project and milestone title are required.');
      return;
    }
    setSaving(true);
    setFormError('');
    const payload = {
      project: form.project,
      title: form.title.trim(),
      description: form.description,
      due_date: form.due_date || null,
      is_completed: Boolean(form.is_completed),
    };
    try {
      if (editing) {
        await api.patch(`/projects/milestones/${editing.id}/`, payload);
      } else {
        await api.post('/projects/milestones/', payload);
      }
      setModalOpen(false);
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setFormError(err?.message || 'Unable to save milestone.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (m) => {
    try {
      await api.patch(`/projects/milestones/${m.id}/`, {
        is_completed: !m.is_completed,
      });
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'Unable to update milestone.');
    }
  };

  const handleDelete = async (m) => {
    if (!window.confirm(`Delete milestone "${m.title}"?`)) return;
    try {
      await api.delete(`/projects/milestones/${m.id}/`);
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'Unable to delete milestone.');
    }
  };

  const filtered = milestones.filter((m) => {
    const matchProj = !projectFilter || String(m.project) === String(projectFilter);
    const matchStatus =
      statusFilter === 'all' ||
      (statusFilter === 'completed' && m.is_completed) ||
      (statusFilter === 'pending' && !m.is_completed);
    return matchProj && matchStatus;
  });

  if (loading && milestones.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-12">
        <LoadingSpinner size="lg" label="Loading milestones..." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error ? <ErrorAlert title="Milestones Error" message={error} /> : null}

      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="completed">Completed</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white text-sm font-semibold shadow-sm transition-colors"
        >
          <Plus className="h-4 w-4" />
          New Milestone
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10">
          <EmptyState
            icon={Flag}
            title="No milestones yet"
            description="Create project milestones to track major delivery checkpoints."
          />
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">Milestone</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">Project</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">Due Date</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase text-gray-500">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((m) => {
                  const proj = projectMap[String(m.project)];
                  return (
                    <tr key={m.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 w-36">
                        <button
                          type="button"
                          onClick={() => handleToggle(m)}
                          className="inline-flex items-center gap-2 text-left"
                        >
                          {m.is_completed ? (
                            <CheckCircle2 className="h-4 w-4 text-reude-success shrink-0" />
                          ) : (
                            <Circle className="h-4 w-4 text-gray-400 shrink-0" />
                          )}
                          <StatusBadge
                            label={m.is_completed ? 'Completed' : 'Pending'}
                            variant={m.is_completed ? 'success' : 'warning'}
                          />
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <p className={`font-semibold ${m.is_completed ? 'line-through text-gray-400' : 'text-reude-charcoal'}`}>
                          {m.title}
                        </p>
                        {m.description ? (
                          <p className="text-xs text-gray-500 line-clamp-1">{m.description}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {proj ? (
                          <span>
                            <span className="font-mono text-xs text-gray-400 mr-1.5">{proj.code}</span>
                            {proj.name}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-600">{formatDate(m.due_date)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(m)}
                            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-reude-charcoal"
                            title="Edit Milestone"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(m)}
                            className="p-1.5 rounded-lg text-gray-400 hover:bg-red-50 hover:text-reude-error"
                            title="Delete Milestone"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ProjectModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Milestone' : 'New Milestone'}
        subtitle="Track key project checkpoints and target dates"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError ? <ErrorAlert title="Validation Error" message={formError} /> : null}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Project *</label>
            <select
              required
              value={form.project}
              onChange={(e) => setForm({ ...form, project: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white"
            >
              <option value="">Select a project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300"
              placeholder="e.g. Beta UAT Sign-off"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Due Date</label>
            <input
              type="date"
              value={form.due_date}
              onChange={(e) => setForm({ ...form, due_date: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={form.is_completed}
              onChange={(e) => setForm({ ...form, is_completed: e.target.checked })}
              className="rounded border-gray-300 text-reude-orange focus:ring-reude-orange"
            />
            Mark as completed
          </label>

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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Milestone'}
            </button>
          </div>
        </form>
      </ProjectModal>
    </div>
  );
}
