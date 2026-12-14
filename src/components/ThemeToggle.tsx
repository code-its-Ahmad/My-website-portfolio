import { useCallback, useRef, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useSound } from '../context/SoundContext';
import { useDeviceCapabilities } from '../context/DeviceCapabilitiesContext';
import { cn } from '../lib/utils';

/**
 * Same-document View Transitions are not in the DOM lib yet, so describe the
 * tiny surface this component actually uses.
 */
interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
  updateCallbackDone: Promise<void>;
  skipTransition: () => void;
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => ViewTransitionLike;
};

const SIZES = {
  sm: { width: 50, height: 28, padding: 3, thumb: 22, icon: 12 },
  md: { width: 62, height: 34, padding: 4, thumb: 26, icon: 15 },
} as const;

type ThemeToggleSize = keyof typeof SIZES;

interface ThemeToggleProps {
  size?: ThemeToggleSize;
}

/**
 * Animated day/night switch.
 *
 * Beyond the sliding thumb it uses the View Transitions API (when supported)
 * to reveal the new theme as a circle expanding from the button. The reveal is
 * skipped on low-tier hardware and when reduced motion is requested; the
 * switch itself still animates its thumb with a cheap transform spring.
 */
const ThemeToggle = ({ size = 'md' }: ThemeToggleProps) => {
  const { theme, toggleTheme } = useTheme();
  const { playClick, vibrate } = useSound();
  const { reducedMotion, tier, isTouch } = useDeviceCapabilities();

  const isDark = theme === 'dark';
  const config = SIZES[size];
  const travel = config.width - config.thumb - config.padding * 2;
  const allowDecorations = !reducedMotion && tier !== 'low';
  /*
   * The circular page reveal takes a full-page snapshot and forces a sync
   * render, so it is reserved for high-tier hardware. Mid-tier phones get the
   * same smooth thumb/sky animation without the snapshot stall.
   */
  const allowViewTransition = !reducedMotion && tier === 'high';
  const transitionInFlightRef = useRef(false);

  const handleToggle = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      playClick();
      vibrate(8);

      const rect = event.currentTarget.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const doc = document as ViewTransitionDocument;

      if (
        !allowViewTransition ||
        transitionInFlightRef.current ||
        typeof doc.startViewTransition !== 'function'
      ) {
        // A second tap while the circular reveal is playing should still flip
        // the theme immediately instead of being swallowed by the overlay.
        toggleTheme();
        return;
      }

      transitionInFlightRef.current = true;
      const root = document.documentElement;
      root.style.setProperty('--theme-x', `${x}px`);
      root.style.setProperty('--theme-y', `${y}px`);

      const transition = doc.startViewTransition(() => {
        // The theme class lives on <html>. Apply it before the new snapshot is
        // taken, then flush React so every consumer sees the same value.
        root.classList.toggle('dark', !isDark);
        root.style.colorScheme = !isDark ? 'dark' : 'light';
        flushSync(() => toggleTheme());
      });

      transition.finished.finally(() => {
        transitionInFlightRef.current = false;
        root.style.removeProperty('--theme-x');
        root.style.removeProperty('--theme-y');
      });
    },
    [allowViewTransition, isDark, playClick, toggleTheme, vibrate],
  );

  return (
    <motion.button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={handleToggle}
      whileHover={allowDecorations && !isTouch ? { scale: 1.04 } : undefined}
      whileTap={{ scale: 0.94 }}
      className={cn(
        // Keeps the 28-34px pill visually compact on touch screens; the global
        // .touch-target-pseudo rule supplies a 44px hit area instead.
        'touch-target-pseudo group relative inline-flex shrink-0 items-center overflow-hidden rounded-full border border-white/20 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-blue-400/80 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-gray-950',
      )}
      style={{ width: config.width, height: config.height }}
    >
      {/*
       * Cross-faded skies. Opacity is compositor-friendly; transitioning the
       * gradient classes directly could never animate a background-image.
       */}
      <motion.span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-r from-sky-300 via-cyan-200 to-amber-200"
        animate={{ opacity: isDark ? 0 : 1 }}
        transition={{ duration: reducedMotion ? 0 : 0.45 }}
      />
      <motion.span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-r from-indigo-950 via-slate-900 to-slate-800"
        animate={{ opacity: isDark ? 1 : 0 }}
        transition={{ duration: reducedMotion ? 0 : 0.45 }}
      />

      {/* Night sky: tiny twinkling stars (skipped on weak hardware). */}
      <AnimatePresence initial={false}>
        {allowDecorations && isDark && (
          <motion.span
            key="night-stars"
            aria-hidden
            className="pointer-events-none absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.35 }}
          >
            {[
              { left: '20%', top: '28%', delay: 0 },
              { left: '44%', top: '64%', delay: 0.7 },
              { left: '64%', top: '24%', delay: 1.1 },
            ].map((star, index) => (
              <motion.span
                key={index}
                aria-hidden
                className="pointer-events-none absolute h-[2px] w-[2px] rounded-full bg-white"
                style={{ left: star.left, top: star.top }}
                animate={{ opacity: [0.15, 0.9, 0.15], scale: [0.8, 1.25, 0.8] }}
                transition={{ duration: 2.4, repeat: Infinity, delay: star.delay }}
              />
            ))}
          </motion.span>
        )}
      </AnimatePresence>

      {/* Day sky: one drifting cloud. */}
      <AnimatePresence initial={false}>
        {allowDecorations && !isDark && (
          <motion.span
            key="day-cloud"
            aria-hidden
            className="pointer-events-none absolute right-2 top-2 h-1.5 w-4 rounded-full bg-white/70 blur-[0.5px]"
            initial={{ opacity: 0, x: -3 }}
            animate={{ opacity: [0.6, 0.9, 0.6], x: [0, 3, 0] }}
            exit={{ opacity: 0, x: -3, transition: { duration: 0.25 } }}
            transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}
      </AnimatePresence>

      {/* Sliding thumb */}
      <motion.span
        className="absolute z-10 flex items-center justify-center rounded-full"
        style={{
          width: config.thumb,
          height: config.thumb,
          left: config.padding,
          top: config.padding,
          willChange: 'transform',
        }}
        animate={{ x: isDark ? travel : 0 }}
        transition={
          reducedMotion
            ? { duration: 0 }
            : { type: 'spring', stiffness: 480, damping: 30, mass: 0.55 }
        }
      >
        {/*
         * Two pre-painted glow layers. Only opacity animates, so each layer
         * stays composited; the previous `blur-md` filter on the moving thumb
         * forced the phone GPU to re-render the blur every frame.
         */}
        <motion.span
          aria-hidden
          className="absolute inset-0 rounded-full shadow-[0_0_12px_rgba(251,191,36,0.7)]"
          animate={{ opacity: isDark ? 0 : 1 }}
          transition={{ duration: reducedMotion ? 0 : 0.35 }}
        />
        <motion.span
          aria-hidden
          className="absolute inset-0 rounded-full shadow-[0_0_12px_rgba(129,140,248,0.7)]"
          animate={{ opacity: isDark ? 1 : 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.35 }}
        />
        <span
          aria-hidden
          className={cn(
            'absolute inset-0 rounded-full',
            isDark
              ? 'bg-gradient-to-br from-indigo-500 to-purple-700'
              : 'bg-gradient-to-br from-amber-300 to-orange-400',
          )}
        />

        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={isDark ? 'moon' : 'sun'}
            initial={{ opacity: 0, rotate: -90, scale: 0.4 }}
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            exit={{ opacity: 0, rotate: 90, scale: 0.4 }}
            transition={{ duration: reducedMotion ? 0 : 0.2 }}
            className="relative z-10 text-white"
          >
            {isDark ? (
              <Moon style={{ width: config.icon, height: config.icon }} />
            ) : (
              <Sun style={{ width: config.icon, height: config.icon }} />
            )}
          </motion.span>
        </AnimatePresence>
      </motion.span>
    </motion.button>
  );
};

export default ThemeToggle;
