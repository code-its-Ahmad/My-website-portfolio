import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '../context/AuthContext';
import AdminLayout from '../components/admin/AdminLayout';
import AdminDashboard from '../components/admin/AdminDashboard';
import ProjectManager from '../components/admin/ProjectManager';
import SkillManager from '../components/admin/SkillManager';
import ExperienceManager from '../components/admin/ExperienceManager';
import ServiceManager from '../components/admin/ServiceManager';
import CertificateManager from '../components/admin/CertificateManager';
import TestimonialManager from '../components/admin/TestimonialManager';
import MessageInbox from '../components/admin/MessageInbox';
import ChatbotManager from '../components/admin/ChatbotManager';
import SettingsManager from '../components/admin/SettingsManager';
import UserManager from '../components/admin/UserManager';
import AdminProfile from '../components/admin/AdminProfile';
import { contactAPI, testimonialsAPI } from '../api/services';

const VALID_TABS = new Set([
  'dashboard',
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

    const channel = supabase
      .channel('admin-badges-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'contact_messages' }, () => {
        void refreshBadges();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'testimonials' }, () => {
        void refreshBadges();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [isAuthenticated, currentTab, refreshBadges]);

  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-gray-950 text-white">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-semibold text-gray-400">Loading Admin Suite...</span>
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
      {currentTab === 'dashboard' && <AdminDashboard onNavigate={handleTabChange} />}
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
    </AdminLayout>
  );
};

export default AdminPage;
