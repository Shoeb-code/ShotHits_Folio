'use client';

import type { GameRegistryEntry } from '@playgrid/shared-types';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import React, { useRef } from 'react';
import { GameCard } from './GameCard';

export function GameRail({
  title,
  href,
  games,
}: {
  title: string;
  href?: string;
  games: GameRegistryEntry[];
}) {
  const railRef = useRef<HTMLDivElement>(null);

  if (games.length === 0) return null;

  const scrollByAmount = (dir: -1 | 1) => {
    railRef.current?.scrollBy({ left: dir * 560, behavior: 'smooth' });
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">{title}</h2>
          {href && (
            <Link
              href={href}
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300 transition-colors"
            >
              View all →
            </Link>
          )}
        </div>
        <div className="hidden sm:flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scrollByAmount(-1)}
            aria-label={`Scroll ${title} left`}
            className="w-8 h-8 rounded-lg bg-[#121621] border border-white/10 flex items-center justify-center text-slate-300 hover:text-white hover:border-white/20 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount(1)}
            aria-label={`Scroll ${title} right`}
            className="w-8 h-8 rounded-lg bg-[#121621] border border-white/10 flex items-center justify-center text-slate-300 hover:text-white hover:border-white/20 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        ref={railRef}
        className="flex gap-4 overflow-x-auto no-scrollbar pb-2 scroll-smooth"
      >
        {games.map((game) => (
          <GameCard key={game.id} game={game} compact />
        ))}
      </div>
    </section>
  );
}
