'use client';

import type { GameRegistryEntry } from '@playgrid/shared-types';
import { Compass, Gamepad2, Heart, Keyboard, Layers, Palette, Play, ShieldCheck, Sparkles, Star, User } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useRef, useState } from 'react';
import { GamePlayerClient } from '@/components/GamePlayerClient';
import { GameThumbnailImage } from '@/components/GameThumbnailImage';
import { apiFetch } from '@/lib/api-client';
import { useAuthStore } from '@/store/useAuthStore';

const WORLD_CARDS = [
  { num: '01', name: 'Sky Islands', levels: 'Levels 1–5 · Beginner', desc: 'Sunlit skytracks, clouds, half-pipes, drifting bridges & sky spiral.', accent: '#38BDF8' },
  { num: '02', name: 'Neon City', levels: 'Levels 6–10 · Easy–Med', desc: 'Illuminated cyber skyscrapers, sliding blockers, bounce launches & pendulum.', accent: '#22D3EE' },
  { num: '03', name: 'Lava Caverns', levels: 'Levels 11–15 · Medium', desc: 'Volcanic ridges, breakable magma tiles, steeper descents & molten hazards.', accent: '#F97316' },
  { num: '04', name: 'Crystal Valley', levels: 'Levels 16–20 · Hard', desc: '360° amethyst spirals, shatterbridges, canyon half-pipes & precision gates.', accent: '#A855F7' },
  { num: '05', name: 'Jungle Ruins', levels: 'Levels 21–25 · Very Hard', desc: 'Mossy stone viaducts, canopy palms, paired moving lifts & narrow ledges.', accent: '#10B981' },
  { num: '06', name: 'Arctic Peaks', levels: 'Levels 26–30 · Expert', desc: 'Low-friction ice curves, subzero spirals & the ultimate Summit Finale.', accent: '#67E8F9' },
];

export function MarbleRushExperience({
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
    <div className="min-h-screen bg-[#060C18] text-slate-100">
      {/* HERO */}
      <section className="relative border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <motion.div
            initial={prefersReducedMotion ? undefined : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-7"
          >
            <div className="relative aspect-[16/10] rounded-3xl overflow-hidden border border-sky-500/35 bg-[#040914] shadow-[0_28px_70px_-20px_rgba(56,189,248,0.38)]">
              <GameThumbnailImage
                src={game.bannerImage ?? game.thumbnail}
                slug={game.slug}
                title={game.title}
                primaryCategory={game.primaryCategory}
                gameType={game.gameType}
                alt={game.title}
                loading="eager"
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
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-400/30 text-[11px] font-extrabold tracking-[0.16em] text-sky-300 uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              3D SPHERE PHYSICS &middot; 30 LEVELS
            </div>

            <div className="space-y-2.5">
              <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white leading-[1.04]">
                MARBLE RUSH 3D
              </h1>
              <p className="text-base text-slate-300 leading-relaxed">{game.description}</p>
            </div>

            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1629] border border-slate-800 text-xs font-semibold text-slate-200">
                <Compass className="w-3.5 h-3.5 text-sky-400" /> 120 Hz Rigid Physics
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1629] border border-slate-800 text-xs font-semibold text-slate-200">
                <Layers className="w-3.5 h-3.5 text-purple-400" /> 6 Worlds &middot; 30 Courses
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1629] border border-slate-800 text-xs font-semibold text-slate-200">
                <Palette className="w-3.5 h-3.5 text-amber-400" /> 8 PBR Marble Skins
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1629] border border-slate-800 text-xs font-semibold text-slate-200 capitalize">
                <User className="w-3.5 h-3.5 text-cyan-400" /> {game.playerMode}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1629] border border-slate-800 text-xs font-semibold text-amber-300">
                <Star className="w-3.5 h-3.5 fill-amber-300" /> {game.rating.toFixed(1)}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={handlePlayNow}
                className="flex-1 inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-black text-sm uppercase tracking-wider shadow-[0_10px_28px_-8px_rgba(56,189,248,0.75)] transition-colors"
              >
                <Play className="w-4 h-4 fill-slate-950" /> Play Now
              </button>
              <button
                type="button"
                onClick={handleToggleFavorite}
                disabled={favLoading}
                className={`inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border font-bold text-sm transition-colors ${
                  favorited
                    ? 'bg-rose-500/15 border-rose-400/50 text-rose-300'
                    : 'bg-[#0E172A] border-slate-700 hover:border-sky-400/50 text-slate-200'
                }`}
              >
                <Heart className={`w-4 h-4 ${favorited ? 'fill-rose-400 text-rose-400' : ''}`} />
                {favorited ? 'Favorited' : 'Favorite'}
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* LIVE BABYLON.JS GAME PLAYER */}
      <section ref={playerRef} className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="rounded-3xl border border-sky-500/25 bg-[#0A1120] overflow-hidden shadow-[0_24px_60px_-24px_rgba(56,189,248,0.3)]">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-[#080E1B]">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
              <span className="text-xs font-extrabold uppercase tracking-[0.14em] text-slate-200">
                Marble Rush 3D &middot; Real Sphere Momentum &amp; Collision Engine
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
              <div className="w-16 h-16 rounded-2xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center text-sky-300">
                <Gamepad2 className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-black text-white">Ready to Roll?</h2>
              <p className="text-sm text-slate-400 max-w-lg">{game.instructions}</p>
              <button
                type="button"
                onClick={handlePlayNow}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-black text-sm uppercase tracking-wider"
              >
                <Play className="w-4 h-4 fill-slate-950" /> Launch Marble Rush 3D
              </button>
            </div>
          )}
        </div>
      </section>

      {/* CONTROLS & 6 WORLDS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-2xl border border-slate-800 bg-[#0B1222] p-6 space-y-4">
          <div className="flex items-center gap-2 text-sky-400 text-xs font-extrabold uppercase tracking-wider">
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
                      className="px-2 py-0.5 rounded bg-slate-800 border border-slate-600 text-[11px] font-mono text-sky-300"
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
          <div className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
            6 Unique Worlds &middot; 30 Hand-Crafted Physics Tracks
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {WORLD_CARDS.map((w) => (
              <div key={w.num} className="p-3.5 rounded-xl bg-[#080E1B] border border-slate-800 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono font-bold" style={{ color: w.accent }}>
                  <span>WORLD {w.num}</span>
                  <span>{w.levels.split('·')[0].trim()}</span>
                </div>
                <div className="text-sm font-extrabold text-white">{w.name}</div>
                <p className="text-xs text-slate-400 leading-relaxed">{w.desc}</p>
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
                className="rounded-2xl border border-slate-800 bg-[#0B1222] overflow-hidden hover:border-sky-400/50 transition-colors"
              >
                <div className="aspect-[16/10] bg-[#070C18] overflow-hidden">
                  <GameThumbnailImage
                    src={item.thumbnail}
                    slug={item.slug}
                    title={item.title}
                    primaryCategory={item.primaryCategory}
                    gameType={item.gameType}
                    alt={item.title}
                    className="w-full h-full object-cover"
                  />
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
