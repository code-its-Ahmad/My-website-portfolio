import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Mail,
  MessageSquare,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { usePortfolio } from '../../context/PortfolioContext';
import { useSound } from '../../context/SoundContext';
import {
  siteSettingsAPI,
  DEFAULT_CONTACT_CONFIG,
  type ContactBudgetOption,
  type ContactConfig,
} from '../../api/services';
import { LAUNCH_LITE_PRICE } from '../../lib/pricing';
import { cn } from '../../lib/utils';

type PanelId = 'form' | 'budget' | 'channels';

const PANELS: { id: PanelId; label: string; icon: LucideIcon }[] = [
  { id: 'form', label: 'Form', icon: FileText },
  { id: 'budget', label: 'Budget', icon: Wallet },
  { id: 'channels', label: 'Channels', icon: MessageSquare },
];

const inputClass =
  'w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-900 outline-none transition-all placeholder:text-gray-400 focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white sm:text-sm';
const labelClass = 'mb-1 block text-[11px] font-semibold text-gray-600 dark:text-gray-300';
const cardClass =
  'rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900 sm:p-5';

const moveItem = <T,>(list: T[], index: number, direction: -1 | 1): T[] => {
  const target = index + direction;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};

const newBudgetId = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? `tier-${crypto.randomUUID()}`
    : `tier-${Date.now()}`;

interface ContactManagerProps {
  onNavigate?: (tab: string) => void;
  unreadCount?: number;
}

const ContactManager: React.FC<ContactManagerProps> = ({ onNavigate, unreadCount = 0 }) => {
  const { siteSettings, profile, refetch, dataSource, isLoading } = usePortfolio();
  const { playClick, playSuccess } = useSound();

  const [form, setForm] = useState<ContactConfig>(DEFAULT_CONTACT_CONFIG);
  const [activePanel, setActivePanel] = useState<PanelId>('form');
  const [projectTypeInput, setProjectTypeInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const hydratedRef = useRef(false);

  useEffect(() => {
    if (hydratedRef.current || isLoading) return;
    hydratedRef.current = true;
    setForm(siteSettings?.contact_config ?? DEFAULT_CONTACT_CONFIG);
    setIsDirty(false);
  }, [isLoading, siteSettings]);

  const patchForm = useCallback((patch: Partial<ContactConfig>) => {
    setForm((previous) => ({ ...previous, ...patch }));
    setIsDirty(true);
  }, []);

  const projectTypes = useMemo(() => form.project_types ?? [], [form.project_types]);
  const budgetOptions = useMemo(() => form.budget_options ?? [], [form.budget_options]);

  const previewBudget = useMemo(
    () =>
      budgetOptions.find((option) => /popular/i.test(option.badge || '')) ?? budgetOptions[0],
    [budgetOptions],
  );

  const addProjectType = () => {
    const value = projectTypeInput.trim();
    if (!value) return;
    if (projectTypes.includes(value)) {
      toast.error('That project type already exists.');
      return;
    }
    if (projectTypes.length >= 12) {
      toast.error('Keep at most 12 project types.');
      return;
    }
    patchForm({ project_types: [...projectTypes, value] });
    setProjectTypeInput('');
  };

  const updateBudget = (index: number, patch: Partial<ContactBudgetOption>) => {
    patchForm({
      budget_options: budgetOptions.map((option, optionIndex) =>
        optionIndex === index ? { ...option, ...patch } : option,
      ),
    });
  };

  const handleSave = async () => {
    playClick();

    const headline = form.headline.trim();
    const projectTypesClean = projectTypes.map((item) => item.trim()).filter(Boolean);
    const budgetsClean = budgetOptions.map((option, index) => ({
      ...option,
      id: option.id?.trim() || `tier-${index + 1}`,
      label: option.label.trim(),
      range: option.range.trim(),
      scope: (option.scope || '').trim(),
      delivery: (option.delivery || '').trim(),
      badge: option.badge?.trim() || undefined,
    }));

    if (!headline) {
      toast.error('Headline cannot be empty.');
      setActivePanel('form');
      return;
    }
    if (projectTypesClean.length === 0) {
      toast.error('Add at least one project type.');
      setActivePanel('form');
      return;
    }
    if (budgetsClean.length === 0) {
      toast.error('Add at least one budget range.');
      setActivePanel('budget');
      return;
    }
    if (budgetsClean.some((option) => !option.label || !option.range)) {
      toast.error('Every budget range needs a label and a range.');
      setActivePanel('budget');
      return;
    }

    const seenRanges = new Set<string>();
    const duplicate = budgetsClean.find((option) => {
      const key = option.range.toLowerCase();
      if (seenRanges.has(key)) return true;
      seenRanges.add(key);
      return false;
    });
    if (duplicate) {
      toast.error(`Duplicate budget range: ${duplicate.range}`);
      setActivePanel('budget');
      return;
    }

    const nextConfig: ContactConfig = {
      enabled: form.enabled,
      headline,
      subheadline: form.subheadline.trim(),
      success_message: form.success_message.trim(),
      low_price_note: form.low_price_note.trim(),
      project_types: projectTypesClean,
      budget_options: budgetsClean,
      show_whatsapp: form.show_whatsapp,
    };

    try {
      setIsSaving(true);
      await siteSettingsAPI.upsert({ contact_config: nextConfig });
      playSuccess();
      toast.success('Contact section saved to Supabase.');
      setIsDirty(false);
      await refetch();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save contact settings.';
      if (/contact_config|column .* does not exist/i.test(message)) {
        toast.error('The contact_config column is missing. Apply the latest Supabase migration.');
      } else {
        toast.error(message);
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5 pb-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-black text-gray-900 dark:text-white sm:text-2xl">
            Contact Section Control
          </h1>
          <p className="mt-1 max-w-2xl text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
            Manage the contact headline, project types, estimated budget ranges and channel
            visibility. Saved to Supabase.
          </p>
        </div>
        <span
          className={cn(
            'inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wider',
            dataSource === 'live'
              ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              : 'border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400',
          )}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          {dataSource} data
        </span>
      </div>

      <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-2xl border border-gray-200 bg-gray-100 p-1 dark:border-gray-800 dark:bg-gray-800/60">
        {PANELS.map(({ id, label, icon: Icon }) => {
          const active = activePanel === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                playClick();
                setActivePanel(id);
              }}
              aria-pressed={active}
              className={cn(
                'relative flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold transition-colors sm:text-xs',
                active
                  ? 'text-white'
                  : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white',
              )}
            >
              {active && (
                <motion.span
                  layoutId="contact-admin-panel"
                  aria-hidden
                  className="absolute inset-0 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 shadow-md shadow-blue-500/25"
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                />
              )}
              <Icon className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-4">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activePanel}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="space-y-4"
            >
              {activePanel === 'form' && (
                <div className={cn(cardClass, 'space-y-4')}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="flex items-center gap-1.5 text-sm font-bold text-gray-900 dark:text-white">
                        <FileText className="h-4 w-4 text-blue-500" /> Form Content
                      </h2>
                      <p className="text-[10px] text-gray-500">
                        What visitors read above the contact form.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={form.enabled}
                      aria-label="Contact form enabled"
                      onClick={() => patchForm({ enabled: !form.enabled })}
                      className={cn(
                        'relative h-6 w-11 shrink-0 rounded-full transition-colors',
                        form.enabled ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-600',
                      )}
                    >
                      <span
                        className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all"
                        style={{ left: form.enabled ? 22 : 2 }}
                      />
                    </button>
                  </div>

                  <div>
                    <label htmlFor="contact-headline" className={labelClass}>
                      Headline ({form.headline.length}/80)
                    </label>
                    <input
                      id="contact-headline"
                      value={form.headline}
                      maxLength={80}
                      onChange={(event) => patchForm({ headline: event.target.value })}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="contact-subheadline" className={labelClass}>
                      Subheadline ({form.subheadline.length}/240)
                    </label>
                    <textarea
                      id="contact-subheadline"
                      rows={2}
                      maxLength={240}
                      value={form.subheadline}
                      onChange={(event) => patchForm({ subheadline: event.target.value })}
                      className={cn(inputClass, 'resize-none')}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="contact-success" className={labelClass}>
                        Success message
                      </label>
                      <textarea
                        id="contact-success"
                        rows={2}
                        maxLength={240}
                        value={form.success_message}
                        onChange={(event) => patchForm({ success_message: event.target.value })}
                        className={cn(inputClass, 'resize-none')}
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-low-price" className={labelClass}>
                        Low-price note
                      </label>
                      <textarea
                        id="contact-low-price"
                        rows={2}
                        maxLength={240}
                        value={form.low_price_note}
                        onChange={(event) => patchForm({ low_price_note: event.target.value })}
                        className={cn(inputClass, 'resize-none')}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>
                      Project types ({projectTypes.length}/12)
                    </label>
                    <div className="flex flex-wrap gap-1.5 rounded-xl border border-gray-200 bg-gray-50 p-2 dark:border-gray-700 dark:bg-gray-800">
                      {projectTypes.map((type) => (
                        <span
                          key={type}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-500/10 px-2 py-1 text-[10px] font-bold text-blue-600 dark:text-blue-300"
                        >
                          {type}
                          <button
                            type="button"
                            onClick={() =>
                              patchForm({
                                project_types: projectTypes.filter((item) => item !== type),
                              })
                            }
                            aria-label={`Remove project type ${type}`}
                            className="hover:text-red-500"
                          >
                            <Trash2 className="h-2.5 w-2.5" />
                          </button>
                        </span>
                      ))}
                      {projectTypes.length === 0 && (
                        <span className="text-[10px] text-gray-400">No project types yet.</span>
                      )}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <input
                        value={projectTypeInput}
                        onChange={(event) => setProjectTypeInput(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            addProjectType();
                          }
                        }}
                        placeholder="Add a project type…"
                        aria-label="New project type"
                        className={inputClass}
                      />
                      <button
                        type="button"
                        onClick={addProjectType}
                        className="shrink-0 rounded-xl bg-blue-600 px-3 py-2 text-[10px] font-bold text-white"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activePanel === 'budget' && (
                <div className={cn(cardClass, 'space-y-3')}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-1.5 text-sm font-bold text-gray-900 dark:text-white">
                        <Wallet className="h-4 w-4 text-emerald-500" /> Estimated Budget Ranges
                      </h2>
                      <p className="text-[10px] text-gray-500">
                        The visitor picks one of these in the contact form.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={budgetOptions.length >= 8}
                      onClick={() =>
                        patchForm({
                          budget_options: [
                            ...budgetOptions,
                            {
                              id: newBudgetId(),
                              label: 'New range',
                              range: '',
                              scope: '',
                              delivery: '',
                            },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[10px] font-bold text-white disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3" /> Add
                    </button>
                  </div>

                  <div className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-3 text-[10px] font-semibold leading-4 text-emerald-700 dark:text-emerald-300">
                    <Zap className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      Keep a low entry range around ${LAUNCH_LITE_PRICE} so small clients are not
                      scared away. Mark one range “Most popular” for emphasis.
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {budgetOptions.map((option, index) => (
                      <motion.div
                        key={option.id || index}
                        layout
                        className="space-y-2 rounded-xl border border-gray-200 bg-gray-50/70 p-3 dark:border-gray-700 dark:bg-gray-800/40"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-[10px] font-black text-emerald-600 dark:text-emerald-400">
                            {index + 1}
                          </span>
                          <input
                            value={option.label}
                            onChange={(event) => updateBudget(index, { label: event.target.value })}
                            placeholder="Label (Launch Lite)"
                            aria-label={`Budget ${index + 1} label`}
                            className={cn(inputClass, 'flex-1')}
                          />
                          <input
                            value={option.range}
                            onChange={(event) => updateBudget(index, { range: event.target.value })}
                            placeholder="$149 - $500"
                            aria-label={`Budget ${index + 1} range`}
                            className={cn(inputClass, 'w-32 shrink-0')}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              patchForm({ budget_options: moveItem(budgetOptions, index, -1) })
                            }
                            disabled={index === 0}
                            aria-label="Move budget range up"
                            className="rounded-md p-1 text-gray-400 hover:text-emerald-500 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchForm({ budget_options: moveItem(budgetOptions, index, 1) })
                            }
                            disabled={index === budgetOptions.length - 1}
                            aria-label="Move budget range down"
                            className="rounded-md p-1 text-gray-400 hover:text-emerald-500 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchForm({
                                budget_options: budgetOptions.filter(
                                  (_, optionIndex) => optionIndex !== index,
                                ),
                              })
                            }
                            aria-label="Delete budget range"
                            className="rounded-md p-1 text-gray-400 hover:text-red-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <input
                            value={option.scope}
                            onChange={(event) => updateBudget(index, { scope: event.target.value })}
                            placeholder="Scope hint"
                            aria-label={`Budget ${index + 1} scope`}
                            className={inputClass}
                          />
                          <input
                            value={option.delivery}
                            onChange={(event) =>
                              updateBudget(index, { delivery: event.target.value })
                            }
                            placeholder="Delivery (48-72 hours)"
                            aria-label={`Budget ${index + 1} delivery`}
                            className={inputClass}
                          />
                          <input
                            value={option.badge || ''}
                            onChange={(event) => updateBudget(index, { badge: event.target.value })}
                            placeholder="Badge (optional)"
                            aria-label={`Budget ${index + 1} badge`}
                            className={inputClass}
                          />
                        </div>
                      </motion.div>
                    ))}
                    {budgetOptions.length === 0 && (
                      <p className="py-6 text-center text-[11px] text-gray-400">
                        No budget ranges yet. Add at least one.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {activePanel === 'channels' && (
                <div className={cn(cardClass, 'space-y-4')}>
                  <h2 className="flex items-center gap-1.5 text-sm font-bold text-gray-900 dark:text-white">
                    <MessageSquare className="h-4 w-4 text-cyan-500" /> Channels & Availability
                  </h2>

                  <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 dark:border-gray-700 dark:bg-gray-800">
                    <div>
                      <div className="text-xs font-bold text-gray-800 dark:text-white">
                        WhatsApp instant-chat card
                      </div>
                      <div className="text-[10px] text-gray-500">
                        Show the WhatsApp card in the Contact section.
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={form.show_whatsapp}
                      aria-label="Show WhatsApp card"
                      onClick={() => patchForm({ show_whatsapp: !form.show_whatsapp })}
                      className={cn(
                        'relative h-6 w-11 shrink-0 rounded-full transition-colors',
                        form.show_whatsapp ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-600',
                      )}
                    >
                      <span
                        className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all"
                        style={{ left: form.show_whatsapp ? 22 : 2 }}
                      />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {[
                      { label: 'Email', value: profile?.email || 'Not set' },
                      {
                        label: 'WhatsApp',
                        value: profile?.whatsapp ? 'Configured' : 'Not set',
                      },
                      {
                        label: 'Working hours',
                        value: siteSettings?.working_hours || 'Not set',
                      },
                      { label: 'Timezone', value: siteSettings?.timezone || 'UTC' },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-xl border border-gray-200 bg-gray-50 p-2.5 dark:border-gray-700 dark:bg-gray-800/70"
                      >
                        <div className="text-[9px] font-bold uppercase tracking-wider text-gray-400">
                          {item.label}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] font-semibold text-gray-700 dark:text-gray-200">
                          {item.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('messages')}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-blue-500/20 bg-blue-500/10 px-3 py-2.5 text-[11px] font-bold text-blue-600 transition-colors hover:bg-blue-500/20 dark:text-blue-400"
                    >
                      <span className="flex items-center gap-1.5">
                        <MessageSquare className="h-3.5 w-3.5" /> Open Inbox &amp; Leads
                      </span>
                      {unreadCount > 0 && (
                        <span className="rounded-full bg-red-500 px-2 py-0.5 text-[9px] font-black text-white">
                          {unreadCount} unread
                        </span>
                      )}
                    </button>
                  )}

                  <p className="flex items-start gap-1 text-[10px] leading-4 text-gray-500 dark:text-gray-400">
                    <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                    Email, WhatsApp, working hours and timezone come from your Profile and About
                    Section settings.
                  </p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gray-200 bg-white/90 p-3 shadow-xl backdrop-blur-xl dark:border-gray-800 dark:bg-gray-900/90">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  isDirty ? 'bg-amber-400' : 'bg-emerald-500',
                )}
              />
              {isDirty ? 'Unsaved changes' : 'Everything is saved'}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setForm(siteSettings?.contact_config ?? DEFAULT_CONTACT_CONFIG);
                  setIsDirty(false);
                  toast.success('Reset to the saved Supabase values.');
                }}
                disabled={!isDirty || isSaving}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold text-gray-600 transition-colors hover:bg-gray-100 disabled:opacity-40 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={!isDirty || isSaving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-[11px] font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:from-blue-700 hover:to-indigo-700 disabled:opacity-40 sm:text-xs"
              >
                {isSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                {isSaving ? 'Saving…' : 'Save Contact Section'}
              </button>
            </div>
          </div>
        </div>

        {/* Live preview */}
        <aside className="space-y-3 lg:sticky lg:top-24">
          <div className="rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 p-[1px] shadow-xl shadow-blue-500/10">
            <div className="space-y-3 rounded-[calc(1.5rem-1px)] bg-gray-950 p-4 text-white">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-blue-300">
                  Contact preview
                </span>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[8px] font-bold',
                    form.enabled
                      ? 'bg-emerald-500/10 text-emerald-400'
                      : 'bg-amber-500/10 text-amber-400',
                  )}
                >
                  <span className="h-1 w-1 rounded-full bg-current" />
                  {form.enabled ? 'live' : 'paused'}
                </span>
              </div>

              <div>
                <div className="bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 bg-clip-text text-sm font-black text-transparent">
                  {form.headline || 'Contact & Consultation'}
                </div>
                <p className="mt-1 line-clamp-2 text-[10px] leading-4 text-gray-400">
                  {form.subheadline || 'Your subheadline preview.'}
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-wider text-gray-500">
                  <span>Project type</span>
                  <span>{projectTypes.length} options</span>
                </div>
                <div className="mt-1 truncate rounded-lg border border-white/10 bg-gray-900 px-2 py-1.5 text-[10px] text-gray-300">
                  {projectTypes[0] || 'No project types'}
                </div>

                <div className="mt-2 flex items-center justify-between text-[8px] font-bold uppercase tracking-wider text-gray-500">
                  <span>Budget</span>
                  <span>{budgetOptions.length} ranges</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {budgetOptions.slice(0, 3).map((option) => (
                    <span
                      key={option.id}
                      className={cn(
                        'rounded-md border px-1.5 py-0.5 text-[8px] font-bold',
                        option.id === previewBudget?.id
                          ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                          : 'border-white/10 bg-white/5 text-gray-400',
                      )}
                    >
                      {option.range || 'Range'}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.08] px-2 py-1.5 text-[8px] leading-3.5 text-emerald-300">
                {form.low_price_note || 'Low-price note preview.'}
              </div>

              <button
                type="button"
                disabled
                className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 py-2 text-[10px] font-bold text-white opacity-80"
              >
                Send Message
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-3.5 dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-900 dark:text-white">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Backend connected
            </div>
            <p className="mt-1 text-[10px] leading-4 text-gray-500 dark:text-gray-400">
              Saves to <span className="font-mono">site_settings.contact_config</span> through
              Supabase RLS. The public Contact section reads the same row.
            </p>
            <div className="mt-2 flex items-center gap-1 text-[9px] text-gray-400">
              <Clock className="h-3 w-3" />
              {siteSettings?.working_hours || 'Working hours not set'}
            </div>
            <div className="mt-1 flex items-center gap-1 text-[9px] text-gray-400">
              <Mail className="h-3 w-3" />
              {profile?.email || 'Email not set'}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default ContactManager;
