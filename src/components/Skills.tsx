import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Tilt from 'react-parallax-tilt';
import {
  Search,
  Sparkles,
  Cpu,
  Globe,
  LayoutGrid,
  BarChart3,
  SlidersHorizontal,
  X,
  ArrowUpDown,
  Award,
  Clock,
  ShieldCheck,
  TrendingUp,
  Radio,
  Zap,
  Flame,
} from 'lucide-react';
import { usePublicPortfolio } from '../context/PortfolioContext';
import { useSound } from '../context/SoundContext';
import { useDeviceCapabilities } from '../context/DeviceCapabilitiesContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { lockScroll, unlockScroll } from '../lib/scrollLock';
import type { Skill } from '../api/services';
import { getSkillLevelFromPercentage } from '../lib/utils';
import SkillsSphere3D from './3D/SkillsSphere3D';
import TechMarquee from './common/TechMarquee';
import TechIcon from './common/TechIcon';

type ViewMode = 'cosmos' | 'grid' | 'matrix';
type SortOption = 'percentage-desc' | 'percentage-asc' | 'name-asc' | 'featured' | 'experience';
type TierOption = 'all' | 'expert' | 'advanced' | 'intermediate' | 'beginner';

const Skills: React.FC = () => {
  const { skills } = usePublicPortfolio();
  const { playClick, playHover, playWhoosh } = useSound();
  const { enable3D, tier, reducedMotion, isTouch } = useDeviceCapabilities();
  // Only capable, fine-pointer devices pay for the 3D tilt.
  const canTilt = !isTouch && !reducedMotion && tier !== 'low';

  const [viewMode, setViewMode] = useState<ViewMode>(enable3D ? 'cosmos' : 'grid');

  // A capability change (rotation, reduced motion, data saver) must never leave
  // the user staring at an unmounted 3D canvas.
  useEffect(() => {
    if (!enable3D) setViewMode((previous) => (previous === 'cosmos' ? 'grid' : previous));
  }, [enable3D]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortOption>('percentage-desc');
  const [selectedTier, setSelectedTier] = useState<TierOption>('all');
  const [activeModalSkill, setActiveModalSkill] = useState<Skill | null>(null);

  const handleCloseSkillModal = useCallback(() => {
    setActiveModalSkill(null);
  }, []);

  const modalRef = useFocusTrap<HTMLDivElement>(Boolean(activeModalSkill), {
    onEscape: handleCloseSkillModal,
    initialFocus: '[data-skill-close]',
  });

  useEffect(() => {
    if (!activeModalSkill) return;
    lockScroll('skill-inspection-modal');
    return () => unlockScroll('skill-inspection-modal');
  }, [activeModalSkill]);

  // Extract unique categories
  const categories = useMemo(() => {
    const set = new Set<string>();
    skills.forEach((s) => {
      if (s.category) set.add(s.category);
    });
    return ['All', ...Array.from(set)];
  }, [skills]);

  // Dynamic counts per category
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: skills.length };
    skills.forEach((s) => {
      counts[s.category] = (counts[s.category] || 0) + 1;
    });
    return counts;
  }, [skills]);

  // Overall analytics metrics
  const stats = useMemo(() => {
    if (!skills.length) return { total: 0, avgMastery: 0, expertCount: 0, categoriesCount: 0 };
    const total = skills.length;
    const avgMastery = Math.round(skills.reduce((acc, s) => acc + (s.percentage || 0), 0) / total);
    const expertCount = skills.filter((s) => (s.percentage || 0) >= 90).length;
    const categoriesCount = new Set(skills.map((s) => s.category).filter(Boolean)).size;
    return { total, avgMastery, expertCount, categoriesCount };
  }, [skills]);

  // Filter and sort skills
  const filteredAndSortedSkills = useMemo(() => {
    return skills
      .filter((skill) => {
        const category = skill.category || 'Other';
        const percentage = skill.percentage || 0;
        const query = searchQuery.toLowerCase();

        const matchesCategory =
          selectedCategory === 'All' || category.toLowerCase() === selectedCategory.toLowerCase();

        const matchesSearch =
          skill.name.toLowerCase().includes(query) ||
          category.toLowerCase().includes(query) ||
          (skill.level && skill.level.toLowerCase().includes(query));

        let matchesTier = true;
        if (selectedTier === 'expert') matchesTier = percentage >= 90;
        else if (selectedTier === 'advanced') matchesTier = percentage >= 80 && percentage < 90;
        else if (selectedTier === 'intermediate') matchesTier = percentage >= 50 && percentage < 80;
        else if (selectedTier === 'beginner') matchesTier = percentage < 50;

        return matchesCategory && matchesSearch && matchesTier;
      })
      .sort((a, b) => {
        if (sortBy === 'percentage-desc') return (b.percentage || 0) - (a.percentage || 0);
        if (sortBy === 'percentage-asc') return (a.percentage || 0) - (b.percentage || 0);
        if (sortBy === 'name-asc') return a.name.localeCompare(b.name);
        if (sortBy === 'featured') return (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
        if (sortBy === 'experience') {
          const yrsA = parseInt(a.years_experience || '0', 10) || 0;
          const yrsB = parseInt(b.years_experience || '0', 10) || 0;
          return yrsB - yrsA;
        }
        return 0;
      });
  }, [skills, selectedCategory, searchQuery, sortBy, selectedTier]);

  // Grouped by category for Matrix View
  const groupedSkills = useMemo(() => {
    const map: Record<string, Skill[]> = {};
    filteredAndSortedSkills.forEach((s) => {
      const category = s.category || 'Other';
      if (!map[category]) map[category] = [];
      map[category].push(s);
    });
    return map;
  }, [filteredAndSortedSkills]);

  // Active Category Telemetry summary for Cosmos view
  const activeCategorySummary = useMemo(() => {
    const cat = selectedCategory === 'All' ? 'Complete Cosmos' : selectedCategory;
    const catSkills =
      selectedCategory === 'All'
        ? skills
        : skills.filter((s) => s.category.toLowerCase() === selectedCategory.toLowerCase());
    const count = catSkills.length;
    const avg = count
      ? Math.round(catSkills.reduce((acc, s) => acc + (s.percentage || 0), 0) / count)
      : 0;
    const topSkill = catSkills.slice().sort((a, b) => b.percentage - a.percentage)[0]?.name || 'N/A';
    return { name: cat, count, avg, topSkill };
  }, [skills, selectedCategory]);

  const getCategoryGradient = (category: string) => {
    const norm = (category || '').toLowerCase();
    if (norm.includes('front')) {
      return {
        gradient: 'from-cyan-400 via-blue-500 to-indigo-500',
        border: 'border-cyan-500/40',
        glow: 'rgba(6, 182, 212, 0.25)',
        badge: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30',
        planetAlias: 'Cybele-Prime',
      };
    }
    if (norm.includes('back')) {
      return {
        gradient: 'from-emerald-400 via-teal-500 to-green-600',
        border: 'border-emerald-500/40',
        glow: 'rgba(16, 185, 129, 0.25)',
        badge: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
        planetAlias: 'Terracore-VII',
      };
    }
    if (norm.includes('ai') || norm.includes('ml')) {
      return {
        gradient: 'from-purple-400 via-pink-500 to-rose-500',
        border: 'border-purple-500/40',
        glow: 'rgba(168, 85, 247, 0.25)',
        badge: 'bg-purple-500/10 text-purple-300 border-purple-500/30',
        planetAlias: 'Singularity-X',
      };
    }
    if (norm.includes('mobile')) {
      return {
        gradient: 'from-sky-400 via-blue-500 to-cyan-500',
        border: 'border-sky-500/40',
        glow: 'rgba(14, 165, 233, 0.25)',
        badge: 'bg-sky-500/10 text-sky-300 border-sky-500/30',
        planetAlias: 'Aetheria-IV',
      };
    }
    if (norm.includes('database') || norm.includes('data')) {
      return {
        gradient: 'from-amber-400 via-orange-500 to-yellow-600',
        border: 'border-amber-500/40',
        glow: 'rgba(245, 158, 11, 0.25)',
        badge: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
        planetAlias: 'Chronos-Titan',
      };
    }
    if (norm.includes('devops') || norm.includes('cloud')) {
      return {
        gradient: 'from-rose-400 via-red-500 to-orange-600',
        border: 'border-rose-500/40',
        glow: 'rgba(244, 63, 94, 0.25)',
        badge: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
        planetAlias: 'Vulkan-Forge',
      };
    }
    return {
      gradient: 'from-indigo-400 via-purple-500 to-pink-500',
      border: 'border-indigo-500/40',
      glow: 'rgba(99, 102, 241, 0.25)',
      badge: 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30',
      planetAlias: 'Celestial-Orb',
    };
  };

  const handleOpenSkillModal = (skill: Skill) => {
    playClick();
    setActiveModalSkill(skill);
  };

  const handleCategorySelect = (category: string) => {
    playWhoosh();
    setSelectedCategory(category);
  };

  const handleResetFilters = () => {
    playWhoosh();
    setSelectedCategory('All');
    setSearchQuery('');
    setSelectedTier('all');
    setSortBy('percentage-desc');
  };

  return (
    <section
      id="skills"
      className="min-h-dvh py-12 sm:py-16 lg:py-20 px-3 sm:px-5 lg:px-8 relative overflow-hidden bg-[#030712] text-white selection:bg-cyan-500 selection:text-black"
    >
      {/* Background Cosmic Glow Gradients */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] sm:w-[600px] lg:w-[900px] h-[250px] sm:h-[350px] bg-gradient-to-r from-blue-600/15 via-purple-600/15 to-cyan-500/15 blur-[80px] sm:blur-[120px] pointer-events-none -z-10" />
      <div className="absolute bottom-10 right-5 w-[200px] sm:w-[400px] h-[200px] sm:h-[400px] bg-indigo-600/10 blur-[80px] sm:blur-[130px] pointer-events-none -z-10" />

      <div className="relative z-10 max-w-7xl mx-auto w-full space-y-5 sm:space-y-7">
        {/* ─── SECTION HEADER ──────────────────────────────────────────────── */}
        <div className="text-center space-y-3">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="inline-flex items-center gap-2 px-3 py-1.5 sm:px-4 rounded-full bg-gradient-to-r from-cyan-500/15 via-purple-500/15 to-pink-500/15 border border-cyan-500/30 text-[10px] sm:text-xs font-black tracking-widest uppercase text-cyan-300 shadow-[0_0_20px_rgba(6,182,212,0.25)] backdrop-blur-xl"
          >
            <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-cyan-400 animate-spin" style={{ animationDuration: '8s' }} />
            <span>Celestial Engineering & 3D Cosmos Matrix</span>
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
            className="text-2xl sm:text-4xl md:text-5xl lg:text-6xl font-black tracking-tight leading-tight"
          >
            <span className="bg-gradient-to-r from-cyan-300 via-blue-400 to-indigo-300 bg-clip-text text-transparent">
              Solar System
            </span>{' '}
            <span className="bg-gradient-to-r from-purple-400 via-pink-400 to-rose-400 bg-clip-text text-transparent">
              Tech Stack
            </span>
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 }}
            className="text-xs sm:text-sm text-gray-400 max-w-2xl mx-auto leading-relaxed px-2"
          >
            Explore an ultra-realistic 3D celestial cosmos. Each tech domain forms a planetary body
            with skill satellites orbiting along gravitational trajectories. Fully interactive
            and buttery-smooth across all devices.
          </motion.p>
        </div>

        {/* ─── INFINITE TECH STACK MARQUEE ─────────────────────────────────── */}
        <TechMarquee skills={skills} edgeClassName="from-[#030712]" />

        {/* ─── METRIC TELEMETRY COUNTER CARDS ──────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3.5">
          {[
            {
              icon: <Cpu className="w-4 h-4" />,
              value: stats.total,
              label: 'Satellites / Skills',
              color: 'cyan',
              hoverBorder: 'hover:border-cyan-500/40',
              iconBg: 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400',
            },
            {
              icon: <TrendingUp className="w-4 h-4" />,
              value: `${stats.avgMastery}%`,
              label: 'Avg Gravitational Index',
              color: 'purple',
              hoverBorder: 'hover:border-purple-500/40',
              iconBg: 'bg-purple-500/10 border-purple-500/30 text-purple-400',
            },
            {
              icon: <Award className="w-4 h-4" />,
              value: stats.expertCount,
              label: 'Expert Tier (90%+)',
              color: 'amber',
              hoverBorder: 'hover:border-amber-500/40',
              iconBg: 'bg-amber-500/10 border-amber-500/30 text-amber-400',
            },
            {
              icon: <Globe className="w-4 h-4" />,
              value: stats.categoriesCount,
              label: 'Planetary Systems',
              color: 'emerald',
              hoverBorder: 'hover:border-emerald-500/40',
              iconBg: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
            },
          ].map((card, i) => (
            <div
              key={i}
              className={`p-3 sm:p-4 rounded-3xl bg-gray-900/60 backdrop-blur-xl border border-white/10 shadow-lg flex items-center gap-3 group ${card.hoverBorder} transition-all`}
            >
              <div className={`p-2 sm:p-2.5 rounded-xl sm:rounded-2xl border shrink-0 ${card.iconBg} group-hover:scale-110 transition-transform`}>
                {card.icon}
              </div>
              <div className="min-w-0">
                <div className="text-lg sm:text-2xl font-black text-white">{card.value}</div>
                <div className="text-[9px] sm:text-xs text-gray-400 font-medium leading-tight">{card.label}</div>
              </div>
            </div>
          ))}
        </div>

        {/* ─── VIEW SWITCHER & CONTROL HUB ──────────────────────────────────── */}
        <div className="space-y-3 p-3 sm:p-5 rounded-3xl bg-gray-900/80 backdrop-blur-2xl border border-white/10 shadow-2xl">
          {/* Top Row: View Mode + Search + Sort */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            {/* View Mode Switcher */}
            <div className="flex items-center p-1 rounded-2xl bg-black/60 border border-white/10 self-start">
              {[
                { mode: 'cosmos' as ViewMode, icon: <Globe className="w-3.5 h-3.5" />, label: '3D Cosmos', active: 'from-cyan-500 to-blue-600 shadow-cyan-500/30' },
                { mode: 'grid' as ViewMode, icon: <LayoutGrid className="w-3.5 h-3.5" />, label: '3D Cards', active: 'from-purple-600 to-pink-600 shadow-purple-500/30' },
                { mode: 'matrix' as ViewMode, icon: <BarChart3 className="w-3.5 h-3.5" />, label: 'Matrix', active: 'from-emerald-600 to-teal-600 shadow-emerald-500/30' },
              ].map(({ mode, icon, label, active }) => {
                const disabled = mode === 'cosmos' && !enable3D;
                return (
                  <button
                    key={mode}
                    disabled={disabled}
                    aria-pressed={viewMode === mode}
                    title={disabled ? '3D view is disabled on this device' : undefined}
                    onClick={() => { playWhoosh(); setViewMode(mode); }}
                    className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-black transition-all ${
                      disabled
                        ? 'opacity-40 cursor-not-allowed'
                        : viewMode === mode
                          ? `bg-gradient-to-r ${active} text-white shadow-lg scale-105`
                          : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    {icon}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Search + Sort */}
            <div className="flex flex-col xs:flex-row sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search satellites, levels..."
                  aria-label="Search skills"
                  className="w-full pl-8 pr-8 py-1.5 text-xs bg-black/50 border border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-500 text-white placeholder-gray-500"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="relative">
                <ArrowUpDown className="w-3 h-3 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  aria-label="Sort skills"
                  value={sortBy}
                  onChange={(e) => { playClick(); setSortBy(e.target.value as SortOption); }}
                  className="w-full sm:w-auto pl-7 pr-6 py-1.5 text-xs bg-black/50 border border-white/10 rounded-xl text-gray-200 focus:outline-none focus:ring-2 focus:ring-cyan-500 cursor-pointer appearance-none"
                >
                  <option value="percentage-desc">⚡ Mastery: High to Low</option>
                  <option value="percentage-asc">📉 Mastery: Low to High</option>
                  <option value="name-asc">🔤 Alphabetical</option>
                  <option value="featured">⭐ Featured First</option>
                  <option value="experience">⏳ By Experience</option>
                </select>
              </div>
            </div>
          </div>

          {/* Category Planetary Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 custom-scrollbar -mx-0.5 px-0.5">
            {categories.map((cat) => {
              const count = categoryCounts[cat] || 0;
              const isSelected = selectedCategory.toLowerCase() === cat.toLowerCase();
              return (
                <button
                  key={cat}
                  aria-pressed={isSelected}
                  onClick={() => handleCategorySelect(cat)}
                  onMouseEnter={playHover}
                  className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-[10px] sm:text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
                    isSelected
                      ? 'bg-cyan-500 text-black font-black shadow-lg shadow-cyan-500/40 scale-105'
                      : 'bg-black/50 text-gray-300 hover:text-white hover:bg-white/10 border border-white/10'
                  }`}
                >
                  <span>{cat}</span>
                  <span
                    className={`px-1 py-0.5 rounded text-[8px] sm:text-[9px] font-black ${
                      isSelected ? 'bg-black/25 text-black' : 'bg-white/10 text-gray-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Mastery Tier Quick Filter Chips */}
          <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 pt-1 border-t border-white/5 text-xs">
            <span className="text-[10px] text-gray-400 font-semibold flex items-center gap-1 mr-0.5">
              <SlidersHorizontal className="w-3 h-3 text-cyan-400" /> Tier:
            </span>

            {[
              { id: 'all', label: 'All Orbits' },
              { id: 'expert', label: '💎 Expert (90%+)' },
              { id: 'advanced', label: '⚡ Advanced (80-89%)' },
              { id: 'intermediate', label: '🚀 Intermediate (50-79%)' },
              { id: 'beginner', label: '🌱 Beginner (<50%)' },
            ].map((tier) => (
              <button
                key={tier.id}
                aria-pressed={selectedTier === tier.id}
                onClick={() => { playClick(); setSelectedTier(tier.id as TierOption); }}
                className={`px-2 sm:px-2.5 py-0.5 rounded-lg text-[9px] sm:text-[10px] font-medium transition-all ${
                  selectedTier === tier.id
                    ? 'bg-white/20 text-white border border-white/30 shadow-sm'
                    : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
                }`}
              >
                {tier.label}
              </button>
            ))}

            {(selectedCategory !== 'All' || searchQuery || selectedTier !== 'all') && (
              <button
                onClick={handleResetFilters}
                className="ml-auto text-[10px] text-rose-400 hover:text-rose-300 font-semibold underline underline-offset-2"
              >
                Reset Telemetry
              </button>
            )}
          </div>
        </div>

        {/* ─── VIEW 1: 3D SOLAR SYSTEM COSMOS ──────────────────────────────── */}
        {viewMode === 'cosmos' && enable3D && filteredAndSortedSkills.length > 0 && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.35 }}
            className="space-y-4"
          >
            {/* The 3D Canvas Solar System Engine */}
            <SkillsSphere3D
              skills={filteredAndSortedSkills}
              onSelectSkill={handleOpenSkillModal}
              selectedSkillId={activeModalSkill?.id}
              selectedCategory={selectedCategory}
              onSelectCategory={handleCategorySelect}
              quality={tier === 'high' ? 'ultra' : 'eco'}
              speedMultiplier={reducedMotion ? 0 : 1}
            />

            {/* Planetary Telemetry Scanner Card */}
            <div className="p-3.5 sm:p-5 rounded-3xl bg-gradient-to-r from-gray-900/90 via-black/80 to-gray-900/90 border border-white/10 backdrop-blur-xl shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
                  <Radio className="w-4 h-4 sm:w-5 sm:h-5 animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] uppercase tracking-wider font-extrabold text-cyan-400">
                      Cosmic Scanner
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  </div>
                  <h4 className="text-sm sm:text-base font-extrabold text-white truncate max-w-[180px] sm:max-w-none">
                    {activeCategorySummary.name}
                  </h4>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 w-full sm:w-auto text-center">
                {[
                  { label: 'Satellites', value: activeCategorySummary.count, color: 'text-cyan-300' },
                  { label: 'Avg Gravity', value: `${activeCategorySummary.avg}%`, color: 'text-purple-300' },
                  { label: 'Apex Tech', value: activeCategorySummary.topSkill, color: 'text-emerald-300' },
                ].map((stat, i) => (
                  <div key={i} className="px-2 sm:px-3 py-1.5 rounded-xl bg-white/5 border border-white/5">
                    <div className="text-[8px] sm:text-[9px] text-gray-400 font-bold uppercase">{stat.label}</div>
                    <div className={`text-xs sm:text-sm font-black truncate ${stat.color}`}>{stat.value}</div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {/* ─── VIEW 2: 3D PERSPECTIVE TILT CARDS GRID ───────────────────────── */}
        {viewMode === 'grid' && filteredAndSortedSkills.length > 0 && (
          <motion.div
            layout
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3.5"
          >
            <AnimatePresence>
              {filteredAndSortedSkills.map((skill, index) => {
                const style = getCategoryGradient(skill.category);

                return (
                  <motion.div
                    layout
                    key={skill.id || `${skill.name}-${index}`}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.25, delay: Math.min(index * 0.02, 0.2) }}
                  >
                    <Tilt
                      tiltMaxAngleX={10}
                      tiltMaxAngleY={10}
                      perspective={1000}
                      scale={1.02}
                      glareEnable={false}
                      tiltEnable={canTilt}
                      transitionSpeed={400}
                      className="h-full"
                    >
                      <div
                        onClick={() => handleOpenSkillModal(skill)}
                        onKeyDown={(event) => {
                          if (event.target !== event.currentTarget) return;
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            handleOpenSkillModal(skill);
                          }
                        }}
                        onMouseEnter={playHover}
                        role="button"
                        tabIndex={0}
                        aria-label={`Open ${skill.name} details`}
                        className="h-full p-3 sm:p-4 rounded-3xl bg-gray-900/80 backdrop-blur-xl border border-white/10 hover:border-cyan-500/50 shadow-lg hover:shadow-2xl transition-all flex flex-col justify-between space-y-2.5 sm:space-y-3 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60"
                      >
                        {/* Top info row */}
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`px-1 sm:px-1.5 py-0.5 rounded text-[7px] sm:text-[8px] font-extrabold uppercase tracking-wider border leading-none ${style.badge} truncate max-w-[65px] sm:max-w-none`}
                          >
                            {skill.category}
                          </span>
                          {skill.years_experience && (
                            <span className="text-[8px] sm:text-[9px] text-gray-400 font-semibold flex items-center gap-0.5 shrink-0">
                              <Clock className="w-2 h-2 sm:w-2.5 sm:h-2.5" />
                              {skill.years_experience}
                            </span>
                          )}
                        </div>

                        {/* Brand icon + Name */}
                        <div className="text-center space-y-1 sm:space-y-1.5">
                          <div className="flex items-center justify-center group-hover:scale-110 transition-transform">
                            <TechIcon
                              name={skill.name}
                              icon={skill.icon}
                              size={28}
                              colored={true}
                              className="drop-shadow"
                            />
                          </div>
                          <div>
                            <h3 className="font-extrabold text-[11px] sm:text-sm text-white group-hover:text-cyan-300 transition-colors line-clamp-1">
                              {skill.name}
                            </h3>
                            <div className="text-[8px] sm:text-[9px] text-gray-400 font-medium">
                              {getSkillLevelFromPercentage(skill.percentage)}
                            </div>
                          </div>
                        </div>

                        {/* Mastery Gauge */}
                        <div className="space-y-1 pt-1 border-t border-white/5">
                          <div className="flex justify-between items-center text-[8px] sm:text-[9px] font-bold">
                            <span className="text-gray-400">Gravity</span>
                            <span className="text-white font-extrabold">{skill.percentage}%</span>
                          </div>
                          <div className="w-full bg-white/10 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r ${style.gradient}`}
                              style={{ width: `${skill.percentage}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </Tilt>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </motion.div>
        )}

        {/* ─── VIEW 3: PROFICIENCY MATRIX ───────────────────────────────────── */}
        {viewMode === 'matrix' && filteredAndSortedSkills.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="space-y-4"
          >
            {Object.entries(groupedSkills).map(([category, catSkills]) => {
              const style = getCategoryGradient(category);
              const avg = Math.round(
                catSkills.reduce((sum, s) => sum + (s.percentage || 0), 0) / (catSkills.length || 1)
              );

              return (
                <div
                  key={category}
                  className="p-4 sm:p-6 rounded-3xl bg-gray-900/80 backdrop-blur-2xl border border-white/10 shadow-xl space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/10">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-3 h-3 rounded-full bg-gradient-to-r ${style.gradient} shadow-md shrink-0`} />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm sm:text-base font-black text-white">{category} System</h3>
                          <span className="text-[9px] px-2 py-0.5 rounded-full bg-white/10 text-gray-300 font-mono">
                            {style.planetAlias}
                          </span>
                        </div>
                        <p className="text-[10px] sm:text-[11px] text-gray-400">
                          {catSkills.length} Satellites Mastered • Pull: {avg}%
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 min-w-[140px]">
                      <div className="flex-1 bg-white/10 rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${style.gradient}`}
                          style={{ width: `${avg}%` }}
                        />
                      </div>
                      <span className="text-xs font-black text-white shrink-0">{avg}%</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {catSkills.map((skill) => (
                      <div
                        key={skill.id || skill.name}
                        onClick={() => handleOpenSkillModal(skill)}
                        onKeyDown={(event) => {
                          if (event.target !== event.currentTarget) return;
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            handleOpenSkillModal(skill);
                          }
                        }}
                        onMouseEnter={playHover}
                        role="button"
                        tabIndex={0}
                        aria-label={`Open ${skill.name} details`}
                        className="p-2.5 sm:p-3 rounded-2xl bg-black/40 hover:bg-white/5 border border-white/5 hover:border-cyan-500/40 transition-all flex items-center justify-between gap-2 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <div className="w-8 h-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                            <TechIcon name={skill.name} icon={skill.icon} size={18} colored={true} />
                          </div>
                          <div className="truncate">
                            <div className="text-[11px] sm:text-xs font-bold text-white group-hover:text-cyan-300 truncate">
                              {skill.name}
                            </div>
                            <div className="text-[9px] text-gray-400">
                              {getSkillLevelFromPercentage(skill.percentage)}
                              {skill.years_experience ? ` • ${skill.years_experience}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-xs font-black text-white">{skill.percentage}%</div>
                          <div className="w-12 sm:w-14 bg-white/10 rounded-full h-1 mt-0.5 overflow-hidden">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r ${style.gradient}`}
                              style={{ width: `${skill.percentage}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </motion.div>
        )}

        {/* Empty state */}
        {filteredAndSortedSkills.length === 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-16 space-y-3"
          >
            <Zap className="w-10 h-10 text-gray-600 mx-auto" />
            <p className="text-gray-500 text-sm">
              {skills.length === 0
                ? 'No skills published yet.'
                : 'No satellites match your filters.'}
            </p>
            {skills.length > 0 && (
              <button
                onClick={handleResetFilters}
                className="text-cyan-400 text-xs underline underline-offset-2 hover:text-cyan-300"
              >
                Reset Telemetry
              </button>
            )}
          </motion.div>
        )}

        {/* ─── SKILL INSPECTION LIGHTBOX MODAL ─────────────────────────────── */}
        <AnimatePresence>
          {activeModalSkill && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={handleCloseSkillModal}
                aria-hidden="true"
                className="absolute inset-0 bg-black/80 backdrop-blur-xl"
              />

              <motion.div
                ref={modalRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="skill-modal-title"
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="relative z-10 w-full max-w-md rounded-3xl bg-gradient-to-b from-gray-900 via-gray-950 to-black border border-cyan-500/30 shadow-[0_0_50px_rgba(6,182,212,0.25)] p-4 sm:p-7 space-y-4 sm:space-y-5 overflow-hidden max-h-[90vh] overflow-y-auto"
              >
                <button
                  data-skill-close
                  onClick={() => { playClick(); handleCloseSkillModal(); }}
                  aria-label="Close skill details"
                  className="absolute top-3 right-3 sm:top-4 sm:right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-gray-300 hover:text-white transition-colors z-10"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-purple-500/20 border border-white/20 flex items-center justify-center shadow-inner shrink-0">
                    <TechIcon
                      name={activeModalSkill.name}
                      icon={activeModalSkill.icon}
                      size={28}
                      colored={true}
                    />
                  </div>
                  <div className="min-w-0">
                    <span className="inline-block px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 mb-0.5">
                      {activeModalSkill.category} System
                    </span>
                    <h3
                      id="skill-modal-title"
                      className="text-lg sm:text-xl font-black text-white leading-tight"
                    >
                      {activeModalSkill.name}
                    </h3>
                    <div className="text-xs text-gray-400">
                      Orbital Rank:{' '}
                      <span className="text-cyan-300 font-bold">
                        {getSkillLevelFromPercentage(activeModalSkill.percentage)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-3.5 sm:p-4 rounded-2xl bg-black/50 border border-white/10 space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-gray-300">Competency Field</span>
                    <span className="text-base font-black text-cyan-400">{activeModalSkill.percentage}%</span>
                  </div>

                  <div className="w-full bg-white/10 rounded-full h-2.5 overflow-hidden">
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-blue-500 to-purple-500"
                      initial={{ width: 0 }}
                      animate={{ width: `${activeModalSkill.percentage}%` }}
                      transition={{ duration: 0.8, ease: 'easeOut' }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 text-[10px] text-gray-400">
                    <div className="flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Production Verified</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-amber-400" />
                      <span>
                        {activeModalSkill.years_experience
                          ? `${activeModalSkill.years_experience} Exp`
                          : 'Verified Experience'}
                      </span>
                    </div>
                    {activeModalSkill.featured && (
                      <div className="flex items-center gap-1 col-span-2">
                        <Sparkles className="w-3.5 h-3.5 text-yellow-400" />
                        <span className="text-yellow-300 font-semibold">Featured Skill</span>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  onClick={handleCloseSkillModal}
                  className="w-full py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-extrabold rounded-xl text-xs shadow-lg shadow-cyan-500/25 transition-all active:scale-95"
                >
                  Close Telemetry
                </button>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
};

export default Skills;