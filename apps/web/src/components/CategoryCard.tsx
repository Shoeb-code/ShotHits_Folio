'use client';

import type { CategorySummary } from '@playgrid/shared-types';
import { ArrowRight } from 'lucide-react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import Link from 'next/link';
import React, { useEffect, useState } from 'react';

const KNOWN_ARTWORK_SLUGS = new Set([
  'racing',
  'action',
  'adventure',
  'shooting',
  'sports',
  'simulation',
  'puzzle',
  'arcade',
  'multiplayer',
  '3d-games',
  'casual-games',
]);

export function CategoryCard({
  category,
  gameCount,
  featured = false,
  isActive = true,
  onSelectInactive,
}: {
  category: CategorySummary;
  gameCount?: number;
  featured?: boolean;
  isActive?: boolean;
  onSelectInactive?: () => void;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isTouch, setIsTouch] = useState(false);

  useEffect(() => {
    setIsTouch(window.matchMedia('(pointer: coarse)').matches);
  }, []);

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const rotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-4.5, 4.5]), {
    stiffness: 240,
    damping: 22,
  });
  const rotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [4.5, -4.5]), {
    stiffness: 240,
    damping: 22,
  });
  const artX = useSpring(useTransform(pointerX, [-0.5, 0.5], [7, -7]), {
    stiffness: 220,
    damping: 24,
  });
  const artY = useSpring(useTransform(pointerY, [-0.5, 0.5], [5, -5]), {
    stiffness: 220,
    damping: 24,
  });

  const handlePointerMove = (e: React.PointerEvent<HTMLAnchorElement>) => {
    if (!isActive || prefersReducedMotion || isTouch) return;
    const rect = e.currentTarget.getBoundingClientRect();
    pointerX.set((e.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handlePointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!isActive && onSelectInactive && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      onSelectInactive();
    }
  };

  const artworkSrc = KNOWN_ARTWORK_SLUGS.has(category.slug)
    ? `/categories/${category.slug}.svg`
    : '/categories/3d-games.svg';

  const count = typeof gameCount === 'number' ? gameCount : category.gameCount;
  const tiltEnabled = isActive && !prefersReducedMotion && !isTouch;

  return (
    <div
      style={tiltEnabled ? { perspective: 950 } : undefined}
      className="h-full select-none"
    >
      <motion.div
        style={
          tiltEnabled
            ? { rotateX, rotateY, transformStyle: 'preserve-3d' }
            : undefined
        }
        className="h-full"
      >
        <Link
          href={`/category/${category.slug}`}
          draggable={false}
          onClick={handleClick}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          aria-label={
            isActive
              ? `Explore ${category.name} games`
              : `Bring ${category.name} category into focus`
          }
          className={`group flex flex-col justify-between h-full rounded-[1.75rem] bg-white overflow-hidden transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] ${
            isActive
              ? 'border-2 border-[#7DD3FC] shadow-[0_28px_56px_-20px_rgba(2,132,199,0.28),0_12px_24px_-12px_rgba(15,23,42,0.14)] hover:border-[#0284C7]'
              : 'border border-slate-200/90 shadow-[0_14px_30px_-18px_rgba(15,23,42,0.18)] hover:border-[#BAE6FD]'
          }`}
        >
          {/* Dimensional 3D Diorama Visual */}
          <div
            className={`relative overflow-hidden bg-[#F8FAFC] border-b border-slate-100 ${
              featured ? 'aspect-[16/9]' : 'aspect-[16/10]'
            }`}
          >
            <motion.img
              src={artworkSrc}
              alt={`${category.name} 3D category showcase`}
              loading="lazy"
              draggable={false}
              style={tiltEnabled ? { x: artX, y: artY } : undefined}
              className={`w-full h-full object-cover will-change-transform transition-transform duration-500 ${
                isActive ? 'scale-[1.03] group-hover:scale-[1.08]' : 'scale-[1.01]'
              }`}
            />

            {/* Monochromatic studio lighting reflection */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${
                isActive
                  ? 'bg-gradient-to-tr from-[#0284C7]/[0.04] via-transparent to-white/30 opacity-80 group-hover:opacity-100'
                  : 'bg-slate-900/[0.04] opacity-100'
              }`}
            />

            {/* Real Game Count Pill (only shown when real games exist) */}
            {typeof count === 'number' && count > 0 && (
              <div className="absolute top-3 right-3 px-2.5 py-1 rounded-xl bg-white/95 backdrop-blur-sm border border-[#BAE6FD] shadow-[0_4px_12px_rgba(2,132,199,0.12)] text-[11px] font-extrabold text-[#0369A1] tabular-nums">
                {count} {count === 1 ? 'Game' : 'Games'}
              </div>
            )}
          </div>

          {/* Category Metadata & Action */}
          <div className="p-4 sm:p-5 flex flex-col justify-between gap-3 flex-1 bg-white">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3
                  className={`font-black tracking-tight transition-colors ${
                    isActive
                      ? 'text-lg sm:text-xl text-slate-900 group-hover:text-[#0284C7]'
                      : 'text-base sm:text-lg text-slate-700'
                  }`}
                >
                  {category.name}
                </h3>
                {!isActive && (
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Focus
                  </span>
                )}
              </div>
              <p
                className={`text-xs sm:text-sm leading-relaxed line-clamp-2 transition-colors ${
                  isActive ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                {category.description}
              </p>
            </div>

            {isActive ? (
              <div className="pt-1 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0284C7] group-hover:bg-[#0369A1] text-white text-xs sm:text-sm font-extrabold shadow-[0_8px_18px_-6px_rgba(2,132,199,0.5)] transition-all duration-200">
                  Explore Games
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </span>
                <span className="text-[11px] font-bold text-[#0369A1]/80 hidden sm:inline">
                  Browse Category
                </span>
              </div>
            ) : (
              <div className="pt-1 flex items-center justify-between text-xs font-bold text-slate-400">
                <span>Click to rotate forward</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-60" />
              </div>
            )}
          </div>
        </Link>
      </motion.div>
    </div>
  );
}
