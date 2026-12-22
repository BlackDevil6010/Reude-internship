import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarRange,
  GanttChartSquare,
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
import {
  ProjectModal,
  TIMELINE_STATUSES,
  formatDate,
  getProjectStatusVariant,
  unwrapList,
} from './projectUtils';

const EMPTY_PHASE = {
  project: '',
  phase_name: '',
  start_date: '',
  end_date: '',
  status: 'PLANNED',
  progress: 0,
};

const BAR_COLORS = {
  PLANNED: 'bg-reude-info',
  PLANNING: 'bg-reude-info',
  IN_PROGRESS: 'bg-reude-orange',
  ACTIVE: 'bg-reude-orange',
  COMPLETED: 'bg-reude-success',
  DELAYED: 'bg-reude-error',
  ON_HOLD: 'bg-reude-warning',
};

export default function TimelineGanttTab({ refreshKey, onDataChanged }) {
  const navigate = useNavigate();
  const [gantt, setGantt] = useState({ rows: [], ticks: [], today_left: null });
  const [phases, setPhases] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [projectFilter, setProjectFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_PHASE);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [gRes, tRes, pRes] = await Promise.allSettled([
        api.get('/projects/gantt/'),
        api.get('/projects/timeline/'),
        api.get('/projects/'),
      ]);

      if (gRes.status === 'fulfilled' && gRes.value.data) {
        setGantt({
          rows: gRes.value.data.rows || [],
          ticks: gRes.value.data.ticks || [],
          today_left: gRes.value.data.today_left ?? null,
        });
      }
      if (tRes.status === 'fulfilled') {
        setPhases(unwrapList(tRes.value.data));
      } else if (gRes.status === 'rejected') {
        throw tRes.reason;
      }
      if (pRes.status === 'fulfilled') {
        setProjects(unwrapList(pRes.value.data));
      }
    } catch (err) {
      setError(err?.message || 'Unable to load timeline & Gantt data.');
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
      ...EMPTY_PHASE,
      project: projectFilter || (projects[0]?.id ?? ''),
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (ph) => {
    setEditing(ph);
    setForm({
      project: ph.project || '',
      phase_name: ph.phase_name || ph.phase || '',
      start_date: ph.start_date || '',
      end_date: ph.end_date || '',
      status: ph.status || 'PLANNED',
      progress: Number(ph.progress ?? 0),
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.project || !form.phase_name.trim()) {
      setFormError('Project and phase name are required.');
      return;
    }
    setSaving(true);
    setFormError('');
    const payload = {
      project: form.project,
      phase_name: form.phase_name.trim(),
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      status: form.status,
      progress: Number(form.progress || 0),
    };
    try {
      if (editing) {
        await api.patch(`/projects/timeline/${editing.id}/`, payload);
      } else {
        await api.post('/projects/timeline/', payload);
      }
      setModalOpen(false);
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setFormError(err?.message || 'Unable to save timeline phase.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ph) => {
    if (!window.confirm(`Delete phase "${ph.phase_name}"?`)) return;
    try {
      await api.delete(`/projects/timeline/${ph.id}/`);
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'Unable to delete phase.');
    }
  };

  const filteredPhases = phases.filter(
    (ph) => !projectFilter || String(ph.project) === String(projectFilter)
  );

  const filteredRows = (gantt.rows || []).filter(
    (row) => !projectFilter || String(row.project_id) === String(projectFilter)
  );

  if (loading && phases.length === 0 && filteredRows.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-12">
        <LoadingSpinner size="lg" label="Loading timeline and Gantt chart..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error ? <ErrorAlert title="Timeline Error" message={error} /> : null}

      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white min-w-[220px]"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <StatusBadge label="Planned" variant="info" />
            <StatusBadge label="In Progress" variant="brand" />
            <StatusBadge label="Completed" variant="success" />
            <StatusBadge label="Delayed" variant="error" />
          </div>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white text-sm font-semibold shadow-sm transition-colors"
        >
          <Plus className="h-4 w-4" />
          Add Phase
        </button>
      </div>

      {/* Gantt Chart */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-reude-charcoal flex items-center gap-2">
            <GanttChartSquare className="h-4 w-4 text-reude-orange" />
            Portfolio Gantt Timeline
          </h2>
          <span className="text-xs text-gray-500">Red dashed line = Today</span>
        </div>

        {filteredRows.length === 0 ? (
          <EmptyState
            icon={CalendarRange}
            title="No Gantt schedule data yet"
            description="Add timeline phases with start and end dates to visualize the Gantt schedule."
          />
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[680px] space-y-3">
              {/* Ticks Header */}
              <div className="grid grid-cols-12 gap-3 items-center border-b border-gray-200 pb-2">
                <div className="col-span-4 text-xs font-semibold uppercase text-gray-400">
                  Project / Phase
                </div>
                <div className="col-span-8 relative h-5">
                  {(gantt.ticks || []).map((t, idx) => (
                    <span
                      key={idx}
                      style={{ left: `${t.left}%` }}
                      className="absolute top-0 -translate-x-1/2 text-[11px] font-medium text-gray-400 whitespace-nowrap"
                    >
                      {t.label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Project Rows */}
              {filteredRows.map((row) => (
                <div key={row.project_id} className="space-y-1.5 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/projects/detail/${row.project_id}`)}
                      className="text-xs font-bold text-reude-charcoal hover:text-reude-orange"
                    >
                      {row.project_name}
                    </button>
                    {row.status ? (
                      <StatusBadge
                        label={row.status}
                        variant={getProjectStatusVariant(row.status)}
                      />
                    ) : null}
                  </div>

                  {(row.phases || []).map((ph) => {
                    const barColor =
                      BAR_COLORS[String(ph.status || row.status || '').toUpperCase()] ||
                      'bg-reude-orange';
                    const left = Math.max(0, Math.min(98, Number(ph.left ?? 0)));
                    const width = Math.max(4, Math.min(100 - left, Number(ph.width ?? 10)));
                    const prog = Math.max(0, Math.min(100, Number(ph.progress ?? 0)));
                    return (
                      <div key={ph.id} className="grid grid-cols-12 gap-3 items-center">
                        <div className="col-span-4 pl-3 text-xs text-gray-600 truncate">
                          {ph.phase_name || ph.phase}
                        </div>
                        <div className="col-span-8 relative h-7 bg-gray-100 rounded-lg overflow-hidden">
                          {gantt.today_left !== null && gantt.today_left !== undefined ? (
                            <div
                              className="absolute top-0 bottom-0 w-px border-l-2 border-dashed border-reude-error z-10"
                              style={{ left: `${gantt.today_left}%` }}
                            />
                          ) : null}
                          <div
                            className={`absolute top-1 bottom-1 rounded-md ${barColor} bg-opacity-30 border border-black/10 flex items-center overflow-hidden`}
                            style={{ left: `${left}%`, width: `${width}%` }}
                            title={`${ph.phase_name || ph.phase}: ${ph.start_date || ph.planned_start || ''} → ${ph.end_date || ph.planned_end || ''} (${prog}%)`}
                          >
                            <div
                              className={`h-full ${barColor} opacity-85`}
                              style={{ width: `${prog}%` }}
                            />
                            <span className="relative z-10 px-1.5 text-[10px] font-bold text-reude-charcoal drop-shadow-xs">
                              {prog}%
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Phases Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-reude-charcoal">Timeline Phases</h3>
          <span className="text-xs text-gray-500">{filteredPhases.length} phase(s)</span>
        </div>

        {filteredPhases.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={CalendarRange}
              title="No phases recorded"
              description="Click 'Add Phase' to define project schedule milestones."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">Project</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">Phase</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">Start</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">End</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">Progress</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase text-gray-500">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredPhases.map((ph) => {
                  const proj = projectMap[String(ph.project)];
                  return (
                    <tr key={ph.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-gray-700">
                        {proj ? `${proj.code} — ${proj.name}` : ph.project_name || '—'}
                      </td>
                      <td className="px-4 py-3 font-semibold text-reude-charcoal">{ph.phase_name}</td>
                      <td className="px-4 py-3 text-gray-600">{formatDate(ph.start_date)}</td>
                      <td className="px-4 py-3 text-gray-600">{formatDate(ph.end_date)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge label={ph.status} variant={getProjectStatusVariant(ph.status)} />
                      </td>
                      <td className="px-4 py-3 w-40">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-reude-orange"
                              style={{ width: `${Math.min(100, Number(ph.progress || 0))}%` }}
                            />
                          </div>
                          <span className="text-xs font-semibold text-gray-600 w-10 text-right">
                            {ph.progress ?? 0}%
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(ph)}
                            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100"
                            title="Edit Phase"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(ph)}
                            className="p-1.5 rounded-lg text-gray-400 hover:bg-red-50 hover:text-reude-error"
                            title="Delete Phase"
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
        )}
      </div>

      <ProjectModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Timeline Phase' : 'Add Timeline Phase'}
        subtitle="Schedule project phases for Gantt tracking"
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
            <label className="block text-xs font-semibold text-gray-700 mb-1">Phase Name *</label>
            <input
              type="text"
              required
              value={form.phase_name}
              onChange={(e) => setForm({ ...form, phase_name: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300"
              placeholder="e.g. Architecture & Design"
            />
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
              <label className="block text-xs font-semibold text-gray-700 mb-1">End Date</label>
              <input
                type="date"
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300"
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
                {TIMELINE_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Progress ({form.progress}%)
              </label>
              <input
                type="range"
                min="0"
                max="100"
                value={form.progress}
                onChange={(e) => setForm({ ...form, progress: Number(e.target.value) })}
                className="w-full accent-reude-orange mt-2"
              />
            </div>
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Phase'}
            </button>
          </div>
        </form>
      </ProjectModal>
    </div>
  );
}
