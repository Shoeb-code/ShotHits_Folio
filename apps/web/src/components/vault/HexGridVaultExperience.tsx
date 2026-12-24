'use client';

import type { GameRegistryEntry, LeaderboardEntry } from '@playgrid/shared-types';
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Gamepad2,
  Heart,
  Lock,
  MousePointerClick,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  Unlock,
  User,
} from 'lucide-react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GamePlayerClient } from '@/components/GamePlayerClient';
import { GameThumbnailImage } from '@/components/GameThumbnailImage';
import { apiFetch } from '@/lib/api-client';
import { useAuthStore } from '@/store/useAuthStore';

const HexGridHeroCanvas = dynamic(
  () => import('./HexGridHeroCanvas').then((m) => m.HexGridHeroCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="w-full aspect-[4/3] sm:aspect-[16/11] rounded-3xl border border-cyan-500/25 bg-[#050A15] flex items-center justify-center">
        <div className="text-xs font-mono tracking-widest uppercase text-cyan-400">
          Initializing 3D Vault Matrix...
        </div>
      </div>
    ),
  }
);

const LOCAL_STATS_KEY = 'playgrid-hexgrid-vault-stats-v1';

interface LocalVaultStats {
  highestStage: number; // highest stage reached (1 = starter)
  bestScore: number;
  bestStageMoves?: number;
}

const DEFAULT_STATS: LocalVaultStats = {
  highestStage: 1,
  bestScore: 0,
};

const STAGE_DEFINITIONS = [
  { stage: 1, gridSize: '4×4', scrambles: 5, difficulty: 'Calibrating' },
  { stage: 2, gridSize: '4×4', scrambles: 7, difficulty: 'Calibrating' },
  { stage: 3, gridSize: '4×4', scrambles: 9, difficulty: 'Tactical' },
  { stage: 4, gridSize: '4×4', scrambles: 11, difficulty: 'Tactical' },
  { stage: 5, gridSize: '4×4', scrambles: 13, difficulty: 'Encrypted' },
  { stage: 6, gridSize: '4×4', scrambles: 15, difficulty: 'Encrypted' },
  { stage: 7, gridSize: '4×4', scrambles: 17, difficulty: 'Master Lock' },
  { stage: 8, gridSize: '4×4', scrambles: 19, difficulty: 'Master Lock' },
];

function PillarArtwork({ kind }: { kind: 'connect' | 'strategize' | 'unlock' }) {
  if (kind === 'connect') {
    return (
      <svg viewBox="0 0 240 130" className="w-full h-32" fill="none" aria-hidden="true">
        <rect x="20" y="14" width="200" height="102" rx="14" fill="#070E1D" stroke="#1E293B" />
        <path d="M72 65h96M120 30v70" stroke="#06B6D4" strokeWidth="2.5" strokeDasharray="4 4" />
        {[
          { x: 52, y: 47, on: false },
          { x: 102, y: 47, on: true },
          { x: 152, y: 47, on: false },
          { x: 102, y: 18, on: true },
          { x: 102, y: 76, on: true },
        ].map((n, i) => (
          <g key={i}>
            <rect
              x={n.x}
              y={n.y}
              width="36"
              height="36"
              rx="8"
              fill={n.on ? '#0E7490' : '#172235'}
              stroke={n.on ? '#22D3EE' : '#334155'}
              strokeWidth="1.5"
            />
            <circle cx={n.x + 18} cy={n.y + 18} r="5" fill={n.on ? '#A5F3FC' : '#475569'} />
          </g>
        ))}
      </svg>
    );
  }
  if (kind === 'strategize') {
    return (
      <svg viewBox="0 0 240 130" className="w-full h-32" fill="none" aria-hidden="true">
        <rect x="20" y="14" width="200" height="102" rx="14" fill="#070E1D" stroke="#1E293B" />
        <path d="M76 42h88v46H76z" stroke="#6366F1" strokeWidth="1.5" strokeOpacity="0.45" />
        {[0, 1, 2].map((r) =>
          [0, 1, 2].map((c) => {
            const on = (r + c) % 2 === 0;
            return (
              <rect
                key={`${r}-${c}`}
                x={82 + c * 28}
                y={26 + r * 28}
                width="22"
                height="22"
                rx="5"
                fill={on ? '#4F46E5' : '#172235'}
                stroke={on ? '#818CF8' : '#334155'}
              />
            );
          })
        )}
        <circle cx="121" cy="65" r="24" stroke="#22D3EE" strokeWidth="1.5" strokeDasharray="3 3" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 240 130" className="w-full h-32" fill="none" aria-hidden="true">
      <rect x="20" y="14" width="200" height="102" rx="14" fill="#070E1D" stroke="#1E293B" />
      <circle cx="120" cy="65" r="38" fill="#09152B" stroke="#06B6D4" strokeWidth="2.5" />
      <circle cx="120" cy="65" r="25" stroke="#22D3EE" strokeWidth="2" strokeDasharray="6 4" />
      <polygon points="120,46 136,56 136,74 120,84 104,74 104,56" fill="#0891B2" stroke="#A5F3FC" strokeWidth="1.5" />
      <circle cx="120" cy="65" r="5" fill="#ECFEFF" />
    </svg>
  );
}

function SimilarPuzzleCard({
  item,
  prefersReducedMotion,
}: {
  item: GameRegistryEntry;
  prefersReducedMotion: boolean;
}) {
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const rotY = useSpring(useTransform(px, [-0.5, 0.5], [-4, 4]), { stiffness: 240, damping: 24 });
  const rotX = useSpring(useTransform(py, [-0.5, 0.5], [4, -4]), { stiffness: 240, damping: 24 });

  return (
    <motion.div
      style={prefersReducedMotion ? undefined : { rotateX: rotX, rotateY: rotY, transformPerspective: 900 }}
      onPointerMove={(e) => {
        if (prefersReducedMotion) return;
        const rect = e.currentTarget.getBoundingClientRect();
        px.set((e.clientX - rect.left) / rect.width - 0.5);
        py.set((e.clientY - rect.top) / rect.height - 0.5);
      }}
      onPointerLeave={() => {
        px.set(0);
        py.set(0);
      }}
      whileHover={prefersReducedMotion ? undefined : { y: -4 }}
      className="group rounded-2xl border border-slate-800 bg-[#0B1222] overflow-hidden shadow-lg hover:border-cyan-400/50 transition-colors"
    >
      <Link href={`/games/${item.slug}`} className="block">
        <div className="relative aspect-[16/10] bg-[#070C18] overflow-hidden">
          <GameThumbnailImage
            src={item.thumbnail}
            slug={item.slug}
            title={item.title}
            primaryCategory={item.primaryCategory}
            gameType={item.gameType}
            alt={item.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1222] via-transparent to-transparent" />
          <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded-md bg-[#060B16]/85 border border-cyan-500/30 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
            {item.primaryCategory.replace('-', ' ')}
          </span>
        </div>
        <div className="p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-extrabold text-white truncate">{item.title}</h3>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300">
              <Star className="w-3.5 h-3.5 fill-amber-300" />
              {item.rating.toFixed(1)}
            </span>
          </div>
          <p className="text-xs text-slate-400 line-clamp-2">{item.shortDescription}</p>
          <div className="pt-2 flex items-center justify-between text-[11px] font-semibold text-slate-400 border-t border-slate-800/80">
            <span className="capitalize">{item.playerMode}</span>
            <span className="uppercase font-mono text-cyan-400 group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-1">
              Play <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

// Interactive 3x3 Mini Example Puzzle teaching the exact orthogonal toggle rule
function MiniTutorialPuzzle() {
  // Starts with center + edges scrambled (solvable in 1 click at center [1,1]!)
  const makeInitial = () => [
    [true, false, true],
    [false, false, false],
    [true, false, true],
  ];

  const [grid, setGrid] = useState<boolean[][]>(makeInitial);
  const [moves, setMoves] = useState(0);
  const [hovered, setHovered] = useState<[number, number] | null>(null);

  const solved = grid.every((row) => row.every(Boolean));

  const toggle = (r: number, c: number) => {
    setGrid((prev) => {
      const next = prev.map((row) => [...row]);
      const dirs = [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < 3 && nc >= 0 && nc < 3) {
          next[nr][nc] = !next[nr][nc];
        }
      }
      return next;
    });
    setMoves((m) => m + 1);
  };

  const reset = () => {
    setGrid(makeInitial());
    setMoves(0);
  };

  const isAffected = (r: number, c: number) => {
    if (!hovered) return false;
    const [hr, hc] = hovered;
    return Math.abs(hr - r) + Math.abs(hc - c) <= 1;
  };

  return (
    <div className="rounded-2xl border border-cyan-500/25 bg-[#080F1E] p-5 flex flex-col items-center gap-4">
      <div className="w-full flex items-center justify-between text-xs">
        <span className="font-bold uppercase tracking-wider text-cyan-300">
          Live Interactive Demo
        </span>
        <span className="font-mono text-slate-400">Moves: {moves}</span>
      </div>

      <div className="grid grid-cols-3 gap-2.5 p-3 rounded-xl bg-[#050A14] border border-slate-800">
        {grid.map((row, r) =>
          row.map((on, c) => {
            const highlighted = isAffected(r, c);
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => toggle(r, c)}
                onMouseEnter={() => setHovered([r, c])}
                onMouseLeave={() => setHovered(null)}
                aria-label={`Demo node ${r + 1},${c + 1}`}
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl border transition-all flex items-center justify-center ${
                  on
                    ? 'bg-cyan-500/25 border-cyan-400 shadow-[0_0_18px_rgba(34,211,238,0.35)]'
                    : 'bg-[#121C30] border-slate-700 hover:border-slate-500'
                } ${highlighted ? 'ring-2 ring-cyan-300/60 scale-[1.03]' : ''}`}
              >
                <span
                  className={`w-3.5 h-3.5 rounded-full transition-colors ${
                    on ? 'bg-cyan-300 shadow-[0_0_10px_#67E8F9]' : 'bg-slate-600'
                  }`}
                />
              </button>
            );
          })
        )}
      </div>

      <div className="w-full flex items-center justify-between gap-3 text-xs">
        <span className={solved ? 'text-emerald-400 font-bold' : 'text-slate-400'}>
          {solved
            ? 'Vault Unlocked! Every node is active.'
            : 'Tip: Hover a tile to preview the orthogonal cross, then click.'}
        </span>
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold border border-slate-700 shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset
        </button>
      </div>
    </div>
  );
}

export function HexGridVaultExperience({
  game,
  similar,
}: {
  game: GameRegistryEntry;
  similar: GameRegistryEntry[];
}) {
  const router = useRouter();
  const { user, token } = useAuthStore();
  const prefersReducedMotion = useReducedMotion() ?? false;

  const [isPlaying, setIsPlaying] = useState(false);
  const [favorited, setFavorited] = useState(false);
  const [favLoading, setFavLoading] = useState(false);
  const [localStats, setLocalStats] = useState<LocalVaultStats>(DEFAULT_STATS);
  const [topLeaderboard, setTopLeaderboard] = useState<LeaderboardEntry | null>(null);
  const [accountBest, setAccountBest] = useState<number | null>(null);

  const overviewRef = useRef<HTMLElement>(null);
  const gameplayRef = useRef<HTMLElement>(null);
  const howToPlayRef = useRef<HTMLElement>(null);
  const challengesRef = useRef<HTMLElement>(null);
  const similarRef = useRef<HTMLElement>(null);

  // Load persisted stage progress from localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(LOCAL_STATS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LocalVaultStats>;
        setLocalStats({
          highestStage: Math.max(1, parsed.highestStage ?? 1),
          bestScore: Math.max(0, parsed.bestScore ?? 0),
          bestStageMoves: parsed.bestStageMoves,
        });
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Listen to live PLAYGRID_SCORE postMessage telemetry from the sandboxed HTML5 game
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!e.data || e.data.type !== 'PLAYGRID_SCORE') return;
      const incomingScore = typeof e.data.score === 'number' ? e.data.score : 0;
      const incomingStage = typeof e.data.stage === 'number' ? e.data.stage : undefined;
      const incomingMoves = typeof e.data.moves === 'number' ? e.data.moves : undefined;

      setLocalStats((prev) => {
        const next: LocalVaultStats = {
          highestStage: incomingStage
            ? Math.max(prev.highestStage, incomingStage)
            : prev.highestStage,
          bestScore: Math.max(prev.bestScore, incomingScore),
          bestStageMoves:
            incomingMoves !== undefined
              ? prev.bestStageMoves
                ? Math.min(prev.bestStageMoves, incomingMoves)
                : incomingMoves
              : prev.bestStageMoves,
        };
        try {
          window.localStorage.setItem(LOCAL_STATS_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
        return next;
      });
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Fetch real leaderboard top entry + real favorite/personal best when signed in
  useEffect(() => {
    let cancelled = false;
    void apiFetch<{ entries: LeaderboardEntry[] }>(
      `/api/leaderboards?period=all_time&gameSlug=${encodeURIComponent(game.slug)}&limit=1`
    )
      .then((res) => {
        if (!cancelled && res.entries?.[0]) {
          setTopLeaderboard(res.entries[0]);
        }
      })
      .catch(() => undefined);

    if (user && token) {
      void apiFetch<{
        favorites: string[];
        bestScores: Array<{ gameId: string; bestScore: number }>;
      }>('/api/profile', { token })
        .then((res) => {
          if (cancelled) return;
          if (Array.isArray(res.favorites)) {
            setFavorited(res.favorites.includes(game.id));
          }
          const mine = res.bestScores?.find((b) => b.gameId === game.id);
          if (mine) setAccountBest(mine.bestScore);
        })
        .catch(() => undefined);
    }

    return () => {
      cancelled = true;
    };
  }, [game.id, game.slug, user, token]);

  const scrollToSection = (ref: React.RefObject<HTMLElement | null>) => {
    ref.current?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
  };

  const handlePlayNow = () => {
    setIsPlaying(true);
    setTimeout(() => {
      gameplayRef.current?.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'center',
      });
    }, 60);
  };

  const handleToggleFavorite = async () => {
    if (!user || !token) {
      router.push(`/login?redirect=/games/${game.slug}`);
      return;
    }
    setFavLoading(true);
    try {
      await apiFetch(`/api/favorites/${game.id}`, {
        method: favorited ? 'DELETE' : 'POST',
        token,
      });
      setFavorited((f) => !f);
    } catch {
      // Ignore transient error
    } finally {
      setFavLoading(false);
    }
  };

  // Deduplicate similar games and strictly exclude HexGrid Vault itself
  const puzzleRecommendations = useMemo(() => {
    const seenIds = new Set<string>([game.id, game.slug]);
    const list: GameRegistryEntry[] = [];
    for (const item of similar) {
      if (seenIds.has(item.id) || seenIds.has(item.slug)) continue;
      seenIds.add(item.id);
      seenIds.add(item.slug);
      list.push(item);
    }
    return list.slice(0, 3);
  }, [similar, game.id, game.slug]);

  const personalBest = Math.max(localStats.bestScore, accountBest ?? 0);

  return (
    <div className="min-h-screen bg-[#060B16] text-slate-100">
      {/* Compact Secondary Game Navigation */}
      <nav
        aria-label="HexGrid Vault sections"
        className="sticky top-16 z-30 border-b border-slate-800/80 bg-[#070D1B]/90 backdrop-blur-md"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-12 flex items-center justify-between gap-4 overflow-x-auto">
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {[
              { label: 'Overview', ref: overviewRef },
              { label: 'Gameplay', ref: gameplayRef },
              { label: 'How to Play', ref: howToPlayRef },
              { label: 'Challenges', ref: challengesRef },
              { label: 'More Puzzles', ref: similarRef },
            ].map((nav) => (
              <button
                key={nav.label}
                type="button"
                onClick={() => scrollToSection(nav.ref)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 hover:text-cyan-300 hover:bg-slate-800/60 transition-colors whitespace-nowrap"
              >
                {nav.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handlePlayNow}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs uppercase tracking-wider transition-colors shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-slate-950" /> Play Now
          </button>
        </div>
      </nav>

      {/* 1. IMMERSIVE CYBER-VAULT HERO */}
      <section ref={overviewRef} className="relative overflow-hidden border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left: 3D HexGrid Vault Artwork */}
            <motion.div
              initial={prefersReducedMotion ? undefined : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="lg:col-span-7"
            >
              <HexGridHeroCanvas reducedMotion={prefersReducedMotion} />
            </motion.div>

            {/* Right: Game Identity & Actions */}
            <motion.div
              initial={prefersReducedMotion ? undefined : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08 }}
              className="lg:col-span-5 space-y-5"
            >
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-400/30 text-[11px] font-extrabold tracking-[0.16em] text-cyan-300 uppercase">
                <Sparkles className="w-3.5 h-3.5" />
                PUZZLE GAME &middot; HTML5
              </div>

              <div className="space-y-3">
                <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white leading-[1.04]">
                  HEXGRID VAULT
                </h1>
                <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
                  Unlock the pattern. Connect the circuits. Crack the vault.
                </p>
              </div>

              {/* Compact Real Metadata */}
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1629] border border-slate-800 text-xs font-semibold text-slate-200 capitalize">
                  <Cpu className="w-3.5 h-3.5 text-cyan-400" /> {game.primaryCategory}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1629] border border-slate-800 text-xs font-semibold text-slate-200 capitalize">
                  <User className="w-3.5 h-3.5 text-indigo-400" /> {game.playerMode}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1629] border border-slate-800 text-xs font-semibold text-slate-200">
                  4&times;4 Logic Grid
                </span>
                {typeof game.rating === 'number' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1629] border border-slate-800 text-xs font-semibold text-amber-300">
                    <Star className="w-3.5 h-3.5 fill-amber-300" /> {game.rating.toFixed(1)}
                  </span>
                )}
              </div>

              {/* Primary CTAs */}
              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <motion.button
                  type="button"
                  whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                  whileTap={prefersReducedMotion ? undefined : { y: 1 }}
                  onClick={handlePlayNow}
                  className="flex-1 inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-sm uppercase tracking-wider shadow-[0_10px_28px_-8px_rgba(6,182,212,0.75)] transition-colors"
                >
                  <Play className="w-4 h-4 fill-slate-950" /> Play Now
                </motion.button>
                <motion.button
                  type="button"
                  whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                  whileTap={prefersReducedMotion ? undefined : { y: 1 }}
                  onClick={handleToggleFavorite}
                  disabled={favLoading}
                  className={`inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border font-bold text-sm transition-colors ${
                    favorited
                      ? 'bg-rose-500/15 border-rose-400/50 text-rose-300'
                      : 'bg-[#0E172A] border-slate-700 hover:border-cyan-400/50 text-slate-200'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${favorited ? 'fill-rose-400 text-rose-400' : ''}`} />
                  {favorited ? 'Favorited' : 'Add to Favorites'}
                </motion.button>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. DEDICATED GAMEPLAY PREVIEW & SANDBOXED LAUNCHER */}
      <section ref={gameplayRef} className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="rounded-3xl border border-cyan-500/25 bg-[#0A1120] overflow-hidden shadow-[0_24px_60px_-24px_rgba(6,182,212,0.3)]">
          <div className="px-5 py-3.5 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-3 bg-[#080E1B]">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_10px_#22D3EE]" />
              <span className="text-xs font-extrabold uppercase tracking-[0.14em] text-slate-200">
                HexGrid Vault &middot; Live Game Terminal
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400">
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" /> Hardened HTML5 Sandbox
              </span>
              {isPlaying && (
                <button
                  type="button"
                  onClick={() => setIsPlaying(false)}
                  className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-sans font-semibold"
                >
                  Close Game
                </button>
              )}
            </div>
          </div>

          {isPlaying ? (
            <div className="p-3 sm:p-5 bg-[#050912]">
              <GamePlayerClient game={game} />
            </div>
          ) : (
            <div className="p-8 sm:p-12 flex flex-col items-center justify-center text-center gap-5 bg-[#060B16]">
              <div className="w-16 h-16 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shadow-[0_0_30px_rgba(6,182,212,0.2)]">
                <Gamepad2 className="w-8 h-8" />
              </div>
              <div className="max-w-lg space-y-2">
                <h2 className="text-2xl font-black text-white">Ready to Crack the Vault?</h2>
                <p className="text-sm text-slate-400">{game.instructions}</p>
              </div>
              <button
                type="button"
                onClick={handlePlayNow}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-sm uppercase tracking-wider shadow-[0_10px_28px_-8px_rgba(6,182,212,0.75)] transition-colors"
              >
                <Play className="w-4 h-4 fill-slate-950" /> Launch HexGrid Vault
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 3. MASTER THE GRID (3 Compact Feature Panels) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="mb-7 space-y-1.5">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-cyan-400">
            Core Circuit Mechanics
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            MASTER THE GRID
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              num: '01',
              title: 'Connect',
              desc: 'Understand the grid and discover how its connections work.',
              kind: 'connect' as const,
            },
            {
              num: '02',
              title: 'Strategize',
              desc: 'Plan each move carefully to activate the required nodes.',
              kind: 'strategize' as const,
            },
            {
              num: '03',
              title: 'Unlock',
              desc: 'Complete the pattern and unlock the next challenge.',
              kind: 'unlock' as const,
            },
          ].map((panel) => (
            <div
              key={panel.num}
              className="rounded-2xl border border-slate-800 bg-[#0B1222] p-5 flex flex-col gap-4 hover:border-cyan-500/40 transition-colors"
            >
              <PillarArtwork kind={panel.kind} />
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono font-bold text-cyan-400">
                  {panel.num} &mdash; {panel.title.toUpperCase()}
                </div>
                <h3 className="text-lg font-extrabold text-white">{panel.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{panel.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. INTERACTIVE HOW TO PLAY */}
      <section ref={howToPlayRef} className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="rounded-3xl border border-slate-800 bg-[#0A1120] p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-5">
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-cyan-400">
                Tactical Briefing
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-white">How to Play</h2>
              <p className="text-sm text-slate-400 leading-relaxed">{game.instructions}</p>
            </div>

            <div className="space-y-3">
              {[
                {
                  step: '1',
                  text: 'Click or tap any circuit node on the 4×4 matrix.',
                },
                {
                  step: '2',
                  text: 'Polarity toggles on the selected tile and its orthogonal neighbors (up, down, left, right).',
                },
                {
                  step: '3',
                  text: 'Activate all 16 nodes simultaneously to crack the stage and advance.',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="flex items-start gap-3 p-3 rounded-xl bg-[#0D1629] border border-slate-800/90"
                >
                  <span className="w-6 h-6 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                    {item.step}
                  </span>
                  <span className="text-sm text-slate-200">{item.text}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-3 pt-1">
              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0D1629] border border-slate-700 text-xs font-semibold text-slate-200">
                <MousePointerClick className="w-4 h-4 text-cyan-400" />
                Click / Tap Node
              </div>
              <span className="text-xs text-slate-500">&rarr;</span>
              <span className="text-xs font-mono text-cyan-300">
                Flips Center + 4 Orthogonal Neighbors
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <MiniTutorialPuzzle />
          </div>
        </div>
      </section>

      {/* 5. EVERY MOVE COUNTS — REAL STAGE CHALLENGES & STATS */}
      <section ref={challengesRef} className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-cyan-400">
              Sequential Vault Protocol
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white">EVERY MOVE COUNTS</h2>
            <p className="text-sm text-slate-400 max-w-xl">
              Each stage increases scramble depth on the 4&times;4 vault matrix. Reach fewer moves
              for a higher stage score (up to 800 pts per stage).
            </p>
          </div>
          <div className="text-xs font-mono text-slate-300 px-3.5 py-2 rounded-xl bg-[#0B1222] border border-slate-800">
            Active Stage Reached:{' '}
            <span className="text-cyan-400 font-bold">Stage {localStats.highestStage}</span>
          </div>
        </div>

        {/* Stage Nodes */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          {STAGE_DEFINITIONS.map((st) => {
            const completed = st.stage < localStats.highestStage;
            const available = st.stage === localStats.highestStage;
            const locked = st.stage > localStats.highestStage;

            return (
              <button
                key={st.stage}
                type="button"
                disabled={locked}
                onClick={handlePlayNow}
                className={`text-left p-4 rounded-2xl border transition-all ${
                  completed
                    ? 'bg-emerald-500/10 border-emerald-500/40 hover:border-emerald-400'
                    : available
                      ? 'bg-cyan-500/10 border-cyan-400/60 shadow-[0_0_24px_-8px_rgba(6,182,212,0.55)] hover:border-cyan-300'
                      : 'bg-[#090F1D] border-slate-800/80 opacity-60 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-mono text-xs font-bold text-slate-300">
                    STAGE {String(st.stage).padStart(2, '0')}
                  </span>
                  {completed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : available ? (
                    <Unlock className="w-4 h-4 text-cyan-400" />
                  ) : (
                    <Lock className="w-4 h-4 text-slate-500" />
                  )}
                </div>
                <div className="text-sm font-extrabold text-white">{st.difficulty}</div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>{st.gridSize} Grid</span>
                  <span>{st.scrambles} Shifts</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Compact Real Game Statistics (only real, verified values) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 pt-2">
          <div className="p-4 rounded-2xl border border-slate-800 bg-[#0B1222]">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Plays
            </div>
            <div className="mt-1 text-2xl font-black text-white font-mono">
              {game.playCount.toLocaleString()}
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-slate-800 bg-[#0B1222]">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Player Rating
            </div>
            <div className="mt-1 text-2xl font-black text-amber-300 font-mono flex items-center gap-1.5">
              {game.rating.toFixed(1)}
              <Star className="w-4 h-4 fill-amber-300" />
            </div>
          </div>

          {personalBest > 0 && (
            <div className="p-4 rounded-2xl border border-cyan-500/30 bg-[#0B1222]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                Personal Best
              </div>
              <div className="mt-1 text-2xl font-black text-white font-mono">
                {personalBest.toLocaleString()}
              </div>
            </div>
          )}

          {topLeaderboard && (
            <div className="p-4 rounded-2xl border border-indigo-500/30 bg-[#0B1222]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5" /> Top Score
              </div>
              <div className="mt-1 text-2xl font-black text-white font-mono">
                {topLeaderboard.score.toLocaleString()}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 6. MORE PUZZLES TO CRACK (Similar Games) */}
      {puzzleRecommendations.length > 0 && (
        <section ref={similarRef} className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-16">
          <div className="flex items-end justify-between gap-4 mb-6">
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-cyan-400">
                Continue Exploring
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-white">MORE PUZZLES TO CRACK</h2>
            </div>
            <Link
              href="/games"
              className="text-xs font-bold uppercase tracking-wider text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1"
            >
              All Games <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {puzzleRecommendations.map((item) => (
              <SimilarPuzzleCard
                key={item.id}
                item={item}
                prefersReducedMotion={prefersReducedMotion}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
