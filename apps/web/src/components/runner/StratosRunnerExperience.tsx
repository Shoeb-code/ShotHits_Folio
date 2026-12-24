'use client';

import type { GameRegistryEntry } from '@playgrid/shared-types';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  Cpu,
  Heart,
  Keyboard,
  Layers,
  Play,
  ShieldAlert,
  Smartphone,
  Sparkles,
  User,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useRef, useState } from 'react';
import { GamePlayerClient } from '@/components/GamePlayerClient';
import { GameThumbnailImage } from '@/components/GameThumbnailImage';
import { apiFetch } from '@/lib/api-client';
import { useAuthStore } from '@/store/useAuthStore';

const MECHANICS = [
  {
    id: 'lanes',
    title: 'Lane Switching',
    keys: ['A', 'D', '←', '→'],
    description: 'Move between lanes to avoid incoming obstacles.',
    image: '/stratos-runner/mechanic-lanes.svg',
    alt: 'Stratos Runner switching between three elevated sky-lanes',
  },
  {
    id: 'jump',
    title: 'Jump',
    keys: ['W', '↑', 'Space'],
    description: 'Time your jumps to clear low barriers across the path.',
    image: '/stratos-runner/mechanic-jump.svg',
    alt: 'Stratos Runner leaping cleanly over a reinforced low barrier',
  },
  {
    id: 'slide',
    title: 'Slide',
    keys: ['S', '↓'],
    description: 'React quickly and slide underneath overhead beam gates.',
    image: '/stratos-runner/mechanic-slide.svg',
    alt: 'Stratos Runner sliding beneath a cyan overhead beam gate',
  },
];

const OBSTACLE_ITEMS = [
  {
    tag: 'SLIDE HAZARD',
    title: 'Overhead Beam Gates',
    detail: 'Twin grounded stanchions support an elevated cyan beam spanning the lane. Slide underneath or switch lanes before entry.',
    accent: '#38BDF8',
  },
  {
    tag: 'JUMP HAZARD',
    title: 'Low Track Barriers',
    detail: 'Armored deck barriers topped with crimson hazard bars. Clear them mid-stride with a timed jump.',
    accent: '#F87171',
  },
  {
    tag: 'FULL-LANE BLOCK',
    title: 'Tall Pylon Gates',
    detail: 'Reinforced full-height blocks seal the entire lane. Read ahead and shift early into an open sky-lane.',
    accent: '#F87171',
  },
  {
    tag: 'COLLECTIBLE',
    title: 'Energy Cores',
    detail: 'Spinning faceted cores spawn in guaranteed safe adjacent lanes (+50 score each) to reward clean lines.',
    accent: '#7DD3FC',
  },
];

function Keycap({ label, wide = false }: { label: string; wide?: boolean }) {
  return (
    <kbd
      className={`inline-flex items-center justify-center rounded-xl border border-slate-500/60 bg-[#121D31] text-white font-mono text-xs font-bold shadow-[0_5px_0_#0A101D,0_10px_20px_-6px_rgba(2,132,199,0.35),inset_0_1px_0_rgba(255,255,255,0.18)] ${
        wide ? 'px-5 h-10 min-w-[96px]' : 'w-10 h-10'
      }`}
    >
      {label}
    </kbd>
  );
}

export function StratosRunnerExperience({
  game,
  similar,
}: {
  game: GameRegistryEntry;
  similar: GameRegistryEntry[];
}) {
  const router = useRouter();
  const { user, token } = useAuthStore();
  const prefersReducedMotion = useReducedMotion();

  const [isPlaying, setIsPlaying] = useState(false);
  const [favorited, setFavorited] = useState(false);
  const [favLoading, setFavLoading] = useState(false);
  const playerSectionRef = useRef<HTMLDivElement>(null);
  const controlsSectionRef = useRef<HTMLDivElement>(null);

  const handlePlayNow = () => {
    setIsPlaying(true);
    setTimeout(() => {
      playerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const handleScrollToControls = () => {
    controlsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
      setFavorited(!favorited);
    } catch {
      // Ignore transient failure
    } finally {
      setFavLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060B16] text-white">
      {/* 1. CINEMATIC FUTURISTIC RUNNER HERO */}
      <section className="relative overflow-hidden border-b border-slate-800/80 bg-[#060B16]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <motion.div
              initial={prefersReducedMotion ? undefined : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-5 space-y-6"
            >
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0284C7]/15 border border-[#38BDF8]/35 text-[11px] font-black tracking-[0.16em] text-[#7DD3FC] uppercase">
                <Sparkles className="w-3.5 h-3.5" />
                3D ENDLESS RUNNER
              </div>

              <div className="space-y-3">
                <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.02]">
                  STRATOS <span className="text-[#38BDF8]">RUNNER</span>
                </h1>
                <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-md">
                  Run beyond limits. Dodge every obstacle. Discover how far you can go.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-300">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800">
                  <Box className="w-3.5 h-3.5 text-[#38BDF8]" />
                  3D Endless Runner
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800">
                  <User className="w-3.5 h-3.5 text-[#38BDF8]" />
                  Single Player
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800">
                  <Keyboard className="w-3.5 h-3.5 text-[#38BDF8]" />
                  Keyboard &amp; Touch
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handlePlayNow}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-black text-sm tracking-wider shadow-[0_14px_30px_-10px_rgba(2,132,199,0.7)] transition-all hover:-translate-y-0.5 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  PLAY NOW
                </button>
                <button
                  type="button"
                  onClick={handleScrollToControls}
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-100 font-bold text-sm transition-colors cursor-pointer"
                >
                  HOW TO PLAY
                </button>
                <button
                  type="button"
                  onClick={handleToggleFavorite}
                  disabled={favLoading}
                  aria-label="Favorite Stratos Runner"
                  className={`inline-flex items-center justify-center w-11 h-11 rounded-xl border transition-colors cursor-pointer ${
                    favorited
                      ? 'bg-[#0284C7]/25 border-[#38BDF8] text-[#7DD3FC]'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-[#38BDF8]/60'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${favorited ? 'fill-current' : ''}`} />
                </button>
              </div>
            </motion.div>

            <motion.div
              initial={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.08 }}
              className="lg:col-span-7"
            >
              <div className="relative rounded-2xl overflow-hidden border border-[#38BDF8]/30 bg-[#0A1324] shadow-[0_28px_60px_-24px_rgba(2,132,199,0.45)]">
                <img
                  src="/stratos-runner/hero-runner.svg"
                  alt="Stratos Runner sprinting across an elevated futuristic orbital skyway"
                  className="w-full h-auto block aspect-[16/9] object-cover"
                />
                <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#060B16]/85 border border-slate-700/70 backdrop-blur-md text-[11px] font-bold">
                  <span className="text-[#7DD3FC] uppercase tracking-wider">Babylon.js · WebGL 2 / WebGPU</span>
                  <span className="text-slate-300">Escalating Speed · 3-Lane Skyway</span>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. EMBEDDED LIVE GAME PLAYER STAGE */}
      {isPlaying && (
        <section ref={playerSectionRef} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-4">
          <div className="rounded-2xl overflow-hidden border border-[#38BDF8]/40 bg-[#070E1B] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)]">
            <GamePlayerClient
              game={game}
              theme="dark-racing"
              onExit={() => setIsPlaying(false)}
            />
          </div>
        </section>
      )}

      {/* 3. THREE CORE GAMEPLAY MECHANICS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-7">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-[11px] font-black tracking-[0.16em] text-[#38BDF8] uppercase">
              CORE MOVEMENT
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              Three Moves. Zero Margin.
            </h2>
          </div>
          <p className="text-sm text-slate-400 max-w-sm">
            Every run combines rapid lane positioning, timed leaps, and low slides across an accelerating orbital deck.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {MECHANICS.map((m) => (
            <div
              key={m.id}
              className="group rounded-2xl overflow-hidden bg-[#0B1324] border border-slate-800 hover:border-[#38BDF8]/50 transition-all duration-200 hover:-translate-y-1 flex flex-col"
            >
              <div className="h-44 overflow-hidden bg-[#08101E] border-b border-slate-800">
                <img
                  src={m.image}
                  alt={m.alt}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="p-5 flex flex-col flex-1 justify-between gap-4">
                <div className="space-y-1.5">
                  <h3 className="text-lg font-extrabold text-white">{m.title}</h3>
                  <p className="text-sm text-slate-400 leading-relaxed">{m.description}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {m.keys.map((k) => (
                    <span
                      key={k}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-mono font-bold text-[#7DD3FC]"
                    >
                      {k}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. ASYMMETRIC OBSTACLE SHOWCASE */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-slate-800/70">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-4">
            <span className="text-[11px] font-black tracking-[0.16em] text-[#38BDF8] uppercase">
              SKYWAY HAZARDS
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              Read Every Wave Ahead
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Every obstacle wave spawns with a guaranteed open lane and adjacent Energy Core collectibles so high-speed runs stay fair and readable.
            </p>
            <div className="p-5 rounded-2xl bg-[#0B1324] border border-slate-800 space-y-2">
              <div className="flex items-center gap-2 text-xs font-black tracking-wider text-[#38BDF8] uppercase">
                <ShieldAlert className="w-4 h-4" />
                Scoring Formula
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                1 point per meter traveled + 50 points per collected Energy Core. Your personal best is saved locally across sessions.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {OBSTACLE_ITEMS.map((item) => (
              <div
                key={item.title}
                className="p-5 rounded-2xl bg-[#0B1324] border border-slate-800 space-y-2"
              >
                <span
                  className="text-[10px] font-black tracking-[0.14em] uppercase"
                  style={{ color: item.accent }}
                >
                  {item.tag}
                </span>
                <h3 className="text-base font-extrabold text-white">{item.title}</h3>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. SPLIT FUTURISTIC WORLD SHOWCASE */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-slate-800/70">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 rounded-2xl overflow-hidden border border-slate-800 bg-[#08101E]">
            <img
              src="/stratos-runner/world-skyline.svg"
              alt="Elevated orbital skyway surrounded by futuristic city skyline"
              className="w-full h-auto block aspect-[16/9] object-cover"
            />
          </div>
          <div className="lg:col-span-5 space-y-5">
            <span className="text-[11px] font-black tracking-[0.16em] text-[#38BDF8] uppercase">
              ORBITAL ENVIRONMENT
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              Built for Velocity
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Looping skyway deck modules, overhead portal arches, and flanking futuristic skyline towers create continuous depth parallax as speed accelerates from 26 m/s toward 58 m/s.
            </p>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#0B1324] border border-slate-800 flex items-center gap-2.5">
                <Layers className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span className="font-bold text-slate-200">3 Sky-Lanes</span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#0B1324] border border-slate-800 flex items-center gap-2.5">
                <Zap className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span className="font-bold text-slate-200">Live Speed Ramp</span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#0B1324] border border-slate-800 flex items-center gap-2.5">
                <Cpu className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span className="font-bold text-slate-200">Adaptive Scaling</span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#0B1324] border border-slate-800 flex items-center gap-2.5">
                <Smartphone className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span className="font-bold text-slate-200">Touch Controls</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. CONTROLS & HOW TO PLAY (DIMENSIONAL KEYCAPS) */}
      <section
        id="how-to-play"
        ref={controlsSectionRef}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-slate-800/70 space-y-7"
      >
        <div className="space-y-1.5">
          <span className="text-[11px] font-black tracking-[0.16em] text-[#38BDF8] uppercase">
            HOW TO PLAY
          </span>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight">Controls</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="p-6 rounded-2xl bg-[#0B1324] border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black uppercase tracking-wider text-white">Switch Lane</h3>
              <span className="flex items-center gap-1 text-[#38BDF8]">
                <ArrowLeft className="w-4 h-4" />
                <ArrowRight className="w-4 h-4" />
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Keycap label="A" />
              <Keycap label="D" />
              <span className="text-xs text-slate-500 font-bold">or</span>
              <Keycap label="←" />
              <Keycap label="→" />
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-[#0B1324] border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black uppercase tracking-wider text-white">Jump</h3>
              <ArrowUp className="w-4 h-4 text-[#38BDF8]" />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Keycap label="W" />
              <Keycap label="↑" />
              <Keycap label="SPACE" wide />
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-[#0B1324] border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black uppercase tracking-wider text-white">Slide / Fast Drop</h3>
              <ArrowDown className="w-4 h-4 text-[#38BDF8]" />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Keycap label="S" />
              <Keycap label="↓" />
            </div>
          </div>
        </div>
      </section>

      {/* 7. SIMILAR GAMES (DEDUPLICATED CANONICAL REGISTRY) */}
      {similar.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 border-t border-slate-800/70 space-y-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <span className="text-[11px] font-black tracking-[0.16em] text-[#38BDF8] uppercase">
                KEEP PLAYING
              </span>
              <h2 className="text-2xl font-black tracking-tight mt-1">Similar Games</h2>
            </div>
            <Link
              href="/games"
              className="text-xs font-bold text-[#7DD3FC] hover:text-white transition-colors"
            >
              View All Games →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {similar.map((item) => (
              <Link
                key={item.id}
                href={`/games/${item.slug}`}
                className="group rounded-2xl overflow-hidden bg-[#0B1324] border border-slate-800 hover:border-[#38BDF8]/60 transition-all hover:-translate-y-1 flex flex-col"
              >
                <div className="aspect-video overflow-hidden bg-slate-950">
                  <GameThumbnailImage
                    src={item.thumbnail}
                    slug={item.slug}
                    title={item.title}
                    primaryCategory={item.primaryCategory}
                    gameType={item.gameType}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-4 space-y-1">
                  <div className="text-[10px] font-black tracking-wider uppercase text-[#38BDF8]">
                    {item.primaryCategory} · {item.gameType.toUpperCase()}
                  </div>
                  <div className="text-sm font-extrabold text-white group-hover:text-[#7DD3FC] transition-colors">
                    {item.title}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
