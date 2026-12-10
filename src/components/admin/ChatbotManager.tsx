import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Edit2,
  Trash2,
  Bot,
  Sparkles,
  X,
  HelpCircle,
  Send,
  AlertTriangle,
  Search,
  Power,
  MessageSquareText,
  Sliders,
  Save,
  TrendingUp,
} from 'lucide-react';
import {
  chatbotAPI,
  chatbotLogsAPI,
  siteSettingsAPI,
  ChatbotKnowledge,
  ChatbotLog,
  ChatbotConfig,
} from '../../api/services';
import { usePortfolio } from '../../context/PortfolioContext';
import { useSound } from '../../context/SoundContext';
import toast from 'react-hot-toast';

const DEFAULT_BOT_CONFIG: ChatbotConfig = {
  enabled: true,
  bot_name: 'Portfolio AI Assistant',
  welcome_message: '',
  fallback_message: '',
  suggested_prompts: [],
  voice_enabled: true,
};

const ChatbotManager: React.FC = () => {
  const { siteSettings, refetch } = usePortfolio();
  const { playClick, playHover, playSuccess } = useSound();

  const [activeTab, setActiveTab] = useState<'kb' | 'logs' | 'config'>('kb');
  const [knowledgeList, setKnowledgeList] = useState<ChatbotKnowledge[]>([]);
  const [logs, setLogs] = useState<ChatbotLog[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingKB, setEditingKB] = useState<ChatbotKnowledge | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [testPrompt, setTestPrompt] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [testResponse, setTestResponse] = useState<{ reply: string; category?: string } | null>(null);

  const [botConfig, setBotConfig] = useState<ChatbotConfig>(DEFAULT_BOT_CONFIG);
  const [promptsInput, setPromptsInput] = useState('');
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  const [formData, setFormData] = useState<Partial<ChatbotKnowledge>>({
    category: 'general',
    trigger_keywords: '',
    question: '',
    answer: '',
    is_active: true,
    order_index: 0,
  });

  useEffect(() => {
    if (siteSettings?.chatbot_config) {
      const cfg = { ...DEFAULT_BOT_CONFIG, ...siteSettings.chatbot_config };
      setBotConfig(cfg);
      setPromptsInput(cfg.suggested_prompts.join('\n'));
    }
  }, [siteSettings]);

  const fetchKnowledge = useCallback(async () => {
    try {
      setFetchError(null);
      const res = await chatbotAPI.getKnowledge();
      setKnowledgeList(res.knowledge || []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch chatbot knowledge.';
      setFetchError(msg);
      console.error('Failed to fetch chatbot knowledge:', err);
    }
  }, []);

  const fetchLogs = useCallback(async () => {
    try {
      setIsLoadingLogs(true);
      const list = await chatbotLogsAPI.list(120);
      setLogs(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to fetch chatbot logs.');
    } finally {
      setIsLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    void fetchKnowledge();
  }, [fetchKnowledge]);

  useEffect(() => {
    if (activeTab === 'logs') {
      void fetchLogs();
    }
  }, [activeTab, fetchLogs]);

  const handleTestQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPrompt.trim()) return;
    try {
      playClick();
      setIsTesting(true);
      const res = await chatbotAPI.ask(testPrompt.trim(), undefined, 'admin-test-console');
      setTestResponse({ reply: res.reply, category: res.category });
      void fetchKnowledge();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Chatbot query failed.');
    } finally {
      setIsTesting(false);
    }
  };

  const handleOpenCreate = () => {
    playClick();
    setEditingKB(null);
    setFormData({
      category: 'general',
      trigger_keywords: '',
      question: '',
      answer: '',
      is_active: true,
      order_index: knowledgeList.length + 1,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (kb: ChatbotKnowledge) => {
    playClick();
    setEditingKB(kb);
    setFormData({ ...kb, is_active: kb.is_active !== false });
    setIsModalOpen(true);
  };

  const handleToggleActive = async (kb: ChatbotKnowledge) => {
    playClick();
    try {
      const next = kb.is_active === false;
      await chatbotAPI.updateKnowledge(kb.id, { is_active: next });
      toast.success(next ? 'Q&A activated!' : 'Q&A paused.');
      void fetchKnowledge();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to toggle active state.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.question?.trim() || !formData.answer?.trim() || !formData.trigger_keywords?.trim()) {
      toast.error('Question, answer, and trigger keywords are required.');
      return;
    }

    try {
      setIsSaving(true);
      if (editingKB) {
        await chatbotAPI.updateKnowledge(editingKB.id, formData);
        toast.success('Knowledge item updated!');
      } else {
        await chatbotAPI.createKnowledge(formData);
        toast.success('Knowledge item created!');
      }
      playSuccess();
      setIsModalOpen(false);
      void fetchKnowledge();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save knowledge item.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number, question: string) => {
    playClick();
    if (!window.confirm(`Delete Q&A "${question}"?`)) return;

    try {
      await chatbotAPI.deleteKnowledge(id);
      toast.success('Q&A item deleted.');
      void fetchKnowledge();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete item.');
    }
  };

  const handleDeleteLog = async (id: number) => {
    try {
      await chatbotLogsAPI.delete(id);
      setLogs((prev) => prev.filter((l) => l.id !== id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete log.');
    }
  };

  const handleClearAllLogs = async () => {
    if (!window.confirm('Delete ALL recorded chatbot conversation logs?')) return;
    try {
      await chatbotLogsAPI.clearAll();
      setLogs([]);
      toast.success('Chatbot conversation logs cleared.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not clear logs.');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      playClick();
      setIsSavingConfig(true);
      const nextConfig: ChatbotConfig = {
        ...botConfig,
        bot_name: botConfig.bot_name.trim() || 'Portfolio AI Assistant',
        welcome_message: botConfig.welcome_message.trim(),
        fallback_message: botConfig.fallback_message.trim(),
        suggested_prompts: promptsInput
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      await siteSettingsAPI.upsert({ chatbot_config: nextConfig });
      playSuccess();
      toast.success('Chatbot behavior settings saved to Supabase!');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save chatbot settings.');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(knowledgeList.map((k) => k.category).filter(Boolean)))],
    [knowledgeList],
  );

  const filteredKB = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return knowledgeList.filter((kb) => {
      const matchCat = categoryFilter === 'All' || kb.category === categoryFilter;
      const matchSearch =
        !q ||
        kb.question.toLowerCase().includes(q) ||
        kb.answer.toLowerCase().includes(q) ||
        kb.trigger_keywords.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [knowledgeList, categoryFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Header & Sub-Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <Bot className="w-6 h-6 text-purple-500" />
            <span>AI Chatbot Knowledge Base & Telemetry</span>
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Manage custom triggers, monitor visitor conversation logs, and customize live assistant behavior.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'kb', label: `Knowledge Base (${knowledgeList.length})`, icon: Sparkles },
            { id: 'logs', label: 'Conversation Logs', icon: MessageSquareText },
            { id: 'config', label: 'Assistant Settings', icon: Sliders },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playClick();
                  setActiveTab(tab.id as typeof activeTab);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                  activeTab === tab.id
                    ? 'bg-purple-600 text-white shadow-md shadow-purple-500/20'
                    : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {fetchError && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{fetchError}</span>
        </div>
      )}

      {/* TAB 1: KNOWLEDGE BASE */}
      {activeTab === 'kb' && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm space-y-3">
            <div className="text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center gap-2">
              <Bot className="w-4 h-4 text-purple-500" />
              <span>Test Live Edge Function (`chatbot-ask`)</span>
            </div>
            <form onSubmit={handleTestQuery} className="flex items-center gap-2">
              <input
                aria-label="Test chatbot prompt"
                type="text"
                value={testPrompt}
                onChange={(e) => setTestPrompt(e.target.value)}
                placeholder="Ask e.g. What are your skills? or Are you available for hire?"
                className="flex-1 px-3.5 py-2 text-xs rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={isTesting || !testPrompt.trim()}
                className="flex items-center gap-1.5 px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white rounded-xl text-xs font-semibold shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isTesting ? 'Testing...' : 'Test Prompt'}</span>
              </button>
            </form>
            {testResponse && (
              <div className="p-3 rounded-xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900/50 text-xs space-y-1">
                {testResponse.category && (
                  <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-600 dark:text-purple-300 uppercase">
                    Matched: {testResponse.category}
                  </span>
                )}
                <p className="text-gray-700 dark:text-gray-200 whitespace-pre-wrap leading-relaxed">
                  {testResponse.reply}
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Q&A, answers, keywords..."
                className="w-full pl-10 pr-4 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter KB category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 text-xs font-semibold rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All Categories' : cat.toUpperCase()}
                  </option>
                ))}
              </select>

              <button
                aria-label="Add new knowledge entry"
                onClick={handleOpenCreate}
                onMouseEnter={playHover}
                className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-semibold text-xs shadow-md shadow-purple-500/20"
              >
                <Plus className="w-4 h-4" />
                <span>Add Knowledge Q&A</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredKB.map((kb) => {
              const isActive = kb.is_active !== false;
              return (
                <div
                  key={kb.id}
                  className={`p-5 rounded-2xl bg-white dark:bg-gray-900 border shadow-sm hover:shadow-md transition-all flex flex-col justify-between space-y-3 ${
                    isActive
                      ? 'border-gray-200 dark:border-gray-800'
                      : 'border-gray-200 dark:border-gray-800 opacity-70'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 dark:bg-purple-900/50 text-purple-600 dark:text-purple-400">
                          {kb.category.toUpperCase()}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 dark:bg-gray-800 text-gray-500">
                          <TrendingUp className="w-3 h-3" /> {kb.hit_count ?? 0} hits
                        </span>
                      </div>
                      <div className="flex items-center space-x-1">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(kb)}
                          title={isActive ? 'Pause this Q&A trigger' : 'Activate this Q&A trigger'}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 ${
                            isActive
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                              : 'bg-gray-200 dark:bg-gray-800 text-gray-500'
                          }`}
                        >
                          <Power className="w-3 h-3" />
                          {isActive ? 'Active' : 'Paused'}
                        </button>
                        <button
                          aria-label="Edit knowledge entry"
                          onClick={() => handleOpenEdit(kb)}
                          className="p-1.5 rounded-lg text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/50"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          aria-label="Delete knowledge entry"
                          onClick={() => handleDelete(kb.id, kb.question)}
                          className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <h4 className="font-bold text-sm text-gray-900 dark:text-white flex items-center gap-1.5">
                      <HelpCircle className="w-4 h-4 text-purple-500 shrink-0" />
                      <span>{kb.question}</span>
                    </h4>

                    <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed whitespace-pre-wrap pl-5 border-l-2 border-purple-300 dark:border-purple-700">
                      {kb.answer}
                    </p>
                  </div>

                  <div className="text-[11px] text-gray-400 pt-2 border-t border-gray-100 dark:border-gray-800 truncate">
                    <strong>Triggers:</strong> {kb.trigger_keywords}
                  </div>
                </div>
              );
            })}
            {filteredKB.length === 0 && (
              <div className="col-span-full py-12 text-center rounded-2xl bg-white dark:bg-gray-900 border border-dashed border-gray-200 dark:border-gray-800 text-sm text-gray-400">
                No Q&A entries match your search.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CONVERSATION LOGS */}
      {activeTab === 'logs' && (
        <div className="p-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 dark:border-gray-800 pb-4">
            <div>
              <h3 className="font-bold text-base text-gray-900 dark:text-white">Visitor Chat Interactions</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Real-time history of visitor questions and how `chatbot-ask` responded.
              </p>
            </div>
            {logs.length > 0 && (
              <button
                type="button"
                onClick={handleClearAllLogs}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500/20 text-xs font-semibold"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear All Logs
              </button>
            )}
          </div>

          {isLoadingLogs ? (
            <div className="py-10 text-center text-sm text-gray-400">Loading chatbot interaction logs...</div>
          ) : logs.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-400">
              No visitor chatbot interactions logged yet.
            </div>
          ) : (
            <div className="space-y-3 max-h-[600px] overflow-y-auto custom-scrollbar pr-1">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="p-4 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-800 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-purple-500/15 text-purple-600 dark:text-purple-400">
                        {log.matched_source}
                      </span>
                      <span className="text-[11px] text-gray-400">
                        {log.created_at ? new Date(log.created_at).toLocaleString() : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteLog(log.id)}
                      className="text-gray-400 hover:text-red-500 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="text-xs font-semibold text-gray-900 dark:text-white">
                    Visitor: "{log.user_message}"
                  </div>
                  <div className="text-xs text-gray-600 dark:text-gray-300 whitespace-pre-wrap pl-3 border-l-2 border-blue-500/50">
                    {log.bot_reply}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BOT SETTINGS */}
      {activeTab === 'config' && (
        <form
          onSubmit={handleSaveConfig}
          className="p-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm space-y-5 max-w-3xl"
        >
          <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-4">
            <div>
              <h3 className="font-bold text-base text-gray-900 dark:text-white">Assistant Behavior & Copy</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Persisted in `site_settings.chatbot_config` and read directly by the widget and edge function.
              </p>
            </div>
            <button
              type="submit"
              disabled={isSavingConfig}
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingConfig ? 'Saving...' : 'Save Bot Settings'}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-300 cursor-pointer">
              <input
                type="checkbox"
                checked={botConfig.enabled}
                onChange={(e) => setBotConfig({ ...botConfig, enabled: e.target.checked })}
                className="rounded text-purple-600"
              />
              <span>Enable Public AI Chatbot Widget</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-300 cursor-pointer">
              <input
                type="checkbox"
                checked={botConfig.voice_enabled}
                onChange={(e) => setBotConfig({ ...botConfig, voice_enabled: e.target.checked })}
                className="rounded text-purple-600"
              />
              <span>Enable Voice Speech Input / TTS</span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
              Assistant Display Name
            </label>
            <input
              type="text"
              value={botConfig.bot_name}
              onChange={(e) => setBotConfig({ ...botConfig, bot_name: e.target.value })}
              className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
              Welcome Message
            </label>
            <textarea
              rows={3}
              value={botConfig.welcome_message}
              onChange={(e) => setBotConfig({ ...botConfig, welcome_message: e.target.value })}
              placeholder="Initial greeting displayed when a visitor opens the chat..."
              className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
              Custom Fallback Message (optional)
            </label>
            <textarea
              rows={2}
              value={botConfig.fallback_message}
              onChange={(e) => setBotConfig({ ...botConfig, fallback_message: e.target.value })}
              placeholder="Leave empty for automatic portfolio prompt suggestions..."
              className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
              Quick Prompt Suggestions (One per line)
            </label>
            <textarea
              rows={4}
              value={promptsInput}
              onChange={(e) => setPromptsInput(e.target.value)}
              placeholder={'What projects have you built?\nTell me about your skills\nWhat are your rates & services?'}
              className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 font-mono text-xs"
            />
          </div>
        </form>
      )}

      {/* CREATE / EDIT MODAL */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              className="fixed inset-0 bg-black/60 backdrop-blur-md"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
            />

            <motion.div
              className="relative w-full max-w-lg bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-800 p-6 z-10 space-y-5"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
            >
              <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3">
                <h3 className="font-bold text-base text-gray-900 dark:text-white">
                  {editingKB ? 'Edit Knowledge Q&A' : 'Add Knowledge Q&A'}
                </h3>
                <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Category *
                    </label>
                    <select
                      aria-label="Category"
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                    >
                      <option value="about">About & Background</option>
                      <option value="skills">Skills & Tech Stack</option>
                      <option value="projects">Projects & Case Studies</option>
                      <option value="services">Services & Pricing</option>
                      <option value="contact">Contact & Hiring</option>
                      <option value="availability">Availability</option>
                      <option value="cv">Resume / CV</option>
                      <option value="general">General</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Trigger Keywords *
                    </label>
                    <input
                      aria-label="Trigger Keywords"
                      type="text"
                      required
                      value={formData.trigger_keywords}
                      onChange={(e) => setFormData({ ...formData, trigger_keywords: e.target.value })}
                      placeholder="e.g. price, cost, rate"
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Question / Inquiry Prompt *
                  </label>
                  <input
                    aria-label="Question"
                    type="text"
                    required
                    value={formData.question}
                    onChange={(e) => setFormData({ ...formData, question: e.target.value })}
                    placeholder="e.g. What are your typical engagement terms?"
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    AI Response Text *
                  </label>
                  <textarea
                    aria-label="AI Response Text"
                    rows={4}
                    required
                    value={formData.answer}
                    onChange={(e) => setFormData({ ...formData, answer: e.target.value })}
                    placeholder="Detailed response provided by the assistant..."
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Order Priority
                    </label>
                    <input
                      aria-label="Order Priority"
                      type="number"
                      value={formData.order_index ?? 0}
                      onChange={(e) => setFormData({ ...formData, order_index: Number(e.target.value) })}
                      className="w-24 px-3 py-1.5 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-300 cursor-pointer pt-4">
                    <input
                      type="checkbox"
                      checked={formData.is_active !== false}
                      onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                      className="rounded text-purple-600"
                    />
                    <span>Active Trigger</span>
                  </label>
                </div>

                <div className="flex justify-end gap-3 pt-3 border-t border-gray-100 dark:border-gray-800">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-100 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-60 rounded-xl shadow-md"
                  >
                    {isSaving ? 'Saving...' : editingKB ? 'Update Knowledge' : 'Save Knowledge'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ChatbotManager;
