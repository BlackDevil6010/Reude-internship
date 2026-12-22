import React, { useEffect, useMemo, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  fetchTeamHubMessages,
  postTeamHubMessage,
  addTeamMessage,
  addMessageReply,
  toggleMessageStatus,
  deleteTeamMessage
} from '../redux/slices/planningSlice.js';
import {
  MessageSquare,
  Send,
  CheckCircle2,
  RotateCcw,
  Trash2,
  Reply,
  Tag,
  ShoppingCart,
  FolderKanban,
  Package,
  Truck
} from 'lucide-react';

const DEPT_STYLE = {
  INVENTORY: {
    label: 'Inventory',
    badge: 'bg-orange-50 text-[#FF6A00] border-orange-200 dark:bg-orange-950/60 dark:border-orange-800',
    icon: Package
  },
  SALES: {
    label: 'Sales Team',
    badge: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    icon: ShoppingCart
  },
  PROJECTS: {
    label: 'Project Team',
    badge: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
    icon: FolderKanban
  },
  PROCUREMENT: {
    label: 'Buying / PO',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    icon: Truck
  }
};

const PRIORITY_DOT = {
  CRITICAL: 'bg-red-500',
  HIGH: 'bg-amber-500',
  MEDIUM: 'bg-blue-500',
  LOW: 'bg-slate-400'
};

export default function TeamMessageBoard({
  channelFilter = 'ALL', // 'ALL' | 'SALES' | 'PROJECTS' | 'PROCUREMENT'
  defaultSenderDept = 'INVENTORY',
  title = 'Team Communication Thread',
  subtitle = 'Share demand updates, buying needs, ETAs, and stock arrival confirmations',
  compact = false
}) {
  const dispatch = useDispatch();
  const teamMessages = useSelector(state => state.planning?.teamMessages || []);
  const products = useSelector(state => state.products?.items || []);
  const settings = useSelector(state => state.settings || {});

  const [selectedChannel, setSelectedChannel] = useState(channelFilter === 'ALL' ? 'GENERAL' : channelFilter);
  const [senderDept, setSenderDept] = useState(defaultSenderDept);
  const [sku, setSku] = useState('');
  const [linkedRef, setLinkedRef] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [replyingTo, setReplyingTo] = useState(null);
  const [replyBody, setReplyBody] = useState('');

  useEffect(() => {
    dispatch(fetchTeamHubMessages());
  }, [dispatch]);

  const filteredMessages = useMemo(() => {
    return teamMessages.filter(m => {
      const matchChan = channelFilter === 'ALL' || m.channel === channelFilter || m.channel === 'GENERAL';
      const matchStatus = statusFilter === 'ALL' || m.status === statusFilter;
      return matchChan && matchStatus;
    });
  }, [teamMessages, channelFilter, statusFilter]);

  const handlePost = async (e) => {
    e.preventDefault();
    if (!body.trim()) return;
    const msgPayload = {
      channel: channelFilter === 'ALL' ? selectedChannel : channelFilter,
      senderDept,
      senderName: senderDept === 'INVENTORY'
        ? (settings?.profile?.userName || 'Inventory Lead')
        : senderDept === 'SALES'
        ? 'Sales Rep'
        : 'Project Lead',
      sku,
      linkedRef,
      priority,
      subject: subject.trim() || `${DEPT_STYLE[senderDept]?.label || senderDept} Update`,
      body: body.trim()
    };
    try {
      await dispatch(postTeamHubMessage(msgPayload)).unwrap();
    } catch {
      // Offline fallback: store message locally
      dispatch(addTeamMessage(msgPayload));
    }
    setSubject('');
    setBody('');
    setSku('');
    setLinkedRef('');
    setPriority('MEDIUM');
  };

  const handleReply = (messageId) => {
    if (!replyBody.trim()) return;
    dispatch(addMessageReply({
      messageId,
      senderDept,
      senderName: senderDept === 'INVENTORY'
        ? (settings?.profile?.userName || 'Inventory Lead')
        : senderDept === 'SALES'
        ? 'Sales Rep'
        : 'Project Lead',
      body: replyBody.trim()
    }));
    setReplyBody('');
    setReplyingTo(null);
  };

  const formatTime = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#FF6A00]" />
            {title}
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">{subtitle}</p>
        </div>
        <div className="flex items-center gap-1.5 text-[11px]">
          {['ALL', 'OPEN', 'RESOLVED'].map(st => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                statusFilter === st
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Composer */}
      <form onSubmit={handlePost} className="p-4 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 space-y-2.5 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <select
            value={senderDept}
            onChange={e => setSenderDept(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
            title="Posting as team"
          >
            <option value="INVENTORY">Post as: Inventory</option>
            <option value="SALES">Post as: Sales Team</option>
            <option value="PROJECTS">Post as: Project Team</option>
          </select>

          {channelFilter === 'ALL' && (
            <select
              value={selectedChannel}
              onChange={e => setSelectedChannel(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="GENERAL">Channel: All 3 Teams</option>
              <option value="SALES">Channel: Sales ↔ Inv</option>
              <option value="PROJECTS">Channel: Projects ↔ Inv</option>
              <option value="PROCUREMENT">Channel: Buying / PO</option>
            </select>
          )}

          <select
            value={sku}
            onChange={e => setSku(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="">Link SKU (optional)</option>
            {products.map(p => (
              <option key={p.id} value={p.id}>{p.id} — {p.name}</option>
            ))}
          </select>

          <select
            value={priority}
            onChange={e => setPriority(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="LOW">Priority: Low</option>
            <option value="MEDIUM">Priority: Medium</option>
            <option value="HIGH">Priority: High</option>
            <option value="CRITICAL">Priority: Critical</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            value={subject}
            onChange={e => setSubject(e.target.value)}
            placeholder="Topic (e.g. Need 20 actuators for Q1 build)"
            className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            value={linkedRef}
            onChange={e => setLinkedRef(e.target.value)}
            placeholder="Ref # (SO-, PMR-, PR-)"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
          />
        </div>

        <div className="flex items-end gap-2">
          <textarea
            rows={compact ? 2 : 2}
            required
            value={body}
            onChange={e => setBody(e.target.value)}
            placeholder="Write an update, buying requirement, ETA question, or stock confirmation..."
            className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 resize-none"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#FF6A00] hover:bg-[#e55f00] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 h-[58px]"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </div>
      </form>

      {/* Message Feed */}
      <div className={`divide-y divide-slate-100 dark:divide-slate-800 ${compact ? 'max-h-[420px]' : 'max-h-[560px]'} overflow-y-auto`}>
        {filteredMessages.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-slate-400">
            No messages yet in this channel. Post a quick update above to align Inventory, Sales, and Projects.
          </div>
        ) : (
          filteredMessages.map(msg => {
            const dept = DEPT_STYLE[msg.senderDept] || DEPT_STYLE.INVENTORY;
            const DeptIcon = dept.icon;
            return (
              <div key={msg.id} className={`p-4 text-xs space-y-2 ${msg.status === 'RESOLVED' ? 'opacity-70' : ''}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${dept.badge}`}>
                        <DeptIcon className="w-3 h-3" />
                        {dept.label}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">{msg.subject}</span>
                      <span className={`w-2 h-2 rounded-full ${PRIORITY_DOT[msg.priority] || PRIORITY_DOT.MEDIUM}`} title={`Priority: ${msg.priority}`} />
                      {msg.sku && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px] text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                          <Tag className="w-2.5 h-2.5" /> {msg.sku}
                        </span>
                      )}
                      {msg.linkedRef && (
                        <span className="px-1.5 py-0.5 rounded bg-orange-50 dark:bg-orange-950/50 font-mono text-[10px] text-[#FF6A00]">
                          {msg.linkedRef}
                        </span>
                      )}
                      {msg.status === 'RESOLVED' && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          Resolved
                        </span>
                      )}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">{msg.body}</p>
                    <div className="text-[10px] text-slate-400">
                      {msg.senderName} · {formatTime(msg.createdAt)} · Channel: {msg.channel}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setReplyingTo(replyingTo === msg.id ? null : msg.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                      title="Reply"
                    >
                      <Reply className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => dispatch(toggleMessageStatus(msg.id))}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                      title={msg.status === 'OPEN' ? 'Mark Resolved' : 'Reopen'}
                    >
                      {msg.status === 'OPEN' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => dispatch(deleteTeamMessage(msg.id))}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      title="Delete message"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Replies */}
                {Array.isArray(msg.replies) && msg.replies.length > 0 && (
                  <div className="ml-4 pl-3 border-l-2 border-slate-200 dark:border-slate-700 space-y-1.5 pt-1">
                    {msg.replies.map(r => {
                      const rDept = DEPT_STYLE[r.senderDept] || DEPT_STYLE.INVENTORY;
                      return (
                        <div key={r.id} className="bg-slate-50 dark:bg-slate-800/60 rounded-lg p-2">
                          <div className="flex items-center gap-2 text-[10px]">
                            <span className={`font-bold ${r.senderDept === 'SALES' ? 'text-blue-600' : r.senderDept === 'PROJECTS' ? 'text-purple-600' : 'text-[#FF6A00]'}`}>
                              {rDept.label}
                            </span>
                            <span className="text-slate-400">{r.senderName} · {formatTime(r.createdAt)}</span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-200 mt-0.5">{r.body}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Inline Reply Box */}
                {replyingTo === msg.id && (
                  <div className="ml-4 flex items-center gap-2 pt-1">
                    <input
                      autoFocus
                      value={replyBody}
                      onChange={e => setReplyBody(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleReply(msg.id)}
                      placeholder={`Reply as ${DEPT_STYLE[senderDept]?.label}...`}
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => handleReply(msg.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#FF6A00] text-white font-semibold cursor-pointer"
                    >
                      Reply
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
