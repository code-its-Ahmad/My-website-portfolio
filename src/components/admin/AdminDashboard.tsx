import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  FolderKanban,
  Code2,
  MessageSquare,
  Eye,
  Download,
  Users,
  TrendingUp,
  Sparkles,
  ArrowUpRight,
  Clock,
  Plus,
  RefreshCw,
  Database,
  Heart,
  Activity,
  AlertTriangle,
  Bot,
  Trash2,
  FileDown,
  BarChart3,
  MonitorSmartphone,
  Copy,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import {
  analyticsAPI,
  authAPI,
  backupAPI,
  getSupabaseProjectRef,
  seedAPI,
} from '../../api/services';
import { usePortfolio } from '../../context/PortfolioContext';
import { useSound } from '../../context/SoundContext';
import toast from 'react-hot-toast';

interface AdminDashboardProps {
  onNavigate: (tab: string) => void;
}

/** Exactly what analyticsAPI.getSummary resolves to. */
type DashboardStats = Awaited<ReturnType<typeof analyticsAPI.getSummary>>;

const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigate }) => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [daysRange, setDaysRange] = useState<number>(30);
  const [isLoading, setIsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isRetryingSync, setIsRetryingSync] = useState(false);
  const [copiedCli, setCopiedCli] = useState(false);
  const [edgeStatus, setEdgeStatus] = useState<{
    checked: boolean;
    functionsDeployed: boolean;
    error?: string;
  }>({ checked: false, functionsDeployed: false });
  const {
    projects,
    skills,
    testimonials,
    profile,
    isLoading: portfolioLoading,
    error: portfolioError,
    errorKind,
    errorDetails,
    missingTables,
    isConfigured,
    isDatabaseSeeded,
    refetch,
  } = usePortfolio();
  const { playClick, playHover, playSuccess } = useSound();
  const projectRef = getSupabaseProjectRef();

  const fetchAnalytics = useCallback(async () => {
    if (!isConfigured || errorKind === 'schema_missing' || errorKind === 'not_configured') {
      setAnalyticsError(null);
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      setAnalyticsError(null);
      const data = await analyticsAPI.getSummary(daysRange || undefined);
      setStats(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch analytics summary.';
      setAnalyticsError(msg);
      console.error('Failed to fetch analytics summary:', err);
    } finally {
      setIsLoading(false);
    }
  }, [daysRange, errorKind, isConfigured]);

  useEffect(() => {
    if (portfolioLoading) return;
    void fetchAnalytics();
  }, [fetchAnalytics, portfolioLoading]);

  useEffect(() => {
    if (!isConfigured || errorKind !== 'schema_missing') return;
    let active = true;
    authAPI.checkSetupStatus().then((res) => {
      if (!active) return;
      setEdgeStatus({
        checked: true,
        functionsDeployed: res.functionsDeployed,
        error: res.error,
      });
    });
    return () => {
      active = false;
    };
  }, [isConfigured, errorKind]);

  const handleRetrySync = async () => {
    playClick();
    setIsRetryingSync(true);
    try {
      const [syncRes, fnRes] = await Promise.all([
        refetch(),
        authAPI.checkSetupStatus(),
      ]);
      setEdgeStatus({
        checked: true,
        functionsDeployed: fnRes.functionsDeployed,
        error: fnRes.error,
      });

      if (syncRes.ok) {
        const data = await analyticsAPI.getSummary(daysRange || undefined).catch(() => null);
        if (data) setStats(data);
        setAnalyticsError(null);
        playSuccess();
        toast.success(
          fnRes.functionsDeployed
            ? 'Supabase database & Edge Functions synced!'
            : 'Database tables synced! Note: deploy Edge Functions for seed/contact/AI endpoints.',
        );
      } else if (syncRes.errorKind === 'schema_missing') {
        const target = projectRef ? `project "${projectRef}"` : 'your Supabase project';
        toast.error(
          `Database tables are still missing on ${target} (${syncRes.missingTables.length} missing). Run supabase/bootstrap.sql in the SQL Editor or run npx supabase db push first.`,
          { duration: 5500 },
        );
      } else {
        toast.error(syncRes.errorMessage || 'Supabase sync still failing.');
      }
    } finally {
      setIsRetryingSync(false);
    }
  };

  const cliSetupCommand = projectRef
    ? `npx supabase login; npx supabase link --project-ref ${projectRef}; npx supabase db push; npx supabase functions deploy admin-bootstrap admin-users chatbot-ask seed-portfolio send-contact-message submit-testimonial track-event`
    : 'npx supabase login; npx supabase db push; npx supabase functions deploy';

  const handleCopyCli = async () => {
    playClick();
    try {
      await navigator.clipboard.writeText(cliSetupCommand);
      setCopiedCli(true);
      toast.success('Supabase CLI setup commands copied!');
      window.setTimeout(() => setCopiedCli(false), 2500);
    } catch {
      toast.error('Could not access clipboard. Copy the command manually from the banner.');
    }
  };

  const handleSeedPortfolio = async () => {
    const hasExistingData = Boolean(profile) || projects.length > 0 || skills.length > 0;
    if (
      hasExistingData &&
      !window.confirm(
        'Import starter portfolio content into any currently empty tables? Tables that already have rows will be skipped untouched.'
      )
    ) {
      return;
    }

    try {
      playClick();
      setIsSeeding(true);
      const res = await seedAPI.seedPortfolio();
      playSuccess();
      toast.success(res.message || 'Starter content imported into empty Supabase tables!');
      await Promise.all([refetch(), fetchAnalytics()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to import starter content.');
    } finally {
      setIsSeeding(false);
    }
  };

  const handleExportBackup = async () => {
    try {
      playClick();
      setIsExporting(true);
      const data = await backupAPI.exportAll();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      playSuccess();
      toast.success('Full database backup exported as JSON.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to export backup.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleClearAnalytics = async (olderThanDays?: number) => {
    const msg = olderThanDays
      ? `Delete analytics events older than ${olderThanDays} days?`
      : 'Permanently delete ALL recorded analytics events? This cannot be undone.';
    if (!window.confirm(msg)) return;
    try {
      playClick();
      await analyticsAPI.clearEvents(olderThanDays);
      toast.success(olderThanDays ? 'Old telemetry pruned.' : 'Analytics telemetry reset.');
      await fetchAnalytics();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete analytics events.');
    }
  };

  const counts = stats?.counts || {
    projects: projects.length,
    featuredProjects: projects.filter((p) => p.featured).length,
    skills: skills.length,
    testimonials: testimonials.length,
    pendingTestimonials: 0,
    unreadMessages: 0,
    totalMessages: 0,
    pageViews: 0,
    cvDownloads: 0,
    totalProjectViews: projects.reduce((sum, p) => sum + (p.views || 0), 0),
    totalLikes: projects.reduce((sum, p) => sum + (p.likes || 0), 0),
    chatbotChats: 0,
  };

  const totalProjectViews = counts.totalProjectViews ?? projects.reduce((sum, p) => sum + (p.views || 0), 0);
  const totalLikes = counts.totalLikes ?? projects.reduce((sum, p) => sum + (p.likes || 0), 0);
  const topProjects = (stats?.topProjects && stats.topProjects.length > 0 ? stats.topProjects : projects).slice(0, 5);
  const isDatabaseEmpty = isConfigured && !portfolioError && !isDatabaseSeeded;

  const skillCategoryCount = new Set(skills.map((s) => s.category).filter(Boolean)).size;

  const ratedApprovedTestimonials = testimonials.filter((t) => Number(t.rating) > 0);
  const averageRating = ratedApprovedTestimonials.length
    ? ratedApprovedTestimonials.reduce((sum, t) => sum + Number(t.rating), 0) / ratedApprovedTestimonials.length
    : 0;

  const kpis = [
    {
      title: 'Total Projects',
      value: counts.projects ?? projects.length,
      change: `${counts.featuredProjects ?? 0} featured`,
      icon: FolderKanban,
      color: 'from-blue-500 to-indigo-600',
      tab: 'projects',
    },
    {
      title: 'Skills & Tech',
      value: counts.skills ?? skills.length,
      change: skillCategoryCount
        ? `Across ${skillCategoryCount} categor${skillCategoryCount === 1 ? 'y' : 'ies'}`
        : 'No categories yet',
      icon: Code2,
      color: 'from-purple-500 to-pink-600',
      tab: 'skills',
    },
    {
      title: 'Inquiries & Leads',
      value: counts.totalMessages ?? 0,
      subValue: counts.unreadMessages ? `${counts.unreadMessages} Unread` : 'All Read',
      icon: MessageSquare,
      color: 'from-emerald-500 to-teal-600',
      tab: 'messages',
      badge: counts.unreadMessages,
    },
    {
      title: daysRange ? `Page Views (${daysRange}d)` : 'Total Page Views',
      value: counts.pageViews ?? 0,
      change: `${totalProjectViews} project views · ${totalLikes} likes`,
      icon: Eye,
      color: 'from-amber-500 to-orange-600',
      tab: 'dashboard',
    },
    {
      title: 'AI Assistant Logs',
      value: counts.chatbotChats ?? 0,
      change: `${counts.cvDownloads ?? 0} CV downloads tracked`,
      icon: Bot,
      color: 'from-cyan-500 to-blue-600',
      tab: 'chatbot',
    },
    {
      title: 'Client Reviews',
      value: testimonials.length,
      change: averageRating
        ? `${averageRating.toFixed(1)} avg${counts.pendingTestimonials ? ` · ${counts.pendingTestimonials} pending` : ''}`
        : counts.pendingTestimonials
          ? `${counts.pendingTestimonials} pending approval`
          : 'No approved reviews yet',
      icon: Users,
      color: 'from-rose-500 to-red-600',
      tab: 'testimonials',
      badge: counts.pendingTestimonials,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Connection / Schema Diagnostic Banner */}
      {(!isConfigured || portfolioError || analyticsError) && (
        <div className="p-5 rounded-2xl bg-red-500/10 border border-red-500/30 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-red-600 dark:text-red-400">
                    {!isConfigured
                      ? 'Supabase Environment Variables Missing'
                      : errorKind === 'schema_missing'
                        ? 'Supabase Database Schema Not Initialized'
                        : 'Supabase Connection / Schema Error'}
                  </span>
                  {projectRef && (
                    <span className="px-2 py-0.5 rounded-md bg-gray-900/10 dark:bg-white/10 font-mono text-[11px] font-semibold text-gray-800 dark:text-gray-200">
                      Project: {projectRef}
                    </span>
                  )}
                  {errorKind === 'schema_missing' && edgeStatus.checked && (
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                        edgeStatus.functionsDeployed
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {edgeStatus.functionsDeployed
                        ? 'Edge Functions: Ready'
                        : 'Edge Functions: Not Deployed'}
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed">
                  {!isConfigured
                    ? 'Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in your .env file.'
                    : errorKind === 'schema_missing'
                      ? `${errorDetails?.message || portfolioError}${missingTables.length ? ` (Missing: ${missingTables.map((t) => `public.${t}`).join(', ')})` : ''}`
                      : portfolioError || analyticsError}
                </p>
                {errorKind === 'schema_missing' && (
                  <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
                    Tables must be created in Supabase before sync can pass: run{' '}
                    <code className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono text-[11px]">
                      supabase/bootstrap.sql
                    </code>{' '}
                    in the Supabase SQL Editor (or run{' '}
                    <code className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono text-[11px]">
                      npx supabase db push
                    </code>{' '}
                    &amp;{' '}
                    <code className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono text-[11px]">
                      npx supabase functions deploy
                    </code>
                    ), then click <strong>Retry Sync</strong>.
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {projectRef && errorKind === 'schema_missing' && (
                <a
                  href={`https://supabase.com/dashboard/project/${projectRef}/sql/new`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={playClick}
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 hover:border-blue-500 text-gray-800 dark:text-gray-100 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-blue-500" />
                  <span>Open SQL Editor</span>
                </a>
              )}
              {errorKind === 'schema_missing' && (
                <button
                  type="button"
                  onClick={handleCopyCli}
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 hover:border-blue-500 text-gray-800 dark:text-gray-100 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  {copiedCli ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-gray-500" />
                  )}
                  <span>{copiedCli ? 'Copied CLI' : 'Copy CLI Commands'}</span>
                </button>
              )}
              <button
                type="button"
                disabled={isRetryingSync}
                onClick={handleRetrySync}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRetryingSync ? 'animate-spin' : ''}`} />
                <span>{isRetryingSync ? 'Syncing...' : 'Retry Sync'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Initial Database Seed Prompt */}
      {isDatabaseEmpty && (
        <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-sm font-bold text-amber-700 dark:text-amber-300">
                Your Supabase portfolio tables are empty
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-300">
                Import the starter profile, projects, skills, experiences, services, certificates, testimonials, and chatbot KB into Supabase with one click.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSeeding}
            onClick={handleSeedPortfolio}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-2 shrink-0 self-start sm:self-center shadow-md transition-colors"
          >
            <Database className="w-4 h-4" />
            <span>{isSeeding ? 'Importing...' : 'Seed Starter Portfolio'}</span>
          </button>
        </div>
      )}

      {/* Welcome Banner */}
      <motion.div
        className="relative overflow-hidden rounded-3xl p-6 sm:p-8 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-700 text-white shadow-xl shadow-blue-500/15"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Full Control Suite Active</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome back{profile?.name ? `, ${profile.name}` : ''}!
            </h2>
            <p className="text-blue-100 text-sm max-w-xl">
              Every section on the public portfolio and inside this Admin Control Suite reads and writes live Supabase PostgreSQL & Storage data with real-time sync.
            </p>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={() => {
                playClick();
                onNavigate('projects');
              }}
              onMouseEnter={playHover}
              className="flex items-center gap-2 px-4 py-2.5 bg-white text-blue-600 hover:bg-blue-50 rounded-xl font-semibold text-sm shadow-md transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Add Project</span>
            </button>
            <button
              onClick={() => {
                playClick();
                onNavigate('messages');
              }}
              onMouseEnter={playHover}
              className="flex items-center gap-2 px-4 py-2.5 bg-white/20 hover:bg-white/30 text-white backdrop-blur-md rounded-xl font-semibold text-sm transition-all"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Inbox</span>
            </button>
            <button
              type="button"
              disabled={isExporting}
              onClick={handleExportBackup}
              onMouseEnter={playHover}
              className="flex items-center gap-2 px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white backdrop-blur-md rounded-xl font-semibold text-sm transition-all disabled:opacity-60"
            >
              <FileDown className="w-4 h-4" />
              <span>{isExporting ? 'Exporting...' : 'JSON Backup'}</span>
            </button>
            <button
              type="button"
              disabled={isSeeding || isLoading}
              onClick={handleSeedPortfolio}
              onMouseEnter={playHover}
              className="flex items-center gap-2 px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white backdrop-blur-md rounded-xl font-semibold text-sm transition-all disabled:opacity-60"
            >
              <Database className="w-4 h-4" />
              <span>{isSeeding ? 'Importing...' : 'Import Starter'}</span>
            </button>
          </div>
        </div>

        {/* Decorative background glow */}
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-white/10 blur-3xl pointer-events-none" />
      </motion.div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {kpis.map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <motion.div
              key={kpi.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              onClick={() => {
                playClick();
                if (kpi.tab !== 'dashboard') onNavigate(kpi.tab);
              }}
              onMouseEnter={playHover}
              className="group p-5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 hover:border-blue-500/50 dark:hover:border-blue-500/50 shadow-sm hover:shadow-xl hover:shadow-blue-500/10 transition-all cursor-pointer relative overflow-hidden"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  {kpi.title}
                </span>
                <div
                  className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${kpi.color} text-white flex items-center justify-center shadow-md`}
                >
                  <Icon className="w-5 h-5" />
                </div>
              </div>

              <div className="mt-4 flex items-baseline justify-between">
                <span className="text-3xl font-extrabold text-gray-900 dark:text-white">
                  {kpi.value}
                </span>
                {kpi.badge ? (
                  <span className="px-2.5 py-0.5 text-xs font-bold bg-red-500 text-white rounded-full">
                    {kpi.subValue}
                  </span>
                ) : (
                  <span className="text-xs font-medium text-emerald-500 dark:text-emerald-400 flex items-center gap-0.5">
                    <TrendingUp className="w-3 h-3" />
                    {kpi.change}
                  </span>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Two Column Layout: Top Projects & Recent Messages */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Top Projects Leaderboard */}
        <div className="p-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-4">
            <h3 className="font-bold text-lg text-gray-900 dark:text-white flex items-center gap-2">
              <FolderKanban className="w-5 h-5 text-blue-500" />
              <span>Projects Showcase</span>
            </h3>
            <button
              onClick={() => onNavigate('projects')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
            >
              <span>Manage All</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {topProjects.length > 0 ? (
              topProjects.map((project, index) => (
                <div
                  key={project.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 hover:bg-blue-50/50 dark:hover:bg-blue-950/30 transition-colors"
                >
                  <div className="flex items-center space-x-3 overflow-hidden">
                    <span className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-400 text-xs font-bold flex items-center justify-center shrink-0">
                      {index + 1}
                    </span>
                    <div className="truncate">
                      <div className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                        {project.title}
                      </div>
                      <div className="text-xs text-gray-500 dark:text-gray-400">
                        {project.category}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center space-x-3 shrink-0 text-xs font-medium text-gray-500">
                    <span className="flex items-center gap-1">
                      <Eye className="w-3.5 h-3.5 text-gray-400" />
                      {project.views || 0}
                    </span>
                    <span className="flex items-center gap-1 text-pink-500">
                      <Heart className="w-3.5 h-3.5" />
                      {project.likes || 0}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-gray-400 text-sm">
                No projects found in Supabase yet. Click Add Project or Seed Starter Data above.
              </div>
            )}
          </div>
        </div>

        {/* Recent Inquiries & Leads */}
        <div className="p-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-4">
            <h3 className="font-bold text-lg text-gray-900 dark:text-white flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-emerald-500" />
              <span>Recent Inquiries</span>
            </h3>
            <button
              onClick={() => onNavigate('messages')}
              className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
            >
              <span>View Inbox</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {stats?.recentMessages?.length > 0 ? (
              stats.recentMessages.map((msg: NonNullable<DashboardStats>['recentMessages'][number]) => (
                <div
                  key={msg.id}
                  onClick={() => onNavigate('messages')}
                  className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-800/50 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 transition-colors cursor-pointer space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-gray-900 dark:text-white">
                      {msg.name}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        msg.status === 'unread'
                          ? 'bg-red-500 text-white animate-pulse'
                          : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                      }`}
                    >
                      {msg.status.toUpperCase()}
                    </span>
                  </div>
                  <div className="text-xs text-gray-600 dark:text-gray-300 truncate">
                    {msg.subject || msg.email}
                  </div>
                  <div className="text-[11px] text-gray-400 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>Source: {msg.source}</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-gray-400 text-sm">
                No recent inquiries yet. New submissions will appear here automatically!
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Telemetry Breakdown Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="p-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
          <h3 className="font-bold text-base text-gray-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-blue-500" />
            <span>Events by Type</span>
          </h3>
          {stats && Object.keys(stats.eventTypeCounts).length > 0 ? (
            <div className="space-y-2.5">
              {Object.entries(stats.eventTypeCounts)
                .sort((a, b) => b[1] - a[1])
                .map(([evType, cnt]) => (
                  <div key={evType} className="flex items-center justify-between text-xs">
                    <span className="font-medium text-gray-700 dark:text-gray-300 capitalize">
                      {evType.replace(/_/g, ' ')}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-bold">
                      {cnt}
                    </span>
                  </div>
                ))}
            </div>
          ) : (
            <p className="text-xs text-gray-400">No telemetry recorded in selected timeframe.</p>
          )}
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
          <h3 className="font-bold text-base text-gray-900 dark:text-white flex items-center gap-2">
            <MonitorSmartphone className="w-4 h-4 text-purple-500" />
            <span>Visitor Devices</span>
          </h3>
          {stats && Object.keys(stats.deviceBreakdown).length > 0 ? (
            <div className="space-y-2.5">
              {Object.entries(stats.deviceBreakdown)
                .sort((a, b) => b[1] - a[1])
                .map(([device, cnt]) => (
                  <div key={device} className="flex items-center justify-between text-xs">
                    <span className="font-medium text-gray-700 dark:text-gray-300 capitalize">{device}</span>
                    <span className="px-2 py-0.5 rounded-full bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 font-bold">
                      {cnt}
                    </span>
                  </div>
                ))}
            </div>
          ) : (
            <p className="text-xs text-gray-400">No device telemetry recorded yet.</p>
          )}
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
          <h3 className="font-bold text-base text-gray-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-500" />
            <span>Top Tracked Paths</span>
          </h3>
          {stats && stats.topPaths.length > 0 ? (
            <div className="space-y-2.5">
              {stats.topPaths.map((item) => (
                <div key={item.path} className="flex items-center justify-between text-xs gap-2">
                  <span className="font-mono text-gray-700 dark:text-gray-300 truncate">{item.path}</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 font-bold shrink-0">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-gray-400">No path views recorded yet.</p>
          )}
        </div>
      </div>

      {/* Recent Analytics Events Log */}
      <div className="p-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 dark:border-gray-800 pb-4">
          <div className="flex items-center gap-3 flex-wrap">
            <h3 className="font-bold text-lg text-gray-900 dark:text-white flex items-center gap-2">
              <Activity className="w-5 h-5 text-indigo-500" />
              <span>Recent Visitor Telemetry</span>
            </h3>
            <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-xl">
              {[
                { label: '7d', value: 7 },
                { label: '30d', value: 30 },
                { label: '90d', value: 90 },
                { label: 'All', value: 0 },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => {
                    playClick();
                    setDaysRange(opt.value);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    daysRange === opt.value
                      ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                      : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2.5 text-xs text-gray-500 dark:text-gray-400 flex-wrap">
            <span>{totalProjectViews} project views</span>
            <span>·</span>
            <span>{totalLikes} likes</span>
            <button
              type="button"
              onClick={() => handleClearAnalytics(30)}
              className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 text-xs font-medium"
              title="Prune events older than 30 days"
            >
              Prune &gt;30d
            </button>
            <button
              type="button"
              onClick={() => handleClearAnalytics()}
              className="px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900/40 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-medium flex items-center gap-1"
              title="Clear all telemetry logs"
            >
              <Trash2 className="w-3 h-3" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playClick();
                fetchAnalytics();
              }}
              className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 hover:text-indigo-500 transition-colors"
              title="Refresh analytics"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {stats?.recentEvents && stats.recentEvents.length > 0 ? (
            stats.recentEvents.slice(0, 8).map((ev) => (
              <div
                key={ev.id}
                className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 truncate">
                    {ev.event_type.replace('_', ' ')}
                  </span>
                  <span className="text-[10px] text-gray-400 shrink-0">
                    {new Date(ev.created_at).toLocaleDateString()}
                  </span>
                </div>
                <div className="text-xs text-gray-600 dark:text-gray-300 truncate">
                  {ev.path ||
                    (ev.metadata &&
                    typeof ev.metadata === 'object' &&
                    !Array.isArray(ev.metadata) &&
                    'project_id' in ev.metadata
                      ? `Project #${String(ev.metadata.project_id)}`
                      : '/')}
                </div>
              </div>
            ))
          ) : (
            <div className="col-span-full py-6 text-center text-xs text-gray-400">
              {isLoading ? 'Loading telemetry...' : 'No visitor telemetry recorded yet.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
