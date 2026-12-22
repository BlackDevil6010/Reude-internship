import { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CheckSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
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
  TASK_STATUSES,
  formatDate,
  getPriorityVariant,
  getProjectStatusVariant,
  unwrapList,
} from './projectUtils';

const EMPTY_TASK = {
  project: '',
  milestone: '',
  title: '',
  description: '',
  assigned_to: '',
  priority: 'MEDIUM',
  status: 'TODO',
  due_date: '',
};

const TASK_COLUMNS = [
  { key: 'TODO', title: 'To Do', variant: 'neutral' },
  { key: 'IN_PROGRESS', title: 'In Progress', variant: 'info' },
  { key: 'IN_REVIEW', title: 'In Review', variant: 'warning' },
  { key: 'DONE', title: 'Done', variant: 'success' },
];

export default function TasksBoardTab({ refreshKey, onDataChanged }) {
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const [team, setTeam] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [form, setForm] = useState(EMPTY_TASK);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [tasksRes, projRes, mileRes, workRes] = await Promise.allSettled([
        api.get('/projects/tasks/'),
        api.get('/projects/'),
        api.get('/projects/milestones/'),
        api.get('/projects/workload/'),
      ]);
      if (tasksRes.status === 'fulfilled') setTasks(unwrapList(tasksRes.value.data));
      else throw tasksRes.reason;

      if (projRes.status === 'fulfilled') setProjects(unwrapList(projRes.value.data));
      if (mileRes.status === 'fulfilled') setMilestones(unwrapList(mileRes.value.data));
      if (workRes.status === 'fulfilled') {
        const w = workRes.value.data;
        setTeam(Array.isArray(w) ? w : w?.members || w?.results || []);
      }
    } catch (err) {
      setError(err?.message || 'Unable to load tasks board.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll, refreshKey]);

  const openCreate = () => {
    setEditingTask(null);
    setForm({
      ...EMPTY_TASK,
      project: projectFilter || (projects[0]?.id ?? ''),
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (task) => {
    setEditingTask(task);
    setForm({
      project: task.project || '',
      milestone: task.milestone || '',
      title: task.title || '',
      description: task.description || '',
      assigned_to: task.assigned_to || '',
      priority: task.priority || 'MEDIUM',
      status: task.status || 'TODO',
      due_date: task.due_date || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.project) {
      setFormError('Project and task title are required.');
      return;
    }
    setSaving(true);
    setFormError('');
    const payload = {
      project: form.project,
      milestone: form.milestone || null,
      title: form.title.trim(),
      description: form.description,
      assigned_to: form.assigned_to || null,
      priority: form.priority,
      status: form.status,
      due_date: form.due_date || null,
    };

    try {
      if (editingTask) {
        await api.patch(`/projects/tasks/${editingTask.id}/`, payload);
      } else {
        await api.post('/projects/tasks/', payload);
      }
      setModalOpen(false);
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setFormError(err?.message || 'Unable to save task.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (task, newStatus) => {
    try {
      await api.patch(`/projects/tasks/${task.id}/`, { status: newStatus });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: newStatus } : t)));
      onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'Unable to update task status.');
    }
  };

  const handleDelete = async (task) => {
    if (!window.confirm(`Delete task "${task.title}"?`)) return;
    try {
      await api.delete(`/projects/tasks/${task.id}/`);
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'Unable to delete task.');
    }
  };

  const filtered = tasks.filter((t) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      t.title?.toLowerCase().includes(q) ||
      t.project_name?.toLowerCase().includes(q) ||
      t.assigned_to_name?.toLowerCase().includes(q);
    const matchProject = !projectFilter || String(t.project) === String(projectFilter);
    const matchPriority = !priorityFilter || t.priority === priorityFilter;
    return matchSearch && matchProject && matchPriority;
  });

  const projectMilestones = milestones.filter(
    (m) => !form.project || String(m.project) === String(form.project)
  );

  if (loading && tasks.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-12">
        <LoadingSpinner size="lg" label="Loading tasks board..." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error ? <ErrorAlert title="Tasks Board Error" message={error} /> : null}

      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks or assignees..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-reude-orange/40"
            />
          </div>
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
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white"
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
          New Task
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10">
          <EmptyState
            icon={CheckSquare}
            title="No tasks found"
            description="Create a task or adjust your filters to view deliverables."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {TASK_COLUMNS.map((col) => {
            const colTasks = filtered.filter((t) => t.status === col.key);
            return (
              <div
                key={col.key}
                className="bg-gray-50/80 rounded-xl border border-gray-200/90 p-3.5 flex flex-col gap-3 min-h-[320px]"
              >
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-sm font-bold text-reude-charcoal">{col.title}</h3>
                  <StatusBadge label={String(colTasks.length)} variant={col.variant} showDot={false} />
                </div>

                {colTasks.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-8">No tasks</p>
                ) : (
                  <div className="space-y-3">
                    {colTasks.map((task) => (
                      <div
                        key={task.id}
                        className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-xs hover:shadow-md hover:border-reude-orange/40 transition-all space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[11px] font-mono text-gray-400">
                            {task.project_code || 'PROJECT'}
                          </span>
                          <StatusBadge
                            label={task.priority}
                            variant={getPriorityVariant(task.priority)}
                          />
                        </div>

                        <p className="text-sm font-bold text-reude-charcoal leading-snug">
                          {task.title}
                        </p>

                        {task.project_name ? (
                          <p className="text-xs text-gray-500 truncate">{task.project_name}</p>
                        ) : null}

                        <div className="flex items-center justify-between text-xs text-gray-500 pt-1">
                          <span className="inline-flex items-center gap-1 truncate max-w-[140px]">
                            <User className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                            {task.assigned_to_name || task.assigned_to_email || 'Unassigned'}
                          </span>
                          <span className="inline-flex items-center gap-1 shrink-0">
                            <Calendar className="h-3.5 w-3.5 text-gray-400" />
                            {formatDate(task.due_date)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
                          <select
                            value={task.status}
                            onChange={(e) => handleStatusChange(task, e.target.value)}
                            className="text-xs px-2 py-1 rounded border border-gray-200 bg-gray-50 text-reude-charcoal font-medium"
                          >
                            {TASK_STATUSES.map((s) => (
                              <option key={s.value} value={s.value}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(task)}
                              className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-reude-charcoal"
                              title="Edit Task"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(task)}
                              className="p-1.5 rounded-lg text-gray-400 hover:bg-red-50 hover:text-reude-error"
                              title="Delete Task"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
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
        title={editingTask ? 'Edit Task' : 'Create New Task'}
        subtitle="Assign deliverables to projects, milestones, and team members"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError ? <ErrorAlert title="Validation Error" message={formError} /> : null}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Project *</label>
            <select
              required
              value={form.project}
              onChange={(e) => setForm({ ...form, project: e.target.value, milestone: '' })}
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
            <label className="block text-xs font-semibold text-gray-700 mb-1">Task Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300"
              placeholder="e.g. Implement OAuth2 callback"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white"
              >
                {TASK_STATUSES.map((s) => (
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
              <label className="block text-xs font-semibold text-gray-700 mb-1">Milestone</label>
              <select
                value={form.milestone}
                onChange={(e) => setForm({ ...form, milestone: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white"
              >
                <option value="">None</option>
                {projectMilestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Assignee</label>
              <select
                value={form.assigned_to}
                onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white"
              >
                <option value="">Unassigned</option>
                {team.map((member) => {
                  const uid = member.user_id || member.id;
                  const label = member.full_name || member.user_name || member.email || uid;
                  return (
                    <option key={uid} value={uid}>
                      {label}
                    </option>
                  );
                })}
              </select>
            </div>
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
              {saving ? 'Saving...' : editingTask ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </ProjectModal>
    </div>
  );
}
