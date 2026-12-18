'use client';

import type { GameRegistryEntry } from '@playgrid/shared-types';
import { Badge } from '@playgrid/ui';
import { Box, Play, Star, Users } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import React from 'react';

export function GameCard({ game, compact = false }: { game: GameRegistryEntry; compact?: boolean }) {
  const isMultiplayer = game.playerMode === 'multiplayer' || game.playerMode === 'both';

  return (
    <motion.div
      whileHover={{ y: -6, scale: 1.01 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      className={compact ? 'w-[245px] sm:w-[265px] shrink-0' : 'w-full'}
    >
      <Link
        href={`/games/${game.slug}`}
        className="group block rounded-3xl overflow-hidden bg-white border border-[#E7E1FA] hover:border-violet-300 shadow-[0_10px_28px_-14px_rgba(109,40,217,0.18)] hover:shadow-[0_18px_36px_-14px_rgba(109,40,217,0.28)] transition-all"
      >
        <div className="relative aspect-video overflow-hidden bg-violet-50">
          <img
            src={game.thumbnail}
            alt={game.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />

          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
            {game.gameType === '3d' && (
              <Badge variant="sky" className="shadow-sm">
                <Box className="w-3 h-3" />
                3D
              </Badge>
            )}
            {isMultiplayer && (
              <Badge variant="emerald" className="shadow-sm">
                <Users className="w-3 h-3" />
                Multiplayer
              </Badge>
            )}
          </div>

          <div className="absolute top-2.5 right-2.5 flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/90 backdrop-blur-sm text-[11px] font-bold text-amber-600 border border-amber-200 shadow-sm">
            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
            {game.rating.toFixed(1)}
          </div>

          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-violet-950/20">
            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-violet-700 text-xs font-bold shadow-lg">
              <Play className="w-3.5 h-3.5 fill-violet-600" />
              Play Now
            </span>
          </div>
        </div>

        <div className="p-4 space-y-1.5">
          <h3 className="font-bold text-[15px] text-[#1E1B4B] truncate group-hover:text-violet-700 transition-colors">
            {game.title}
          </h3>
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span className="capitalize">{game.primaryCategory.replace('-', ' ')}</span>
            <span className="px-2 py-0.5 rounded-full bg-[#F5F2FF] text-violet-700">
              {isMultiplayer ? 'With Friends' : 'Solo Fun'}
            </span>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
