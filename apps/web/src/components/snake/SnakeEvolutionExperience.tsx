'use client';

import type { GameRegistryEntry } from '@playgrid/shared-types';
import {
  Camera,
  Gamepad2,
  Heart,
  Keyboard,
  Play,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  User,
  Zap,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useRef, useState } from 'react';
import { GamePlayerClient } from '@/components/GamePlayerClient';
import { apiFetch } from '@/lib/api-client';
import { useAuthStore } from '@/store/useAuthStore';

const MODE_SHOWCASE = [
  { name: 'Classic', range: 'Levels 1–55', desc: 'Progressive grid targets scaling from calm rookie arenas to complex matrix trials.', accent: '#10B981' },
  { name: 'Survival', range: 'Speed Ramp', desc: 'Steadily accelerating velocity and escalating hazard pressure.', accent: '#F59E0B' },
  { name: 'Time Attack', range: '90s Blitz', desc: 'Chain Golden Cores and combos for maximum score before time runs out.', accent: '#FB7185' },
  { name: 'Maze Challenge', range: '3D Labyrinths', desc: 'Navigate symmetrical 3D stone labyrinths with portals and moving traps.', accent: '#A78BFA' },
  { name: 'Boss Mode', range: 'Sentinel Core', desc: 'Collect Golden Strike Cores while dodging telegraphed boss hazard blasts.', accent: '#F97316' },
  { name: 'Endless', range: 'Infinite Arena', desc: 'Classic survival chase with portals, Shield Bubbles, and Speed Rush.', accent: '#38BDF8' },
];

export function SnakeEvolutionExperience({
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
  const playerRef = useRef<HTMLDivElement>(null);

  const handlePlayNow = () => {
    setIsPlaying(true);
    setTimeout(() => {
      playerRef.current?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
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

  return (
    <div className="min-h-screen bg-[#060B14] text-slate-100">
      {/* HERO */}
      <section className="relative border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <motion.div
            initial={prefersReducedMotion ? undefined : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-7"
          >
            <div className="relative aspect-[16/10] rounded-3xl overflow-hidden border border-emerald-400/35 bg-[#040914] shadow-[0_28px_70px_-20px_rgba(16,185,129,0.34)]">
              <img
                src={game.bannerImage ?? game.thumbnail}
                alt={game.title}
                className="w-full h-full object-cover"
              />
            </div>
          </motion.div>

          <motion.div
            initial={prefersReducedMotion ? undefined : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08 }}
            className="lg:col-span-5 space-y-5"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/35 text-[11px] font-extrabold tracking-[0.16em] text-emerald-300 uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              BABYLON.JS 3D ARCADE &middot; 6 MODES &middot; 55 LEVELS
            </div>

            <div className="space-y-2.5">
              <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white leading-[1.04]">
                SNAKE EVOLUTION 3D
              </h1>
              <p className="text-base text-slate-300 leading-relaxed">{game.description}</p>
            </div>

            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1629] border border-slate-800 text-xs font-semibold text-slate-200">
                <Zap className="w-3.5 h-3.5 text-cyan-400" /> Speed Rush &amp; Portals
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1629] border border-slate-800 text-xs font-semibold text-slate-200">
                <Shield className="w-3.5 h-3.5 text-blue-400" /> Shield Mode Bubble
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1629] border border-slate-800 text-xs font-semibold text-slate-200">
                <Camera className="w-3.5 h-3.5 text-emerald-400" /> 3 Camera Views
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1629] border border-slate-800 text-xs font-semibold text-slate-200 capitalize">
                <User className="w-3.5 h-3.5 text-violet-400" /> {game.playerMode}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1629] border border-slate-800 text-xs font-semibold text-amber-300">
                <Star className="w-3.5 h-3.5 fill-amber-300" /> {game.rating.toFixed(1)}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={handlePlayNow}
                className="flex-1 inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 hover:brightness-110 text-slate-950 font-black text-base tracking-wide shadow-[0_14px_34px_-6px_rgba(16,185,129,0.45)] transition-all active:scale-95 cursor-pointer"
              >
                <Play className="w-5 h-5 fill-slate-950" />
                Play Now
              </button>

              <button
                type="button"
                onClick={() => void handleToggleFavorite()}
                disabled={favLoading}
                className={`inline-flex items-center justify-center gap-2 px-5 py-4 rounded-2xl border font-bold text-sm transition-colors cursor-pointer ${
                  favorited
                    ? 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                    : 'bg-[#0D1629] border-slate-700 text-slate-200 hover:border-emerald-400/40'
                }`}
              >
                <Heart className={`w-4 h-4 ${favorited ? 'fill-rose-400 text-rose-400' : ''}`} />
                {favorited ? 'Saved' : 'Save'}
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* LIVE BABYLON.JS GAME PLAYER */}
      <section ref={playerRef} className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="rounded-3xl border border-emerald-400/25 bg-[#0B1220] overflow-hidden shadow-[0_24px_60px_-24px_rgba(16,185,129,0.28)]">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-[#080E1B]">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              <span className="text-xs font-extrabold uppercase tracking-[0.14em] text-slate-200">
                Snake Evolution 3D &middot; Babylon.js Articulated 3D Arena
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" /> WebGL 2 / Instant Play
            </span>
          </div>

          {isPlaying ? (
            <div className="p-3 sm:p-5 bg-[#050912]">
              <GamePlayerClient game={game} />
            </div>
          ) : (
            <div className="p-8 sm:p-12 flex flex-col items-center justify-center text-center gap-4 bg-[#060B16]">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-300">
                <Gamepad2 className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-black text-white">Ready to Evolve?</h2>
              <p className="text-sm text-slate-400 max-w-lg">{game.instructions}</p>
              <button
                type="button"
                onClick={handlePlayNow}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-sm uppercase tracking-wider cursor-pointer"
              >
                <Play className="w-4 h-4 fill-slate-950" /> Launch Snake Evolution 3D
              </button>
            </div>
          )}
        </div>
      </section>

      {/* CONTROLS & 6 MODES */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-2xl border border-slate-800 bg-[#0B1222] p-6 space-y-4">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-extrabold uppercase tracking-wider">
            <Keyboard className="w-4 h-4" /> Controls
          </div>
          <div className="space-y-2.5">
            {game.controls.map((c) => (
              <div
                key={c.action}
                className="flex items-center justify-between p-3 rounded-xl bg-[#080E1B] border border-slate-800"
              >
                <span className="text-xs font-bold text-slate-200">{c.action}</span>
                <div className="flex gap-1">
                  {c.keys.map((k) => (
                    <kbd
                      key={k}
                      className="px-2 py-0.5 rounded bg-slate-800 border border-slate-600 text-[11px] font-mono text-emerald-300"
                    >
                      {k}
                    </kbd>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8 rounded-2xl border border-slate-800 bg-[#0B1222] p-6 space-y-4">
          <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
            6 Game Modes &middot; 55 Progressive Arenas
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {MODE_SHOWCASE.map((m) => (
              <div key={m.name} className="p-3.5 rounded-xl bg-[#080E1B] border border-slate-800 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono font-bold" style={{ color: m.accent }}>
                  <span>MODE</span>
                  <span>{m.range}</span>
                </div>
                <div className="text-sm font-extrabold text-white">{m.name}</div>
                <p className="text-xs text-slate-400 leading-relaxed">{m.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SIMILAR GAMES */}
      {similar.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-16 space-y-5">
          <h2 className="text-xl font-black text-white">More Games on PlayGrid</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {similar.slice(0, 4).map((item) => (
              <Link
                key={item.id}
                href={`/games/${item.slug}`}
                className="rounded-2xl border border-slate-800 bg-[#0B1222] overflow-hidden hover:border-emerald-400/50 transition-colors"
              >
                <div className="aspect-[16/10] bg-[#070C18]">
                  <img src={item.thumbnail} alt={item.title} className="w-full h-full object-cover" />
                </div>
                <div className="p-3.5">
                  <div className="text-sm font-extrabold text-white truncate">{item.title}</div>
                  <div className="text-[11px] text-slate-400 capitalize mt-0.5">{item.primaryCategory}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
