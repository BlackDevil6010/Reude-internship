import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckSquare,
  Flag,
  ListChecks,
  MessageSquare,
  Send,
  Square,
  Users,
} from 'lucide-react';
import api from '../../api/axios';
import {
  ErrorAlert,
  LoadingSpinner,
  StatusBadge,
} from '../../components/common';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  getPriorityVariant,
  getProjectStatusVariant,
} from './projectUtils';

export default function ProjectDetailView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [commentText, setCommentText] = useState('');
  const [posting, setPosting] = useState(false);

  const fetchDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/projects/${id}/full/`);
      setData(res.data);
    } catch (err) {
      setError(err?.message || 'Unable to load project details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const handleToggleReq = async (reqId) => {
    try {
      await api.post(`/projects/requirements/${reqId}/toggle/`);
      await fetchDetail();
    } catch (err) {
      setError(err?.message || 'Unable to toggle requirement.');
    }
  };

  const handlePostComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setPosting(true);
    try {
      await api.post('/projects/comments/', {
        project: id,
        content: commentText.trim(),
      });
      setCommentText('');
      await fetchDetail();
    } catch (err) {
      setError(err?.message || 'Unable to post comment.');
    } finally {
      setPosting(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-12">
        <LoadingSpinner size="lg" label="Loading project workspace..." />
      </div>
    );
  }

  const project = data?.project || data;
  if (!project) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate('/projects/board')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-reude-charcoal hover:text-reude-orange"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Projects Board
        </button>
        {error ? <ErrorAlert title="Project Not Found" message={error} /> : null}
      </div>
    );
  }

  const milestones = data?.milestones || [];
  const requirements = data?.requirements || [];
  const tasks = data?.tasks || [];
  const members = data?.members || data?.team || [];
  const timeline = data?.timeline || data?.phases || [];
  const comments = data?.comments || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/projects/board')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-reude-charcoal hover:text-reude-orange"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Projects Board
        </button>
      </div>

      {error ? <ErrorAlert title="Project Detail Notice" message={error} /> : null}

      {/* Header Summary Card */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
                {project.code}
              </span>
              <StatusBadge
                label={project.status}
                variant={getProjectStatusVariant(project.status)}
              />
              <StatusBadge
                label={project.priority}
                variant={getPriorityVariant(project.priority)}
              />
            </div>
            <h2 className="text-xl font-bold text-reude-charcoal">{project.name}</h2>
            {project.description ? (
              <p className="text-sm text-gray-600 max-w-3xl">{project.description}</p>
            ) : null}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs bg-gray-50 p-4 rounded-xl border border-gray-200/80 shrink-0">
            <div>
              <span className="text-gray-400 block">Timeline</span>
              <span className="font-semibold text-reude-charcoal inline-flex items-center gap-1 mt-0.5">
                <Calendar className="h-3.5 w-3.5 text-reude-orange" />
                {formatDate(project.start_date)} → {formatDate(project.deadline)}
              </span>
            </div>
            <div>
              <span className="text-gray-400 block">Budget Allocated</span>
              <span className="font-semibold text-reude-charcoal mt-0.5 block">
                {formatCurrency(project.budget_allocated)}
              </span>
            </div>
            <div>
              <span className="text-gray-400 block">Budget Spent</span>
              <span className="font-semibold text-reude-orange mt-0.5 block">
                {formatCurrency(project.budget_spent)}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-gray-500">
            <span>Overall Task Completion</span>
            <span className="font-bold text-reude-charcoal">
              {project.completion_pct ?? 0}% ({project.tasks_completed ?? 0}/{project.tasks_total ?? 0})
            </span>
          </div>
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-reude-orange rounded-full"
              style={{ width: `${Math.min(100, Number(project.completion_pct ?? 0))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Requirements */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-reude-charcoal flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-reude-orange" />
            Requirements ({requirements.length})
          </h3>
          {requirements.length === 0 ? (
            <p className="text-xs text-gray-400">No requirements logged.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {requirements.map((req) => (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => handleToggleReq(req.id)}
                  className="w-full py-2 flex items-start gap-2 text-left hover:bg-gray-50 rounded px-1"
                >
                  {req.is_completed ? (
                    <CheckSquare className="h-4 w-4 text-reude-success mt-0.5 shrink-0" />
                  ) : (
                    <Square className="h-4 w-4 text-gray-400 mt-0.5 shrink-0" />
                  )}
                  <span
                    className={`text-xs ${
                      req.is_completed ? 'line-through text-gray-400' : 'text-reude-charcoal font-medium'
                    }`}
                  >
                    {req.title}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Milestones */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-reude-charcoal flex items-center gap-2">
            <Flag className="h-4 w-4 text-reude-orange" />
            Milestones ({milestones.length})
          </h3>
          {milestones.length === 0 ? (
            <p className="text-xs text-gray-400">No milestones yet.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {milestones.map((m) => (
                <div key={m.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-reude-charcoal truncate">{m.title}</p>
                    <p className="text-[11px] text-gray-400">{formatDate(m.due_date)}</p>
                  </div>
                  <StatusBadge
                    label={m.is_completed ? 'Done' : 'Pending'}
                    variant={m.is_completed ? 'success' : 'warning'}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Team Members */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-reude-charcoal flex items-center gap-2">
            <Users className="h-4 w-4 text-reude-orange" />
            Team Members ({members.length})
          </h3>
          {members.length === 0 ? (
            <p className="text-xs text-gray-400">No members assigned.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {members.map((m) => (
                <div key={m.id} className="py-2 flex items-center justify-between text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-reude-charcoal truncate">
                      {m.user_name || m.user_email}
                    </p>
                    <p className="text-[11px] text-gray-400">{m.user_email}</p>
                  </div>
                  <StatusBadge label={m.role_in_project || 'MEMBER'} variant="neutral" />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tasks & Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-reude-charcoal flex items-center gap-2">
            <CheckSquare className="h-4 w-4 text-reude-orange" />
            Tasks ({tasks.length})
          </h3>
          {tasks.length === 0 ? (
            <p className="text-xs text-gray-400">No tasks created.</p>
          ) : (
            <div className="divide-y divide-gray-100 max-h-72 overflow-y-auto">
              {tasks.map((t) => (
                <div key={t.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-reude-charcoal truncate">{t.title}</p>
                    <p className="text-[11px] text-gray-400">
                      {t.assigned_to_name || t.assigned_to_email || 'Unassigned'} · Due {formatDate(t.due_date)}
                    </p>
                  </div>
                  <StatusBadge label={t.status} variant={getProjectStatusVariant(t.status)} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-reude-charcoal flex items-center gap-2">
            <Calendar className="h-4 w-4 text-reude-orange" />
            Timeline Phases ({timeline.length})
          </h3>
          {timeline.length === 0 ? (
            <p className="text-xs text-gray-400">No timeline phases defined.</p>
          ) : (
            <div className="divide-y divide-gray-100 max-h-72 overflow-y-auto">
              {timeline.map((ph) => (
                <div key={ph.id} className="py-2 space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-reude-charcoal">{ph.phase_name}</span>
                    <StatusBadge label={ph.status} variant={getProjectStatusVariant(ph.status)} />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-gray-400">
                    <span>
                      {formatDate(ph.start_date)} → {formatDate(ph.end_date)}
                    </span>
                    <span className="font-semibold text-gray-600">{ph.progress ?? 0}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Comments */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-4">
        <h3 className="text-sm font-bold text-reude-charcoal flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-reude-orange" />
          Project Comments ({comments.length})
        </h3>

        <form onSubmit={handlePostComment} className="flex gap-2">
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Write a comment on this project..."
            className="flex-1 px-3 py-2 text-sm rounded-lg border border-gray-300"
          />
          <button
            type="submit"
            disabled={posting || !commentText.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white text-sm font-semibold disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Post
          </button>
        </form>

        {comments.length === 0 ? (
          <p className="text-xs text-gray-400">No comments yet.</p>
        ) : (
          <div className="space-y-2.5">
            {comments.map((c) => (
              <div key={c.id} className="rounded-lg bg-gray-50 border border-gray-200/80 p-3">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-bold text-reude-charcoal">
                    {c.author_name || c.author_email || 'Team Member'}
                  </span>
                  <span className="text-gray-400">{formatDateTime(c.created_at)}</span>
                </div>
                <p className="text-sm text-gray-700">{c.content}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
