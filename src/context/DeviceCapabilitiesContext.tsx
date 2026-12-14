import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  applyCapabilitiesToDocument,
  detectCapabilities,
  SSR_CAPABILITIES,
  type DeviceCapabilities,
} from '@/lib/deviceTier';
const DeviceCapabilitiesContext = createContext<DeviceCapabilities>(SSR_CAPABILITIES);

/**
 * Always-on lite 3D policy.
 *
 * Budget phones used to get no WebGL at all, which made the site look broken
 * on real devices such as the Infinix Smart 20 / Hot 10. Now 3D mounts
 * everywhere, but a low-tier device is only raised to "mid" and every
 * expensive extra stays off (heavy blur, shadow maps, multiple concurrent
 * canvases) with DPR capped at 1. An explicit data-saver choice still wins,
 * and the OS reduced-motion preference is still respected.
 */
const withLite3D = (caps: DeviceCapabilities): DeviceCapabilities => {
  if (caps.saveData) return caps;
  return {
    ...caps,
    tier: caps.tier === 'low' ? 'mid' : caps.tier,
    enable3D: true,
    enableParticles: true,
    enableHeavyBlur: false,
    enableShadows: false,
    enableConcurrentCanvases: false,
    maxDpr: Math.min(caps.maxDpr, 1),
    particleCount: Math.min(Math.max(caps.particleCount, 10), 16),
  };
};

/**
 * Detection is done during module evaluation of the provider's first render so
 * the very first paint already has the correct tier. Re-detected on
 * orientation / viewport changes because rotating a phone changes the
 * shortest-side signal and, on foldables, the actual device class.
 */
export const DeviceCapabilitiesProvider = ({ children }: { children: ReactNode }) => {
  const [caps, setCaps] = useState<DeviceCapabilities>(() => {
    const initial = withLite3D(detectCapabilities());
    applyCapabilitiesToDocument(initial);
    return initial;
  });

  useEffect(() => {
    let frame = 0;

    const recheck = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next = withLite3D(detectCapabilities());
        setCaps((prev) => {
          // Only re-render when something meaningful actually changed.
          if (
            prev.tier === next.tier &&
            prev.reducedMotion === next.reducedMotion &&
            prev.isTouch === next.isTouch &&
            prev.saveData === next.saveData &&
            prev.enable3D === next.enable3D &&
            prev.enableParticles === next.enableParticles
          ) {
            return prev;
          }
          applyCapabilitiesToDocument(next);
          return next;
        });
      });
    };

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    motionQuery.addEventListener('change', recheck);
    window.addEventListener('orientationchange', recheck);
    window.addEventListener('resize', recheck, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      motionQuery.removeEventListener('change', recheck);
      window.removeEventListener('orientationchange', recheck);
      window.removeEventListener('resize', recheck);
    };
  }, []);

  return (
    <DeviceCapabilitiesContext.Provider value={caps}>{children}</DeviceCapabilitiesContext.Provider>
  );
};

/** Read the current device tier and capability flags. */
export const useDeviceCapabilities = (): DeviceCapabilities =>
  useContext(DeviceCapabilitiesContext);

/**
 * Convenience selector for the extremely common "should this heavy visual
 * mount at all?" question.
 */
export const useCanRender3D = (): boolean => {
  const { enable3D } = useDeviceCapabilities();
  return enable3D;
};

/** Motion duration scaler — collapses animation to near-zero on low tier. */
export const useMotionScale = (): number => {
  const { tier, reducedMotion } = useDeviceCapabilities();
  return useMemo(() => {
    if (reducedMotion) return 0;
    if (tier === 'low') return 0.6;
    return 1;
  }, [tier, reducedMotion]);
};
