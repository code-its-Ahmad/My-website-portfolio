import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Edit2,
  Trash2,
  X,
  Search,
  Copy,
  ArrowUp,
  ArrowDown,
  CheckSquare,
  Wand2,
  ChevronDown,
  Check,
} from 'lucide-react';
import { experienceAPI, Experience } from '../../api/services';
import { usePortfolio } from '../../context/PortfolioContext';
import { useSound } from '../../context/SoundContext';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { lockScroll, unlockScroll } from '../../lib/scrollLock';
import { cn } from '../../lib/utils';
import toast from 'react-hot-toast';

// ============================================================================
// MILESTONE ICON SYSTEM
// ============================================================================

type MilestoneIconGroup =
  | 'Work'
  | 'Tech'
  | 'AI/Data'
  | 'Cloud'
  | 'Education'
  | 'Design'
  | 'Symbols';

interface MilestoneIconOption {
  emoji: string;
  label: string;
  group: MilestoneIconGroup;
  keywords: string[];
}

const MILESTONE_ICONS: MilestoneIconOption[] = [
  { emoji: '💼', label: 'Work', group: 'Work', keywords: ['work', 'job', 'role'] },
  { emoji: '🚀', label: 'Lead / Startup', group: 'Work', keywords: ['lead', 'startup', 'founder', 'senior'] },
  { emoji: '🏢', label: 'Company', group: 'Work', keywords: ['company', 'organization', 'agency'] },
  { emoji: '🤝', label: 'Client / Contract', group: 'Work', keywords: ['client', 'freelance', 'contract'] },
  { emoji: '📈', label: 'Growth', group: 'Work', keywords: ['growth', 'promotion', 'scale'] },
  { emoji: '🌍', label: 'Remote', group: 'Work', keywords: ['remote', 'global', 'worldwide'] },
  { emoji: '💻', label: 'Developer', group: 'Tech', keywords: ['developer', 'engineer', 'software', 'web'] },
  { emoji: '📱', label: 'Mobile', group: 'Tech', keywords: ['mobile', 'flutter', 'android', 'ios'] },
  { emoji: '🧪', label: 'QA / Testing', group: 'Tech', keywords: ['qa', 'quality', 'test', 'automation', 'playwright', 'cypress', 'appium'] },
  { emoji: '⚛️', label: 'React', group: 'Tech', keywords: ['react', 'next'] },
  { emoji: '🐍', label: 'Python', group: 'Tech', keywords: ['python', 'fastapi', 'django', 'flask'] },
  { emoji: '🟢', label: 'Node.js', group: 'Tech', keywords: ['node', 'express'] },
  { emoji: '🗄️', label: 'Database', group: 'Tech', keywords: ['database', 'postgres', 'mongo', 'redis', 'sql'] },
  { emoji: '⚙️', label: 'Backend', group: 'Tech', keywords: ['backend', 'api', 'server'] },
  { emoji: '🖥️', label: 'Frontend', group: 'Tech', keywords: ['frontend', 'interface', 'ui'] },
  { emoji: '🤖', label: 'AI / ML', group: 'AI/Data', keywords: ['ai', 'ml', 'machine learning', 'llm', 'agent'] },
  { emoji: '🧠', label: 'Research', group: 'AI/Data', keywords: ['research', 'science', 'neural'] },
  { emoji: '👁️', label: 'Computer Vision', group: 'AI/Data', keywords: ['vision', 'opencv', 'image'] },
  { emoji: '📊', label: 'Data / Analytics', group: 'AI/Data', keywords: ['data', 'analytics', 'dashboard'] },
  { emoji: '✨', label: 'Generative AI', group: 'AI/Data', keywords: ['genai', 'generative', 'prompt'] },
  { emoji: '☁️', label: 'Cloud', group: 'Cloud', keywords: ['cloud', 'aws', 'azure', 'gcp'] },
  { emoji: '🐳', label: 'Docker / DevOps', group: 'Cloud', keywords: ['docker', 'devops', 'kubernetes', 'ci/cd'] },
  { emoji: '☸️', label: 'Kubernetes', group: 'Cloud', keywords: ['kubernetes', 'k8s'] },
  { emoji: '🔐', label: 'Security', group: 'Cloud', keywords: ['security', 'auth', 'pentest'] },
  { emoji: '🐧', label: 'Linux', group: 'Cloud', keywords: ['linux', 'ubuntu', 'bash'] },
  { emoji: '🔥', label: 'Firebase', group: 'Cloud', keywords: ['firebase', 'firestore'] },
  { emoji: '🟩', label: 'Supabase', group: 'Cloud', keywords: ['supabase', 'postgrest'] },
  { emoji: '🎓', label: 'Graduation', group: 'Education', keywords: ['degree', 'graduat', 'bachelor', 'master'] },
  { emoji: '🏫', label: 'University', group: 'Education', keywords: ['university', 'college', 'school', 'institute'] },
  { emoji: '📚', label: 'Course', group: 'Education', keywords: ['course', 'bootcamp', 'training'] },
  { emoji: '🏆', label: 'Award', group: 'Education', keywords: ['award', 'honor', 'distinction'] },
  { emoji: '🧑‍🏫', label: 'Teaching', group: 'Education', keywords: ['teacher', 'mentor', 'instructor'] },
  { emoji: '📝', label: 'Certification', group: 'Education', keywords: ['certification', 'exam', 'certificate'] },
  { emoji: '🎨', label: 'Design', group: 'Design', keywords: ['design', 'ui', 'ux', 'figma'] },
  { emoji: '🎬', label: 'Animation', group: 'Design', keywords: ['animation', 'motion', 'video'] },
  { emoji: '📷', label: 'Media', group: 'Design', keywords: ['image', 'video', 'camera'] },
  { emoji: '✍️', label: 'Writing', group: 'Design', keywords: ['writing', 'content', 'docs'] },
  { emoji: '⚡', label: 'Fast Delivery', group: 'Symbols', keywords: ['fast', 'sprint'] },
  { emoji: '🌟', label: 'Featured', group: 'Symbols', keywords: ['featured', 'top'] },
  { emoji: '💡', label: 'Innovation', group: 'Symbols', keywords: ['idea', 'innovation'] },
  { emoji: '🌱', label: 'Intern / Junior', group: 'Symbols', keywords: ['intern', 'junior', 'trainee'] },
  { emoji: '💎', label: 'Premium', group: 'Symbols', keywords: ['premium', 'quality'] },
  { emoji: '✅', label: 'Completed', group: 'Symbols', keywords: ['complete', 'done'] },
  { emoji: '🧩', label: 'Integration', group: 'Symbols', keywords: ['integration', 'system'] },
];

const MILESTONE_ICON_GROUPS: MilestoneIconGroup[] = [
  'Work',
  'Tech',
  'AI/Data',
  'Cloud',
  'Education',
  'Design',
  'Symbols',
];

/** Ordered by specificity: QA before generic engineering, vision before AI. */
const SMART_ICON_RULES: { pattern: RegExp; emoji: string; label: string }[] = [
  { pattern: /qa|quality|test autom|playwright|cypress|appium|selenium|pytest|jest/i, emoji: '🧪', label: 'QA Automation' },
  { pattern: /computer vision|opencv|vision/i, emoji: '👁️', label: 'Computer Vision' },
  { pattern: /ai|ml|machine learning|deep learning|llm|agent|chatbot/i, emoji: '🤖', label: 'AI / ML' },
  { pattern: /mobile|flutter|android|ios|react native/i, emoji: '📱', label: 'Mobile' },
  { pattern: /cloud|aws|azure|gcp|devops|docker|kubernetes/i, emoji: '☁️', label: 'Cloud / DevOps' },
  { pattern: /data|analytics|dashboard/i, emoji: '📊', label: 'Data / Analytics' },
  { pattern: /security|auth|pentest/i, emoji: '🔐', label: 'Security' },
  { pattern: /react|next\.?js|frontend|web/i, emoji: '⚛️', label: 'React / Web' },
  { pattern: /python|fastapi|django|flask/i, emoji: '🐍', label: 'Python' },
  { pattern: /node|express|backend|api/i, emoji: '🟢', label: 'Node / Backend' },
  { pattern: /database|postgres|mongo|redis|sql/i, emoji: '🗄️', label: 'Database' },
  { pattern: /design|ui|ux|figma/i, emoji: '🎨', label: 'Design' },
  { pattern: /lead|senior|manager|architect|founder|head/i, emoji: '🚀', label: 'Leadership' },
  { pattern: /intern|junior|trainee/i, emoji: '🌱', label: 'Intern / Junior' },
  { pattern: /degree|bachelor|master|graduat|university|college|school|education/i, emoji: '🎓', label: 'Education' },
  { pattern: /developer|engineer|software|full stack/i, emoji: '💻', label: 'Engineering' },
];

const resolveMilestoneIcon = (
  type: 'work' | 'education' | undefined,
  title: string,
  company: string,
): { emoji: string; label: string; reason: string } => {
  const haystack = `${title || ''} ${company || ''}`.trim();
  if (haystack) {
    for (const rule of SMART_ICON_RULES) {
      if (rule.pattern.test(haystack)) {
        return { emoji: rule.emoji, label: rule.label, reason: `Matched “${haystack}”` };
      }
    }
  }
  return type === 'education'
    ? { emoji: '🎓', label: 'Education', reason: 'Education milestone' }
    : { emoji: '💼', label: 'Work', reason: 'Work milestone' };
};

/** Quick-add technology chips inferred from the milestone title. */
const TECH_SUGGESTIONS: { pattern: RegExp; techs: string[] }[] = [
  {
    pattern: /qa|quality|test|automation/i,
    techs: ['Playwright', 'Cypress', 'Selenium', 'Appium', 'Pytest', 'Postman', 'k6', 'GitHub Actions'],
  },
  { pattern: /mobile|flutter|android|ios/i, techs: ['Flutter', 'Dart', 'Firebase', 'Appium'] },
  { pattern: /ai|ml|data|vision/i, techs: ['Python', 'TensorFlow', 'PyTorch', 'FastAPI', 'Pandas'] },
  { pattern: /front|react|web/i, techs: ['React', 'TypeScript', 'Tailwind CSS', 'Vite'] },
  { pattern: /back|node|api/i, techs: ['Node.js', 'Express', 'PostgreSQL', 'Redis'] },
  { pattern: /cloud|devops/i, techs: ['Docker', 'AWS', 'GitHub Actions', 'Kubernetes'] },
];

const ExperienceManager: React.FC = () => {
  const { experiences, refetch } = usePortfolio();
  const { playClick, playHover, playSuccess } = useSound();
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'work' | 'education'>('all');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExp, setEditingExp] = useState<Experience | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [formData, setFormData] = useState<Partial<Experience>>({
    type: 'work',
    title: '',
    company_or_school: '',
    location: '',
    period: '',
    description: '',
    achievements: [],
    technologies: [],
    icon: '💻',
    order_index: 0,
  });

  const [achievementInput, setAchievementInput] = useState('');
  const [techInput, setTechInput] = useState('');

  // Icon picker state
  const [iconTouched, setIconTouched] = useState(false);
  const [isIconPickerOpen, setIsIconPickerOpen] = useState(false);
  const [iconQuery, setIconQuery] = useState('');
  const [iconGroup, setIconGroup] = useState<'All' | MilestoneIconGroup>('All');
  const [recentlySavedId, setRecentlySavedId] = useState<number | null>(null);

  const smartIcon = useMemo(
    () =>
      resolveMilestoneIcon(
        formData.type,
        formData.title || '',
        formData.company_or_school || '',
      ),
    [formData.type, formData.title, formData.company_or_school],
  );

  const filteredIconOptions = useMemo(() => {
    const query = iconQuery.trim().toLowerCase();
    return MILESTONE_ICONS.filter((option) => {
      const matchesGroup = iconGroup === 'All' || option.group === iconGroup;
      const matchesQuery =
        !query ||
        option.label.toLowerCase().includes(query) ||
        option.group.toLowerCase().includes(query) ||
        option.keywords.some((keyword) => keyword.includes(query));
      return matchesGroup && matchesQuery;
    });
  }, [iconGroup, iconQuery]);

  const suggestedTechs = useMemo(() => {
    const text = `${formData.title || ''} ${formData.company_or_school || ''}`;
    const match = TECH_SUGGESTIONS.find((entry) => entry.pattern.test(text));
    return (match?.techs ?? []).filter((tech) => !(formData.technologies || []).includes(tech));
  }, [formData.title, formData.company_or_school, formData.technologies]);

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    setIsIconPickerOpen(false);
    setIconQuery('');
    setIconGroup('All');
  }, []);

  const modalRef = useFocusTrap<HTMLDivElement>(isModalOpen, {
    onEscape: closeModal,
    initialFocus: '[data-exp-autofocus]',
  });

  useEffect(() => {
    if (!isModalOpen) return;
    lockScroll('experience-manager-modal');
    return () => unlockScroll('experience-manager-modal');
  }, [isModalOpen]);

  // Keep the emoji in sync with the title/company until the admin picks one.
  useEffect(() => {
    if (!isModalOpen || iconTouched) return;
    setFormData((previous) => {
      const nextIcon = resolveMilestoneIcon(
        previous.type,
        previous.title || '',
        previous.company_or_school || '',
      ).emoji;
      return previous.icon === nextIcon ? previous : { ...previous, icon: nextIcon };
    });
  }, [isModalOpen, iconTouched, formData.type, formData.title, formData.company_or_school]);

  useEffect(() => {
    if (recentlySavedId == null) return;
    const timer = window.setTimeout(() => setRecentlySavedId(null), 4500);
    return () => window.clearTimeout(timer);
  }, [recentlySavedId]);

  const handleOpenCreate = () => {
    playClick();
    setEditingExp(null);
    setIconTouched(false);
    setIsIconPickerOpen(false);
    setIconQuery('');
    setIconGroup('All');
    setFormData({
      type: 'work',
      title: '',
      company_or_school: '',
      location: '',
      period: '',
      description: '',
      achievements: [],
      technologies: [],
      icon: resolveMilestoneIcon('work', '', '').emoji,
      order_index: experiences.reduce((max, item) => Math.max(max, item.order_index || 0), 0) + 1,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (exp: Experience) => {
    playClick();
    setEditingExp(exp);
    // Never silently overwrite an icon the owner chose earlier.
    setIconTouched(Boolean(exp.icon));
    setIsIconPickerOpen(false);
    setIconQuery('');
    setIconGroup('All');
    setFormData({
      ...exp,
      achievements: exp.achievements || [],
      technologies: exp.technologies || [],
      icon:
        exp.icon ||
        resolveMilestoneIcon(exp.type, exp.title || '', exp.company_or_school || '').emoji,
    });
    setIsModalOpen(true);
  };

  const handleSelectIcon = useCallback(
    (emoji: string) => {
      playClick();
      setIconTouched(true);
      setFormData((previous) => ({ ...previous, icon: emoji }));
    },
    [playClick],
  );

  const handleApplySmartIcon = useCallback(() => {
    playClick();
    setIconTouched(false);
    setFormData((previous) => ({ ...previous, icon: smartIcon.emoji }));
  }, [playClick, smartIcon.emoji]);

  const addTechnology = useCallback((tech: string) => {
    const clean = tech.trim();
    if (!clean) return;
    setFormData((previous) => {
      const current = previous.technologies || [];
      if (current.includes(clean) || current.length >= 24) return previous;
      return { ...previous, technologies: [...current, clean] };
    });
  }, []);

  const handleDuplicate = async (exp: Experience) => {
    playClick();
    try {
      const { id: _id, ...rest } = exp;
      await experienceAPI.create({
        ...rest,
        title: `${exp.title} (Copy)`,
        order_index: experiences.length + 1,
      });
      toast.success('Milestone duplicated.');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to duplicate milestone.');
    }
  };

  const handleMove = async (globalIndex: number, direction: -1 | 1) => {
    const ordered = [...experiences];
    const targetIdx = globalIndex + direction;
    if (targetIdx < 0 || targetIdx >= ordered.length) return;
    playClick();
    const [moved] = ordered.splice(globalIndex, 1);
    ordered.splice(targetIdx, 0, moved);
    try {
      await experienceAPI.reorder(ordered.map((e) => e.id));
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reorder milestones.');
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected milestone(s)?`)) return;
    try {
      playClick();
      await experienceAPI.bulkDelete(selectedIds);
      setSelectedIds([]);
      toast.success('Selected milestones deleted.');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete selected items.');
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleAddAchievement = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' || !achievementInput.trim()) return;
    e.preventDefault();
    const value = achievementInput.trim();
    const current = formData.achievements || [];
    if (current.includes(value)) {
      toast.error('That achievement is already added.');
      return;
    }
    if (current.length >= 12) {
      toast.error('Up to 12 achievements per milestone.');
      return;
    }
    setFormData((prev) => ({
      ...prev,
      achievements: [...(prev.achievements || []), value],
    }));
    setAchievementInput('');
  };

  const handleRemoveAchievement = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      achievements: prev.achievements?.filter((_, i) => i !== index) || [],
    }));
  };

  const handleAddTech = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' || !techInput.trim()) return;
    e.preventDefault();
    if ((formData.technologies || []).length >= 24) {
      toast.error('Up to 24 technologies per milestone.');
      return;
    }
    addTechnology(techInput);
    setTechInput('');
  };

  const handleRemoveTech = (tech: string) => {
    setFormData((prev) => ({
      ...prev,
      technologies: prev.technologies?.filter((t) => t !== tech) || [],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const title = (formData.title || '').trim();
    const company = (formData.company_or_school || '').trim();
    const period = (formData.period || '').trim();
    const description = (formData.description || '').trim();

    if (!title || !company || !period || !description) {
      toast.error('Title, company/school, period and description are required.');
      return;
    }

    const payload: Partial<Experience> = {
      ...formData,
      title,
      company_or_school: company,
      period,
      description,
      location: (formData.location || '').trim(),
      icon: (formData.icon || '').trim() || smartIcon.emoji,
      achievements: (formData.achievements || []).map((item) => item.trim()).filter(Boolean),
      technologies: Array.from(
        new Set((formData.technologies || []).map((item) => item.trim()).filter(Boolean)),
      ),
    };

    try {
      setIsSaving(true);
      let savedId: number;
      if (editingExp) {
        const updated = await experienceAPI.update(editingExp.id, payload);
        savedId = updated.id;
        toast.success('Milestone updated successfully!');
      } else {
        const created = await experienceAPI.create(payload);
        savedId = created.id;
        toast.success('Milestone added successfully!');
      }
      playSuccess();
      closeModal();
      setTypeFilter('all');
      setSearchQuery('');
      setRecentlySavedId(savedId);
      await refetch();
      window.setTimeout(() => {
        document
          .getElementById(`admin-experience-${savedId}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 180);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save experience.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number, title: string) => {
    playClick();
    if (!window.confirm(`Delete "${title}"?`)) return;

    try {
      await experienceAPI.delete(id);
      setSelectedIds((prev) => prev.filter((eid) => eid !== id));
      toast.success('Experience item deleted.');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete item.');
    }
  };

  const filteredExperiences = experiences.filter((exp) => {
    const matchType = typeFilter === 'all' || exp.type === typeFilter;
    const q = searchQuery.toLowerCase();
    const matchSearch =
      !q ||
      (exp.title || '').toLowerCase().includes(q) ||
      (exp.company_or_school || '').toLowerCase().includes(q) ||
      (exp.description || '').toLowerCase().includes(q) ||
      (exp.location || '').toLowerCase().includes(q) ||
      exp.technologies?.some((tech) => tech.toLowerCase().includes(q)) ||
      exp.achievements?.some((achievement) => achievement.toLowerCase().includes(q));
    return matchType && matchSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">Experience & Career Milestones</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Manage your employment history, client engineering roles, and academic milestones.
          </p>
        </div>

        <button
          aria-label="Add new experience"
          onClick={handleOpenCreate}
          onMouseEnter={playHover}
          className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-sm shadow-md shadow-blue-500/20 transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Milestone</span>
        </button>
      </div>

      {/* Filter & Bulk Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search role, company, or stack..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'work', 'education'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                typeFilter === t
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'
              }`}
            >
              {t}
            </button>
          ))}
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={handleBulkDelete}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete ({selectedIds.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Experience List */}
      <div className="space-y-4">
        {filteredExperiences.map((exp) => {
          const globalIndex = experiences.findIndex((e) => e.id === exp.id);
          const isSelected = selectedIds.includes(exp.id);
          return (
          <div
            key={exp.id}
            id={`admin-experience-${exp.id}`}
            className={`flex flex-col justify-between gap-6 rounded-2xl border bg-white p-6 transition-all dark:bg-gray-900 md:flex-row md:items-start ${
              recentlySavedId === exp.id
                ? 'border-emerald-500 shadow-lg shadow-emerald-500/10 ring-2 ring-emerald-500/25'
                : isSelected
                  ? 'border-blue-500 shadow-md ring-2 ring-blue-500/20'
                  : 'border-gray-200 shadow-sm hover:shadow-lg dark:border-gray-800'
            }`}
          >
            <div className="flex items-start space-x-4">
              <button
                type="button"
                aria-label={`Select ${exp.title}`}
                onClick={() => toggleSelect(exp.id)}
                className={`mt-1 p-1 rounded-md border transition-colors shrink-0 ${
                  isSelected
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'border-gray-300 dark:border-gray-700 text-transparent hover:border-blue-400'
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5" />
              </button>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-500/10 text-xl text-blue-600 dark:text-blue-400">
                {exp.icon ||
                  resolveMilestoneIcon(exp.type, exp.title || '', exp.company_or_school || '').emoji}
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">
                    {exp.title || 'Untitled milestone'}
                  </h3>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      exp.type === 'education'
                        ? 'bg-purple-100 text-purple-600 dark:bg-purple-900/50 dark:text-purple-400'
                        : 'bg-blue-100 text-blue-600 dark:bg-blue-900/50 dark:text-blue-400'
                    }`}
                  >
                    {(exp.type || 'work').toUpperCase()}
                  </span>
                  {recentlySavedId === exp.id && (
                    <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                      Just saved
                    </span>
                  )}
                  <div className="flex items-center gap-1 ml-1">
                    <button
                      type="button"
                      disabled={globalIndex <= 0}
                      onClick={() => handleMove(globalIndex, -1)}
                      className="p-1 rounded text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-30"
                      title="Move earlier"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={globalIndex === -1 || globalIndex >= experiences.length - 1}
                      onClick={() => handleMove(globalIndex, 1)}
                      className="p-1 rounded text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-30"
                      title="Move later"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(exp)}
                      className="p-1 rounded text-gray-400 hover:text-indigo-500"
                      title="Duplicate milestone"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                  {exp.company_or_school}{exp.location ? ` • ${exp.location}` : ''}
                </div>

                <div className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                  {exp.period}
                </div>

                <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed max-w-2xl">
                  {exp.description}
                </p>

                {/* Achievements */}
                {exp.achievements?.length > 0 && (
                  <ul className="list-disc list-inside space-y-1 text-xs text-gray-600 dark:text-gray-400 pt-1">
                    {exp.achievements.map((ach, i) => (
                      <li key={i}>{ach}</li>
                    ))}
                  </ul>
                )}

                {/* Technologies */}
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {exp.technologies?.map((tech) => (
                    <span
                      key={tech}
                      className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center space-x-2 shrink-0 self-end md:self-start">
              <button
                aria-label="Edit experience"
                onClick={() => handleOpenEdit(exp)}
                className="p-2 rounded-xl text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors"
              >
                <Edit2 className="w-4 h-4" />
              </button>
              <button
                aria-label="Delete experience"
                onClick={() => handleDelete(exp.id, exp.title)}
                className="p-2 rounded-xl text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
          );
        })}
        {filteredExperiences.length === 0 && (
          <div className="py-12 text-center rounded-2xl bg-white dark:bg-gray-900 border border-dashed border-gray-200 dark:border-gray-800 text-sm text-gray-400">
            No experience entries match your filter. Click &quot;Add Milestone&quot; to add one.
          </div>
        )}
      </div>

      {/* Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              className="fixed inset-0 bg-black/60 backdrop-blur-md"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeModal}
            />

            <motion.div
              ref={modalRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="experience-modal-title"
              className="relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col space-y-5 rounded-3xl border border-gray-200 bg-white p-5 shadow-2xl dark:border-gray-800 dark:bg-gray-900 sm:p-6"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
            >
              <div className="flex items-center justify-between border-b border-gray-100 pb-3 dark:border-gray-800">
                <div>
                  <h3
                    id="experience-modal-title"
                    className="text-base font-bold text-gray-900 dark:text-white"
                  >
                    {editingExp ? 'Edit Milestone' : 'Add New Milestone'}
                  </h3>
                  <p className="text-[11px] text-gray-400">
                    The icon follows the role automatically, or choose your own.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close milestone dialog"
                  className="rounded-full p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto space-y-4 custom-scrollbar pr-1">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="experience-type"
                      className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300"
                    >
                      Milestone Type *
                    </label>
                    <select
                      id="experience-type"
                      value={formData.type}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          type: e.target.value as 'work' | 'education',
                        })
                      }
                      className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                    >
                      <option value="work">Work Experience</option>
                      <option value="education">Education</option>
                    </select>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                        Emoji Icon
                      </span>
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wide',
                          iconTouched
                            ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400'
                            : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
                        )}
                      >
                        {iconTouched ? 'Custom' : 'Smart auto'}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-expanded={isIconPickerOpen}
                      aria-controls="milestone-icon-picker"
                      onClick={() => {
                        playClick();
                        setIsIconPickerOpen((open) => !open);
                      }}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-xl border p-2 text-left transition-all',
                        isIconPickerOpen
                          ? 'border-blue-500 bg-blue-50/60 ring-2 ring-blue-500/20 dark:bg-blue-950/40'
                          : 'border-gray-200 bg-gray-50 hover:border-blue-400/60 dark:border-gray-700 dark:bg-gray-800',
                      )}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-lg shadow-sm dark:border-gray-700 dark:bg-gray-900">
                        {formData.icon || smartIcon.emoji}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold text-gray-900 dark:text-white">
                          {iconTouched ? 'Selected icon' : 'Automatic icon'}
                        </span>
                        <span className="block truncate text-[10px] text-gray-400">
                          {iconTouched ? 'Chosen manually' : smartIcon.reason}
                        </span>
                      </span>
                      <ChevronDown
                        className={cn(
                          'h-4 w-4 shrink-0 text-gray-400 transition-transform',
                          isIconPickerOpen && 'rotate-180',
                        )}
                      />
                    </button>
                  </div>
                </div>

                <AnimatePresence initial={false}>
                  {isIconPickerOpen && (
                    <motion.div
                      id="milestone-icon-picker"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22 }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-3 rounded-2xl border border-gray-200 bg-gray-50/80 p-3 dark:border-gray-700 dark:bg-gray-800/50">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleApplySmartIcon}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[10px] font-bold text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-300"
                          >
                            <Wand2 className="h-3 w-3" />
                            Smart match: {smartIcon.emoji} {smartIcon.label}
                            {!iconTouched && <Check className="h-3 w-3" />}
                          </button>
                          <input
                            value={formData.icon || ''}
                            onChange={(event) => {
                              setIconTouched(true);
                              setFormData({
                                ...formData,
                                icon: event.target.value.slice(0, 12),
                              });
                            }}
                            maxLength={12}
                            aria-label="Custom emoji"
                            placeholder="Custom emoji"
                            className="w-28 rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-center text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                          />
                        </div>

                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                          <input
                            value={iconQuery}
                            onChange={(event) => setIconQuery(event.target.value)}
                            placeholder="Search icons..."
                            aria-label="Search milestone icons"
                            className="w-full rounded-xl border border-gray-200 bg-white py-2 pl-9 pr-3 text-xs text-gray-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                          />
                        </div>

                        <div className="no-scrollbar flex gap-1 overflow-x-auto pb-0.5">
                          {(['All', ...MILESTONE_ICON_GROUPS] as const).map((group) => (
                            <button
                              key={group}
                              type="button"
                              onClick={() => setIconGroup(group)}
                              className={cn(
                                'shrink-0 rounded-lg px-2 py-1 text-[9px] font-bold uppercase tracking-wide transition-colors',
                                iconGroup === group
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-white text-gray-500 hover:text-blue-600 dark:bg-gray-900 dark:text-gray-400',
                              )}
                            >
                              {group}
                            </button>
                          ))}
                        </div>

                        <div className="custom-scrollbar grid max-h-40 grid-cols-8 gap-1 overflow-y-auto pr-0.5 sm:grid-cols-10">
                          {filteredIconOptions.map((option) => (
                            <button
                              key={`${option.emoji}-${option.label}`}
                              type="button"
                              onClick={() => handleSelectIcon(option.emoji)}
                              aria-label={option.label}
                              aria-pressed={formData.icon === option.emoji}
                              title={`${option.label} · ${option.group}`}
                              className={cn(
                                'relative flex aspect-square items-center justify-center rounded-lg border text-lg transition-all hover:scale-105',
                                formData.icon === option.emoji
                                  ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-500/30 dark:bg-blue-950/50'
                                  : 'border-gray-200 bg-white hover:border-blue-300 dark:border-gray-700 dark:bg-gray-900',
                              )}
                            >
                              {option.emoji}
                            </button>
                          ))}
                          {filteredIconOptions.length === 0 && (
                            <p className="col-span-full py-4 text-center text-[11px] text-gray-400">
                              No icons match “{iconQuery}”.
                            </p>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Live preview */}
                <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40">
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
                    <span>Live preview</span>
                    <span>{formData.icon || smartIcon.emoji} saved</span>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gray-200 bg-white text-xl shadow-sm dark:border-gray-700 dark:bg-gray-900">
                      {formData.icon || smartIcon.emoji}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-gray-900 dark:text-white">
                        {formData.title || 'New milestone'}
                      </div>
                      <div className="truncate text-[11px] text-gray-400">
                        {formData.company_or_school || 'Company / University'} ·{' '}
                        {formData.period || 'Period'}
                      </div>
                    </div>
                    <span
                      className={cn(
                        'ml-auto shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold',
                        formData.type === 'education'
                          ? 'bg-purple-100 text-purple-600 dark:bg-purple-900/50 dark:text-purple-400'
                          : 'bg-blue-100 text-blue-600 dark:bg-blue-900/50 dark:text-blue-400',
                      )}
                    >
                      {formData.type === 'education' ? 'Education' : 'Work'}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Role / Degree Title *
                  </label>
                  <input aria-label="Role / Degree Title"
                    data-exp-autofocus
                    type="text"
                    required
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="e.g. Full Stack & AI Engineer"
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Company / University *
                    </label>
                    <input aria-label="Company / University"
                      type="text"
                      required
                      value={formData.company_or_school}
                      onChange={(e) => setFormData({ ...formData, company_or_school: e.target.value })}
                      placeholder="e.g. Allzone Technologies"
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Period (Duration) *
                    </label>
                    <input aria-label="Period (Duration)"
                      type="text"
                      required
                      value={formData.period}
                      onChange={(e) => setFormData({ ...formData, period: e.target.value })}
                      placeholder="e.g. 2025 - Present"
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Location
                    </label>
                    <input
                      aria-label="Location"
                      type="text"
                      value={formData.location || ''}
                      onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                      placeholder="e.g. Lahore, Pakistan / Remote"
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Display Order
                    </label>
                    <input
                      aria-label="Display Order"
                      type="number"
                      value={formData.order_index ?? 0}
                      onChange={(e) => setFormData({ ...formData, order_index: Number(e.target.value) })}
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Description *
                  </label>
                  <textarea aria-label="Description"
                    rows={3}
                    required
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Describe your responsibilities and engineering contributions..."
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                  />
                </div>

                {/* Achievements List */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Key Achievements / Metrics (Enter to add · max 12)
                  </label>
                  <div className="space-y-2">
                    {formData.achievements?.map((ach, idx) => (
                      <div key={idx} className="flex items-center justify-between p-2 rounded-lg bg-gray-50 dark:bg-gray-800 text-xs">
                        <span>• {ach}</span>
                        <button type="button" onClick={() => handleRemoveAchievement(idx)} className="text-red-500 hover:text-red-700">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <input
                      type="text"
                      value={achievementInput}
                      onChange={(e) => setAchievementInput(e.target.value)}
                      onKeyDown={handleAddAchievement}
                      placeholder="Add an achievement (e.g. Boosted API throughput by 40%)..."
                      className="w-full px-3 py-1.5 text-xs rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Technologies */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Technologies Used (Enter to add · max 24)
                  </label>
                  <div className="flex flex-wrap gap-2 p-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
                    {formData.technologies?.map((tech) => (
                      <span
                        key={tech}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-400"
                      >
                        {tech}
                        <button type="button" onClick={() => handleRemoveTech(tech)}>
                          <X className="w-3 h-3 hover:text-red-500" />
                        </button>
                      </span>
                    ))}
                    <input
                      type="text"
                      value={techInput}
                      onChange={(e) => setTechInput(e.target.value)}
                      onKeyDown={handleAddTech}
                      placeholder="Add tech..."
                      className="flex-1 min-w-[100px] bg-transparent text-xs text-gray-900 dark:text-white focus:outline-none p-1"
                    />
                  </div>

                  {suggestedTechs.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <span className="text-[9px] font-bold uppercase tracking-wide text-gray-400">
                        Suggested:
                      </span>
                      {suggestedTechs.slice(0, 8).map((tech) => (
                        <button
                          key={tech}
                          type="button"
                          onClick={() => {
                            playClick();
                            addTechnology(tech);
                          }}
                          className="rounded-md border border-blue-200/70 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-100 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-300"
                        >
                          + {tech}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-3 pt-3 border-t border-gray-100 dark:border-gray-800">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-100 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl shadow-md"
                  >
                    {isSaving ? 'Saving...' : editingExp ? 'Update Milestone' : 'Save Milestone'}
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

export default ExperienceManager;
