'use client';

import type { GameRegistryEntry } from '@playgrid/shared-types';
import {
  ArrowLeft,
  ArrowRight,
  Cpu,
  Gauge,
  Heart,
  Keyboard,
  Laptop,
  Play,
  Shield,
  Smartphone,
  Tablet,
  Trophy,
  X,
} from 'lucide-react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';
import { GamePlayerClient } from '@/components/GamePlayerClient';
import { apiFetch } from '@/lib/api-client';
import { useAuthStore } from '@/store/useAuthStore';

const FEATURE_ITEMS = [
  {
    id: 'precision',
    eyebrow: 'VEHICLE DYNAMICS',
    title: 'Precision Driving',
    description:
      'Responsive throttle, braking, drift cornering, and boundary collision handling tuned for smooth high-speed lap runs.',
    image: '/apex-circuit/precision-driving.svg',
  },
  {
    id: 'camera',
    eyebrow: 'TRACKING OPTICS',
    title: 'Dynamic Camera',
    description:
      'Smooth Babylon.js chase camera tracks heading changes and vehicle speed so upcoming chicanes stay crisp in frame.',
    image: '/apex-circuit/dynamic-camera.svg',
  },
  {
    id: 'circuit',
    eyebrow: '10-GATE CIRCUIT',
    title: 'Racing Environment',
    description:
      'Navigate a floodlit circuit with 10 sequential checkpoint gates, perimeter walls, and live 3-lap split telemetry.',
    image: '/apex-circuit/racing-environment.svg',
  },
  {
    id: 'performance',
    eyebrow: 'GRAPHICS PIPELINE',
    title: 'Adaptive 3D Performance',
    description:
      'Built on WebGL 2 with optional WebGPU acceleration, Low/Medium/High quality presets, and adaptive resolution scaling.',
    image: '/apex-circuit/performance-engine.svg',
  },
];

function formatKeyLabel(key: string): string {
  if (key === 'ArrowUp') return '↑';
  if (key === 'ArrowDown') return '↓';
  if (key === 'ArrowLeft') return '←';
  if (key === 'ArrowRight') return '→';
  if (key === 'Space') return 'SPACE';
  return key.toUpperCase();
}

export function ApexCircuitExperience({
  game,
  similar,
}: {
  game: GameRegistryEntry;
  similar: GameRegistryEntry[];
}) {
  const router = useRouter();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const { user, token } = useAuthStore();

  const heroRef = useRef<HTMLElement>(null);
  const playerSectionRef = useRef<HTMLElement>(null);
  const [isTouch, setIsTouch] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [favorited, setFavorited] = useState(false);
  const [favLoading, setFavLoading] = useState(false);

  useEffect(() => {
    setIsTouch(window.matchMedia('(pointer: coarse)').matches);
  }, []);

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const heroRotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-3.2, 3.2]), {
    stiffness: 180,
    damping: 24,
  });
  const heroRotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [2.5, -2.5]), {
    stiffness: 180,
    damping: 24,
  });
  const carParallaxX = useSpring(useTransform(pointerX, [-0.5, 0.5], [14, -14]), {
    stiffness: 160,
    damping: 26,
  });
  const carParallaxY = useSpring(useTransform(pointerY, [-0.5, 0.5], [9, -9]), {
    stiffness: 160,
    damping: 26,
  });

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroScrollY = useTransform(scrollYProgress, [0, 1], [0, 48]);

  const handleHeroPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (prefersReducedMotion || isTouch) return;
    const rect = e.currentTarget.getBoundingClientRect();
    pointerX.set((e.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleHeroPointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  const launchInlinePlayer = () => {
    setPlaying(true);
    setTimeout(() => {
      playerSectionRef.current?.scrollIntoView({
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
      setFavorited(!favorited);
    } catch {
      // Non-fatal
    } finally {
      setFavLoading(false);
    }
  };

  // Prioritize related racing/3D titles first from real `similar` list
  const relatedGames = [...similar].sort((a, b) => {
    const aRace = a.categories.includes('racing') ? 1 : 0;
    const bRace = b.categories.includes('racing') ? 1 : 0;
    return bRace - aRace;
  });

  const tiltEnabled = !prefersReducedMotion && !isTouch;

  return (
    <div className="min-h-screen bg-[#070A10] text-slate-100 overflow-x-clip -mb-20 pb-12">
      {/* =====================================================================
          DEDICATED STICKY RACING SUB-NAVIGATION BAR
         ===================================================================== */}
      <div className="sticky top-14 z-30 bg-[#070A10]/92 backdrop-blur-md border-b border-slate-800/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-13 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/games"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-[#38BDF8] transition-colors shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Games</span>
            </Link>
            <span className="h-4 w-px bg-slate-800 hidden sm:block" aria-hidden="true" />
            <span className="hidden sm:inline text-xs font-black tracking-widest uppercase text-white truncate">
              APEX CIRCUIT
            </span>
          </div>

          <nav aria-label="Apex Circuit sections" className="hidden md:flex items-center gap-6 text-xs font-bold text-slate-400">
            <a href="#about" className="hover:text-[#38BDF8] transition-colors">
              About
            </a>
            <a href="#features" className="hover:text-[#38BDF8] transition-colors">
              Features
            </a>
            <a href="#controls" className="hover:text-[#38BDF8] transition-colors">
              Controls
            </a>
            {relatedGames.length > 0 && (
              <a href="#more-games" className="hover:text-[#38BDF8] transition-colors">
                More Games
              </a>
            )}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleToggleFavorite()}
              disabled={favLoading}
              aria-label="Favorite Apex Circuit 3D"
              className="w-8 h-8 rounded-lg bg-[#0F172A] border border-slate-800 hover:border-[#0284C7] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Heart
                className={`w-3.5 h-3.5 ${
                  favorited ? 'fill-[#38BDF8] text-[#38BDF8]' : 'text-slate-400'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={launchInlinePlayer}
              className="h-8 px-3.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-extrabold tracking-wide inline-flex items-center gap-1.5 shadow-[0_6px_16px_-4px_rgba(2,132,199,0.5)] transition-all cursor-pointer"
            >
              <Play className="w-3 h-3 fill-white" />
              <span>PLAY NOW</span>
            </button>
          </div>
        </div>
      </div>

      {/* =====================================================================
          HERO SECTION — FULL-WIDTH CINEMATIC 3D RACING SHOWCASE
         ===================================================================== */}
      <section
        ref={heroRef}
        onPointerMove={handleHeroPointerMove}
        onPointerLeave={handleHeroPointerLeave}
        className="relative min-h-[560px] sm:min-h-[620px] lg:min-h-[680px] flex items-center border-b border-slate-800/80 overflow-hidden bg-[#070A10]"
      >
        {/* Full-Width 3D Automotive Environment Backdrop */}
        <motion.div
          style={prefersReducedMotion ? undefined : { y: heroScrollY }}
          className="absolute inset-0 pointer-events-none"
        >
          <div
            style={tiltEnabled ? { perspective: 1300 } : undefined}
            className="w-full h-full flex items-center justify-end"
          >
            <motion.div
              style={
                tiltEnabled
                  ? {
                      rotateX: heroRotateX,
                      rotateY: heroRotateY,
                      x: carParallaxX,
                      y: carParallaxY,
                      transformStyle: 'preserve-3d',
                    }
                  : undefined
              }
              className="w-full h-full"
            >
              <img
                src="/apex-circuit/hero-car.svg"
                alt="Apex Circuit 3D GT racing car angled on floodlit circuit"
                className="w-full h-full object-cover object-center lg:object-right scale-[1.06] opacity-90"
              />
            </motion.div>
          </div>
        </motion.div>

        {/* Left & Bottom Cinematic Contrast Vignettes (Monochromatic Charcoal) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#070A10] via-[#070A10]/85 to-[#070A10]/20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#070A10] to-transparent"
        />

        {/* Hero Typography & Actions */}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20 w-full">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="max-w-xl space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#0F172A]/90 border border-[#0284C7]/50 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#38BDF8]">
              <Gauge className="w-3.5 h-3.5" />
              <span>3D RACING EXPERIENCE</span>
            </div>

            <div className="space-y-3">
              <h1 className="text-4xl sm:text-6xl lg:text-[4.25rem] font-black tracking-tight text-white leading-[0.98]">
                APEX <span className="text-[#38BDF8]">CIRCUIT</span>
              </h1>
              <p className="text-base sm:text-xl text-slate-300 font-medium leading-relaxed">
                Push your limits. Master every turn. Own the circuit.
              </p>
            </div>

            {/* Verified Specs Strip */}
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
              <span className="px-3 py-1.5 rounded-lg bg-[#0F172A]/90 border border-slate-700 text-white">
                3D Racing
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-[#0F172A]/90 border border-slate-700 text-[#7DD3FC]">
                Single Player
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-[#0F172A]/90 border border-slate-700 text-slate-300">
                WASD / Arrows · Space Drift
              </span>
            </div>

            {/* Main & Secondary CTAs */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 pt-2">
              <motion.button
                type="button"
                onClick={launchInlinePlayer}
                whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                whileTap={prefersReducedMotion ? undefined : { y: 1 }}
                className="w-full sm:w-auto h-13 px-8 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-black tracking-wider inline-flex items-center justify-center gap-2.5 shadow-[0_6px_0_#075985,0_18px_36px_-8px_rgba(2,132,199,0.6)] transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>PLAY NOW</span>
              </motion.button>

              <a
                href="#about"
                className="w-full sm:w-auto h-13 px-7 rounded-xl bg-[#0F172A]/90 hover:bg-[#1E293B] border border-slate-700 hover:border-[#0284C7] text-slate-200 hover:text-white text-sm font-extrabold tracking-wider inline-flex items-center justify-center gap-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
              >
                <span>EXPLORE GAME</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      {/* =====================================================================
          INLINE GAMEPLAY CONTAINER (LAZY-INITIALIZED ONLY ON PLAY NOW)
         ===================================================================== */}
      <section
        id="race-stage"
        ref={playerSectionRef}
        aria-label="Apex Circuit 3D Gameplay Viewport"
        className="max-w-7xl mx-auto px-4 sm:px-6 pt-10"
      >
        {playing ? (
          <div className="rounded-[2rem] p-3 sm:p-5 bg-[#0B111E] border border-[#0284C7]/50 shadow-[0_32px_72px_-20px_rgba(2,132,199,0.3)] space-y-4">
            <div className="flex items-center justify-between gap-3 px-1">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-[#38BDF8]">
                <span className="w-2 h-2 rounded-full bg-[#38BDF8] animate-pulse" />
                <span>Live Track Session · Babylon.js Runtime</span>
              </div>
              <button
                type="button"
                onClick={() => setPlaying(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-[#0284C7] text-xs font-bold text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Close Viewport
              </button>
            </div>

            <GamePlayerClient
              game={game}
              theme="dark-racing"
              onExit={() => setPlaying(false)}
            />
          </div>
        ) : (
          <div className="rounded-[2rem] bg-[#0B111E] border border-slate-800/90 p-5 sm:p-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-[0_24px_54px_-24px_rgba(0,0,0,0.85)]">
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-[#38BDF8]">
                INSTANT BROWSER TELEMETRY
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                Ready on the Starting Grid
              </h2>
              <p className="text-sm text-slate-400 max-w-2xl">
                Launch the live Babylon.js 3D racing circuit directly inside this showcase with pause, restart, fullscreen, audio, and WebGL 2 / WebGPU graphics scaling.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <button
                type="button"
                onClick={launchInlinePlayer}
                className="w-full sm:w-auto h-11 px-6 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-black tracking-wider inline-flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(2,132,199,0.5)] transition-all cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>START RACE HERE</span>
              </button>
              <Link
                href={`/play/${game.slug}`}
                className="w-full sm:w-auto h-11 px-5 rounded-xl bg-[#111827] hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Open Full Player</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* =====================================================================
          RACING GAME INFORMATION PANEL (#about)
         ===================================================================== */}
      <section id="about" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-20 scroll-mt-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Narrative */}
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center px-3 py-1 rounded-lg bg-[#0F172A] border border-slate-800 text-[11px] font-extrabold uppercase tracking-widest text-[#38BDF8]">
              CIRCUIT BRIEFING
            </div>
            <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight leading-tight">
              Built for the Need for Speed
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              {game.description}
            </p>
            <div className="rounded-2xl bg-[#0B111E] border border-slate-800/90 p-5 space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#38BDF8]">
                Track Objective
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">{game.instructions}</p>
            </div>
          </div>

          {/* Right Architectural Telemetry Panels (Supported Metadata Only) */}
          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[#0B111E] border border-slate-800/90 p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
                <Trophy className="w-4 h-4 text-[#38BDF8]" />
                <span>Categories</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {game.categories.map((cat) => (
                  <Link
                    key={cat}
                    href={`/category/${cat}`}
                    className="px-2.5 py-1 rounded-lg bg-[#0F172A] border border-slate-700 hover:border-[#0284C7] text-xs font-bold text-slate-200 hover:text-[#38BDF8] capitalize transition-colors"
                  >
                    {cat.replace('-', ' ')}
                  </Link>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#0B111E] border border-slate-800/90 p-5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
                <Shield className="w-4 h-4 text-[#38BDF8]" />
                <span>Game Mode</span>
              </div>
              <p className="text-lg font-black text-white capitalize">
                {game.playerMode === 'singleplayer' ? 'Single Player' : game.playerMode}
              </p>
              <p className="text-xs text-slate-400">
                3-Lap Timed Time Trial · 10 Checkpoints
              </p>
            </div>

            <div className="rounded-2xl bg-[#0B111E] border border-slate-800/90 p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
                <Cpu className="w-4 h-4 text-[#38BDF8]" />
                <span>Graphics Architecture</span>
              </div>
              <p className="text-base font-black text-white">
                Babylon.js · WebGL 2
                {game.launchConfig.supportsWebGPU ? ' + WebGPU' : ''}
              </p>
              <p className="text-xs text-slate-400">
                Low, Medium &amp; High presets with adaptive resolution scaling.
              </p>
            </div>

            <div className="rounded-2xl bg-[#0B111E] border border-slate-800/90 p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
                <Laptop className="w-4 h-4 text-[#38BDF8]" />
                <span>Supported Platforms</span>
              </div>
              <div className="flex items-center gap-3 text-slate-200">
                {game.supportedDevices.includes('desktop') && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-[#0F172A] border border-slate-700 px-2.5 py-1.5 rounded-lg">
                    <Laptop className="w-3.5 h-3.5 text-[#38BDF8]" />
                    Desktop
                  </span>
                )}
                {game.supportedDevices.includes('tablet') && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-[#0F172A] border border-slate-700 px-2.5 py-1.5 rounded-lg">
                    <Tablet className="w-3.5 h-3.5 text-[#38BDF8]" />
                    Tablet
                  </span>
                )}
                {game.supportedDevices.includes('mobile') && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-[#0F172A] border border-slate-700 px-2.5 py-1.5 rounded-lg">
                    <Smartphone className="w-3.5 h-3.5 text-[#38BDF8]" />
                    Mobile
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          3D FEATURE SHOWCASE (#features)
         ===================================================================== */}
      <section
        id="features"
        className="py-16 sm:py-20 bg-[#0B111E] border-y border-slate-800/80 scroll-mt-24"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center px-3 py-1 rounded-lg bg-[#0F172A] border border-slate-800 text-[11px] font-extrabold uppercase tracking-widest text-[#38BDF8]">
              TRACK TELEMETRY &amp; SYSTEMS
            </div>
            <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              Engineered for the Circuit
            </h2>
            <p className="text-sm sm:text-base text-slate-400">
              Built directly on the PlayGrid Babylon.js runtime for responsive driving and crisp visual telemetry.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {FEATURE_ITEMS.map((item, idx) => (
              <motion.article
                key={item.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.35, delay: idx * 0.06 }}
                whileHover={prefersReducedMotion ? undefined : { y: -4 }}
                className="group rounded-[1.75rem] bg-[#070A10] border border-slate-800 hover:border-[#0284C7]/70 overflow-hidden shadow-[0_20px_44px_-24px_rgba(0,0,0,0.8)] transition-all"
              >
                <div className="relative aspect-[16/9.5] overflow-hidden bg-[#05080D]">
                  <img
                    src={item.image}
                    alt={item.title}
                    loading="lazy"
                    className="w-full h-full object-cover scale-[1.02] group-hover:scale-[1.06] transition-transform duration-500"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070A10] via-transparent to-transparent opacity-65"
                  />
                </div>
                <div className="p-6 space-y-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#38BDF8]">
                    {item.eyebrow}
                  </span>
                  <h3 className="text-xl font-black text-white">{item.title}</h3>
                  <p className="text-sm text-slate-400 leading-relaxed">{item.description}</p>
                </div>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          CONTROLS SECTION — DIMENSIONAL KEYCAPS + TOUCH ILLUSTRATION (#controls)
         ===================================================================== */}
      <section id="controls" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-20 scroll-mt-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 rounded-[1.75rem] bg-[#0B111E] border border-slate-800 p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-[#38BDF8]">
                  <Keyboard className="w-3.5 h-3.5" />
                  <span>KEYBOARD MAPPING</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  Cockpit Controls
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {game.controls.map((ctrl) => (
                <div
                  key={ctrl.action}
                  className="rounded-2xl bg-[#070A10] border border-slate-800/90 p-4 flex flex-col justify-between gap-3"
                >
                  <span className="text-sm font-bold text-slate-200">{ctrl.action}</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {ctrl.keys.map((keyLabel) => (
                      <kbd
                        key={keyLabel}
                        className="min-w-[38px] h-9 px-2.5 inline-flex items-center justify-center rounded-lg bg-[#111827] border border-slate-700 text-xs font-mono font-extrabold text-[#38BDF8] shadow-[0_4px_0_#020617,inset_0_1px_0_rgba(255,255,255,0.12)]"
                      >
                        {formatKeyLabel(keyLabel)}
                      </kbd>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Mobile Touch Controls Illustration */}
          <div className="lg:col-span-5 rounded-[1.75rem] bg-[#0B111E] border border-slate-800 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-[#38BDF8]">
                <Smartphone className="w-3.5 h-3.5" />
                <span>TOUCH COCKPIT</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                Mobile &amp; Tablet Ready
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                On touch devices, dedicated steering pads and pedal buttons appear automatically over the live canvas.
              </p>
            </div>

            {/* Clean Dimensional Touch Layout Illustration */}
            <div
              aria-hidden="true"
              className="rounded-2xl bg-[#070A10] border border-slate-800 p-4 space-y-4"
            >
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                <span>TOUCH HUD OVERLAY</span>
                <span className="text-[#38BDF8]">AUTO-DETECTED</span>
              </div>
              <div className="flex items-end justify-between gap-4 pt-3">
                <div className="flex gap-2">
                  <span className="w-12 h-12 rounded-xl bg-[#111827] border border-slate-700 text-slate-200 font-bold flex items-center justify-center shadow-[0_4px_0_#020617]">
                    ◀
                  </span>
                  <span className="w-12 h-12 rounded-xl bg-[#111827] border border-slate-700 text-slate-200 font-bold flex items-center justify-center shadow-[0_4px_0_#020617]">
                    ▶
                  </span>
                </div>
                <div className="flex gap-2">
                  <span className="w-14 h-12 rounded-xl bg-[#0F172A] border border-slate-700 text-slate-300 text-[10px] font-extrabold flex items-center justify-center shadow-[0_4px_0_#020617]">
                    BRAKE
                  </span>
                  <span className="w-14 h-12 rounded-xl bg-[#0284C7] border border-[#38BDF8]/60 text-white text-[10px] font-extrabold flex items-center justify-center shadow-[0_4px_0_#075985]">
                    GAS
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          MORE GAMES TO EXPLORE (#more-games)
         ===================================================================== */}
      {relatedGames.length > 0 && (
        <section
          id="more-games"
          className="border-t border-slate-800/80 bg-[#0B111E]/70 py-16 sm:py-20 scroll-mt-24"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="flex items-end justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-[11px] font-extrabold uppercase tracking-widest text-[#38BDF8]">
                  NEXT ON THE GRID
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  More Games to Explore
                </h2>
              </div>
              <Link
                href="/games"
                className="text-xs font-extrabold text-[#38BDF8] hover:text-white inline-flex items-center gap-1.5 transition-colors"
              >
                <span>All Games</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {relatedGames.map((item) => (
                <Link
                  key={item.id}
                  href={`/games/${item.slug}`}
                  className="group rounded-[1.5rem] bg-[#070A10] border border-slate-800 hover:border-[#0284C7] overflow-hidden shadow-[0_18px_36px_-20px_rgba(0,0,0,0.85)] hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between"
                >
                  <div className="relative aspect-[16/10] bg-[#0F172A] overflow-hidden">
                    <img
                      src={item.thumbnail}
                      alt={item.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="p-4 space-y-1.5">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#38BDF8] capitalize">
                      {item.primaryCategory.replace('-', ' ')} · {item.gameType.toUpperCase()}
                    </div>
                    <h3 className="font-extrabold text-base text-white group-hover:text-[#38BDF8] truncate transition-colors">
                      {item.title}
                    </h3>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
