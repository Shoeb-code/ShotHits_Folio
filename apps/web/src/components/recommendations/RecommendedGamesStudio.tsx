'use client';

import type { GameRegistryEntry, GameSessionRecord } from '@playgrid/shared-types';
import { ArrowRight, Compass, Play, Sparkles, Users } from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import Link from 'next/link';
import React, { useEffect, useMemo, useState } from 'react';
import { GameThumbnailImage } from '@/components/GameThumbnailImage';
import { buildRecommendations } from './recommendation-logic';

export function RecommendedGamesStudio({
  games,
  favorites = [],
  recentSessions = [],
  excludeSlugs = [],
  loading = false,
  error = false,
}: {
  games: GameRegistryEntry[];
  favorites?: GameRegistryEntry[];
  recentSessions?: GameSessionRecord[];
  excludeSlugs?: string[];
  loading?: boolean;
  error?: boolean;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isTouch, setIsTouch] = useState(false);

  useEffect(() => {
    setIsTouch(window.matchMedia('(pointer: coarse)').matches);
  }, []);

  const recommendations = useMemo(
    () =>
      buildRecommendations({
        games,
        favorites,
        recentSessions,
        excludeSlugs,
        limit: 4,
      }),
    [games, favorites, recentSessions, excludeSlugs]
  );

  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);

  useEffect(() => {
    if (
      recommendations.length > 0 &&
      (!selectedSlug || !recommendations.some((r) => r.game.slug === selectedSlug))
    ) {
      setSelectedSlug(recommendations[0].game.slug);
    }
  }, [recommendations, selectedSlug]);

  const activeEntry =
    recommendations.find((r) => r.game.slug === selectedSlug) ?? recommendations[0];

  // Pointer 3D perspective & inner artwork parallax on the 60% stage
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const stageRotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-4, 4]), {
    stiffness: 210,
    damping: 22,
  });
  const stageRotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [3.5, -3.5]), {
    stiffness: 210,
    damping: 22,
  });
  const artShiftX = useSpring(useTransform(pointerX, [-0.5, 0.5], [10, -10]), {
    stiffness: 190,
    damping: 24,
  });
  const artShiftY = useSpring(useTransform(pointerY, [-0.5, 0.5], [8, -8]), {
    stiffness: 190,
    damping: 24,
  });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || isTouch) return;
    const rect = e.currentTarget.getBoundingClientRect();
    pointerX.set((e.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handlePointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  const tiltEnabled = !prefersReducedMotion && !isTouch;

  return (
    <section
      id="recommended-games"
      aria-labelledby="recommended-games-heading"
      className="py-16 sm:py-20 bg-white border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center px-3 py-1 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] text-[11px] font-extrabold uppercase tracking-widest text-[#0284C7]">
              PICKED FOR YOUR NEXT PLAY
            </div>

            <div className="flex items-center gap-3">
              <h2
                id="recommended-games-heading"
                className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight"
              >
                Recommended Games
              </h2>
              {/* Dimensional Monochromatic 3D Star Crystal Accent */}
              <svg viewBox="0 0 48 48" className="w-9 h-9 shrink-0" aria-hidden="true">
                <polygon points="24,5 29.5,17.5 43,19.2 33,28.5 35.6,42 24,35.4 12.4,42 15,28.5 5,19.2 18.5,17.5" fill="#0284C7" />
                <polygon points="24,5 29.5,17.5 43,19.2 33,28.5 35.6,42 24,35.4" fill="#0369A1" />
                <circle cx="24" cy="24" r="4.5" fill="#E0F2FE" />
              </svg>
            </div>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              A few games we think you&apos;ll love. Find your next favorite adventure.
            </p>
          </div>

          <Link
            href="/games"
            className="group inline-flex items-center gap-2 self-start sm:self-auto px-4 py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-[#F0F9FF] border border-slate-200 hover:border-[#7DD3FC] text-sm font-extrabold text-[#0369A1] hover:text-[#0284C7] shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
          >
            <span>See All</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
          </Link>
        </div>

        {/* Loading, Error & Empty States */}
        {loading ? (
          <div className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-[0.8fr_1.2fr] gap-8 items-center">
              <div className="h-64 rounded-3xl bg-[#F8FAFC] border border-slate-200 animate-pulse" />
              <div className="h-[360px] rounded-[2rem] bg-[#F0F9FF] border border-[#BAE6FD] animate-pulse" />
            </div>
            <div className="h-24 rounded-2xl bg-[#F8FAFC] border border-slate-200 animate-pulse" />
          </div>
        ) : error ? (
          <div className="rounded-[1.75rem] bg-[#F8FAFC] border border-slate-200 p-10 text-center space-y-2">
            <p className="font-bold text-slate-900">Unable to load recommendations right now</p>
            <Link href="/games" className="text-sm font-bold text-[#0284C7] hover:underline">
              Explore all games →
            </Link>
          </div>
        ) : !activeEntry ? (
          <div className="rounded-[1.75rem] bg-[#F8FAFC] border border-slate-200 p-10 text-center space-y-3">
            <Compass className="w-8 h-8 text-[#0284C7] mx-auto" />
            <p className="font-bold text-slate-900">No eligible recommendations found yet</p>
            <Link
              href="/games"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0284C7] text-white text-sm font-bold"
            >
              Browse Catalog
            </Link>
          </div>
        ) : (
          <div className="space-y-8">
            {/* =================================================================
                MAIN SPLIT EDITORIAL COMPOSITION: Left Details (40%) | Right 3D Stage (60%)
               ================================================================= */}
            <div className="grid grid-cols-1 lg:grid-cols-[0.8fr_1.2fr] gap-8 lg:gap-12 items-center">
              {/* Left Column: Recommendation Details (Second on Mobile) */}
              <div className="order-2 lg:order-1 min-w-0">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeEntry.game.id}
                    initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                    transition={{ duration: 0.22 }}
                    className="space-y-5"
                  >
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] text-xs font-extrabold text-[#0369A1]">
                      <Sparkles className="w-3.5 h-3.5 text-[#0284C7]" />
                      <span>
                        {activeEntry.isPersonalized ? 'Recommended for you · ' : ''}
                        {activeEntry.label}
                      </span>
                    </div>

                    <div className="space-y-3">
                      <h3 className="text-2xl sm:text-3xl lg:text-[2.25rem] font-black text-slate-900 tracking-tight leading-tight">
                        {activeEntry.game.title}
                      </h3>
                      <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-lg">
                        {activeEntry.game.shortDescription}
                      </p>
                    </div>

                    {/* Real Supported Category & Mode */}
                    <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
                      <span className="px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-slate-800 capitalize">
                        {activeEntry.game.primaryCategory.replace('-', ' ')}
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] text-[#0369A1]">
                        {(activeEntry.game.playerMode === 'multiplayer' ||
                          activeEntry.game.playerMode === 'both') && (
                          <Users className="w-3.5 h-3.5 text-[#0284C7]" />
                        )}
                        {activeEntry.game.playerMode === 'multiplayer'
                          ? 'Multiplayer'
                          : activeEntry.game.playerMode === 'both'
                            ? 'Solo & Multiplayer'
                            : 'Single Player'}
                      </span>
                      <span className="px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-slate-600 uppercase">
                        {activeEntry.game.gameType} · {activeEntry.game.engine}
                      </span>
                    </div>

                    {/* Primary & Secondary Actions */}
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <motion.div
                        whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                        whileTap={prefersReducedMotion ? undefined : { y: 1 }}
                      >
                        <Link
                          href={`/play/${activeEntry.game.slug}`}
                          className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-extrabold shadow-[0_6px_0_#0369A1,0_14px_26px_-8px_rgba(2,132,199,0.5)] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] focus-visible:ring-offset-2"
                        >
                          <Play className="w-4 h-4 fill-white" />
                          Play Now
                        </Link>
                      </motion.div>

                      <Link
                        href={`/games/${activeEntry.game.slug}`}
                        className="inline-flex items-center gap-2 h-12 px-5 rounded-xl bg-[#F8FAFC] hover:bg-[#F0F9FF] border border-slate-200 hover:border-[#7DD3FC] text-slate-800 hover:text-[#0284C7] text-sm font-bold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
                      >
                        <span>More Details</span>
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Right Column (~60%): Cinematic Interactive 3D Stage Frame (First on Mobile) */}
              <div
                onPointerMove={handlePointerMove}
                onPointerLeave={handlePointerLeave}
                style={tiltEnabled ? { perspective: 1200 } : undefined}
                className="order-1 lg:order-2 relative"
              >
                {/* Ambient Contact Shadow Pedestal */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-4 inset-x-10 h-10 rounded-[100%] bg-[#0284C7]/15 blur-xl"
                />

                <motion.div
                  style={
                    tiltEnabled
                      ? {
                          rotateX: stageRotateX,
                          rotateY: stageRotateY,
                          transformStyle: 'preserve-3d',
                        }
                      : undefined
                  }
                  className="group relative rounded-[2rem] p-2.5 sm:p-3 bg-[#F8FAFC] border border-[#BAE6FD] shadow-[0_28px_60px_-24px_rgba(2,132,199,0.28),0_8px_20px_-8px_rgba(15,23,42,0.08)]"
                >
                  <Link
                    href={`/games/${activeEntry.game.slug}`}
                    aria-label={`Open ${activeEntry.game.title}`}
                    className="block relative aspect-[16/10] sm:aspect-[16/9.8] rounded-[1.45rem] overflow-hidden bg-[#E0F2FE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
                  >
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeEntry.game.id}
                        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 1.04 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
                        transition={{ duration: 0.28, ease: 'easeOut' }}
                        className="w-full h-full"
                      >
                        <GameThumbnailImage
                          src={activeEntry.game.bannerImage || activeEntry.game.thumbnail}
                          slug={activeEntry.game.slug}
                          title={activeEntry.game.title}
                          primaryCategory={activeEntry.game.primaryCategory}
                          gameType={activeEntry.game.gameType}
                          alt={`${activeEntry.game.title} 3D game showcase`}
                          loading="lazy"
                          motionStyle={tiltEnabled ? { x: artShiftX, y: artShiftY } : undefined}
                          className="w-full h-full object-cover scale-[1.05] group-hover:scale-[1.09] transition-transform duration-500 will-change-transform"
                        />
                      </motion.div>
                    </AnimatePresence>

                    {/* Monochromatic Directional Lighting Sheen */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#0369A1]/15 via-transparent to-white/30 opacity-75 group-hover:opacity-100 transition-opacity duration-300"
                    />

                    {/* Subtle Spatial Engine Tag Inside Frame */}
                    <div className="pointer-events-none absolute bottom-3.5 left-3.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/92 backdrop-blur-sm border border-[#BAE6FD] shadow-sm text-[11px] font-extrabold text-[#0369A1]">
                      <span>{activeEntry.game.title}</span>
                      <span className="text-slate-300">·</span>
                      <span className="uppercase">{activeEntry.game.gameType}</span>
                    </div>
                  </Link>
                </motion.div>
              </div>
            </div>

            {/* =================================================================
                SECONDARY RECOMMENDATION RAIL: Editorial Selectable Rows
               ================================================================= */}
            <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200/90 p-2 sm:p-2.5">
              <div className="flex sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-0 sm:divide-x sm:divide-slate-200/80 overflow-x-auto sm:overflow-visible no-scrollbar snap-x snap-mandatory">
                {recommendations.map((item) => {
                  const isSelected = item.game.slug === activeEntry.game.slug;
                  return (
                    <div
                      key={item.game.id}
                      className={`relative w-[275px] shrink-0 snap-start sm:w-auto sm:shrink px-3 py-2.5 rounded-xl transition-colors duration-200 flex items-center gap-3 ${
                        isSelected
                          ? 'bg-white shadow-[0_6px_18px_-8px_rgba(2,132,199,0.22)] ring-1 ring-[#BAE6FD]'
                          : 'hover:bg-white/80'
                      }`}
                    >
                      {/* Active Left Indicator Accent */}
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="absolute left-1.5 top-3 bottom-3 w-[3px] rounded-full bg-[#0284C7]"
                        />
                      )}

                      <button
                        type="button"
                        onClick={() => setSelectedSlug(item.game.slug)}
                        aria-pressed={isSelected}
                        className="flex-1 min-w-0 flex items-center gap-3 text-left pl-1 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] rounded-lg"
                      >
                        <div className="w-14 h-12 rounded-xl overflow-hidden bg-[#E0F2FE] border border-slate-200/80 shrink-0">
                          <GameThumbnailImage
                            src={item.game.thumbnail}
                            slug={item.game.slug}
                            title={item.game.title}
                            primaryCategory={item.game.primaryCategory}
                            gameType={item.game.gameType}
                            alt={item.game.title}
                            loading="lazy"
                            compact
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#0284C7] capitalize truncate">
                            {item.game.primaryCategory.replace('-', ' ')}
                          </div>
                          <div
                            className={`text-sm font-extrabold truncate transition-colors ${
                              isSelected ? 'text-[#0284C7]' : 'text-slate-900'
                            }`}
                          >
                            {item.game.title}
                          </div>
                          <p className="text-xs text-slate-500 truncate">
                            {item.game.shortDescription}
                          </p>
                        </div>
                      </button>

                      <Link
                        href={`/play/${item.game.slug}`}
                        aria-label={`Play ${item.game.title}`}
                        title={`Play ${item.game.title}`}
                        className="w-9 h-9 rounded-xl bg-[#F0F9FF] hover:bg-[#0284C7] text-[#0284C7] hover:text-white border border-[#BAE6FD] hover:border-[#0284C7] flex items-center justify-center shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </Link>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
