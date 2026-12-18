'use client';

import type { CategorySummary, GameRegistryEntry, LeaderboardEntry } from '@playgrid/shared-types';
import { Badge, Button, SurfaceCard } from '@playgrid/ui';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowRight, Box, Flame, Play, ShieldCheck, Sparkles, Trophy, Users } from 'lucide-react';
import Link from 'next/link';
import React, { useState } from 'react';
import { GameCard } from '@/components/GameCard';
import { GameRail } from '@/components/GameRail';
import { apiFetch, type ProfilePayload } from '@/lib/api-client';
import { useAuthStore } from '@/store/useAuthStore';

export function HomeClient({
  games,
  categories,
  leaderboard,
}: {
  games: GameRegistryEntry[];
  categories: CategorySummary[];
  leaderboard: LeaderboardEntry[];
}) {
  const featured = games.filter((g) => g.featured);
  const [heroIdx, setHeroIdx] = useState(0);
  const heroGame = featured[heroIdx] ?? games[0];
  const { user, token } = useAuthStore();

  const profileQuery = useQuery({
    queryKey: ['home-recent', user?.id],
    queryFn: () => apiFetch<ProfilePayload>('/api/profile', { token }),
    enabled: Boolean(user && token),
  });

  const recentlyPlayedGames: GameRegistryEntry[] = (profileQuery.data?.recentSessions ?? [])
    .map((s) => games.find((g) => g.slug === s.gameSlug))
    .filter((g): g is GameRegistryEntry => Boolean(g))
    .filter((g, i, arr) => arr.findIndex((x) => x.slug === g.slug) === i);

  const trending = games.filter((g) => g.trending);
  const multiplayer = games.filter((g) => g.playerMode === 'multiplayer' || g.playerMode === 'both');
  const singleplayer = games.filter((g) => g.playerMode === 'singleplayer' || g.playerMode === 'both');
  const recentlyAdded = [...games].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const games3d = games.filter((g) => g.gameType === '3d');
  const racing = games.filter((g) => g.categories.includes('racing'));
  const shooting = games.filter((g) => g.categories.includes('shooting'));
  const adventure = games.filter((g) => g.categories.includes('adventure'));
  const casual = games.filter((g) => g.categories.includes('casual-games'));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-12">
      {/* Category Pill Strip */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <Link
          href="/games"
          className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-indigo-500/15 text-indigo-300 border border-indigo-400/30 shrink-0"
        >
          All Games
        </Link>
        {categories.map((cat) => (
          <Link
            key={cat.id}
            href={`/category/${cat.slug}`}
            className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#121621] text-slate-300 hover:text-white border border-white/[0.08] hover:border-white/20 transition-colors shrink-0"
          >
            {cat.name}
          </Link>
        ))}
      </div>

      {/* Featured Hero Showcase */}
      {heroGame && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <motion.div
            key={heroGame.slug}
            initial={{ opacity: 0.7, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="lg:col-span-8 relative rounded-3xl overflow-hidden border border-white/10 bg-[#121621] min-h-[340px] sm:min-h-[410px] flex flex-col justify-end"
          >
            <img
              src={heroGame.bannerImage ?? heroGame.thumbnail}
              alt={heroGame.title}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A0D14] via-[#0A0D14]/65 to-transparent" />
            <div className="relative p-6 sm:p-8 space-y-4 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="amber">
                  <Sparkles className="w-3 h-3" />
                  Featured Title
                </Badge>
                <Badge variant="accent">
                  <Box className="w-3 h-3" />
                  {heroGame.engine.toUpperCase()} · {heroGame.gameType.toUpperCase()}
                </Badge>
                {heroGame.playerMode !== 'singleplayer' && (
                  <Badge variant="emerald">
                    <Users className="w-3 h-3" />
                    Real-Time Multiplayer
                  </Badge>
                )}
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                {heroGame.title}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                {heroGame.shortDescription}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link href={`/play/${heroGame.slug}`}>
                  <Button size="lg">
                    <Play className="w-4 h-4 fill-white" />
                    Play Now
                  </Button>
                </Link>
                <Link href={`/games/${heroGame.slug}`}>
                  <Button variant="secondary" size="lg">
                    Game Details
                  </Button>
                </Link>
              </div>
            </div>
          </motion.div>

          {/* Featured Switcher Stack */}
          <div className="lg:col-span-4 flex flex-col justify-between gap-3">
            {featured.slice(0, 3).map((item, idx) => {
              const active = item.slug === heroGame.slug;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setHeroIdx(idx)}
                  className={`flex items-center gap-3.5 p-3 rounded-2xl border text-left transition-all cursor-pointer flex-1 ${
                    active
                      ? 'bg-[#181E2C] border-indigo-400/50 shadow-lg shadow-indigo-950/30'
                      : 'bg-[#121621] border-white/[0.08] hover:border-white/20'
                  }`}
                >
                  <img
                    src={item.thumbnail}
                    alt={item.title}
                    className="w-24 h-16 rounded-xl object-cover shrink-0 bg-[#0D111A]"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-sm font-semibold text-white truncate">{item.title}</div>
                    <div className="text-xs text-slate-400 line-clamp-1">{item.shortDescription}</div>
                    <div className="flex items-center gap-2 text-[11px] text-indigo-300">
                      <span className="uppercase">{item.gameType}</span>
                      <span>·</span>
                      <span>{item.playCount.toLocaleString()} plays</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Recently Played for Logged-in Users */}
      {user && recentlyPlayedGames.length > 0 && (
        <GameRail title="Jump Back In (Recently Played)" href="/profile" games={recentlyPlayedGames} />
      )}

      {/* Trending & Featured Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-400" />
            <h2 className="text-xl font-bold text-white">Trending Now</h2>
          </div>
          <Link href="/games?sort=popular" className="text-xs font-medium text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1">
            Explore catalog <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {trending.slice(0, 4).map((g) => (
            <GameCard key={g.id} game={g} />
          ))}
        </div>
      </section>

      {/* Collections */}
      <GameRail title="Popular Multiplayer Games" href="/category/multiplayer" games={multiplayer} />
      <GameRail title="Popular Single-Player Games" href="/games?playerMode=singleplayer" games={singleplayer} />
      <GameRail title="3D Babylon.js Collection" href="/category/3d-games" games={games3d} />
      <GameRail title="Recently Added" href="/games?sort=recent" games={recentlyAdded} />
      <GameRail title="Racing Collection" href="/category/racing" games={racing} />
      <GameRail title="Shooting & Arena" href="/category/shooting" games={shooting} />
      <GameRail title="Adventure & Action" href="/category/adventure" games={adventure} />
      <GameRail title="Casual & Instant HTML5" href="/category/casual-games" games={casual} />

      {/* Global Leaderboard Preview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <SurfaceCard className="lg:col-span-8 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Trophy className="w-5 h-5 text-amber-400" />
              <h2 className="text-lg font-bold text-white">Global Leaderboard Preview</h2>
            </div>
            <Link href="/leaderboards" className="text-xs font-medium text-indigo-400 hover:text-indigo-300">
              Full rankings →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-400 border-b border-white/[0.08]">
                <tr>
                  <th className="py-2.5 pr-4">Rank</th>
                  <th className="py-2.5 pr-4">Player</th>
                  <th className="py-2.5 pr-4">Game</th>
                  <th className="py-2.5 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {leaderboard.slice(0, 5).map((entry) => (
                  <tr key={`${entry.rank}-${entry.userId}-${entry.gameId}`} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4 font-semibold text-amber-300">#{entry.rank}</td>
                    <td className="py-3 pr-4 text-white font-medium flex items-center gap-2">
                      {entry.username}
                      {entry.verified && (
                        <span title="Server-verified score"><ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /></span>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-slate-400">
                      <Link href={`/games/${entry.gameSlug}`} className="hover:text-indigo-300">
                        {entry.gameTitle}
                      </Link>
                    </td>
                    <td className="py-3 text-right font-mono font-semibold text-white">
                      {entry.score.toLocaleString()}
                    </td>
                  </tr>
                ))}
                {leaderboard.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      Start playing any title to set the first verified score.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </SurfaceCard>

        <SurfaceCard className="lg:col-span-4 p-6 space-y-4 bg-gradient-to-br from-[#141A29] to-[#101420]">
          <Badge variant="emerald">Authoritative Multiplayer</Badge>
          <h3 className="text-xl font-bold text-white">Play With Friends in Private Rooms</h3>
          <p className="text-sm text-slate-400 leading-relaxed">
            Spin up a private 6-character room code in Strike Sector Arena or jump straight into live Colyseus matchmaking with zero downloads.
          </p>
          <div className="flex flex-col gap-2.5 pt-2">
            <Link href="/games/strike-sector-arena">
              <Button className="w-full">Open Arena Lobby</Button>
            </Link>
            <Link href="/games">
              <Button variant="secondary" className="w-full">Browse Full Catalog</Button>
            </Link>
          </div>
        </SurfaceCard>
      </section>
    </div>
  );
}
