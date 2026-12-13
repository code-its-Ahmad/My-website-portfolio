import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ErrorBoundary, type FallbackProps } from 'react-error-boundary';
import { AlertTriangle, RefreshCw, ShieldCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '../context/AuthContext';
import AdminLayout from '../components/admin/AdminLayout';
import AdminDashboard from '../components/admin/AdminDashboard';
import { contactAPI, testimonialsAPI } from '../api/services';

/*
 * Every non-default tab is code-split. Opening the admin shell used to pull in
 * all twelve managers (and their editors) before the dashboard could paint.
 */
const AboutManager = lazy(() => import('../components/admin/AboutManager'));
const ContactManager = lazy(() => import('../components/admin/ContactManager'));
const ProjectManager = lazy(() => import('../components/admin/ProjectManager'));
const SkillManager = lazy(() => import('../components/admin/SkillManager'));
const ExperienceManager = lazy(() => import('../components/admin/ExperienceManager'));
const ServiceManager = lazy(() => import('../components/admin/ServiceManager'));
const CertificateManager = lazy(() => import('../components/admin/CertificateManager'));
const TestimonialManager = lazy(() => import('../components/admin/TestimonialManager'));
const MessageInbox = lazy(() => import('../components/admin/MessageInbox'));
const ChatbotManager = lazy(() => import('../components/admin/ChatbotManager'));
const SettingsManager = lazy(() => import('../components/admin/SettingsManager'));
const UserManager = lazy(() => import('../components/admin/UserManager'));
const AdminProfile = lazy(() => import('../components/admin/AdminProfile'));

/** Matches the managers' card-heavy layouts without faking their content. */
const TabFallback = () => (
  <div className="space-y-5" aria-busy="true" aria-live="polite">
    <div className="space-y-2">
      <div className="shimmer-base shimmer-block h-7 w-56 rounded-lg" />
      <div className="shimmer-base shimmer-block h-3 w-80 max-w-full rounded" />
    </div>
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {[0, 1, 2].map((index) => (
        <div key={index} className="shimmer-base shimmer-block h-36 rounded-2xl" />
      ))}
    </div>
    <div className="shimmer-base shimmer-block h-64 rounded-2xl" />
  </div>
);

const TabErrorFallback = ({ error, resetErrorBoundary }: FallbackProps) => (
  <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-6 text-center">
    <AlertTriangle className="mx-auto h-7 w-7 text-red-500" />
    <h3 className="mt-2 text-sm font-bold text-gray-900 dark:text-white">
      This admin module failed to load
    </h3>
    <p className="mx-auto mt-1 max-w-md break-words text-xs text-gray-500">
      {error instanceof Error ? error.message : String(error)}
    </p>
    <button
      type="button"
      onClick={resetErrorBoundary}
      className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-blue-700"
    >
      <RefreshCw className="h-3.5 w-3.5" /> Try again
    </button>
  </div>
);

const VALID_TABS = new Set([
  'dashboard',
  'about',
  'contact',
  'projects',
  'skills',
  'experience',
  'services',
  'certificates',
  'testimonials',
  'messages',
  'chatbot',
  'settings',
  'users',
  'account',
]);

const AdminPage: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [currentTab, setCurrentTab] = useState<string>(
    initialTab && VALID_TABS.has(initialTab) ? initialTab : 'dashboard',
  );
  const [unreadCount, setUnreadCount] = useState(0);
  const [pendingTestimonialsCount, setPendingTestimonialsCount] = useState(0);

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab && VALID_TABS.has(paramTab) && paramTab !== currentTab) {
      setCurrentTab(paramTab);
    }
  }, [searchParams, currentTab]);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      navigate('/admin/login');
    }
  }, [isAuthenticated, isLoading, navigate]);

  const refreshBadges = useCallback(async () => {
    try {
      const [msgRes, revRes] = await Promise.all([
        contactAPI.getMessages({ status: 'unread' }),
        testimonialsAPI.getAll(),
      ]);
      setUnreadCount(msgRes.unreadCount || 0);
      setPendingTestimonialsCount(
        revRes.testimonials.filter((t) => t.status === 'pending').length,
      );
    } catch {
      // Non-blocking badge refresh
    }
  }, []);

  const handleTabChange = useCallback(
    (tab: string) => {
      const nextTab = VALID_TABS.has(tab) ? tab : 'dashboard';
      setCurrentTab(nextTab);
      setSearchParams({ tab: nextTab }, { replace: true });
    },
    [setSearchParams],
  );

  useEffect(() => {
    if (!isAuthenticated) return;
    void refreshBadges();

    // Badge refreshes are debounced: a burst of realtime events used to fire
    // two full Supabase reads per row change.
    let debounce: ReturnType<typeof setTimeout> | undefined;
    const scheduleRefresh = () => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => void refreshBadges(), 350);
    };

    const channel = supabase
      .channel('admin-badges-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'contact_messages' },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'testimonials' },
        scheduleRefresh,
      )
      .subscribe();

    return () => {
      if (debounce) clearTimeout(debounce);
      void supabase.removeChannel(channel);
    };
  }, [isAuthenticated, refreshBadges]);

  if (isLoading || !isAuthenticated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-gray-950 px-4 text-white">
        <div className="w-full max-w-sm space-y-4 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-purple-600 shadow-lg shadow-blue-500/25">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold">Loading Admin Suite</p>
            <p className="text-[11px] text-gray-500">Verifying your secure session…</p>
          </div>
          <div className="mx-auto h-1 w-40 overflow-hidden rounded-full bg-gray-800">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-blue-500 to-purple-500" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <AdminLayout
      currentTab={currentTab}
      onTabChange={handleTabChange}
      unreadCount={unreadCount}
      pendingTestimonialsCount={pendingTestimonialsCount}
    >
      {/* A broken manager must not take down the whole admin shell. */}
      <ErrorBoundary
        FallbackComponent={TabErrorFallback}
        resetKeys={[currentTab]}
        onError={(error) => console.error('[AdminTab] render failure:', error)}
      >
        <Suspense fallback={<TabFallback />}>
          <div key={currentTab} className="animate-in fade-in duration-200">
          {currentTab === 'dashboard' && <AdminDashboard onNavigate={handleTabChange} />}
          {currentTab === 'about' && <AboutManager />}
          {currentTab === 'contact' && (
            <ContactManager onNavigate={handleTabChange} unreadCount={unreadCount} />
          )}
          {currentTab === 'projects' && <ProjectManager />}
          {currentTab === 'skills' && <SkillManager />}
          {currentTab === 'experience' && <ExperienceManager />}
          {currentTab === 'services' && <ServiceManager />}
          {currentTab === 'certificates' && <CertificateManager />}
          {currentTab === 'testimonials' && <TestimonialManager onChanged={refreshBadges} />}
          {currentTab === 'messages' && <MessageInbox onMessagesChanged={refreshBadges} />}
          {currentTab === 'chatbot' && <ChatbotManager />}
          {currentTab === 'settings' && <SettingsManager />}
          {currentTab === 'users' && <UserManager />}
          {currentTab === 'account' && <AdminProfile />}
          </div>
        </Suspense>
      </ErrorBoundary>
    </AdminLayout>
  );
};

export default AdminPage;
