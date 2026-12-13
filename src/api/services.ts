import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { LAUNCH_LITE_PRICE } from '../lib/pricing';

export const isSupabaseConfigured = Boolean(
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);

export const getSupabaseProjectRef = (): string | null => {
  const fromEnv = (import.meta.env.VITE_SUPABASE_PROJECT_ID as string | undefined)?.trim();
  if (fromEnv) return fromEnv;
  const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
  if (!rawUrl) return null;
  try {
    const host = new URL(rawUrl).hostname;
    const match = host.match(/^([a-z0-9-]+)\.supabase\.co$/i);
    return match ? match[1] : null;
  } catch {
    return null;
  }
};

/**
 * Data layer for the whole app.
 *
 * Everything runs on Lovable Cloud: public content is read straight from the
 * database (row-level security keeps writes owner-only), while anything a
 * visitor is allowed to *write* — contact messages, testimonials, analytics,
 * chatbot replies — goes through a server function so the browser never holds
 * write access.
 */

// ================= Types ================= //

export interface Profile {
  id: number;
  name: string;
  titles: string[];
  tagline?: string;
  bio?: string;
  about_story?: string;
  about_philosophy?: string;
  location?: string;
  email?: string;
  phone?: string;
  whatsapp?: string;
  github?: string;
  linkedin?: string;
  twitter?: string;
  discord?: string;
  resume_url?: string;
  avatar_url?: string;
  available_for_hire: boolean;
  years_experience?: string;
  happy_clients?: string;
  projects_completed?: string;
  satisfaction_rate?: string;
  meta_title?: string;
  meta_description?: string;
  meta_keywords?: string;
}

export interface Project {
  id: number;
  title: string;
  category: string;
  short_description: string;
  full_description: string;
  image: string;
  gallery_images: string[];
  technologies: string[];
  challenges: string;
  solutions: string;
  outcomes: string;
  live_url: string;
  github_url: string;
  featured: boolean;
  likes: number;
  views: number;
  order_index: number;
  created_at?: string;
}

export interface Skill {
  id: number;
  name: string;
  category: string;
  level: string;
  percentage: number;
  icon?: string;
  color?: string;
  featured: boolean;
  years_experience?: string;
  order_index: number;
}

export interface Experience {
  id: number;
  type: 'work' | 'education';
  title: string;
  company_or_school: string;
  location?: string;
  period: string;
  description: string;
  achievements: string[];
  technologies: string[];
  icon?: string;
  order_index: number;
}

export interface ServicePackageOption {
  name: string;
  price: number;
  delivery: string;
  description: string;
  features: string[];
}

export interface ServiceAddon {
  id: string;
  name: string;
  price: number;
  timelineImpact: string;
}

export interface Service {
  id: number;
  title: string;
  icon: string;
  description: string;
  features: string[];
  starting_price?: string;
  timeline_estimate?: string;
  category?: string;
  badge?: string | null;
  packages?: ServicePackageOption[];
  addons?: ServiceAddon[];
  is_active?: boolean;
  order_index: number;
  created_at?: string;
}

export interface SiteHighlight {
  label: string;
  value: string;
}

export interface AboutCapability {
  title: string;
  subtitle: string;
  description: string;
  tags: string[];
}

export interface PhilosophyCard {
  number: string;
  title: string;
  description: string;
}

export interface VisibleSectionsConfig {
  hero: boolean;
  about: boolean;
  projects: boolean;
  skills: boolean;
  experience: boolean;
  services: boolean;
  certificates: boolean;
  testimonials: boolean;
  contact: boolean;
}

export interface EstimatorBaseProject {
  id: string;
  label: string;
  basePrice: number;
  baseWeeks: number;
}

export interface EstimatorFeature {
  id: string;
  label: string;
  price: number;
  days: number;
}

export interface EstimatorUrgency {
  id: string;
  label: string;
  multiplier: number;
  badge?: string;
}

export interface EstimatorClientTier {
  id: string;
  label: string;
  discountPercent: number;
}

export interface EstimatorConfig {
  enabled: boolean;
  currency: string;
  base_projects: EstimatorBaseProject[];
  features: EstimatorFeature[];
  urgency_multipliers: EstimatorUrgency[];
  client_tiers: EstimatorClientTier[];
}

export interface ChatbotConfig {
  enabled: boolean;
  bot_name: string;
  welcome_message: string;
  fallback_message: string;
  suggested_prompts: string[];
  voice_enabled: boolean;
}

export interface ContactBudgetOption {
  id: string;
  label: string;
  range: string;
  scope: string;
  delivery: string;
  badge?: string;
}

export interface ContactConfig {
  enabled: boolean;
  headline: string;
  subheadline: string;
  success_message: string;
  low_price_note: string;
  project_types: string[];
  budget_options: ContactBudgetOption[];
  show_whatsapp: boolean;
}

export interface SiteSettings {
  id: number;
  working_hours: string;
  timezone: string;
  hero_availability_label: string;
  hero_highlights: SiteHighlight[];
  about_capabilities: AboutCapability[];
  philosophy_cards: PhilosophyCard[];
  visible_sections: VisibleSectionsConfig;
  estimator_config: EstimatorConfig;
  chatbot_config: ChatbotConfig;
  contact_config: ContactConfig;
  footer_tagline: string;
  updated_at?: string;
}

export interface PromoCode {
  id: number;
  code: string;
  discount_percent: number;
  description: string;
  is_active: boolean;
  max_uses?: number | null;
  current_uses: number;
  expires_at?: string | null;
  created_at?: string;
}

export interface PromoValidationResult {
  valid: boolean;
  code?: string;
  discount_percent?: number;
  description?: string;
  message?: string;
}

export interface ChatbotLog {
  id: number;
  session_id: string;
  user_message: string;
  bot_reply: string;
  matched_source: string;
  matched_kb_id?: number | null;
  suggestions: string[];
  created_at: string;
}

export interface Certificate {
  id: number;
  title: string;
  issuer: string;
  year: string;
  description: string;
  credential_url?: string;
  credential_id?: string;
  image?: string;
  color?: string;
  dark_color?: string;
  order_index: number;
}

export interface Testimonial {
  id: number;
  name: string;
  role: string;
  company: string;
  avatar: string;
  rating: number;
  text: string;
  project_name?: string;
  status: 'pending' | 'approved' | 'rejected';
  is_featured: boolean;
  created_at?: string;
}

export interface ContactMessage {
  id: number;
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  message: string;
  project_type?: string;
  estimated_budget?: string;
  source: string;
  status: 'unread' | 'read' | 'starred' | 'replied' | 'archived';
  admin_notes?: string | null;
  replied_at?: string | null;
  created_at?: string;
}

export interface ChatbotKnowledge {
  id: number;
  category: string;
  trigger_keywords: string;
  question: string;
  answer: string;
  is_active?: boolean;
  hit_count?: number;
  order_index: number;
}

export interface PortfolioData {
  profile: Profile | null;
  projects: Project[];
  skills: Skill[];
  experiences: Experience[];
  services: Service[];
  certificates: Certificate[];
  testimonials: Testimonial[];
  site_settings: SiteSettings | null;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: string;
  avatar_url?: string;
}

/** A row of the read-only account directory served by the `admin-users` function. */
export interface AdminDirectoryUser {
  id: string;
  email: string;
  name: string;
  avatar_url: string;
  roles: string[];
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed: boolean;
  is_you: boolean;
}

// ================= helpers ================= //

export type PortfolioResourceKey =
  | 'profile'
  | 'projects'
  | 'skills'
  | 'experiences'
  | 'services'
  | 'certificates'
  | 'testimonials'
  | 'site_settings';

export type SupabaseErrorKind =
  | 'not_configured'
  | 'schema_missing'
  | 'network_error'
  | 'auth_error'
  | 'unknown';

export interface ClassifiedSupabaseError {
  kind: SupabaseErrorKind;
  code?: string;
  message: string;
  userMessage: string;
  adminActionHint: string;
}

export interface ResilientPortfolioResult {
  data: PortfolioData;
  okTables: PortfolioResourceKey[];
  missingTables: PortfolioResourceKey[];
  failedTables: Partial<Record<PortfolioResourceKey, ClassifiedSupabaseError>>;
  primaryError: ClassifiedSupabaseError | null;
}

interface SupabaseErrorLike {
  message?: string;
  code?: string;
  details?: string | null;
  hint?: string | null;
}

/** Classify raw Supabase / PostgREST / fetch errors into actionable categories. */
export function classifySupabaseError(
  err: unknown,
  httpStatus?: number,
): ClassifiedSupabaseError {
  const errObj = (typeof err === 'object' && err !== null ? err : {}) as SupabaseErrorLike;
  const code = typeof errObj.code === 'string' ? errObj.code : undefined;
  const rawMessage =
    typeof errObj.message === 'string'
      ? errObj.message
      : err instanceof Error
        ? err.message
        : String(err ?? 'Unknown Supabase error');
  const lower = rawMessage.toLowerCase();

  if (
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    code === '42P01' ||
    lower.includes('schema cache') ||
    lower.includes('could not find the table') ||
    (lower.includes('relation') && lower.includes('does not exist')) ||
    httpStatus === 404
  ) {
    return {
      kind: 'schema_missing',
      code,
      message: rawMessage,
      userMessage:
        'Cloud database schema is not initialized yet. Sign in to Admin or apply pending migrations.',
      adminActionHint:
        'Apply supabase/migrations/ (via `npx supabase db push`) or execute `supabase/bootstrap.sql` in the Supabase SQL Editor, then run `NOTIFY pgrst, \'reload schema\';` and click Retry Sync.',
    };
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('err_network') ||
    lower.includes('load failed') ||
    lower.includes('timeout') ||
    httpStatus === 0
  ) {
    return {
      kind: 'network_error',
      code,
      message: rawMessage,
      userMessage: 'Unable to reach Supabase right now. Displaying last cached snapshot if available.',
      adminActionHint:
        'Check your internet connection and verify VITE_SUPABASE_URL points to an active Supabase project.',
    };
  }

  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    code === '42501' ||
    lower.includes('permission denied') ||
    lower.includes('jwt') ||
    lower.includes('apikey') ||
    lower.includes('unauthorized')
  ) {
    return {
      kind: 'auth_error',
      code,
      message: rawMessage,
      userMessage: 'Cloud database access denied. Verify Supabase RLS policies and API key.',
      adminActionHint:
        'Verify VITE_SUPABASE_PUBLISHABLE_KEY and public SELECT RLS policies on your Supabase tables.',
    };
  }

  return {
    kind: 'unknown',
    code,
    message: rawMessage,
    userMessage: 'Live cloud sync encountered an unexpected error.',
    adminActionHint: rawMessage,
  };
}

/** Surface a readable message instead of the raw Postgres/PostgREST payload. */
const unwrap = <T>(res: { data: T | null; error: { message: string } | null }, what: string): T => {
  if (res.error) {
    console.error(`${what} failed:`, res.error.message);
    throw new Error(res.error.message);
  }
  return res.data as T;
};

/** Invoke a server function and normalise its error shape. */
const callFunction = async <T>(name: string, body?: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.functions.invoke(name, { body: body ?? {} });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const response = error.context as Response | undefined;
      if (response) {
        const cloned = response.clone();
        const jsonBody = (await cloned.json().catch(() => null)) as
          | { error?: string; message?: string }
          | null;
        if (jsonBody?.error) throw new Error(jsonBody.error);
        if (jsonBody?.message) {
          if (response.status === 404) {
            throw new Error(`Edge function "${name}" is not deployed on Supabase yet.`);
          }
          throw new Error(jsonBody.message);
        }
        const textBody = await response.text().catch(() => '');
        if (textBody) throw new Error(textBody);
      }
    } else if (error instanceof FunctionsRelayError || error instanceof FunctionsFetchError) {
      throw new Error(error.message || `Could not reach edge function "${name}".`);
    }

    const detail = (data as { error?: string } | null)?.error;
    throw new Error(detail || error.message);
  }
  if ((data as { error?: string } | null)?.error) {
    throw new Error((data as { error: string }).error);
  }
  return data as T;
};

const ORDERED = { column: 'order_index', ascending: true } as const;

/** Result shape shared by every PostgREST query chain. */
interface DynamicQueryResult {
  data: unknown;
  error: { message: string } | null;
  count?: number | null;
}

/**
 * Minimal structural view of a PostgREST query builder.
 *
 * The generic collection helper builds queries from a runtime table name,
 * which the generated `Database` union cannot narrow. This keeps those — and
 * only those — call sites typed without falling back to `any`: the chainable
 * methods are declared explicitly and the final value is a thenable result.
 */
export const DEFAULT_CONTACT_CONFIG: ContactConfig = {
  enabled: true,
  headline: 'Contact & Consultation',
  subheadline:
    'Have a project in mind, want to hire for a remote role, or need an architectural consultation? Send a message below.',
  success_message: 'Message sent! Muhammad Ahmad will get back to you shortly.',
  low_price_note: `Small project? Launch Lite starts at $${LAUNCH_LITE_PRICE} - ideal for landing pages, bug fixes and automations.`,
  project_types: [
    'Launch Lite / Micro Build',
    'Full Stack Web',
    'AI / ML Solutions',
    'Mobile App',
    'Cloud Architecture',
    'UI/UX Design',
    'Full-Time Hiring',
  ],
  budget_options: [
    {
      id: 'launch',
      label: 'Launch Lite',
      range: `$${LAUNCH_LITE_PRICE} - $500`,
      scope: 'Landing page, bug-fix bundle or one automation',
      delivery: '48-72 hours',
      badge: 'Lowest price',
    },
    {
      id: 'growth',
      label: 'Growth',
      range: '$500 - $1,000',
      scope: 'Small app, dashboard or API integration',
      delivery: '3-7 days',
    },
    {
      id: 'professional',
      label: 'Professional',
      range: '$1,000 - $3,000',
      scope: 'Full web app, AI integration or mobile MVP',
      delivery: '1-3 weeks',
      badge: 'Most popular',
    },
    {
      id: 'scale',
      label: 'Scale',
      range: '$3,000 - $7,000',
      scope: 'Multi-feature platform or production mobile app',
      delivery: '3-6 weeks',
    },
    {
      id: 'enterprise',
      label: 'Enterprise',
      range: '$7,000+',
      scope: 'Multi-tenant SaaS, complex AI or dedicated SLA',
      delivery: '6+ weeks',
    },
    {
      id: 'retainer',
      label: 'Retainer',
      range: 'Monthly Retainer',
      scope: 'Ongoing engineering partnership or full-time role',
      delivery: 'Continuous',
    },
  ],
  show_whatsapp: true,
};

const DEFAULT_VISIBLE_SECTIONS: VisibleSectionsConfig = {
  hero: true,
  about: true,
  projects: true,
  skills: true,
  experience: true,
  services: true,
  certificates: true,
  testimonials: true,
  contact: true,
};

export const normalizeService = (raw: Record<string, unknown>): Service => ({
  id: Number(raw.id),
  title: String(raw.title ?? ''),
  icon: String(raw.icon ?? ''),
  description: String(raw.description ?? ''),
  features: Array.isArray(raw.features) ? raw.features.map(String) : [],
  starting_price: (raw.starting_price as string | null) ?? undefined,
  timeline_estimate: (raw.timeline_estimate as string | null) ?? undefined,
  category: typeof raw.category === 'string' && raw.category ? raw.category : 'web',
  badge: typeof raw.badge === 'string' ? raw.badge : null,
  packages: Array.isArray(raw.packages) ? (raw.packages as ServicePackageOption[]) : [],
  addons: Array.isArray(raw.addons) ? (raw.addons as ServiceAddon[]) : [],
  is_active: raw.is_active === undefined ? true : Boolean(raw.is_active),
  order_index: Number(raw.order_index ?? 0),
  created_at: typeof raw.created_at === 'string' ? raw.created_at : undefined,
});

export const normalizeSiteSettings = (raw: Record<string, unknown> | null | undefined): SiteSettings | null => {
  if (!raw) return null;
  const visible =
    raw.visible_sections && typeof raw.visible_sections === 'object'
      ? { ...DEFAULT_VISIBLE_SECTIONS, ...(raw.visible_sections as Partial<VisibleSectionsConfig>) }
      : DEFAULT_VISIBLE_SECTIONS;

  const estRaw = (raw.estimator_config && typeof raw.estimator_config === 'object'
    ? raw.estimator_config
    : {}) as Partial<EstimatorConfig>;

  const botRaw = (raw.chatbot_config && typeof raw.chatbot_config === 'object'
    ? raw.chatbot_config
    : {}) as Partial<ChatbotConfig>;

  const contactRaw = (raw.contact_config && typeof raw.contact_config === 'object'
    ? raw.contact_config
    : {}) as Partial<ContactConfig>;

  return {
    id: Number(raw.id ?? 1),
    working_hours: String(raw.working_hours ?? ''),
    timezone: String(raw.timezone ?? 'UTC'),
    hero_availability_label: String(raw.hero_availability_label ?? ''),
    hero_highlights: Array.isArray(raw.hero_highlights) ? (raw.hero_highlights as SiteHighlight[]) : [],
    about_capabilities: Array.isArray(raw.about_capabilities) ? (raw.about_capabilities as AboutCapability[]) : [],
    philosophy_cards: Array.isArray(raw.philosophy_cards) ? (raw.philosophy_cards as PhilosophyCard[]) : [],
    visible_sections: visible,
    estimator_config: {
      enabled: estRaw.enabled ?? true,
      currency: estRaw.currency || 'USD',
      base_projects: Array.isArray(estRaw.base_projects) ? estRaw.base_projects : [],
      features: Array.isArray(estRaw.features) ? estRaw.features : [],
      urgency_multipliers: Array.isArray(estRaw.urgency_multipliers) ? estRaw.urgency_multipliers : [],
      client_tiers: Array.isArray(estRaw.client_tiers) ? estRaw.client_tiers : [],
    },
    chatbot_config: {
      enabled: botRaw.enabled ?? true,
      bot_name: botRaw.bot_name || 'Portfolio Assistant',
      welcome_message: botRaw.welcome_message || '',
      fallback_message: botRaw.fallback_message || '',
      suggested_prompts: Array.isArray(botRaw.suggested_prompts) ? botRaw.suggested_prompts.map(String) : [],
      voice_enabled: botRaw.voice_enabled ?? true,
    },
    contact_config: {
      enabled: contactRaw.enabled ?? DEFAULT_CONTACT_CONFIG.enabled,
      headline: contactRaw.headline || DEFAULT_CONTACT_CONFIG.headline,
      subheadline: contactRaw.subheadline || DEFAULT_CONTACT_CONFIG.subheadline,
      success_message: contactRaw.success_message || DEFAULT_CONTACT_CONFIG.success_message,
      low_price_note:
        contactRaw.low_price_note === undefined
          ? DEFAULT_CONTACT_CONFIG.low_price_note
          : String(contactRaw.low_price_note),
      project_types:
        Array.isArray(contactRaw.project_types) && contactRaw.project_types.length > 0
          ? contactRaw.project_types.map(String)
          : DEFAULT_CONTACT_CONFIG.project_types,
      budget_options:
        Array.isArray(contactRaw.budget_options) && contactRaw.budget_options.length > 0
          ? (contactRaw.budget_options as ContactBudgetOption[])
          : DEFAULT_CONTACT_CONFIG.budget_options,
      show_whatsapp: contactRaw.show_whatsapp ?? DEFAULT_CONTACT_CONFIG.show_whatsapp,
    },
    footer_tagline: String(raw.footer_tagline ?? ''),
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : undefined,
  };
};

interface DynamicQuery extends PromiseLike<DynamicQueryResult> {
  select: (columns?: string, options?: { count?: 'exact'; head?: boolean }) => DynamicQuery;
  insert: (row: unknown) => DynamicQuery;
  update: (patch: unknown) => DynamicQuery;
  delete: () => DynamicQuery;
  eq: (column: string, value: unknown) => DynamicQuery;
  in: (column: string, values: unknown[]) => DynamicQuery;
  gte: (column: string, value: unknown) => DynamicQuery;
  lt: (column: string, value: unknown) => DynamicQuery;
  limit: (count: number) => DynamicQuery;
  order: (column: string, options?: { ascending?: boolean }) => DynamicQuery;
  single: () => PromiseLike<DynamicQueryResult>;
}

const dynamicTable = (table: string) =>
  (supabase as unknown as { from: (name: string) => DynamicQuery }).from(table);

// ================= API SERVICES ================= //

export const portfolioAPI = {
  /**
   * Resilient parallel reads across all 7 public portfolio tables.
   * Unlike an all-or-nothing Promise.all + unwrap, a missing or failing table
   * (e.g. PostgREST PGRST205 when `public.profile` is missing from schema cache)
   * is isolated and classified so healthy tables still load cleanly.
   */
  getAllResilient: async (): Promise<ResilientPortfolioResult> => {
    const emptyData: PortfolioData = {
      profile: null,
      projects: [],
      skills: [],
      experiences: [],
      services: [],
      certificates: [],
      testimonials: [],
      site_settings: null,
    };

    if (!isSupabaseConfigured) {
      const notConfiguredError: ClassifiedSupabaseError = {
        kind: 'not_configured',
        message: 'Supabase environment variables are not configured.',
        userMessage: 'Cloud sync is not configured in environment variables.',
        adminActionHint:
          'Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in your .env file to enable live cloud sync.',
      };
      return {
        data: emptyData,
        okTables: [],
        missingTables: [],
        failedTables: {},
        primaryError: notConfiguredError,
      };
    }

    const runQuery = async <T>(
      query: PromiseLike<{ data: T | null; error: SupabaseErrorLike | null; status?: number }>,
    ): Promise<{ data: T | null; error: SupabaseErrorLike | null; status?: number }> => {
      try {
        return await query;
      } catch (err) {
        return {
          data: null,
          error: { message: err instanceof Error ? err.message : String(err) },
          status: 0,
        };
      }
    };

    const [
      profileRes,
      projectsRes,
      skillsRes,
      experiencesRes,
      servicesRes,
      certificatesRes,
      testimonialsRes,
      siteSettingsRes,
    ] = await Promise.all([
      runQuery(supabase.from('profile').select('*').eq('id', 1).maybeSingle()),
      runQuery(supabase.from('projects').select('*').order(ORDERED.column, { ascending: true }).order('id')),
      runQuery(supabase.from('skills').select('*').order(ORDERED.column, { ascending: true }).order('id')),
      runQuery(supabase.from('experiences').select('*').order(ORDERED.column, { ascending: true }).order('id')),
      runQuery(supabase.from('services').select('*').order(ORDERED.column, { ascending: true }).order('id')),
      runQuery(supabase.from('certificates').select('*').order(ORDERED.column, { ascending: true }).order('id')),
      runQuery(
        supabase
          .from('testimonials')
          .select('*')
          .eq('status', 'approved')
          .order('is_featured', { ascending: false })
          .order('id', { ascending: false }),
      ),
      runQuery(supabase.from('site_settings').select('*').eq('id', 1).maybeSingle()),
    ]);

    const okTables: PortfolioResourceKey[] = [];
    const missingTables: PortfolioResourceKey[] = [];
    const failedTables: Partial<Record<PortfolioResourceKey, ClassifiedSupabaseError>> = {};

    const recordError = (
      key: PortfolioResourceKey,
      err: SupabaseErrorLike,
      status?: number,
    ) => {
      const classified = classifySupabaseError(err, status);
      failedTables[key] = classified;
      if (classified.kind === 'schema_missing') {
        missingTables.push(key);
      }
    };

    const data: PortfolioData = { ...emptyData };

    if (profileRes.error) {
      recordError('profile', profileRes.error, profileRes.status);
    } else {
      okTables.push('profile');
      data.profile = (profileRes.data as Profile | null) ?? null;
    }

    if (siteSettingsRes.error) {
      recordError('site_settings', siteSettingsRes.error, siteSettingsRes.status);
    } else {
      okTables.push('site_settings');
      data.site_settings = normalizeSiteSettings(siteSettingsRes.data as Record<string, unknown> | null);
    }

    const listEntries: Array<{
      key: Exclude<PortfolioResourceKey, 'profile' | 'site_settings'>;
      res: { data: unknown[] | null; error: SupabaseErrorLike | null; status?: number };
    }> = [
      { key: 'projects', res: projectsRes },
      { key: 'skills', res: skillsRes },
      { key: 'experiences', res: experiencesRes },
      { key: 'services', res: servicesRes },
      { key: 'certificates', res: certificatesRes },
      { key: 'testimonials', res: testimonialsRes },
    ];

    for (const entry of listEntries) {
      if (entry.res.error) {
        recordError(entry.key, entry.res.error, entry.res.status);
      } else {
        okTables.push(entry.key);
        const rows = entry.res.data ?? [];
        switch (entry.key) {
          case 'projects':
            data.projects = rows as Project[];
            break;
          case 'skills':
            data.skills = rows as Skill[];
            break;
          case 'experiences':
            data.experiences = rows as Experience[];
            break;
          case 'services':
            data.services = rows.map((r) => normalizeService(r as Record<string, unknown>));
            break;
          case 'certificates':
            data.certificates = rows as Certificate[];
            break;
          case 'testimonials':
            data.testimonials = rows as Testimonial[];
            break;
        }
      }
    }

    let primaryError: ClassifiedSupabaseError | null = null;
    const coreMissing = missingTables.filter((t) => t !== 'site_settings');
    if (coreMissing.length > 0) {
      const sample = failedTables[coreMissing[0]];
      const tableList = missingTables.map((t) => `public.${t}`).join(', ');
      primaryError = {
        kind: 'schema_missing',
        code: sample?.code ?? 'PGRST205',
        message:
          missingTables.length === 1
            ? sample?.message || `Could not find table ${tableList} in the Supabase schema cache.`
            : `Missing Supabase tables in schema cache: ${tableList}.`,
        userMessage: sample?.userMessage || 'Cloud database tables are not initialized yet.',
        adminActionHint: sample?.adminActionHint || '',
      };
    } else if (missingTables.includes('site_settings')) {
      primaryError = failedTables.site_settings ?? null;
    } else {
      const firstFailed = (Object.values(failedTables) as ClassifiedSupabaseError[]).find(Boolean);
      if (firstFailed) {
        primaryError = firstFailed;
      }
    }

    return {
      data,
      okTables,
      missingTables,
      failedTables,
      primaryError,
    };
  },

  /** Single round of parallel reads that hydrates the entire public site. */
  getAll: async (): Promise<PortfolioData> => {
    const result = await portfolioAPI.getAllResilient();
    if (result.primaryError && result.okTables.length === 0) {
      throw new Error(result.primaryError.message);
    }
    return result.data;
  },

  getProfile: async (): Promise<{ profile: Profile | null }> => {
    const res = await supabase.from('profile').select('*').eq('id', 1).maybeSingle();
    return { profile: (unwrap(res, 'Loading profile') as Profile | null) ?? null };
  },

  updateProfile: async (data: Partial<Profile>) => {
    const { id: _ignored, ...patch } = data;
    const row = {
      name: patch.name?.trim() || '',
      ...patch,
      id: 1,
    };
    const res = await supabase
      .from('profile')
      .upsert(row, { onConflict: 'id' })
      .select('*')
      .single();
    return { profile: unwrap(res, 'Saving profile') as Profile };
  },
};

export const projectsAPI = {
  getAll: async (): Promise<{ projects: Project[] }> => {
    const res = await supabase.from('projects').select('*').order('order_index').order('id');
    return { projects: (unwrap(res, 'Loading projects') ?? []) as Project[] };
  },
  getById: async (id: number): Promise<{ project: Project }> => {
    const res = await supabase.from('projects').select('*').eq('id', id).single();
    return { project: unwrap(res, 'Loading project') as Project };
  },
  create: async (data: Partial<Project>) => {
    const { id: _ignored, ...row } = data;
    const res = await supabase.from('projects').insert(row as Project).select('*').single();
    return { project: unwrap(res, 'Creating project') as Project };
  },
  update: async (id: number, data: Partial<Project>) => {
    const { id: _ignored, created_at: _created, ...patch } = data;
    const res = await supabase.from('projects').update(patch).eq('id', id).select('*').single();
    return { project: unwrap(res, 'Updating project') as Project };
  },
  delete: async (id: number) => {
    const res = await supabase.from('projects').delete().eq('id', id);
    if (res.error) throw new Error(res.error.message);
    return { message: 'Project deleted' };
  },
  bulkDelete: async (ids: number[]) => {
    if (!ids.length) return;
    const res = await supabase.from('projects').delete().in('id', ids);
    if (res.error) throw new Error(res.error.message);
  },
  bulkUpdateFeatured: async (ids: number[], featured: boolean) => {
    if (!ids.length) return;
    const res = await supabase.from('projects').update({ featured }).in('id', ids);
    if (res.error) throw new Error(res.error.message);
  },
  reorder: async (orderedIds: number[]) => {
    await Promise.all(
      orderedIds.map((id, idx) =>
        supabase.from('projects').update({ order_index: idx + 1 }).eq('id', id),
      ),
    );
  },
  /** Definer function: visitors can bump the counter without UPDATE rights. */
  like: async (id: number): Promise<{ likes: number }> => {
    const res = await supabase.rpc('increment_project_like', { _project_id: id });
    return { likes: unwrap(res, 'Liking project') as number };
  },
  trackView: async (id: number): Promise<{ views: number }> => {
    const res = await supabase.rpc('increment_project_view', { _project_id: id });
    return { views: unwrap(res, 'Tracking project view') as number };
  },
};

/** Every ordered content collection follows the same read/insert/update/delete/bulk shape. */
const collection = <T extends { id: number }>(table: string, label: string) => ({
  list: async (): Promise<T[]> => {
    const res = await dynamicTable(table).select('*').order('order_index').order('id');
    return (unwrap(res, `Loading ${label}`) ?? []) as T[];
  },
  create: async (data: Partial<T>) => {
    const { id: _ignored, ...row } = data as Record<string, unknown>;
    const res = await dynamicTable(table).insert(row).select('*').single();
    return unwrap(res, `Creating ${label}`) as T;
  },
  update: async (id: number, data: Partial<T>) => {
    const { id: _ignored, created_at: _created, ...patch } = data as Record<string, unknown>;
    const res = await dynamicTable(table).update(patch).eq('id', id).select('*').single();
    return unwrap(res, `Updating ${label}`) as T;
  },
  remove: async (id: number) => {
    const res = await dynamicTable(table).delete().eq('id', id);
    if (res.error) throw new Error(res.error.message);
    return { message: `${label} deleted` };
  },
  bulkDelete: async (ids: number[]) => {
    if (!ids.length) return;
    const res = await dynamicTable(table).delete().in('id', ids);
    if (res.error) throw new Error(res.error.message);
  },
  reorder: async (orderedIds: number[]) => {
    await Promise.all(
      orderedIds.map((id, idx) =>
        dynamicTable(table).update({ order_index: idx + 1 }).eq('id', id),
      ),
    );
  },
});

const skillsCollection = collection<Skill>('skills', 'skill');
export const skillsAPI = {
  getAll: async () => ({ skills: await skillsCollection.list() }),
  create: (data: Partial<Skill>) => skillsCollection.create(data),
  update: (id: number, data: Partial<Skill>) => skillsCollection.update(id, data),
  delete: (id: number) => skillsCollection.remove(id),
  bulkDelete: (ids: number[]) => skillsCollection.bulkDelete(ids),
  reorder: (orderedIds: number[]) => skillsCollection.reorder(orderedIds),
};

const experienceCollection = collection<Experience>('experiences', 'experience entry');
export const experienceAPI = {
  getAll: async () => ({ experiences: await experienceCollection.list() }),
  create: (data: Partial<Experience>) => experienceCollection.create(data),
  update: (id: number, data: Partial<Experience>) => experienceCollection.update(id, data),
  delete: (id: number) => experienceCollection.remove(id),
  bulkDelete: (ids: number[]) => experienceCollection.bulkDelete(ids),
  reorder: (orderedIds: number[]) => experienceCollection.reorder(orderedIds),
};

const servicesCollection = collection<Service>('services', 'service');
export const servicesAPI = {
  getAll: async () => ({
    services: (await servicesCollection.list()).map((r) => normalizeService(r as unknown as Record<string, unknown>)),
  }),
  create: async (data: Partial<Service>) =>
    normalizeService((await servicesCollection.create(data)) as unknown as Record<string, unknown>),
  update: async (id: number, data: Partial<Service>) =>
    normalizeService((await servicesCollection.update(id, data)) as unknown as Record<string, unknown>),
  delete: (id: number) => servicesCollection.remove(id),
  bulkDelete: (ids: number[]) => servicesCollection.bulkDelete(ids),
  reorder: (orderedIds: number[]) => servicesCollection.reorder(orderedIds),
};

const certificatesCollection = collection<Certificate>('certificates', 'certificate');
export const certificatesAPI = {
  getAll: async () => ({ certificates: await certificatesCollection.list() }),
  create: (data: Partial<Certificate>) => certificatesCollection.create(data),
  update: (id: number, data: Partial<Certificate>) => certificatesCollection.update(id, data),
  delete: (id: number) => certificatesCollection.remove(id),
  bulkDelete: (ids: number[]) => certificatesCollection.bulkDelete(ids),
  reorder: (orderedIds: number[]) => certificatesCollection.reorder(orderedIds),
};

export const testimonialsAPI = {
  getApproved: async (): Promise<{ testimonials: Testimonial[] }> => {
    const res = await supabase
      .from('testimonials')
      .select('*')
      .eq('status', 'approved')
      .order('is_featured', { ascending: false })
      .order('id', { ascending: false });
    return { testimonials: (unwrap(res, 'Loading testimonials') ?? []) as Testimonial[] };
  },
  /** Admin view — RLS returns every row only for the owner. */
  getAll: async (): Promise<{ testimonials: Testimonial[] }> => {
    const res = await supabase.from('testimonials').select('*').order('id', { ascending: false });
    return { testimonials: (unwrap(res, 'Loading testimonials') ?? []) as Testimonial[] };
  },
  submit: async (data: Partial<Testimonial>): Promise<{ id?: number; message: string }> =>
    callFunction<{ id: number; message: string }>('submit-testimonial', {
      name: data.name,
      role: data.role,
      company: data.company,
      text: data.text,
      rating: data.rating,
      avatar: data.avatar,
      project_name: data.project_name,
    }),
  create: async (data: Partial<Testimonial>) => {
    const { id: _ignored, created_at: _created, ...row } = data;
    const res = await supabase
      .from('testimonials')
      .insert({
        name: row.name || 'Anonymous',
        role: row.role || 'Client',
        company: row.company || '',
        text: row.text || '',
        rating: row.rating || 5,
        project_name: row.project_name || null,
        avatar: row.avatar || null,
        status: row.status || 'approved',
        is_featured: row.is_featured ?? false,
      })
      .select('*')
      .single();
    return { testimonial: unwrap(res, 'Creating testimonial') as Testimonial };
  },
  update: async (id: number, data: Partial<Testimonial>) => {
    const { id: _ignored, created_at: _created, ...patch } = data;
    const res = await supabase.from('testimonials').update(patch).eq('id', id).select('*').single();
    return { testimonial: unwrap(res, 'Updating testimonial') as Testimonial };
  },
  updateStatus: async (id: number, status: 'pending' | 'approved' | 'rejected') => {
    const res = await supabase.from('testimonials').update({ status }).eq('id', id).select('*').single();
    return { testimonial: unwrap(res, 'Updating testimonial') as Testimonial };
  },
  bulkUpdateStatus: async (ids: number[], status: 'pending' | 'approved' | 'rejected') => {
    if (!ids.length) return;
    const res = await supabase.from('testimonials').update({ status }).in('id', ids);
    if (res.error) throw new Error(res.error.message);
  },
  bulkDelete: async (ids: number[]) => {
    if (!ids.length) return;
    const res = await supabase.from('testimonials').delete().in('id', ids);
    if (res.error) throw new Error(res.error.message);
  },
  delete: async (id: number) => {
    const res = await supabase.from('testimonials').delete().eq('id', id);
    if (res.error) throw new Error(res.error.message);
    return { message: 'Testimonial deleted' };
  },
};

export const contactAPI = {
  sendMessage: (data: {
    name: string;
    email: string;
    phone?: string;
    subject?: string;
    message: string;
    project_type?: string;
    estimated_budget?: string;
    source?: string;
    promo_code?: string;
  }) => callFunction<{ id: number; message: string }>('send-contact-message', data),

  getMessages: async (params?: { status?: string; source?: string; search?: string }) => {
    let query = supabase.from('contact_messages').select('*').order('id', { ascending: false });
    if (params?.status) query = query.eq('status', params.status);
    if (params?.source) query = query.eq('source', params.source);
    if (params?.search) {
      const term = `%${params.search.replace(/[%,]/g, '')}%`;
      query = query.or(
        `name.ilike.${term},email.ilike.${term},subject.ilike.${term},message.ilike.${term}`,
      );
    }

    const [list, unread, total] = await Promise.all([
      query,
      supabase.from('contact_messages').select('id', { count: 'exact', head: true }).eq('status', 'unread'),
      supabase.from('contact_messages').select('id', { count: 'exact', head: true }),
    ]);

    const messages = (unwrap(list, 'Loading messages') ?? []) as ContactMessage[];
    if (unread.error) throw new Error(unread.error.message);
    if (total.error) throw new Error(total.error.message);
    return {
      messages,
      unreadCount: unread.count ?? 0,
      totalCount: total.count ?? messages.length,
    };
  },

  updateStatus: async (id: number, status: ContactMessage['status']) => {
    const patch: { status: ContactMessage['status']; replied_at?: string } = { status };
    if (status === 'replied') {
      patch.replied_at = new Date().toISOString();
    }
    const res = await supabase.from('contact_messages').update(patch).eq('id', id).select('*').single();
    return { message: unwrap(res, 'Updating message') as ContactMessage };
  },
  updateMessage: async (
    id: number,
    patch: { status?: ContactMessage['status']; admin_notes?: string | null; replied_at?: string | null },
  ) => {
    const res = await supabase.from('contact_messages').update(patch).eq('id', id).select('*').single();
    return { message: unwrap(res, 'Updating message') as ContactMessage };
  },
  bulkUpdateStatus: async (ids: number[], status: ContactMessage['status']) => {
    if (!ids.length) return;
    const patch: { status: ContactMessage['status']; replied_at?: string } = { status };
    if (status === 'replied') {
      patch.replied_at = new Date().toISOString();
    }
    const res = await supabase.from('contact_messages').update(patch).in('id', ids);
    if (res.error) throw new Error(res.error.message);
  },
  bulkDelete: async (ids: number[]) => {
    if (!ids.length) return;
    const res = await supabase.from('contact_messages').delete().in('id', ids);
    if (res.error) throw new Error(res.error.message);
  },
  deleteMessage: async (id: number) => {
    const res = await supabase.from('contact_messages').delete().eq('id', id);
    if (res.error) throw new Error(res.error.message);
    return { message: 'Message deleted' };
  },
};

export const chatbotAPI = {
  ask: (message: string, conversationHistory?: unknown[], sessionId?: string) =>
    callFunction<{ reply: string; category?: string; suggestions?: string[] }>('chatbot-ask', {
      message,
      conversationHistory,
      session_id: sessionId,
    }),

  /** Qualified lead submitted directly through send-contact-message. */
  submitLead: (leadData: {
    name: string;
    email?: string;
    phone?: string;
    projectType?: string;
    budget?: string;
    timeline?: string;
    requirements?: string;
  }) =>
    callFunction<{ id: number; message: string }>('send-contact-message', {
      name: leadData.name,
      email: leadData.email || 'no-email-provided@chatbot.local',
      phone: leadData.phone,
      subject: `Chatbot lead — ${leadData.projectType || 'General project'}`,
      message: [
        leadData.requirements || 'Lead captured through the AI assistant.',
        leadData.timeline ? `Preferred timeline: ${leadData.timeline}` : null,
      ]
        .filter(Boolean)
        .join('\n\n'),
      project_type: leadData.projectType,
      estimated_budget: leadData.budget,
      source: 'chatbot',
    }),

  getKnowledge: async (): Promise<{ knowledge: ChatbotKnowledge[] }> => {
    const res = await supabase.from('chatbot_knowledge').select('*').order('order_index').order('id');
    return { knowledge: (unwrap(res, 'Loading knowledge base') ?? []) as ChatbotKnowledge[] };
  },
  createKnowledge: async (data: Partial<ChatbotKnowledge>) => {
    const { id: _ignored, ...row } = data;
    const res = await supabase
      .from('chatbot_knowledge')
      .insert(row as ChatbotKnowledge)
      .select('*')
      .single();
    return { knowledge: unwrap(res, 'Creating knowledge entry') as ChatbotKnowledge };
  },
  updateKnowledge: async (id: number, data: Partial<ChatbotKnowledge>) => {
    const { id: _ignored, ...patch } = data;
    const res = await supabase.from('chatbot_knowledge').update(patch).eq('id', id).select('*').single();
    return { knowledge: unwrap(res, 'Updating knowledge entry') as ChatbotKnowledge };
  },
  deleteKnowledge: async (id: number) => {
    const res = await supabase.from('chatbot_knowledge').delete().eq('id', id);
    if (res.error) throw new Error(res.error.message);
    return { message: 'Knowledge entry deleted' };
  },
  reorderKnowledge: async (orderedIds: number[]) => {
    await Promise.all(
      orderedIds.map((id, idx) =>
        supabase.from('chatbot_knowledge').update({ order_index: idx + 1 }).eq('id', id),
      ),
    );
  },
};

export const chatbotLogsAPI = {
  list: async (limit = 100): Promise<ChatbotLog[]> => {
    const res = await supabase
      .from('chatbot_logs')
      .select('*')
      .order('id', { ascending: false })
      .limit(limit);
    const rows = (unwrap(res, 'Loading chatbot logs') ?? []) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      id: Number(row.id),
      session_id: String(row.session_id ?? ''),
      user_message: String(row.user_message ?? ''),
      bot_reply: String(row.bot_reply ?? ''),
      matched_source: String(row.matched_source ?? 'fallback'),
      matched_kb_id: typeof row.matched_kb_id === 'number' ? row.matched_kb_id : null,
      suggestions: Array.isArray(row.suggestions) ? row.suggestions.map(String) : [],
      created_at: String(row.created_at ?? ''),
    }));
  },
  delete: async (id: number) => {
    const res = await supabase.from('chatbot_logs').delete().eq('id', id);
    if (res.error) throw new Error(res.error.message);
  },
  clearAll: async () => {
    const res = await supabase.from('chatbot_logs').delete().gte('id', 0);
    if (res.error) throw new Error(res.error.message);
  },
};

export const siteSettingsAPI = {
  get: async (): Promise<SiteSettings | null> => {
    const res = await supabase.from('site_settings').select('*').eq('id', 1).maybeSingle();
    if (res.error) throw new Error(res.error.message);
    return normalizeSiteSettings(res.data as Record<string, unknown> | null);
  },
  upsert: async (patch: Partial<Omit<SiteSettings, 'id' | 'updated_at'>>): Promise<SiteSettings> => {
    const payload: Record<string, unknown> = {
      ...patch,
      id: 1,
      updated_at: new Date().toISOString(),
    };
    const res = await supabase
      .from('site_settings')
      .upsert(payload as never, { onConflict: 'id' })
      .select('*')
      .single();
    return normalizeSiteSettings(unwrap(res, 'Saving site settings') as Record<string, unknown>)!;
  },
};

export const promoCodesAPI = {
  list: async (): Promise<PromoCode[]> => {
    const res = await supabase.from('promo_codes').select('*').order('id', { ascending: false });
    return (unwrap(res, 'Loading promo codes') ?? []) as PromoCode[];
  },
  create: async (data: Partial<PromoCode>): Promise<PromoCode> => {
    const { id: _ignored, created_at: _c, ...row } = data;
    const res = await supabase
      .from('promo_codes')
      .insert({
        code: (row.code ?? '').trim().toUpperCase(),
        discount_percent: Number(row.discount_percent ?? 10),
        description: row.description ?? '',
        is_active: row.is_active ?? true,
        max_uses: row.max_uses || null,
        expires_at: row.expires_at || null,
      })
      .select('*')
      .single();
    return unwrap(res, 'Creating promo code') as PromoCode;
  },
  update: async (id: number, patch: Partial<PromoCode>): Promise<PromoCode> => {
    const { id: _ignored, created_at: _c, ...rest } = patch;
    if (rest.code !== undefined) rest.code = rest.code.trim().toUpperCase();
    const res = await supabase.from('promo_codes').update(rest).eq('id', id).select('*').single();
    return unwrap(res, 'Updating promo code') as PromoCode;
  },
  delete: async (id: number) => {
    const res = await supabase.from('promo_codes').delete().eq('id', id);
    if (res.error) throw new Error(res.error.message);
  },
  validate: async (code: string): Promise<PromoValidationResult> => {
    const res = await supabase.rpc('validate_promo_code', { _code: code });
    const data = unwrap(res, 'Validating promo code');
    return (data ?? { valid: false, message: 'Could not validate code.' }) as unknown as PromoValidationResult;
  },
};

export const analyticsAPI = {
  /** Fire-and-forget: analytics must never block or break the UI. */
  track: async (event_type: string, metadata?: Record<string, unknown>) => {
    if (!isSupabaseConfigured) return;
    try {
      await supabase.functions.invoke('track-event', {
        body: {
          event_type,
          path: window.location.pathname,
          referrer: document.referrer,
          device_type: window.innerWidth < 768 ? 'mobile' : window.innerWidth < 1024 ? 'tablet' : 'desktop',
          metadata,
        },
      });
    } catch {
      // Non-blocking by design.
    }
  },

  /** Owner dashboard metrics & telemetry breakdowns computed from real rows only. */
  getSummary: async (daysRange?: number) => {
    const sinceIso = daysRange && daysRange > 0
      ? new Date(Date.now() - daysRange * 86_400_000).toISOString()
      : null;

    const countOf = (table: string, apply?: (q: DynamicQuery) => DynamicQuery) => {
      const base = dynamicTable(table).select('id', { count: 'exact', head: true });
      return apply ? apply(base) : base;
    };

    const eventsQueryBase = dynamicTable('analytics_events').select('*').order('id', { ascending: false }).limit(250);
    const eventsQuery = sinceIso ? eventsQueryBase.gte('created_at', sinceIso) : eventsQueryBase;

    const [
      projectsCount,
      skillsCount,
      experiencesCount,
      servicesCount,
      certificatesCount,
      testimonialsCount,
      pendingTestimonials,
      unread,
      totalMessages,
      pageViews,
      cvDownloads,
      projectTotals,
      sampledEvents,
      topProjects,
      recentMessages,
      chatbotChatsCount,
    ] = await Promise.all([
      countOf('projects'),
      countOf('skills'),
      countOf('experiences'),
      countOf('services'),
      countOf('certificates'),
      countOf('testimonials'),
      countOf('testimonials', (q) => q.eq('status', 'pending')),
      countOf('contact_messages', (q) => q.eq('status', 'unread')),
      countOf('contact_messages'),
      countOf('analytics_events', (q) =>
        sinceIso ? q.eq('event_type', 'pageview').gte('created_at', sinceIso) : q.eq('event_type', 'pageview'),
      ),
      countOf('analytics_events', (q) =>
        sinceIso ? q.eq('event_type', 'cv_download').gte('created_at', sinceIso) : q.eq('event_type', 'cv_download'),
      ),
      supabase.from('projects').select('likes, views, featured'),
      eventsQuery,
      supabase.from('projects').select('id, title, category, views, likes').order('views', { ascending: false }).limit(5),
      supabase
        .from('contact_messages')
        .select('id, name, email, subject, source, status, created_at')
        .order('id', { ascending: false })
        .limit(5),
      countOf('chatbot_logs'),
    ]);

    const firstError =
      projectsCount.error ||
      skillsCount.error ||
      experiencesCount.error ||
      servicesCount.error ||
      certificatesCount.error ||
      testimonialsCount.error ||
      pendingTestimonials.error ||
      unread.error ||
      totalMessages.error ||
      pageViews.error ||
      cvDownloads.error ||
      projectTotals.error ||
      sampledEvents.error ||
      topProjects.error ||
      recentMessages.error;

    if (firstError) {
      throw new Error(firstError.message);
    }

    const totals = (projectTotals.data ?? []) as { likes: number; views: number; featured?: boolean }[];
    const eventsList = (sampledEvents.data ?? []) as Array<{
      id: number;
      event_type: string;
      path: string | null;
      device_type: string | null;
      created_at: string;
      metadata: unknown;
    }>;

    const eventTypeCounts: Record<string, number> = {};
    const deviceBreakdown: Record<string, number> = {};
    const pathCounts: Record<string, number> = {};

    for (const ev of eventsList) {
      eventTypeCounts[ev.event_type] = (eventTypeCounts[ev.event_type] ?? 0) + 1;
      const dev = ev.device_type || 'unknown';
      deviceBreakdown[dev] = (deviceBreakdown[dev] ?? 0) + 1;
      const path = ev.path || '/';
      pathCounts[path] = (pathCounts[path] ?? 0) + 1;
    }

    const topPaths = Object.entries(pathCounts)
      .map(([path, count]) => ({ path, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    return {
      counts: {
        projects: projectsCount.count ?? 0,
        featuredProjects: totals.filter((p) => p.featured).length,
        skills: skillsCount.count ?? 0,
        experiences: experiencesCount.count ?? 0,
        services: servicesCount.count ?? 0,
        certificates: certificatesCount.count ?? 0,
        testimonials: testimonialsCount.count ?? 0,
        pendingTestimonials: pendingTestimonials.count ?? 0,
        unreadMessages: unread.count ?? 0,
        totalMessages: totalMessages.count ?? 0,
        pageViews: pageViews.count ?? 0,
        cvDownloads: cvDownloads.count ?? 0,
        totalLikes: totals.reduce((sum, p) => sum + (p.likes ?? 0), 0),
        totalProjectViews: totals.reduce((sum, p) => sum + (p.views ?? 0), 0),
        chatbotChats: chatbotChatsCount.error ? 0 : (chatbotChatsCount.count ?? 0),
      },
      eventTypeCounts,
      deviceBreakdown,
      topPaths,
      recentEvents: eventsList.slice(0, 15),
      topProjects: topProjects.data ?? [],
      recentMessages: recentMessages.data ?? [],
    };
  },

  clearEvents: async (olderThanDays?: number) => {
    if (olderThanDays && olderThanDays > 0) {
      const cutoff = new Date(Date.now() - olderThanDays * 86_400_000).toISOString();
      const res = await supabase.from('analytics_events').delete().lt('created_at', cutoff);
      if (res.error) throw new Error(res.error.message);
      return;
    }
    const res = await supabase.from('analytics_events').delete().gte('id', 0);
    if (res.error) throw new Error(res.error.message);
  },
};

export const authAPI = {
  login: async (email: string, password: string): Promise<{ user: AdminUser }> => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    const user = data.user;
    if (!user) throw new Error('Sign in failed. Please try again.');

    const isOwner = await authAPI.isOwner(user.id);
    if (!isOwner) {
      await supabase.auth.signOut();
      throw new Error('This account does not have owner access.');
    }

    return {
      user: {
        id: user.id,
        email: user.email ?? email,
        name: (user.user_metadata?.name as string) ?? 'Site Owner',
        role: 'admin',
        avatar_url: (user.user_metadata?.avatar_url as string) ?? '',
      },
    };
  },

  /** Reads the roles table — roles are never stored on the user record itself. */
  isOwner: async (userId: string): Promise<boolean> => {
    const { data, error } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .eq('role', 'admin')
      .maybeSingle();
    if (error) {
      console.error('Role check failed:', error.message);
      return false;
    }
    return Boolean(data);
  },

  getMe: async (): Promise<{ user: AdminUser }> => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw new Error('No active session.');
    if (!(await authAPI.isOwner(data.user.id))) throw new Error('Not the site owner.');
    return {
      user: {
        id: data.user.id,
        email: data.user.email ?? '',
        name: (data.user.user_metadata?.name as string) ?? 'Site Owner',
        role: 'admin',
        avatar_url: (data.user.user_metadata?.avatar_url as string) ?? '',
      },
    };
  },

  logout: async () => {
    await supabase.auth.signOut();
  },

  changePassword: async (currentPassword: string, newPassword: string) => {
    const { data: sessionData } = await supabase.auth.getUser();
    const email = sessionData.user?.email;
    if (!email) throw new Error('No active session.');

    // Re-authenticate first so a hijacked tab cannot silently change the password.
    const { error: reauthError } = await supabase.auth.signInWithPassword({
      email,
      password: currentPassword,
    });
    if (reauthError) throw new Error('Current password is incorrect.');

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
    return { message: 'Password updated successfully.' };
  },

  updateProfile: async (name: string, email: string) => {
    await authAPI.updateAccount({ name, email });
    return { message: 'Admin profile updated.' };
  },

  /**
   * Patches the signed-in auth user. Name and avatar live in user metadata; the
   * e-mail goes through the auth server, which sends a confirmation link before
   * the new address becomes usable for signing in.
   */
  updateAccount: async (
    patch: { name?: string; email?: string; avatar_url?: string },
  ): Promise<{ user: AdminUser }> => {
    const { data: current, error: currentError } = await supabase.auth.getUser();
    if (currentError || !current.user) throw new Error('No active session.');

    const metadata: Record<string, unknown> = { ...(current.user.user_metadata ?? {}) };
    if (patch.name !== undefined) metadata.name = patch.name;
    if (patch.avatar_url !== undefined) metadata.avatar_url = patch.avatar_url;

    const payload: { data: Record<string, unknown>; email?: string } = { data: metadata };
    if (patch.email && patch.email.toLowerCase() !== (current.user.email ?? '').toLowerCase()) {
      payload.email = patch.email;
    }

    const { data, error } = await supabase.auth.updateUser(payload);
    if (error) throw new Error(error.message);

    const user = data.user ?? current.user;
    return {
      user: {
        id: user.id,
        // While an e-mail change is pending confirmation the old address stays active.
        email: user.email ?? '',
        name: (user.user_metadata?.name as string) ?? 'Site Owner',
        role: 'admin',
        avatar_url: (user.user_metadata?.avatar_url as string) ?? '',
      },
    };
  },

  /** Tells the login screen whether a first-time owner account still needs creating. */
  needsSetup: async (): Promise<boolean> => {
    try {
      const res = await callFunction<{ needsSetup: boolean }>('admin-bootstrap', { mode: 'status' });
      return Boolean(res.needsSetup);
    } catch {
      return false;
    }
  },

  /** Detailed check so login / admin screens can distinguish setup needed vs backend offline / undeployed functions. */
  checkSetupStatus: async (): Promise<{
    reachable: boolean;
    functionsDeployed: boolean;
    needsSetup: boolean;
    error?: string;
  }> => {
    try {
      const res = await callFunction<{ needsSetup: boolean }>('admin-bootstrap', { mode: 'status' });
      return { reachable: true, functionsDeployed: true, needsSetup: Boolean(res.needsSetup) };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Supabase backend.';
      const missingFn = msg.toLowerCase().includes('not deployed') || msg.includes('404');
      return {
        reachable: false,
        functionsDeployed: !missingFn,
        needsSetup: false,
        error: msg,
      };
    }
  },

  createOwner: (name: string, email: string, password: string) =>
    callFunction<{ message: string }>('admin-bootstrap', { name, email, password }),
};

export const adminUsersAPI = {
  list: async (): Promise<AdminDirectoryUser[]> => {
    const res = await callFunction<{ users: AdminDirectoryUser[] }>('admin-users', { action: 'list' });
    return res.users ?? [];
  },
  create: async (payload: {
    email: string;
    password: string;
    name?: string;
    is_admin?: boolean;
  }): Promise<{ user: AdminDirectoryUser | null; users: AdminDirectoryUser[] }> => {
    return await callFunction<{ user: AdminDirectoryUser | null; users: AdminDirectoryUser[] }>(
      'admin-users',
      { action: 'create', ...payload },
    );
  },
  setAdminRole: async (user_id: string, make_admin: boolean): Promise<{ users: AdminDirectoryUser[] }> => {
    return await callFunction<{ users: AdminDirectoryUser[] }>('admin-users', {
      action: 'set_admin_role',
      user_id,
      make_admin,
    });
  },
  delete: async (user_id: string): Promise<{ users: AdminDirectoryUser[] }> => {
    return await callFunction<{ users: AdminDirectoryUser[] }>('admin-users', {
      action: 'delete',
      user_id,
    });
  },
};

export const seedAPI = {
  /** Idempotently imports starter portfolio content into empty Supabase tables. */
  seedPortfolio: () =>
    callFunction<{ message: string; seeded: Record<string, number | string> }>('seed-portfolio'),
};

export const backupAPI = {
  /** Exports all live CMS tables as a portable structured JSON backup. */
  exportAll: async () => {
    const [
      profileRes,
      settingsRes,
      projectsRes,
      skillsRes,
      experiencesRes,
      servicesRes,
      certificatesRes,
      testimonialsRes,
      kbRes,
      promosRes,
      messagesRes,
    ] = await Promise.all([
      supabase.from('profile').select('*').eq('id', 1).maybeSingle(),
      supabase.from('site_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('projects').select('*').order('order_index').order('id'),
      supabase.from('skills').select('*').order('order_index').order('id'),
      supabase.from('experiences').select('*').order('order_index').order('id'),
      supabase.from('services').select('*').order('order_index').order('id'),
      supabase.from('certificates').select('*').order('order_index').order('id'),
      supabase.from('testimonials').select('*').order('id'),
      supabase.from('chatbot_knowledge').select('*').order('order_index').order('id'),
      supabase.from('promo_codes').select('*').order('id'),
      supabase.from('contact_messages').select('*').order('id'),
    ]);

    return {
      exported_at: new Date().toISOString(),
      version: 2,
      profile: profileRes.data ? [profileRes.data] : [],
      site_settings: settingsRes.data ? [settingsRes.data] : [],
      projects: projectsRes.data ?? [],
      skills: skillsRes.data ?? [],
      experiences: experiencesRes.data ?? [],
      services: servicesRes.data ?? [],
      certificates: certificatesRes.data ?? [],
      testimonials: testimonialsRes.data ?? [],
      chatbot_knowledge: kbRes.data ?? [],
      promo_codes: promosRes.data ?? [],
      contact_messages: messagesRes.data ?? [],
    };
  },
};

export const uploadAPI = {
  /**
   * Uploads into the public-read `portfolio-media` storage bucket (writes/deletes stay strictly owner-only via RLS)
   * and returns a permanent public URL.
   */
  uploadFile: async (file: File): Promise<{ url: string; filename: string }> => {
    const MAX_BYTES = 10 * 1024 * 1024;
    if (file.size > MAX_BYTES) {
      throw new Error('File is larger than the 10MB limit.');
    }

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      throw new Error('Admin sign-in is required to upload media.');
    }

    const extension = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : 'bin';
    const uuid =
      typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
    const safeName = `${Date.now()}-${uuid}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from('portfolio-media')
      .upload(safeName, file, { cacheControl: '31536000', upsert: false });
    if (uploadError) throw new Error(uploadError.message);

    const { data: pub } = supabase.storage.from('portfolio-media').getPublicUrl(safeName);
    if (!pub?.publicUrl) {
      throw new Error('Could not resolve uploaded file URL.');
    }

    return { url: pub.publicUrl, filename: safeName };
  },

  deleteByUrl: async (url: string) => {
    const marker = '/portfolio-media/';
    const idx = url.indexOf(marker);
    if (idx === -1) return;
    const rawPath = url.slice(idx + marker.length).split('?')[0];
    if (!rawPath) return;
    await supabase.storage.from('portfolio-media').remove([decodeURIComponent(rawPath)]);
  },
};
