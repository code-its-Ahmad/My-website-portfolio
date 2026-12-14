import { memo, type ReactNode } from 'react';
import Marquee from 'react-fast-marquee';
import { useShouldAnimate } from '../../hooks/useInViewport';
import { useDeviceCapabilities } from '../../context/DeviceCapabilitiesContext';

interface SmartMarqueeProps {
  children: ReactNode;
  /** Base speed in px/s on a high-tier device. Scaled down on weaker hardware. */
  speed?: number;
  direction?: 'left' | 'right';
  /** Pause while the pointer is over the track (fine pointers only). */
  pauseOnHover?: boolean;
  gradient?: boolean;
  /** Tailwind colour used for the fade edges — must match the section bg. */
  edgeClassName?: string;
  className?: string;
  ariaLabel?: string;
}

/**
 * Performance-aware wrapper around react-fast-marquee.
 *
 * react-fast-marquee animates with CSS transforms on a rAF-free timeline, but it
 * still keeps a compositor layer alive forever. On a budget phone several live
 * marquees plus the WebGL scenes is what actually causes jank, so this wrapper:
 *
 *  - only plays while the strip is on screen AND the tab is foregrounded,
 *  - slows the track on low/mid tier devices (less pixels moved per frame),
 *  - freezes entirely under `prefers-reduced-motion` (content stays readable),
 *  - never enables hover-pause on touch, where it would just feel broken.
 */
const SmartMarquee = ({
  children,
  speed = 55,
  direction = 'left',
  pauseOnHover = true,
  gradient = true,
  edgeClassName = 'from-[#030712]',
  className = '',
  ariaLabel,
}: SmartMarqueeProps) => {
  const [ref, shouldAnimate] = useShouldAnimate<HTMLDivElement>({ rootMargin: '400px' });
  const { tier, reducedMotion, isTouch } = useDeviceCapabilities();

  // Budget devices keep the strip visibly moving instead of looking frozen;
  // the transform-only animation is still cheap.
  const speedScale = tier === 'low' ? 0.7 : tier === 'mid' ? 0.85 : 1;
  const resolvedSpeed = Math.max(24, Math.round(speed * speedScale));

  return (
    <div
      ref={ref}
      className={`relative w-full overflow-hidden ${className}`}
      aria-label={ariaLabel}
      role={ariaLabel ? 'group' : undefined}
    >
      <Marquee
        play={shouldAnimate && !reducedMotion}
        speed={resolvedSpeed}
        direction={direction}
        pauseOnHover={pauseOnHover && !isTouch}
        gradient={false}
        autoFill
        // The track is decorative motion; screen readers read the content once.
        style={{ willChange: shouldAnimate ? 'transform' : 'auto' }}
      >
        {children}
      </Marquee>

      {gradient && (
        <>
          <div
            aria-hidden
            className={`pointer-events-none absolute inset-y-0 left-0 w-10 sm:w-20 bg-gradient-to-r ${edgeClassName} to-transparent`}
          />
          <div
            aria-hidden
            className={`pointer-events-none absolute inset-y-0 right-0 w-10 sm:w-20 bg-gradient-to-l ${edgeClassName} to-transparent`}
          />
        </>
      )}
    </div>
  );
};

export default memo(SmartMarquee);
