'use client';

import type { CategorySummary, GameRegistryEntry } from '@playgrid/shared-types';
import { ArrowRight, Compass, Play } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import React, { useEffect, useRef, useState } from 'react';

const RelaxationSceneCanvas = dynamic(
  () => import('@/components/three/RelaxationSceneCanvas'),
  { ssr: false }
);

const RELAX_CATEGORY_SLUGS = ['puzzle', 'casual-games', 'arcade', 'simulation'];

export function NeedALittleBreak({
  games,
  categories,
  loading = false,
}: {
  games: GameRegistryEntry[];
  categories: CategorySummary[];
  loading?: boolean;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const sceneRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [webglOk, setWebglOk] = useState(true);

  useEffect(() => {
    const checkSize = () => setIsMobile(window.innerWidth < 768);
    checkSize();
    window.addEventListener('resize', checkSize);

    try {
      const c = document.createElement('canvas');
      setWebglOk(Boolean(c.getContext('webgl2') || c.getContext('webgl')));
    } catch {
      setWebglOk(false);
    }

    if (sceneRef.current) {
      const obs = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) setInView(true);
        },
        { rootMargin: '140px' }
      );
      obs.observe(sceneRef.current);
      return () => {
        window.removeEventListener('resize', checkSize);
        obs.disconnect();
      };
    }
    return () => window.removeEventListener('resize', checkSize);
  }, []);

  const relaxCategories = RELAX_CATEGORY_SLUGS.map((slug) =>
    categories.find((c) => c.slug === slug)
  ).filter((c): c is CategorySummary => Boolean(c));

  const getRealGameCount = (cat: CategorySummary): number | undefined => {
    const matching = games.filter((g) => g.categories.includes(cat.slug)).length;
    if (matching > 0) return matching;
    if (typeof cat.gameCount === 'number' && cat.gameCount > 0) return cat.gameCount;
    return undefined;
  };

  return (
    <motion.section
      id="relax-and-play"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.4 }}
      aria-labelledby="need-a-break-heading"
      className="py-14 sm:py-16 bg-[#F8FAFC] border-b border-slate-200/80 scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
        {/* Main Editorial Two-Part Composition */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Cozy 3D Environment (Above on Mobile/Tablet, Right on Desktop) */}
          <div className="lg:col-span-6 order-1 lg:order-2">
            <div
              ref={sceneRef}
              className="relative h-[320px] sm:h-[400px] lg:h-[460px] rounded-[2rem] bg-[#FFFFFF] border border-slate-200/90 overflow-hidden shadow-[0_18px_42px_-20px_rgba(2,132,199,0.2)]"
            >
              {inView && webglOk ? (
                <RelaxationSceneCanvas
                  reducedMotion={prefersReducedMotion}
                  isMobile={isMobile}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-6">
                  <img
                    src="/relax/cozy-lounge.svg"
                    alt="Cozy 3D miniature gaming lounge"
                    className="w-full max-w-md h-auto object-contain"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Left Column: Heading, CTA & Real Relaxing Categories */}
          <div className="lg:col-span-6 order-2 lg:order-1 space-y-7">
            <div className="space-y-3">
              <div className="inline-flex items-center px-3 py-1 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] text-[11px] font-extrabold uppercase tracking-widest text-[#0284C7]">
                YOUR MOMENT TO UNWIND
              </div>

              <div className="flex items-center gap-3">
                <h2
                  id="need-a-break-heading"
                  className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight"
                >
                  Need a Little Break?
                </h2>
                {/* Sleek 3D-shaded monochromatic coffee cup accent */}
                <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0" aria-hidden="true">
                  <path d="M12 18 H32 V29 C32 34.5 27.5 39 22 39 C16.5 39 12 34.5 12 29 Z" fill="#0284C7" />
                  <path d="M22 18 H32 V29 C32 34.5 27.5 39 22 39 Z" fill="#0369A1" />
                  <path d="M32 21 H36 C38.5 21 39.5 23 39.5 25 C39.5 27 38.5 29 36 29 H32" stroke="#38BDF8" strokeWidth="3" fill="none" />
                  <ellipse cx="22" cy="18" rx="10" ry="3" fill="#E0F2FE" />
                  <path d="M18 12 C18 9 20 8 20 6 M25 12 C25 9 27 8 27 6" stroke="#7DD3FC" strokeWidth="2.5" strokeLinecap="round" />
                </svg>
              </div>

              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                Slow down, play something simple, and enjoy a little moment just for yourself.
              </p>

              <div className="pt-1">
                <Link
                  href="/games?category=casual-games"
                  className="inline-flex items-center justify-center gap-2.5 h-12 px-6 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold shadow-[0_5px_0_#0369A1,0_10px_20px_-6px_rgba(2,132,199,0.35)] active:translate-y-[1px] transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                >
                  <Compass className="w-4 h-4" />
                  Explore Relaxing Games
                </Link>
              </div>
            </div>

            {/* Real Relaxing Categories Grid */}
            {relaxCategories.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {relaxCategories.map((cat) => {
                  const count = getRealGameCount(cat);
                  return (
                    <motion.div
                      key={cat.id}
                      whileHover={prefersReducedMotion ? undefined : { y: -3 }}
                      transition={{ type: 'spring', stiffness: 280, damping: 24 }}
                    >
                      <Link
                        href={`/category/${cat.slug}`}
                        className="group flex items-center gap-3.5 p-3 rounded-2xl bg-white border border-slate-200 hover:border-[#7DD3FC] shadow-[0_8px_22px_-14px_rgba(15,23,42,0.12)] transition-all"
                      >
                        <img
                          src={`/categories/${cat.slug}.svg`}
                          alt={`${cat.name} category 3D visual`}
                          loading="lazy"
                          className="w-16 h-14 rounded-xl object-cover bg-[#F8FAFC] border border-slate-100 shrink-0 group-hover:scale-105 transition-transform duration-200"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-sm text-slate-900 group-hover:text-[#0284C7] truncate transition-colors">
                              {cat.name}
                            </span>
                            {typeof count === 'number' && count > 0 && (
                              <span className="text-[10px] font-bold text-[#0369A1] bg-[#F0F9FF] border border-[#BAE6FD] px-1.5 py-0.5 rounded-md tabular-nums shrink-0">
                                {count}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                            {cat.description}
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0284C7] group-hover:translate-x-0.5 transition-all shrink-0" />
                      </Link>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* =================================================================
            SUBSECTION: Curated Relaxing Games Showcase
           ================================================================= */}
        <div className="space-y-5 pt-4 border-t border-slate-200/80">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Easygoing Picks for a Short Break
              </h3>
              <p className="text-sm text-slate-500 mt-0.5">
                Pick up puzzle, casual, and simple arcade games right in your browser.
              </p>
            </div>
            <Link
              href="/category/puzzle"
              className="text-sm font-bold text-[#0369A1] hover:text-[#0284C7] self-start sm:self-auto"
            >
              Browse Puzzles &amp; Casual →
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-64 rounded-[1.5rem] bg-white border border-slate-200 animate-pulse"
                />
              ))}
            </div>
          ) : games.length === 0 ? (
            <div className="rounded-3xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
              No relaxing games are published right now.{' '}
              <Link href="/games" className="text-[#0284C7] font-bold underline">
                Browse all games
              </Link>
              .
            </div>
          ) : (
            <div className="flex gap-5 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory">
              {games.slice(0, 4).map((game) => (
                <motion.article
                  key={game.id}
                  whileHover={prefersReducedMotion ? undefined : { y: -5 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                  className="group relative w-[84%] sm:w-[calc((100%-20px)/2)] lg:w-[calc((100%-60px)/4)] shrink-0 snap-start rounded-[1.5rem] bg-white border border-slate-200/90 hover:border-[#7DD3FC] shadow-[0_12px_30px_-16px_rgba(15,23,42,0.14)] hover:shadow-[0_20px_40px_-16px_rgba(2,132,199,0.22)] overflow-hidden flex flex-col justify-between transition-all"
                >
                  <Link
                    href={`/games/${game.slug}`}
                    aria-label={`Open ${game.title}`}
                    className="absolute inset-0 z-10 rounded-[1.5rem] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                  />

                  <div className="relative aspect-[16/10] bg-[#F0F9FF] overflow-hidden">
                    <img
                      src={game.thumbnail}
                      alt={game.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.06] transition-transform duration-300"
                    />
                    <Link
                      href={`/play/${game.slug}`}
                      className="absolute bottom-3 right-3 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold shadow-[0_4px_0_#0369A1] opacity-100 sm:opacity-0 sm:translate-y-1.5 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 sm:group-focus-within:opacity-100 sm:group-focus-within:translate-y-0 transition-all duration-200"
                    >
                      <Play className="w-3.5 h-3.5 fill-white" />
                      Play Now
                    </Link>
                  </div>

                  <div className="p-4 sm:p-5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-extrabold text-base text-slate-900 group-hover:text-[#0284C7] truncate transition-colors">
                        {game.title}
                      </h4>
                      <span className="text-[11px] font-bold text-[#0369A1] bg-[#F0F9FF] border border-[#BAE6FD] px-2 py-0.5 rounded-lg capitalize shrink-0">
                        {game.primaryCategory.replace('-', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {game.shortDescription}
                    </p>
                  </div>
                </motion.article>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.section>
  );
}
