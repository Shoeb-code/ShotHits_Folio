'use client';

import type { CategorySummary, GameRegistryEntry, LeaderboardEntry } from '@playgrid/shared-types';
import { Badge, Button, Input, SurfaceCard } from '@playgrid/ui';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Compass,
  Play,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { CategoryIcon3D } from '@/components/CategoryIcon3D';
import { GameCard } from '@/components/GameCard';
import { GameRail } from '@/components/GameRail';
import { GameSearch } from '@/components/GameSearch';
import { MascotFallbackSvg } from '@/components/three/MascotFallbackSvg';
import { PlayfulMascot } from '@/components/three/PlayfulMascot';
import { apiFetch, type ProfilePayload } from '@/lib/api-client';
import { useAuthStore } from '@/store/useAuthStore';

const HeroPlaygroundCanvas = dynamic(
  () => import('@/components/three/HeroPlaygroundCanvas'),
  { ssr: false }
);

const EXPLORE_CATEGORY_ORDER = [
  'racing',
  'adventure',
  'puzzle',
  'sports',
  'shooting',
  'arcade',
  'simulation',
  'multiplayer',
  'casual-games',
  '3d-games',
];

export function HomeClient({
  games,
  categories,
  leaderboard,
}: {
  games: GameRegistryEntry[];
  categories: CategorySummary[];
  leaderboard: LeaderboardEntry[];
}) {
  const router = useRouter();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const { user, token } = useAuthStore();

  const [isMobile, setIsMobile] = useState(false);
  const [webglSupported, setWebglSupported] = useState(true);
  const [heroReady, setHeroReady] = useState(false);
  const [roomCode, setRoomCode] = useState('');
  const [roomErr, setRoomErr] = useState('');

  useEffect(() => {
    const checkResponsive = () => setIsMobile(window.innerWidth < 768);
    checkResponsive();
    window.addEventListener('resize', checkResponsive);

    try {
      const testCanvas = document.createElement('canvas');
      const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
      setWebglSupported(Boolean(gl));
    } catch {
      setWebglSupported(false);
    }

    setHeroReady(true);
    return () => window.removeEventListener('resize', checkResponsive);
  }, []);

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
  const popularRightNow = (trending.length > 0 ? trending : games).slice(0, 8);
  const multiplayerGames = games.filter((g) => g.playerMode === 'multiplayer' || g.playerMode === 'both');
  const relaxGames = games.filter(
    (g) =>
      g.categories.includes('puzzle') ||
      g.categories.includes('casual-games') ||
      g.categories.includes('arcade')
  );
  const recentlyAdded = [...games].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const recommendedGames = [...games].sort((a, b) => b.rating - a.rating);
  const discoveredGames = [...games].sort((a, b) => a.playCount - b.playCount);
  const adventures3D = games.filter((g) => g.gameType === '3d');

  const orderedCategories = EXPLORE_CATEGORY_ORDER.map((slug) =>
    categories.find((c) => c.slug === slug)
  ).filter((c): c is CategorySummary => Boolean(c));

  const quickPlayTarget = games.find((g) => g.slug === 'stratos-runner-3d') ?? games[0];

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = roomCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(clean)) {
      setRoomErr('Please enter a 6-character room code (example: A7K9P2).');
      return;
    }
    setRoomErr('');
    router.push(`/play/strike-sector-arena?mode=private_join&roomCode=${clean}`);
  };

  return (
    <div className="space-y-20 pb-10 overflow-x-hidden">
      {/* =====================================================================
          1. HERO SECTION — Realistic Monochromatic 3D Playground
         ===================================================================== */}
      <section className="relative pt-10 pb-14 sm:pt-14 sm:pb-20 bg-[#F8FAFC] border-b border-slate-200/80 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* Left Content Column */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-6 space-y-6 z-10"
          >
            <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-black text-slate-900 tracking-tight leading-[1.08]">
              Take a Break.{' '}
              <span className="text-[#0284C7]">Find Your Fun.</span>
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-lg">
              Explore fun games, discover new adventures and enjoy a little time for yourself. Play instantly, anytime, anywhere.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <motion.div
                whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                whileTap={prefersReducedMotion ? undefined : { y: 2 }}
              >
                <Link
                  href="/games"
                  className="inline-flex items-center justify-center gap-2.5 h-12 px-7 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-base font-bold shadow-[0_5px_0_#0369A1,0_12px_24px_-6px_rgba(2,132,199,0.38)] active:shadow-[0_2px_0_#0369A1,0_6px_12px_-4px_rgba(2,132,199,0.32)] transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7] focus:ring-offset-2 focus:ring-offset-[#F8FAFC]"
                >
                  <Compass className="w-5 h-5" />
                  Explore Games
                </Link>
              </motion.div>

              {quickPlayTarget && (
                <motion.div
                  whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                  whileTap={prefersReducedMotion ? undefined : { y: 2 }}
                >
                  <Link
                    href={`/play/${quickPlayTarget.slug}`}
                    className="inline-flex items-center justify-center gap-2.5 h-12 px-7 rounded-2xl bg-white hover:bg-[#F0F9FF] text-slate-900 text-base font-bold border border-slate-300 shadow-[0_5px_0_#CBD5E1,0_10px_20px_-6px_rgba(15,23,42,0.08)] active:shadow-[0_2px_0_#CBD5E1] transition-all focus:outline-none focus:ring-2 focus:ring-[#0284C7] focus:ring-offset-2 focus:ring-offset-[#F8FAFC]"
                  >
                    <Play className="w-4 h-4 fill-[#0284C7] text-[#0284C7]" />
                    Play Something Fun
                  </Link>
                </motion.div>
              )}
            </div>

            {/* Prominent Minimal Monochromatic Search Bar */}
            <div className="pt-2 max-w-lg">
              <GameSearch
                categories={categories}
                placeholder="What do you feel like playing?"
                variant="hero"
              />
            </div>
          </motion.div>

          {/* Right Column: High-Quality Monochromatic 3D Mascot & Studio Props */}
          <div className="lg:col-span-6 relative h-[340px] sm:h-[430px] lg:h-[490px] flex items-center justify-center">
            <div
              aria-hidden="true"
              className="absolute inset-x-6 inset-y-4 rounded-[2.25rem] bg-[#F1F5F9] border border-slate-200/80"
            />
            <div className="relative w-full h-full">
              {heroReady && webglSupported ? (
                <HeroPlaygroundCanvas reducedMotion={prefersReducedMotion} isMobile={isMobile} />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <div className="w-56 h-64">
                    <MascotFallbackSvg variant="blue" pointDirection="left" />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-20">
        {/* Recently Played for Logged-in Users */}
        {user && recentlyPlayedGames.length > 0 && (
          <GameRail
            title="Jump Back In"
            subtitle="Pick up right where you left off."
            href="/profile"
            games={recentlyPlayedGames}
          />
        )}

        {/* ===================================================================
            2. TRENDING GAMES — Popular Right Now
           =================================================================== */}
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.4 }}
          className="space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <Badge variant="amber">Trending</Badge>
              <h2 className="text-2xl sm:text-3xl font-black text-[#1E1B4B] tracking-tight">
                Popular Right Now
              </h2>
              <p className="text-sm text-slate-500">Games everyone is enjoying.</p>
            </div>
            <Link
              href="/games?sort=popular"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-violet-700 hover:text-violet-800 bg-violet-100/80 hover:bg-violet-200/70 px-4 py-2 rounded-full transition-colors self-start sm:self-auto"
            >
              View all games
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
            {popularRightNow.map((game) => (
              <GameCard key={game.id} game={game} />
            ))}
          </div>
        </motion.section>

        {/* ===================================================================
            3. EXPLORE CATEGORIES — Find Your Kind of Fun
           =================================================================== */}
        <motion.section
          id="categories"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.1 }}
          transition={{ duration: 0.4 }}
          className="space-y-8 scroll-mt-20"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1">
              <Badge variant="sky">Categories</Badge>
              <h2 className="text-2xl sm:text-3xl font-black text-[#1E1B4B] tracking-tight">
                Find Your Kind of Fun
              </h2>
              <p className="text-sm text-slate-500">
                Choose a mood, pick a world, and start playing in one click.
              </p>
            </div>
          </div>

          {/* Mascot Guide Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                variant: 'blue' as const,
                anim: 'point-right' as const,
                label: 'Speed & Thrills',
                catSlug: 'racing',
                catName: 'Racing',
                bg: 'bg-sky-50 border-sky-200',
              },
              {
                variant: 'purple' as const,
                anim: 'point-right' as const,
                label: 'Play With Friends',
                catSlug: 'multiplayer',
                catName: 'Multiplayer',
                bg: 'bg-violet-50 border-violet-200',
              },
              {
                variant: 'yellow' as const,
                anim: 'wave' as const,
                label: 'Easy & Cozy',
                catSlug: 'casual-games',
                catName: 'Casual Games',
                bg: 'bg-amber-50 border-amber-200',
              },
              {
                variant: 'green' as const,
                anim: 'point-right' as const,
                label: 'Explore Worlds',
                catSlug: 'adventure',
                catName: 'Adventure',
                bg: 'bg-emerald-50 border-emerald-200',
              },
            ].map((guide) => (
              <Link
                key={guide.catSlug}
                href={`/category/${guide.catSlug}`}
                className={`flex items-center gap-3 p-3.5 rounded-3xl border ${guide.bg} hover:shadow-md transition-all group`}
              >
                <PlayfulMascot
                  variant={guide.variant}
                  animation={guide.anim}
                  size="sm"
                  interactive3d={false}
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {guide.label}
                  </div>
                  <div className="text-base font-extrabold text-[#1E1B4B] group-hover:text-violet-700 flex items-center gap-1">
                    {guide.catName}
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {/* All 10 Clay-Style Category Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {orderedCategories.map((cat) => (
              <motion.div
                key={cat.id}
                whileHover={{ y: -4 }}
                transition={{ type: 'spring', stiffness: 300, damping: 22 }}
              >
                <Link
                  href={`/category/${cat.slug}`}
                  className="flex flex-col items-start gap-3 p-4 rounded-3xl bg-white border border-[#E7E1FA] hover:border-violet-300 shadow-[0_8px_24px_-12px_rgba(99,102,241,0.14)] transition-all h-full"
                >
                  <CategoryIcon3D slug={cat.slug} />
                  <div className="space-y-1">
                    <div className="font-extrabold text-sm sm:text-base text-[#1E1B4B]">
                      {cat.name}
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {cat.description}
                    </p>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        </motion.section>

        {/* ===================================================================
            4. MULTIPLAYER SECTION — Fun Is Better Together
           =================================================================== */}
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.4 }}
          className="rounded-[2rem] bg-gradient-to-br from-[#F1ECFF] via-[#EEF5FF] to-[#FFF6EE] border border-[#E1D8FA] p-6 sm:p-10 space-y-8"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-4 flex justify-center">
              <PlayfulMascot
                variant="purple"
                animation="celebrate"
                size="lg"
                interactive3d
              />
            </div>

            <div className="lg:col-span-8 space-y-5">
              <Badge variant="accent">
                <Users className="w-3.5 h-3.5" />
                Play With Friends
              </Badge>
              <h2 className="text-3xl sm:text-4xl font-black text-[#1E1B4B] tracking-tight">
                Fun Is Better Together
              </h2>
              <p className="text-base text-slate-600 max-w-2xl leading-relaxed">
                Invite your friends, join a room and enjoy games together. Create a private room code in seconds or jump into live online matchmaking.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <Link href="/play/strike-sector-arena?mode=private_create">
                  <Button size="lg">Create a Room</Button>
                </Link>
                <Link href="/category/multiplayer">
                  <Button variant="secondary" size="lg">
                    Explore Multiplayer
                  </Button>
                </Link>
              </div>

              <form onSubmit={handleJoinRoom} className="max-w-md space-y-2 pt-1">
                <label htmlFor="home-room-code" className="block text-xs font-bold text-slate-600">
                  Have a friend&apos;s room code?
                </label>
                <div className="flex gap-2">
                  <Input
                    id="home-room-code"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="ENTER 6-CHAR CODE"
                    maxLength={6}
                    className="uppercase font-mono tracking-wider bg-white"
                  />
                  <Button type="submit" variant="mint">
                    Join a Room
                  </Button>
                </div>
                {roomErr && <p className="text-xs font-medium text-rose-600">{roomErr}</p>}
              </form>
            </div>
          </div>

          {multiplayerGames.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 pt-2">
              {multiplayerGames.map((g) => (
                <GameCard key={g.id} game={g} />
              ))}
            </div>
          )}
        </motion.section>

        {/* ===================================================================
            5. RELAX & PLAY SECTION — Need a Little Break?
           =================================================================== */}
        <motion.section
          id="relax-and-play"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.4 }}
          className="scroll-mt-20 rounded-[2rem] bg-gradient-to-br from-[#ECFDF5] via-[#F0F9FF] to-[#FEFCE8] border border-emerald-200/80 p-6 sm:p-10 space-y-8"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <Badge variant="emerald">
                <Sparkles className="w-3.5 h-3.5" />
                Relax &amp; Play
              </Badge>
              <h2 className="text-3xl sm:text-4xl font-black text-[#064E3B] tracking-tight">
                Need a Little Break?
              </h2>
              <p className="text-base text-slate-600 leading-relaxed">
                Slow down, unwind and enjoy a little moment of fun. Browse easygoing puzzle, casual, and cozy arcade experiences at your own pace.
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                {[
                  { label: 'Puzzle Games', href: '/category/puzzle' },
                  { label: 'Casual Games', href: '/category/casual-games' },
                  { label: 'Simple Arcade', href: '/category/arcade' },
                  { label: 'Brain Games', href: '/games?category=puzzle' },
                  { label: 'Cozy & Coloring', href: '/games?category=casual-games' },
                ].map((pill) => (
                  <Link
                    key={pill.label}
                    href={pill.href}
                    className="px-3.5 py-1.5 rounded-full bg-white/90 hover:bg-white border border-emerald-200 text-xs font-bold text-emerald-800 shadow-sm transition-colors"
                  >
                    {pill.label}
                  </Link>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-4 self-center lg:self-auto">
              <PlayfulMascot
                variant="yellow"
                animation="idle"
                size="md"
                interactive3d={false}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
            {relaxGames.slice(0, 4).map((g) => (
              <GameCard key={g.id} game={g} />
            ))}
          </div>
        </motion.section>

        {/* ===================================================================
            6. NEW & DISCOVERED GAMES — Horizontal Carousels
           =================================================================== */}
        <div className="space-y-14">
          <GameRail
            title="New Games & Recently Added"
            subtitle="Fresh releases ready to play in your browser."
            href="/games?sort=recent"
            games={recentlyAdded}
          />
          <GameRail
            title="3D Adventures"
            subtitle="Colorful Babylon.js worlds with smooth 3D controls."
            href="/category/3d-games"
            games={adventures3D}
          />
          <GameRail
            title="Recommended Games"
            subtitle="Top-rated favorites chosen by the community."
            href="/games?sort=rating"
            games={recommendedGames}
          />
          <GameRail
            title="Discover Something New"
            subtitle="Hidden gems waiting for your next quick break."
            href="/games"
            games={discoveredGames}
          />
        </div>

        {/* ===================================================================
            7. FRIENDLY LEADERBOARD PREVIEW
           =================================================================== */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <SurfaceCard className="lg:col-span-8 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-5 h-5 text-amber-500" />
                <h2 className="text-lg font-extrabold text-[#1E1B4B]">Community High Scores</h2>
              </div>
              <Link
                href="/leaderboards"
                className="text-xs font-bold text-violet-600 hover:text-violet-700"
              >
                Full rankings →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-slate-400 border-b border-[#EFEAFB]">
                  <tr>
                    <th className="py-2.5 pr-4">Rank</th>
                    <th className="py-2.5 pr-4">Player</th>
                    <th className="py-2.5 pr-4">Game</th>
                    <th className="py-2.5 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5F2FF]">
                  {leaderboard.slice(0, 5).map((entry) => (
                    <tr
                      key={`${entry.rank}-${entry.userId}-${entry.gameId}`}
                      className="hover:bg-violet-50/40"
                    >
                      <td className="py-3 pr-4 font-extrabold text-amber-600">#{entry.rank}</td>
                      <td className="py-3 pr-4 text-[#1E1B4B] font-semibold flex items-center gap-2">
                        {entry.username}
                        {entry.verified && (
                          <span title="Server-verified score">
                            <ShieldCheck className="w-4 h-4 text-emerald-500" />
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-slate-600">
                        <Link href={`/games/${entry.gameSlug}`} className="hover:text-violet-700 font-medium">
                          {entry.gameTitle}
                        </Link>
                      </td>
                      <td className="py-3 text-right font-mono font-bold text-violet-700">
                        {entry.score.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                  {leaderboard.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-500">
                        Play any game to set the first score on the board!
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </SurfaceCard>

          <SurfaceCard className="lg:col-span-4 p-6 space-y-4 bg-gradient-to-br from-[#F7F3FF] to-[#EFF8FF]">
            <h3 className="text-xl font-extrabold text-[#1E1B4B]">
              Save Your Progress &amp; Compete
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Create a free account to save favorite games, unlock playful achievements, and keep track of your personal bests.
            </p>
            <div className="flex flex-col gap-2.5 pt-1">
              <Link href={user ? '/profile' : '/register'}>
                <Button className="w-full">{user ? 'Open My Profile' : 'Create Free Account'}</Button>
              </Link>
              <Link href="/games">
                <Button variant="secondary" className="w-full">
                  Browse All Games
                </Button>
              </Link>
            </div>
          </SurfaceCard>
        </section>
      </div>
    </div>
  );
}
