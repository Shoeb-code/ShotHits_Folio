'use client';

import type { GameRegistryEntry } from '@playgrid/shared-types';
import { Badge } from '@playgrid/ui';
import { motion } from 'framer-motion';
import { Box, Play, Star, Users } from 'lucide-react';
import Link from 'next/link';
import React from 'react';

export function GameCard({ game, compact = false }: { game: GameRegistryEntry; compact?: boolean }) {
  const isMultiplayer = game.playerMode === 'multiplayer' || game.playerMode === 'both';

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className={compact ? 'w-[260px] shrink-0' : 'w-full'}
    >
      <Link
        href={`/games/${game.slug}`}
        className="group block rounded-2xl overflow-hidden bg-[#121621] border border-white/[0.08] hover:border-indigo-400/40 transition-colors shadow-lg shadow-black/25"
      >
        <div className="relative aspect-video overflow-hidden bg-[#0D111A]">
          <img
            src={game.thumbnail}
            alt={game.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0D14]/90 via-transparent to-transparent opacity-80" />

          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
            {game.gameType === '3d' && (
              <Badge variant="accent">
                <Box className="w-3 h-3" />
                3D
              </Badge>
            )}
            {isMultiplayer && (
              <Badge variant="emerald">
                <Users className="w-3 h-3" />
                MP
              </Badge>
            )}
          </div>

          <div className="absolute top-2.5 right-2.5 flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-sm text-[11px] font-medium text-amber-300 border border-white/10">
            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
            {game.rating.toFixed(1)}
          </div>

          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-black/30">
            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-500 text-white text-xs font-semibold shadow-lg">
              <Play className="w-3.5 h-3.5 fill-white" />
              Play Now
            </span>
          </div>
        </div>

        <div className="p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-sm text-white truncate group-hover:text-indigo-300 transition-colors">
              {game.title}
            </h3>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="capitalize">{game.primaryCategory.replace('-', ' ')}</span>
            <span>{isMultiplayer ? 'Multiplayer' : 'Single Player'}</span>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
