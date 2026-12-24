'use client';

import { ArrowRight, Play, Sparkles, Users } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import React from 'react';
import { GameThumbnailImage } from '@/components/GameThumbnailImage';
import type { DiscoveryPortalEntry } from './discovery-logic';

export function PortalInformationPanel({
  entry,
  portalNumber,
  totalPortals,
  variant = 'overlay',
}: {
  entry: DiscoveryPortalEntry;
  portalNumber: number;
  totalPortals: number;
  variant?: 'overlay' | 'stacked';
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const { game, discoveryBadge } = entry;
  const isMultiplayer = game.playerMode === 'multiplayer' || game.playerMode === 'both';

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={game.id}
        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
        transition={{ duration: 0.2 }}
        className={`rounded-[1.5rem] bg-white/95 backdrop-blur-md border border-[#BAE6FD] shadow-[0_22px_48px_-16px_rgba(2,132,199,0.24),0_4px_12px_rgba(15,23,42,0.06)] overflow-hidden ${
          variant === 'overlay' ? 'w-full max-w-[410px]' : 'w-full'
        }`}
      >
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row lg:flex-row gap-4 items-stretch">
          {/* Game Preview Window */}
          <Link
            href={`/games/${game.slug}`}
            className="relative w-full sm:w-32 lg:w-32 aspect-[16/10] sm:aspect-square rounded-2xl overflow-hidden bg-[#F0F9FF] border border-slate-200/80 shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
          >
            <GameThumbnailImage
              src={game.thumbnail}
              slug={game.slug}
              title={game.title}
              primaryCategory={game.primaryCategory}
              gameType={game.gameType}
              alt={game.title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          </Link>

          {/* Spatial Game Details */}
          <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#E0F2FE] border border-[#BAE6FD] text-[10px] font-extrabold uppercase tracking-wider text-[#0369A1]">
                  <Sparkles className="w-3 h-3 text-[#0284C7]" />
                  {discoveryBadge}
                </span>
                <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                  Portal {portalNumber} / {totalPortals}
                </span>
              </div>

              <h3 className="text-lg font-black text-slate-900 truncate tracking-tight">
                {game.title}
              </h3>

              <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                {game.shortDescription}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 capitalize">
                <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-slate-700">
                  {game.primaryCategory.replace('-', ' ')}
                </span>
                {isMultiplayer && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F0F9FF] border border-[#BAE6FD] text-[#0369A1]">
                    <Users className="w-3 h-3" />
                    Online
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <Link
                  href={`/games/${game.slug}`}
                  className="text-xs font-bold text-[#0369A1] hover:text-[#0284C7] px-2 py-1.5 rounded-lg hover:bg-[#F0F9FF] transition-colors"
                >
                  Details
                </Link>
                <Link
                  href={`/play/${game.slug}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-extrabold shadow-[0_4px_0_#0369A1,0_8px_16px_-4px_rgba(2,132,199,0.45)] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  Play Now
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
