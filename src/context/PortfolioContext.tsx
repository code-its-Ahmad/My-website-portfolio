import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  portfolioAPI,
  projectsAPI,
  isSupabaseConfigured,
  type ClassifiedSupabaseError,
  type PortfolioData,
  type PortfolioResourceKey,
  type SupabaseErrorKind,
  type Profile,
  type Project,
  type Skill,
  type Experience,
  type Service,
  type Certificate,
  type Testimonial,
  type SiteSettings,
} from '../api/services';

type DataSourceMode = 'live' | 'partial' | 'offline';

export interface PortfolioSyncResult {
  ok: boolean;
  errorKind: SupabaseErrorKind | null;
  missingTables: PortfolioResourceKey[];
  errorMessage: string | null;
}

interface PortfolioContextType {
  // Live database truth (used by Admin CMS managers & diagnostics)
  profile: Profile | null;
  projects: Project[];
  skills: Skill[];
  experiences: Experience[];
  services: Service[];
  certificates: Certificate[];
  testimonials: Testimonial[];
  siteSettings: SiteSettings | null;
  // Resolved public portfolio data (active DB rows; network-cache only when offline)
  publicData: PortfolioData;
  isLoading: boolean;
  isConfigured: boolean;
  error: string | null;
  errorKind: SupabaseErrorKind | null;
  errorDetails: ClassifiedSupabaseError | null;
  missingTables: PortfolioResourceKey[];
  failedTables: Partial<Record<PortfolioResourceKey, ClassifiedSupabaseError>>;
  dataSource: DataSourceMode;
  isDatabaseSeeded: boolean;
  refetch: () => Promise<PortfolioSyncResult>;
  likeProject: (id: number) => Promise<void>;
  trackProjectView: (id: number) => Promise<void>;
}

const SYNC_CHANNEL = 'portfolio-cms-sync';
const LIVE_CACHE_KEY = 'portfolio_live_cache_v2';
const AUTO_RETRY_INTERVAL_MS = 15_000;

function upsertMeta(selector: string, attrName: 'name' | 'property', attrValue: string, content: string) {
  let el = document.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function readCachedLivePortfolio(): PortfolioData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LIVE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data?: PortfolioData };
    if (!parsed || typeof parsed !== 'object' || !parsed.data) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCachedLivePortfolio(data: PortfolioData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LIVE_CACHE_KEY,
      JSON.stringify({ savedAt: Date.now(), data }),
    );
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

const PortfolioContext = createContext<PortfolioContextType | undefined>(undefined);

export const PortfolioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [experiences, setExperiences] = useState<Experience[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorDetails, setErrorDetails] = useState<ClassifiedSupabaseError | null>(null);
  const [missingTables, setMissingTables] = useState<PortfolioResourceKey[]>([]);
  const [failedTables, setFailedTables] = useState<
    Partial<Record<PortfolioResourceKey, ClassifiedSupabaseError>>
  >({});

  const channelRef = useRef<BroadcastChannel | null>(null);
  const lastFetchAtRef = useRef<number>(0);
  const lastLoggedSignatureRef = useRef<string | null>(null);
  const hasLoadedOnceRef = useRef<boolean>(false);

  const fetchPortfolioData = useCallback(async (opts?: { silent?: boolean }): Promise<PortfolioSyncResult> => {
    lastFetchAtRef.current = Date.now();

    if (!isSupabaseConfigured) {
      const notConfiguredError: ClassifiedSupabaseError = {
        kind: 'not_configured',
        message: 'Supabase environment variables are not configured.',
        userMessage: 'Cloud database environment variables are missing.',
        adminActionHint:
          'Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in your .env file to enable live cloud sync.',
      };
      setProfile(null);
      setProjects([]);
      setSkills([]);
      setExperiences([]);
      setServices([]);
      setCertificates([]);
      setTestimonials([]);
      setSiteSettings(null);
      setErrorDetails(notConfiguredError);
      setMissingTables([]);
      setFailedTables({});
      setIsLoading(false);
      return {
        ok: false,
        errorKind: 'not_configured',
        missingTables: [],
        errorMessage: notConfiguredError.message,
      };
    }

    try {
      if (!opts?.silent && !hasLoadedOnceRef.current) {
        setIsLoading(true);
      }
      const result = await portfolioAPI.getAllResilient();
      const { data } = result;

      setProfile(data.profile ?? null);
      setProjects(data.projects || []);
      setSkills(data.skills || []);
      setExperiences(data.experiences || []);
      setServices(data.services || []);
      setCertificates(data.certificates || []);
      setTestimonials(data.testimonials || []);
      setSiteSettings(data.site_settings ?? null);
      setMissingTables(result.missingTables);
      setFailedTables(result.failedTables);
      setErrorDetails(result.primaryError);
      hasLoadedOnceRef.current = true;

      const hasSeededRows = Boolean(
        data.profile ||
          data.site_settings ||
          data.projects.length ||
          data.skills.length ||
          data.experiences.length ||
          data.services.length ||
          data.certificates.length ||
          data.testimonials.length,
      );

      if (!result.primaryError && hasSeededRows) {
        writeCachedLivePortfolio(data);
        lastLoggedSignatureRef.current = null;
      } else if (result.primaryError) {
        const sig = `${result.primaryError.kind}:${result.missingTables.join(',')}:${result.primaryError.message}`;
        if (lastLoggedSignatureRef.current !== sig) {
          lastLoggedSignatureRef.current = sig;
          console.warn(
            `[Portfolio] Database sync warning (${result.primaryError.kind}): ${result.primaryError.message}`,
          );
        }
      }

      return {
        ok: !result.primaryError,
        errorKind: result.primaryError?.kind ?? null,
        missingTables: result.missingTables,
        errorMessage: result.primaryError?.message ?? null,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load live portfolio data.';
      console.error('Error loading portfolio data:', err);
      setErrorDetails({
        kind: 'unknown',
        message: msg,
        userMessage: 'Unable to sync with cloud database.',
        adminActionHint: err instanceof Error ? err.message : 'Check Supabase connectivity.',
      });
      return {
        ok: false,
        errorKind: 'unknown',
        missingTables: [],
        errorMessage: msg,
      };
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPortfolioData();
  }, [fetchPortfolioData]);

  // Cross-tab live sync via BroadcastChannel
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(SYNC_CHANNEL);
    channelRef.current = channel;
    channel.onmessage = () => {
      void fetchPortfolioData({ silent: true });
    };
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [fetchPortfolioData]);

  // Real-time Postgres changes sync across open browser tabs & devices
  useEffect(() => {
    if (!isSupabaseConfigured || errorDetails?.kind === 'schema_missing') return;

    let timer: number | undefined;
    const scheduleRefresh = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void fetchPortfolioData({ silent: true });
      }, 450);
    };

    const realtimeChannel = supabase
      .channel('portfolio-public-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profile' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'site_settings' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'skills' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'experiences' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'services' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'certificates' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'testimonials' }, scheduleRefresh)
      .subscribe();

    return () => {
      if (timer) window.clearTimeout(timer);
      void supabase.removeChannel(realtimeChannel);
    };
  }, [errorDetails?.kind, fetchPortfolioData]);

  // Re-sync when browser reconnects or regains focus while degraded
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleOnline = () => {
      if (errorDetails) {
        void fetchPortfolioData({ silent: true });
      }
    };

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (!errorDetails || errorDetails.kind === 'not_configured') return;
      if (Date.now() - lastFetchAtRef.current < AUTO_RETRY_INTERVAL_MS) return;
      void fetchPortfolioData({ silent: true });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [errorDetails, fetchPortfolioData]);

  const isDatabaseSeeded = useMemo(
    () =>
      Boolean(
        profile ||
          siteSettings ||
          projects.length > 0 ||
          skills.length > 0 ||
          experiences.length > 0 ||
          services.length > 0 ||
          certificates.length > 0 ||
          testimonials.length > 0,
      ),
    [profile, siteSettings, projects, skills, experiences, services, certificates, testimonials],
  );

  // Use cached last-known DB snapshot ONLY when a temporary network drop prevented reading real DB data.
  const publicData = useMemo<PortfolioData>(() => {
    const offlineCache = errorDetails?.kind === 'network_error' ? readCachedLivePortfolio() : null;

    const resolveList = <T,>(
      key: Exclude<PortfolioResourceKey, 'profile' | 'site_settings'>,
      liveList: T[],
      cachedList?: T[],
    ): T[] => {
      if (failedTables[key] && offlineCache && cachedList) {
        return cachedList;
      }
      return liveList;
    };

    const activeServices = services.filter((s) => s.is_active !== false);
    const cachedActiveServices = offlineCache?.services?.filter((s) => s.is_active !== false);

    return {
      profile: failedTables.profile && offlineCache ? offlineCache.profile : profile,
      site_settings: failedTables.site_settings && offlineCache ? offlineCache.site_settings : siteSettings,
      projects: resolveList('projects', projects, offlineCache?.projects),
      skills: resolveList('skills', skills, offlineCache?.skills),
      experiences: resolveList('experiences', experiences, offlineCache?.experiences),
      services: failedTables.services && offlineCache ? cachedActiveServices ?? [] : activeServices,
      certificates: resolveList('certificates', certificates, offlineCache?.certificates),
      testimonials: resolveList('testimonials', testimonials, offlineCache?.testimonials),
    };
  }, [
    errorDetails?.kind,
    failedTables,
    profile,
    siteSettings,
    projects,
    skills,
    experiences,
    services,
    certificates,
    testimonials,
  ]);

  const failedCount = Object.keys(failedTables).length;
  const dataSource: DataSourceMode =
    !isSupabaseConfigured || failedCount >= 7
      ? 'offline'
      : failedCount > 0
        ? 'partial'
        : 'live';

  // Sync document title & SEO meta tags from the database profile when present.
  useEffect(() => {
    const activeProfile = publicData.profile;
    if (!activeProfile || typeof document === 'undefined') return;
    if (activeProfile.meta_title) {
      document.title = activeProfile.meta_title;
      upsertMeta('meta[property="og:title"]', 'property', 'og:title', activeProfile.meta_title);
      upsertMeta('meta[name="twitter:title"]', 'name', 'twitter:title', activeProfile.meta_title);
    }
    if (activeProfile.meta_description) {
      upsertMeta('meta[name="description"]', 'name', 'description', activeProfile.meta_description);
      upsertMeta(
        'meta[property="og:description"]',
        'property',
        'og:description',
        activeProfile.meta_description,
      );
      upsertMeta(
        'meta[name="twitter:description"]',
        'name',
        'twitter:description',
        activeProfile.meta_description,
      );
    }
    if (activeProfile.meta_keywords) {
      upsertMeta('meta[name="keywords"]', 'name', 'keywords', activeProfile.meta_keywords);
    }
  }, [publicData.profile]);

  const refetch = useCallback(async (): Promise<PortfolioSyncResult> => {
    const result = await fetchPortfolioData({ silent: true });
    try {
      channelRef.current?.postMessage({ type: 'refresh', at: Date.now() });
    } catch {
      // Ignore BroadcastChannel errors in restricted contexts.
    }
    return result;
  }, [fetchPortfolioData]);

  const canUseLiveProjectMutations =
    isSupabaseConfigured && !failedTables.projects && projects.length > 0;

  const likeProject = async (id: number) => {
    if (!canUseLiveProjectMutations) return;

    const previousLikes = projects.find((p) => p.id === id)?.likes;
    try {
      setProjects((prev) =>
        prev.map((p) => (p.id === id ? { ...p, likes: (p.likes || 0) + 1 } : p)),
      );
      const res = await projectsAPI.like(id);
      setProjects((prev) =>
        prev.map((p) => (p.id === id ? { ...p, likes: res.likes } : p)),
      );
    } catch (err) {
      if (typeof previousLikes === 'number') {
        setProjects((prev) =>
          prev.map((p) => (p.id === id ? { ...p, likes: previousLikes } : p)),
        );
      }
      console.error('Failed to like project:', err);
    }
  };

  const trackProjectView = async (id: number) => {
    if (!canUseLiveProjectMutations) return;

    try {
      const res = await projectsAPI.trackView(id);
      setProjects((prev) =>
        prev.map((p) => (p.id === id ? { ...p, views: res.views } : p)),
      );
    } catch {
      // Non-blocking
    }
  };

  const error = errorDetails?.message ?? null;
  const errorKind = errorDetails?.kind ?? null;

  return (
    <PortfolioContext.Provider
      value={{
        profile,
        projects,
        skills,
        experiences,
        services,
        certificates,
        testimonials,
        siteSettings,
        publicData,
        isLoading,
        isConfigured: isSupabaseConfigured,
        error,
        errorKind,
        errorDetails,
        missingTables,
        failedTables,
        dataSource,
        isDatabaseSeeded,
        refetch,
        likeProject,
        trackProjectView,
      }}
    >
      {children}
    </PortfolioContext.Provider>
  );
};

export const usePortfolio = () => {
  const context = useContext(PortfolioContext);
  if (!context) {
    throw new Error('usePortfolio must be used within a PortfolioProvider');
  }
  return context;
};

/**
 * Consumer hook for public portfolio UI sections.
 * Returns strictly live database state (and last verified network snapshot on offline error).
 */
export const usePublicPortfolio = () => {
  const ctx = usePortfolio();
  return {
    ...ctx.publicData,
    siteSettings: ctx.publicData.site_settings,
    isLoading: ctx.isLoading,
    isConfigured: ctx.isConfigured,
    error: ctx.error,
    errorKind: ctx.errorKind,
    dataSource: ctx.dataSource,
    isDatabaseSeeded: ctx.isDatabaseSeeded,
    refetch: ctx.refetch,
    likeProject: ctx.likeProject,
    trackProjectView: ctx.trackProjectView,
  };
};
