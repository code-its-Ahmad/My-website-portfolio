import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  FolderKanban,
  Code2,
  Briefcase,
  Layers,
  Award,
  MessageSquare,
  Bot,
  Settings,
  LogOut,
  ExternalLink,
  Menu,
  X,
  Sparkles,
  Users,
  ShieldCheck,
  Bell,
  Sun,
  Moon,
  Volume2,
  VolumeX,
  UserCog,
  CircleUser,
  Info,
  Mail,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useSound } from '../../context/SoundContext';
import { usePortfolio } from '../../context/PortfolioContext';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { lockScroll, unlockScroll } from '../../lib/scrollLock';

const TAB_TITLES: Record<string, string> = {
  dashboard: 'Dashboard',
  about: 'About Section',
  contact: 'Contact Section',
  projects: 'Projects',
  skills: 'Skills & Tech',
  experience: 'Experience',
  services: 'Services',
  certificates: 'Certificates',
  testimonials: 'Testimonials',
  messages: 'Inbox & Leads',
  chatbot: 'AI Chatbot & Logs',
  settings: 'Site Settings & SEO',
  users: 'Users & Access',
  account: 'My Account',
};

interface AdminLayoutProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  unreadCount?: number;
  pendingTestimonialsCount?: number;
  children: React.ReactNode;
}

const AdminLayout: React.FC<AdminLayoutProps> = ({
  currentTab,
  onTabChange,
  unreadCount = 0,
  pendingTestimonialsCount = 0,
  children,
}) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isDesktopNav, setIsDesktopNav] = useState(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia('(min-width: 768px)').matches;
  });
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { isMuted, toggleMute, playClick, playHover } = useSound();
  const { profile, isConfigured, isLoading: portfolioLoading, error: portfolioError, errorKind } = usePortfolio();
  const navigate = useNavigate();

  useEffect(() => {
    const query = window.matchMedia('(min-width: 768px)');
    const onChange = () => setIsDesktopNav(query.matches);
    onChange();
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const mainContentRef = useRef<HTMLElement>(null);

  // Each tab starts at the top. Inheriting the previous module's scroll offset
  // was the visible jump/glitch when switching tabs. The temporary override
  // bypasses the site-wide `scroll-behavior: smooth`, which `behavior: auto`
  // would otherwise follow.
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    mainContentRef.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
    root.style.scrollBehavior = previous;
  }, [currentTab]);

  // Mobile drawer: trap focus, close on Escape, and stop the page behind it.
  const sidebarRef = useFocusTrap<HTMLElement>(isSidebarOpen && !isDesktopNav, {
    onEscape: () => setIsSidebarOpen(false),
  });

  useEffect(() => {
    if (!isSidebarOpen || isDesktopNav) return;
    lockScroll('admin-mobile-nav');
    return () => unlockScroll('admin-mobile-nav');
  }, [isSidebarOpen, isDesktopNav]);

  const brandName = profile?.name?.trim() || user?.name?.trim() || 'Admin Suite';
  const brandInitials = brandName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('') || 'A';

  // One source of truth for the connection chip on desktop and mobile.
  const connectionStatus = useMemo(() => {
    if (!isConfigured) {
      return {
        label: 'Supabase not configured',
        dot: 'bg-red-500',
        container: 'border-red-500/20 bg-red-500/10 text-red-500 dark:text-red-400',
      };
    }
    if (portfolioError) {
      return {
        label:
          errorKind === 'schema_missing' ? 'Schema setup required' : 'Supabase connection issue',
        dot: 'bg-red-500',
        container: 'border-red-500/20 bg-red-500/10 text-red-500 dark:text-red-400',
      };
    }
    if (portfolioLoading) {
      return {
        label: 'Syncing Supabase',
        dot: 'bg-blue-500 animate-pulse',
        container: 'border-blue-500/20 bg-blue-500/10 text-blue-500 dark:text-blue-400',
      };
    }
    if (!profile) {
      return {
        label: 'Seed database needed',
        dot: 'bg-amber-500 animate-pulse',
        container: 'border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400',
      };
    }
    return {
      label: 'Supabase connected',
      dot: 'bg-emerald-500',
      container: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500 dark:text-emerald-400',
    };
  }, [errorKind, isConfigured, portfolioError, portfolioLoading, profile]);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'about', label: 'About Section', icon: Info },
    { id: 'contact', label: 'Contact Section', icon: Mail },
    { id: 'projects', label: 'Projects', icon: FolderKanban },
    { id: 'skills', label: 'Skills & Tech', icon: Code2 },
    { id: 'experience', label: 'Experience', icon: Briefcase },
    { id: 'services', label: 'Services & Pricing', icon: Layers },
    { id: 'certificates', label: 'Certificates', icon: Award },
    { id: 'testimonials', label: 'Testimonials', icon: Users, badge: pendingTestimonialsCount },
    { id: 'messages', label: 'Inbox & Leads', icon: MessageSquare, badge: unreadCount },
    { id: 'chatbot', label: 'AI Chatbot & Logs', icon: Bot },
    { id: 'settings', label: 'Site Settings & SEO', icon: Settings },
    { id: 'users', label: 'Users & Access', icon: UserCog },
    { id: 'account', label: 'My Account', icon: CircleUser },
  ];

  const handleLogout = () => {
    playClick();
    logout();
    navigate('/admin/login');
  };

  return (
    <div className="min-h-dvh bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100 flex flex-col md:flex-row transition-colors duration-300">
      {/* Mobile Header */}
      <header className="sticky top-0 z-40 flex items-center justify-between gap-2 border-b border-gray-200 bg-white/85 px-3 py-2.5 backdrop-blur-md dark:border-gray-800 dark:bg-gray-900/85 md:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-purple-600 text-xs font-black text-white shadow-md">
            {brandInitials}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-gray-900 dark:text-white">
              {TAB_TITLES[currentTab] || 'Admin Suite'}
            </div>
            <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-gray-400">
              <span className={`h-1.5 w-1.5 rounded-full ${connectionStatus.dot}`} />
              <span className="truncate">{connectionStatus.label}</span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              playClick();
              toggleTheme();
            }}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              playClick();
              toggleMute();
            }}
            aria-label={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
          >
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            aria-label="Toggle navigation menu"
            aria-expanded={isSidebarOpen}
            aria-controls="admin-sidebar"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
          >
            {isSidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Mobile drawer backdrop */}
      {isSidebarOpen && !isDesktopNav && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm md:hidden"
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        id="admin-sidebar"
        ref={sidebarRef}
        aria-label="Admin navigation"
        className={`fixed md:sticky top-0 left-0 h-dvh w-72 bg-white dark:bg-gray-900/95 border-r border-gray-200 dark:border-gray-800 flex flex-col z-50 transition-transform duration-300 ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* Brand */}
        <div className="p-6 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 via-purple-600 to-pink-500 flex items-center justify-center text-white font-bold shadow-lg shadow-blue-500/30 shrink-0">
              {brandInitials}
            </div>
            <div className="min-w-0">
              <div className="font-bold text-base bg-gradient-to-r from-blue-500 to-purple-400 bg-clip-text text-transparent truncate">
                {brandName}
              </div>
              <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                <span className={`h-2 w-2 shrink-0 rounded-full ${connectionStatus.dot}`} />
                <span className="truncate">{connectionStatus.label}</span>
              </div>
            </div>
          </div>
          <button
            onClick={() => setIsSidebarOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nav Links */}
        <nav className="flex-1 overflow-y-auto p-4 space-y-1.5 custom-scrollbar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  playClick();
                  onTabChange(item.id);
                  setIsSidebarOpen(false);
                }}
                onMouseEnter={playHover}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex w-full items-center justify-between overflow-hidden rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-200 ${
                  isActive
                    ? 'font-semibold text-white'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-800/60 dark:hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="admin-nav-active"
                    aria-hidden
                    className="absolute inset-0 rounded-xl bg-blue-600 shadow-lg shadow-blue-500/25"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  />
                )}
                <div className="relative z-10 flex items-center space-x-3">
                  <Icon className={`w-5 h-5 ${isActive ? 'text-white' : 'text-blue-500 dark:text-blue-400'}`} />
                  <span>{item.label}</span>
                </div>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`relative z-10 rounded-full px-2 py-0.5 text-xs font-bold ${
                      isActive ? 'bg-white text-blue-600' : 'bg-red-500 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* User Card & Logout */}
        <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-gray-200 dark:border-gray-800 space-y-3">
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-gray-100 dark:bg-gray-800/60">
            <div className="flex items-center space-x-2.5 overflow-hidden">
              {user?.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={user.name || 'Administrator'}
                  className="w-8 h-8 rounded-full object-cover shrink-0 border border-blue-500/30"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-blue-500/20 text-blue-500 flex items-center justify-center font-bold text-xs shrink-0">
                  {user?.name?.charAt(0) || 'A'}
                </div>
              )}
              <div className="truncate">
                <div className="text-xs font-semibold truncate">{user?.name || 'Administrator'}</div>
                <div className="text-[10px] text-gray-500 dark:text-gray-400 truncate">{user?.email}</div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Log out"
              className="p-1.5 rounded-lg text-gray-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          {/* External Public Portfolio Link */}
          <Link
            to="/"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full flex items-center justify-center gap-2 py-2 text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/40 rounded-xl transition-colors"
          >
            <span>View Live Portfolio</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar for Desktop */}
        <div className="hidden md:flex items-center justify-between px-8 py-4 bg-white/70 dark:bg-gray-900/70 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 sticky top-0 z-30">
          <div className="flex items-center space-x-3">
            <h1 className="text-xl font-bold text-gray-800 dark:text-white">
              {TAB_TITLES[currentTab] || currentTab.replace('-', ' ')}
            </h1>
            {!isConfigured ? (
              <span className="px-2.5 py-0.5 text-xs font-medium bg-red-500/10 text-red-500 dark:text-red-400 border border-red-500/20 rounded-full flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                Supabase Not Configured
              </span>
            ) : portfolioError ? (
              <span
                title={portfolioError}
                className="px-2.5 py-0.5 text-xs font-medium bg-red-500/10 text-red-500 dark:text-red-400 border border-red-500/20 rounded-full flex items-center gap-1.5"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                {errorKind === 'schema_missing' ? 'Schema Setup Required' : 'Supabase Connection Issue'}
              </span>
            ) : portfolioLoading ? (
              <span className="px-2.5 py-0.5 text-xs font-medium bg-blue-500/10 text-blue-500 dark:text-blue-400 border border-blue-500/20 rounded-full flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                Syncing Supabase...
              </span>
            ) : !profile ? (
              <button
                type="button"
                onClick={() => onTabChange('dashboard')}
                className="px-2.5 py-0.5 text-xs font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 rounded-full flex items-center gap-1.5 hover:bg-amber-500/20 transition-colors"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                Seed Database Needed
              </button>
            ) : (
              <span className="px-2.5 py-0.5 text-xs font-medium bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 border border-emerald-500/20 rounded-full flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                Supabase Connected
              </span>
            )}
          </div>

          <div className="flex items-center space-x-3">
            {/* Audio Toggle */}
            <button
              onClick={() => {
                playClick();
                toggleMute();
              }}
              title={isMuted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
              className="p-2 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800/80 text-gray-600 dark:text-gray-300 hover:text-blue-500 dark:hover:text-blue-400 transition-colors"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            {/* Theme Toggle */}
            <button
              onClick={() => {
                playClick();
                toggleTheme();
              }}
              title="Toggle Dark / Light Theme"
              className="p-2 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800/80 text-gray-600 dark:text-gray-300 hover:text-yellow-500 dark:hover:text-yellow-400 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <Link
              to="/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 rounded-xl shadow-md shadow-blue-500/20 transition-all"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Live Site</span>
            </Link>
          </div>
        </div>

        {/* Tab Body */}
        <main ref={mainContentRef} className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
