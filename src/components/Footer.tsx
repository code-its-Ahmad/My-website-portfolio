import React, { memo, useEffect, useRef, useState } from 'react';
import { scrollToSection as scrollToSectionLib } from '@/lib/scrollTo';
import { motion } from 'framer-motion';
import { ArrowUp, Clock, Globe, Mail, Terminal } from 'lucide-react';
import { FaGithub, FaLinkedin, FaWhatsapp } from 'react-icons/fa';
import { usePublicPortfolio } from '../context/PortfolioContext';
import { useSound } from '../context/SoundContext';
import { useDeviceCapabilities } from '../context/DeviceCapabilitiesContext';
import { useInViewport } from '../hooks/useInViewport';
import profilePortrait from '../assets/profile.png';

interface FooterProps {
  onOpenTerminal?: () => void;
}

/**
 * The CMS stores a friendly label such as "PKT (UTC+5)" rather than an IANA
 * zone. Resolve the common labels to a real zone (falling back to the owner's
 * home zone) so the displayed label and the ticking clock cannot disagree.
 */
const resolveTimeZone = (label: string): string => {
  const value = (label || '').trim();
  if (!value) return 'Asia/Karachi';

  if (value.includes('/')) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: value }).format();
      return value;
    } catch {
      // Not a valid IANA identifier; keep matching the friendly label.
    }
  }

  const upper = value.toUpperCase();
  if (upper.includes('PKT') || upper.includes('KARACHI') || upper.includes('PAKISTAN')) {
    return 'Asia/Karachi';
  }
  if (upper.includes('IST') && !upper.includes('UTC')) return 'Asia/Kolkata';
  if (upper.includes('CET')) return 'Europe/Berlin';
  if (upper.includes('EST')) return 'America/New_York';
  if (upper.includes('PST')) return 'America/Los_Angeles';
  if (upper.includes('GMT')) return 'Europe/London';
  if (upper.includes('UTC')) return 'UTC';
  return 'Asia/Karachi';
};

/* =========================================================================
   LIVE CLOCKS
   Isolated + paused off-screen so the footer never re-renders every second.
   ========================================================================= */
const FooterClocks = memo(
  ({ ownerLabel, locationLabel }: { ownerLabel: string; locationLabel: string }) => {
    const [now, setNow] = useState(() => new Date());
    const [clockRef, clockInView] = useInViewport<HTMLDivElement>({ rootMargin: '120px' });

    useEffect(() => {
      if (!clockInView) return;
      setNow(new Date());
      const interval = window.setInterval(() => setNow(new Date()), 1000);
      return () => window.clearInterval(interval);
    }, [clockInView]);

    const ownerTimeZone = resolveTimeZone(locationLabel);

    const format = (timeZone?: string): string =>
      now.toLocaleTimeString('en-US', {
        ...(timeZone ? { timeZone } : {}),
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });

    return (
      <div
        ref={clockRef}
        className="space-y-2 rounded-2xl border border-gray-800/80 bg-gray-900/60 p-4 font-mono text-xs text-gray-400 backdrop-blur-md"
      >
        <div className="flex items-center justify-between gap-3 border-b border-gray-800 pb-1.5">
          <span className="flex min-w-0 items-center gap-1.5 text-cyan-400">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {ownerLabel} · {locationLabel}
            </span>
          </span>
          <time dateTime={now.toISOString()} className="shrink-0 font-bold tabular-nums text-white">
            {format(ownerTimeZone)}
          </time>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-purple-400">
            <Globe className="h-3.5 w-3.5 shrink-0" /> Your local time
          </span>
          <time dateTime={now.toISOString()} className="shrink-0 font-semibold tabular-nums text-gray-300">
            {format()}
          </time>
        </div>
      </div>
    );
  },
);
FooterClocks.displayName = 'FooterClocks';

/* =========================================================================
   BACK TO TOP + SCROLL RING
   Owns its scroll listener so the rest of the footer stays idle.
   ========================================================================= */
const BackToTopButton = memo(() => {
  const { playWhoosh, playHover, vibrate } = useSound();
  const { reducedMotion } = useDeviceCapabilities();
  const [progress, setProgress] = useState(0);
  const frameRef = useRef(0);
  const [ringRef, ringInView] = useInViewport<HTMLButtonElement>({ rootMargin: '200px' });

  useEffect(() => {
    if (!ringInView) return;

    const update = () => {
      if (frameRef.current) return;
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = 0;
        const total = document.documentElement.scrollHeight - window.innerHeight;
        setProgress(total > 0 ? Math.min((window.scrollY / total) * 100, 100) : 0);
      });
    };

    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, [ringInView]);

  const scrollToTop = () => {
    vibrate(15);
    playWhoosh();
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  return (
    <motion.button
      ref={ringRef}
      type="button"
      onClick={scrollToTop}
      onMouseEnter={playHover}
      whileHover={reducedMotion ? undefined : { scale: 1.04, y: -2 }}
      whileTap={{ scale: 0.96 }}
      aria-label="Back to top"
      className="group flex items-center gap-3 rounded-2xl border border-gray-800 bg-gray-900/80 p-2.5 text-xs font-semibold text-gray-300 shadow-sm transition-all hover:border-cyan-500/40 hover:bg-gray-800 hover:text-white"
    >
      <span className="relative flex h-8 w-8 items-center justify-center">
        <svg aria-hidden className="h-8 w-8 -rotate-90" viewBox="0 0 36 36">
          <path
            className="text-gray-800"
            strokeWidth="3"
            stroke="currentColor"
            fill="none"
            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
          />
          <path
            className="text-cyan-400"
            strokeDasharray={`${progress}, 100`}
            strokeWidth="3"
            strokeLinecap="round"
            stroke="currentColor"
            fill="none"
            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
          />
        </svg>
        <ArrowUp className="absolute h-3.5 w-3.5 text-cyan-400 transition-transform group-hover:-translate-y-1" />
      </span>
      <span className="pr-1 font-mono text-[11px]">Back to Top</span>
    </motion.button>
  );
});
BackToTopButton.displayName = 'BackToTopButton';

/* =========================================================================
   MAIN FOOTER
   ========================================================================= */
const Footer: React.FC<FooterProps> = ({ onOpenTerminal }) => {
  const { profile, siteSettings } = usePublicPortfolio();
  const { playClick, playHover, vibrate } = useSound();
  const { reducedMotion, tier } = useDeviceCapabilities();
  const ambientMotion = !reducedMotion && tier !== 'low';

  const avatarUrl = profile?.avatar_url?.trim() || '';
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [portraitFailed, setPortraitFailed] = useState(false);

  // A new avatar URL deserves a fresh chance even if the previous one 404'd.
  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  // CMS avatar first, bundled portrait second, initials last.
  const resolvedAvatar = avatarUrl && !avatarFailed
    ? avatarUrl
    : !portraitFailed
      ? profilePortrait
      : '';

  const email = profile?.email?.trim() || '';
  const whatsapp = profile?.whatsapp?.trim() || '';
  const linkedin = profile?.linkedin?.trim() || '';
  const github = profile?.github?.trim() || '';
  const displayName = profile?.name?.trim() || 'Portfolio';
  const firstName = displayName.split(/\s+/)[0] || 'Owner';
  const whatsappHref = whatsapp
    ? `${whatsapp.split('?')[0]}?text=${encodeURIComponent(
        `Hi ${firstName}! I found your portfolio and would like to connect.`,
      )}`
    : '';
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'PF';
  const roleTitle = profile?.titles?.[0] || 'Engineering Portfolio';
  const locationLabel = siteSettings?.timezone?.trim() || profile?.location?.trim() || 'UTC';
  const isAvailable = profile?.available_for_hire ?? true;

  const quickLinks = [
    { label: 'Home', id: 'home' },
    { label: 'About Story', id: 'about' },
    { label: 'Projects Showcase', id: 'projects' },
    { label: 'Skill Matrix', id: 'skills' },
    { label: 'Services & Pricing', id: 'services' },
    { label: 'Career Roadmap', id: 'experience' },
    { label: 'Certifications', id: 'certificates' },
    { label: 'Contact', id: 'contact' },
  ];

  const scrollToSection = (id: string) => {
    vibrate(12);
    playClick();
    // Shared util: document-absolute offset, correct --nav-offset clearance,
    // and it works for sections that have not been lazily mounted yet.
    scrollToSectionLib(id, { updateHash: true });
  };

  const reveal = (delay = 0) => ({
    initial: { opacity: 0, y: ambientMotion ? 20 : 0 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true },
    transition: { duration: ambientMotion ? 0.5 : 0.2, delay },
  });

  const socialLinks = [
    { href: github, label: 'GitHub', Icon: FaGithub, accent: 'hover:border-gray-500 hover:text-white' },
    { href: linkedin, label: 'LinkedIn', Icon: FaLinkedin, accent: 'hover:border-blue-500/50 hover:text-blue-400' },
    { href: whatsappHref, label: 'WhatsApp', Icon: FaWhatsapp, accent: 'hover:border-emerald-500/50 hover:text-emerald-400' },
    { href: email ? `mailto:${email}` : '', label: 'Email', Icon: Mail, accent: 'hover:border-cyan-500/50 hover:text-cyan-400' },
  ].filter((item) => Boolean(item.href));

  return (
    <footer className="relative overflow-hidden border-t border-gray-800/80 bg-gray-950 pb-24 pt-16 text-white">
      {/* Cyber grid */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.04] bg-[linear-gradient(to_right,#3b82f6_1px,transparent_1px),linear-gradient(to_bottom,#3b82f6_1px,transparent_1px)] bg-[size:3rem_3rem]"
      />

      {/* Ambient aurora */}
      <div aria-hidden className="pointer-events-none absolute left-1/4 top-0 h-72 w-72 rounded-full bg-blue-600/10 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute bottom-0 right-1/4 h-80 w-80 rounded-full bg-purple-600/10 blur-3xl" />

      {/* Animated top beam */}
      <motion.div
        aria-hidden
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/80 to-transparent"
        animate={ambientMotion ? { opacity: [0.35, 1, 0.35] } : undefined}
        transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Oversized editorial watermark */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -bottom-6 z-0 flex justify-center overflow-hidden"
      >
        <span className="select-none whitespace-nowrap text-[20vw] font-black leading-none tracking-tighter text-white/[0.025]">
          {firstName.toUpperCase()}
        </span>
      </div>

      <div className="relative z-10 mx-auto max-w-7xl space-y-12 px-4 sm:px-6 lg:px-8">
        {/* ── Top row: brand, clocks, actions ─────────────────────────────── */}
        <motion.div
          {...reveal(0)}
          className="grid grid-cols-1 gap-6 border-b border-gray-800/80 pb-10 lg:grid-cols-3"
        >
          {/* Brand & status */}
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <motion.button
                type="button"
                onClick={() => scrollToSection('home')}
                aria-label="Go to top of page"
                whileHover={ambientMotion ? { rotate: 360, scale: 1.1 } : undefined}
                transition={{ duration: 0.6 }}
                className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/20 bg-gradient-to-tr from-blue-600 via-indigo-600 to-purple-600 p-[2px] text-sm font-extrabold shadow-lg shadow-blue-500/25"
              >
                <span
                  className={`flex h-full w-full items-center justify-center overflow-hidden rounded-[14px] ${
                    resolvedAvatar
                      ? 'bg-gray-950'
                      : 'bg-gradient-to-tr from-blue-600 via-indigo-600 to-purple-600 text-white'
                  }`}
                >
                  {resolvedAvatar ? (
                    <img
                      src={resolvedAvatar}
                      alt={`${displayName} portrait`}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                      onError={() => {
                        if (avatarUrl && !avatarFailed) setAvatarFailed(true);
                        else setPortraitFailed(true);
                      }}
                    />
                  ) : (
                    initials
                  )}
                </span>
              </motion.button>
              <div className="min-w-0">
                <h3 className="truncate bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-base font-extrabold text-transparent">
                  {displayName}
                </h3>
                <p className="truncate font-mono text-xs text-gray-400">{roleTitle}</p>
              </div>
            </div>

            <div
              className={`inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${isAvailable
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                }`}
            >
              <span className="relative flex h-2 w-2 shrink-0">
                {isAvailable && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                )}
                <span className="relative inline-flex h-2 w-2 rounded-full bg-current" />
              </span>
              <span className="truncate">
                {isAvailable
                  ? 'Available for Worldwide Contracts & Roles'
                  : 'Currently Engaged on Projects'}
              </span>
            </div>
          </div>

          {/* Dual live clocks */}
          <FooterClocks ownerLabel={firstName} locationLabel={locationLabel} />

          {/* Quick actions */}
          <div className="flex flex-col justify-center gap-2.5">
            {onOpenTerminal && (
              <motion.button
                whileHover={ambientMotion ? { scale: 1.02, y: -1 } : undefined}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  vibrate(12);
                  playClick();
                  onOpenTerminal();
                }}
                onMouseEnter={playHover}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 font-mono text-xs font-bold text-cyan-300 shadow-sm shadow-cyan-500/10 transition-all hover:bg-cyan-500/20 hover:text-white"
              >
                <Terminal className="h-4 w-4 text-cyan-400" />
                <span>Launch Cyber Terminal HUD</span>
              </motion.button>
            )}

            {(whatsappHref || email) && (
              <div className="flex items-center justify-between gap-2">
                {whatsappHref && (
                  <motion.a
                    whileHover={ambientMotion ? { scale: 1.03 } : undefined}
                    whileTap={{ scale: 0.97 }}
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onMouseEnter={playHover}
                    aria-label="Chat on WhatsApp"
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-400 transition-all hover:bg-emerald-500/20"
                  >
                    <FaWhatsapp className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </motion.a>
                )}
                {email && (
                  <motion.a
                    whileHover={ambientMotion ? { scale: 1.03 } : undefined}
                    whileTap={{ scale: 0.97 }}
                    href={`mailto:${email}`}
                    onMouseEnter={playHover}
                    aria-label="Send an email"
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs font-semibold text-blue-400 transition-all hover:bg-blue-500/20"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Email</span>
                  </motion.a>
                )}
              </div>
            )}
          </div>
        </motion.div>

        {/* ── Middle row: navigation, socials, back-to-top ───────────────── */}
        <motion.div
          {...reveal(0.1)}
          className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4"
        >
          {/* Quick nav */}
          <nav aria-label="Footer navigation" className="space-y-3 sm:col-span-2">
            <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-gray-400">
              Quick Navigation
            </h4>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {quickLinks.map((link) => (
                <motion.button
                  key={link.id}
                  type="button"
                  onClick={() => scrollToSection(link.id)}
                  onMouseEnter={playHover}
                  whileHover={ambientMotion ? { x: 4 } : undefined}
                  className="group flex min-w-0 items-center gap-1.5 py-1 text-left text-xs text-gray-400 transition-colors hover:text-cyan-400"
                >
                  <span className="text-cyan-500/70 transition-transform duration-200 group-hover:translate-x-0.5">
                    →
                  </span>
                  <span className="truncate">{link.label}</span>
                </motion.button>
              ))}
            </div>
          </nav>

          {/* Socials */}
          <div className="space-y-3">
            <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-gray-400">
              Connect &amp; Code
            </h4>
            <div className="flex flex-wrap gap-2">
              {socialLinks.map(({ href, label, Icon, accent }) => (
                <motion.a
                  key={label}
                  whileHover={ambientMotion ? { scale: 1.12, y: -2 } : undefined}
                  whileTap={{ scale: 0.9 }}
                  href={href}
                  {...(href.startsWith('http')
                    ? { target: '_blank', rel: 'noopener noreferrer' }
                    : {})}
                  onMouseEnter={playHover}
                  aria-label={label}
                  title={label}
                  className={`inline-flex items-center justify-center rounded-xl border border-gray-800 bg-gray-900 p-2.5 text-gray-300 shadow-sm transition-all ${accent}`}
                >
                  <Icon className="h-4 w-4" />
                </motion.a>
              ))}
            </div>
          </div>

          {/* Back to top */}
          <div className="flex flex-col items-start justify-center space-y-2 lg:items-end">
            <BackToTopButton />
          </div>
        </motion.div>

        {/* ── Bottom row: copyright + stack ──────────────────────────────── */}
        <motion.div
          {...reveal(0.2)}
          className="flex flex-col items-center justify-between gap-4 border-t border-gray-800/80 pt-8 font-mono text-xs text-gray-400 sm:flex-row"
        >
          <p className="text-center sm:text-left">
            © {new Date().getFullYear()} {displayName}.
          </p>
        </motion.div>
      </div>
    </footer>
  );
};

export default Footer;
