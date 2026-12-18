'use client';

import type { GameRegistryEntry } from '@playgrid/shared-types';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import React, { useRef } from 'react';
import { GameCard } from './GameCard';

export function GameRail({
  title,
  subtitle,
  href,
  games,
}: {
  title: string;
  subtitle?: string;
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
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-3">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">{title}</h2>
            {href && (
              <Link
                href={href}
                className="text-xs font-bold text-[#0369A1] hover:text-[#0284C7] bg-[#F0F9FF] hover:bg-[#E0F2FE] border border-[#BAE6FD] px-3 py-1 rounded-xl transition-colors"
              >
                View all →
              </Link>
            )}
          </div>
          {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
        </div>

        <div className="hidden sm:flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollByAmount(-1)}
            aria-label={`Scroll ${title} left`}
            className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:text-[#0284C7] hover:border-[#7DD3FC] shadow-sm cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount(1)}
            aria-label={`Scroll ${title} right`}
            className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:text-[#0284C7] hover:border-[#7DD3FC] shadow-sm cursor-pointer"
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
