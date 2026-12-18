'use client';

import type { GameRegistryEntry, LeaderboardEntry } from '@playgrid/shared-types';
import { Badge, Button, SurfaceCard } from '@playgrid/ui';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck, Trophy } from 'lucide-react';
import Link from 'next/link';
import React, { useState } from 'react';
import { apiFetch } from '@/lib/api-client';

export default function LeaderboardsPage() {
  const [period, setPeriod] = useState<'global' | 'weekly' | 'monthly'>('global');
  const [gameSlug, setGameSlug] = useState<string>('all');

  const gamesQuery = useQuery({
    queryKey: ['leaderboard-games'],
    queryFn: () => apiFetch<{ items: GameRegistryEntry[] }>('/api/games?limit=50'),
  });

  const lbQuery = useQuery({
    queryKey: ['leaderboards', period, gameSlug],
    queryFn: () => {
      const params = new URLSearchParams({ period, limit: '50' });
      if (gameSlug !== 'all') params.set('gameSlug', gameSlug);
      return apiFetch<{ entries: LeaderboardEntry[] }>(`/api/leaderboards?${params.toString()}`);
    },
  });

  const entries = lbQuery.data?.entries ?? [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-amber-400 text-xs font-semibold uppercase tracking-wider">
            <Trophy className="w-4 h-4" />
            Competitive Rankings
          </div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">Leaderboards</h1>
          <p className="text-sm text-slate-400">
            Verified scores recorded from authoritative Colyseus matches and tracked game sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['global', 'weekly', 'monthly'] as const).map((p) => (
            <Button
              key={p}
              variant={period === p ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setPeriod(p)}
              className="capitalize"
            >
              {p}
            </Button>
          ))}

          <select
            value={gameSlug}
            onChange={(e) => setGameSlug(e.target.value)}
            aria-label="Filter leaderboard by game"
            className="h-8 px-3 rounded-lg bg-[#121621] border border-white/10 text-xs text-slate-200"
          >
            <option value="all">All Games</option>
            {(gamesQuery.data?.items ?? []).map((g) => (
              <option key={g.id} value={g.slug}>
                {g.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <SurfaceCard className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#0D111A] text-xs uppercase text-slate-400 border-b border-white/[0.08]">
              <tr>
                <th className="py-3.5 px-5">Rank</th>
                <th className="py-3.5 px-5">Player</th>
                <th className="py-3.5 px-5">Game</th>
                <th className="py-3.5 px-5">Integrity</th>
                <th className="py-3.5 px-5">Date</th>
                <th className="py-3.5 px-5 text-right">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {entries.map((entry) => (
                <tr key={`${entry.rank}-${entry.userId}-${entry.achievedAt}`} className="hover:bg-white/[0.02]">
                  <td className="py-3.5 px-5 font-bold text-amber-300">#{entry.rank}</td>
                  <td className="py-3.5 px-5 font-semibold text-white">{entry.username}</td>
                  <td className="py-3.5 px-5 text-slate-300">
                    <Link href={`/games/${entry.gameSlug}`} className="hover:text-indigo-300">
                      {entry.gameTitle}
                    </Link>
                  </td>
                  <td className="py-3.5 px-5">
                    {entry.verified ? (
                      <Badge variant="emerald">
                        <ShieldCheck className="w-3 h-3" />
                        Verified
                      </Badge>
                    ) : (
                      <Badge>Standard</Badge>
                    )}
                  </td>
                  <td className="py-3.5 px-5 text-xs text-slate-400">
                    {new Date(entry.achievedAt).toLocaleDateString()}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono font-bold text-white">
                    {entry.score.toLocaleString()}
                  </td>
                </tr>
              ))}
              {entries.length === 0 && !lbQuery.isLoading && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No scores recorded for this timeframe yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </SurfaceCard>
    </div>
  );
}
