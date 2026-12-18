'use client';

import type { GameRegistryEntry } from '@playgrid/shared-types';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameCard } from '@/components/GameCard';
import { TrendingStar3D } from '@/components/three/TrendingStar3D';

export function PopularRightNow({
  games,
  loading = false,
}: {
  games: GameRegistryEntry[];
  loading?: boolean;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const trackRef = useRef<HTMLDivElement>(null);

  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  // Mouse drag-to-scroll state
  const dragRef = useRef({
    active: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });

  const updateScrollButtons = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    const el = trackRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateScrollButtons);
    ro.observe(el);
    return () => ro.disconnect();
  }, [games.length, updateScrollButtons]);

  const scrollByCards = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(280, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: direction * step, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = trackRef.current;
    if (!el) return;
    dragRef.current = {
      active: true,
      startX: e.pageX - el.offsetLeft,
      scrollLeft: el.scrollLeft,
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || !trackRef.current) return;
    const x = e.pageX - trackRef.current.offsetLeft;
    const walk = x - dragRef.current.startX;
    if (Math.abs(walk) > 6) {
      dragRef.current.moved = true;
      e.preventDefault();
      trackRef.current.scrollLeft = dragRef.current.scrollLeft - walk;
    }
  };

  const handleMouseUpOrLeave = () => {
    dragRef.current.active = false;
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragRef.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      dragRef.current.moved = false;
    }
  };

  return (
    <motion.section
      initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.4 }}
      aria-labelledby="popular-right-now-heading"
      className="py-12 sm:py-14 bg-[#FFFFFF] border-b border-slate-200/70"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] text-[11px] font-extrabold uppercase tracking-widest text-[#0284C7]">
              TRENDING GAMES
            </div>

            <div className="flex items-center gap-2.5">
              <h2
                id="popular-right-now-heading"
                className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 tracking-tight"
              >
                Popular Right Now
              </h2>
              <TrendingStar3D />
            </div>

            <p className="text-sm sm:text-base text-slate-600">
              The games everyone&apos;s playing. Pick your next favorite.
            </p>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-auto">
            {games.length > 1 && (
              <div className="hidden sm:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollByCards(-1)}
                  disabled={!canPrev}
                  aria-label="Previous trending games"
                  className="w-10 h-10 rounded-xl bg-white border border-slate-200 hover:border-[#0284C7] hover:text-[#0284C7] text-slate-700 flex items-center justify-center shadow-sm disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollByCards(1)}
                  disabled={!canNext}
                  aria-label="Next trending games"
                  className="w-10 h-10 rounded-xl bg-white border border-slate-200 hover:border-[#0284C7] hover:text-[#0284C7] text-slate-700 flex items-center justify-center shadow-sm disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            )}

            <Link
              href="/games?sort=popular"
              className="group inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F0F9FF] hover:bg-[#E0F2FE] border border-[#BAE6FD] text-sm font-bold text-[#0369A1] transition-colors focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            >
              View All Games
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
          </div>
        </div>

        {/* Carousel / Showcase Track */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="aspect-[4/3] rounded-[1.5rem] bg-slate-100 border border-slate-200 animate-pulse"
              />
            ))}
          </div>
        ) : games.length === 0 ? (
          <div className="rounded-3xl bg-[#F8FAFC] border border-slate-200 p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-600">
              No trending games are published right now.
            </p>
            <Link
              href="/games"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0284C7] hover:underline"
            >
              Browse full catalog <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div
            ref={trackRef}
            onScroll={updateScrollButtons}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUpOrLeave}
            onMouseLeave={handleMouseUpOrLeave}
            onClickCapture={handleClickCapture}
            className="flex gap-5 overflow-x-auto no-scrollbar snap-x snap-mandatory py-3 -my-3 cursor-grab active:cursor-grabbing select-none"
          >
            {games.map((game) => (
              <div
                key={game.id}
                className="w-[82%] sm:w-[calc((100%-20px)/2.25)] md:w-[calc((100%-40px)/2.8)] lg:w-[calc((100%-60px)/4)] shrink-0 snap-start"
              >
                <GameCard game={game} variant="showcase" />
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.section>
  );
}
