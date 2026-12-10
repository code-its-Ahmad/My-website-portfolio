import React, { useState, useEffect, useCallback } from 'react';
import {
  MessageSquare,
  Mail,
  Phone,
  Trash2,
  Star,
  CheckCircle,
  Archive,
  Search,
  Bot,
  Download,
  Clock,
  User,
  DollarSign,
  Briefcase,
  RefreshCw,
  MailOpen,
  CheckSquare,
  Save,
  FileSpreadsheet,
} from 'lucide-react';
import { contactAPI, ContactMessage } from '../../api/services';
import { useSound } from '../../context/SoundContext';
import toast from 'react-hot-toast';

interface MessageInboxProps {
  onMessagesChanged?: () => void;
}

const MessageInbox: React.FC<MessageInboxProps> = ({ onMessagesChanged }) => {
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<ContactMessage | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dbUnreadCount, setDbUnreadCount] = useState(0);
  const [dbTotalCount, setDbTotalCount] = useState(0);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [notesDraft, setNotesDraft] = useState('');
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const { playClick, playHover } = useSound();

  const fetchMessages = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await contactAPI.getMessages({
        status: statusFilter === 'all' ? undefined : statusFilter,
        source: sourceFilter === 'all' ? undefined : sourceFilter,
        search: searchQuery.trim() || undefined,
      });
      const list = res.messages || [];
      setMessages(list);
      setDbUnreadCount(res.unreadCount ?? 0);
      setDbTotalCount(res.totalCount ?? list.length);

      setSelectedMessage((current) => {
        if (!current) return list[0] || null;
        return list.find((m) => m.id === current.id) || list[0] || null;
      });
      onMessagesChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load messages.');
      console.error('Failed to fetch messages:', err);
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, sourceFilter, searchQuery, onMessagesChanged]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchMessages();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [fetchMessages]);

  useEffect(() => {
    setNotesDraft(selectedMessage?.admin_notes || '');
  }, [selectedMessage?.id, selectedMessage?.admin_notes]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchMessages();
  };

  const handleUpdateStatus = async (id: number, status: ContactMessage['status']) => {
    playClick();
    try {
      const { message: updated } = await contactAPI.updateStatus(id, status);
      toast.success(`Message marked as ${status}`);
      setMessages((prev) => prev.map((m) => (m.id === id ? updated : m)));
      if (selectedMessage?.id === id) {
        setSelectedMessage(updated);
      }
      void fetchMessages();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedMessage) return;
    try {
      playClick();
      setIsSavingNotes(true);
      const { message: updated } = await contactAPI.updateMessage(selectedMessage.id, {
        admin_notes: notesDraft.trim() || null,
      });
      setMessages((prev) => prev.map((m) => (m.id === selectedMessage.id ? updated : m)));
      setSelectedMessage(updated);
      toast.success('Internal notes saved to database.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save internal notes.');
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handleDelete = async (id: number) => {
    playClick();
    if (!window.confirm('Permanently delete this message from Supabase?')) return;

    try {
      await contactAPI.deleteMessage(id);
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      toast.success('Message deleted.');
      await fetchMessages();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete message.');
    }
  };

  const handleBulkStatus = async (status: ContactMessage['status']) => {
    if (!selectedIds.length) return;
    try {
      playClick();
      await contactAPI.bulkUpdateStatus(selectedIds, status);
      setSelectedIds([]);
      toast.success(`Marked ${selectedIds.length} message(s) as ${status}.`);
      await fetchMessages();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bulk status update failed.');
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    if (!window.confirm(`Permanently delete ${selectedIds.length} selected inquiry message(s)?`)) return;
    try {
      playClick();
      await contactAPI.bulkDelete(selectedIds);
      setSelectedIds([]);
      toast.success('Selected messages deleted.');
      await fetchMessages();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bulk delete failed.');
    }
  };

  const toggleSelect = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const exportMessagesJSON = () => {
    playClick();
    const blob = new Blob([JSON.stringify(messages, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `portfolio_inbox_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success('Exported messages to JSON.');
  };

  const exportMessagesCSV = () => {
    playClick();
    const headers = ['id', 'name', 'email', 'phone', 'subject', 'project_type', 'estimated_budget', 'source', 'status', 'created_at', 'admin_notes', 'message'];
    const escapeCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = [
      headers.join(','),
      ...messages.map((m) => headers.map((h) => escapeCell((m as unknown as Record<string, unknown>)[h])).join(',')),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `portfolio_inbox_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success('Exported messages to CSV.');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <span>Inquiries & Leads Inbox</span>
            {dbUnreadCount > 0 && (
              <span className="px-2 py-0.5 text-xs font-bold bg-red-500 text-white rounded-full">
                {dbUnreadCount} Unread
              </span>
            )}
            <span className="text-xs font-medium text-gray-400">({dbTotalCount} total)</span>
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Real-time inquiries from the Contact Form, AI Assistant, and Service Estimator bookings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              playClick();
              void fetchMessages();
            }}
            onMouseEnter={playHover}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl text-xs font-semibold shadow-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={exportMessagesCSV}
            className="flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl text-xs font-semibold shadow-sm"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={exportMessagesJSON}
            className="flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl text-xs font-semibold shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* Filter, Source & Search Bar */}
      <div className="space-y-3 p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 md:max-w-sm">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sender, email, keywords..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white"
            />
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200"
            >
              <option value="all">All Sources</option>
              <option value="contact_form">Contact Form</option>
              <option value="chatbot">AI Chatbot</option>
              <option value="service_booking">Service Booking</option>
              <option value="estimator">Scope Estimator</option>
            </select>

            {selectedIds.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => handleBulkStatus('read')}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold"
                >
                  Mark Read ({selectedIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkStatus('archived')}
                  className="px-3 py-1.5 rounded-lg bg-slate-600 text-white text-xs font-semibold"
                >
                  Archive ({selectedIds.length})
                </button>
                <button
                  type="button"
                  onClick={handleBulkDelete}
                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
                >
                  Delete ({selectedIds.length})
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
          {['all', 'unread', 'read', 'starred', 'replied', 'archived'].map((status) => (
            <button
              key={status}
              onClick={() => {
                playClick();
                setStatusFilter(status);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize whitespace-nowrap transition-all ${
                statusFilter === status
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Split Inbox Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[550px]">
        {/* Left Column: Message List */}
        <div className="lg:col-span-5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden shadow-sm flex flex-col">
          <div className="p-3.5 border-b border-gray-100 dark:border-gray-800 text-xs font-bold text-gray-400 uppercase tracking-wider">
            Matching Inquiries ({messages.length})
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800 max-h-[600px] custom-scrollbar">
            {messages.length === 0 ? (
              <div className="p-8 text-center text-gray-400 text-xs">
                No messages found matching your criteria.
              </div>
            ) : (
              messages.map((msg) => {
                const isActiveRow = selectedMessage?.id === msg.id;
                const isChecked = selectedIds.includes(msg.id);
                const isUnread = msg.status === 'unread';
                const isStarred = msg.status === 'starred';
                const isChatbot = msg.source === 'chatbot';

                return (
                  <div
                    key={msg.id}
                    onClick={() => {
                      playClick();
                      setSelectedMessage(msg);
                      if (isUnread) {
                        void handleUpdateStatus(msg.id, 'read');
                      }
                    }}
                    className={`p-4 cursor-pointer transition-all ${
                      isActiveRow
                        ? 'bg-blue-50 dark:bg-blue-950/40 border-l-4 border-blue-600'
                        : isUnread
                          ? 'bg-white dark:bg-gray-900 font-semibold'
                          : 'hover:bg-gray-50 dark:hover:bg-gray-800/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center space-x-2 overflow-hidden">
                        <button
                          type="button"
                          aria-label={`Select message from ${msg.name}`}
                          onClick={(e) => toggleSelect(msg.id, e)}
                          className={`p-0.5 rounded border shrink-0 ${
                            isChecked
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'border-gray-300 dark:border-gray-700 text-transparent hover:border-blue-400'
                          }`}
                        >
                          <CheckSquare className="w-3.5 h-3.5" />
                        </button>
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                            isChatbot
                              ? 'bg-purple-100 dark:bg-purple-900/50 text-purple-600 dark:text-purple-400'
                              : 'bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-400'
                          }`}
                        >
                          {isChatbot ? <Bot className="w-3.5 h-3.5" /> : msg.name.charAt(0)}
                        </div>
                        <span className="font-bold text-sm text-gray-900 dark:text-white truncate">
                          {msg.name}
                        </span>
                      </div>

                      <div className="flex items-center space-x-1 shrink-0">
                        {isStarred && <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />}
                        {isUnread && <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />}
                        <span className="text-[10px] text-gray-400">
                          {msg.created_at ? new Date(msg.created_at).toLocaleDateString() : ''}
                        </span>
                      </div>
                    </div>

                    <div className="mt-1 text-xs text-gray-700 dark:text-gray-300 font-medium truncate">
                      {msg.subject || 'Project Inquiry'}
                    </div>

                    <div className="mt-1 text-xs text-gray-500 dark:text-gray-400 line-clamp-2 leading-relaxed">
                      {msg.message}
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[10px] text-gray-400">
                      <span className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800">{msg.source}</span>
                      {msg.estimated_budget && msg.estimated_budget !== 'Not specified' && (
                        <span className="text-emerald-500 font-semibold">Budget: {msg.estimated_budget}</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Message Detail + Admin Notes */}
        <div className="lg:col-span-7 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-sm flex flex-col justify-between overflow-hidden">
          {selectedMessage ? (
            <div className="flex-1 flex flex-col justify-between">
              <div>
                <div className="p-6 border-b border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="font-bold text-lg text-gray-900 dark:text-white">
                      {selectedMessage.subject || 'Project Inquiry'}
                    </h3>
                    <div className="text-xs text-gray-500 dark:text-gray-400 flex flex-wrap items-center gap-3">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {selectedMessage.created_at ? new Date(selectedMessage.created_at).toLocaleString() : ''}
                      </span>
                      {selectedMessage.replied_at && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                          Replied {new Date(selectedMessage.replied_at).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center space-x-1.5">
                    {selectedMessage.status !== 'unread' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(selectedMessage.id, 'unread')}
                        className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-500 hover:text-indigo-500"
                        title="Mark as Unread"
                      >
                        <MailOpen className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      onClick={() =>
                        handleUpdateStatus(
                          selectedMessage.id,
                          selectedMessage.status === 'starred' ? 'read' : 'starred',
                        )
                      }
                      className={`p-2 rounded-xl border ${
                        selectedMessage.status === 'starred'
                          ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-500'
                          : 'border-gray-200 dark:border-gray-700 text-gray-500 hover:text-amber-500'
                      }`}
                      title="Star Message"
                    >
                      <Star className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => handleUpdateStatus(selectedMessage.id, 'replied')}
                      className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-500 hover:text-emerald-500"
                      title="Mark as Replied"
                    >
                      <CheckCircle className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => handleUpdateStatus(selectedMessage.id, 'archived')}
                      className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-500 hover:text-blue-500"
                      title="Archive Message"
                    >
                      <Archive className="w-4 h-4" />
                    </button>

                    <button
                      aria-label="Delete message"
                      onClick={() => handleDelete(selectedMessage.id)}
                      className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-500 hover:text-red-500"
                      title="Delete Message"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Metadata */}
                <div className="p-6 bg-gray-50 dark:bg-gray-800/40 border-b border-gray-100 dark:border-gray-800/80 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="flex items-center space-x-2 text-gray-700 dark:text-gray-200">
                    <User className="w-4 h-4 text-blue-500" />
                    <span>
                      <strong>Sender:</strong> {selectedMessage.name}
                    </span>
                  </div>

                  <div className="flex items-center space-x-2 text-gray-700 dark:text-gray-200">
                    <Mail className="w-4 h-4 text-blue-500" />
                    <a
                      href={`mailto:${selectedMessage.email}`}
                      className="text-blue-600 dark:text-blue-400 hover:underline truncate"
                    >
                      {selectedMessage.email}
                    </a>
                  </div>

                  {selectedMessage.phone && (
                    <div className="flex items-center space-x-2 text-gray-700 dark:text-gray-200">
                      <Phone className="w-4 h-4 text-green-500" />
                      <span>{selectedMessage.phone}</span>
                    </div>
                  )}

                  {selectedMessage.project_type && (
                    <div className="flex items-center space-x-2 text-gray-700 dark:text-gray-200">
                      <Briefcase className="w-4 h-4 text-purple-500" />
                      <span>{selectedMessage.project_type}</span>
                    </div>
                  )}

                  {selectedMessage.estimated_budget && (
                    <div className="flex items-center space-x-2 text-gray-700 dark:text-gray-200">
                      <DollarSign className="w-4 h-4 text-emerald-500" />
                      <span>Budget: {selectedMessage.estimated_budget}</span>
                    </div>
                  )}
                </div>

                {/* Body */}
                <div className="p-6 space-y-5">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">
                      Message Body
                    </h4>
                    <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/70 border border-gray-200/60 dark:border-gray-700/60 text-sm text-gray-800 dark:text-gray-200 leading-relaxed whitespace-pre-wrap">
                      {selectedMessage.message}
                    </div>
                  </div>

                  {/* Internal Admin Notes */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold uppercase tracking-wider text-gray-400">
                        Internal Follow-up Notes (Private)
                      </label>
                      <button
                        type="button"
                        disabled={isSavingNotes}
                        onClick={handleSaveNotes}
                        className="flex items-center gap-1 px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-60"
                      >
                        <Save className="w-3 h-3" />
                        <span>{isSavingNotes ? 'Saving...' : 'Save Note'}</span>
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      placeholder="Track call outcomes, proposal status, or follow-up reminders..."
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200"
                    />
                  </div>
                </div>
              </div>

              {/* Quick Reply */}
              <div className="p-6 bg-gray-50 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-gray-500">Quick reply channels:</div>
                <div className="flex items-center gap-2">
                  <a
                    href={`mailto:${selectedMessage.email}?subject=Re: ${encodeURIComponent(
                      selectedMessage.subject || 'Portfolio Inquiry',
                    )}`}
                    onClick={() => handleUpdateStatus(selectedMessage.id, 'replied')}
                    className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-md shadow-blue-500/20"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Reply via Email</span>
                  </a>

                  {selectedMessage.phone && (
                    <a
                      href={`https://wa.me/${selectedMessage.phone.replace(/[^0-9]/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-xl text-xs font-semibold shadow-md shadow-green-500/20"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>WhatsApp Chat</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-gray-400 space-y-2">
              <MessageSquare className="w-12 h-12 opacity-30" />
              <p className="text-sm font-semibold">Select an inquiry from the list to view full details</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MessageInbox;
