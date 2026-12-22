import { useCallback, useEffect, useState } from 'react';
import {
  CheckSquare,
  ListChecks,
  MessageSquare,
  Plus,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import api from '../../api/axios';
import {
  EmptyState,
  ErrorAlert,
  LoadingSpinner,
  StatusBadge,
} from '../../components/common';
import { formatDateTime, unwrapList } from './projectUtils';

export default function RequirementsCommentsTab({ refreshKey, onDataChanged }) {
  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState('');
  const [requirements, setRequirements] = useState([]);
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [reqTitle, setReqTitle] = useState('');
  const [reqDesc, setReqDesc] = useState('');
  const [addingReq, setAddingReq] = useState(false);

  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const query = selectedProject ? `?project=${selectedProject}` : '';
      const [pRes, rRes, cRes] = await Promise.all([
        api.get('/projects/'),
        api.get(`/projects/requirements/${query}`),
        api.get(`/projects/comments/${query}`),
      ]);
      const projList = unwrapList(pRes.data);
      setProjects(projList);
      setRequirements(unwrapList(rRes.data));
      setComments(unwrapList(cRes.data));
    } catch (err) {
      setError(err?.message || 'Unable to load requirements and comments.');
    } finally {
      setLoading(false);
    }
  }, [selectedProject]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll, refreshKey]);

  const projectMap = Object.fromEntries(projects.map((p) => [String(p.id), p]));

  const handleAddRequirement = async (e) => {
    e.preventDefault();
    const targetProject = selectedProject || projects[0]?.id;
    if (!targetProject || !reqTitle.trim()) return;
    setAddingReq(true);
    setError('');
    try {
      await api.post('/projects/requirements/', {
        project: targetProject,
        title: reqTitle.trim(),
        description: reqDesc.trim(),
        order: requirements.length + 1,
      });
      setReqTitle('');
      setReqDesc('');
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'Unable to add requirement.');
    } finally {
      setAddingReq(false);
    }
  };

  const handleToggleRequirement = async (req) => {
    try {
      await api.post(`/projects/requirements/${req.id}/toggle/`);
      setRequirements((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, is_completed: !r.is_completed } : r))
      );
      onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'Unable to toggle requirement.');
    }
  };

  const handleDeleteRequirement = async (req) => {
    if (!window.confirm(`Delete requirement "${req.title}"?`)) return;
    try {
      await api.delete(`/projects/requirements/${req.id}/`);
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'Unable to delete requirement.');
    }
  };

  const handlePostComment = async (e) => {
    e.preventDefault();
    const targetProject = selectedProject || projects[0]?.id;
    if (!targetProject || !commentText.trim()) return;
    setPostingComment(true);
    setError('');
    try {
      await api.post('/projects/comments/', {
        project: targetProject,
        content: commentText.trim(),
      });
      setCommentText('');
      await fetchAll();
      onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'Unable to post comment.');
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = async (c) => {
    if (!window.confirm('Delete this comment?')) return;
    try {
      await api.delete(`/projects/comments/${c.id}/`);
      await fetchAll();
    } catch (err) {
      setError(err?.message || 'Unable to delete comment.');
    }
  };

  const completedCount = requirements.filter((r) => r.is_completed).length;

  return (
    <div className="space-y-5">
      {error ? <ErrorAlert title="Requirements & Comments Error" message={error} /> : null}

      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold uppercase tracking-wider text-gray-500">
            Filter Project
          </label>
          <select
            value={selectedProject}
            onChange={(e) => setSelectedProject(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white min-w-[240px]"
          >
            <option value="">All Projects (posts default to first project)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs text-gray-500">
          <StatusBadge
            label={`${completedCount}/${requirements.length} Requirements Done`}
            variant="info"
          />
          <StatusBadge label={`${comments.length} Comments`} variant="neutral" />
        </div>
      </div>

      {loading && requirements.length === 0 && comments.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12">
          <LoadingSpinner size="lg" label="Loading requirements and discussion..." />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Requirements Checklist */}
          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-reude-charcoal flex items-center gap-2">
                <ListChecks className="h-4 w-4 text-reude-orange" />
                Project Requirements
              </h2>
              <span className="text-xs text-gray-500">
                {requirements.length ? Math.round((completedCount / requirements.length) * 100) : 0}% complete
              </span>
            </div>

            <form onSubmit={handleAddRequirement} className="space-y-2 bg-gray-50 p-3 rounded-xl border border-gray-200/80">
              <input
                type="text"
                value={reqTitle}
                onChange={(e) => setReqTitle(e.target.value)}
                placeholder="Add a requirement title..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={reqDesc}
                  onChange={(e) => setReqDesc(e.target.value)}
                  placeholder="Optional acceptance criteria..."
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-gray-300 bg-white"
                />
                <button
                  type="submit"
                  disabled={addingReq || !reqTitle.trim() || projects.length === 0}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
            </form>

            {requirements.length === 0 ? (
              <EmptyState
                icon={ListChecks}
                title="No requirements logged"
                description="Add functional or technical requirements to track completion."
              />
            ) : (
              <div className="divide-y divide-gray-100 max-h-[460px] overflow-y-auto pr-1">
                {requirements.map((req) => {
                  const proj = projectMap[String(req.project)];
                  return (
                    <div
                      key={req.id}
                      className="py-3 flex items-start justify-between gap-3 group"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleRequirement(req)}
                        className="flex items-start gap-2.5 text-left flex-1 min-w-0"
                      >
                        {req.is_completed ? (
                          <CheckSquare className="h-4 w-4 text-reude-success mt-0.5 shrink-0" />
                        ) : (
                          <Square className="h-4 w-4 text-gray-400 mt-0.5 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium ${
                              req.is_completed ? 'line-through text-gray-400' : 'text-reude-charcoal'
                            }`}
                          >
                            {req.title}
                          </p>
                          {req.description ? (
                            <p className="text-xs text-gray-500 mt-0.5">{req.description}</p>
                          ) : null}
                          {!selectedProject && proj ? (
                            <span className="text-[11px] font-mono text-gray-400 mt-0.5 block">
                              {proj.code} — {proj.name}
                            </span>
                          ) : null}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRequirement(req)}
                        className="p-1.5 rounded-lg text-gray-400 hover:bg-red-50 hover:text-reude-error opacity-70 group-hover:opacity-100"
                        title="Delete Requirement"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Project Comments Feed */}
          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm flex flex-col gap-4">
            <h2 className="text-base font-bold text-reude-charcoal flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-reude-orange" />
              Project Discussion & Comments
            </h2>

            <form onSubmit={handlePostComment} className="space-y-2 bg-gray-50 p-3 rounded-xl border border-gray-200/80">
              <textarea
                rows={2}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Post a status update, blocker, or review note..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={postingComment || !commentText.trim() || projects.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-reude-orange hover:bg-reude-orange-dark text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {postingComment ? 'Posting...' : 'Post Comment'}
                </button>
              </div>
            </form>

            {comments.length === 0 ? (
              <EmptyState
                icon={MessageSquare}
                title="No comments yet"
                description="Start a conversation with your project team."
              />
            ) : (
              <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                {comments.map((c) => {
                  const proj = projectMap[String(c.project)];
                  return (
                    <div
                      key={c.id}
                      className="rounded-xl border border-gray-200/80 bg-gray-50/50 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-bold text-reude-charcoal truncate">
                            {c.author_name || c.author_email || 'Team Member'}
                          </span>
                          {!selectedProject && proj ? (
                            <span className="text-[11px] font-mono text-reude-orange bg-reude-orange-light px-1.5 py-0.5 rounded">
                              {proj.code}
                            </span>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-gray-400">
                            {formatDateTime(c.created_at)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(c)}
                            className="p-1 rounded text-gray-400 hover:text-reude-error"
                            title="Delete Comment"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-sm text-gray-700 whitespace-pre-wrap">{c.content}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
