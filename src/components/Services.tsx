// ============================================================================
// Services.tsx
// ----------------------------------------------------------------------------
// Database-driven services, package tiers, add-ons, promo validation and the
// interactive scope estimator, presented with a modern, responsive UI.
//
// Design goals:
//  - Pricing is always honest and derived from real data (never invented).
//  - A low-cost entry offer ("Launch Lite") lets small clients start today.
//  - Every animation is opt-in and degrades on low-tier / reduced-motion.
//  - The booking + estimator flows stay wired to Supabase through the single
//    data layer in src/api/services.ts.
// ============================================================================
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useSpring,
  type Variants,
} from 'framer-motion';
import Tilt from 'react-parallax-tilt';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Brain,
  Calculator,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Code,
  Copy,
  Cpu,
  Database,
  Flame,
  Gauge,
  Gift,
  Globe,
  Layers,
  Lock,
  Plus,
  Rocket,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Target,
  TicketPercent,
  TrendingUp,
  Users,
  Wallet,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { FaWhatsapp } from 'react-icons/fa';
import toast from 'react-hot-toast';
import { usePublicPortfolio } from '../context/PortfolioContext';
import { useSound } from '../context/SoundContext';
import { useDeviceCapabilities } from '../context/DeviceCapabilitiesContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useCountUp } from '../hooks/useCountUp';
import { useIsMobile } from '../hooks/use-mobile';
import { lockScroll, unlockScroll } from '../lib/scrollLock';
import { scrollToSection } from '../lib/scrollTo';
import { cn } from '../lib/utils';
import { LAUNCH_LITE_PRICE } from '../lib/pricing';
import {
  analyticsAPI,
  contactAPI,
  promoCodesAPI,
  type EstimatorConfig,
  type Service,
  type ServicePackageOption,
} from '../api/services';
import SmartMarquee from './common/SmartMarquee';

// ============================================================================
// MOTION PRIMITIVES
// ============================================================================

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

/**
 * Filterable-card entrance. `custom` carries the card index so the stagger can
 * live in the variant instead of a per-element transition prop (which would
 * also override the exit timing).
 */
const CARD_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 22, scale: 0.98 },
  visible: (index: number = 0) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.5, delay: Math.min(index * 0.04, 0.2), ease: EASE_OUT },
  }),
  exit: { opacity: 0, scale: 0.96, transition: { duration: 0.18 } },
};

const CARD_VARIANTS_REDUCED: Variants = {
  hidden: { opacity: 0 },
  visible: (index: number = 0) => ({
    opacity: 1,
    transition: { duration: 0.2, delay: Math.min(index * 0.02, 0.1) },
  }),
  exit: { opacity: 0, transition: { duration: 0.15 } },
};

// ============================================================================
// STATIC PRESENTATION DATA
// ============================================================================

const ICON_COMPONENTS: Record<string, React.ReactNode> = {
  Brain: <Brain className="h-5 w-5" />,
  Smartphone: <Smartphone className="h-5 w-5" />,
  Database: <Database className="h-5 w-5" />,
  Globe: <Globe className="h-5 w-5" />,
  Zap: <Zap className="h-5 w-5" />,
  Code: <Code className="h-5 w-5" />,
  Lock: <Lock className="h-5 w-5" />,
  Cpu: <Cpu className="h-5 w-5" />,
  TrendingUp: <TrendingUp className="h-5 w-5" />,
  Layers: <Layers className="h-5 w-5" />,
  Wallet: <Wallet className="h-5 w-5" />,
  Rocket: <Rocket className="h-5 w-5" />,
  Gauge: <Gauge className="h-5 w-5" />,
  ShieldCheck: <ShieldCheck className="h-5 w-5" />,
};

const CATEGORY_LABELS: Record<string, string> = {
  all: 'All Services',
  web: 'Web & SaaS',
  ai: 'AI & ML',
  mobile: 'Mobile Apps',
  backend: 'Backend & APIs',
  cloud: 'Cloud & DevOps',
  design: 'UI / UX Design',
};

const TRUST_TAGS = [
  'React',
  'TypeScript',
  'Next.js',
  'Supabase',
  'PostgreSQL',
  'Tailwind CSS',
  'Framer Motion',
  'Node.js',
  'Python',
  'FastAPI',
  'Flutter',
  'OpenAI',
  'Claude',
  'Docker',
  'Stripe',
  'Vercel',
];

const FAQ_ITEMS: { question: string; answer: string }[] = [
  {
    question: 'How does the low-price Launch Lite sprint work?',
    answer:
      'Launch Lite is a fixed-scope entry offer for one small, well-defined deliverable: a single landing page, a small bug-fix bundle, or one automation. The scope is agreed in writing before we start, the price is fixed at $149, and delivery is typically 48–72 hours. Larger work is quoted through the package tiers or the estimator.',
  },
  {
    question: 'Do I really own the code and design files?',
    answer:
      'Yes. On final handover you receive the full repository, deployment configuration and design assets. There is no vendor lock-in and no license fee to keep using what was built for you.',
  },
  {
    question: 'How are payments structured?',
    answer:
      'Projects are split into milestones: a deposit to reserve the sprint, a build payment at the demo stage, and the balance at handover. The exact split is written into the proposal, so you never pay the whole project upfront.',
  },
  {
    question: 'Can you work with my existing codebase or team?',
    answer:
      'Absolutely. I start with a short audit of your repository, stack and goals, then work in your existing conventions. That covers feature work, performance rescue, security hardening, or taking over an unfinished build.',
  },
  {
    question: 'What if I need changes after delivery?',
    answer:
      'Every engagement includes a post-launch fix window (7 days on Launch Lite, 14–30 days on larger builds). After that, small changes can be handled as add-ons or a monthly maintenance retainer.',
  },
  {
    question: 'How fast can we start?',
    answer:
      'Usually within 24–48 hours of the brief being accepted. Use the estimator or the booking dialog to send your scope, and you will get a reply within one business day.',
  },
];

// LAUNCH_LITE_PRICE lives in src/lib/pricing.ts so Contact.tsx advertises the
// exact same entry price.

const LAUNCH_LITE_SERVICE: Service = {
  id: -1,
  title: 'Launch Lite Sprint',
  icon: 'Zap',
  description:
    'A focused 48–72 hour sprint for founders who need one polished landing page, a small bug-fix bundle, or a single automation shipped fast.',
  features: [
    'One responsive landing page (up to 5 sections)',
    'Mobile, tablet & desktop polish',
    'Contact form + WhatsApp CTA wiring',
    'Basic SEO, analytics and deployment',
    '7-day post-launch bug support',
  ],
  starting_price: `$${LAUNCH_LITE_PRICE}`,
  timeline_estimate: '48-72 hours',
  category: 'web',
  badge: 'Entry Offer',
  packages: [
    {
      name: 'Launch Lite Sprint',
      price: LAUNCH_LITE_PRICE,
      delivery: '48-72 hours',
      description: 'One small, well-defined deliverable shipped end-to-end.',
      features: [
        '1 page or 1 small feature',
        'Responsive + accessible UI',
        'Deploy + handover notes',
        '7 days of bug fixes',
      ],
    },
  ],
  addons: [
    { id: 'lite-extra-section', name: 'Extra landing section', price: 49, timelineImpact: '+1 day' },
    { id: 'lite-copy', name: 'Conversion copy polish', price: 39, timelineImpact: '+1 day' },
    { id: 'lite-seo', name: 'Advanced SEO & schema', price: 59, timelineImpact: '+1 day' },
  ],
  is_active: true,
  order_index: -1,
};

// ============================================================================
// PURE HELPERS
// ============================================================================

const formatUSD = (value: number): string =>
  `$${Math.round(Number.isFinite(value) ? value : 0).toLocaleString()}`;

const parseNumericPrice = (value?: string | null): number => {
  if (!value) return 0;
  const parsed = Number.parseFloat(value.replace(/[^0-9.]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};

/**
 * Pulls the numeric part out of CMS strings like "5+", "120+", "99%" or
 * "4 yrs" so the same counter can render every profile stat.
 */
const parseMetric = (value?: string | null): { end: number; suffix: string } | null => {
  if (!value) return null;
  const match = value.match(/(\d[\d,]*(?:\.\d+)?)/);
  if (!match) return null;
  const end = Number(match[1].replace(/,/g, ''));
  if (!Number.isFinite(end)) return null;

  const after = value.slice((match.index ?? 0) + match[0].length).trim();
  const suffixMatch = after.match(/^[+%kKmM]/);
  return { end, suffix: suffixMatch ? suffixMatch[0] : '' };
};

const getServiceFromPrice = (service: Service): number => {
  const packagePrices = (service.packages ?? [])
    .map((pkg) => Number(pkg.price) || 0)
    .filter((price) => price > 0);
  if (packagePrices.length > 0) return Math.min(...packagePrices);
  return parseNumericPrice(service.starting_price);
};

/** Highest feature-count-per-dollar package, used for the "Best value" chip. */
const getBestValuePackageIndex = (packages: ServicePackageOption[]): number => {
  if (packages.length < 2) return -1;
  let bestIndex = -1;
  let bestScore = -Infinity;
  packages.forEach((pkg, index) => {
    const price = Number(pkg.price) || 0;
    if (price <= 0) return;
    const score = ((pkg.features?.length ?? 0) + 1) / price;
    if (score > bestScore) {
      bestScore = score;
      bestIndex = index;
    }
  });
  return bestIndex;
};

const calculateEstimateTotal = (
  basePrice: number,
  featurePrices: number[],
  urgencyMultiplier: number,
  discountPercent: number,
): number => {
  const raw =
    (basePrice + featurePrices.reduce((sum, price) => sum + price, 0)) *
    (urgencyMultiplier || 1);
  return Math.max(0, Math.round(raw * (1 - (discountPercent || 0) / 100)));
};

const addBusinessDays = (start: Date, days: number): Date => {
  const date = new Date(start);
  let remaining = Math.max(0, Math.round(days));
  while (remaining > 0) {
    date.setDate(date.getDate() + 1);
    const day = date.getDay();
    if (day !== 0 && day !== 6) remaining -= 1;
  }
  return date;
};

const formatDeliveryDate = (date: Date): string =>
  new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(date);

interface BudgetPlan {
  baseId: string;
  featureIds: string[];
  urgencyId: string;
  tierId: string;
  total: number;
}

/**
 * Budget-first estimating: chooses the platform / pace / segment combination
 * that fits the budget while maximising the number of useful modules.
 * Ties prefer the larger base project, then the slower (cheaper) pace.
 */
const optimizeScopeForBudget = (config: EstimatorConfig, budget: number): BudgetPlan | null => {
  if (!Number.isFinite(budget) || budget <= 0) return null;

  let best: (BudgetPlan & { score: number }) | null = null;

  for (const base of config.base_projects) {
    for (const urgency of config.urgency_multipliers) {
      for (const tier of config.client_tiers) {
        const totalFor = (featureIds: string[]) =>
          calculateEstimateTotal(
            Number(base.basePrice) || 0,
            featureIds.map(
              (id) => Number(config.features.find((feature) => feature.id === id)?.price) || 0,
            ),
            Number(urgency.multiplier) || 1,
            Number(tier.discountPercent) || 0,
          );

        // The platform itself must fit before adding modules.
        if (totalFor([]) > budget) continue;

        const featureIds = config.features
          .slice()
          .sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0))
          .reduce<string[]>((accepted, feature) => {
            if (totalFor([...accepted, feature.id]) <= budget) accepted.push(feature.id);
            return accepted;
          }, []);

        const total = totalFor(featureIds);
        const score =
          featureIds.length * 10_000 +
          (Number(base.basePrice) || 0) -
          (Number(urgency.multiplier) || 1) * 100;

        if (!best || score > best.score) {
          best = {
            baseId: base.id,
            featureIds,
            urgencyId: urgency.id,
            tierId: tier.id,
            total,
            score,
          };
        }
      }
    }
  }

  if (!best) return null;
  return {
    baseId: best.baseId,
    featureIds: best.featureIds,
    urgencyId: best.urgencyId,
    tierId: best.tierId,
    total: best.total,
  };
};

interface SavedEstimatorState {
  baseId: string;
  featureIds: string[];
  urgencyId: string;
  tierId: string;
}

const ESTIMATOR_STORAGE_KEY = 'mah-services-estimator-v1';

const readSavedEstimatorState = (): SavedEstimatorState | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ESTIMATOR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedEstimatorState>;
    return {
      baseId: typeof parsed.baseId === 'string' ? parsed.baseId : '',
      featureIds: Array.isArray(parsed.featureIds)
        ? parsed.featureIds.filter((id): id is string => typeof id === 'string')
        : [],
      urgencyId: typeof parsed.urgencyId === 'string' ? parsed.urgencyId : '',
      tierId: typeof parsed.tierId === 'string' ? parsed.tierId : '',
    };
  } catch {
    return null;
  }
};

const writeSavedEstimatorState = (state: SavedEstimatorState): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ESTIMATOR_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode or a full quota must never break the page.
  }
};

/** Clipboard with a legacy fallback for non-secure origins / older webviews. */
const copyText = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the textarea strategy.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
};

// ============================================================================
// SMALL UI COMPONENTS
// ============================================================================

interface PriceProps {
  value: number;
  className?: string;
}

/** Spring-driven price. Mounted only when motion is allowed. */
const SpringPrice = ({ value, className }: PriceProps) => {
  const motionValue = useMotionValue(value);
  const spring = useSpring(motionValue, { stiffness: 110, damping: 20, mass: 0.4 });
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    motionValue.set(value);
  }, [motionValue, value]);

  useMotionValueEvent(spring, 'change', (latest) => setDisplay(Math.round(latest)));

  return <span className={cn('tabular-nums', className)}>{formatUSD(display)}</span>;
};

/** Animated price that collapses to plain text under reduced motion. */
const AnimatedPrice = ({ value, className }: PriceProps) => {
  const { reducedMotion } = useDeviceCapabilities();
  if (reducedMotion) {
    return <span className={cn('tabular-nums', className)}>{formatUSD(value)}</span>;
  }
  return <SpringPrice value={value} className={className} />;
};

interface StatCounterProps {
  value?: string;
  label: string;
  icon: LucideIcon;
}

const StatCounter = ({ value, label, icon: Icon }: StatCounterProps) => {
  const parsed = parseMetric(value);
  const { ref, displayValue } = useCountUp({
    end: parsed?.end ?? 0,
    suffix: parsed?.suffix ?? '',
    duration: 1500,
  });

  if (!parsed) return null;

  return (
    <div className="flex flex-col items-center gap-1 rounded-2xl border border-gray-200/80 bg-white/70 p-3.5 text-center backdrop-blur-sm dark:border-gray-800 dark:bg-gray-900/60">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
        <Icon className="h-4 w-4" />
      </span>
      <span
        ref={ref as unknown as React.RefObject<HTMLSpanElement>}
        className="text-xl font-black tabular-nums text-gray-900 dark:text-white sm:text-2xl"
      >
        {displayValue}
      </span>
      <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 sm:text-[10px]">
        {label}
      </span>
    </div>
  );
};

interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  enabled?: boolean;
}

/**
 * Pointer-tracked spotlight. The gradient position is written straight to CSS
 * custom properties, so moving the mouse never re-renders React.
 */
const SpotlightCard = ({ children, className, enabled = true }: SpotlightCardProps) => {
  const ref = useRef<HTMLDivElement>(null);

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!enabled || !ref.current) return;
      const rect = ref.current.getBoundingClientRect();
      ref.current.style.setProperty('--spot-x', `${event.clientX - rect.left}px`);
      ref.current.style.setProperty('--spot-y', `${event.clientY - rect.top}px`);
    },
    [enabled],
  );

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      className={cn('group/spot relative overflow-hidden', className)}
    >
      {enabled && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover/spot:opacity-100"
          style={{
            background:
              'radial-gradient(650px circle at var(--spot-x, 50%) var(--spot-y, 0%), rgba(59, 130, 246, 0.14), transparent 45%)',
          }}
        />
      )}
      <div className="relative h-full">{children}</div>
    </div>
  );
};

interface ServiceCardProps {
  service: Service;
  isLowestPrice: boolean;
  canTilt: boolean;
  spotlightEnabled: boolean;
  whatsappHref: string | null;
  onBook: (service: Service, packageIndex?: number) => void;
  onHover: () => void;
}

const ServiceCard = memo(
  ({
    service,
    isLowestPrice,
    canTilt,
    spotlightEnabled,
    whatsappHref,
    onBook,
    onHover,
  }: ServiceCardProps) => {
    const packages = service.packages ?? [];
    const fromPrice = getServiceFromPrice(service);
    const displayPrice = fromPrice > 0 ? formatUSD(fromPrice) : service.starting_price || 'Custom quote';

    return (
      <Tilt
        tiltMaxAngleX={canTilt ? 5 : 0}
        tiltMaxAngleY={canTilt ? 5 : 0}
        perspective={1200}
        scale={canTilt ? 1.015 : 1}
        transitionSpeed={600}
        className="h-full"
      >
        <SpotlightCard
          enabled={spotlightEnabled}
          className="flex h-full flex-col justify-between rounded-3xl border border-gray-200/90 bg-white/90 p-5 shadow-lg shadow-gray-900/[0.03] backdrop-blur-xl transition-all duration-500 hover:border-blue-500/50 hover:shadow-2xl hover:shadow-blue-500/10 dark:border-gray-800 dark:bg-gray-900/90 sm:p-6"
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/25 transition-transform duration-500 group-hover/spot:scale-110 group-hover/spot:-rotate-3">
                  {ICON_COMPONENTS[service.icon] || <Code className="h-5 w-5" />}
                  <span aria-hidden className="absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/25" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {service.badge && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                        <Flame className="h-3 w-3" />
                        {service.badge}
                      </span>
                    )}
                    {isLowestPrice && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                        <BadgeCheck className="h-3 w-3" />
                        Lowest entry
                      </span>
                    )}
                  </div>
                  {service.category && (
                    <span className="mt-1 block text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      {CATEGORY_LABELS[service.category.toLowerCase()] ?? service.category}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-lg font-extrabold leading-snug text-gray-900 transition-colors group-hover/spot:text-blue-600 dark:text-white dark:group-hover/spot:text-blue-400 sm:text-xl">
                {service.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-gray-600 dark:text-gray-400 sm:text-sm">
                {service.description}
              </p>
            </div>

            {service.features.length > 0 && (
              <ul className="space-y-2 border-t border-gray-100 pt-3 dark:border-gray-800">
                {service.features.slice(0, 4).map((feature, index) => (
                  <li
                    key={`${feature}-${index}`}
                    className="flex items-start gap-2 text-xs text-gray-700 dark:text-gray-300"
                  >
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-500">
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    </span>
                    <span className="leading-snug">{feature}</span>
                  </li>
                ))}
                {service.features.length > 4 && (
                  <li className="pl-6 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                    +{service.features.length - 4} more inclusions
                  </li>
                )}
              </ul>
            )}

            {packages.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {packages.slice(0, 3).map((pkg, index) => (
                  <button
                    key={`${pkg.name}-${index}`}
                    type="button"
                    onClick={() => onBook(service, index)}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-gray-50/80 px-2 py-1 text-[10px] font-bold text-gray-600 transition-colors hover:border-blue-500/50 hover:bg-blue-50 hover:text-blue-600 dark:border-gray-700 dark:bg-gray-800/70 dark:text-gray-300 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
                  >
                    <span className="max-w-[92px] truncate">{pkg.name}</span>
                    <span className="text-blue-600 dark:text-blue-400">
                      ${Number(pkg.price).toLocaleString()}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5 space-y-3 border-t border-gray-100 pt-4 dark:border-gray-800">
            <div className="flex items-end justify-between gap-3">
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  Starting from
                </span>
                <span className="text-xl font-black tabular-nums text-blue-600 dark:text-blue-400 sm:text-2xl">
                  {displayPrice}
                </span>
              </div>
              {service.timeline_estimate && (
                <div className="text-right">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Delivery
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-gray-700 dark:text-gray-200">
                    <Clock className="h-3 w-3 text-purple-500" />
                    {service.timeline_estimate}
                  </span>
                </div>
              )}
            </div>

            <div className={cn('grid gap-2', whatsappHref ? 'grid-cols-2' : 'grid-cols-1')}>
              <button
                type="button"
                onClick={() => onBook(service)}
                onMouseEnter={onHover}
                onFocus={onHover}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-3 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:from-blue-700 hover:to-indigo-700 active:scale-95"
              >
                <span>{packages.length ? 'Compare & book' : 'Book service'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>

              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs font-bold text-emerald-600 transition-all hover:bg-emerald-500/20 active:scale-95 dark:text-emerald-400"
                >
                  <FaWhatsapp className="h-3.5 w-3.5" />
                  <span>WhatsApp</span>
                </a>
              )}
            </div>
          </div>
        </SpotlightCard>
      </Tilt>
    );
  },
);
ServiceCard.displayName = 'ServiceCard';

interface LaunchLiteCardProps {
  onBook: (service: Service, packageIndex?: number) => void;
  whatsappHref: string | null;
}

const LaunchLiteCard = ({ onBook, whatsappHref }: LaunchLiteCardProps) => {
  const { reducedMotion, tier } = useDeviceCapabilities();

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: reducedMotion ? 0.2 : 0.5, ease: EASE_OUT }}
      className="relative overflow-hidden rounded-3xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/[0.07] via-white to-blue-500/[0.05] p-5 shadow-lg shadow-emerald-500/5 dark:from-emerald-500/10 dark:via-gray-900 dark:to-blue-500/10 sm:p-7"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl"
      />
      {tier !== 'low' && !reducedMotion && (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute right-6 top-6 h-24 w-24 rounded-full border border-emerald-500/20"
          animate={{ scale: [1, 1.15, 1], opacity: [0.5, 0.2, 0.5] }}
          transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}

      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-500 text-white shadow-lg shadow-emerald-500/25">
            <Rocket className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                <Sparkles className="h-3 w-3" />
                New client entry price
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                48–72h delivery
              </span>
            </div>
            <h3 className="text-lg font-black text-gray-900 dark:text-white sm:text-xl">
              {LAUNCH_LITE_SERVICE.title}
            </h3>
            <p className="max-w-xl text-xs leading-relaxed text-gray-600 dark:text-gray-400">
              {LAUNCH_LITE_SERVICE.description}
            </p>
            <ul className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
              {LAUNCH_LITE_SERVICE.features.slice(0, 4).map((feature) => (
                <li
                  key={feature}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-gray-500 dark:text-gray-400"
                >
                  <Check className="h-3 w-3 text-emerald-500" />
                  {feature}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center lg:flex-col lg:items-stretch xl:flex-row">
          <div className="text-center sm:text-left">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">
              Starting at
            </span>
            <div className="flex items-baseline justify-center gap-1 sm:justify-start">
              <span className="text-3xl font-black text-emerald-600 dark:text-emerald-400">
                {formatUSD(LAUNCH_LITE_PRICE)}
              </span>
              <span className="text-[10px] font-bold text-gray-400">one-time</span>
            </div>
            <span className="text-[10px] font-semibold text-gray-400">
              Fixed scope · no surprise fees
            </span>
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onBook(LAUNCH_LITE_SERVICE)}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-500/20 transition-all hover:from-emerald-700 hover:to-teal-700 active:scale-95"
            >
              Book Launch Lite
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-600 transition-all hover:bg-emerald-500/20 active:scale-95 dark:text-emerald-400"
              >
                <FaWhatsapp className="h-3.5 w-3.5" />
                Quick chat
              </a>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
};

const FaqAccordion = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const { reducedMotion } = useDeviceCapabilities();

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      {FAQ_ITEMS.map((item, index) => {
        const isOpen = openIndex === index;
        return (
          <div
            key={item.question}
            className={cn(
              'overflow-hidden rounded-2xl border transition-colors duration-300',
              isOpen
                ? 'border-blue-500/30 bg-blue-500/[0.03] dark:bg-blue-500/[0.05]'
                : 'border-gray-200 bg-white/70 dark:border-gray-800 dark:bg-gray-900/60',
            )}
          >
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenIndex(isOpen ? null : index)}
              className="flex w-full items-center justify-between gap-4 p-4 text-left sm:p-5"
            >
              <span className="flex items-center gap-2.5 text-xs font-extrabold text-gray-900 dark:text-white sm:text-sm">
                <span
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[10px] font-black',
                    isOpen
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400',
                  )}
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                {item.question}
              </span>
              <motion.span
                animate={{ rotate: isOpen ? 45 : 0 }}
                transition={{ duration: reducedMotion ? 0 : 0.2 }}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gray-200 text-gray-500 dark:border-gray-700 dark:text-gray-400"
              >
                <Plus className="h-3.5 w-3.5" />
              </motion.span>
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: reducedMotion ? 0 : 0.25, ease: EASE_OUT }}
                  className="overflow-hidden"
                >
                  <p className="px-4 pb-4 text-xs leading-relaxed text-gray-600 dark:text-gray-400 sm:px-5 sm:pb-5 sm:text-sm">
                    {item.answer}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
};

// ============================================================================
// MAIN COMPONENT
// ============================================================================

const Services: React.FC = () => {
  // ---------------------------- Data & environment --------------------------
  const { services, profile, siteSettings, isLoading, dataSource } = usePublicPortfolio();
  const { playClick, playHover, playSuccess } = useSound();
  const { tier, reducedMotion, isTouch } = useDeviceCapabilities();
  const isMobile = useIsMobile();

  const canTilt = !isMobile && !isTouch && !reducedMotion && tier !== 'low';
  const spotlightEnabled = !isTouch && !reducedMotion && tier !== 'low';
  const cardVariants = reducedMotion || tier === 'low' ? CARD_VARIANTS_REDUCED : CARD_VARIANTS;

  const ownerName = profile?.name?.trim() || 'Muhammad Ahmad';
  const whatsappClean = profile?.whatsapp?.trim() || '';
  const whatsappPhone = profile?.phone?.replace(/[^0-9]/g, '') || '';

  const whatsappBase = useMemo(() => {
    if (whatsappClean) return whatsappClean.split('?')[0];
    if (whatsappPhone) return `https://wa.me/${whatsappPhone}`;
    return null;
  }, [whatsappClean, whatsappPhone]);

  // ------------------------------ Category filter ---------------------------
  const [activeCategory, setActiveCategory] = useState<string>('all');

  const categories = useMemo(() => {
    const unique = Array.from(new Set(services.map((service) => (service.category || 'web').toLowerCase())));
    const priority = ['web', 'ai', 'mobile', 'backend', 'cloud', 'design'];
    unique.sort((a, b) => {
      const aIndex = priority.indexOf(a);
      const bIndex = priority.indexOf(b);
      return (aIndex === -1 ? 99 : aIndex) - (bIndex === -1 ? 99 : bIndex);
    });
    return ['all', ...unique];
  }, [services]);

  const filteredServices = useMemo(() => {
    if (activeCategory === 'all') return services;
    return services.filter((service) => (service.category || 'web').toLowerCase() === activeCategory);
  }, [services, activeCategory]);

  const minServicePrice = useMemo(() => {
    const prices = filteredServices.map(getServiceFromPrice).filter((price) => price > 0);
    return prices.length > 0 ? Math.min(...prices) : 0;
  }, [filteredServices]);

  // ------------------------------- Booking modal ----------------------------
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [selectedPackageIdx, setSelectedPackageIdx] = useState<number>(0);
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [modalClientName, setModalClientName] = useState('');
  const [modalClientEmail, setModalClientEmail] = useState('');
  const [modalClientNote, setModalClientNote] = useState('');
  const [isModalSubmitting, setIsModalSubmitting] = useState(false);

  // Promo codes are validated server-side against Supabase.
  const [promoInput, setPromoInput] = useState('');
  const [isCheckingPromo, setIsCheckingPromo] = useState(false);
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discountPercent: number;
    description?: string;
  } | null>(null);

  const handleCloseBookingModal = useCallback(() => {
    setSelectedService(null);
  }, []);

  const bookingModalRef = useFocusTrap<HTMLDivElement>(Boolean(selectedService), {
    onEscape: handleCloseBookingModal,
    initialFocus: '[data-autofocus]',
  });

  useEffect(() => {
    if (!selectedService) return;
    lockScroll('service-booking-modal');
    return () => unlockScroll('service-booking-modal');
  }, [selectedService]);

  const handleOpenBookingModal = useCallback(
    (service: Service, packageIndex = 0) => {
      playClick();
      setSelectedService(service);
      setSelectedPackageIdx(packageIndex);
      setSelectedAddons([]);
      setPromoInput('');
      setAppliedPromo(null);
      // `track-event` only accepts its documented allow-list, so reuse the
      // closest existing event and put the detail in metadata.
      void analyticsAPI.track('section_view', {
        section: 'service_booking',
        service: service.title,
        serviceId: service.id,
        packageIndex,
      });
    },
    [playClick],
  );

  const activePackage: ServicePackageOption | null = useMemo(() => {
    if (!selectedService?.packages?.length) return null;
    return selectedService.packages[selectedPackageIdx] || selectedService.packages[0];
  }, [selectedService, selectedPackageIdx]);

  const bestValuePackageIndex = useMemo(
    () => getBestValuePackageIndex(selectedService?.packages ?? []),
    [selectedService],
  );

  const modalSubtotal = useMemo(() => {
    if (!selectedService) return 0;
    const base = activePackage
      ? Number(activePackage.price) || 0
      : parseNumericPrice(selectedService.starting_price);
    const addonsSum = (selectedService.addons || [])
      .filter((addon) => selectedAddons.includes(addon.id))
      .reduce((sum, addon) => sum + (Number(addon.price) || 0), 0);
    return base + addonsSum;
  }, [selectedService, activePackage, selectedAddons]);

  const modalTotalPrice = useMemo(() => {
    if (!appliedPromo) return modalSubtotal;
    return Math.round(modalSubtotal * (1 - appliedPromo.discountPercent / 100));
  }, [modalSubtotal, appliedPromo]);

  const handleApplyPromo = useCallback(async () => {
    const clean = promoInput.trim().toUpperCase();
    if (!clean) {
      toast.error('Please enter a promo code.');
      return;
    }
    try {
      playClick();
      setIsCheckingPromo(true);
      const result = await promoCodesAPI.validate(clean);
      if (result.valid && result.code && typeof result.discount_percent === 'number') {
        setAppliedPromo({
          code: result.code,
          discountPercent: result.discount_percent,
          description: result.description,
        });
        playSuccess();
        toast.success(`${result.code} applied (${result.discount_percent}% off)!`);
      } else {
        setAppliedPromo(null);
        toast.error(result.message || 'Invalid or inactive promo code.');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not validate promo code.');
    } finally {
      setIsCheckingPromo(false);
    }
  }, [playClick, playSuccess, promoInput]);

  const getWhatsAppServiceHref = useCallback(
    (service: Service) => {
      if (!whatsappBase) return null;
      const text = `Hi ${ownerName}, I am interested in "${service.title}"${
        service.starting_price ? ` (${service.starting_price})` : ''
      }.`;
      return `${whatsappBase}?text=${encodeURIComponent(text)}`;
    },
    [ownerName, whatsappBase],
  );

  const handleModalSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedService) return;
    playClick();

    if (!modalClientName.trim() || !modalClientEmail.trim()) {
      toast.error('Please enter your name and email address.');
      return;
    }

    try {
      setIsModalSubmitting(true);
      const addonNames = (selectedService.addons || [])
        .filter((addon) => selectedAddons.includes(addon.id))
        .map((addon) => `${addon.name} (+$${addon.price})`)
        .join(', ');

      const packageLine = activePackage
        ? `${activePackage.name} ($${activePackage.price} · ${activePackage.delivery})`
        : `${selectedService.title} (${selectedService.starting_price || 'Custom Quote'})`;

      const briefMessage = [
        '[Service Booking Request]',
        `Service: ${selectedService.title}`,
        `Package / Scope: ${packageLine}`,
        `Add-ons: ${addonNames || 'None'}`,
        appliedPromo ? `Promo Code: ${appliedPromo.code} (-${appliedPromo.discountPercent}%)` : null,
        modalTotalPrice > 0 ? `Estimated Total: $${modalTotalPrice.toLocaleString()}` : null,
        `Client Name: ${modalClientName.trim()}`,
        `Client Email: ${modalClientEmail.trim()}`,
        `Notes: ${modalClientNote.trim() || 'None'}`,
      ]
        .filter(Boolean)
        .join('\n');

      await contactAPI.sendMessage({
        name: modalClientName.trim(),
        email: modalClientEmail.trim(),
        subject: `Service Booking: ${selectedService.title}${
          activePackage ? ` (${activePackage.name})` : ''
        }`,
        message: briefMessage,
        project_type: selectedService.title,
        estimated_budget:
          modalTotalPrice > 0
            ? `$${modalTotalPrice.toLocaleString()}`
            : selectedService.starting_price || 'Custom Quote',
        source: 'service_booking',
        promo_code: appliedPromo?.code,
      });

      void analyticsAPI.track('contact_submit', {
        source: 'service_booking',
        service: selectedService.title,
        total: modalTotalPrice,
        promo: appliedPromo?.code ?? null,
      });

      playSuccess();
      toast.success(`Booking submitted! ${ownerName} will respond shortly.`, { duration: 5000 });
      handleCloseBookingModal();
      setModalClientName('');
      setModalClientEmail('');
      setModalClientNote('');
      setAppliedPromo(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to submit booking.');
    } finally {
      setIsModalSubmitting(false);
    }
  };

  // --------------------------- Scope estimator state ------------------------
  const estimatorCfg = siteSettings?.estimator_config;
  const estimatorEnabled = Boolean(
    estimatorCfg?.enabled && (estimatorCfg.base_projects?.length ?? 0) > 0,
  );

  const [savedEstimatorState] = useState(() => readSavedEstimatorState());
  const [estStep, setEstStep] = useState(0);
  const [selectedBaseId, setSelectedBaseId] = useState(savedEstimatorState?.baseId ?? '');
  const [selectedEstFeatures, setSelectedEstFeatures] = useState<string[]>(
    savedEstimatorState?.featureIds ?? [],
  );
  const [selectedUrgencyId, setSelectedUrgencyId] = useState(savedEstimatorState?.urgencyId ?? '');
  const [selectedTierId, setSelectedTierId] = useState(savedEstimatorState?.tierId ?? '');
  const [estName, setEstName] = useState('');
  const [estEmail, setEstEmail] = useState('');
  const [estNotes, setEstNotes] = useState('');
  const [isEstSubmitting, setIsEstSubmitting] = useState(false);
  const [featureQuery, setFeatureQuery] = useState('');
  const [budgetInput, setBudgetInput] = useState('');

  // Validate restored ids against the current CMS configuration.
  useEffect(() => {
    if (!estimatorCfg) return;
    const baseIds = estimatorCfg.base_projects.map((item) => item.id);
    if (!baseIds.includes(selectedBaseId)) setSelectedBaseId(baseIds[0] ?? '');
    const urgencyIds = estimatorCfg.urgency_multipliers.map((item) => item.id);
    if (!urgencyIds.includes(selectedUrgencyId)) setSelectedUrgencyId(urgencyIds[0] ?? '');
    const tierIds = estimatorCfg.client_tiers.map((item) => item.id);
    if (!tierIds.includes(selectedTierId)) setSelectedTierId(tierIds[0] ?? '');
  }, [estimatorCfg, selectedBaseId, selectedUrgencyId, selectedTierId]);

  useEffect(() => {
    if (!estimatorCfg) return;
    const valid = new Set(estimatorCfg.features.map((feature) => feature.id));
    setSelectedEstFeatures((previous) => {
      const next = previous.filter((id) => valid.has(id));
      return next.length === previous.length ? previous : next;
    });
  }, [estimatorCfg]);

  // Persist the configuration so returning clients keep their scope.
  useEffect(() => {
    if (!estimatorCfg) return;
    writeSavedEstimatorState({
      baseId: selectedBaseId,
      featureIds: selectedEstFeatures,
      urgencyId: selectedUrgencyId,
      tierId: selectedTierId,
    });
  }, [estimatorCfg, selectedBaseId, selectedEstFeatures, selectedUrgencyId, selectedTierId]);

  const activeBase = useMemo(
    () =>
      estimatorCfg?.base_projects.find((item) => item.id === selectedBaseId) ||
      estimatorCfg?.base_projects[0],
    [estimatorCfg, selectedBaseId],
  );
  const activeUrgency = useMemo(
    () =>
      estimatorCfg?.urgency_multipliers.find((item) => item.id === selectedUrgencyId) ||
      estimatorCfg?.urgency_multipliers[0],
    [estimatorCfg, selectedUrgencyId],
  );
  const activeClientTier = useMemo(
    () =>
      estimatorCfg?.client_tiers.find((item) => item.id === selectedTierId) ||
      estimatorCfg?.client_tiers[0],
    [estimatorCfg, selectedTierId],
  );

  const selectedFeaturePrices = useMemo(
    () =>
      (estimatorCfg?.features ?? [])
        .filter((feature) => selectedEstFeatures.includes(feature.id))
        .map((feature) => Number(feature.price) || 0),
    [estimatorCfg, selectedEstFeatures],
  );

  /**
   * Single source of truth for every price rendered in the estimator. The
   * summary, the urgency cards and the budget optimiser all read this shape.
   */
  const estimateBreakdown = useMemo(() => {
    const base = Number(activeBase?.basePrice) || 0;
    const featureCost = selectedFeaturePrices.reduce((sum, price) => sum + price, 0);
    const urgencyMultiplier = Number(activeUrgency?.multiplier) || 1;
    const discountPercent = Number(activeClientTier?.discountPercent) || 0;
    const raw = (base + featureCost) * urgencyMultiplier;
    const discount = Math.round((raw * discountPercent) / 100);
    const total = Math.max(0, Math.round(raw - discount));

    const featureDays = (estimatorCfg?.features ?? [])
      .filter((feature) => selectedEstFeatures.includes(feature.id))
      .reduce((sum, feature) => sum + (Number(feature.days) || 0), 0);
    const baseDays = (Number(activeBase?.baseWeeks) || 1) * 5;
    const days = Math.max(
      5,
      Math.round((baseDays + featureDays) / Math.max(0.5, urgencyMultiplier)),
    );
    const weeks = Math.max(1, Math.round((days / 5) * 10) / 10);

    return { base, featureCost, urgencyMultiplier, discountPercent, raw, discount, total, weeks };
  }, [activeBase, activeUrgency, activeClientTier, estimatorCfg, selectedFeaturePrices, selectedEstFeatures]);

  const calculatedEstimate = useMemo(
    () => ({ cost: estimateBreakdown.total, weeks: estimateBreakdown.weeks }),
    [estimateBreakdown],
  );

  const deliveryDateLabel = useMemo(
    () =>
      formatDeliveryDate(
        addBusinessDays(new Date(), Math.max(1, Math.round(calculatedEstimate.weeks * 5))),
      ),
    [calculatedEstimate.weeks],
  );

  const budgetValue = Number(budgetInput.replace(/[^0-9.]/g, '')) || 0;
  const overBudget = budgetValue > 0 && calculatedEstimate.cost > budgetValue;
  const budgetUsage =
    budgetValue > 0 ? Math.min(100, (calculatedEstimate.cost / budgetValue) * 100) : 0;

  const scopeScore = useMemo(() => {
    const featureCount = Math.max(1, estimatorCfg?.features.length ?? 1);
    const moduleWeight = (selectedEstFeatures.length / featureCount) * 70;
    const paceWeight = Math.max(0, ((Number(activeUrgency?.multiplier) || 1) - 1) * 45);
    return Math.max(4, Math.min(100, Math.round(moduleWeight + paceWeight)));
  }, [estimatorCfg, selectedEstFeatures.length, activeUrgency]);

  const scopeMeta =
    scopeScore >= 75
      ? { label: 'Ambitious', tone: 'bg-amber-500' }
      : scopeScore >= 45
        ? { label: 'Balanced', tone: 'bg-blue-500' }
        : { label: 'Lean', tone: 'bg-emerald-500' };

  const filteredEstimatorFeatures = useMemo(() => {
    const query = featureQuery.trim().toLowerCase();
    const features = estimatorCfg?.features ?? [];
    if (!query) return features;
    return features.filter((feature) => feature.label.toLowerCase().includes(query));
  }, [estimatorCfg, featureQuery]);

  const toggleEstFeature = useCallback(
    (id: string) => {
      playClick();
      setSelectedEstFeatures((previous) =>
        previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id],
      );
    },
    [playClick],
  );

  const handleOptimizeBudget = useCallback(() => {
    if (!estimatorCfg) return;
    if (budgetValue <= 0) {
      toast.error('Enter a target budget first.');
      return;
    }
    const plan = optimizeScopeForBudget(estimatorCfg, budgetValue);
    if (!plan) {
      toast.error(
        `That budget is below the estimator minimum. Launch Lite starts at ${formatUSD(LAUNCH_LITE_PRICE)}.`,
      );
      return;
    }
    playClick();
    setSelectedBaseId(plan.baseId);
    setSelectedEstFeatures(plan.featureIds);
    setSelectedUrgencyId(plan.urgencyId);
    setSelectedTierId(plan.tierId);
    setEstStep(3);
    toast.success(
      `Scope fitted to ${formatUSD(plan.total)} with ${plan.featureIds.length} module${
        plan.featureIds.length === 1 ? '' : 's'
      }.`,
    );
  }, [budgetValue, estimatorCfg, playClick]);

  const handleCopyEstimate = useCallback(async () => {
    playClick();
    const lines = [
      `${activeBase?.label ?? 'Project'} scope estimate`,
      `Modules: ${selectedEstFeatures.length}`,
      `Pace: ${activeUrgency?.label ?? 'Standard'}`,
      `Segment: ${activeClientTier?.label ?? 'Standard'}`,
      `Estimated investment: ${formatUSD(calculatedEstimate.cost)}`,
      `Estimated delivery: ~${calculatedEstimate.weeks} weeks`,
    ];
    const copied = await copyText(lines.join('\n'));
    if (copied) toast.success('Estimate copied to clipboard.');
    else toast.error('Could not copy. Please select the text manually.');
  }, [
    activeBase,
    activeUrgency,
    activeClientTier,
    calculatedEstimate,
    playClick,
    selectedEstFeatures.length,
  ]);

  const handleSubmitEstimator = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeBase) return;
    if (!estName.trim() || !estEmail.trim()) {
      toast.error('Please enter your name and email address.');
      return;
    }
    try {
      playClick();
      setIsEstSubmitting(true);
      const featureNames = (estimatorCfg?.features || [])
        .filter((feature) => selectedEstFeatures.includes(feature.id))
        .map((feature) => feature.label)
        .join(', ');

      const briefMessage = [
        '[Interactive Scope Estimator Brief]',
        `Platform: ${activeBase.label}`,
        `Modules: ${featureNames || 'Core platform only'}`,
        activeUrgency ? `Urgency: ${activeUrgency.label}` : null,
        activeClientTier ? `Client Segment: ${activeClientTier.label}` : null,
        `Estimated Scope: ~$${calculatedEstimate.cost.toLocaleString()} (~${calculatedEstimate.weeks} weeks)`,
        `Notes: ${estNotes.trim() || 'None'}`,
      ]
        .filter(Boolean)
        .join('\n');

      await contactAPI.sendMessage({
        name: estName.trim(),
        email: estEmail.trim(),
        subject: `Scope Estimate: ${activeBase.label}`,
        message: briefMessage,
        project_type: activeBase.label,
        estimated_budget: `~$${calculatedEstimate.cost.toLocaleString()}`,
        source: 'estimator',
      });

      void analyticsAPI.track('contact_submit', {
        source: 'estimator',
        platform: activeBase.label,
        total: calculatedEstimate.cost,
        weeks: calculatedEstimate.weeks,
        modules: selectedEstFeatures.length,
      });

      playSuccess();
      toast.success(`Scope brief submitted! ${ownerName} will send a detailed breakdown shortly.`);
      setEstName('');
      setEstEmail('');
      setEstNotes('');
      setEstStep(0);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to submit scope estimate.');
    } finally {
      setIsEstSubmitting(false);
    }
  };

  // ------------------------------ Derived UI data ---------------------------
  const stats = useMemo(
    () =>
      [
        { value: profile?.years_experience, label: 'Years experience', icon: TrendingUp },
        { value: profile?.projects_completed, label: 'Projects shipped', icon: Rocket },
        { value: profile?.happy_clients, label: 'Happy clients', icon: Users },
        { value: profile?.satisfaction_rate, label: 'Satisfaction', icon: Star },
      ].filter((stat) => Boolean(parseMetric(stat.value))),
    [profile],
  );

  const estimatorSteps = ['Platform', 'Modules', 'Pace', 'Brief'];

  const whatsappDirectHref = whatsappBase
    ? `${whatsappBase}?text=${encodeURIComponent(
        `Hi ${ownerName}, I would like to discuss a project.`,
      )}`
    : null;

  // -------------------------------- Render ---------------------------------
  return (
    <section id="services" className="relative select-none overflow-hidden py-16 sm:py-24">
      {!reducedMotion && tier !== 'low' && (
        <>
          <div
            aria-hidden
            className="pointer-events-none absolute left-0 top-1/4 h-96 w-96 rounded-full bg-blue-500/5 blur-3xl"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute bottom-1/4 right-0 h-96 w-96 rounded-full bg-purple-500/5 blur-3xl"
          />
        </>
      )}

      <div className="relative z-10 mx-auto max-w-7xl space-y-12 px-4 sm:space-y-16 sm:px-6 lg:px-8">
        {/* ------------------------------- Header ------------------------------ */}
        <motion.div
          className="mx-auto max-w-3xl space-y-4 text-center"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: reducedMotion ? 0.2 : 0.5, ease: EASE_OUT }}
        >
          <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-blue-500/20 bg-blue-500/10 px-3.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400 sm:text-sm">
            <Sparkles className={cn('h-4 w-4', !reducedMotion && 'animate-pulse')} />
            <span>Services & Transparent Pricing</span>
            {profile?.available_for_hire && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                </span>
                Open for work
              </span>
            )}
          </div>

          <h2 className="text-balance text-3xl font-black tracking-tight text-gray-900 dark:text-white sm:text-4xl lg:text-5xl">
            Premium engineering,{' '}
            <span className="bg-gradient-to-r from-blue-500 via-purple-500 to-cyan-500 bg-clip-text text-transparent">
              client-friendly pricing.
            </span>
          </h2>

          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-gray-600 dark:text-gray-400 sm:text-base">
            Compare real package tiers, configure your scope with live pricing, or start small with
            Launch Lite at {formatUSD(LAUNCH_LITE_PRICE)}. No hidden fees, no lock-in, and you own
            the code.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-[10px] font-semibold sm:text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-emerald-600 dark:text-emerald-400">
              <Gift className="h-3.5 w-3.5" /> Launch Lite {formatUSD(LAUNCH_LITE_PRICE)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1 text-blue-600 dark:text-blue-400">
              <ShieldCheck className="h-3.5 w-3.5" /> Milestone payments
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-500/20 bg-purple-500/10 px-3 py-1 text-purple-600 dark:text-purple-400">
              <Lock className="h-3.5 w-3.5" /> 100% code ownership
            </span>
          </div>
        </motion.div>

        {/* --------------------------- Profile stats --------------------------- */}
        {stats.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: reducedMotion ? 0.2 : 0.5, ease: EASE_OUT }}
            className="grid grid-cols-2 gap-3 sm:grid-cols-4"
          >
            {stats.map((stat) => (
              <StatCounter key={stat.label} {...stat} />
            ))}
          </motion.div>
        )}

        {/* ----------------------- Low-cost entry offer ------------------------ */}
        <LaunchLiteCard
          onBook={handleOpenBookingModal}
          whatsappHref={getWhatsAppServiceHref(LAUNCH_LITE_SERVICE)}
        />

        {/* -------------------------- Category tabs ---------------------------- */}
        {categories.length > 2 && (
          <div
            role="tablist"
            aria-label="Service categories"
            className="no-scrollbar -mx-4 flex items-center justify-start gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:justify-center sm:gap-2 sm:px-0"
          >
            {categories.map((category) => {
              const active = activeCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    playClick();
                    setActiveCategory(category);
                  }}
                  className={cn(
                    'relative shrink-0 rounded-full px-4 py-2 text-[11px] font-bold uppercase tracking-wider transition-colors sm:text-xs',
                    active
                      ? 'text-white'
                      : 'border border-gray-200 bg-white/80 text-gray-600 hover:border-blue-400/50 dark:border-gray-800 dark:bg-gray-900/80 dark:text-gray-300',
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="services-category-pill"
                      className="absolute inset-0 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 shadow-md shadow-blue-500/25"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    />
                  )}
                  <span className="relative z-10">
                    {CATEGORY_LABELS[category] ?? category}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* ----------------------------- Services ------------------------------ */}
        {isLoading && services.length === 0 ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3 sm:gap-6 lg:gap-7">
            {[0, 1, 2].map((index) => (
              <div
                key={index}
                className="h-80 rounded-3xl border border-gray-200/80 bg-white/60 p-6 dark:border-gray-800 dark:bg-gray-900/60"
              >
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="shimmer-base shimmer-block h-12 w-12 rounded-2xl" />
                    <div className="space-y-2">
                      <div className="shimmer-base shimmer-block h-3 w-24 rounded" />
                      <div className="shimmer-base shimmer-block h-2 w-16 rounded" />
                    </div>
                  </div>
                  <div className="shimmer-base shimmer-block h-4 w-3/4 rounded" />
                  <div className="shimmer-base shimmer-block h-3 w-full rounded" />
                  <div className="shimmer-base shimmer-block h-3 w-5/6 rounded" />
                  <div className="shimmer-base shimmer-block h-20 w-full rounded-2xl" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredServices.length === 0 ? (
          <div className="space-y-3 rounded-3xl border border-dashed border-gray-200 bg-white/60 px-4 py-16 text-center dark:border-gray-800 dark:bg-gray-900/60">
            <Code className="mx-auto h-10 w-10 text-blue-500/50" />
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
              No services published yet
            </h3>
            <p className="mx-auto max-w-md text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
              Use the contact form below to discuss your project requirements directly, or start with
              the {formatUSD(LAUNCH_LITE_PRICE)} Launch Lite sprint.
            </p>
            {activeCategory !== 'all' && (
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className="mt-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white"
              >
                Clear filter
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3 sm:gap-6 lg:gap-7">
            <AnimatePresence mode="popLayout" initial={false}>
              {filteredServices.map((service, index) => (
                <motion.article
                  key={service.id}
                  layout
                  custom={index}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  variants={cardVariants}
                  className="h-full"
                >
                  <ServiceCard
                    service={service}
                    isLowestPrice={
                      minServicePrice > 0 && getServiceFromPrice(service) === minServicePrice
                    }
                    canTilt={canTilt}
                    spotlightEnabled={spotlightEnabled}
                    whatsappHref={getWhatsAppServiceHref(service)}
                    onBook={handleOpenBookingModal}
                    onHover={playHover}
                  />
                </motion.article>
              ))}
            </AnimatePresence>
          </div>
        )}

        {dataSource && dataSource !== 'live' && (
          <p className="text-center text-[10px] font-semibold text-amber-600 dark:text-amber-400">
            Showing the last verified snapshot ({dataSource}). Live pricing refreshes automatically.
          </p>
        )}

        {/* --------------------------- Trust marquee --------------------------- */}
        <div className="space-y-3">
          <p className="text-center text-[10px] font-bold uppercase tracking-[0.3em] text-gray-400">
            Built with a production-grade stack
          </p>
          <SmartMarquee
            speed={45}
            edgeClassName="from-gray-50 dark:from-gray-950"
            ariaLabel="Technology stack"
          >
            {TRUST_TAGS.map((tag) => (
              <span
                key={tag}
                className="mx-1.5 inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white/80 px-3 py-1.5 text-[11px] font-bold text-gray-600 shadow-sm dark:border-gray-800 dark:bg-gray-900/80 dark:text-gray-300"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-blue-500 to-purple-500" />
                {tag}
              </span>
            ))}
          </SmartMarquee>
        </div>

        {/* --------------------------- Scope estimator ------------------------- */}
        {estimatorEnabled && estimatorCfg && activeBase ? (
          <motion.div
            id="estimator-box"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            transition={{ duration: reducedMotion ? 0.2 : 0.55, ease: EASE_OUT }}
            className="relative overflow-hidden rounded-3xl border border-gray-200 bg-white/90 p-4 shadow-2xl shadow-blue-500/5 backdrop-blur-xl dark:border-gray-800 dark:bg-gray-900/90 sm:p-6 lg:p-8"
          >
            <div
              aria-hidden
              className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl"
            />

            <div className="relative space-y-6">
              {/* Estimator header */}
              <div className="flex flex-col gap-4 border-b border-gray-200 pb-5 dark:border-gray-800 md:flex-row md:items-end md:justify-between">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/10 px-3 py-1 text-[11px] font-bold text-blue-600 dark:text-blue-400">
                    <Calculator className="h-3.5 w-3.5" />
                    Live scope estimator
                  </div>
                  <h3 className="text-2xl font-black text-gray-900 dark:text-white sm:text-3xl">
                    Build your project, watch the price.
                  </h3>
                  <p className="max-w-xl text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
                    Every module, pace and client segment updates the estimate instantly. Your
                    configuration is saved on this device.
                  </p>
                </div>

                <div className="flex items-center gap-3 rounded-2xl border border-blue-500/20 bg-blue-500/[0.06] px-4 py-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      Right now
                    </div>
                    <AnimatedPrice
                      value={calculatedEstimate.cost}
                      className="text-2xl font-black text-blue-600 dark:text-blue-400"
                    />
                  </div>
                  <div className="h-8 w-px bg-gray-300 dark:bg-gray-700" />
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      Delivery
                    </div>
                    <div className="text-lg font-extrabold text-gray-900 dark:text-white">
                      ~{calculatedEstimate.weeks} wk
                    </div>
                  </div>
                </div>
              </div>

              {/* Progress + steps */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  <span>
                    Step {estStep + 1} of {estimatorSteps.length}
                  </span>
                  <span>{Math.round(((estStep + 1) / estimatorSteps.length) * 100)}% configured</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-blue-600 to-purple-600"
                    animate={{ width: `${((estStep + 1) / estimatorSteps.length) * 100}%` }}
                    transition={{ duration: reducedMotion ? 0 : 0.4, ease: EASE_OUT }}
                  />
                </div>
                <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 sm:gap-2">
                  {estimatorSteps.map((step, index) => {
                    const done = index < estStep;
                    const active = index === estStep;
                    return (
                      <button
                        key={step}
                        type="button"
                        onClick={() => {
                          playClick();
                          setEstStep(index);
                        }}
                        aria-current={active ? 'step' : undefined}
                        className={cn(
                          'flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition-all sm:px-3.5 sm:text-xs',
                          active
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                            : done
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                              : 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400',
                        )}
                      >
                        {done ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <span
                            className={cn(
                              'flex h-4 w-4 items-center justify-center rounded-full text-[9px]',
                              active ? 'bg-white/20' : 'bg-gray-200 dark:bg-gray-700',
                            )}
                          >
                            {index + 1}
                          </span>
                        )}
                        {step}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* ------------------------- Wizard column ------------------------ */}
                <div className="space-y-5 lg:col-span-7">
                  <AnimatePresence mode="wait" initial={false}>
                    {/* STEP 0 — platform + client segment */}
                    {estStep === 0 && (
                      <motion.div
                        key="est-platform"
                        initial={{ opacity: 0, x: 16 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -16 }}
                        transition={{ duration: reducedMotion ? 0 : 0.22, ease: EASE_OUT }}
                        className="space-y-5"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                              1. Pick your platform
                            </h4>
                            <span className="text-[10px] font-bold text-gray-400">
                              {estimatorCfg.base_projects.length} options
                            </span>
                          </div>
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            {estimatorCfg.base_projects.map((baseProject) => {
                              const active = activeBase.id === baseProject.id;
                              return (
                                <button
                                  key={baseProject.id}
                                  type="button"
                                  onClick={() => {
                                    playClick();
                                    setSelectedBaseId(baseProject.id);
                                  }}
                                  aria-pressed={active}
                                  className={cn(
                                    'group relative overflow-hidden rounded-2xl border p-4 text-left transition-all',
                                    active
                                      ? 'border-blue-500 bg-blue-50/70 ring-2 ring-blue-500/20 dark:bg-blue-950/40'
                                      : 'border-gray-200 bg-gray-50/60 hover:border-blue-400/50 dark:border-gray-800 dark:bg-gray-800/40',
                                  )}
                                >
                                  <div className="relative">
                                    <div className="flex items-start justify-between gap-2">
                                      <span className="text-sm font-bold text-gray-900 dark:text-white">
                                        {baseProject.label}
                                      </span>
                                      {active && (
                                        <BadgeCheck className="h-4 w-4 shrink-0 text-blue-500" />
                                      )}
                                    </div>
                                    <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                      <span className="text-base font-black text-blue-600 dark:text-blue-400">
                                        {formatUSD(Number(baseProject.basePrice) || 0)}
                                      </span>
                                      <span className="text-[10px] font-semibold text-gray-400">
                                        base · ~{baseProject.baseWeeks} wk
                                      </span>
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {estimatorCfg.client_tiers.length > 0 && (
                          <div className="space-y-2.5">
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                              2. Client segment & discount
                            </h4>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                              {estimatorCfg.client_tiers.map((clientTier) => {
                                const active = activeClientTier?.id === clientTier.id;
                                return (
                                  <button
                                    key={clientTier.id}
                                    type="button"
                                    onClick={() => {
                                      playClick();
                                      setSelectedTierId(clientTier.id);
                                    }}
                                    aria-pressed={active}
                                    className={cn(
                                      'rounded-xl border p-3 text-left transition-all',
                                      active
                                        ? 'border-purple-500 bg-purple-50/70 ring-1 ring-purple-500 dark:bg-purple-950/40'
                                        : 'border-gray-200 bg-white/60 hover:border-purple-400/50 dark:border-gray-800 dark:bg-gray-800/40',
                                    )}
                                  >
                                    <span className="block text-xs font-bold text-gray-900 dark:text-white">
                                      {clientTier.label}
                                    </span>
                                    <span
                                      className={cn(
                                        'mt-0.5 block text-[10px] font-extrabold',
                                        clientTier.discountPercent > 0
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : clientTier.discountPercent < 0
                                            ? 'text-amber-600 dark:text-amber-400'
                                            : 'text-gray-400',
                                      )}
                                    >
                                      {clientTier.discountPercent > 0
                                        ? `${clientTier.discountPercent}% off`
                                        : clientTier.discountPercent < 0
                                          ? `+${Math.abs(clientTier.discountPercent)}% SLA`
                                          : 'Standard rate'}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </motion.div>
                    )}

                    {/* STEP 1 — modules + budget guard */}
                    {estStep === 1 && (
                      <motion.div
                        key="est-modules"
                        initial={{ opacity: 0, x: 16 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -16 }}
                        transition={{ duration: reducedMotion ? 0 : 0.22, ease: EASE_OUT }}
                        className="space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                            3. Add the modules you need
                          </h4>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                playClick();
                                setSelectedEstFeatures([]);
                              }}
                              className="rounded-lg border border-gray-200 px-2.5 py-1 text-[10px] font-bold text-gray-500 transition-colors hover:border-gray-300 dark:border-gray-700 dark:text-gray-400"
                            >
                              Clear
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                playClick();
                                setSelectedEstFeatures(
                                  (estimatorCfg?.features ?? []).map((feature) => feature.id),
                                );
                              }}
                              className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-[10px] font-bold text-blue-600 transition-colors hover:bg-blue-500/20 dark:text-blue-400"
                            >
                              Select all
                            </button>
                          </div>
                        </div>

                        {/* Budget guard */}
                        <div className="space-y-2.5 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] p-3.5">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                              <Target className="h-3.5 w-3.5" />
                              Budget guard
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="relative">
                                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                                  $
                                </span>
                                <input
                                  inputMode="numeric"
                                  value={budgetInput}
                                  onChange={(event) => setBudgetInput(event.target.value)}
                                  placeholder="1000"
                                  aria-label="Target budget in US dollars"
                                  className="w-28 rounded-xl border border-gray-200 bg-white py-1.5 pl-6 pr-2 text-xs font-bold text-gray-900 outline-none transition-all focus:ring-2 focus:ring-emerald-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={handleOptimizeBudget}
                                className="rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm transition-all hover:bg-emerald-700 active:scale-95"
                              >
                                Fit my budget
                              </button>
                            </div>
                          </div>

                          {budgetValue > 0 && (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[10px] font-bold">
                                <span
                                  className={
                                    overBudget
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-emerald-600 dark:text-emerald-400'
                                  }
                                >
                                  {overBudget
                                    ? `${formatUSD(calculatedEstimate.cost - budgetValue)} over budget`
                                    : `${formatUSD(budgetValue - calculatedEstimate.cost)} left in budget`}
                                </span>
                                <span className="text-gray-400">{formatUSD(budgetValue)} target</span>
                              </div>
                              <div className="h-1.5 overflow-hidden rounded-full bg-emerald-500/15">
                                <motion.div
                                  className={cn(
                                    'h-full rounded-full',
                                    overBudget ? 'bg-amber-500' : 'bg-emerald-500',
                                  )}
                                  animate={{ width: `${budgetUsage}%` }}
                                  transition={{ duration: reducedMotion ? 0 : 0.35 }}
                                />
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Search */}
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                          <input
                            value={featureQuery}
                            onChange={(event) => setFeatureQuery(event.target.value)}
                            placeholder="Search modules…"
                            aria-label="Search modules"
                            className="w-full rounded-xl border border-gray-200 bg-white py-2 pl-9 pr-3 text-xs text-gray-900 outline-none transition-all focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                          />
                        </div>

                        {/* Feature grid */}
                        <div className="custom-scrollbar grid max-h-[380px] grid-cols-1 gap-2 overflow-y-auto overscroll-contain pr-1 sm:grid-cols-2">
                          {filteredEstimatorFeatures.map((feature) => {
                            const checked = selectedEstFeatures.includes(feature.id);
                            return (
                              <button
                                key={feature.id}
                                type="button"
                                onClick={() => toggleEstFeature(feature.id)}
                                aria-pressed={checked}
                                className={cn(
                                  'flex items-center gap-2.5 rounded-2xl border p-3 text-left transition-all active:scale-[0.98]',
                                  checked
                                    ? 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-500 dark:bg-blue-950/40'
                                    : 'border-gray-200 bg-white/60 hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-800/40 dark:hover:bg-gray-800',
                                )}
                              >
                                <span
                                  className={cn(
                                    'flex h-4 w-4 shrink-0 items-center justify-center rounded-md transition-colors',
                                    checked
                                      ? 'bg-blue-600 text-white'
                                      : 'border border-gray-300 dark:border-gray-600',
                                  )}
                                >
                                  {checked && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-xs font-bold text-gray-900 dark:text-white">
                                    {feature.label}
                                  </span>
                                  <span className="block text-[10px] text-gray-400">
                                    ~{feature.days} days
                                  </span>
                                </span>
                                <span className="shrink-0 text-[11px] font-extrabold text-blue-600 dark:text-blue-400">
                                  +{formatUSD(Number(feature.price) || 0)}
                                </span>
                              </button>
                            );
                          })}
                          {filteredEstimatorFeatures.length === 0 && (
                            <p className="col-span-full py-6 text-center text-xs text-gray-400">
                              No modules match “{featureQuery}”.
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-gray-400">
                            {selectedEstFeatures.length} selected
                          </span>
                          <span className="text-blue-600 dark:text-blue-400">
                            Modules: {formatUSD(estimateBreakdown.featureCost)}
                          </span>
                        </div>
                      </motion.div>
                    )}

                    {/* STEP 2 — pace */}
                    {estStep === 2 && (
                      <motion.div
                        key="est-pace"
                        initial={{ opacity: 0, x: 16 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -16 }}
                        transition={{ duration: reducedMotion ? 0 : 0.22, ease: EASE_OUT }}
                        className="space-y-4"
                      >
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                          4. Choose your pace
                        </h4>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                          {estimatorCfg.urgency_multipliers.map((urgency) => {
                            const active = activeUrgency?.id === urgency.id;
                            const projected = calculateEstimateTotal(
                              Number(activeBase?.basePrice) || 0,
                              selectedFeaturePrices,
                              Number(urgency.multiplier) || 1,
                              Number(activeClientTier?.discountPercent) || 0,
                            );
                            return (
                              <button
                                key={urgency.id}
                                type="button"
                                onClick={() => {
                                  playClick();
                                  setSelectedUrgencyId(urgency.id);
                                }}
                                aria-pressed={active}
                                className={cn(
                                  'rounded-2xl border p-4 text-left transition-all',
                                  active
                                    ? 'border-purple-500 bg-purple-50/70 ring-1 ring-purple-500 dark:bg-purple-950/40'
                                    : 'border-gray-200 bg-gray-50/60 hover:border-purple-400/50 dark:border-gray-800 dark:bg-gray-800/40',
                                )}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="text-xs font-bold text-gray-900 dark:text-white">
                                    {urgency.label}
                                  </span>
                                  {urgency.badge && (
                                    <span className="shrink-0 rounded-full bg-purple-500/15 px-2 py-0.5 text-[9px] font-bold text-purple-600 dark:text-purple-300">
                                      {urgency.badge}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1 text-sm font-black text-blue-600 dark:text-blue-400">
                                  {formatUSD(projected)}
                                </div>
                                <div className="text-[10px] text-gray-400">
                                  {urgency.multiplier}x rate factor
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {[
                            { label: 'Base sprint', value: `~${activeBase.baseWeeks} wk` },
                            {
                              label: 'Module time',
                              value: `+${(estimatorCfg.features ?? [])
                                .filter((feature) => selectedEstFeatures.includes(feature.id))
                                .reduce((sum, feature) => sum + (Number(feature.days) || 0), 0)} d`,
                            },
                            { label: 'Delivery', value: `~${calculatedEstimate.weeks} wk` },
                            { label: 'Est. finish', value: deliveryDateLabel },
                          ].map((metric) => (
                            <div
                              key={metric.label}
                              className="rounded-xl border border-gray-200 bg-white/60 p-2.5 text-center dark:border-gray-800 dark:bg-gray-800/40"
                            >
                              <div className="text-[9px] font-bold uppercase tracking-wider text-gray-400">
                                {metric.label}
                              </div>
                              <div className="mt-0.5 text-xs font-black text-gray-900 dark:text-white">
                                {metric.value}
                              </div>
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}

                    {/* STEP 3 — brief */}
                    {estStep === 3 && (
                      <motion.div
                        key="est-submit"
                        initial={{ opacity: 0, x: 16 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -16 }}
                        transition={{ duration: reducedMotion ? 0 : 0.22, ease: EASE_OUT }}
                      >
                        <form onSubmit={handleSubmitEstimator} className="space-y-3.5">
                          <div className="rounded-2xl border border-blue-500/20 bg-blue-500/[0.04] p-3.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                              <span className="rounded-full bg-white px-2 py-0.5 text-gray-600 shadow-sm dark:bg-gray-800 dark:text-gray-300">
                                {activeBase.label}
                              </span>
                              <span className="rounded-full bg-white px-2 py-0.5 text-gray-600 shadow-sm dark:bg-gray-800 dark:text-gray-300">
                                {selectedEstFeatures.length} modules
                              </span>
                              <span className="rounded-full bg-white px-2 py-0.5 text-gray-600 shadow-sm dark:bg-gray-800 dark:text-gray-300">
                                {activeUrgency?.label ?? 'Standard pace'}
                              </span>
                              <span className="rounded-full bg-white px-2 py-0.5 text-gray-600 shadow-sm dark:bg-gray-800 dark:text-gray-300">
                                {activeClientTier?.label ?? 'Standard'}
                              </span>
                            </div>
                            <div className="mt-2.5 flex items-baseline justify-between">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                Final estimate
                              </span>
                              <AnimatedPrice
                                value={calculatedEstimate.cost}
                                className="text-lg font-black text-blue-600 dark:text-blue-400"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <input
                              type="text"
                              required
                              autoComplete="name"
                              value={estName}
                              onChange={(event) => setEstName(event.target.value)}
                              placeholder="Your full name *"
                              aria-label="Your full name"
                              className="rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition-all focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                            />
                            <input
                              type="email"
                              required
                              autoComplete="email"
                              value={estEmail}
                              onChange={(event) => setEstEmail(event.target.value)}
                              placeholder="Your email *"
                              aria-label="Your email"
                              className="rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition-all focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                            />
                          </div>
                          <textarea
                            rows={3}
                            value={estNotes}
                            onChange={(event) => setEstNotes(event.target.value)}
                            placeholder="Describe your product goals, integrations, or target launch date…"
                            aria-label="Project notes"
                            className="w-full resize-none rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition-all focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                          />

                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setEstStep(2)}
                                className="rounded-xl bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                              >
                                Back
                              </button>
                              <button
                                type="button"
                                onClick={handleCopyEstimate}
                                className="flex items-center gap-1 rounded-xl bg-gray-100 px-3 py-2 text-xs font-semibold text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                              >
                                <Copy className="h-3.5 w-3.5" /> Copy
                              </button>
                            </div>
                            <button
                              type="submit"
                              disabled={isEstSubmitting}
                              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:from-blue-700 hover:to-purple-700 disabled:opacity-60"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>{isEstSubmitting ? 'Sending…' : 'Submit scope brief'}</span>
                            </button>
                          </div>
                        </form>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Wizard navigation */}
                  <div className="flex items-center justify-between gap-3 border-t border-gray-100 pt-4 dark:border-gray-800">
                    <button
                      type="button"
                      onClick={() => {
                        playClick();
                        setEstStep((step) => Math.max(0, step - 1));
                      }}
                      disabled={estStep === 0}
                      className="flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold text-gray-500 transition-all hover:text-gray-900 disabled:opacity-30 dark:hover:text-white"
                    >
                      <ArrowRight className="h-3.5 w-3.5 rotate-180" /> Back
                    </button>

                    {estStep < estimatorSteps.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => {
                          playClick();
                          setEstStep((step) => Math.min(estimatorSteps.length - 1, step + 1));
                        }}
                        className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-700 active:scale-95"
                      >
                        Next: {estimatorSteps[estStep + 1]}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        <ShieldCheck className="h-3.5 w-3.5" /> No payment required to submit
                      </span>
                    )}
                  </div>
                </div>

                {/* ------------------------ Summary column ----------------------- */}
                <aside className="self-start lg:col-span-5">
                  <div className="space-y-3 lg:sticky lg:top-24">
                    <div className="rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 p-[1px] shadow-xl shadow-blue-500/10">
                      <div className="space-y-4 rounded-[calc(1.5rem-1px)] bg-white p-4 dark:bg-gray-950 sm:p-5">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
                            <Gauge className="h-3.5 w-3.5 text-blue-500" />
                            Live estimate
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> live
                          </span>
                        </div>

                        <div aria-live="polite">
                          <AnimatedPrice
                            value={calculatedEstimate.cost}
                            className="block text-3xl font-black tracking-tight text-gray-900 dark:text-white sm:text-4xl"
                          />
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-gray-500">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3 text-purple-500" />~{calculatedEstimate.weeks} weeks
                            </span>
                            <span className="text-gray-300 dark:text-gray-700">•</span>
                            <span className="inline-flex items-center gap-1">
                              <CalendarDays className="h-3 w-3 text-blue-500" />
                              est. {deliveryDateLabel}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5 rounded-2xl bg-gray-50 p-3 text-[11px] dark:bg-gray-900/80">
                          <div className="flex items-center justify-between gap-3 text-gray-500 dark:text-gray-400">
                            <span className="truncate">Base platform</span>
                            <span className="shrink-0 font-bold tabular-nums text-gray-700 dark:text-gray-200">
                              {formatUSD(estimateBreakdown.base)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3 text-gray-500 dark:text-gray-400">
                            <span className="truncate">Modules ({selectedEstFeatures.length})</span>
                            <span className="shrink-0 font-bold tabular-nums text-gray-700 dark:text-gray-200">
                              +{formatUSD(estimateBreakdown.featureCost)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3 text-gray-500 dark:text-gray-400">
                            <span className="truncate">Pace × {estimateBreakdown.urgencyMultiplier}</span>
                            <span className="shrink-0 font-bold tabular-nums text-gray-700 dark:text-gray-200">
                              {estimateBreakdown.urgencyMultiplier === 1
                                ? 'Included'
                                : `${estimateBreakdown.urgencyMultiplier > 1 ? '+' : ''}${formatUSD(
                                    Math.round(
                                      (estimateBreakdown.base + estimateBreakdown.featureCost) *
                                        (estimateBreakdown.urgencyMultiplier - 1),
                                    ),
                                  )}`}
                            </span>
                          </div>
                          {estimateBreakdown.discountPercent !== 0 && (
                            <div
                              className={cn(
                                'flex items-center justify-between gap-3 font-bold',
                                estimateBreakdown.discount >= 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400',
                              )}
                            >
                              <span className="truncate">
                                {estimateBreakdown.discountPercent > 0
                                  ? `Client discount (${estimateBreakdown.discountPercent}%)`
                                  : `Enterprise SLA (+${Math.abs(estimateBreakdown.discountPercent)}%)`}
                              </span>
                              <span className="shrink-0 tabular-nums">
                                {estimateBreakdown.discount >= 0 ? '−' : '+'}
                                {formatUSD(Math.abs(estimateBreakdown.discount))}
                              </span>
                            </div>
                          )}
                          <div className="my-1 h-px bg-gray-200 dark:bg-gray-800" />
                          <div className="flex items-center justify-between gap-3 font-extrabold text-gray-900 dark:text-white">
                            <span>Total estimate</span>
                            <AnimatedPrice value={calculatedEstimate.cost} className="text-sm" />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-gray-400">
                            <span>Scope balance</span>
                            <span>{scopeMeta.label}</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                            <motion.div
                              className={cn('h-full rounded-full', scopeMeta.tone)}
                              animate={{ width: `${scopeScore}%` }}
                              transition={{ duration: reducedMotion ? 0 : 0.35 }}
                            />
                          </div>
                        </div>

                        {budgetValue > 0 && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-gray-400">
                              <span>Budget</span>
                              <span className={overBudget ? 'text-amber-500' : 'text-emerald-500'}>
                                {overBudget ? 'Over' : 'On track'}
                              </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                              <motion.div
                                className={cn(
                                  'h-full rounded-full',
                                  overBudget ? 'bg-amber-500' : 'bg-emerald-500',
                                )}
                                animate={{ width: `${budgetUsage}%` }}
                                transition={{ duration: reducedMotion ? 0 : 0.35 }}
                              />
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={handleCopyEstimate}
                            className="flex items-center justify-center gap-1.5 rounded-xl bg-gray-100 p-2.5 text-xs font-bold text-gray-700 transition-all hover:bg-gray-200 active:scale-95 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                          >
                            <Copy className="h-3.5 w-3.5" /> Copy
                          </button>
                          {whatsappDirectHref && (
                            <a
                              href={`${whatsappBase}?text=${encodeURIComponent(
                                `Hi ${ownerName}! My estimate for ${activeBase.label} is ${formatUSD(calculatedEstimate.cost)} (~${calculatedEstimate.weeks} weeks). Can we review it together?`,
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-2.5 text-xs font-bold text-emerald-600 transition-all hover:bg-emerald-500/20 active:scale-95 dark:text-emerald-400"
                            >
                              <FaWhatsapp className="h-3.5 w-3.5" /> WhatsApp
                            </a>
                          )}
                        </div>

                        <p className="text-[9px] leading-relaxed text-gray-400">
                          Indicative estimate. The final quote is confirmed after a short discovery
                          call.
                        </p>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-gray-200 bg-white/70 p-3.5 dark:border-gray-800 dark:bg-gray-900/60">
                      <div className="flex items-center gap-2 text-xs font-bold text-gray-900 dark:text-white">
                        <ShieldCheck className="h-4 w-4 text-emerald-500" />
                        Low-risk engagement
                      </div>
                      <p className="mt-1 text-[10px] leading-relaxed text-gray-500 dark:text-gray-400">
                        Milestone payments, 100% code ownership at handover, and a 7–14 day
                        post-launch fix window.
                      </p>
                    </div>
                  </div>
                </aside>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            className="rounded-3xl border border-dashed border-gray-200 bg-white/60 p-8 text-center dark:border-gray-800 dark:bg-gray-900/60"
          >
            <Calculator className="mx-auto h-8 w-8 text-blue-500/60" />
            <h3 className="mt-3 text-lg font-black text-gray-900 dark:text-white">
              Need a custom quote?
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs text-gray-500 dark:text-gray-400">
              The live estimator is being updated. Send your scope and I will price it manually
              within one business day.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => scrollToSection('contact')}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white"
              >
                Contact me
              </button>
              {whatsappDirectHref && (
                <a
                  href={whatsappDirectHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-bold text-emerald-600 dark:text-emerald-400"
                >
                  <FaWhatsapp className="h-3.5 w-3.5" /> WhatsApp
                </a>
              )}
            </div>
          </motion.div>
        )}

        {/* -------------------------------- FAQ -------------------------------- */}
        <div className="space-y-5">
          <div className="text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-500/20 bg-purple-500/10 px-3 py-1 text-[11px] font-bold text-purple-600 dark:text-purple-400">
              <Gift className="h-3.5 w-3.5" /> Client questions
            </span>
            <h3 className="mt-2 text-2xl font-black text-gray-900 dark:text-white sm:text-3xl">
              Everything you might ask before hiring.
            </h3>
          </div>
          <FaqAccordion />
        </div>

        {/* ------------------------------ Final CTA ---------------------------- */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: reducedMotion ? 0.2 : 0.5, ease: EASE_OUT }}
          className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 p-6 text-white shadow-2xl shadow-blue-500/20 sm:p-9"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full border border-white/10"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-white/5 blur-2xl"
          />
          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <span className="text-[10px] font-black uppercase tracking-[0.3em] text-blue-100">
                Ready when you are
              </span>
              <h3 className="text-2xl font-black sm:text-3xl">
                Let&apos;s turn your idea into a shipped product.
              </h3>
              <p className="max-w-xl text-xs text-blue-100 sm:text-sm">
                Start with a {formatUSD(LAUNCH_LITE_PRICE)} Launch Lite sprint or scope a full build
                in the estimator above. You will get a reply within one business day.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  playClick();
                  scrollToSection('contact');
                }}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-blue-700 shadow-lg shadow-blue-900/20 transition-all hover:bg-blue-50 active:scale-95"
              >
                Start a project
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
              {estimatorEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    scrollToSection('estimator-box');
                  }}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white backdrop-blur-sm transition-all hover:bg-white/20 active:scale-95"
                >
                  <Calculator className="h-3.5 w-3.5" />
                  Open estimator
                </button>
              )}
              {whatsappDirectHref && (
                <a
                  href={whatsappDirectHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white backdrop-blur-sm transition-all hover:bg-white/20 active:scale-95"
                >
                  <FaWhatsapp className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
              )}
            </div>
          </div>
        </motion.div>
      </div>

      {/* =========================================================================
          BOOKING MODAL
          ========================================================================= */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {selectedService && (
              <div className="fixed inset-0 z-[100] flex items-end justify-center xs:items-center xs:p-3 sm:p-4 md:p-6">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={handleCloseBookingModal}
                  className="fixed inset-0 bg-black/80 backdrop-blur-md"
                />

                <motion.div
                  ref={bookingModalRef}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="service-booking-title"
                  initial={{ opacity: 0, y: 24, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 24, scale: 0.98 }}
                  transition={{ duration: reducedMotion ? 0.15 : 0.3, ease: EASE_OUT }}
                  className="relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-gray-200 bg-white shadow-2xl dark:border-gray-800 dark:bg-gray-900 xs:rounded-3xl"
                >
                  {/* Header */}
                  <div className="relative shrink-0 overflow-hidden bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 p-4 text-white sm:p-5">
                    <div
                      aria-hidden
                      className="absolute -right-6 -top-10 h-32 w-32 rounded-full border border-white/10"
                    />
                    <div className="relative flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wider backdrop-blur-sm">
                          <Sparkles className="h-3 w-3 text-yellow-300" />
                          Configure engagement
                        </span>
                        <h3
                          id="service-booking-title"
                          className="mt-1 truncate text-lg font-black sm:text-xl"
                        >
                          {selectedService.title}
                        </h3>
                        <p className="text-[11px] text-blue-100">
                          Pick a tier, add extras, and send the brief in under a minute.
                        </p>
                      </div>
                      <button
                        type="button"
                        data-autofocus
                        onClick={handleCloseBookingModal}
                        aria-label="Close booking dialog"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20 bg-black/20 text-white backdrop-blur-sm transition-all hover:bg-black/35 active:scale-90"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Scrollable body */}
                  <div className="custom-scrollbar flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-6">
                    {/* Package tiers */}
                    {selectedService.packages && selectedService.packages.length > 0 && (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-gray-500">
                            1. Package tier
                          </h4>
                          <span className="text-[10px] font-bold text-gray-400">
                            {selectedService.packages.length} options
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                          {selectedService.packages.map((pkg, index) => {
                            const active = selectedPackageIdx === index;
                            const best = index === bestValuePackageIndex;
                            return (
                              <button
                                key={`${pkg.name}-${index}`}
                                type="button"
                                onClick={() => {
                                  playClick();
                                  setSelectedPackageIdx(index);
                                }}
                                aria-pressed={active}
                                className={cn(
                                  'relative flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all active:scale-[0.98]',
                                  active
                                    ? 'border-blue-500 bg-blue-50/70 ring-2 ring-blue-500/20 dark:bg-blue-950/40'
                                    : 'border-gray-200 bg-gray-50/60 hover:border-blue-400/50 dark:border-gray-800 dark:bg-gray-800/40',
                                )}
                              >
                                {best && (
                                  <span className="absolute -top-2 right-2 rounded-full bg-emerald-500 px-2 py-0.5 text-[8px] font-black uppercase tracking-wide text-white shadow-sm">
                                    Best value
                                  </span>
                                )}
                                <div className="space-y-1">
                                  <div className="text-xs font-extrabold text-gray-900 dark:text-white">
                                    {pkg.name}
                                  </div>
                                  <p className="line-clamp-2 text-[10px] leading-snug text-gray-500 dark:text-gray-400">
                                    {pkg.description}
                                  </p>
                                </div>
                                <div className="mt-3 flex items-baseline justify-between border-t border-gray-200/60 pt-2 dark:border-gray-700/60">
                                  <span className="text-lg font-black text-blue-600 dark:text-blue-400">
                                    {formatUSD(Number(pkg.price) || 0)}
                                  </span>
                                  <span className="text-[9px] font-bold text-gray-400">
                                    {pkg.delivery}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        {activePackage?.features && activePackage.features.length > 0 && (
                          <div className="rounded-2xl bg-gray-50 p-3 text-xs dark:bg-gray-800/40">
                            {activePackage.description && (
                              <p className="mb-1.5 font-medium text-gray-600 dark:text-gray-300">
                                {activePackage.description}
                              </p>
                            )}
                            <div className="flex flex-wrap gap-x-3 gap-y-1">
                              {activePackage.features.map((feature, index) => (
                                <span
                                  key={`${feature}-${index}`}
                                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400"
                                >
                                  <Check className="h-3 w-3" /> {feature}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Add-ons */}
                    {selectedService.addons && selectedService.addons.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-gray-500">
                          2. Optional add-ons
                        </h4>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {selectedService.addons.map((addon) => {
                            const checked = selectedAddons.includes(addon.id);
                            return (
                              <button
                                key={addon.id}
                                type="button"
                                onClick={() => {
                                  playClick();
                                  setSelectedAddons((previous) =>
                                    previous.includes(addon.id)
                                      ? previous.filter((id) => id !== addon.id)
                                      : [...previous, addon.id],
                                  );
                                }}
                                aria-pressed={checked}
                                className={cn(
                                  'flex items-center justify-between gap-2 rounded-2xl border p-3 text-left transition-all active:scale-[0.98]',
                                  checked
                                    ? 'border-purple-500 bg-purple-50/70 ring-1 ring-purple-500 dark:bg-purple-950/40'
                                    : 'border-gray-200 bg-white/60 hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-800/30 dark:hover:bg-gray-800',
                                )}
                              >
                                <span className="flex min-w-0 items-center gap-2">
                                  <span
                                    className={cn(
                                      'flex h-4 w-4 shrink-0 items-center justify-center rounded-md transition-colors',
                                      checked
                                        ? 'bg-purple-600 text-white'
                                        : 'border border-gray-300 dark:border-gray-600',
                                    )}
                                  >
                                    {checked && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                                  </span>
                                  <span className="min-w-0">
                                    <span className="block truncate text-[11px] font-bold text-gray-900 dark:text-white">
                                      {addon.name}
                                    </span>
                                    <span className="block text-[9px] text-gray-400">
                                      {addon.timelineImpact}
                                    </span>
                                  </span>
                                </span>
                                <span className="shrink-0 text-[11px] font-extrabold text-purple-600 dark:text-purple-400">
                                  +{formatUSD(Number(addon.price) || 0)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Promo + total */}
                    <div className="space-y-2.5 rounded-2xl border border-gray-200 bg-gray-50 p-3.5 dark:border-gray-800 dark:bg-gray-800/40">
                      <div className="flex min-w-0 items-center gap-2">
                        <TicketPercent className="h-4 w-4 shrink-0 text-purple-500" />
                        <input
                          type="text"
                          value={promoInput}
                          onChange={(event) => setPromoInput(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              void handleApplyPromo();
                            }
                          }}
                          placeholder="Promo code"
                          aria-label="Promo code"
                          className="min-w-0 flex-1 rounded-xl border border-gray-200 bg-white px-3 py-2 font-mono text-xs font-bold uppercase text-gray-900 outline-none transition-all focus:ring-2 focus:ring-purple-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={isCheckingPromo}
                          onClick={() => void handleApplyPromo()}
                          className="shrink-0 rounded-xl bg-purple-600 px-3.5 py-2 text-xs font-bold text-white transition-all hover:bg-purple-700 disabled:opacity-60 active:scale-95"
                        >
                          {isCheckingPromo ? '…' : 'Apply'}
                        </button>
                      </div>

                      {appliedPromo && (
                        <motion.div
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="flex items-center justify-between gap-2 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400"
                        >
                          <span className="inline-flex min-w-0 items-center gap-1">
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                            <span className="truncate">
                              {appliedPromo.code} applied
                              {appliedPromo.description ? ` · ${appliedPromo.description}` : ''}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setAppliedPromo(null);
                              setPromoInput('');
                            }}
                            className="shrink-0 underline-offset-2 hover:underline"
                          >
                            Remove
                          </button>
                        </motion.div>
                      )}

                      <div className="flex items-end justify-between gap-3 border-t border-gray-200 pt-2.5 dark:border-gray-700">
                        <div>
                          <span className="block text-[9px] font-bold uppercase tracking-wider text-gray-400">
                            Estimated total
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {appliedPromo
                              ? `You save ${formatUSD(modalSubtotal - modalTotalPrice)}`
                              : 'Promo codes applied at checkout'}
                          </span>
                        </div>
                        <div className="text-right" aria-live="polite">
                          {appliedPromo && modalSubtotal > 0 && (
                            <span className="mr-2 text-xs text-gray-400 line-through">
                              {formatUSD(modalSubtotal)}
                            </span>
                          )}
                          {modalTotalPrice > 0 ? (
                            <AnimatedPrice
                              value={modalTotalPrice}
                              className="text-2xl font-black text-blue-600 dark:text-blue-400"
                            />
                          ) : (
                            <span className="text-lg font-black text-blue-600 dark:text-blue-400">
                              {selectedService.starting_price || 'Custom quote'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Low-price cross-sell */}
                    {selectedService.id !== LAUNCH_LITE_SERVICE.id && (
                      <div className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-2.5 text-[10px] leading-relaxed text-emerald-700 dark:text-emerald-300">
                        <Gift className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                          Need a smaller start? The Launch Lite sprint is{' '}
                          {formatUSD(LAUNCH_LITE_PRICE)}. Mention it in the notes and we will fit
                          the scope.
                        </span>
                      </div>
                    )}

                    {/* Booking form */}
                    <form onSubmit={handleModalSubmit} className="space-y-3">
                      <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-gray-500">
                        3. Send the brief
                      </h4>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <input
                          type="text"
                          required
                          autoComplete="name"
                          value={modalClientName}
                          onChange={(event) => setModalClientName(event.target.value)}
                          placeholder="Your full name *"
                          aria-label="Your full name"
                          className="rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-xs text-gray-900 outline-none transition-all focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                        />
                        <input
                          type="email"
                          required
                          autoComplete="email"
                          value={modalClientEmail}
                          onChange={(event) => setModalClientEmail(event.target.value)}
                          placeholder="Your email address *"
                          aria-label="Your email address"
                          className="rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-xs text-gray-900 outline-none transition-all focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                        />
                      </div>
                      <textarea
                        rows={3}
                        value={modalClientNote}
                        onChange={(event) => setModalClientNote(event.target.value)}
                        placeholder="Project timeline, key goals, or questions…"
                        aria-label="Project notes"
                        className="w-full resize-none rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-xs text-gray-900 outline-none transition-all focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                      />
                      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
                        {getWhatsAppServiceHref(selectedService) ? (
                          <a
                            href={getWhatsAppServiceHref(selectedService) || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white transition-all hover:bg-emerald-600 active:scale-95"
                          >
                            <FaWhatsapp className="h-4 w-4" />
                            Chat on WhatsApp
                          </a>
                        ) : (
                          <span />
                        )}
                        <button
                          type="submit"
                          disabled={isModalSubmitting}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:from-blue-700 hover:to-indigo-700 disabled:opacity-60 active:scale-95"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>{isModalSubmitting ? 'Submitting…' : 'Confirm booking request'}</span>
                        </button>
                      </div>
                    </form>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </section>
  );
};

export default Services;
