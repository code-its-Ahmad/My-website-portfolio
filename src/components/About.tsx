import React, { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  motion,
  AnimatePresence,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type Variants,
} from 'framer-motion';
import Tilt from 'react-parallax-tilt';
import {
  User,
  Layers,
  GraduationCap,
  Sparkles,
  Download,
  Code2,
  Globe,
  CheckCircle2,
  Zap,
  Heart,
  BookOpen,
  Award,
  Brain,
  Cloud,
  Database,
  Target,
  Clock,
  Star,
  ArrowRight,
  Terminal,
  Shield,
  Rocket,
  Cpu,
  Gauge,
  Workflow,
  Bot,
  Eye,
  Server,
  Smartphone,
  RotateCcw,
  Github,
  Linkedin,
  Twitter,
  MapPin,
  CircleDot,
} from 'lucide-react';
import { usePublicPortfolio } from '../context/PortfolioContext';
import { useSound } from '../context/SoundContext';
import { useDeviceCapabilities } from '../context/DeviceCapabilitiesContext';
import { analyticsAPI } from '../api/services';
import { useCountUp } from '../hooks/useCountUp';

/**
 * The 3D studio pulls in three.js plus a GLTF office scene. Loading it lazily
 * means budget phones only pay that cost after the visitor explicitly asks for
 * the 3D preview instead of on every About-section visit.
 */
const ComputersCanvas = lazy(() => import('./3D/Computers'));

/** Visitor's explicit choice to load the 3D preview on a low-power device. */
const FORCE_3D_KEY = 'about-force-3d-preview';

/**
 * ABOUT — Professional / Advanced Edition
 *
 * Design goals:
 * - Premium portfolio presentation.
 * - Scroll-linked storytelling instead of random animation.
 * - 3D ComputersCanvas retained as requested.
 * - Adaptive animation budget for low-end Android devices such as Infinix Hot 10.
 * - Touch-safe interactions; no hover-only functionality.
 * - Reduced-motion support.
 * - No horizontal overflow.
 * - Avoids large always-running animation loops.
 */

type TabId = 'story' | 'architecture' | 'education' | 'philosophy' | 'toolkit';

interface TimelineItem {
  year: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}

interface TechCategory {
  name: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  gradient: string;
  skills: { name: string; level: number }[];
}

interface PhilosophyCard {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  gradient: string;
}

interface FunStat {
  end: number;
  suffix: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.07, delayChildren: 0.05 },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 22 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 120, damping: 22 },
  },
};

function useDeviceProfile() {
  const { tier, saveData } = useDeviceCapabilities();
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const update = () => {
      const width = window.innerWidth;
      const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
      setIsMobile(width < 768 || coarsePointer);
    };

    update();
    window.addEventListener('resize', update, { passive: true });
    return () => window.removeEventListener('resize', update);
  }, []);

  /*
   * The shared capability detector already scores memory, cores, GPU and
   * network. The old hook added `width < 640`, which disabled 3D on every
   * phone - including flagships. Now only genuinely weak hardware (or a
   * data-saver connection) starts in lite mode.
   */
  return { isMobile, isLowPower: tier === 'low' || saveData };
}

const Reveal = memo(function Reveal({
  children,
  className = '',
  delay = 0,
  y = 24,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.15 });

  return (
    <motion.div
      ref={ref}
      className={className}
      initial={{ opacity: 0, y }}
      animate={inView ? { opacity: 1, y: 0 } : undefined}
      transition={{ duration: 0.65, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
});

Reveal.displayName = 'Reveal';

const StatCounter = memo(function StatCounter({ stat }: { stat: FunStat }) {
  const { ref, displayValue } = useCountUp({
    end: stat.end,
    suffix: stat.suffix,
    duration: 1700,
    delay: 100,
  });
  const Icon = stat.icon;

  return (
    <motion.div
      variants={itemVariants}
      whileHover={{ y: -4 }}
      className="group relative overflow-hidden rounded-2xl border border-gray-200/70 bg-white/75 p-4 shadow-lg shadow-gray-200/30 backdrop-blur-xl transition-colors dark:border-gray-800/70 dark:bg-gray-900/70 dark:shadow-black/20"
    >
      <div className="pointer-events-none absolute -right-8 -top-8 h-20 w-20 rounded-full bg-blue-500/10 blur-2xl transition-transform duration-500 group-hover:scale-150" />
      <div className="relative z-10 text-center">
        <Icon className={`mx-auto mb-1.5 h-5 w-5 ${stat.color}`} />
        <div ref={ref as React.RefObject<HTMLDivElement>} className={`text-2xl font-black ${stat.color}`}>
          {displayValue}
        </div>
        <div className="mt-0.5 truncate text-[10px] font-semibold text-gray-500 dark:text-gray-400">
          {stat.label}
        </div>
      </div>
    </motion.div>
  );
});
StatCounter.displayName = 'StatCounter';

const SkillProgressBar = memo(function SkillProgressBar({
  name,
  level,
  delay,
}: {
  name: string;
  level: number;
  delay: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });

  return (
    <div ref={ref} className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="min-w-0 truncate font-semibold text-gray-800 dark:text-gray-200">{name}</span>
        <span className="shrink-0 font-bold text-blue-600 dark:text-blue-400">{level}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500"
          initial={{ width: 0 }}
          animate={inView ? { width: `${level}%` } : { width: 0 }}
          transition={{ duration: 0.9, delay: delay * 0.06, ease: 'easeOut' }}
        />
      </div>
    </div>
  );
});
SkillProgressBar.displayName = 'SkillProgressBar';

const TimelineEntry = memo(function TimelineEntry({
  item,
  index,
  reducedMotion,
}: {
  item: TimelineItem;
  index: number;
  reducedMotion: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.2 });
  const Icon = item.icon;

  return (
    <motion.div
      ref={ref}
      initial={reducedMotion ? false : { opacity: 0, x: -22 }}
      animate={inView ? { opacity: 1, x: 0 } : undefined}
      transition={
        reducedMotion
          ? { duration: 0 }
          : { duration: 0.55, delay: index * 0.06, ease: [0.22, 1, 0.36, 1] }
      }
      className="group relative border-l-2 border-blue-500/20 pb-5 pl-7 last:pb-1 dark:border-blue-500/15"
    >
      <div className="absolute -left-[14px] top-0 flex h-6 w-6 items-center justify-center rounded-full border-2 border-blue-500 bg-white text-blue-600 shadow-md transition-transform duration-300 group-hover:scale-110 dark:bg-gray-950 dark:text-blue-400">
        <Icon className="h-3 w-3" />
      </div>

      <div className="rounded-2xl border border-gray-200/70 bg-gray-50/80 p-3.5 shadow-sm transition-all duration-300 group-hover:-translate-y-0.5 group-hover:shadow-md dark:border-gray-800/70 dark:bg-gray-800/45">
        <div className="mb-1 text-[10px] font-black uppercase tracking-[0.18em] text-blue-600 dark:text-blue-400">
          {item.year}
        </div>
        <h5 className="text-sm font-extrabold text-gray-900 dark:text-white">{item.title}</h5>
        <p className="mt-1 text-[11px] leading-relaxed text-gray-600 dark:text-gray-400">{item.description}</p>
      </div>
    </motion.div>
  );
});
TimelineEntry.displayName = 'TimelineEntry';

const About = () => {
  const {
    profile,
    skills,
    experiences,
    projects,
    services,
    certificates,
    siteSettings,
    dataSource,
    isLoading,
  } = usePublicPortfolio();
  const { playClick, playHover, playWhoosh } = useSound();
  const shouldReduceMotion = useReducedMotion();
  const { isMobile, isLowPower } = useDeviceProfile();

  const [activeTab, setActiveTab] = useState<TabId>('story');
  const [terminalCmd, setTerminalCmd] = useState('whoami');
  const [threeDReady, setThreeDReady] = useState(false);
  const [isHovering3D, setIsHovering3D] = useState(false);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [force3D, setForce3D] = useState(() => {
    try {
      return localStorage.getItem(FORCE_3D_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const sectionRef = useRef<HTMLElement>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const smoothScroll = useSpring(scrollYProgress, {
    stiffness: 70,
    damping: 28,
    mass: 0.35,
  });

  const backgroundY = useTransform(
    smoothScroll,
    [0, 1],
    shouldReduceMotion || isLowPower ? [0, 0] : [20, -70],
  );

  const gridY = useTransform(
    smoothScroll,
    [0, 1],
    shouldReduceMotion || isLowPower ? [0, 0] : [30, -45],
  );

  // Dynamic Fun Stats derived strictly from live Supabase Profile or DB counts
  const dynamicStats: FunStat[] = useMemo(() => {
    const parseStat = (val?: string | null) => {
      if (!val) return null;
      const num = parseInt(val.replace(/[^0-9]/g, ''), 10);
      if (Number.isNaN(num)) return null;
      const suffix = val.replace(/[0-9]/g, '').trim();
      return { end: num, suffix };
    };

    const items: FunStat[] = [];
    const projStat = parseStat(profile?.projects_completed);
    items.push({
      end: projStat?.end ?? projects.length,
      suffix: projStat?.suffix ?? '',
      label: 'Published Projects',
      icon: Rocket,
      color: 'text-blue-500',
    });

    const yrsStat = parseStat(profile?.years_experience);
    if (yrsStat) {
      items.push({
        end: yrsStat.end,
        suffix: yrsStat.suffix,
        label: 'Years Experience',
        icon: Clock,
        color: 'text-purple-500',
      });
    } else {
      items.push({
        end: skills.length,
        suffix: '',
        label: 'Indexed Skills',
        icon: Code2,
        color: 'text-purple-500',
      });
    }

    const cliStat = parseStat(profile?.happy_clients);
    if (cliStat) {
      items.push({
        end: cliStat.end,
        suffix: cliStat.suffix,
        label: 'Global Clients',
        icon: Globe,
        color: 'text-emerald-500',
      });
    }

    const satStat = parseStat(profile?.satisfaction_rate);
    if (satStat) {
      items.push({
        end: satStat.end,
        suffix: satStat.suffix,
        label: 'Client Satisfaction',
        icon: Star,
        color: 'text-amber-500',
      });
    }

    return items;
  }, [profile, projects.length, skills.length]);

  // Dynamic Tech Categories derived directly from live Supabase Skills
  const dynamicTechCategories: TechCategory[] = useMemo(() => {
    if (!skills || skills.length === 0) return [];

    const categoriesMap: Record<string, { name: string; level: number }[]> = {};
    skills.forEach((s) => {
      const cat = s.category || 'Core Technologies';
      if (!categoriesMap[cat]) categoriesMap[cat] = [];
      categoriesMap[cat].push({ name: s.name, level: s.percentage });
    });

    const categoryKeys = Object.keys(categoriesMap);
    if (categoryKeys.length === 0) return [];

    const metaInfo: Record<string, { icon: React.ComponentType<{ className?: string }>; color: string; gradient: string }> = {
      frontend: { icon: Code2, color: 'text-blue-500', gradient: 'from-blue-500/20 to-cyan-500/20' },
      backend: { icon: Database, color: 'text-purple-500', gradient: 'from-purple-500/20 to-pink-500/20' },
      'ai/ml': { icon: Brain, color: 'text-emerald-500', gradient: 'from-emerald-500/20 to-teal-500/20' },
      mobile: { icon: Smartphone, color: 'text-amber-500', gradient: 'from-amber-500/20 to-orange-500/20' },
      cloud: { icon: Cloud, color: 'text-sky-500', gradient: 'from-sky-500/20 to-indigo-500/20' },
      devops: { icon: Workflow, color: 'text-orange-500', gradient: 'from-orange-500/20 to-amber-500/20' },
      databases: { icon: Database, color: 'text-cyan-500', gradient: 'from-cyan-500/20 to-blue-500/20' },
    };

    return categoryKeys.map((catKey) => {
      const lower = catKey.toLowerCase();
      const meta =
        metaInfo[lower] ||
        (lower.includes('front')
          ? metaInfo.frontend
          : lower.includes('back')
          ? metaInfo.backend
          : lower.includes('ai') || lower.includes('ml')
          ? metaInfo['ai/ml']
          : lower.includes('mobile') || lower.includes('app')
          ? metaInfo.mobile
          : lower.includes('cloud') || lower.includes('devops')
          ? metaInfo.devops
          : { icon: Code2, color: 'text-blue-500', gradient: 'from-blue-500/20 to-cyan-500/20' });

      return {
        name: catKey,
        icon: meta.icon,
        color: meta.color,
        gradient: meta.gradient,
        skills: categoriesMap[catKey].slice(0, 5),
      };
    });
  }, [skills]);

  // Dynamic Journey Timeline derived strictly from live Supabase Experiences
  const dynamicJourneyTimeline: TimelineItem[] = useMemo(() => {
    if (!experiences || experiences.length === 0) return [];

    const colors = [
      'from-blue-500 to-cyan-500',
      'from-purple-500 to-pink-500',
      'from-emerald-500 to-teal-500',
      'from-orange-500 to-amber-500',
      'from-indigo-500 to-violet-500',
    ];

    return experiences.slice(0, 6).map((exp, i) => ({
      year: exp.period || '',
      title: `${exp.title} • ${exp.company_or_school}`,
      description:
        exp.description ||
        (exp.achievements && exp.achievements.length > 0 ? exp.achievements.join(' ') : ''),
      icon: exp.type === 'education' ? GraduationCap : Rocket,
      color: colors[i % colors.length],
    }));
  }, [experiences]);

  const educationEntries = useMemo(
    () => experiences.filter((e) => e.type === 'education'),
    [experiences],
  );

  // Live preview terminal data computed directly from Supabase tables
  const liveTerminalOutputs = useMemo<Record<string, string>>(() => {
    const ownerHandle = profile?.name?.trim() || 'Not configured';
    const rolesList = profile?.titles?.length ? profile.titles.join(', ') : 'None configured';
    const stackByCat: Record<string, string[]> = {};
    skills.forEach((s) => {
      if (!stackByCat[s.category]) stackByCat[s.category] = [];
      stackByCat[s.category].push(s.name);
    });

    return {
      whoami: `Name: ${ownerHandle}\nRoles: ${rolesList}\nLocation: ${profile?.location || 'Remote'}\nAvailable: ${profile?.available_for_hire ? 'Open for inquiries' : 'Booked'}`,
      'cat stack.json': JSON.stringify(stackByCat, null, 2),
      'ls projects':
        projects.length > 0
          ? projects.map((p, idx) => `${idx + 1}. ${p.title} [${p.category}]`).join('\n')
          : 'No projects published in Supabase yet.',
      'services --active':
        services.length > 0
          ? services.map((s) => `• ${s.title} (${s.starting_price || 'Custom Quote'})`).join('\n')
          : 'No active services configured.',
    };
  }, [profile, skills, projects, services]);

  useEffect(() => {
    let cancelled = false;
    const delay = isLowPower ? 900 : 250;

    const timer = window.setTimeout(() => {
      if (!cancelled) setThreeDReady(true);
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isLowPower]);

  useEffect(() => {
    try {
      localStorage.setItem(FORCE_3D_KEY, String(force3D));
    } catch {
      // Preference persistence is optional.
    }
  }, [force3D]);

  // An explicit visitor request wins over the default lite experience.
  const show3D = force3D || (threeDReady && !isLowPower);

  const downloadCV = useCallback(() => {
    if (!profile?.resume_url) return;
    playClick();
    void analyticsAPI.track('cv_download', { source: 'about_section' });
    window.open(profile.resume_url, '_blank', 'noopener,noreferrer');
  }, [playClick, profile?.resume_url]);

  const tabs = useMemo(
    () => [
      { id: 'story' as const, label: 'Story', icon: User },
      { id: 'architecture' as const, label: 'Architecture', icon: Layers },
      { id: 'education' as const, label: 'Education', icon: GraduationCap },
      { id: 'philosophy' as const, label: 'Philosophy', icon: Sparkles },
      { id: 'toolkit' as const, label: 'Toolkit', icon: Terminal },
    ],
    [],
  );

  const selectTab = useCallback(
    (id: TabId) => {
      playWhoosh();
      setActiveTab(id);
      void analyticsAPI.track('section_view', { section: 'about', tab: id });
    },
    [playWhoosh],
  );

  /** Roving-tabindex keyboard model for the tab rail (WAI-ARIA tabs pattern). */
  const handleTabKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
      const lastIndex = tabs.length - 1;
      let nextIndex = index;
      if (event.key === 'ArrowRight') nextIndex = index === lastIndex ? 0 : index + 1;
      else if (event.key === 'ArrowLeft') nextIndex = index === 0 ? lastIndex : index - 1;
      else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = lastIndex;
      else return;

      event.preventDefault();
      const nextTab = tabs[nextIndex];
      selectTab(nextTab.id);
      requestAnimationFrame(() => {
        document.getElementById(`about-tab-${nextTab.id}`)?.focus();
      });
    },
    [selectTab, tabs],
  );

  const capabilityItems = useMemo(() => {
    const customCaps = siteSettings?.about_capabilities ?? [];
    if (customCaps.length > 0) {
      return customCaps.map((c) => ({ label: c.title, icon: Sparkles }));
    }
    if (services.length > 0) {
      return services.slice(0, 6).map((s) => ({ label: s.title, icon: Code2 }));
    }
    return dynamicTechCategories.slice(0, 6).map((c) => ({ label: c.name, icon: c.icon }));
  }, [siteSettings?.about_capabilities, services, dynamicTechCategories]);

  return (
    <section
      ref={sectionRef}
      id="about"
      className="relative isolate min-h-dvh overflow-hidden bg-gradient-to-b from-gray-100 via-gray-50 to-gray-100 px-4 py-16 transition-colors duration-300 sm:px-6 sm:py-24 lg:px-8 dark:from-gray-950 dark:via-gray-950 dark:to-gray-900"
    >
      {/* Scroll-linked visual field. It moves as one system instead of many independent loops. */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        style={{ y: backgroundY }}
      >
        <div className="absolute left-[4%] top-20 h-56 w-56 rounded-full bg-blue-500/10 blur-[90px] sm:h-80 sm:w-80" />
        <div className="absolute right-[2%] top-[42%] h-64 w-64 rounded-full bg-purple-500/10 blur-[105px] sm:h-96 sm:w-96" />
        <div className="absolute bottom-10 left-[28%] h-56 w-56 rounded-full bg-emerald-500/8 blur-[100px]" />
      </motion.div>

      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.045] dark:opacity-[0.025]"
        style={{ y: gridY }}
      >
        <div
          className="h-[125%] w-full"
          style={{
            backgroundImage:
              'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
            backgroundSize: isMobile ? '42px 42px' : '56px 56px',
          }}
        />
      </motion.div>

      <div className="relative z-10 mx-auto w-full max-w-7xl">
        {/* Header */}
        <Reveal className="mx-auto mb-10 max-w-3xl text-center sm:mb-14">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-500/20 bg-blue-500/10 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-blue-600 backdrop-blur-md dark:text-blue-400">
            <Sparkles className="h-3.5 w-3.5" />
            Engineering • AI • Automation
          </div>

          <h2 className="text-3xl font-black tracking-tight text-gray-950 sm:text-5xl md:text-6xl dark:text-white">
            About{' '}
            <span className="bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500 bg-clip-text text-transparent">
              {profile?.name || 'Portfolio'}
            </span>
          </h2>

          <p className="mx-auto mt-4 max-w-2xl text-xs leading-6 text-gray-600 sm:text-sm md:text-base dark:text-gray-400">
            {profile?.tagline || profile?.bio || ''}
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[9px] font-black uppercase tracking-wider sm:text-[10px]">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${
                dataSource === 'live'
                  ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400'
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {isLoading
                ? 'Syncing Supabase'
                : dataSource === 'live'
                  ? 'Live Supabase data'
                  : dataSource === 'partial'
                    ? 'Partial live data'
                    : 'Cached snapshot'}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/20 bg-blue-500/10 px-2.5 py-1 text-blue-600 dark:text-blue-400">
              <Shield className="h-3 w-3" /> RLS secured
            </span>
          </div>
        </Reveal>

        {/* Main split layout */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Left identity / 3D */}
          <Reveal className="lg:col-span-5" delay={0.05}>
            <div className="space-y-4">
              <Tilt
                tiltMaxAngleX={isMobile || isLowPower ? 0 : 5}
                tiltMaxAngleY={isMobile || isLowPower ? 0 : 5}
                perspective={1100}
                scale={isMobile || isLowPower ? 1 : 1.012}
                transitionSpeed={650}
                tiltEnable={!isHovering3D && !isMobile && !isLowPower && !shouldReduceMotion}
                glareEnable={!isHovering3D && !isMobile && !isLowPower && !shouldReduceMotion}
                glareMaxOpacity={0.08}
              >
                <div className="group relative overflow-hidden rounded-[1.7rem] border border-gray-200/70 bg-white/80 p-4 shadow-2xl shadow-gray-300/25 backdrop-blur-xl sm:p-6 dark:border-gray-800/70 dark:bg-gray-900/75 dark:shadow-black/25">
                  <div className="pointer-events-none absolute -right-20 -top-20 h-52 w-52 rounded-full bg-blue-500/10 blur-3xl transition-transform duration-700 group-hover:scale-125" />

                  <div
                    className="group/canvas relative mb-5 overflow-hidden rounded-2xl border border-blue-500/30 bg-slate-950 shadow-inner"
                    onMouseEnter={() => setIsHovering3D(true)}
                    onMouseLeave={() => setIsHovering3D(false)}
                    onTouchStart={() => setIsHovering3D(true)}
                    onTouchEnd={() => setIsHovering3D(false)}
                  >
                    {/* Top Left Studio Status Badge */}
                    <div className="pointer-events-none absolute left-3 top-3 z-20 flex items-center gap-1.5 rounded-full border border-white/10 bg-black/60 px-2.5 py-1 text-[9px] font-bold text-white shadow-sm backdrop-blur-md">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                      {show3D ? '3D Studio Office' : 'Studio Snapshot'}
                    </div>

                    {/* Top Right: Interactive 3D Badge & Reset Button */}
                    <div className="absolute right-3 top-3 z-20 flex items-center gap-1.5">
                      <div className="pointer-events-none flex items-center gap-1.5 rounded-full border border-white/10 bg-black/60 px-2.5 py-1 text-[9px] font-semibold text-blue-300 shadow-sm backdrop-blur-md">
                        <Globe className="h-3 w-3 text-blue-400" />
                        <span>
                          {show3D ? (isLowPower ? 'Lite 3D' : 'Interactive 3D') : 'Lite View'}
                        </span>
                      </div>

                      {show3D && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            playClick();
                            setResetTrigger((prev) => prev + 1);
                          }}
                          title="Reset to Front View"
                          aria-label="Reset 3D view"
                          className="flex h-6 w-6 items-center justify-center rounded-full border border-white/10 bg-black/60 text-gray-300 shadow-sm backdrop-blur-md transition hover:bg-black/80 hover:text-white active:scale-95"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    <div
                      className={`w-full ${show3D ? 'h-64 sm:h-72 md:h-80' : 'h-44 sm:h-56 md:h-64'}`}
                    >
                      {show3D ? (
                        <Suspense
                          fallback={
                            <div className="flex h-full items-center justify-center bg-slate-950">
                              <div className="text-center">
                                <Cpu className="mx-auto h-7 w-7 animate-pulse text-blue-400" />
                                <p className="mt-2 text-[10px] font-semibold text-gray-400">
                                  Loading 3D Studio…
                                </p>
                              </div>
                            </div>
                          }
                        >
                          <ComputersCanvas
                            isInView={true}
                            resetTrigger={resetTrigger}
                            quality={isLowPower ? 'lite' : 'full'}
                          />
                        </Suspense>
                      ) : (
                        <div className="relative flex h-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-slate-950 via-blue-950/60 to-purple-950/50 px-4 text-center">
                          <div
                            aria-hidden
                            className="pointer-events-none absolute inset-0 opacity-40"
                            style={{
                              backgroundImage:
                                'radial-gradient(circle at 30% 20%, rgba(59,130,246,0.35), transparent 45%), radial-gradient(circle at 75% 70%, rgba(168,85,247,0.3), transparent 45%)',
                            }}
                          />
                          <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl border border-blue-500/30 bg-blue-500/10">
                            <Cpu className="h-5 w-5 text-blue-400" />
                          </div>
                          <p className="relative mt-2 text-[11px] font-bold text-gray-200">
                            Lite studio view
                          </p>
                          <p className="relative mt-0.5 max-w-[240px] text-[9px] leading-4 text-gray-400">
                            3D is paused to keep this phone fast and save battery.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              playClick();
                              setForce3D(true);
                            }}
                            className="relative mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-500/15 px-3 py-1.5 text-[10px] font-bold text-blue-300 transition-all hover:bg-blue-500/25 active:scale-95"
                          >
                            <Eye className="h-3 w-3" /> Load 3D preview
                          </button>
                          <p className="relative mt-1 text-[8px] text-gray-500">
                            May be slower on budget devices
                          </p>
                        </div>
                      )}
                    </div>

                    {show3D && force3D && isLowPower && (
                      <button
                        type="button"
                        onClick={() => {
                          playClick();
                          setForce3D(false);
                        }}
                        className="absolute bottom-2 left-1/2 z-20 -translate-x-1/2 rounded-full border border-white/15 bg-black/70 px-2.5 py-1 text-[9px] font-bold text-white backdrop-blur-md transition-colors hover:bg-black/85"
                      >
                        Lite 3D · Turn off
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-3.5">
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl bg-gradient-to-tr from-blue-500 to-purple-500 p-0.5 shadow-lg">
                      {profile?.avatar_url ? (
                        <img
                          src={profile.avatar_url}
                          alt={profile?.name || 'Profile avatar'}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full rounded-[14px] object-cover"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      ) : (
                        <div className="h-full w-full rounded-[14px] bg-slate-900 flex items-center justify-center text-white font-black text-lg">
                          {(profile?.name || 'P').charAt(0).toUpperCase()}
                        </div>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="mb-1 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-black uppercase tracking-wider text-blue-500">
                          {profile?.titles?.[0] || 'Engineering Profile'}
                        </span>
                        {profile?.years_experience && (
                          <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-bold text-emerald-500">
                            {profile.years_experience} Yrs
                          </span>
                        )}
                      </div>
                      <h3 className="truncate text-lg font-black text-gray-950 sm:text-xl dark:text-white">
                        {profile?.name || 'Profile'}
                      </h3>
                    </div>
                  </div>

                  <p className="mt-4 text-xs leading-6 text-gray-600 dark:text-gray-400">
                    {profile?.bio || ''}
                  </p>

                  {/* Live facts: everything here comes from Supabase profile /
                      site settings, so the card stays truthful without edits. */}
                  <div className="mt-4 grid grid-cols-2 gap-1.5">
                    {[
                      {
                        icon: CircleDot,
                        label: profile?.available_for_hire ? 'Available for work' : 'Currently booked',
                        tone: profile?.available_for_hire ? 'text-emerald-500' : 'text-amber-500',
                      },
                      ...(profile?.location
                        ? [{ icon: MapPin, label: profile.location, tone: 'text-blue-500' }]
                        : []),
                      ...(siteSettings?.working_hours
                        ? [{ icon: Clock, label: siteSettings.working_hours, tone: 'text-purple-500' }]
                        : []),
                      ...(siteSettings?.timezone
                        ? [{ icon: Globe, label: siteSettings.timezone, tone: 'text-cyan-500' }]
                        : []),
                    ]
                      .slice(0, 4)
                      .map(({ icon: FactIcon, label, tone }) => (
                        <div
                          key={label}
                          title={label}
                          className="flex min-w-0 items-center gap-1.5 rounded-lg border border-gray-200/60 bg-gray-50/70 px-2 py-1.5 text-[9px] font-bold text-gray-600 dark:border-gray-700/60 dark:bg-gray-800/40 dark:text-gray-300"
                        >
                          <FactIcon className={`h-3 w-3 shrink-0 ${tone}`} />
                          <span className="truncate">{label}</span>
                        </div>
                      ))}
                  </div>

                  {(profile?.resume_url || profile?.location) && (
                    <div className="mt-5 flex flex-col gap-2.5 border-t border-gray-100 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-gray-800">
                      {profile?.resume_url ? (
                        <motion.button
                          whileTap={{ scale: 0.96 }}
                          onClick={downloadCV}
                          onMouseEnter={playHover}
                          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-blue-500/20 transition hover:from-blue-700 hover:to-indigo-700 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download CV
                        </motion.button>
                      ) : <div />}

                      {profile?.location && (
                        <span className="text-center text-[11px] font-semibold text-gray-500 sm:text-right dark:text-gray-400">
                          {profile.location}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-3 flex items-center gap-2">
                    {[
                      { href: profile?.github, label: 'GitHub profile', Icon: Github },
                      { href: profile?.linkedin, label: 'LinkedIn profile', Icon: Linkedin },
                      { href: profile?.twitter, label: 'Twitter profile', Icon: Twitter },
                    ].map(({ href, label, Icon: SocialIcon }) =>
                      href ? (
                        <a
                          key={label}
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={label}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 transition-colors hover:border-blue-400 hover:text-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400"
                        >
                          <SocialIcon className="h-3.5 w-3.5" />
                        </a>
                      ) : null,
                    )}
                  </div>
                </div>
              </Tilt>

              {/* Capability matrix */}
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { icon: Target, label: 'Pixel-Perfect UI' },
                  { icon: Zap, label: 'Performance First' },
                  { icon: Shield, label: 'Secure Architecture' },
                  { icon: Bot, label: 'Practical AI' },
                ].map(({ icon: Icon, label }, index) => (
                  <motion.div
                    key={label}
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{ delay: index * 0.05 }}
                    whileHover={shouldReduceMotion || isMobile ? undefined : { y: -2 }}
                    className="flex min-w-0 items-center gap-2 rounded-xl border border-gray-200/70 bg-white/65 p-3 text-[10px] font-bold text-gray-700 backdrop-blur dark:border-gray-800/70 dark:bg-gray-900/60 dark:text-gray-300"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-blue-500" />
                    <span className="truncate">{label}</span>
                  </motion.div>
                ))}
              </div>
            </div>
          </Reveal>

          {/* Right interactive content */}
          <Reveal className="lg:col-span-7" delay={0.1}>
            <div className="space-y-4">
              {/* Scrollable tab rail on phones: prevents wrapping explosion */}
              <div
                role="tablist"
                aria-label="About sections"
                className="scrollbar-none flex snap-x gap-1.5 overflow-x-auto rounded-2xl border border-gray-200/70 bg-gray-200/60 p-1 backdrop-blur-md dark:border-gray-800/70 dark:bg-gray-800/60"
              >
                {tabs.map(({ id, label, icon: Icon }, index) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      id={`about-tab-${id}`}
                      role="tab"
                      aria-selected={active}
                      aria-controls={`about-panel-${id}`}
                      tabIndex={active ? 0 : -1}
                      onClick={() => selectTab(id)}
                      onKeyDown={(event) => handleTabKeyDown(event, index)}
                      onMouseEnter={playHover}
                      className={`relative flex min-h-10 shrink-0 snap-start items-center gap-1.5 overflow-hidden rounded-xl px-3 text-[11px] font-bold transition-colors duration-200 sm:text-xs ${active
                        ? 'text-white'
                        : 'text-gray-600 hover:bg-white/60 hover:text-gray-950 dark:text-gray-400 dark:hover:bg-gray-700/50 dark:hover:text-white'
                        }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="about-tab-pill"
                          aria-hidden
                          className="absolute inset-0 rounded-xl bg-blue-600 shadow-md shadow-blue-500/20"
                          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                        />
                      )}
                      <Icon className="relative z-10 h-3.5 w-3.5" />
                      <span className="relative z-10">{label}</span>
                    </button>
                  );
                })}
              </div>

              <div
                id={`about-panel-${activeTab}`}
                role="tabpanel"
                aria-labelledby={`about-tab-${activeTab}`}
                tabIndex={0}
                className="min-h-[340px] rounded-[1.7rem] border border-gray-200/80 bg-white/90 p-4 shadow-2xl shadow-gray-300/20 backdrop-blur-xl outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 sm:min-h-[390px] sm:p-7 dark:border-gray-800/80 dark:bg-gray-900/90 dark:shadow-black/20"
              >
                <AnimatePresence mode="wait" initial={false}>
                  {activeTab === 'story' && (
                    <motion.div
                      key="story"
                      initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -10 }}
                      transition={{ duration: shouldReduceMotion ? 0 : 0.3 }}
                      className="space-y-6"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <Rocket className="h-4 w-4 text-blue-500" />
                          <h4 className="text-base font-black text-gray-950 sm:text-lg dark:text-white">
                            From Ideas to Production Systems
                          </h4>
                        </div>
                        <p className="mt-2 text-xs leading-6 text-gray-600 sm:text-sm dark:text-gray-400">
                          {profile?.about_story ||
                            'I focus on turning difficult business and technical requirements into reliable digital products. My work combines web engineering, AI, automation, data, and thoughtful UX rather than treating them as isolated technologies.'}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-2 border-y border-gray-100 py-4 sm:grid-cols-2 dark:border-gray-800">
                        {capabilityItems.map(({ label, icon: Icon }) => (
                          <div key={label} className="flex items-center gap-2 text-[11px] font-bold text-gray-800 dark:text-gray-200">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                            <Icon className="h-3.5 w-3.5 shrink-0 text-blue-500" />
                            <span>{label}</span>
                          </div>
                        ))}
                      </div>

                      <div>
                        <div className="mb-3 flex items-center gap-2 text-xs font-black text-gray-950 dark:text-white">
                          <Clock className="h-3.5 w-3.5 text-blue-500" />
                          Engineering Journey
                        </div>
                        <div>
                          {dynamicJourneyTimeline.length > 0 ? (
                            dynamicJourneyTimeline.map((item, index) => (
                              <TimelineEntry
                                key={item.year + item.title}
                                item={item}
                                index={index}
                                reducedMotion={Boolean(shouldReduceMotion)}
                              />
                            ))
                          ) : (
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                              Career milestones will appear once published in the Experience CMS manager.
                            </p>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {activeTab === 'architecture' && (
                    <motion.div
                      key="architecture"
                      initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -10 }}
                      transition={{ duration: shouldReduceMotion ? 0 : 0.3 }}
                      className="space-y-5"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <Layers className="h-4 w-4 text-purple-500" />
                          <h4 className="text-base font-black text-gray-950 sm:text-lg dark:text-white">
                            Engineering Architecture
                          </h4>
                        </div>
                        <p className="mt-1.5 text-xs leading-5 text-gray-600 dark:text-gray-400">
                          Modular components, typed data flow, resilient APIs, measurable performance, and AI workflows designed around real use cases.
                        </p>
                      </div>

                      {dynamicTechCategories.length > 0 ? (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {dynamicTechCategories.map((category, categoryIndex) => {
                            const Icon = category.icon;
                            return (
                              <div
                                key={category.name}
                                className="rounded-2xl border border-gray-200/70 bg-gray-50/80 p-3.5 dark:border-gray-800/70 dark:bg-gray-800/45"
                              >
                                <div className="mb-3 flex items-center gap-2">
                                  <Icon className={`h-4 w-4 ${category.color}`} />
                                  <span className="text-xs font-black text-gray-900 dark:text-white">
                                    {category.name}
                                  </span>
                                </div>
                                <div className="space-y-2.5">
                                  {category.skills.map((skill, skillIndex) => (
                                    <SkillProgressBar
                                      key={skill.name}
                                      name={skill.name}
                                      level={skill.level}
                                      delay={categoryIndex + skillIndex}
                                    />
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Technical skills grouped by architecture domain will appear once skills are published in Supabase.
                        </p>
                      )}
                    </motion.div>
                  )}

                  {activeTab === 'education' && (
                    <motion.div
                      key="education"
                      initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -10 }}
                      transition={{ duration: shouldReduceMotion ? 0 : 0.3 }}
                      className="space-y-5"
                    >
                      <div className="flex items-center gap-2">
                        <GraduationCap className="h-4 w-4 text-blue-500" />
                        <h4 className="text-base font-black text-gray-950 sm:text-lg dark:text-white">
                          Education & Verified Credentials
                        </h4>
                      </div>

                      {educationEntries.length > 0 ? (
                        <div className="space-y-3">
                          {educationEntries.map((edu) => (
                            <div
                              key={edu.id}
                              className="rounded-2xl border border-blue-200/60 bg-gradient-to-r from-blue-50 to-indigo-50 p-4 dark:border-blue-800/40 dark:from-blue-950/30 dark:to-indigo-950/30"
                            >
                              <div className="flex items-start gap-3">
                                <div className="rounded-xl bg-blue-600 p-2 text-white shadow-lg shadow-blue-500/20">
                                  <GraduationCap className="h-5 w-5" />
                                </div>
                                <div className="min-w-0">
                                  <h5 className="text-sm font-black text-blue-700 dark:text-blue-300">
                                    {edu.title}
                                  </h5>
                                  <div className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 mt-0.5">
                                    {edu.company_or_school}{edu.period ? ` · ${edu.period}` : ''}
                                  </div>
                                  {edu.description && (
                                    <p className="mt-1.5 text-xs leading-5 text-gray-600 dark:text-gray-400">
                                      {edu.description}
                                    </p>
                                  )}
                                </div>
                              </div>
                              {edu.technologies && edu.technologies.length > 0 && (
                                <div className="mt-3 flex flex-wrap gap-1.5">
                                  {edu.technologies.map((subject) => (
                                    <span
                                      key={subject}
                                      className="rounded-full border border-blue-500/20 bg-blue-500/10 px-2.5 py-1 text-[9px] font-bold text-blue-600 dark:text-blue-400"
                                    >
                                      {subject}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          No education milestones published in Supabase yet.
                        </p>
                      )}

                      {certificates.length > 0 && (
                        <div>
                          <div className="mb-2 flex items-center gap-1.5 text-xs font-black text-gray-900 dark:text-white">
                            <Award className="h-3.5 w-3.5 text-amber-500" />
                            Recent Certifications ({certificates.length})
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {certificates.slice(0, 4).map((cert) => (
                              <div
                                key={cert.id}
                                className="flex items-center justify-between gap-2 rounded-xl border border-gray-200/70 bg-gray-50/80 p-3 dark:border-gray-800/70 dark:bg-gray-800/50"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-gray-800 dark:text-gray-200 truncate">{cert.title}</div>
                                  <div className="text-[10px] text-gray-500 truncate">{cert.issuer}</div>
                                </div>
                                <span className="text-[10px] font-bold text-amber-500 shrink-0">{cert.year}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}

                  {activeTab === 'philosophy' && (
                    <motion.div
                      key="philosophy"
                      initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -10 }}
                      transition={{ duration: shouldReduceMotion ? 0 : 0.3 }}
                      className="space-y-5"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <Sparkles className="h-4 w-4 text-purple-500" />
                          <h4 className="text-base font-black text-gray-950 sm:text-lg dark:text-white">
                            Engineering Philosophy
                          </h4>
                        </div>
                        {profile?.about_philosophy && (
                          <p className="mt-1.5 text-xs leading-5 text-gray-600 dark:text-gray-400">
                            {profile.about_philosophy}
                          </p>
                        )}
                      </div>

                      {siteSettings?.philosophy_cards && siteSettings.philosophy_cards.length > 0 ? (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {siteSettings.philosophy_cards.map((card) => (
                            <motion.div
                              key={`${card.number}-${card.title}`}
                              whileHover={shouldReduceMotion || isMobile ? undefined : { y: -3 }}
                              className="rounded-2xl border border-gray-200/70 bg-gray-50/80 p-4 shadow-sm transition-shadow hover:shadow-md dark:border-gray-800/70 dark:bg-gray-800/45"
                            >
                              <div className="flex items-center gap-2.5">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-purple-600 text-white text-xs font-black">
                                  {card.number}
                                </div>
                                <h5 className="text-xs font-black text-gray-900 sm:text-sm dark:text-white">
                                  {card.title}
                                </h5>
                              </div>
                              <p className="mt-2 text-[11px] leading-5 text-gray-600 dark:text-gray-400">
                                {card.description}
                              </p>
                            </motion.div>
                          ))}
                        </div>
                      ) : !profile?.about_philosophy ? (
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Engineering principles can be edited in Admin → Site Settings & SEO.
                        </p>
                      ) : null}
                    </motion.div>
                  )}

                  {activeTab === 'toolkit' && (
                    <motion.div
                      key="toolkit"
                      initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -10 }}
                      transition={{ duration: shouldReduceMotion ? 0 : 0.3 }}
                      className="space-y-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <Terminal className="h-4 w-4 text-emerald-500" />
                          <h4 className="text-base font-black text-gray-950 sm:text-lg dark:text-white">
                            Live Database Inspector
                          </h4>
                        </div>
                        <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">
                          Inspect live portfolio summary data queried directly from Supabase.
                        </p>
                      </div>

                      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                        {Object.keys(liveTerminalOutputs).map((cmd) => (
                          <button
                            key={cmd}
                            onClick={() => {
                              playClick();
                              setTerminalCmd(cmd);
                            }}
                            className={`shrink-0 rounded-xl px-3 py-1.5 font-mono text-[10px] font-bold transition ${terminalCmd === cmd
                              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
                              : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
                              }`}
                          >
                            $ {cmd}
                          </button>
                        ))}
                      </div>

                      <div className="overflow-hidden rounded-2xl border border-gray-800 bg-[#090d16] font-mono shadow-2xl">
                        <div className="flex items-center justify-between border-b border-gray-800 bg-[#0f172a] px-3 py-2.5 sm:px-4">
                          <div className="flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
                            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                            <span className="ml-1.5 text-[9px] font-bold text-gray-400">visitor@portfolio</span>
                          </div>
                          <span className="rounded border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-bold text-emerald-400">
                            ● LIVE DB
                          </span>
                        </div>

                        <div className="max-h-60 overflow-y-auto p-4 text-[10px] leading-5 text-gray-300">
                          <div className="mb-2 flex flex-wrap gap-1.5 text-emerald-400">
                            <span>visitor@portfolio:~$</span>
                            <span className="break-all text-white">{terminalCmd}</span>
                          </div>
                          <pre className="whitespace-pre-wrap break-words text-blue-200/90">
                            {liveTerminalOutputs[terminalCmd] || ''}
                          </pre>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </Reveal>
        </div>

        {/* Stats */}
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          className="mt-8 grid grid-cols-2 gap-3 sm:mt-10 sm:grid-cols-4 sm:gap-4"
        >
          {dynamicStats.map((stat) => (
            <StatCounter key={stat.label} stat={stat} />
          ))}
        </motion.div>

        {/* Bottom engineering principles */}
        <Reveal className="mt-8 sm:mt-12" delay={0.05}>
          <div className="relative overflow-hidden rounded-[1.7rem] border border-gray-200/70 bg-white/70 p-5 shadow-xl backdrop-blur-xl sm:p-7 dark:border-gray-800/70 dark:bg-gray-900/65">
            <div className="grid grid-cols-1 items-center gap-5 md:grid-cols-[1fr_auto]">
              <div>
                <div className="mb-2 inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-blue-500">
                  <Workflow className="h-3.5 w-3.5" />
                  Build • Automate • Scale
                </div>
                <h3 className="text-xl font-black tracking-tight text-gray-950 sm:text-2xl dark:text-white">
                  Engineering with a measurable purpose.
                </h3>
                <p className="mt-2 max-w-2xl text-xs leading-5 text-gray-600 sm:text-sm dark:text-gray-400">
                  The goal is not to add technology for appearance. The goal is to create software that is reliable, fast, maintainable, useful, and ready to grow.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 md:justify-end">
                {['Responsive', 'Performance', 'Security', 'AI-ready'].map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-[10px] font-bold text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
                  >
                    <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                    {item}
                  </span>
                ))}
              </div>
            </div>

            <div className="pointer-events-none absolute -bottom-16 -right-16 h-40 w-40 rounded-full bg-blue-500/10 blur-3xl" />
          </div>
        </Reveal>
      </div>
    </section>
  );
};

export default About;
