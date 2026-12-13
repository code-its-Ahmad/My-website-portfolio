import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  User,
  type LucideIcon,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { usePortfolio } from '../../context/PortfolioContext';
import { useSound } from '../../context/SoundContext';
import {
  portfolioAPI,
  siteSettingsAPI,
  uploadAPI,
  type Profile,
  type SiteSettings,
} from '../../api/services';
import { cn } from '../../lib/utils';

type PanelId = 'identity' | 'story' | 'capabilities' | 'philosophy' | 'studio';

const PANELS: { id: PanelId; label: string; icon: LucideIcon }[] = [
  { id: 'identity', label: 'Identity', icon: User },
  { id: 'story', label: 'Story', icon: BookOpen },
  { id: 'capabilities', label: 'Capabilities', icon: Layers },
  { id: 'philosophy', label: 'Philosophy', icon: Sparkles },
  { id: 'studio', label: 'Studio', icon: Clock },
];

const inputClass =
  'w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-900 outline-none transition-all placeholder:text-gray-400 focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white sm:text-sm';
const labelClass = 'mb-1 block text-[11px] font-semibold text-gray-600 dark:text-gray-300';
const cardClass =
  'rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900 sm:p-5';

/**
 * Accepts every form the real data uses:
 *  - absolute https URLs (Supabase Storage, Drive, …)
 *  - site-relative paths such as /assets/profile.png
 *  - relative asset paths (./assets/…, ../assets/…)
 *  - inline base64 images
 * Empty is allowed so a field can be cleared.
 */
const isValidMediaUrl = (value?: string): boolean => {
  const clean = (value || '').trim();
  if (!clean) return true;
  if (/^https?:\/\/.+/i.test(clean)) return true;
  if (/^\/(?!\/).+/.test(clean)) return true;
  if (/^\.{1,2}\/.+/.test(clean)) return true;
  if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(clean)) return true;
  return false;
};

/** Immutable array move used by both capability and philosophy editors. */
const moveItem = <T,>(list: T[], index: number, direction: -1 | 1): T[] => {
  const target = index + direction;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};

const AboutManager: React.FC = () => {
  const { profile, siteSettings, refetch, dataSource, isLoading } = usePortfolio();
  const { playClick, playSuccess } = useSound();

  const [activePanel, setActivePanel] = useState<PanelId>('identity');
  const [profileForm, setProfileForm] = useState<Partial<Profile>>({});
  const [siteForm, setSiteForm] = useState<
    Pick<
      Partial<SiteSettings>,
      'working_hours' | 'timezone' | 'about_capabilities' | 'philosophy_cards'
    >
  >({});
  const [titleInput, setTitleInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [uploadingField, setUploadingField] = useState<'avatar' | 'resume' | null>(null);

  const hydratedRef = useRef(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const resumeInputRef = useRef<HTMLInputElement>(null);

  const hydrate = useCallback(() => {
    if (!profile) return;
    setProfileForm({
      name: profile.name || '',
      titles: profile.titles || [],
      tagline: profile.tagline || '',
      bio: profile.bio || '',
      about_story: profile.about_story || '',
      about_philosophy: profile.about_philosophy || '',
      location: profile.location || '',
      available_for_hire: profile.available_for_hire ?? true,
      years_experience: profile.years_experience || '',
      projects_completed: profile.projects_completed || '',
      happy_clients: profile.happy_clients || '',
      satisfaction_rate: profile.satisfaction_rate || '',
      avatar_url: profile.avatar_url || '',
      resume_url: profile.resume_url || '',
    });
    setSiteForm({
      working_hours: siteSettings?.working_hours || '',
      timezone: siteSettings?.timezone || '',
      about_capabilities: siteSettings?.about_capabilities || [],
      philosophy_cards: siteSettings?.philosophy_cards || [],
    });
    setIsDirty(false);
  }, [profile, siteSettings]);

  useEffect(() => {
    if (hydratedRef.current || isLoading || !profile) return;
    hydratedRef.current = true;
    hydrate();
  }, [hydrate, isLoading, profile]);

  const patchProfile = useCallback((patch: Partial<Profile>) => {
    setProfileForm((previous) => ({ ...previous, ...patch }));
    setIsDirty(true);
  }, []);

  const patchSite = useCallback(
    (
      patch: Partial<
        Pick<
          SiteSettings,
          'working_hours' | 'timezone' | 'about_capabilities' | 'philosophy_cards'
        >
      >,
    ) => {
      setSiteForm((previous) => ({ ...previous, ...patch }));
      setIsDirty(true);
    },
    [],
  );

  const titles = profileForm.titles ?? [];
  const capabilities = siteForm.about_capabilities ?? [];
  const philosophyCards = siteForm.philosophy_cards ?? [];

  const avatarInitials = useMemo(
    () =>
      (profileForm.name || 'A')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join('') || 'A',
    [profileForm.name],
  );

  const addTitle = () => {
    const value = titleInput.trim();
    if (!value) return;
    if (titles.includes(value)) {
      toast.error('That title is already in the rotation.');
      return;
    }
    if (titles.length >= 12) {
      toast.error('Keep at most 12 rotating titles.');
      return;
    }
    patchProfile({ titles: [...titles, value] });
    setTitleInput('');
  };

  const handleUpload = async (file: File | undefined, field: 'avatar' | 'resume') => {
    if (!file) return;
    try {
      setUploadingField(field);
      const { url } = await uploadAPI.uploadFile(file);
      patchProfile(field === 'avatar' ? { avatar_url: url } : { resume_url: url });
      playSuccess();
      toast.success(field === 'avatar' ? 'Avatar uploaded.' : 'CV uploaded.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed.');
    } finally {
      setUploadingField(null);
    }
  };

  const handleSave = async () => {
    playClick();

    const name = (profileForm.name || '').trim();
    if (!name) {
      toast.error('Your display name cannot be empty.');
      setActivePanel('identity');
      return;
    }
    if (!isValidMediaUrl(profileForm.avatar_url)) {
      toast.error('Avatar must be an https:// URL or a site path like /assets/profile.png.');
      setActivePanel('identity');
      return;
    }
    if (!isValidMediaUrl(profileForm.resume_url)) {
      toast.error('CV must be an https:// URL or a site path.');
      setActivePanel('identity');
      return;
    }
    if (titles.length === 0) {
      toast.error('Add at least one title for the hero rotation.');
      setActivePanel('identity');
      return;
    }

    const cleanCapabilities = capabilities
      .map((item) => ({
        title: item.title.trim(),
        subtitle: (item.subtitle || '').trim(),
        description: (item.description || '').trim(),
        tags: (item.tags || []).map((tag) => tag.trim()).filter(Boolean),
      }))
      .filter((item) => item.title);

    const cleanPhilosophy = philosophyCards
      .map((item, index) => ({
        number: (item.number || String(index + 1).padStart(2, '0')).trim(),
        title: item.title.trim(),
        description: item.description.trim(),
      }))
      .filter((item) => item.title);

    const profilePatch: Partial<Profile> = {
      name,
      titles,
      tagline: (profileForm.tagline || '').trim(),
      bio: (profileForm.bio || '').trim(),
      about_story: (profileForm.about_story || '').trim(),
      about_philosophy: (profileForm.about_philosophy || '').trim(),
      location: (profileForm.location || '').trim(),
      available_for_hire: Boolean(profileForm.available_for_hire),
      years_experience: (profileForm.years_experience || '').trim(),
      projects_completed: (profileForm.projects_completed || '').trim(),
      happy_clients: (profileForm.happy_clients || '').trim(),
      satisfaction_rate: (profileForm.satisfaction_rate || '').trim(),
      avatar_url: (profileForm.avatar_url || '').trim(),
      resume_url: (profileForm.resume_url || '').trim(),
    };

    const sitePatch = {
      working_hours: (siteForm.working_hours || '').trim(),
      timezone: (siteForm.timezone || 'UTC').trim(),
      about_capabilities: cleanCapabilities,
      philosophy_cards: cleanPhilosophy,
    };

    try {
      setIsSaving(true);
      const results = await Promise.allSettled([
        portfolioAPI.updateProfile(profilePatch),
        siteSettingsAPI.upsert(sitePatch),
      ]);
      const failures = results.filter((result) => result.status === 'rejected');

      if (failures.length > 0) {
        const reason = failures[0].status === 'rejected' ? failures[0].reason : null;
        toast.error(reason instanceof Error ? reason.message : 'Part of the About data did not save.');
      } else {
        playSuccess();
        toast.success('About section saved to Supabase.');
        setIsDirty(false);
      }
      await refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to save the About section.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading && !profile) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="shimmer-base shimmer-block h-8 w-64 rounded-lg" />
        <div className="shimmer-base shimmer-block h-12 rounded-2xl" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
          <div className="shimmer-base shimmer-block h-80 rounded-2xl" />
          <div className="shimmer-base shimmer-block h-80 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-4">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-black text-gray-900 dark:text-white sm:text-2xl">
            About Section Control
          </h1>
          <p className="mt-1 max-w-2xl text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
            Edit your identity, story, capabilities, philosophy and studio availability. Every
            change is stored in Supabase.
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

      {/* Panel rail */}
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
                active ? 'text-white' : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white',
              )}
            >
              {active && (
                <motion.span
                  layoutId="about-admin-panel"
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

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Editor */}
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
              {activePanel === 'identity' && (
                <>
                  <div className={cardClass}>
                    <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-gray-900 dark:text-white">
                      <ImageIcon className="h-4 w-4 text-blue-500" /> Avatar & Hero Identity
                    </h2>
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                      <div className="relative mx-auto h-20 w-20 shrink-0 sm:mx-0">
                        {profileForm.avatar_url ? (
                          <img
                            src={profileForm.avatar_url}
                            alt="About avatar preview"
                            className="h-20 w-20 rounded-2xl border border-gray-200 object-cover dark:border-gray-700"
                            onError={(event) => {
                              event.currentTarget.style.display = 'none';
                            }}
                          />
                        ) : (
                          <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-purple-600 text-xl font-black text-white">
                            {avatarInitials}
                          </div>
                        )}
                        {uploadingField === 'avatar' && (
                          <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/60">
                            <Loader2 className="h-5 w-5 animate-spin text-white" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 space-y-2">
                        <input
                          value={profileForm.avatar_url || ''}
                          onChange={(event) => patchProfile({ avatar_url: event.target.value })}
                          placeholder="https://.../avatar.png"
                          aria-label="Avatar URL"
                          className={inputClass}
                        />
                        <p className="text-[9px] leading-4 text-gray-500 dark:text-gray-400">
                          Accepts https:// URLs or site paths such as /assets/profile.png.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => avatarInputRef.current?.click()}
                            disabled={uploadingField !== null}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[10px] font-bold text-white disabled:opacity-50"
                          >
                            <Upload className="h-3 w-3" /> Upload avatar
                          </button>
                          {profileForm.avatar_url && (
                            <button
                              type="button"
                              onClick={() => patchProfile({ avatar_url: '' })}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 px-3 py-1.5 text-[10px] font-bold text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                            >
                              <Trash2 className="h-3 w-3" /> Remove
                            </button>
                          )}
                        </div>
                        <input
                          ref={avatarInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.target.value = '';
                            void handleUpload(file, 'avatar');
                          }}
                        />
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="about-name" className={labelClass}>
                          Display Name
                        </label>
                        <input
                          id="about-name"
                          value={profileForm.name || ''}
                          onChange={(event) => patchProfile({ name: event.target.value })}
                          maxLength={80}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="about-location" className={labelClass}>
                          <MapPin className="mr-1 inline h-3 w-3" /> Location
                        </label>
                        <input
                          id="about-location"
                          value={profileForm.location || ''}
                          onChange={(event) => patchProfile({ location: event.target.value })}
                          placeholder="Lahore, Pakistan"
                          className={inputClass}
                        />
                      </div>
                    </div>

                    <div className="mt-3">
                      <label className={labelClass}>Rotating Titles ({titles.length}/12)</label>
                      <div className="flex flex-wrap gap-1.5 rounded-xl border border-gray-200 bg-gray-50 p-2 dark:border-gray-700 dark:bg-gray-800">
                        {titles.map((title) => (
                          <span
                            key={title}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-500/10 px-2 py-1 text-[10px] font-bold text-blue-600 dark:text-blue-300"
                          >
                            {title}
                            <button
                              type="button"
                              onClick={() =>
                                patchProfile({ titles: titles.filter((item) => item !== title) })
                              }
                              aria-label={`Remove title ${title}`}
                              className="hover:text-red-500"
                            >
                              <Trash2 className="h-2.5 w-2.5" />
                            </button>
                          </span>
                        ))}
                        <div className="flex min-w-[150px] flex-1 items-center gap-1">
                          <input
                            value={titleInput}
                            onChange={(event) => setTitleInput(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                addTitle();
                              }
                            }}
                            placeholder="Add a title…"
                            aria-label="New rotating title"
                            className="min-w-0 flex-1 bg-transparent px-1 py-0.5 text-[11px] text-gray-900 outline-none dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={addTitle}
                            aria-label="Add title"
                            className="rounded-md bg-blue-600 p-1 text-white"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3">
                      <label htmlFor="about-tagline" className={labelClass}>
                        Hero Tagline ({profileForm.tagline?.length ?? 0}/240)
                      </label>
                      <textarea
                        id="about-tagline"
                        rows={2}
                        maxLength={240}
                        value={profileForm.tagline || ''}
                        onChange={(event) => patchProfile({ tagline: event.target.value })}
                        className={cn(inputClass, 'resize-none')}
                      />
                    </div>
                  </div>

                  <div className={cardClass}>
                    <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-gray-900 dark:text-white">
                      <Star className="h-4 w-4 text-amber-500" /> Trust Metrics
                    </h2>
                    <div className="grid grid-cols-2 gap-3">
                      {(
                        [
                          ['projects_completed', 'Projects', '50+'],
                          ['years_experience', 'Years experience', '3+'],
                          ['happy_clients', 'Happy clients', '100+'],
                          ['satisfaction_rate', 'Satisfaction', '99%'],
                        ] as const
                      ).map(([field, label, placeholder]) => (
                        <div key={field}>
                          <label className={labelClass}>{label}</label>
                          <input
                            value={(profileForm[field] as string) || ''}
                            onChange={(event) => patchProfile({ [field]: event.target.value })}
                            placeholder={placeholder}
                            maxLength={20}
                            className={inputClass}
                          />
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 flex items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 dark:border-gray-700 dark:bg-gray-800">
                      <div>
                        <div className="text-xs font-bold text-gray-800 dark:text-white">
                          Available for hire
                        </div>
                        <div className="text-[10px] text-gray-500">
                          Shows the green beacon across the site.
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(profileForm.available_for_hire)}
                        aria-label="Available for hire"
                        onClick={() =>
                          patchProfile({
                            available_for_hire: !profileForm.available_for_hire,
                          })
                        }
                        className={cn(
                          'relative h-6 w-11 shrink-0 rounded-full transition-colors',
                          profileForm.available_for_hire
                            ? 'bg-emerald-500'
                            : 'bg-gray-300 dark:bg-gray-600',
                        )}
                      >
                        <motion.span
                          layout
                          className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow"
                          style={{ left: profileForm.available_for_hire ? 22 : 2 }}
                        />
                      </button>
                    </div>
                  </div>

                  <div className={cardClass}>
                    <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-gray-900 dark:text-white">
                      <FileText className="h-4 w-4 text-purple-500" /> CV / Resume
                    </h2>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        value={profileForm.resume_url || ''}
                        onChange={(event) => patchProfile({ resume_url: event.target.value })}
                        placeholder="https://.../resume.pdf"
                        aria-label="CV URL"
                        className={inputClass}
                      />
                      <button
                        type="button"
                        onClick={() => resumeInputRef.current?.click()}
                        disabled={uploadingField !== null}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-3 py-2 text-[10px] font-bold text-white disabled:opacity-50"
                      >
                        {uploadingField === 'resume' ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Upload className="h-3 w-3" />
                        )}
                        Upload CV
                      </button>
                      <input
                        ref={resumeInputRef}
                        type="file"
                        accept="application/pdf,.doc,.docx"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = '';
                          void handleUpload(file, 'resume');
                        }}
                      />
                    </div>
                    <p className="mt-1 text-[9px] text-gray-500 dark:text-gray-400">
                      Accepts an https:// link or a site path.
                    </p>
                  </div>
                </>
              )}

              {activePanel === 'story' && (
                <div className={cardClass}>
                  <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-gray-900 dark:text-white">
                    <BookOpen className="h-4 w-4 text-blue-500" /> Story & Philosophy Text
                  </h2>
                  <div className="space-y-3">
                    {(
                      [
                        ['bio', 'Profile Bio', 900],
                        ['about_story', 'About Story', 1600],
                        ['about_philosophy', 'About Philosophy', 1200],
                      ] as const
                    ).map(([field, label, max]) => (
                      <div key={field}>
                        <label htmlFor={`about-${field}`} className={labelClass}>
                          {label} ({(profileForm[field]?.length ?? 0)}/{max})
                        </label>
                        <textarea
                          id={`about-${field}`}
                          rows={field === 'bio' ? 3 : 5}
                          maxLength={max}
                          value={profileForm[field] || ''}
                          onChange={(event) => patchProfile({ [field]: event.target.value })}
                          className={cn(inputClass, 'resize-y')}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activePanel === 'capabilities' && (
                <div className={cardClass}>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-1.5 text-sm font-bold text-gray-900 dark:text-white">
                      <Layers className="h-4 w-4 text-cyan-500" /> Capability Matrix
                    </h2>
                    <button
                      type="button"
                      disabled={capabilities.length >= 12}
                      onClick={() =>
                        patchSite({
                          about_capabilities: [
                            ...capabilities,
                            { title: '', subtitle: '', description: '', tags: [] },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[10px] font-bold text-white disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3" /> Add
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {capabilities.map((capability, index) => (
                      <motion.div
                        key={index}
                        layout
                        className="space-y-2 rounded-xl border border-gray-200 bg-gray-50/70 p-3 dark:border-gray-700 dark:bg-gray-800/40"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-[10px] font-black text-blue-600 dark:text-blue-400">
                            {index + 1}
                          </span>
                          <input
                            value={capability.title}
                            onChange={(event) =>
                              patchSite({
                                about_capabilities: capabilities.map((item, itemIndex) =>
                                  itemIndex === index
                                    ? { ...item, title: event.target.value }
                                    : item,
                                ),
                              })
                            }
                            placeholder="Capability title"
                            className={inputClass}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              patchSite({
                                about_capabilities: moveItem(capabilities, index, -1),
                              })
                            }
                            disabled={index === 0}
                            aria-label="Move capability up"
                            className="rounded-md p-1 text-gray-400 hover:text-blue-500 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchSite({
                                about_capabilities: moveItem(capabilities, index, 1),
                              })
                            }
                            disabled={index === capabilities.length - 1}
                            aria-label="Move capability down"
                            className="rounded-md p-1 text-gray-400 hover:text-blue-500 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchSite({
                                about_capabilities: capabilities.filter(
                                  (_, itemIndex) => itemIndex !== index,
                                ),
                              })
                            }
                            aria-label="Delete capability"
                            className="rounded-md p-1 text-gray-400 hover:text-red-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            value={capability.subtitle || ''}
                            onChange={(event) =>
                              patchSite({
                                about_capabilities: capabilities.map((item, itemIndex) =>
                                  itemIndex === index
                                    ? { ...item, subtitle: event.target.value }
                                    : item,
                                ),
                              })
                            }
                            placeholder="Subtitle"
                            className={inputClass}
                          />
                          <input
                            value={(capability.tags || []).join(', ')}
                            onChange={(event) =>
                              patchSite({
                                about_capabilities: capabilities.map((item, itemIndex) =>
                                  itemIndex === index
                                    ? {
                                        ...item,
                                        tags: event.target.value
                                          .split(',')
                                          .map((tag) => tag.trim())
                                          .filter(Boolean),
                                      }
                                    : item,
                                ),
                              })
                            }
                            placeholder="Tags (comma separated)"
                            className={inputClass}
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={capability.description || ''}
                          onChange={(event) =>
                            patchSite({
                              about_capabilities: capabilities.map((item, itemIndex) =>
                                itemIndex === index
                                  ? { ...item, description: event.target.value }
                                  : item,
                              ),
                            })
                          }
                          placeholder="Short description"
                          className={cn(inputClass, 'resize-none')}
                        />
                      </motion.div>
                    ))}
                    {capabilities.length === 0 && (
                      <p className="py-6 text-center text-[11px] text-gray-400">
                        No capabilities yet. The public About section falls back to your services
                        or skills.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {activePanel === 'philosophy' && (
                <div className={cardClass}>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-1.5 text-sm font-bold text-gray-900 dark:text-white">
                      <Sparkles className="h-4 w-4 text-purple-500" /> Philosophy Cards
                    </h2>
                    <button
                      type="button"
                      disabled={philosophyCards.length >= 8}
                      onClick={() =>
                        patchSite({
                          philosophy_cards: [
                            ...philosophyCards,
                            {
                              number: String(philosophyCards.length + 1).padStart(2, '0'),
                              title: '',
                              description: '',
                            },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-2.5 py-1.5 text-[10px] font-bold text-white disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3" /> Add
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {philosophyCards.map((card, index) => (
                      <motion.div
                        key={index}
                        layout
                        className="space-y-2 rounded-xl border border-gray-200 bg-gray-50/70 p-3 dark:border-gray-700 dark:bg-gray-800/40"
                      >
                        <div className="flex items-center gap-1.5">
                          <input
                            value={card.number}
                            onChange={(event) =>
                              patchSite({
                                philosophy_cards: philosophyCards.map((item, itemIndex) =>
                                  itemIndex === index
                                    ? { ...item, number: event.target.value }
                                    : item,
                                ),
                              })
                            }
                            placeholder="01"
                            aria-label="Card number"
                            className={cn(inputClass, 'w-16 text-center')}
                          />
                          <input
                            value={card.title}
                            onChange={(event) =>
                              patchSite({
                                philosophy_cards: philosophyCards.map((item, itemIndex) =>
                                  itemIndex === index
                                    ? { ...item, title: event.target.value }
                                    : item,
                                ),
                              })
                            }
                            placeholder="Principle title"
                            className={inputClass}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              patchSite({
                                philosophy_cards: moveItem(philosophyCards, index, -1),
                              })
                            }
                            disabled={index === 0}
                            aria-label="Move philosophy card up"
                            className="rounded-md p-1 text-gray-400 hover:text-purple-500 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchSite({
                                philosophy_cards: moveItem(philosophyCards, index, 1),
                              })
                            }
                            disabled={index === philosophyCards.length - 1}
                            aria-label="Move philosophy card down"
                            className="rounded-md p-1 text-gray-400 hover:text-purple-500 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchSite({
                                philosophy_cards: philosophyCards.filter(
                                  (_, itemIndex) => itemIndex !== index,
                                ),
                              })
                            }
                            aria-label="Delete philosophy card"
                            className="rounded-md p-1 text-gray-400 hover:text-red-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={card.description}
                          onChange={(event) =>
                            patchSite({
                              philosophy_cards: philosophyCards.map((item, itemIndex) =>
                                itemIndex === index
                                  ? { ...item, description: event.target.value }
                                  : item,
                              ),
                            })
                          }
                          placeholder="What this principle means in practice"
                          className={cn(inputClass, 'resize-none')}
                        />
                      </motion.div>
                    ))}
                    {philosophyCards.length === 0 && (
                      <p className="py-6 text-center text-[11px] text-gray-400">
                        No philosophy cards yet. Add up to eight principles.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {activePanel === 'studio' && (
                <div className={cardClass}>
                  <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-gray-900 dark:text-white">
                    <Clock className="h-4 w-4 text-emerald-500" /> Studio Availability
                  </h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="about-hours" className={labelClass}>
                        Working Hours
                      </label>
                      <input
                        id="about-hours"
                        value={siteForm.working_hours || ''}
                        onChange={(event) => patchSite({ working_hours: event.target.value })}
                        placeholder="Mon - Fri, 9:00 AM - 6:00 PM"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="about-timezone" className={labelClass}>
                        <Globe className="mr-1 inline h-3 w-3" /> Timezone
                      </label>
                      <input
                        id="about-timezone"
                        value={siteForm.timezone || ''}
                        onChange={(event) => patchSite({ timezone: event.target.value })}
                        placeholder="PKT (UTC+5)"
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {['PKT (UTC+5)', 'UTC', 'EST (UTC-5)', 'CET (UTC+1)'].map((zone) => (
                      <button
                        key={zone}
                        type="button"
                        onClick={() => patchSite({ timezone: zone })}
                        className="rounded-lg border border-gray-200 bg-gray-50 px-2 py-1 text-[10px] font-bold text-gray-500 hover:border-emerald-400 hover:text-emerald-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400"
                      >
                        {zone}
                      </button>
                    ))}
                  </div>
                  <p className="mt-3 text-[10px] leading-4 text-gray-500 dark:text-gray-400">
                    These values appear in the About card, footer clocks and contact section.
                  </p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {/* Save bar */}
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
                  hydrate();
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
                {isSaving ? 'Saving…' : 'Save About Section'}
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
                  About preview
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[8px] font-bold text-emerald-400">
                  <span className="h-1 w-1 rounded-full bg-emerald-400" /> live
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                {profileForm.avatar_url ? (
                  <img
                    src={profileForm.avatar_url}
                    alt=""
                    className="h-10 w-10 rounded-xl border border-white/20 object-cover"
                    onError={(event) => {
                      event.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-500 to-purple-500 text-xs font-black">
                    {avatarInitials}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="truncate text-sm font-black">
                    {profileForm.name || 'Your Name'}
                  </div>
                  <div className="truncate text-[10px] text-blue-200">
                    {titles[0] || 'Your primary title'}
                  </div>
                </div>
                <span
                  className={cn(
                    'ml-auto h-2 w-2 shrink-0 rounded-full',
                    profileForm.available_for_hire ? 'bg-emerald-400' : 'bg-amber-400',
                  )}
                  title={profileForm.available_for_hire ? 'Available' : 'Booked'}
                />
              </div>

              <p className="line-clamp-3 text-[10px] leading-4 text-gray-400">
                {profileForm.about_story ||
                  profileForm.bio ||
                  profileForm.tagline ||
                  'Your story preview appears here.'}
              </p>

              <div className="flex flex-wrap gap-1">
                {capabilities.slice(0, 5).map((capability, index) => (
                  <span
                    key={`${capability.title}-${index}`}
                    className="rounded-md border border-blue-500/20 bg-blue-500/10 px-1.5 py-0.5 text-[8px] font-bold text-blue-300"
                  >
                    {capability.title || 'Untitled'}
                  </span>
                ))}
                {capabilities.length === 0 && (
                  <span className="text-[9px] text-gray-500">No capabilities yet</span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {[
                  ['Projects', profileForm.projects_completed],
                  ['Years', profileForm.years_experience],
                  ['Clients', profileForm.happy_clients],
                  ['Satisfaction', profileForm.satisfaction_rate],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-lg border border-white/5 bg-white/5 px-2 py-1.5 text-center"
                  >
                    <div className="text-[11px] font-black text-cyan-300">{value || '—'}</div>
                    <div className="text-[7px] font-bold uppercase tracking-wider text-gray-500">
                      {label}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between border-t border-white/10 pt-2 text-[8px] text-gray-500">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-2.5 w-2.5" /> {profileForm.location || 'Remote'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-2.5 w-2.5" /> {philosophyCards.length} principles
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-3.5 dark:border-gray-800 dark:bg-gray-900">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-900 dark:text-white">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Backend connected
            </div>
            <p className="mt-1 text-[10px] leading-4 text-gray-500 dark:text-gray-400">
              Writes go to <span className="font-mono">profile</span> and{' '}
              <span className="font-mono">site_settings</span> through Supabase RLS. Only an owner
              session can save.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default AboutManager;
