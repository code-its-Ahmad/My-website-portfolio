import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, type Variants } from 'framer-motion';
import Tilt from 'react-parallax-tilt';
import {
  ArrowRight,
  Award,
  Copy,
  ExternalLink,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { usePublicPortfolio } from '../context/PortfolioContext';
import { useSound } from '../context/SoundContext';
import { useDeviceCapabilities } from '../context/DeviceCapabilitiesContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { lockScroll, unlockScroll } from '../lib/scrollLock';
import { analyticsAPI, type Certificate } from '../api/services';
import { EASE_OUT } from '../lib/motion';
import { cn } from '../lib/utils';
import toast from 'react-hot-toast';

type ViewMode = 'grid' | 'timeline';

/* =========================================================================
   MOTION VARIANTS
   ========================================================================= */

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 26, scale: 0.97 },
  visible: (index: number = 0) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.45,
      delay: Math.min(index * 0.04, 0.2),
      ease: EASE_OUT,
    },
  }),
  exit: { opacity: 0, scale: 0.96, transition: { duration: 0.18 } },
};

const cardVariantsReduced: Variants = {
  hidden: { opacity: 0 },
  visible: (index: number = 0) => ({
    opacity: 1,
    transition: { duration: 0.2, delay: Math.min(index * 0.02, 0.1) },
  }),
  exit: { opacity: 0, transition: { duration: 0.12 } },
};

const modalVariants: Variants = {
  hidden: { opacity: 0, scale: 0.94, y: 18 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 320, damping: 28 },
  },
  exit: { opacity: 0, scale: 0.96, y: 10, transition: { duration: 0.18 } },
};

const modalVariantsReduced: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.15 } },
  exit: { opacity: 0, transition: { duration: 0.12 } },
};

/* =========================================================================
   SHARED HELPERS
   ========================================================================= */

/** Clipboard write with a legacy fallback for insecure origins / webviews. */
const copyTextToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the hidden textarea strategy.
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

const yearValue = (certificate: Certificate): number => {
  const parsed = Number.parseInt(certificate.year || '', 10);
  return Number.isFinite(parsed) ? parsed : 0;
};

/* =========================================================================
   SPOTLIGHT SURFACE
   Pointer position is written straight to CSS variables: no React re-render.
   ========================================================================= */

const SpotlightCard = memo(
  ({
    children,
    className,
    enabled = true,
  }: {
    children: ReactNode;
    className?: string;
    enabled?: boolean;
  }) => {
    const ref = useRef<HTMLDivElement>(null);

    const handlePointerMove = useCallback(
      (event: ReactPointerEvent<HTMLDivElement>) => {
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
            className="pointer-events-none absolute inset-0 z-0 opacity-0 transition-opacity duration-500 group-hover/spot:opacity-100"
            style={{
              background:
                'radial-gradient(520px circle at var(--spot-x, 50%) var(--spot-y, 0%), rgba(245, 158, 11, 0.15), transparent 45%)',
            }}
          />
        )}
        <div className="relative z-10 h-full">{children}</div>
      </div>
    );
  },
);
SpotlightCard.displayName = 'SpotlightCard';

/* =========================================================================
   CARD CONTENT
   ========================================================================= */

interface CardProps {
  certificate: Certificate;
  canTilt: boolean;
  spotlightEnabled: boolean;
  onOpen: (certificate: Certificate) => void;
  onHover: () => void;
}

const CertificateCardContent = memo(
  ({ certificate, canTilt, spotlightEnabled, onOpen, onHover }: CardProps) => {
    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
      // Enter/Space on the nested verify link belongs to the link.
      if (event.target !== event.currentTarget) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onOpen(certificate);
      }
    };

    return (
      <Tilt
        tiltMaxAngleX={canTilt ? 6 : 0}
        tiltMaxAngleY={canTilt ? 6 : 0}
        perspective={1000}
        scale={canTilt ? 1.015 : 1}
        transitionSpeed={500}
        tiltEnable={canTilt}
        className="h-full"
      >
        <SpotlightCard
          enabled={spotlightEnabled}
          className="h-full rounded-2xl border border-gray-200 bg-white/85 shadow-xl backdrop-blur-xl transition-all duration-500 hover:border-amber-500/50 hover:shadow-2xl hover:shadow-amber-500/10 dark:border-gray-800 dark:bg-gray-900/85 sm:rounded-3xl"
        >
          <div
            role="button"
            tabIndex={0}
            onClick={() => onOpen(certificate)}
            onMouseEnter={onHover}
            onKeyDown={handleKeyDown}
            aria-label={`Open ${certificate.title} certificate details`}
            className="flex h-full cursor-pointer flex-col justify-between gap-4 p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 sm:p-6"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  {certificate.image ? (
                    <img
                      src={certificate.image}
                      alt={certificate.title}
                      loading="lazy"
                      decoding="async"
                      className="h-11 w-11 shrink-0 rounded-xl border border-amber-500/30 object-cover shadow-md"
                      onError={(event) => {
                        event.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/20 transition-transform duration-300 group-hover/spot:rotate-6 group-hover/spot:scale-110">
                      <Award className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 sm:text-[11px]">
                      {certificate.issuer}
                    </div>
                    {certificate.credential_url && (
                      <span className="mt-0.5 inline-flex items-center gap-1 text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                        <ShieldCheck className="h-3 w-3" /> Verified credential
                      </span>
                    )}
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-amber-100 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-600 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-400 sm:text-[11px]">
                  {certificate.year}
                </span>
              </div>

              <div>
                <h3 className="line-clamp-2 text-base font-extrabold text-gray-900 transition-colors group-hover/spot:text-amber-500 dark:text-white dark:group-hover/spot:text-amber-400 sm:text-lg">
                  {certificate.title}
                </h3>
                <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-gray-600 dark:text-gray-400 sm:text-sm">
                  {certificate.description}
                </p>
              </div>

              {certificate.credential_id && (
                <div className="truncate rounded-xl border border-gray-100 bg-gray-50 p-2 font-mono text-[10px] text-gray-500 dark:border-gray-800 dark:bg-gray-800/80 dark:text-gray-400 sm:text-[11px]">
                  ID: {certificate.credential_id}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs dark:border-gray-800">
              {certificate.credential_url ? (
                <a
                  href={certificate.credential_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(event) => {
                    event.stopPropagation();
                    void analyticsAPI.track('outbound_click', {
                      channel: 'certificate',
                      certificate: certificate.title,
                    });
                  }}
                  className="flex min-h-[32px] items-center gap-1 font-bold text-amber-600 hover:underline dark:text-amber-400"
                >
                  <span>Verify Credential</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <span className="text-[11px] font-semibold text-gray-400">
                  Accredited Certificate
                </span>
              )}

              <span className="flex items-center gap-1 text-[10px] font-bold text-blue-600 dark:text-blue-400">
                Details
                <ArrowRight className="h-3 w-3 transition-transform group-hover/spot:translate-x-0.5" />
              </span>
            </div>
          </div>
        </SpotlightCard>
      </Tilt>
    );
  },
);
CertificateCardContent.displayName = 'CertificateCardContent';

/* =========================================================================
   TIMELINE ROW
   ========================================================================= */

const TimelineRow = memo(
  ({
    certificate,
    onOpen,
    onHover,
  }: {
    certificate: Certificate;
    onOpen: (certificate: Certificate) => void;
    onHover: () => void;
  }) => (
    <button
      type="button"
      onClick={() => onOpen(certificate)}
      onMouseEnter={onHover}
      className="group flex w-full items-center gap-3 rounded-2xl border border-gray-200 bg-white/80 p-3 text-left shadow-sm backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-amber-500/40 hover:shadow-lg dark:border-gray-800 dark:bg-gray-900/70"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-500">
        {certificate.image ? (
          <img
            src={certificate.image}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
            onError={(event) => {
              event.currentTarget.style.display = 'none';
            }}
          />
        ) : (
          <Award className="h-5 w-5" />
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-bold text-gray-900 dark:text-white">
          {certificate.title}
        </span>
        <span className="block truncate text-[10px] text-gray-400">
          {certificate.issuer}
          {certificate.credential_id ? ` · ${certificate.credential_id}` : ''}
        </span>
      </span>

      {certificate.credential_url && (
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden />
      )}
      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-gray-300 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-500" />
    </button>
  ),
);
TimelineRow.displayName = 'TimelineRow';

/* =========================================================================
   MAIN COMPONENT
   ========================================================================= */

const Certificates = () => {
  const { certificates, isLoading, refetch, dataSource, error, isConfigured } =
    usePublicPortfolio();
  const { playClick, playHover, playWhoosh } = useSound();
  const { reducedMotion, tier, isTouch } = useDeviceCapabilities();

  const flatMotion = reducedMotion || tier === 'low';
  const canTilt = !flatMotion && !isTouch;
  const spotlightEnabled = !isTouch && !flatMotion;

  const [selectedCert, setSelectedCert] = useState<Certificate | null>(null);
  const [selectedIssuer, setSelectedIssuer] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return localStorage.getItem('certificatesViewMode') === 'timeline' ? 'timeline' : 'grid';
    } catch {
      return 'grid';
    }
  });

  // React 19: keeps typing instant while the filtered grid catches up.
  const deferredSearch = useDeferredValue(searchQuery);

  /*
   * Normalise optional CMS fields once. Every card, row and the modal then
   * render meaningful text even when a row was saved with an empty issuer,
   * year or description.
   */
  const normalizedCertificates = useMemo(
    () =>
      certificates.map((certificate) => ({
        ...certificate,
        title: certificate.title?.trim() || 'Untitled credential',
        issuer: certificate.issuer?.trim() || 'Independent',
        year: certificate.year?.trim() || 'N/A',
        description: certificate.description?.trim() || 'No description provided.',
      })),
    [certificates],
  );

  useEffect(() => {
    try {
      localStorage.setItem('certificatesViewMode', viewMode);
    } catch {
      // Preference persistence is optional.
    }
  }, [viewMode]);

  const issuers = useMemo(() => {
    const set = new Set<string>();
    normalizedCertificates.forEach((certificate) => {
      if (certificate.issuer) set.add(certificate.issuer);
    });
    return ['All', ...Array.from(set)];
  }, [normalizedCertificates]);

  // A CMS edit can remove the issuer that is currently selected.
  useEffect(() => {
    if (selectedIssuer !== 'All' && !issuers.includes(selectedIssuer)) {
      setSelectedIssuer('All');
    }
  }, [issuers, selectedIssuer]);

  const verifiedCount = useMemo(
    () =>
      normalizedCertificates.filter((certificate) => Boolean(certificate.credential_url)).length,
    [normalizedCertificates],
  );

  const backendState = useMemo(() => {
    if (!isConfigured) {
      return {
        label: 'Backend not configured',
        className:
          'border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400',
      };
    }
    if (isLoading) {
      return {
        label: 'Syncing Supabase',
        className: 'border-blue-500/25 bg-blue-500/10 text-blue-600 dark:text-blue-400',
      };
    }
    if (dataSource === 'offline' || error) {
      return {
        label: 'Offline snapshot',
        className: 'border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400',
      };
    }
    if (dataSource === 'partial') {
      return {
        label: 'Partial live data',
        className:
          'border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400',
      };
    }
    return {
      label: 'Live Supabase',
      className:
        'border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    };
  }, [dataSource, error, isConfigured, isLoading]);

  const filteredCertificates = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    return normalizedCertificates
      .filter((certificate) => {
        const matchesIssuer =
          selectedIssuer === 'All' || certificate.issuer === selectedIssuer;
        const matchesVerified = !verifiedOnly || Boolean(certificate.credential_url);
        const matchesSearch =
          !query ||
          [certificate.title, certificate.issuer, certificate.description, certificate.credential_id]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(query));
        return matchesIssuer && matchesVerified && matchesSearch;
      })
      .sort((a, b) => yearValue(b) - yearValue(a));
  }, [normalizedCertificates, selectedIssuer, verifiedOnly, deferredSearch]);

  const timelineGroups = useMemo(() => {
    const groups = new Map<string, Certificate[]>();
    filteredCertificates.forEach((certificate) => {
      const key = certificate.year?.trim() || 'Earlier';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(certificate);
    });
    return Array.from(groups.entries());
  }, [filteredCertificates]);

  const hasActiveFilters = selectedIssuer !== 'All' || Boolean(searchQuery) || verifiedOnly;

  const resetFilters = useCallback(() => {
    playWhoosh();
    setSelectedIssuer('All');
    setSearchQuery('');
    setVerifiedOnly(false);
  }, [playWhoosh]);

  const handleRefresh = useCallback(async () => {
    playClick();
    try {
      const result = await refetch();
      if (result?.ok) toast.success('Certificates refreshed from Supabase.');
      else toast.error(result?.errorMessage || 'Could not refresh certificates.');
    } catch (refreshError) {
      toast.error(
        refreshError instanceof Error
          ? refreshError.message
          : 'Could not refresh certificates.',
      );
    }
  }, [playClick, refetch]);

  const handleOpenCert = useCallback(
    (certificate: Certificate) => {
      playClick();
      setSelectedCert(certificate);
      void analyticsAPI.track('section_view', {
        section: 'certificates',
        certificate: certificate.title,
        issuer: certificate.issuer,
      });
    },
    [playClick],
  );

  const handleCloseModal = useCallback(() => {
    setSelectedCert(null);
  }, []);

  const modalRef = useFocusTrap<HTMLDivElement>(Boolean(selectedCert), {
    onEscape: handleCloseModal,
    initialFocus: '[data-cert-close]',
  });

  useEffect(() => {
    if (!selectedCert) return;
    lockScroll('certificate-modal');
    return () => unlockScroll('certificate-modal');
  }, [selectedCert]);

  const handleCopyCredential = useCallback(async () => {
    if (!selectedCert?.credential_id) return;
    playClick();
    const copied = await copyTextToClipboard(selectedCert.credential_id);
    if (copied) toast.success('Credential ID copied.');
    else toast.error('Could not copy the credential ID.');
  }, [playClick, selectedCert]);

  const handleShare = useCallback(async () => {
    if (!selectedCert) return;
    playClick();
    const shareUrl = selectedCert.credential_url || window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: selectedCert.title,
          text: `${selectedCert.issuer} · ${selectedCert.year}`,
          url: shareUrl,
        });
      } catch {
        // Visitor dismissed the native sheet.
      }
      return;
    }
    const copied = await copyTextToClipboard(shareUrl);
    if (copied) toast.success('Certificate link copied.');
    else toast.error('Could not share this certificate.');
  }, [playClick, selectedCert]);

  const headerEnterY = flatMotion ? 0 : 15;

  return (
    <section
      id="certificates"
      aria-labelledby="certificates-heading"
      className="relative min-h-dvh overflow-hidden bg-gradient-to-b from-gray-50 via-gray-100 to-gray-50 px-3.5 py-16 transition-colors duration-300 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950 sm:px-6 sm:py-24 lg:px-8"
    >
      {/* Ambient glows */}
      <div
        aria-hidden
        className="pointer-events-none absolute right-0 top-1/4 h-80 w-80 rounded-full bg-amber-500/10 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-1/4 left-0 h-80 w-80 rounded-full bg-blue-500/10 blur-3xl"
      />

      <div className="relative z-10 mx-auto w-full max-w-7xl space-y-7 sm:space-y-10">
        {/* Header */}
        <div className="space-y-2.5 px-2 text-center">
          <motion.div
            initial={{ opacity: 0, y: headerEnterY }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="inline-flex items-center gap-2 rounded-full border border-amber-500/20 bg-amber-500/10 px-3.5 py-1.5 text-xs font-semibold text-amber-600 backdrop-blur-md dark:text-amber-400"
          >
            <Award className="h-3.5 w-3.5" />
            <span>Verified Credentials &amp; Honors</span>
          </motion.div>

          <motion.h2
            id="certificates-heading"
            initial={{ opacity: 0, y: headerEnterY }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: flatMotion ? 0 : 0.08 }}
            className="bg-gradient-to-r from-amber-400 via-orange-500 to-pink-500 bg-clip-text text-2xl font-extrabold text-transparent sm:text-4xl md:text-5xl"
          >
            Certifications &amp; Accreditations
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: headerEnterY }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: flatMotion ? 0 : 0.16 }}
            className="mx-auto max-w-2xl text-xs leading-relaxed text-gray-600 dark:text-gray-400 sm:text-sm md:text-base"
          >
            Formally accredited credentials from industry leaders and universities
            including Meta, Stanford University, Google Cloud, and AWS.
          </motion.p>

          {normalizedCertificates.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: headerEnterY }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: flatMotion ? 0 : 0.22 }}
              className="flex flex-wrap items-center justify-center gap-2 pt-1 text-[9px] font-black uppercase tracking-wider sm:text-[10px]"
            >
              <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-1 text-amber-600 dark:text-amber-400">
                {normalizedCertificates.length} credentials
              </span>
              <span className="rounded-full border border-blue-500/20 bg-blue-500/10 px-2.5 py-1 text-blue-600 dark:text-blue-400">
                {Math.max(0, issuers.length - 1)} issuers
              </span>
              <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-emerald-600 dark:text-emerald-400">
                {verifiedCount} verified
              </span>
              <span
                aria-live="polite"
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-1',
                  backendState.className,
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {backendState.label}
              </span>
            </motion.div>
          )}
        </div>

        {/* Control bar */}
        <motion.div
          initial={{ opacity: 0, y: headerEnterY }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: flatMotion ? 0 : 0.2 }}
          className="space-y-3 rounded-2xl border border-gray-200/80 bg-white/80 p-3 shadow-xl backdrop-blur-2xl dark:border-gray-800 dark:bg-gray-900/80 sm:rounded-3xl sm:p-4"
        >
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            {/* Issuer chips */}
            <div className="no-scrollbar -mx-1 flex w-full items-center gap-1.5 overflow-x-auto px-1 pb-1 touch-pan-x md:w-auto md:pb-0">
              {issuers.map((issuer) => {
                const active = selectedIssuer === issuer;
                const count =
                  issuer === 'All'
                    ? normalizedCertificates.length
                    : normalizedCertificates.filter(
                        (certificate) => certificate.issuer === issuer,
                      ).length;
                return (
                  <button
                    key={issuer}
                    type="button"
                    onClick={() => {
                      playWhoosh();
                      setSelectedIssuer(issuer);
                    }}
                    onMouseEnter={playHover}
                    aria-pressed={active}
                    className={cn(
                      'touch-target-auto relative flex min-h-[38px] shrink-0 items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-xl px-3 text-xs font-semibold transition-colors active:scale-95 sm:px-3.5',
                      active
                        ? 'text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="cert-issuer-pill"
                        aria-hidden
                        className="absolute inset-0 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 shadow-md shadow-amber-500/25 ring-1 ring-amber-400/40"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      />
                    )}
                    <span className="relative z-10">{issuer}</span>
                    <span
                      className={cn(
                        'relative z-10 rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                        active
                          ? 'bg-white/25 text-white'
                          : 'bg-gray-200/80 text-gray-500 dark:bg-gray-700/80 dark:text-gray-400',
                      )}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search */}
            <div className="relative w-full shrink-0 md:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search credentials..."
                aria-label="Search certificates"
                className="min-h-[38px] w-full rounded-xl border border-gray-200 bg-gray-50 py-2 pl-9 pr-9 text-xs text-gray-900 outline-none transition-all placeholder:text-gray-400 focus:ring-2 focus:ring-amber-500 dark:border-gray-700 dark:bg-gray-800/90 dark:text-white sm:text-sm"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-200/60 hover:text-gray-600 dark:hover:bg-gray-700/60 dark:hover:text-gray-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-2.5 dark:border-gray-800">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={verifiedOnly}
                disabled={verifiedCount === 0}
                title={verifiedCount === 0 ? 'No verified credentials yet' : undefined}
                onClick={() => {
                  playClick();
                  setVerifiedOnly((value) => !value);
                }}
                className={cn(
                  'inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 text-[10px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                  verifiedOnly
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'border-gray-200 bg-white text-gray-500 hover:text-emerald-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400',
                )}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified only
              </button>

              <span
                aria-live="polite"
                className="text-[10px] font-semibold text-gray-400"
              >
                {filteredCertificates.length} shown
              </span>

              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={isLoading}
                aria-label="Refresh certificates from Supabase"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 text-[10px] font-bold text-gray-500 transition-colors hover:text-blue-600 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400"
              >
                <RefreshCw className={cn('h-3 w-3', isLoading && 'animate-spin')} />
                Refresh
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold text-amber-600 transition-colors hover:bg-amber-500/10 dark:text-amber-400"
                >
                  <X className="h-3 w-3" /> Clear
                </button>
              )}
            </div>

            {/* View toggle */}
            <div className="flex items-center rounded-xl border border-gray-200 bg-gray-100 p-0.5 dark:border-gray-700 dark:bg-gray-800">
              {[
                { id: 'grid' as const, icon: LayoutGrid, label: 'Grid' },
                { id: 'timeline' as const, icon: List, label: 'Timeline' },
              ].map(({ id, icon: Icon, label }) => {
                const active = viewMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      playClick();
                      setViewMode(id);
                    }}
                    aria-pressed={active}
                    className={cn(
                      'relative flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[10px] font-bold transition-colors',
                      active
                        ? 'text-white'
                        : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="cert-view-pill"
                        aria-hidden
                        className="absolute inset-0 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 shadow-sm"
                        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </motion.div>

        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-500/20 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{error}</span>
            </span>
            <button
              type="button"
              onClick={() => void handleRefresh()}
              className="shrink-0 rounded-lg bg-rose-500/15 px-2.5 py-1 text-[10px] font-bold transition-colors hover:bg-rose-500/25"
            >
              Retry
            </button>
          </div>
        )}

        {/* Results */}
        {isLoading && normalizedCertificates.length === 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-7">
            {[0, 1, 2].map((index) => (
              <div
                key={index}
                className="h-64 rounded-2xl border border-gray-200/80 bg-white/60 p-6 dark:border-gray-800 dark:bg-gray-900/60 sm:rounded-3xl"
              >
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="shimmer-base shimmer-block h-11 w-11 rounded-xl" />
                    <div className="space-y-2">
                      <div className="shimmer-base shimmer-block h-3 w-24 rounded" />
                      <div className="shimmer-base shimmer-block h-2 w-16 rounded" />
                    </div>
                  </div>
                  <div className="shimmer-base shimmer-block h-4 w-3/4 rounded" />
                  <div className="shimmer-base shimmer-block h-3 w-full rounded" />
                  <div className="shimmer-base shimmer-block h-3 w-5/6 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : normalizedCertificates.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: flatMotion ? 0 : 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-3 rounded-3xl border border-gray-200 bg-white/50 px-4 py-12 text-center dark:border-gray-800 dark:bg-gray-900/50"
          >
            <Award className="mx-auto h-10 w-10 text-amber-500/40" />
            <p className="text-sm font-medium text-gray-600 dark:text-gray-400">
              No credentials published yet.
            </p>
            <p className="mx-auto max-w-sm text-xs text-gray-400">
              Certifications added from the admin panel appear here automatically.
            </p>
            <button
              type="button"
              onClick={() => void handleRefresh()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/10 px-4 py-2 text-xs font-bold text-amber-600 transition-colors hover:bg-amber-500/20 dark:text-amber-400"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isLoading && 'animate-spin')} />
              Check Again
            </button>
          </motion.div>
        ) : filteredCertificates.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: flatMotion ? 0 : 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-3 rounded-3xl border border-gray-200 bg-white/50 px-4 py-12 text-center dark:border-gray-800 dark:bg-gray-900/50"
          >
            <Award className="mx-auto h-10 w-10 text-amber-500/40" />
            <p className="text-sm font-medium text-gray-600 dark:text-gray-400">
              No credentials match your search criteria.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-xl bg-amber-500/10 px-4 py-2 text-xs font-bold text-amber-600 transition-colors hover:bg-amber-500/20 dark:text-amber-400"
            >
              Reset Filters
            </button>
          </motion.div>
        ) : viewMode === 'grid' ? (
          <motion.div
            layout
            className="perspective-1000 grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-7"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {filteredCertificates.map((certificate, index) => (
                <motion.div
                  key={certificate.id}
                  layout
                  custom={index}
                  variants={flatMotion ? cardVariantsReduced : cardVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="h-full"
                >
                  <CertificateCardContent
                    certificate={certificate}
                    canTilt={canTilt}
                    spotlightEnabled={spotlightEnabled}
                    onOpen={handleOpenCert}
                    onHover={playHover}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: flatMotion ? 0 : 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: flatMotion ? 0.2 : 0.4 }}
            className="relative mx-auto max-w-3xl"
          >
            <div
              aria-hidden
              className="absolute bottom-0 left-4 top-0 w-px bg-gradient-to-b from-amber-500/60 via-orange-500/30 to-transparent sm:left-5"
            />
            {timelineGroups.map(([year, group]) => (
              <div key={year} className="relative pb-8 pl-10 last:pb-0 sm:pl-14">
                <div className="absolute left-0 top-0 flex h-8 w-8 items-center justify-center rounded-full border border-amber-500/30 bg-amber-500/10 text-[10px] font-black text-amber-600 dark:text-amber-400 sm:h-10 sm:w-10 sm:text-xs">
                  {year}
                </div>
                <div className="space-y-2.5">
                  {group.map((certificate) => (
                    <TimelineRow
                      key={certificate.id}
                      certificate={certificate}
                      onOpen={handleOpenCert}
                      onHover={playHover}
                    />
                  ))}
                </div>
              </div>
            ))}
          </motion.div>
        )}
      </div>

      {/* Certificate detail modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {selectedCert && (
              <div className="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto p-0 xs:items-center xs:p-3 sm:p-4">
                <motion.div
                  className="fixed inset-0 bg-black/80 backdrop-blur-md"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={handleCloseModal}
                />

                <motion.div
                  ref={modalRef}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="certificate-modal-title"
                  variants={flatMotion ? modalVariantsReduced : modalVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="relative z-10 my-auto flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-gray-200 bg-white shadow-2xl dark:border-gray-800 dark:bg-gray-900 xs:rounded-3xl"
                >
                  <div className="h-1 shrink-0 bg-gradient-to-r from-amber-400 via-orange-500 to-pink-500" />

                  {/* Header */}
                  <div className="flex shrink-0 items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800 sm:p-5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                        <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-amber-600 dark:text-amber-400">
                          {selectedCert.issuer}
                        </span>
                        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                          {selectedCert.year}
                        </span>
                        {selectedCert.credential_url && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-600 dark:text-emerald-400">
                            <ShieldCheck className="h-3 w-3" /> Verified
                          </span>
                        )}
                      </div>
                      <h3
                        id="certificate-modal-title"
                        className="mt-1 text-base font-black leading-snug text-gray-900 dark:text-white sm:text-xl"
                      >
                        {selectedCert.title}
                      </h3>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleShare()}
                        aria-label="Share certificate"
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-200/60 bg-gray-100 text-gray-500 transition-all hover:bg-gray-200 hover:text-blue-600 active:scale-90 dark:border-gray-700/60 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-blue-400"
                      >
                        <Share2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        data-cert-close
                        onClick={handleCloseModal}
                        aria-label="Close certificate modal"
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-200/60 bg-gray-100 text-gray-500 transition-all hover:bg-gray-200 hover:text-gray-900 active:scale-90 dark:border-gray-700/60 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white sm:h-10 sm:w-10"
                      >
                        <X className="h-4 w-4 sm:h-5 sm:w-5" />
                      </button>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
                    {selectedCert.image && (
                      <div className="max-h-60 overflow-hidden rounded-2xl border border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-950">
                        <img
                          src={selectedCert.image}
                          alt={selectedCert.title}
                          loading="lazy"
                          decoding="async"
                          className="max-h-60 w-full object-contain"
                          onError={(event) => {
                            event.currentTarget.style.display = 'none';
                          }}
                        />
                      </div>
                    )}

                    <p className="text-xs leading-relaxed text-gray-700 dark:text-gray-300 sm:text-sm">
                      {selectedCert.description}
                    </p>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl border border-gray-200/70 bg-gray-50 p-2.5 dark:border-gray-700/70 dark:bg-gray-800/70">
                        <div className="text-[9px] font-bold uppercase tracking-wider text-gray-400">
                          Issuer
                        </div>
                        <div className="mt-0.5 truncate text-xs font-bold text-gray-800 dark:text-gray-200">
                          {selectedCert.issuer}
                        </div>
                      </div>
                      <div className="rounded-xl border border-gray-200/70 bg-gray-50 p-2.5 dark:border-gray-700/70 dark:bg-gray-800/70">
                        <div className="text-[9px] font-bold uppercase tracking-wider text-gray-400">
                          Year
                        </div>
                        <div className="mt-0.5 text-xs font-bold text-gray-800 dark:text-gray-200">
                          {selectedCert.year}
                        </div>
                      </div>
                    </div>

                    {selectedCert.credential_id && (
                      <div className="space-y-1 rounded-2xl border border-gray-200/70 bg-gray-50 p-3 dark:border-gray-700/70 dark:bg-gray-800/70">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                            Official Verification ID
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopyCredential()}
                            aria-label="Copy credential ID"
                            className="flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[9px] font-bold text-amber-600 transition-colors hover:bg-amber-500/10 dark:text-amber-400"
                          >
                            <Copy className="h-3 w-3" /> Copy
                          </button>
                        </div>
                        <div className="select-all break-all font-mono text-xs font-semibold text-gray-800 dark:text-gray-200">
                          {selectedCert.credential_id}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Footer */}
                  <div className="flex shrink-0 flex-col gap-2 border-t border-gray-100 p-3.5 pb-6 dark:border-gray-800 sm:flex-row sm:items-center sm:justify-between sm:p-4">
                    {selectedCert.credential_url ? (
                      <a
                        href={selectedCert.credential_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          void analyticsAPI.track('outbound_click', {
                            channel: 'certificate',
                            certificate: selectedCert.title,
                          });
                        }}
                        className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-amber-500/25 transition-all hover:from-amber-600 hover:to-orange-700 active:scale-95"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Open Official Verification</span>
                      </a>
                    ) : (
                      <div className="inline-flex items-center gap-1 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        <ShieldCheck className="h-4 w-4" />
                        <span>Authenticated Portfolio Credential</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleCloseModal}
                      className="min-h-[38px] rounded-xl px-4 py-2 text-center text-xs font-bold text-gray-600 transition-colors hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
                    >
                      Close Window
                    </button>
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

export default Certificates;
