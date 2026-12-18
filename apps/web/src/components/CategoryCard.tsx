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
}: {
  category: CategorySummary;
  gameCount?: number;
  featured?: boolean;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isTouch, setIsTouch] = useState(false);

  useEffect(() => {
    setIsTouch(window.matchMedia('(pointer: coarse)').matches);
  }, []);

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const rotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-4, 4]), {
    stiffness: 240,
    damping: 22,
  });
  const rotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [4, -4]), {
    stiffness: 240,
    damping: 22,
  });
  const artX = useSpring(useTransform(pointerX, [-0.5, 0.5], [6, -6]), {
    stiffness: 220,
    damping: 24,
  });
  const artY = useSpring(useTransform(pointerY, [-0.5, 0.5], [4, -4]), {
    stiffness: 220,
    damping: 24,
  });

  const handlePointerMove = (e: React.PointerEvent<HTMLAnchorElement>) => {
    if (prefersReducedMotion || isTouch) return;
    const rect = e.currentTarget.getBoundingClientRect();
    pointerX.set((e.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handlePointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  const artworkSrc = KNOWN_ARTWORK_SLUGS.has(category.slug)
    ? `/categories/${category.slug}.svg`
    : '/categories/3d-games.svg';

  const count = typeof gameCount === 'number' ? gameCount : category.gameCount;

  return (
    <div
      style={prefersReducedMotion || isTouch ? undefined : { perspective: 950 }}
      className="h-full"
    >
      <motion.div
        style={
          prefersReducedMotion || isTouch
            ? undefined
            : { rotateX, rotateY, transformStyle: 'preserve-3d' }
        }
        whileHover={prefersReducedMotion ? undefined : { y: -5 }}
        transition={{ type: 'spring', stiffness: 280, damping: 24 }}
        className="h-full"
      >
        <Link
          href={`/category/${category.slug}`}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className="group flex flex-col justify-between h-full rounded-[1.5rem] bg-white border border-slate-200/90 hover:border-[#7DD3FC] shadow-[0_12px_30px_-16px_rgba(15,23,42,0.14),0_2px_6px_rgba(2,132,199,0.05)] hover:shadow-[0_22px_42px_-16px_rgba(2,132,199,0.25),0_4px_12px_rgba(15,23,42,0.08)] transition-all duration-300 overflow-hidden focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
        >
          {/* Miniature 3D Diorama Visual */}
          <div
            className={`relative overflow-hidden bg-[#F8FAFC] border-b border-slate-100 ${
              featured ? 'aspect-[16/9] sm:aspect-[16/8.5]' : 'aspect-[16/10]'
            }`}
          >
            <motion.img
              src={artworkSrc}
              alt={`${category.name} 3D category showcase`}
              loading="lazy"
              style={
                prefersReducedMotion || isTouch
                  ? undefined
                  : { x: artX, y: artY }
              }
              className="w-full h-full object-cover scale-[1.02] group-hover:scale-[1.07] transition-transform duration-300 will-change-transform"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-white/25 opacity-50 group-hover:opacity-100 transition-opacity duration-300"
            />
          </div>

          {/* Category Info & Explore Arrow */}
          <div className="p-4 sm:p-5 flex items-end justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3
                  className={`font-extrabold text-slate-900 group-hover:text-[#0284C7] transition-colors ${
                    featured ? 'text-lg sm:text-xl' : 'text-base'
                  }`}
                >
                  {category.name}
                </h3>
                {typeof count === 'number' && count > 0 && (
                  <span className="text-[11px] font-bold text-[#0369A1] bg-[#F0F9FF] border border-[#BAE6FD] px-2 py-0.5 rounded-lg tabular-nums">
                    {count} {count === 1 ? 'game' : 'games'}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-500 line-clamp-2 leading-relaxed">
                {category.description}
              </p>
            </div>

            <span
              aria-hidden="true"
              className="w-9 h-9 rounded-xl bg-[#F0F9FF] group-hover:bg-[#0284C7] text-[#0284C7] group-hover:text-white border border-[#BAE6FD] group-hover:border-[#0284C7] flex items-center justify-center shrink-0 transition-all duration-200"
            >
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </span>
          </div>
        </Link>
      </motion.div>
    </div>
  );
}
