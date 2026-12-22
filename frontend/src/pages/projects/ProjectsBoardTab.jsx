import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  ExternalLink,
  FolderKanban,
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
  PROJECT_STATUSES,
  ProjectModal,
  formatCurrency,
  formatDate,
  getPriorityVariant,
  getProjectStatusVariant,
  unwrapList,
} from './projectUtils';

const EMPTY_FORM = {
  name: '',
  code: '',
  description: '',
  objectives: '',
  status: 'PLANNING',
  priority: 'MEDIUM',
  start_date: '',
  deadline: '',
  budget_allocated: '0.00',
  budget_spent: '0.00',
};

const BOARD_COLUMNS = [
  {
    key: 'PLANNING',
    title: 'Planning',
    badgeVariant: 'info',
    statuses: ['PLANNING'],
  },
  {
    key: 'ACTIVE',
    title: 'Active & In Flight',
    badgeVariant: 'brand',
    statuses: ['ACTIVE'],
  },
  {
    key: 'AT_RISK',
    title: 'On Hold / Delayed',
    badgeVariant: 'warning',
    statuses: ['ON_HOLD', 'DELAYED'],
  },
  {
    key: 'COMPLETED',
    title: 'Completed',
    badgeVariant: 'success',
    statuses: ['COMPLETED'],
  },
];

export default function ProjectsBoardTab({ refreshKey, onDataChanged }) {
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchProjects = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/projects/');
      setProjects(unwrapList(res.data));
    } catch (err) {
      setError(err?.message || 'Unable to load projects.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects, refreshKey]);

  const openCreate = () => {
    setEditingProject(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (proj) => {
    setEditingProject(proj);
    setForm({
      name: proj.name || '',
      code: proj.code || '',
      description: proj.description || '',
      objectives: proj.objectives || '',
      status: proj.status || 'PLANNING',
      priority: proj.priority || 'MEDIUM',
      start_date: proj.start_date || '',
      deadline: proj.deadline || '',
      budget_allocated: proj.budget_allocated ?? '0.00',
      budget_spent: proj.budget_spent ?? '0.00',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('Project name is required.');
      return;
    }
    setSaving(true);
    setFormError('');
    const payload = {
      name: form.name.trim(),
      description: form.description,
      objectives: form.objectives,
      status: form.status,
      priority: form.priority,
      start_date: form.start_date || null,
      deadline: form.deadline || null,
      budget_allocated: form.budget_allocated || '0.00',
      budget_spent: form.budget_spent || '0.00',
    };
    if (form.code.trim()) {
      payload.code = form.code.trim();
    }

    try {
      if (editingProject) {
        await api.patch(`/projects/${editingProject.id}/`, payload);
      } else {
        await api.post('/projects/', payload);
      }
      setModalOpen(false);
      await fetchProjects();
      onDataChanged?.();
    } catch (err) {
      setFormError(err?.message || 'Failed to save project.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (proj) => {
    if (!window.confirm(`Delete project "${proj.name}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/projects/${proj.id}/`);
      await fetchProjects();
      onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'Unable to delete project.');
    }
  };

  const filtered = projects.filter((p) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name?.toLowerCase().includes(q) ||
      p.code?.toLowerCase().includes(q) ||
      p.description?.toLowerCase().includes(q);
    const matchPriority = !priorityFilter || p.priority === priorityFilter;
    return matchSearch && matchPriority;
  });

  if (loading && projects.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-12">
        <LoadingSpinner size="lg" label="Loading projects board..." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error ? <ErrorAlert title="Projects Board Error" message={error} /> : null}

      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, name, description..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-reude-orange/40 focus:border-reude-orange"
            />
          </div>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-reude-orange/40"
          >
            <option value="">All Priorities</option>
            {PRIORITIES.map((pr) => (
              <option key={pr.value} value={pr.value}>
                {pr.label}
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
          New Project
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10">
          <EmptyState
            icon={FolderKanban}
            title="No matching projects"
            description="Create a new project or adjust your search filters."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {BOARD_COLUMNS.map((col) => {
            const colItems = filtered.filter((p) => col.statuses.includes(p.status));
            return (
              <div
                key={col.key}
                className="bg-gray-50/80 rounded-xl border border-gray-200/90 p-3.5 flex flex-col gap-3 min-h-[320px]"
              >
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-sm font-bold text-reude-charcoal">{col.title}</h3>
                  <StatusBadge label={String(colItems.length)} variant={col.badgeVariant} showDot={false} />
                </div>

                {colItems.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-8">No projects</p>
                ) : (
                  <div className="space-y-3">
                    {colItems.map((proj) => {
                      const pct = Math.min(100, Number(proj.completion_pct ?? 0));
                      return (
                        <div
                          key={proj.id}
                          className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs hover:shadow-md hover:border-reude-orange/40 transition-all space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[11px] font-mono text-gray-400 block">
                                {proj.code}
                              </span>
                              <button
                                type="button"
                                onClick={() => navigate(`/projects/detail/${proj.id}`)}
                                className="text-sm font-bold text-reude-charcoal hover:text-reude-orange text-left truncate block w-full"
                              >
                                {proj.name}
                              </button>
                            </div>
                            <StatusBadge
                              label={proj.priority}
                              variant={getPriorityVariant(proj.priority)}
                            />
                          </div>

                          {proj.description ? (
                            <p className="text-xs text-gray-500 line-clamp-2">{proj.description}</p>
                          ) : null}

                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] text-gray-500">
                              <span>
                                Tasks: {proj.tasks_completed ?? 0}/{proj.tasks_total ?? 0}
                              </span>
                              <span className="font-semibold text-reude-charcoal">{pct}%</span>
                            </div>
                            <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-reude-orange rounded-full transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between text-xs text-gray-500 pt-1 border-t border-gray-100">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5 text-gray-400" />
                              {formatDate(proj.deadline)}
                            </span>
                            <span className="font-medium text-reude-charcoal">
                              {formatCurrency(proj.budget_allocated)}
                            </span>
                          </div>

                          <div className="flex items-center justify-between pt-1">
                            <StatusBadge
                              label={proj.status}
                              variant={getProjectStatusVariant(proj.status)}
                            />
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => navigate(`/projects/detail/${proj.id}`)}
                                className="p-1.5 rounded-lg text-gray-500 hover:bg-reude-orange-light hover:text-reude-orange transition-colors"
                                title="Open Project Detail"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEdit(proj)}
                                className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-reude-charcoal transition-colors"
                                title="Edit Project"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(proj)}
                                className="p-1.5 rounded-lg text-gray-400 hover:bg-red-50 hover:text-reude-error transition-colors"
                                title="Delete Project"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ProjectModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingProject ? 'Edit Project' : 'Create New Project'}
        subtitle="Manage project scope, timeline, and budget allocation"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError ? <ErrorAlert title="Validation Error" message={formError} /> : null}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1">Project Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-reude-orange/40"
                placeholder="e.g. Enterprise CRM Rollout"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Code (optional)</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-reude-orange/40"
                placeholder="Auto-generated"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white"
              >
                {PROJECT_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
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
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Start Date</label>
              <input
                type="date"
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Deadline</label>
              <input
                type="date"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Budget Allocated ($)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.budget_allocated}
                onChange={(e) => setForm({ ...form, budget_allocated: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Budget Spent ($)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.budget_spent}
                onChange={(e) => setForm({ ...form, budget_spent: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300"
              placeholder="Project summary and scope..."
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Objectives</label>
            <textarea
              rows={2}
              value={form.objectives}
              onChange={(e) => setForm({ ...form, objectives: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300"
              placeholder="Key deliverables and success criteria..."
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
              {saving ? 'Saving...' : editingProject ? 'Save Changes' : 'Create Project'}
            </button>
          </div>
        </form>
      </ProjectModal>
    </div>
  );
}
