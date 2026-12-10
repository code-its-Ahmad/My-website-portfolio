import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Edit2,
  Trash2,
  X,
  Search,
  Star,
  ArrowUp,
  ArrowDown,
  CheckSquare,
  Check,
  ChevronDown,
  Wand2,
  RotateCcw,
  Sparkles,
  History,
} from 'lucide-react';
import { skillsAPI, Skill } from '../../api/services';
import { usePortfolio } from '../../context/PortfolioContext';
import { useSound } from '../../context/SoundContext';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { lockScroll, unlockScroll } from '../../lib/scrollLock';
import { cn, getSkillLevelFromPercentage } from '../../lib/utils';
import TechIcon from '../common/TechIcon';
import toast from 'react-hot-toast';

// ============================================================================
// ICON SYSTEM
// ----------------------------------------------------------------------------
// A curated, searchable emoji catalogue plus a deterministic "smart match"
// engine. When the admin does not pick an icon, the skill name (and then the
// category) decides it automatically, so a new skill is never icon-less.
// ============================================================================

type IconGroup =
  | 'AI/ML'
  | 'Frontend'
  | 'Backend'
  | 'Data'
  | 'Cloud'
  | 'Mobile'
  | 'Tools'
  | 'Symbols';

interface SkillIconOption {
  emoji: string;
  label: string;
  group: IconGroup;
  keywords: string[];
}

const SKILL_ICON_OPTIONS: SkillIconOption[] = [
  // AI / ML
  { emoji: '🤖', label: 'AI / Agent', group: 'AI/ML', keywords: ['ai', 'agent', 'robot', 'automation'] },
  { emoji: '🧠', label: 'Machine Learning', group: 'AI/ML', keywords: ['ml', 'deep learning', 'neural', 'brain'] },
  { emoji: '✨', label: 'Generative AI', group: 'AI/ML', keywords: ['genai', 'llm', 'prompt', 'gpt'] },
  { emoji: '🗣️', label: 'NLP', group: 'AI/ML', keywords: ['nlp', 'language', 'speech', 'text'] },
  { emoji: '👁️', label: 'Computer Vision', group: 'AI/ML', keywords: ['vision', 'opencv', 'image', 'detection'] },
  { emoji: '📊', label: 'Data Science', group: 'AI/ML', keywords: ['data', 'pandas', 'numpy', 'analysis'] },
  { emoji: '🔮', label: 'Predictive Analytics', group: 'AI/ML', keywords: ['prediction', 'forecast', 'analytics'] },
  { emoji: '🧬', label: 'Bioinformatics', group: 'AI/ML', keywords: ['bio', 'genetics', 'science'] },
  { emoji: '🦜', label: 'LangChain / RAG', group: 'AI/ML', keywords: ['langchain', 'llama', 'rag', 'agent'] },
  { emoji: '🤗', label: 'Hugging Face', group: 'AI/ML', keywords: ['huggingface', 'transformers', 'models'] },

  // Frontend
  { emoji: '⚛️', label: 'React', group: 'Frontend', keywords: ['react', 'native', 'jsx'] },
  { emoji: '▲', label: 'Next.js / Vercel', group: 'Frontend', keywords: ['next', 'nextjs', 'vercel'] },
  { emoji: '🔷', label: 'TypeScript', group: 'Frontend', keywords: ['typescript', 'ts'] },
  { emoji: '🟨', label: 'JavaScript', group: 'Frontend', keywords: ['javascript', 'js'] },
  { emoji: '🎨', label: 'UI / UX Design', group: 'Frontend', keywords: ['ui', 'ux', 'design', 'figma', 'css'] },
  { emoji: '🧩', label: 'Components', group: 'Frontend', keywords: ['component', 'design system'] },
  { emoji: '🌐', label: 'Web / HTML', group: 'Frontend', keywords: ['web', 'html', 'browser'] },
  { emoji: '🌀', label: 'Tailwind CSS', group: 'Frontend', keywords: ['tailwind', 'css', 'utility'] },
  { emoji: '⚡', label: 'Vite / Speed', group: 'Frontend', keywords: ['vite', 'build', 'fast'] },
  { emoji: '🎬', label: 'Animation', group: 'Frontend', keywords: ['animation', 'motion', 'framer', 'gsap'] },
  { emoji: '🖥️', label: 'Frontend', group: 'Frontend', keywords: ['frontend', 'interface'] },
  { emoji: '📱', label: 'Responsive', group: 'Frontend', keywords: ['responsive', 'mobile-first'] },
  { emoji: '🧊', label: 'Three.js / WebGL', group: 'Frontend', keywords: ['three', 'webgl', '3d', 'canvas'] },

  // Backend
  { emoji: '🐍', label: 'Python', group: 'Backend', keywords: ['python', 'fastapi', 'django', 'flask'] },
  { emoji: '🟢', label: 'Node.js', group: 'Backend', keywords: ['node', 'express', 'npm'] },
  { emoji: '☕', label: 'Java', group: 'Backend', keywords: ['java', 'spring', 'jvm'] },
  { emoji: '🦀', label: 'Rust', group: 'Backend', keywords: ['rust', 'cargo'] },
  { emoji: '🐹', label: 'Go', group: 'Backend', keywords: ['go', 'golang'] },
  { emoji: '💎', label: 'Ruby', group: 'Backend', keywords: ['ruby', 'rails'] },
  { emoji: '🐘', label: 'PHP / Laravel', group: 'Backend', keywords: ['php', 'laravel'] },
  { emoji: '🟣', label: 'C# / .NET', group: 'Backend', keywords: ['c#', 'dotnet', '.net'] },
  { emoji: '➕', label: 'C / C++', group: 'Backend', keywords: ['c', 'cpp', 'c++'] },
  { emoji: '🚂', label: 'Express', group: 'Backend', keywords: ['express', 'server'] },
  { emoji: '⚙️', label: 'API / Backend', group: 'Backend', keywords: ['api', 'rest', 'graphql', 'backend'] },
  { emoji: '🔐', label: 'Auth / Security', group: 'Backend', keywords: ['auth', 'jwt', 'oauth', 'security'] },
  { emoji: '🛰️', label: 'Serverless / Edge', group: 'Backend', keywords: ['serverless', 'edge', 'lambda'] },
  { emoji: '📡', label: 'WebSockets / Realtime', group: 'Backend', keywords: ['socket', 'realtime', 'websocket'] },

  // Data
  { emoji: '🐘', label: 'PostgreSQL', group: 'Data', keywords: ['postgres', 'postgresql', 'sql'] },
  { emoji: '🍃', label: 'MongoDB', group: 'Data', keywords: ['mongo', 'mongodb', 'document'] },
  { emoji: '🔴', label: 'Redis', group: 'Data', keywords: ['redis', 'cache'] },
  { emoji: '🐬', label: 'MySQL', group: 'Data', keywords: ['mysql', 'mariadb'] },
  { emoji: '🗄️', label: 'Database', group: 'Data', keywords: ['database', 'sql', 'sqlite', 'storage'] },
  { emoji: '📦', label: 'Prisma / ORM', group: 'Data', keywords: ['prisma', 'orm', 'drizzle'] },
  { emoji: '🔎', label: 'Search / Indexing', group: 'Data', keywords: ['search', 'elastic', 'index', 'seo'] },
  { emoji: '📈', label: 'Analytics', group: 'Data', keywords: ['analytics', 'metrics', 'chart'] },
  { emoji: '💳', label: 'Payments', group: 'Data', keywords: ['stripe', 'payment', 'billing'] },

  // Cloud
  { emoji: '☁️', label: 'AWS / Cloud', group: 'Cloud', keywords: ['aws', 'amazon', 'cloud', 'azure', 'gcp'] },
  { emoji: '🐳', label: 'Docker', group: 'Cloud', keywords: ['docker', 'container'] },
  { emoji: '☸️', label: 'Kubernetes', group: 'Cloud', keywords: ['k8s', 'kubernetes'] },
  { emoji: '🔧', label: 'DevOps', group: 'Cloud', keywords: ['devops', 'ci', 'cd', 'pipeline'] },
  { emoji: '🚀', label: 'Deployment', group: 'Cloud', keywords: ['deploy', 'vercel', 'netlify', 'railway'] },
  { emoji: '🐧', label: 'Linux', group: 'Cloud', keywords: ['linux', 'ubuntu', 'bash', 'shell'] },
  { emoji: '🔥', label: 'Firebase', group: 'Cloud', keywords: ['firebase', 'firestore'] },
  { emoji: '🟩', label: 'Supabase', group: 'Cloud', keywords: ['supabase', 'postgrest'] },
  { emoji: '🛡️', label: 'Cybersecurity', group: 'Cloud', keywords: ['security', 'pentest', 'hardening'] },
  { emoji: '🌍', label: 'Networking', group: 'Cloud', keywords: ['network', 'dns', 'tcp', 'http'] },

  // Mobile
  { emoji: '📱', label: 'Mobile App', group: 'Mobile', keywords: ['mobile', 'app', 'android', 'ios'] },
  { emoji: '🍎', label: 'iOS / Swift', group: 'Mobile', keywords: ['ios', 'swift', 'apple'] },
  { emoji: '🤖', label: 'Android / Kotlin', group: 'Mobile', keywords: ['android', 'kotlin'] },
  { emoji: '🦋', label: 'Flutter / Dart', group: 'Mobile', keywords: ['flutter', 'dart'] },
  { emoji: '⚛️', label: 'React Native', group: 'Mobile', keywords: ['react native', 'expo'] },
  { emoji: '📲', label: 'PWA', group: 'Mobile', keywords: ['pwa', 'installable', 'offline'] },

  // Tools
  { emoji: '🛠️', label: 'Tooling', group: 'Tools', keywords: ['tool', 'build', 'config'] },
  { emoji: '🧪', label: 'Testing / QA', group: 'Tools', keywords: ['test', 'jest', 'pytest', 'vitest', 'qa'] },
  { emoji: '📝', label: 'Documentation', group: 'Tools', keywords: ['docs', 'writing', 'readme'] },
  { emoji: '🎯', label: 'Performance', group: 'Tools', keywords: ['performance', 'optimization', 'speed'] },
  { emoji: '🧭', label: 'Architecture', group: 'Tools', keywords: ['architecture', 'system design'] },
  { emoji: '🕹️', label: 'Game Dev', group: 'Tools', keywords: ['game', 'unity', 'unreal'] },
  { emoji: '🎵', label: 'Audio', group: 'Tools', keywords: ['audio', 'sound', 'music'] },
  { emoji: '📷', label: 'Media', group: 'Tools', keywords: ['image', 'video', 'camera'] },
  { emoji: '🔀', label: 'Git / Version Control', group: 'Tools', keywords: ['git', 'github', 'version control'] },
  { emoji: '🐞', label: 'Debugging', group: 'Tools', keywords: ['debug', 'bug', 'fix'] },

  // Symbols
  { emoji: '💡', label: 'Idea', group: 'Symbols', keywords: ['idea', 'concept'] },
  { emoji: '💻', label: 'Code', group: 'Symbols', keywords: ['code', 'developer'] },
  { emoji: '⭐', label: 'Favorite', group: 'Symbols', keywords: ['star', 'favorite'] },
  { emoji: '💎', label: 'Premium', group: 'Symbols', keywords: ['premium', 'quality'] },
  { emoji: '🧩', label: 'Puzzle', group: 'Symbols', keywords: ['puzzle', 'integration'] },
  { emoji: '🌟', label: 'Highlight', group: 'Symbols', keywords: ['highlight', 'special'] },
  { emoji: '✅', label: 'Done', group: 'Symbols', keywords: ['done', 'complete'] },
];

const ICON_GROUPS: IconGroup[] = ['AI/ML', 'Frontend', 'Backend', 'Data', 'Cloud', 'Mobile', 'Tools', 'Symbols'];

interface SmartIconMatch {
  emoji: string;
  label: string;
  reason: string;
}

const SMART_ICON_RULES: { pattern: RegExp; emoji: string; label: string }[] = [
  { pattern: /react\s*native/i, emoji: '⚛️', label: 'React Native' },
  { pattern: /next(\.?js)?/i, emoji: '▲', label: 'Next.js' },
  { pattern: /react/i, emoji: '⚛️', label: 'React' },
  { pattern: /typescript|\bts\b/i, emoji: '🔷', label: 'TypeScript' },
  { pattern: /javascript|\bjs\b/i, emoji: '🟨', label: 'JavaScript' },
  { pattern: /tailwind/i, emoji: '🌀', label: 'Tailwind CSS' },
  { pattern: /three(\.?js)?|webgl|canvas/i, emoji: '🧊', label: 'Three.js / WebGL' },
  { pattern: /framer|motion|animation|gsap/i, emoji: '🎬', label: 'Animation' },
  { pattern: /supabase/i, emoji: '🟩', label: 'Supabase' },
  { pattern: /python|fastapi|django|flask/i, emoji: '🐍', label: 'Python' },
  { pattern: /node(\.?js)?|npm/i, emoji: '🟢', label: 'Node.js' },
  { pattern: /express/i, emoji: '🚂', label: 'Express' },
  { pattern: /\bgo(lang)?\b/i, emoji: '🐹', label: 'Go' },
  { pattern: /rust/i, emoji: '🦀', label: 'Rust' },
  { pattern: /\bjava\b/i, emoji: '☕', label: 'Java' },
  { pattern: /kotlin|android/i, emoji: '🤖', label: 'Android / Kotlin' },
  { pattern: /swift|ios|apple/i, emoji: '🍎', label: 'iOS / Swift' },
  { pattern: /flutter|dart/i, emoji: '🦋', label: 'Flutter / Dart' },
  { pattern: /php|laravel/i, emoji: '🐘', label: 'PHP / Laravel' },
  { pattern: /ruby|rails/i, emoji: '💎', label: 'Ruby' },
  { pattern: /c#|\.net|dotnet/i, emoji: '🟣', label: 'C# / .NET' },
  { pattern: /c\+\+|cpp/i, emoji: '➕', label: 'C / C++' },
  { pattern: /postgres/i, emoji: '🐘', label: 'PostgreSQL' },
  { pattern: /mongo/i, emoji: '🍃', label: 'MongoDB' },
  { pattern: /redis/i, emoji: '🔴', label: 'Redis' },
  { pattern: /mysql/i, emoji: '🐬', label: 'MySQL' },
  { pattern: /firebase/i, emoji: '🔥', label: 'Firebase' },
  { pattern: /docker/i, emoji: '🐳', label: 'Docker' },
  { pattern: /kubernetes|k8s/i, emoji: '☸️', label: 'Kubernetes' },
  { pattern: /aws|amazon|azure|gcp|google cloud|cloud/i, emoji: '☁️', label: 'Cloud' },
  { pattern: /linux|ubuntu|bash/i, emoji: '🐧', label: 'Linux' },
  { pattern: /git(hub)?/i, emoji: '🔀', label: 'Git' },
  { pattern: /api|graphql|rest/i, emoji: '⚙️', label: 'API' },
  { pattern: /auth|jwt|oauth|security/i, emoji: '🔐', label: 'Auth / Security' },
  { pattern: /test|jest|pytest|vitest|qa/i, emoji: '🧪', label: 'Testing' },
  { pattern: /openai|gpt|claude|llm|genai/i, emoji: '✨', label: 'Generative AI' },
  { pattern: /hugging/i, emoji: '🤗', label: 'Hugging Face' },
  { pattern: /langchain|llama|rag/i, emoji: '🦜', label: 'LangChain / RAG' },
  { pattern: /pytorch|tensorflow|\bml\b|machine learning|deep learning/i, emoji: '🧠', label: 'Machine Learning' },
  { pattern: /vision|opencv/i, emoji: '👁️', label: 'Computer Vision' },
  { pattern: /nlp|language model/i, emoji: '🗣️', label: 'NLP' },
  { pattern: /data science|pandas|numpy/i, emoji: '📊', label: 'Data Science' },
  { pattern: /figma|design|\bui\b|\bux\b/i, emoji: '🎨', label: 'UI / UX' },
  { pattern: /seo|search/i, emoji: '🔎', label: 'Search / SEO' },
  { pattern: /stripe|payment/i, emoji: '💳', label: 'Payments' },
  { pattern: /websocket|realtime|real-time|socket/i, emoji: '📡', label: 'Realtime' },
  { pattern: /pwa/i, emoji: '📲', label: 'PWA' },
  { pattern: /performance|optimization/i, emoji: '🎯', label: 'Performance' },
];

const CATEGORY_ICON_FALLBACKS: { pattern: RegExp; emoji: string; label: string }[] = [
  { pattern: /front/i, emoji: '🖥️', label: 'Frontend' },
  { pattern: /back/i, emoji: '⚙️', label: 'Backend' },
  { pattern: /ai|ml|machine/i, emoji: '🧠', label: 'AI / ML' },
  { pattern: /mobile|app/i, emoji: '📱', label: 'Mobile' },
  { pattern: /data|db|database/i, emoji: '🗄️', label: 'Data' },
  { pattern: /devops|cloud|infra/i, emoji: '☁️', label: 'Cloud' },
  { pattern: /design|ui|ux/i, emoji: '🎨', label: 'Design' },
  { pattern: /security/i, emoji: '🔐', label: 'Security' },
  { pattern: /test|qa/i, emoji: '🧪', label: 'Testing' },
];

const DEFAULT_SKILL_ICON = '⚡';

const resolveSmartIcon = (name: string, category?: string): SmartIconMatch => {
  const cleanName = (name || '').trim();
  if (cleanName) {
    for (const rule of SMART_ICON_RULES) {
      if (rule.pattern.test(cleanName)) {
        return { emoji: rule.emoji, label: rule.label, reason: `Matched “${cleanName}”` };
      }
    }
  }

  const cleanCategory = (category || '').trim();
  if (cleanCategory) {
    for (const rule of CATEGORY_ICON_FALLBACKS) {
      if (rule.pattern.test(cleanCategory)) {
        return { emoji: rule.emoji, label: rule.label, reason: `${cleanCategory} category` };
      }
    }
  }

  return { emoji: DEFAULT_SKILL_ICON, label: 'General tech', reason: 'Default icon' };
};

const RECENT_ICONS_KEY = 'mah-skill-icon-recent-v1';

const readRecentIcons = (): string[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_ICONS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 12) : [];
  } catch {
    return [];
  }
};

const writeRecentIcons = (icons: string[]): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECENT_ICONS_KEY, JSON.stringify(icons.slice(0, 12)));
  } catch {
    // Recent icons are a convenience; storage failures must stay silent.
  }
};

const SkillManager: React.FC = () => {
  const { skills, refetch } = usePortfolio();
  const { playClick, playHover, playSuccess } = useSound();
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState('All');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSkill, setEditingSkill] = useState<Skill | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [recentlySavedId, setRecentlySavedId] = useState<number | null>(null);

  // Icon picker state
  const [isIconPickerOpen, setIsIconPickerOpen] = useState(false);
  const [iconQuery, setIconQuery] = useState('');
  const [iconGroup, setIconGroup] = useState<'All' | IconGroup>('All');
  const [iconTouched, setIconTouched] = useState(false);
  const [recentIcons, setRecentIcons] = useState<string[]>(readRecentIcons);
  const iconSearchRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState<Partial<Skill>>({
    name: '',
    category: 'Frontend',
    level: getSkillLevelFromPercentage(90),
    percentage: 90,
    icon: '⚛️',
    color: 'from-blue-400 to-blue-600',
    featured: true,
    years_experience: '3+ yrs',
    order_index: 0,
  });

  const baseCategories = ['Frontend', 'Backend', 'AI/ML', 'Mobile', 'Databases', 'DevOps'];
  const skillCategoryOptions = Array.from(
    new Set([
      ...baseCategories,
      ...skills.map((skill) => skill.category).filter(Boolean),
      ...(formData.category ? [formData.category] : []),
    ]),
  );
  const categories = ['All', ...skillCategoryOptions];

  const gradientOptions = [
    { label: 'Blue Gradient', value: 'from-blue-400 to-blue-600' },
    { label: 'Cyan to Teal', value: 'from-cyan-400 to-teal-500' },
    { label: 'Purple to Pink', value: 'from-purple-400 to-pink-600' },
    { label: 'Emerald to Green', value: 'from-emerald-400 to-green-600' },
    { label: 'Amber to Orange', value: 'from-amber-400 to-orange-600' },
    { label: 'Rose to Red', value: 'from-rose-400 to-red-600' },
    { label: 'Sky to Indigo', value: 'from-sky-400 to-indigo-600' },
  ];

  // ---------------------------------------------------------------------------
  // Derived values
  // ---------------------------------------------------------------------------

  const smartIcon = useMemo(
    () => resolveSmartIcon(formData.name || '', formData.category),
    [formData.name, formData.category],
  );

  const filteredIconOptions = useMemo(() => {
    const query = iconQuery.trim().toLowerCase();
    return SKILL_ICON_OPTIONS.filter((option) => {
      const matchesGroup = iconGroup === 'All' || option.group === iconGroup;
      const matchesQuery =
        !query ||
        option.label.toLowerCase().includes(query) ||
        option.emoji === query ||
        option.group.toLowerCase().includes(query) ||
        option.keywords.some((keyword) => keyword.includes(query));
      return matchesGroup && matchesQuery;
    });
  }, [iconGroup, iconQuery]);

  const filteredSkills = skills.filter((skill) => {
    const matchCategory = selectedCategory === 'All' || skill.category === selectedCategory;
    const derivedLevel = getSkillLevelFromPercentage(skill.percentage);
    const matchLevel = levelFilter === 'All' || derivedLevel === levelFilter;
    const matchSearch =
      !searchQuery.trim() ||
      skill.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      skill.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCategory && matchLevel && matchSearch;
  });

  // ---------------------------------------------------------------------------
  // Effects
  // ---------------------------------------------------------------------------

  // Keep the icon in sync with the name/category until the admin takes over.
  useEffect(() => {
    if (!isModalOpen || iconTouched) return;
    setFormData((previous) => {
      const nextIcon = resolveSmartIcon(previous.name || '', previous.category).emoji;
      return previous.icon === nextIcon ? previous : { ...previous, icon: nextIcon };
    });
  }, [isModalOpen, iconTouched, formData.name, formData.category]);

  // Escape closes the picker before it can close the whole modal.
  useEffect(() => {
    if (!isIconPickerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setIsIconPickerOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isIconPickerOpen]);

  // Focus the search field as soon as the picker expands.
  useEffect(() => {
    if (!isIconPickerOpen) return;
    const frame = requestAnimationFrame(() => iconSearchRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [isIconPickerOpen]);

  useEffect(() => {
    if (recentlySavedId == null) return;
    const timeout = window.setTimeout(() => setRecentlySavedId(null), 4500);
    return () => window.clearTimeout(timeout);
  }, [recentlySavedId]);

  // ---------------------------------------------------------------------------
  // Modal helpers
  // ---------------------------------------------------------------------------

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    setIsIconPickerOpen(false);
    setIconQuery('');
    setIconGroup('All');
  }, []);

  const modalRef = useFocusTrap<HTMLDivElement>(isModalOpen, {
    onEscape: () => {
      if (isIconPickerOpen) {
        setIsIconPickerOpen(false);
        return;
      }
      closeModal();
    },
    initialFocus: '[data-skill-modal-autofocus]',
  });

  useEffect(() => {
    if (!isModalOpen) return;
    lockScroll('skill-manager-modal');
    return () => unlockScroll('skill-manager-modal');
  }, [isModalOpen]);

  const handleOpenCreate = () => {
    playClick();
    setEditingSkill(null);
    setIconTouched(false);
    setIsIconPickerOpen(false);
    setIconQuery('');
    setIconGroup('All');
    const category = selectedCategory === 'All' ? 'Frontend' : selectedCategory;
    const percentage = 88;
    setFormData({
      name: '',
      category,
      level: getSkillLevelFromPercentage(percentage),
      percentage,
      icon: resolveSmartIcon('', category).emoji,
      color: 'from-blue-400 to-blue-600',
      featured: true,
      years_experience: '2+ yrs',
      order_index: skills.reduce((max, skill) => Math.max(max, skill.order_index || 0), 0) + 1,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (skill: Skill) => {
    playClick();
    setEditingSkill(skill);
    // An existing icon is an intentional choice; never overwrite it silently.
    setIconTouched(Boolean(skill.icon));
    setIsIconPickerOpen(false);
    setIconQuery('');
    setIconGroup('All');
    setFormData({
      ...skill,
      level: getSkillLevelFromPercentage(skill.percentage),
    });
    setIsModalOpen(true);
  };

  // ---------------------------------------------------------------------------
  // Icon actions
  // ---------------------------------------------------------------------------

  const handleSelectIcon = useCallback(
    (emoji: string) => {
      playClick();
      setIconTouched(true);
      setFormData((previous) => ({ ...previous, icon: emoji }));
      setRecentIcons((previous) => {
        const next = [emoji, ...previous.filter((item) => item !== emoji)].slice(0, 12);
        writeRecentIcons(next);
        return next;
      });
    },
    [playClick],
  );

  const handleApplySmartIcon = useCallback(() => {
    playClick();
    setIconTouched(false);
    setFormData((previous) => ({ ...previous, icon: smartIcon.emoji }));
  }, [playClick, smartIcon.emoji]);

  const handleRandomIcon = useCallback(() => {
    const pool = filteredIconOptions.length > 0 ? filteredIconOptions : SKILL_ICON_OPTIONS;
    const choice = pool[Math.floor(Math.random() * pool.length)];
    if (choice) handleSelectIcon(choice.emoji);
  }, [filteredIconOptions, handleSelectIcon]);

  // ---------------------------------------------------------------------------
  // CRUD
  // ---------------------------------------------------------------------------

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    const name = (formData.name || '').trim();
    const category = (formData.category || '').trim();
    if (!name || !category) {
      toast.error('Skill name and category are required.');
      return;
    }

    const duplicate = skills.some(
      (skill) =>
        skill.id !== editingSkill?.id && skill.name.trim().toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      toast.error('A skill with this name already exists. Edit it instead.');
      return;
    }

    const percentage = Math.min(100, Math.max(1, Number(formData.percentage) || 1));
    const icon =
      (formData.icon || '').trim() || resolveSmartIcon(name, category).emoji;

    const payload: Partial<Skill> = {
      ...formData,
      name,
      category,
      icon,
      percentage,
      level: getSkillLevelFromPercentage(percentage),
    };

    try {
      setIsSaving(true);
      let savedId: number;
      if (editingSkill) {
        const updated = await skillsAPI.update(editingSkill.id, payload);
        savedId = updated.id;
        toast.success(`“${name}” updated with ${icon}`);
      } else {
        const created = await skillsAPI.create(payload);
        savedId = created.id;
        toast.success(`“${name}” added with ${icon}`);
      }

      playSuccess();
      closeModal();
      setSelectedCategory('All');
      setSearchQuery('');
      setLevelFilter('All');
      setRecentlySavedId(savedId);
      await refetch();

      window.setTimeout(() => {
        document
          .getElementById(`admin-skill-${savedId}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 180);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to save skill.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number, name: string) => {
    playClick();
    if (!window.confirm(`Delete skill "${name}"?`)) return;

    try {
      await skillsAPI.delete(id);
      setSelectedIds((previous) => previous.filter((selectedId) => selectedId !== id));
      toast.success('Skill deleted.');
      await refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to delete skill.');
    }
  };

  const handleToggleFeatured = async (skill: Skill) => {
    playClick();
    try {
      await skillsAPI.update(skill.id, { featured: !skill.featured });
      toast.success(skill.featured ? 'Removed featured badge.' : 'Skill marked as featured!');
      await refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update skill.');
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const ordered = [...skills];
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= ordered.length) return;
    playClick();
    const [moved] = ordered.splice(index, 1);
    ordered.splice(targetIndex, 0, moved);
    try {
      await skillsAPI.reorder(ordered.map((skill) => skill.id));
      await refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to reorder skills.');
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected skill(s)?`)) return;
    try {
      playClick();
      await skillsAPI.bulkDelete(selectedIds);
      setSelectedIds([]);
      toast.success('Selected skills deleted.');
      await refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to delete selected skills.');
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id],
    );
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">
            Skills & Technologies Matrix
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Configure proficiencies, custom categories, icons, display order, and publication.
          </p>
        </div>

        <button
          aria-label="Add new skill"
          onClick={handleOpenCreate}
          onMouseEnter={playHover}
          className="flex items-center gap-2 self-start rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-700 active:scale-95 sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Add New Skill</span>
        </button>
      </div>

      {/* Search, Tier Filter & Bulk Toolbar */}
      <div className="flex flex-col items-stretch justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900 md:flex-row md:items-center">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search skills or categories..."
            aria-label="Search skills"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2 pl-10 pr-4 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by proficiency level"
            value={levelFilter}
            onChange={(event) => setLevelFilter(event.target.value)}
            className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-semibold text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
          >
            {['All', 'Expert', 'Advanced', 'Intermediate', 'Beginner'].map((level) => (
              <option key={level} value={level}>
                {level === 'All' ? 'All Tiers' : level}
              </option>
            ))}
          </select>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={handleBulkDelete}
              className="flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete ({selectedIds.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Category Tabs */}
      <div className="custom-scrollbar flex items-center gap-2 overflow-x-auto pb-2">
        {categories.map((category) => (
          <button
            key={category}
            onClick={() => {
              playClick();
              setSelectedCategory(category);
            }}
            className={`whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
              selectedCategory === category
                ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25'
                : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-100 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400 dark:hover:bg-gray-800'
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      {/* Skills Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {filteredSkills.map((skill) => {
          const globalIndex = skills.findIndex((item) => item.id === skill.id);
          const isSelected = selectedIds.includes(skill.id);
          const isRecentlySaved = recentlySavedId === skill.id;
          return (
            <div
              key={skill.id}
              id={`admin-skill-${skill.id}`}
              className={`flex flex-col justify-between space-y-4 rounded-2xl border bg-white p-5 transition-all dark:bg-gray-900 ${
                isRecentlySaved
                  ? 'border-emerald-500 ring-2 ring-emerald-500/25 shadow-lg shadow-emerald-500/10'
                  : isSelected
                    ? 'border-blue-500 ring-2 ring-blue-500/20 shadow-md'
                    : 'border-gray-200 shadow-sm hover:shadow-lg dark:border-gray-800'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Select ${skill.name}`}
                      onClick={() => toggleSelect(skill.id)}
                      className={`rounded-md border p-1 transition-colors ${
                        isSelected
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-gray-300 text-transparent hover:border-blue-400 dark:border-gray-700'
                      }`}
                    >
                      <CheckSquare className="h-3.5 w-3.5" />
                    </button>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200 bg-gray-50 text-lg dark:border-gray-700 dark:bg-gray-800">
                      <TechIcon name={skill.name} icon={skill.icon} size={20} colored />
                    </div>
                    <span className="text-base" title="Saved icon">
                      {skill.icon || '⚡'}
                    </span>
                    {isRecentlySaved && (
                      <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                        Just saved
                      </span>
                    )}
                  </div>
                  <div className="flex items-center space-x-0.5">
                    <button
                      type="button"
                      aria-label="Move skill earlier"
                      disabled={globalIndex <= 0}
                      onClick={() => handleMove(globalIndex, -1)}
                      className="rounded-lg p-1 text-gray-400 hover:text-gray-700 disabled:opacity-30 dark:hover:text-gray-200"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Move skill later"
                      disabled={globalIndex === -1 || globalIndex >= skills.length - 1}
                      onClick={() => handleMove(globalIndex, 1)}
                      className="rounded-lg p-1 text-gray-400 hover:text-gray-700 disabled:opacity-30 dark:hover:text-gray-200"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Toggle featured skill"
                      onClick={() => handleToggleFeatured(skill)}
                      className={`rounded-lg p-1 ${
                        skill.featured
                          ? 'bg-amber-50 text-amber-500 dark:bg-amber-950/40'
                          : 'text-gray-400 hover:text-amber-500'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${skill.featured ? 'fill-amber-500' : ''}`} />
                    </button>
                    <button
                      aria-label="Edit skill"
                      onClick={() => handleOpenEdit(skill)}
                      className="rounded-lg p-1.5 text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/50"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      aria-label="Delete skill"
                      onClick={() => handleDelete(skill.id, skill.name)}
                      className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-gray-900 dark:text-white">{skill.name}</h4>
                  <div className="mt-0.5 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                    <span>{skill.category}</span>
                    <span className="font-semibold text-blue-600 dark:text-blue-400">
                      {getSkillLevelFromPercentage(skill.percentage)}
                    </span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-bold">
                    <span className="text-gray-400">Proficiency</span>
                    <span className="text-blue-500">{skill.percentage}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${
                        skill.color || 'from-blue-500 to-indigo-600'
                      }`}
                      style={{ width: `${skill.percentage}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-gray-100 pt-2 text-[11px] text-gray-400 dark:border-gray-800/80">
                <span>{skill.years_experience || 'N/A'}</span>
                {skill.featured && (
                  <span className="flex items-center gap-0.5 font-semibold text-amber-500">
                    ★ Featured
                  </span>
                )}
              </div>
            </div>
          );
        })}
        {filteredSkills.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed border-gray-200 bg-white py-12 text-center text-sm text-gray-400 dark:border-gray-800 dark:bg-gray-900">
            No skills match your current filter. Click "Add New Skill" to create one.
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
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
              aria-labelledby="skill-modal-title"
              className="custom-scrollbar relative z-10 max-h-[92dvh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-3xl border border-gray-200 bg-white p-5 shadow-2xl dark:border-gray-800 dark:bg-gray-900 sm:p-6"
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
            >
              <div className="flex items-center justify-between border-b border-gray-100 pb-3 dark:border-gray-800">
                <div>
                  <h3
                    id="skill-modal-title"
                    className="text-base font-bold text-gray-900 dark:text-white"
                  >
                    {editingSkill ? 'Edit Skill' : 'Add New Skill'}
                  </h3>
                  <p className="text-[11px] text-gray-400">
                    Icons are matched automatically, or pick one yourself.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close skill dialog"
                  className="rounded-full p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    Skill / Technology Name *
                  </label>
                  <input
                    data-skill-modal-autofocus
                    aria-label="Skill / Technology Name"
                    type="text"
                    required
                    value={formData.name}
                    onChange={(event) => setFormData({ ...formData, name: event.target.value })}
                    placeholder="e.g. React / Next.js"
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                      Category *
                    </label>
                    <input
                      aria-label="Category"
                      type="text"
                      list="skill-category-suggestions"
                      required
                      value={formData.category}
                      onChange={(event) =>
                        setFormData({ ...formData, category: event.target.value })
                      }
                      placeholder="Select or type custom..."
                      className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                    />
                    <datalist id="skill-category-suggestions">
                      {skillCategoryOptions.map((category) => (
                        <option key={category} value={category} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                      Proficiency Level
                    </label>
                    <div className="flex w-full items-center justify-between rounded-xl border border-gray-200 bg-gray-100 px-3.5 py-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800/80 dark:text-white">
                      <span className="font-semibold text-blue-600 dark:text-blue-400">
                        {getSkillLevelFromPercentage(formData.percentage)}
                      </span>
                      <span className="text-[10px] text-gray-500 dark:text-gray-400">
                        Auto from %
                      </span>
                    </div>
                  </div>
                </div>

                {/* Percentage Slider */}
                <div>
                  <div className="mb-1 flex justify-between text-xs font-semibold">
                    <span className="text-gray-700 dark:text-gray-300">
                      Proficiency Percentage
                    </span>
                    <span className="font-bold text-blue-600">{formData.percentage}%</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    aria-label="Proficiency percentage"
                    value={formData.percentage}
                    onChange={(event) => {
                      const percentage = Number(event.target.value);
                      setFormData({
                        ...formData,
                        percentage,
                        level: getSkillLevelFromPercentage(percentage),
                      });
                    }}
                    className="h-2 w-full cursor-pointer rounded-lg bg-gray-200 accent-blue-600 dark:bg-gray-700"
                  />
                </div>

                {/* Icon / Emoji picker */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                      Icon / Emoji
                    </label>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wide',
                        iconTouched
                          ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400'
                          : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
                      )}
                    >
                      {iconTouched ? 'Custom selected' : 'Smart auto'}
                    </span>
                  </div>

                  <div className="flex items-stretch gap-2">
                    <button
                      type="button"
                      aria-expanded={isIconPickerOpen}
                      aria-controls="skill-icon-picker"
                      onClick={() => {
                        playClick();
                        setIsIconPickerOpen((open) => !open);
                      }}
                      className={cn(
                        'flex flex-1 items-center gap-3 rounded-xl border p-2.5 text-left transition-all',
                        isIconPickerOpen
                          ? 'border-blue-500 bg-blue-50/60 ring-2 ring-blue-500/20 dark:bg-blue-950/40'
                          : 'border-gray-200 bg-gray-50 hover:border-blue-400/60 dark:border-gray-700 dark:bg-gray-800',
                      )}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-xl shadow-sm dark:border-gray-700 dark:bg-gray-900">
                        {formData.icon || smartIcon.emoji}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold text-gray-900 dark:text-white">
                          {formData.icon ? 'Selected icon' : 'Automatic icon'}
                        </span>
                        <span className="block truncate text-[10px] text-gray-400">
                          {iconTouched ? 'Chosen manually' : smartIcon.reason} · tap to browse
                        </span>
                      </span>
                      <ChevronDown
                        className={cn(
                          'h-4 w-4 shrink-0 text-gray-400 transition-transform',
                          isIconPickerOpen && 'rotate-180',
                        )}
                      />
                    </button>

                    <div className="hidden w-16 shrink-0 flex-col items-center justify-center rounded-xl border border-gray-200 bg-white p-1.5 text-center dark:border-gray-700 dark:bg-gray-900 xs:flex">
                      <TechIcon name={formData.name} icon={formData.icon} size={22} colored />
                      <span className="mt-0.5 text-[8px] font-bold uppercase text-gray-400">
                        Public
                      </span>
                    </div>
                  </div>

                  <AnimatePresence initial={false}>
                    {isIconPickerOpen && (
                      <motion.div
                        id="skill-icon-picker"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden"
                      >
                        <div className="space-y-3 rounded-2xl border border-gray-200 bg-gray-50/80 p-3 dark:border-gray-700 dark:bg-gray-800/50">
                          {/* Smart + random actions */}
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
                            <button
                              type="button"
                              onClick={handleRandomIcon}
                              className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[10px] font-bold text-gray-500 transition-colors hover:border-blue-400 hover:text-blue-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400"
                            >
                              <Sparkles className="h-3 w-3" />
                              Surprise me
                            </button>
                            {iconTouched && (
                              <button
                                type="button"
                                onClick={() => {
                                  setIconTouched(false);
                                  playClick();
                                }}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-bold text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                              >
                                <RotateCcw className="h-3 w-3" />
                                Reset to auto
                              </button>
                            )}
                          </div>

                          {/* Search */}
                          <div className="relative">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                            <input
                              ref={iconSearchRef}
                              value={iconQuery}
                              onChange={(event) => setIconQuery(event.target.value)}
                              placeholder="Search icons by tech, category, or keyword..."
                              aria-label="Search icons"
                              className="w-full rounded-xl border border-gray-200 bg-white py-2 pl-9 pr-8 text-xs text-gray-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                            />
                            {iconQuery && (
                              <button
                                type="button"
                                onClick={() => setIconQuery('')}
                                aria-label="Clear icon search"
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>

                          {/* Group chips */}
                          <div className="no-scrollbar flex gap-1 overflow-x-auto pb-0.5">
                            {(['All', ...ICON_GROUPS] as const).map((group) => (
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

                          {/* Recent */}
                          {recentIcons.length > 0 && iconGroup === 'All' && !iconQuery && (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide text-gray-400">
                                <History className="h-3 w-3" /> Recent
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {recentIcons.map((recent) => (
                                  <button
                                    key={recent}
                                    type="button"
                                    onClick={() => handleSelectIcon(recent)}
                                    aria-label={`Use recent icon ${recent}`}
                                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-base transition-transform hover:scale-110 dark:border-gray-700 dark:bg-gray-900"
                                  >
                                    {recent}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Icon grid */}
                          <div className="grid max-h-48 grid-cols-7 gap-1 overflow-y-auto pr-0.5 custom-scrollbar sm:grid-cols-10">
                            {filteredIconOptions.map((option) => {
                              const selected = formData.icon === option.emoji;
                              return (
                                <button
                                  key={`${option.emoji}-${option.label}`}
                                  type="button"
                                  onClick={() => handleSelectIcon(option.emoji)}
                                  aria-label={option.label}
                                  aria-pressed={selected}
                                  title={`${option.label} · ${option.group}`}
                                  className={cn(
                                    'relative flex aspect-square items-center justify-center rounded-lg border text-lg transition-all hover:scale-105 active:scale-95',
                                    selected
                                      ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-500/30 dark:bg-blue-950/50'
                                      : 'border-gray-200 bg-white hover:border-blue-300 dark:border-gray-700 dark:bg-gray-900',
                                  )}
                                >
                                  <span aria-hidden>{option.emoji}</span>
                                  {selected && (
                                    <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-white">
                                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                            {filteredIconOptions.length === 0 && (
                              <p className="col-span-full py-5 text-center text-[11px] text-gray-400">
                                No icons match “{iconQuery}”. Try another keyword.
                              </p>
                            )}
                          </div>

                          {/* Custom value */}
                          <div className="flex items-center gap-2 border-t border-gray-200 pt-2 dark:border-gray-700">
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
                              aria-label="Custom icon or emoji"
                              placeholder="Or paste any emoji / short symbol"
                              className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-center text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={() => setIsIconPickerOpen(false)}
                              className="shrink-0 rounded-lg bg-gray-900 px-3 py-1.5 text-[10px] font-bold text-white dark:bg-white dark:text-gray-900"
                            >
                              Done
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Live public preview */}
                  <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-800/40">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
                        Live preview
                      </span>
                      <span className="text-[9px] font-bold text-gray-400">
                        {formData.icon || smartIcon.emoji} saved with the skill
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
                        <TechIcon name={formData.name} icon={formData.icon} size={26} colored />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-gray-900 dark:text-white">
                          {formData.name || 'New skill'}
                        </div>
                        <div className="text-[11px] text-gray-400">
                          {formData.category || 'Uncategorized'} ·{' '}
                          {getSkillLevelFromPercentage(formData.percentage)} ·{' '}
                          {formData.percentage}%
                        </div>
                      </div>
                      <div
                        className="ml-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-lg dark:bg-gray-800"
                        title="Stored icon value"
                      >
                        {formData.icon || smartIcon.emoji}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                      Color Theme
                    </label>
                    <select
                      aria-label="Color Theme"
                      value={formData.color}
                      onChange={(event) => setFormData({ ...formData, color: event.target.value })}
                      className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                    >
                      {gradientOptions.map((gradient) => (
                        <option key={gradient.value} value={gradient.value}>
                          {gradient.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                      Years Experience
                    </label>
                    <input
                      aria-label="Years Experience"
                      type="text"
                      value={formData.years_experience || ''}
                      onChange={(event) =>
                        setFormData({ ...formData, years_experience: event.target.value })
                      }
                      placeholder="e.g. 3+ yrs"
                      className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                      Display Order
                    </label>
                    <input
                      aria-label="Display Order"
                      type="number"
                      value={formData.order_index ?? 0}
                      onChange={(event) =>
                        setFormData({ ...formData, order_index: Number(event.target.value) })
                      }
                      className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                    />
                  </div>

                  <div className="flex items-end">
                    <label className="flex w-full cursor-pointer items-center space-x-2 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-xs font-semibold dark:border-gray-700 dark:bg-gray-800">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.featured)}
                        onChange={(event) =>
                          setFormData({ ...formData, featured: event.target.checked })
                        }
                        className="h-4 w-4 rounded text-blue-600"
                      />
                      <span>Show in Homepage Featured</span>
                    </label>
                  </div>
                </div>

                <div className="flex justify-end gap-3 border-t border-gray-100 pt-3 dark:border-gray-800">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-xl px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white shadow-md hover:bg-blue-700 disabled:opacity-60"
                  >
                    {isSaving ? 'Saving...' : editingSkill ? 'Update Skill' : 'Save Skill'}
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

export default SkillManager;
