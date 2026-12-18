'use client';

import type { CategorySummary, GameRegistryEntry } from '@playgrid/shared-types';
import { ChevronLeft, ChevronRight, Compass } from 'lucide-react';
import {
  animate,
  motion,
  MotionValue,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CategoryCard } from '@/components/CategoryCard';
import { CategoryController3D } from '@/components/three/CategoryController3D';

const EDITORIAL_ORDER = [
  'racing',
  'multiplayer',
  'adventure',
  'puzzle',
  '3d-games',
  'arcade',
  'action',
  'sports',
  'simulation',
  'shooting',
  'casual-games',
];

type ViewportTier = 'mobile' | 'tablet' | 'desktop';

interface TierGeometry {
  cardWidth: number;
  stageHeight: number;
  radiusX: number;
  angleStep: number;
  depthStep: number;
  scaleStep: number;
  maxVisible: number;
  dragStepPx: number;
}

const TIER_GEOMETRY: Record<ViewportTier, TierGeometry> = {
  mobile: {
    cardWidth: 264,
    stageHeight: 365,
    radiusX: 465,
    angleStep: 23,
    depthStep: 270,
    scaleStep: 0.15,
    maxVisible: 1.65,
    dragStepPx: 155,
  },
  tablet: {
    cardWidth: 332,
    stageHeight: 400,
    radiusX: 605,
    angleStep: 22,
    depthStep: 330,
    scaleStep: 0.14,
    maxVisible: 2.0,
    dragStepPx: 190,
  },
  desktop: {
    cardWidth: 392,
    stageHeight: 440,
    radiusX: 770,
    angleStep: 23,
    depthStep: 400,
    scaleStep: 0.13,
    maxVisible: 2.65,
    dragStepPx: 225,
  },
};

function modIndex(value: number, total: number): number {
  if (total <= 0) return 0;
  return ((Math.round(value) % total) + total) % total;
}

function getWrappedDelta(index: number, current: number, total: number): number {
  if (total <= 1) return 0;
  const raw = (((index - current) % total) + total) % total;
  return raw > total / 2 ? raw - total : raw;
}

function CarouselSlot({
  category,
  index,
  total,
  gameCount,
  stagePos,
  geometry,
  isActive,
  prefersReducedMotion,
  onSelectIndex,
}: {
  category: CategorySummary;
  index: number;
  total: number;
  gameCount?: number;
  stagePos: MotionValue<number>;
  geometry: TierGeometry;
  isActive: boolean;
  prefersReducedMotion: boolean;
  onSelectIndex: (idx: number) => void;
}) {
  const x = useTransform(stagePos, (pos) => {
    const delta = getWrappedDelta(index, pos, total);
    const rad = (delta * geometry.angleStep * Math.PI) / 180;
    return Math.sin(rad) * geometry.radiusX;
  });

  const z = useTransform(stagePos, (pos) => {
    const delta = getWrappedDelta(index, pos, total);
    const abs = Math.abs(delta);
    const rad = (delta * geometry.angleStep * Math.PI) / 180;
    const focusLift = Math.max(0, 1 - abs) * 46;
    return (Math.cos(rad) - 1) * geometry.depthStep + focusLift;
  });

  const rotateY = useTransform(stagePos, (pos) => {
    const delta = getWrappedDelta(index, pos, total);
    return -delta * geometry.angleStep;
  });

  const scale = useTransform(stagePos, (pos) => {
    const delta = getWrappedDelta(index, pos, total);
    return Math.max(0.7, 1 - Math.abs(delta) * geometry.scaleStep);
  });

  const opacity = useTransform(stagePos, (pos) => {
    const abs = Math.abs(getWrappedDelta(index, pos, total));
    if (abs > geometry.maxVisible) return 0;
    if (abs > geometry.maxVisible - 0.45) {
      return Math.max(0, (geometry.maxVisible - abs) / 0.45) * 0.65;
    }
    return Math.max(0.55, 1 - abs * 0.2);
  });

  const zIndex = useTransform(stagePos, (pos) => {
    const abs = Math.abs(getWrappedDelta(index, pos, total));
    return 40 - Math.round(abs * 10);
  });

  const pointerEvents = useTransform(stagePos, (pos) => {
    const abs = Math.abs(getWrappedDelta(index, pos, total));
    return abs > geometry.maxVisible ? 'none' : 'auto';
  });

  const handleSelectInactive = useCallback(() => {
    onSelectIndex(index);
  }, [index, onSelectIndex]);

  return (
    <motion.div
      style={{
        width: geometry.cardWidth,
        marginLeft: -geometry.cardWidth / 2,
        x,
        z,
        rotateY: prefersReducedMotion ? 0 : rotateY,
        scale,
        opacity,
        zIndex,
        pointerEvents,
        transformStyle: 'preserve-3d',
      }}
      className="absolute top-2 left-1/2 origin-center will-change-transform"
    >
      <CategoryCard
        category={category}
        gameCount={gameCount}
        featured={isActive}
        isActive={isActive}
        onSelectInactive={handleSelectInactive}
      />
    </motion.div>
  );
}

export function FindYourKindOfFun({
  categories,
  games,
  loading = false,
}: {
  categories: CategorySummary[];
  games: GameRegistryEntry[];
  loading?: boolean;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const [tier, setTier] = useState<ViewportTier>('desktop');

  useEffect(() => {
    const updateTier = () => {
      const w = window.innerWidth;
      if (w < 640) setTier('mobile');
      else if (w < 1024) setTier('tablet');
      else setTier('desktop');
    };
    updateTier();
    window.addEventListener('resize', updateTier);
    return () => window.removeEventListener('resize', updateTier);
  }, []);

  const ordered = useMemo(
    () => [
      ...EDITORIAL_ORDER.map((slug) => categories.find((c) => c.slug === slug)).filter(
        (c): c is CategorySummary => Boolean(c)
      ),
      ...categories.filter((c) => !EDITORIAL_ORDER.includes(c.slug)),
    ],
    [categories]
  );

  const total = ordered.length;

  const getRealGameCount = useCallback(
    (cat: CategorySummary): number | undefined => {
      const matching = games.filter((g) => g.categories.includes(cat.slug)).length;
      if (matching > 0) return matching;
      if (typeof cat.gameCount === 'number' && cat.gameCount > 0) return cat.gameCount;
      return undefined;
    },
    [games]
  );

  // Continuous stage rotational position + smooth spring animation control
  const stagePos = useMotionValue(0);
  const targetPosRef = useRef(0);
  const activeAnimRef = useRef<ReturnType<typeof animate> | null>(null);
  const userHasInteractedRef = useRef(false);
  const lastScrollAdvanceRef = useRef(0);

  const [activeIndex, setActiveIndex] = useState(0);

  useMotionValueEvent(stagePos, 'change', (latest) => {
    if (total <= 0) return;
    const nextIdx = modIndex(latest, total);
    setActiveIndex((prev) => (prev === nextIdx ? prev : nextIdx));
  });

  // Vertical scroll-linked subtle orbital rotation (non-blocking — never hijacks vertical scroll)
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const stagePitch = useTransform(scrollYProgress, [0, 0.5, 1], [3, 0, -3]);
  const stageDriftYaw = useTransform(scrollYProgress, [0, 0.5, 1], [-4.5, 0, 4.5]);

  useMotionValueEvent(scrollYProgress, 'change', (progress) => {
    if (prefersReducedMotion || userHasInteractedRef.current || total <= 1) return;
    // Rotate smoothly across up to 2.2 categories as the user scrolls past the section
    const normalized = Math.max(0, Math.min(1, (progress - 0.24) / 0.54));
    const maxAdvance = Math.min(2.2, total - 1);
    const nextAdvance = normalized * maxAdvance;
    lastScrollAdvanceRef.current = nextAdvance;
    activeAnimRef.current?.stop();
    stagePos.set(nextAdvance);
    targetPosRef.current = nextAdvance;
  });

  const freezeScrollAdvance = useCallback(() => {
    if (!userHasInteractedRef.current) {
      userHasInteractedRef.current = true;
      targetPosRef.current = stagePos.get();
      lastScrollAdvanceRef.current = 0;
    }
  }, [stagePos]);

  const animateToPos = useCallback(
    (nextTarget: number) => {
      activeAnimRef.current?.stop();
      targetPosRef.current = nextTarget;

      if (prefersReducedMotion) {
        stagePos.set(nextTarget);
        return;
      }

      activeAnimRef.current = animate(stagePos, nextTarget, {
        type: 'spring',
        stiffness: 185,
        damping: 25,
        mass: 0.9,
      });
    },
    [prefersReducedMotion, stagePos]
  );

  const rotateBy = useCallback(
    (stepDelta: number) => {
      if (total <= 1) return;
      freezeScrollAdvance();
      const base = Math.round(targetPosRef.current);
      animateToPos(base + stepDelta);
    },
    [animateToPos, freezeScrollAdvance, total]
  );

  const rotateToIndex = useCallback(
    (idx: number) => {
      if (total <= 1) return;
      freezeScrollAdvance();
      const current = stagePos.get();
      const delta = getWrappedDelta(idx, current, total);
      animateToPos(Math.round(current + delta));
    },
    [animateToPos, freezeScrollAdvance, stagePos, total]
  );

  // Horizontal wheel / trackpad gesture support without blocking normal vertical scroll
  const wheelSnapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || total <= 1) return;

    const handleWheel = (e: WheelEvent) => {
      const isHorizontalIntent =
        Math.abs(e.deltaX) > Math.abs(e.deltaY) || (e.shiftKey && Math.abs(e.deltaY) > 0);
      if (!isHorizontalIntent) return;

      e.preventDefault();
      freezeScrollAdvance();
      activeAnimRef.current?.stop();

      const rawDelta = e.shiftKey && Math.abs(e.deltaX) < 1 ? e.deltaY : e.deltaX;
      const next = stagePos.get() + rawDelta / 250;
      stagePos.set(next);
      targetPosRef.current = next;

      if (wheelSnapTimerRef.current) clearTimeout(wheelSnapTimerRef.current);
      wheelSnapTimerRef.current = setTimeout(() => {
        animateToPos(Math.round(stagePos.get()));
      }, 130);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
      if (wheelSnapTimerRef.current) clearTimeout(wheelSnapTimerRef.current);
    };
  }, [animateToPos, freezeScrollAdvance, stagePos, total]);

  // Pointer click-and-drag + touch horizontal swipe
  const dragStateRef = useRef({
    active: false,
    engaged: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startPos: 0,
    lastX: 0,
    lastTime: 0,
    velocity: 0,
  });
  const suppressClickRef = useRef(false);
  const geometry = TIER_GEOMETRY[tier];

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (total <= 1 || e.button > 0) return;
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    activeAnimRef.current?.stop();
    dragStateRef.current = {
      active: true,
      engaged: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPos: stagePos.get(),
      lastX: e.clientX,
      lastTime: performance.now(),
      velocity: 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active || e.pointerId !== state.pointerId) return;

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    if (!state.engaged) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        // Vertical scroll intent on touch device — release drag tracking
        state.active = false;
        return;
      }
      state.engaged = true;
      suppressClickRef.current = true;
      freezeScrollAdvance();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
    }

    const now = performance.now();
    const dt = Math.max(8, now - state.lastTime);
    state.velocity = (e.clientX - state.lastX) / dt;
    state.lastX = e.clientX;
    state.lastTime = now;

    const nextPos = state.startPos - dx / geometry.dragStepPx;
    stagePos.set(nextPos);
    targetPosRef.current = nextPos;
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active || e.pointerId !== state.pointerId) return;
    state.active = false;

    if (state.engaged) {
      state.engaged = false;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      const momentumSteps = Math.max(-1.2, Math.min(1.2, -state.velocity * 0.45));
      animateToPos(Math.round(stagePos.get() + momentumSteps));
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    }
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      rotateBy(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      rotateBy(1);
    }
  };

  const activeCategory = ordered[activeIndex] ?? ordered[0];

  return (
    <section
      ref={sectionRef}
      id="categories"
      aria-labelledby="find-your-kind-of-fun-heading"
      className="py-16 lg:py-22 bg-[#F8FAFC] overflow-x-clip"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center px-3 py-1 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] text-[11px] font-extrabold uppercase tracking-widest text-[#0284C7]">
              EXPLORE YOUR PLAY STYLE
            </div>

            <div className="flex items-center gap-3">
              <h2
                id="find-your-kind-of-fun-heading"
                className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 tracking-tight"
              >
                Find Your Kind of Fun
              </h2>
              <CategoryController3D />
            </div>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              From thrilling adventures to relaxing puzzles, discover the games that match your mood.
            </p>
          </div>

          {!loading && ordered.length > 1 && (
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => rotateBy(-1)}
                aria-label="Previous category"
                className="w-10 h-10 rounded-xl bg-white border border-slate-200 hover:border-[#7DD3FC] hover:bg-[#F0F9FF] text-slate-700 hover:text-[#0284C7] shadow-sm flex items-center justify-center transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => rotateBy(1)}
                aria-label="Next category"
                className="w-10 h-10 rounded-xl bg-white border border-slate-200 hover:border-[#7DD3FC] hover:bg-[#F0F9FF] text-slate-700 hover:text-[#0284C7] shadow-sm flex items-center justify-center transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>

        {/* 3D Curved Rotating Carousel Stage */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-[1.75rem] bg-white border border-slate-200 overflow-hidden animate-pulse"
              >
                <div className="aspect-[16/10] bg-[#F0F9FF]" />
                <div className="p-5 space-y-2.5">
                  <div className="h-5 w-1/2 rounded-lg bg-slate-200" />
                  <div className="h-4 w-5/6 rounded-lg bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : ordered.length > 0 ? (
          <div className="space-y-6">
            <div
              ref={stageRef}
              role="region"
              aria-roledescription="carousel"
              aria-label="3D rotating game category showcase"
              tabIndex={0}
              onKeyDown={handleKeyDown}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishDrag}
              onPointerCancel={finishDrag}
              onClickCapture={handleClickCapture}
              style={{
                height: geometry.stageHeight,
                perspective: tier === 'mobile' ? 1050 : 1450,
              }}
              className="relative w-full overflow-visible touch-pan-y select-none cursor-grab active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] rounded-3xl"
            >
              {/* Subtle Monochromatic 3D Turntable Pedestal Arc */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-6 sm:inset-x-16 bottom-3 h-24 rounded-[100%] bg-[#E0F2FE]/55 blur-2xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-4 w-[min(86%,780px)] h-10 rounded-[100%] border border-[#BAE6FD]/80 bg-gradient-to-b from-white/75 to-[#F0F9FF]/60 shadow-[inset_0_2px_8px_rgba(2,132,199,0.08)]"
              />

              {/* Curved 3D Stage */}
              <motion.div
                key={tier}
                style={
                  prefersReducedMotion
                    ? { transformStyle: 'preserve-3d' }
                    : {
                        transformStyle: 'preserve-3d',
                        rotateX: stagePitch,
                        rotateY: stageDriftYaw,
                      }
                }
                className="relative w-full h-full"
              >
                {ordered.map((cat, idx) => (
                  <CarouselSlot
                    key={cat.id}
                    category={cat}
                    index={idx}
                    total={total}
                    gameCount={getRealGameCount(cat)}
                    stagePos={stagePos}
                    geometry={geometry}
                    isActive={idx === activeIndex}
                    prefersReducedMotion={prefersReducedMotion}
                    onSelectIndex={rotateToIndex}
                  />
                ))}
              </motion.div>

              {/* Floating Side Navigation Controls (Desktop & Tablet) */}
              {ordered.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => rotateBy(-1)}
                    aria-label="Rotate to previous category"
                    className="hidden md:flex items-center justify-center w-11 h-11 rounded-2xl bg-white/95 backdrop-blur-sm border border-[#BAE6FD] hover:border-[#0284C7] text-[#0369A1] hover:bg-[#0284C7] hover:text-white shadow-[0_10px_24px_-6px_rgba(2,132,199,0.22)] absolute left-2 lg:left-4 top-1/2 -translate-y-1/2 z-50 transition-all cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => rotateBy(1)}
                    aria-label="Rotate to next category"
                    className="hidden md:flex items-center justify-center w-11 h-11 rounded-2xl bg-white/95 backdrop-blur-sm border border-[#BAE6FD] hover:border-[#0284C7] text-[#0369A1] hover:bg-[#0284C7] hover:text-white shadow-[0_10px_24px_-6px_rgba(2,132,199,0.22)] absolute right-2 lg:right-4 top-1/2 -translate-y-1/2 z-50 transition-all cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            {/* Category Quick-Jump Dial & Interaction Hint */}
            <div className="flex flex-col items-center gap-3">
              <div
                role="tablist"
                aria-label="Choose a category"
                className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
              >
                {ordered.map((cat, idx) => {
                  const selected = idx === activeIndex;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => rotateToIndex(idx)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] ${
                        selected
                          ? 'bg-[#0284C7] text-white shadow-[0_6px_14px_-4px_rgba(2,132,199,0.45)]'
                          : 'bg-white text-slate-600 border border-slate-200 hover:border-[#7DD3FC] hover:text-[#0284C7]'
                      }`}
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>

              {activeCategory && (
                <p
                  aria-live="polite"
                  className="text-xs text-slate-500 font-medium text-center"
                >
                  Focused:{' '}
                  <span className="font-bold text-[#0369A1]">{activeCategory.name}</span>
                  {' · '}
                  <span className="hidden sm:inline">Drag, scroll sideways, or use arrow keys to rotate</span>
                  <span className="sm:hidden">Swipe or tap a category to rotate</span>
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-[1.75rem] bg-white border border-slate-200 p-10 text-center space-y-2">
            <Compass className="w-8 h-8 text-[#0284C7] mx-auto" />
            <p className="font-bold text-slate-900">Categories are loading</p>
            <p className="text-sm text-slate-500">
              Browse all games from our catalog while categories initialize.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
