import React, {
  useState,
  useRef,
  useCallback,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react';
import {
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useDeviceCapabilities } from '../../context/DeviceCapabilitiesContext';

export interface ThreeDCarouselRenderProps<T> {
  item: T;
  index: number;
  isActive: boolean;
  distance: number;
  parallaxX: number;
  tilt: { tiltX: number; tiltY: number };
  isDragging: boolean;
}

export interface ThreeDParallaxCarouselProps<T> {
  items: T[];
  renderItem: (props: ThreeDCarouselRenderProps<T>) => ReactNode;
  keyExtractor: (item: T, index: number) => string | number;
  activeIndex?: number;
  onActiveChange?: (index: number) => void;
  autoPlayInterval?: number; // ms, 0 = disabled
  loop?: boolean;
  className?: string;
  ariaLabel?: string;
  accentColor?: string; // rgb triple, e.g. "236, 72, 153" or "59, 130, 246"
  onItemClick?: (item: T, index: number) => void;
  customControls?: ReactNode;
}

export function ThreeDParallaxCarousel<T>({
  items,
  renderItem,
  keyExtractor,
  activeIndex: controlledIndex,
  onActiveChange,
  autoPlayInterval = 6500,
  loop = true,
  className = '',
  ariaLabel = '3D Carousel Slider',
  accentColor = '236, 72, 153',
  onItemClick,
  customControls,
}: ThreeDParallaxCarouselProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  const { isTouch, tier, reducedMotion } = useDeviceCapabilities();
  const isLowTier = tier === 'low';

  // Screen size detection
  const [windowWidth, setWindowWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1200
  );

  useEffect(() => {
    let frame = 0;
    const handleResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setWindowWidth(window.innerWidth);
      });
    };
    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('orientationchange', handleResize, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  const isExtraSmall = windowWidth <= 360; // Infinix Hot 10 compact viewport
  const isSmallMobile = windowWidth > 360 && windowWidth <= 420;
  const isMobile = windowWidth <= 640;
  const isTablet = windowWidth > 640 && windowWidth <= 1024;

  // Dynamic card dimensions based on viewport
  const cardMetrics = useMemo(() => {
    if (isExtraSmall) {
      return {
        cardWidth: Math.min(windowWidth - 24, 320),
        cardHeight: 460,
        radius: 250,
        angleStep: 18,
        maxDepth: 140,
      };
    }
    if (isSmallMobile) {
      return {
        cardWidth: Math.min(windowWidth - 32, 360),
        cardHeight: 470,
        radius: 300,
        angleStep: 20,
        maxDepth: 170,
      };
    }
    if (isMobile) {
      return {
        cardWidth: Math.min(windowWidth - 40, 395),
        cardHeight: 490,
        radius: 360,
        angleStep: 22,
        maxDepth: 220,
      };
    }
    if (isTablet) {
      return {
        cardWidth: 450,
        cardHeight: 520,
        radius: 480,
        angleStep: 25,
        maxDepth: 280,
      };
    }
    return {
      cardWidth: 520,
      cardHeight: 560,
      radius: 580,
      angleStep: 28,
      maxDepth: 360,
    };
  }, [isExtraSmall, isSmallMobile, isMobile, isTablet, windowWidth]);

  // Active slide index
  const [internalIndex, setInternalIndex] = useState(0);
  const activeIndex = controlledIndex !== undefined ? controlledIndex : internalIndex;

  const count = items.length;

  const safeIndex = useMemo(() => {
    if (count === 0) return 0;
    return Math.min(Math.max(0, activeIndex), count - 1);
  }, [activeIndex, count]);

  const updateIndex = useCallback(
    (newIndex: number) => {
      if (count === 0) return;
      let next = newIndex;
      if (loop) {
        next = ((newIndex % count) + count) % count;
      } else {
        next = Math.max(0, Math.min(count - 1, newIndex));
      }
      if (controlledIndex === undefined) {
        setInternalIndex(next);
      }
      onActiveChange?.(next);
    },
    [count, loop, controlledIndex, onActiveChange]
  );

  // Dragging & Inertia Physics State
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; time: number }>({ x: 0, y: 0, time: 0 });
  const recentPositionsRef = useRef<Array<{ x: number; time: number }>>([]);
  const animFrameRef = useRef<number>(0);
  const isPointerDownRef = useRef(false);
  const hasMovedSignificantlyRef = useRef(false);

  // Auto-play state & timer
  const lastTickTimeRef = useRef<number>(Date.now());
  const timerRafRef = useRef<number>(0);
  const isHoveredRef = useRef(false);
  const isVisibleRef = useRef(true);

  // Card Tilt State (mouse/pointer coordinates inside active card)
  const [tiltMap, setTiltMap] = useState<Record<number, { tiltX: number; tiltY: number }>>({});

  // Slide navigation handlers
  const goNext = useCallback(() => {
    updateIndex(safeIndex + 1);
  }, [safeIndex, updateIndex]);

  const goPrev = useCallback(() => {
    updateIndex(safeIndex - 1);
  }, [safeIndex, updateIndex]);

  const goTo = useCallback(
    (idx: number) => {
      updateIndex(idx);
    },
    [updateIndex]
  );

  // Auto-play animation timer with rAF
  useEffect(() => {
    if (autoPlayInterval <= 0 || count <= 1 || isDragging || reducedMotion || isTouch) {
      return;
    }

    let accumulatedTime = 0;
    lastTickTimeRef.current = performance.now();

    const tick = (now: number) => {
      if (!isHoveredRef.current && isVisibleRef.current && !isPointerDownRef.current) {
        const delta = now - lastTickTimeRef.current;
        accumulatedTime += delta;
        if (accumulatedTime >= autoPlayInterval) {
          goNext();
          accumulatedTime = 0;
        }
      }
      lastTickTimeRef.current = now;
      timerRafRef.current = requestAnimationFrame(tick);
    };

    timerRafRef.current = requestAnimationFrame(tick);

    return () => {
      if (timerRafRef.current) cancelAnimationFrame(timerRafRef.current);
    };
  }, [autoPlayInterval, count, isDragging, reducedMotion, isTouch, goNext]);

  // Pause when not in viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisibleRef.current = entry.isIntersecting;
      },
      { threshold: 0.2 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'Home') {
        e.preventDefault();
        goTo(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        goTo(count - 1);
      }
    },
    [goPrev, goNext, goTo, count]
  );

  // Pointer Events & Inertia Dragging calculations
  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const target = e.target as HTMLElement;
    if (
      target.closest('button') ||
      target.closest('a') ||
      target.closest('input') ||
      target.closest('textarea')
    ) {
      return;
    }

    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
    }

    isPointerDownRef.current = true;
    hasMovedSignificantlyRef.current = false;
    dragStartRef.current = { x: e.clientX, y: e.clientY, time: performance.now() };
    recentPositionsRef.current = [{ x: e.clientX, time: performance.now() }];

    /*
     * Pointer capture is deliberately NOT taken here. Capturing on
     * pointerdown retargets the subsequent `click` to the carousel track, so
     * the card's own onClick (which opens the case study) never fired.
     * Capture is acquired in pointermove only once a real drag begins.
     */
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isPointerDownRef.current) return;

    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;

    if (!isDragging) {
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        if (Math.abs(dx) > Math.abs(dy)) {
          setIsDragging(true);
          hasMovedSignificantlyRef.current = true;
          try {
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          } catch {
            // Capture is an optimisation; dragging still works without it.
          }
        } else {
          isPointerDownRef.current = false;
          try {
            (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          return;
        }
      }
    }

    if (isDragging) {
      e.preventDefault();
      const now = performance.now();
      recentPositionsRef.current.push({ x: e.clientX, time: now });
      recentPositionsRef.current = recentPositionsRef.current.filter((p) => now - p.time < 120);

      const fraction = -dx / (cardMetrics.cardWidth * 0.85);
      setDragOffset(fraction);
    }
  };

  const finishDrag = (e: React.PointerEvent) => {
    if (!isPointerDownRef.current && !isDragging) return;

    isPointerDownRef.current = false;

    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (!isDragging) {
      setIsDragging(false);
      setDragOffset(0);
      return;
    }

    setIsDragging(false);

    const now = performance.now();
    const recent = recentPositionsRef.current.filter((p) => now - p.time < 120);
    let velocity = 0;
    if (recent.length >= 2) {
      const first = recent[0];
      const last = recent[recent.length - 1];
      const dt = last.time - first.time;
      if (dt > 10) {
        velocity = (last.x - first.x) / dt;
      }
    }

    let slideDelta = 0;
    const currentFraction = dragOffset;

    if (Math.abs(velocity) > 0.4) {
      slideDelta = velocity > 0 ? -1 : 1;
    } else if (Math.abs(currentFraction) > 0.22) {
      slideDelta = currentFraction > 0 ? 1 : -1;
    }

    const targetIdx = safeIndex + slideDelta;
    updateIndex(targetIdx);

    const startVal = currentFraction;
    const startTime = performance.now();
    const duration = 240;

    const animateReset = (time: number) => {
      const elapsed = time - startTime;
      const progress = Math.min(1, elapsed / duration);
      const ease = 1 - Math.pow(1 - progress, 3);
      setDragOffset(startVal * (1 - ease));

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(animateReset);
      } else {
        setDragOffset(0);
      }
    };

    animFrameRef.current = requestAnimationFrame(animateReset);
  };

  const handleCardMouseMove = (
    e: React.MouseEvent<HTMLDivElement>,
    index: number
  ) => {
    if (isTouch || isLowTier || reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTiltMap((prev) => ({
      ...prev,
      [index]: { tiltX: -y * 10, tiltY: x * 10 },
    }));
  };

  const handleCardMouseLeave = (index: number) => {
    setTiltMap((prev) => ({
      ...prev,
      [index]: { tiltX: 0, tiltY: 0 },
    }));
  };

  if (count === 0) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => {
        isHoveredRef.current = true;
      }}
      onMouseLeave={() => {
        isHoveredRef.current = false;
      }}
      className={`relative w-full select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-500/50 rounded-3xl ${className}`}
      style={{
        touchAction: 'pan-y pinch-zoom',
      }}
    >
      {/* ═══ 3D HEMISPHERE STAGE ═══ */}
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className="relative w-full flex items-center justify-center overflow-visible py-3 sm:py-7 md:py-9 cursor-grab active:cursor-grabbing"
        style={{
          perspective: isLowTier ? 'none' : '1300px',
          perspectiveOrigin: '50% 50%',
          minHeight: cardMetrics.cardHeight + 15,
        }}
      >
        {items.map((item, index) => {
          let dist = index - (safeIndex + dragOffset);
          if (loop && count > 1) {
            dist = ((dist + count / 2) % count + count) % count - count / 2;
          }

          const absDist = Math.abs(dist);
          const isVisible = absDist <= (isExtraSmall || isSmallMobile ? 1.4 : isMobile ? 1.8 : 2.8);

          if (!isVisible) {
            return null;
          }

          const rad = (dist * cardMetrics.angleStep * Math.PI) / 180;
          const translateX = Math.sin(rad) * cardMetrics.radius;
          const translateZ = (Math.cos(rad) - 1) * cardMetrics.maxDepth;
          const rotateY = dist * cardMetrics.angleStep * 0.85;
          const rotateZ = -dist * 1.2;
          const scale = Math.max(0.76, 1 - absDist * 0.12);
          const opacity = Math.max(0.25, 1 - absDist * 0.32);
          const zIndex = Math.round(100 - absDist * 10);
          const isActive = absDist < 0.45;
          const filterBlur =
            isLowTier || reducedMotion ? 0 : Math.min(6, Math.max(0, (absDist - 0.4) * 3));

          const tilt = tiltMap[index] || { tiltX: 0, tiltY: 0 };
          const cardTiltX = isActive ? tilt.tiltX : 0;
          const cardTiltY = isActive ? tilt.tiltY : 0;

          const key = keyExtractor(item, index);

          return (
            <div
              key={key}
              role="button"
              tabIndex={isActive ? 0 : -1}
              aria-current={isActive ? 'true' : undefined}
              onClick={(e) => {
                if (hasMovedSignificantlyRef.current) {
                  e.stopPropagation();
                  return;
                }
                if (!isActive) {
                  e.stopPropagation();
                  goTo(index);
                } else {
                  onItemClick?.(item, index);
                }
              }}
              onKeyDown={(e) => {
                // Enter/Space on a nested link or button belongs to that control.
                if (e.target !== e.currentTarget) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (isActive) onItemClick?.(item, index);
                  else goTo(index);
                }
              }}
              onMouseMove={(e) => handleCardMouseMove(e, index)}
              onMouseLeave={() => handleCardMouseLeave(index)}
              className={`absolute top-1/2 left-1/2 rounded-2xl will-change-transform transition-opacity duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/70 ${
                isActive ? 'cursor-pointer' : 'cursor-pointer hover:opacity-90'
              }`}
              style={{
                width: cardMetrics.cardWidth,
                maxHeight: cardMetrics.cardHeight,
                zIndex,
                opacity,
                transform: `
                  translate(-50%, -50%)
                  translate3d(${translateX}px, 0px, ${translateZ}px)
                  rotateY(${rotateY + cardTiltY}deg)
                  rotateX(${cardTiltX}deg)
                  rotateZ(${rotateZ}deg)
                  scale(${scale})
                `,
                filter: filterBlur > 0 ? `blur(${filterBlur}px)` : 'none',
                transformStyle: 'preserve-3d',
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
                transition: isDragging
                  ? 'none'
                  : 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.45s ease, filter 0.45s ease',
              }}
            >
              {renderItem({
                item,
                index,
                isActive,
                distance: dist,
                parallaxX: -dist * 24,
                tilt,
                isDragging,
              })}
            </div>
          );
        })}
      </div>

      {/* ═══ CLEAN CENTERED NUMERIC COUNTER & ARROW NAVIGATION ═══ */}
      {count > 1 && (
        <div className="relative z-30 flex items-center justify-center mt-3 sm:mt-5 px-2 w-full">
          <div className="inline-flex items-center gap-2 sm:gap-2.5 p-1.5 rounded-2xl bg-white/90 dark:bg-gray-900/90 backdrop-blur-xl border border-gray-200/80 dark:border-gray-800/80 shadow-lg shadow-black/5 dark:shadow-black/20">
            {/* Previous Button */}
            <button
              type="button"
              onClick={goPrev}
              disabled={!loop && safeIndex === 0}
              className="touch-target-auto p-2 w-9 h-9 sm:w-10 sm:h-10 !min-h-0 !min-w-0 rounded-xl bg-gray-100/80 dark:bg-gray-800/80 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 hover:text-gray-900 dark:hover:text-white transition-all duration-150 active:scale-90 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center shrink-0 shadow-sm"
              aria-label="Previous slide"
              title="Previous slide (Left Arrow)"
            >
              <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            {/* Numeric Slide Counter */}
            <div className="px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-black bg-gray-50/90 dark:bg-gray-800/90 border border-gray-200/60 dark:border-gray-700/60 text-gray-800 dark:text-gray-100 select-none min-w-[62px] sm:min-w-[70px] text-center tracking-wide">
              <span className="font-extrabold" style={{ color: `rgb(${accentColor})` }}>
                {safeIndex + 1}
              </span>
              <span className="opacity-40 mx-1">/</span>
              <span>{count}</span>
            </div>

            {/* Next Button */}
            <button
              type="button"
              onClick={goNext}
              disabled={!loop && safeIndex === count - 1}
              className="touch-target-auto p-2 w-9 h-9 sm:w-10 sm:h-10 !min-h-0 !min-w-0 rounded-xl bg-gray-100/80 dark:bg-gray-800/80 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 hover:text-gray-900 dark:hover:text-white transition-all duration-150 active:scale-90 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center shrink-0 shadow-sm"
              aria-label="Next slide"
              title="Next slide (Right Arrow)"
            >
              <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            {customControls}
          </div>
        </div>
      )}
    </div>
  );
}

export default ThreeDParallaxCarousel;
