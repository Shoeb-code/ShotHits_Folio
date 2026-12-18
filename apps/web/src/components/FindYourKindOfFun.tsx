'use client';

import type { CategorySummary, GameRegistryEntry } from '@playgrid/shared-types';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import React from 'react';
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

function getGridSpanClass(slug: string, idx: number): { span: string; featured: boolean } {
  if (slug === 'racing') {
    return { span: 'col-span-2 sm:col-span-2 lg:col-span-6', featured: true };
  }
  if (slug === 'multiplayer') {
    return { span: 'col-span-2 sm:col-span-1 lg:col-span-6', featured: true };
  }
  if (slug === 'adventure') {
    return { span: 'col-span-2 sm:col-span-1 lg:col-span-5', featured: true };
  }
  if (slug === 'puzzle') {
    return { span: 'col-span-1 sm:col-span-1 lg:col-span-4', featured: false };
  }
  if (slug === '3d-games') {
    return { span: 'col-span-1 sm:col-span-1 lg:col-span-3', featured: false };
  }
  if (idx < 5) {
    return { span: 'col-span-1 sm:col-span-1 lg:col-span-4', featured: false };
  }
  return { span: 'col-span-1 sm:col-span-1 lg:col-span-4', featured: false };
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

  const ordered = [
    ...EDITORIAL_ORDER.map((slug) => categories.find((c) => c.slug === slug)).filter(
      (c): c is CategorySummary => Boolean(c)
    ),
    ...categories.filter((c) => !EDITORIAL_ORDER.includes(c.slug)),
  ];

  const getRealGameCount = (cat: CategorySummary): number | undefined => {
    const matching = games.filter((g) => g.categories.includes(cat.slug)).length;
    if (matching > 0) return matching;
    if (typeof cat.gameCount === 'number' && cat.gameCount > 0) return cat.gameCount;
    return undefined;
  };

  return (
    <motion.section
      id="categories"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.4 }}
      aria-labelledby="find-your-kind-of-fun-heading"
      className="py-14 sm:py-16 bg-[#F8FAFC] border-b border-slate-200/80 scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-9">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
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
              From thrilling adventures to relaxing puzzles, there&apos;s something waiting for every mood.
            </p>
          </div>

          <Link
            href="/games"
            className="text-sm font-bold text-[#0369A1] hover:text-[#0284C7] self-start sm:self-auto"
          >
            Browse all categories →
          </Link>
        </div>

        {/* Loading / Empty / Editorial Asymmetric 3D Grid */}
        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-12 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className={`${i < 2 ? 'col-span-2 lg:col-span-6' : 'col-span-1 lg:col-span-4'} h-64 rounded-[1.5rem] bg-white border border-slate-200 animate-pulse`}
              />
            ))}
          </div>
        ) : ordered.length === 0 ? (
          <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-600">No categories available yet.</p>
            <Link href="/games" className="text-sm font-bold text-[#0284C7] hover:underline">
              Explore all games →
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-12 gap-4 sm:gap-5">
            {ordered.map((cat, idx) => {
              const { span, featured } = getGridSpanClass(cat.slug, idx);
              return (
                <div key={cat.id} className={span}>
                  <CategoryCard
                    category={cat}
                    gameCount={getRealGameCount(cat)}
                    featured={featured}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </motion.section>
  );
}
