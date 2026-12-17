import { useCallback, useEffect, useRef, useState } from 'react';
import { Hash, MessageSquare, Send, Users } from 'lucide-react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import {
  EmptyState,
  ErrorAlert,
  LoadingSpinner,
  StatusBadge,
} from '../../components/common';

const CHANNELS = [
  { id: 'general', label: 'general', description: 'Company-wide announcements & chat' },
  { id: 'sales', label: 'sales', description: 'Sales & Marketing team' },
  { id: 'finance', label: 'finance', description: 'Finance team' },
  { id: 'projects', label: 'projects', description: 'Project Management team' },
  { id: 'inventory', label: 'inventory', description: 'Inventory & Procurement team' },
];

function getPersonBadge(person) {
  if (person?.is_super_admin) return { label: 'Admin', variant: 'brand' };
  if (person?.employment_type === 'INTERN') return { label: 'Intern', variant: 'warning' };
  return { label: 'Employee', variant: 'info' };
}

export default function CommunicationsPage() {
  const { user } = useAuth();
  const [directory, setDirectory] = useState([]);
  const [activeChannel, setActiveChannel] = useState('general');
  const [activeDmUser, setActiveDmUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const bottomRef = useRef(null);

  const fetchDirectory = useCallback(async () => {
    try {
      const res = await api.get('/communications/directory/');
      const list = Array.isArray(res.data) ? res.data : res.data?.results || [];
      setDirectory(list);
    } catch (err) {
      setError(err?.message || 'Unable to load team directory.');
    }
  }, []);

  const fetchMessages = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingMessages(true);
      try {
        const params = activeDmUser
          ? { dm_user: activeDmUser.id }
          : { channel: activeChannel };
        const res = await api.get('/communications/messages/', { params });
        const list = Array.isArray(res.data) ? res.data : res.data?.results || [];
        setMessages(list);
      } catch (err) {
        if (!silent) {
          setError(err?.message || 'Unable to load messages.');
        }
      } finally {
        if (!silent) setLoadingMessages(false);
      }
    },
    [activeChannel, activeDmUser]
  );

  useEffect(() => {
    fetchDirectory();
  }, [fetchDirectory]);

  useEffect(() => {
    fetchMessages(false);
    const timer = setInterval(() => {
      fetchMessages(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [fetchMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content) return;

    setSending(true);
    setError('');
    try {
      const payload = activeDmUser
        ? { channel: 'dm', recipient: activeDmUser.id, content }
        : { channel: activeChannel, recipient: null, content };
      await api.post('/communications/messages/', payload);
      setDraft('');
      await fetchMessages(true);
    } catch (err) {
      setError(err?.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const peers = directory.filter((p) => p.id !== user?.id);
  const currentChannelMeta = CHANNELS.find((c) => c.id === activeChannel);

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-sm p-5 sm:p-6 relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-reude-orange via-reude-orange-dark to-reude-orange/40" />
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-reude-charcoal">
              Internal Communications
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Real-time channels & direct messages between Admin, Employees, and Interns
            </p>
          </div>
          <StatusBadge label="Live Sync (5s)" variant="success" />
        </div>
      </div>

      {error ? (
        <ErrorAlert
          title="Communications Notice"
          message={error}
          onDismiss={() => setError('')}
        />
      ) : null}

      <div className="bg-white rounded-2xl border border-gray-200/90 shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[560px]">
        {/* Left Sidebar: Channels + People */}
        <div className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-gray-200 bg-gray-50/70 flex flex-col">
          {/* Channels */}
          <div className="p-4 border-b border-gray-200">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-2">
              Channels
            </p>
            <div className="space-y-1">
              {CHANNELS.map((ch) => {
                const isSelected = !activeDmUser && activeChannel === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setActiveDmUser(null);
                      setActiveChannel(ch.id);
                    }}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      isSelected
                        ? 'bg-reude-orange text-white shadow-sm'
                        : 'text-gray-700 hover:bg-gray-200/60'
                    }`}
                  >
                    <Hash className="h-4 w-4 shrink-0" />
                    <span className="truncate">{ch.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* People (DMs) */}
          <div className="p-4 flex-1 overflow-y-auto">
            <div className="flex items-center justify-between mb-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                People ({peers.length})
              </p>
            </div>

            {peers.length === 0 ? (
              <p className="text-xs text-gray-400 py-3">
                No other team members found yet.
              </p>
            ) : (
              <div className="space-y-1.5">
                {peers.map((person) => {
                  const isSelected = activeDmUser?.id === person.id;
                  const badge = getPersonBadge(person);
                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => setActiveDmUser(person)}
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                        isSelected
                          ? 'bg-reude-orange-light border-reude-orange'
                          : 'bg-white border-gray-200/80 hover:border-gray-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-reude-charcoal truncate">
                          {person.full_name || person.email}
                        </span>
                        <StatusBadge
                          label={badge.label}
                          variant={badge.variant}
                          showDot={false}
                        />
                      </div>
                      <p className="mt-0.5 text-[11px] text-gray-500 truncate">
                        {person.department_name || (person.is_super_admin ? 'Executive' : 'Company')}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Main Chat Area */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col bg-white">
          {/* Chat Header */}
          <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between gap-3">
            {activeDmUser ? (
              <div className="flex items-center gap-2.5 min-w-0">
                <MessageSquare className="h-5 w-5 text-reude-orange shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-reude-charcoal truncate">
                      {activeDmUser.full_name || activeDmUser.email}
                    </h2>
                    <StatusBadge
                      label={getPersonBadge(activeDmUser).label}
                      variant={getPersonBadge(activeDmUser).variant}
                    />
                  </div>
                  <p className="text-xs text-gray-500 truncate">
                    Direct Message • {activeDmUser.department_name || activeDmUser.email}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2.5 min-w-0">
                <Hash className="h-5 w-5 text-reude-orange shrink-0" />
                <div>
                  <h2 className="text-sm font-bold text-reude-charcoal">
                    #{currentChannelMeta?.label}
                  </h2>
                  <p className="text-xs text-gray-500">
                    {currentChannelMeta?.description}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto p-5 space-y-3 max-h-[420px] bg-gray-50/40">
            {loadingMessages ? (
              <div className="py-12 flex justify-center">
                <LoadingSpinner size="md" label="Loading messages..." />
              </div>
            ) : messages.length === 0 ? (
              <EmptyState
                icon={MessageSquare}
                title="No Messages Yet"
                description="Start the conversation below."
              />
            ) : (
              messages.map((msg) => {
                const isOwn = msg.sender === user?.id || msg.sender_email === user?.email;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm shadow-2xs ${
                        isOwn
                          ? 'bg-reude-orange text-white rounded-br-xs'
                          : 'bg-white border border-gray-200 text-reude-charcoal rounded-bl-xs'
                      }`}
                    >
                      {!isOwn ? (
                        <p className="text-[11px] font-semibold text-reude-orange mb-0.5">
                          {msg.sender_name || msg.sender_email}
                        </p>
                      ) : null}
                      <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                      <p
                        className={`mt-1 text-[10px] ${
                          isOwn ? 'text-orange-100' : 'text-gray-400'
                        }`}
                      >
                        {msg.created_at
                          ? new Date(msg.created_at).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : ''}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* Message Input */}
          <form
            onSubmit={handleSend}
            className="p-4 border-t border-gray-200 bg-white flex items-center gap-3"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                activeDmUser
                  ? `Message ${activeDmUser.full_name || activeDmUser.email}...`
                  : `Message #${activeChannel}...`
              }
              className="flex-1 px-4 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-reude-orange focus:border-reude-orange"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-reude-orange hover:bg-reude-orange-dark text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
