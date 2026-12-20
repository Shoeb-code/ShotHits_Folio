'use client';

import {
  GameLoader,
  buildGraphicsSettings,
  detectMobileDevice,
  detectWebGPUSupport,
  type GameHudState,
  type GameInstance,
  type PerformanceMetrics,
} from '@playgrid/game-sdk';
import type { GameRegistryEntry, GraphicsBackend, GraphicsQuality } from '@playgrid/shared-types';
import { Badge, Button, Dialog, SurfaceCard } from '@playgrid/ui';
import {
  Copy,
  HelpCircle,
  LogOut,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { COLYSEUS_URL, apiFetch } from '@/lib/api-client';
import { useAuthStore } from '@/store/useAuthStore';
import { usePlayerPrefsStore } from '@/store/usePlayerPrefsStore';

function createConfiguredLoader(): GameLoader {
  const allowedOrigins = (process.env.NEXT_PUBLIC_ALLOWED_GAME_ORIGINS ?? 'http://localhost:3000,https://cdn.playgrid.gg')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (typeof window !== 'undefined' && !allowedOrigins.includes(window.location.origin)) {
    allowedOrigins.push(window.location.origin);
  }

  const loader = new GameLoader(allowedOrigins);

  loader.registerInternal('apex-circuit-3d', async () => {
    const mod = await import('@playgrid/game-racing-3d');
    return mod.createRacing3DGame;
  });
  loader.registerInternal('stratos-runner-3d', async () => {
    const mod = await import('@playgrid/game-endless-runner');
    return mod.createEndlessRunnerGame;
  });
  loader.registerInternal('robot-balance-3d', async () => {
    const mod = await import('@playgrid/game-robot-balance');
    return mod.createRobotBalanceGame;
  });
  loader.registerInternal('mathbot-rush-3d', async () => {
    const mod = await import('@playgrid/game-mathbot-rush');
    return mod.createMathBotRushGame;
  });
  loader.registerInternal('marble-rush-3d', async () => {
    const mod = await import('@playgrid/game-marble-rush');
    return mod.createMarbleRushGame;
  });
  loader.registerInternal('strike-sector-arena', async () => {
    const mod = await import('@playgrid/game-multiplayer-arena');
    return mod.createMultiplayerArenaGame;
  });

  return loader;
}

export function GamePlayerClient({
  game,
  theme = 'default',
  onExit,
}: {
  game: GameRegistryEntry;
  theme?: 'default' | 'dark-racing';
  onExit?: () => void;
}) {
  const isDarkRacing = theme === 'dark-racing';
  const router = useRouter();
  const searchParams = useSearchParams();
  const stageRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const loaderRef = useRef<GameLoader | null>(null);
  const instanceRef = useRef<GameInstance | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const latestScoreRef = useRef<number>(0);

  const { user, token } = useAuthStore();
  const prefs = usePlayerPrefsStore();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [webGpuSupported, setWebGpuSupported] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [hud, setHud] = useState<GameHudState>({});
  const [metrics, setMetrics] = useState<PerformanceMetrics | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const mpMode =
    (searchParams.get('mode') as 'matchmaking' | 'private_create' | 'private_join') ?? 'matchmaking';
  const mpRoomCode = searchParams.get('roomCode') ?? undefined;

  useEffect(() => {
    setIsTouchDevice(detectMobileDevice());
    void detectWebGPUSupport().then((ok) => {
      setWebGpuSupported(ok);
      if (ok && detectMobileDevice()) {
        prefs.setQuality('low');
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const endTrackingSession = useCallback(async () => {
    const sid = sessionIdRef.current;
    if (!sid) return;
    sessionIdRef.current = null;
    const durationSeconds = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    try {
      await apiFetch('/api/sessions/end', {
        method: 'POST',
        token,
        body: JSON.stringify({
          sessionId: sid,
          durationSeconds,
          score: latestScoreRef.current || undefined,
        }),
      });
    } catch {
      // Non-fatal on unload
    }
  }, [token]);

  const bootGame = useCallback(async () => {
    if (!stageRef.current) return;
    setLoading(true);
    setErrorMsg(null);
    setPaused(false);
    setHud({});

    if (!loaderRef.current) {
      loaderRef.current = createConfiguredLoader();
    }

    try {
      const sess = await apiFetch<{ session: { id: string } }>('/api/sessions/start', {
        method: 'POST',
        token,
        body: JSON.stringify({ gameSlug: game.slug }),
      }).catch(() => null);
      if (sess?.session?.id) {
        sessionIdRef.current = sess.session.id;
        startedAtRef.current = Date.now();
      }

      const graphics = buildGraphicsSettings(
        prefs.quality,
        prefs.preferredBackend,
        prefs.adaptiveResolution
      );

      const instance = await loaderRef.current.loadAndInit(game, {
        container: stageRef.current,
        graphics,
        muted: prefs.muted,
        volume: prefs.volume,
        multiplayer:
          game.playerMode === 'multiplayer' || game.playerMode === 'both'
            ? {
                serverUrl: COLYSEUS_URL,
                mode: mpMode,
                roomCode: mpRoomCode,
                username: user?.username ?? `Guest-${Math.floor(100 + Math.random() * 899)}`,
                token: token ?? undefined,
              }
            : undefined,
        onReady: () => {
          setLoading(false);
        },
        onHudUpdate: (nextHud) => {
          if (typeof nextHud.score === 'number') {
            latestScoreRef.current = nextHud.score;
          }
          setHud(nextHud);
        },
        onScore: (score) => {
          latestScoreRef.current = score;
          if (token && game.playerMode !== 'multiplayer') {
            void apiFetch('/api/scores', {
              method: 'POST',
              token,
              body: JSON.stringify({
                gameSlug: game.slug,
                score,
                sessionId: sessionIdRef.current ?? undefined,
              }),
            }).catch(() => undefined);
          }
        },
        onGameOver: (finalScore) => {
          latestScoreRef.current = finalScore;
        },
        onMetrics: (m) => setMetrics(m),
        onError: (err) => {
          setErrorMsg(err.message);
          setLoading(false);
        },
      });

      instanceRef.current = instance;
      instance.start();
      setLoading(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to initialize game runtime');
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.slug, mpMode, mpRoomCode]);

  useEffect(() => {
    void bootGame();

    const handleFullscreenChange = () => {
      setFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      void endTrackingSession();
      void loaderRef.current?.disposeActive();
      instanceRef.current = null;
    };
  }, [bootGame, endTrackingSession]);

  const handleTogglePause = () => {
    const inst = instanceRef.current;
    if (!inst) return;
    if (paused) {
      inst.resume();
      setPaused(false);
    } else {
      inst.pause();
      setPaused(true);
    }
  };

  const handleRestart = () => {
    setPaused(false);
    instanceRef.current?.restart();
  };

  const handleExit = async () => {
    await endTrackingSession();
    await loaderRef.current?.disposeActive();
    instanceRef.current = null;
    if (onExit) {
      onExit();
      return;
    }
    router.push(`/games/${game.slug}`);
  };

  const handleToggleFullscreen = async () => {
    if (!wrapperRef.current) return;
    if (!document.fullscreenElement) {
      await wrapperRef.current.requestFullscreen().catch(() => undefined);
    } else {
      await document.exitFullscreen().catch(() => undefined);
    }
  };

  const applyQuality = (q: GraphicsQuality) => {
    prefs.setQuality(q);
    const next = buildGraphicsSettings(q, prefs.preferredBackend, prefs.adaptiveResolution);
    instanceRef.current?.setGraphics?.(next);
  };

  const applyBackend = (backend: GraphicsBackend) => {
    prefs.setPreferredBackend(backend);
  };

  const toggleMute = () => {
    const next = !prefs.muted;
    prefs.setMuted(next);
    instanceRef.current?.setMuted?.(next, prefs.volume);
  };

  const handleCopyRoomCode = () => {
    if (!hud.roomCode) return;
    void navigator.clipboard.writeText(hud.roomCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  return (
    <div
      ref={wrapperRef}
      className={
        isDarkRacing
          ? 'w-full space-y-4'
          : 'max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4'
      }
    >
      {/* Top Player Control Bar */}
      <SurfaceCard
        className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
          isDarkRacing
            ? '!bg-[#0B111E] !border-slate-800 !shadow-[0_18px_40px_-16px_rgba(0,0,0,0.8)] text-white'
            : ''
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleExit()}
            title="Exit game"
            className={isDarkRacing ? '!text-slate-200 hover:!bg-slate-800 hover:!text-[#38BDF8]' : ''}
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Exit</span>
          </Button>
          <div className={`h-5 w-px ${isDarkRacing ? 'bg-slate-800' : 'bg-[#E7E1FA]'}`} />
          <div className="min-w-0">
            <h1 className={`text-sm sm:text-base font-bold truncate ${isDarkRacing ? 'text-white' : 'text-[#1E1B4B]'}`}>
              {game.title}
            </h1>
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span className="uppercase">{game.engine}</span>
              {metrics && (
                <>
                  <span>·</span>
                  <span className="font-mono font-semibold text-[#38BDF8]">{metrics.fps} FPS</span>
                  <span>·</span>
                  <span className="uppercase font-mono">{metrics.backend}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {hud.roomCode && (
            <button
              type="button"
              onClick={handleCopyRoomCode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-xs font-mono text-emerald-300 cursor-pointer"
              title="Copy private room code"
            >
              <Users className="w-3.5 h-3.5" />
              {hud.roomCode}
              <Copy className="w-3 h-3" />
              {copiedCode && <span className="text-[10px]">Copied</span>}
            </button>
          )}

          <Button variant="secondary" size="sm" onClick={handleTogglePause} title="Pause / Resume">
            {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </Button>

          <Button variant="secondary" size="sm" onClick={handleRestart} title="Restart game">
            <RotateCcw className="w-4 h-4" />
          </Button>

          <Button variant="secondary" size="sm" onClick={toggleMute} title={prefs.muted ? 'Unmute' : 'Mute'}>
            {prefs.muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </Button>

          {game.gameType === '3d' && (
            <Button variant="secondary" size="sm" onClick={() => setShowSettings(true)} title="Graphics settings">
              <Settings className="w-4 h-4" />
            </Button>
          )}

          <Button variant="secondary" size="sm" onClick={() => setShowHelp(true)} title="Game instructions">
            <HelpCircle className="w-4 h-4" />
          </Button>

          <Button variant="secondary" size="sm" onClick={() => void handleToggleFullscreen()} title="Fullscreen">
            {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </Button>
        </div>
      </SurfaceCard>

      {/* Main Game Viewport */}
      <div
        className={`relative rounded-3xl overflow-hidden bg-black aspect-[16/10] sm:aspect-video w-full shadow-2xl ${
          isDarkRacing
            ? 'border border-[#0284C7]/45 shadow-[0_30px_70px_-20px_rgba(2,132,199,0.3)]'
            : 'border border-white/10'
        }`}
      >
        <div ref={stageRef} className="w-full h-full" />

        {/* Live Telemetry Overlay (skip generic overlay for games that render their own custom HUD) */}
        {!loading &&
          !errorMsg &&
          game.slug !== 'apex-circuit-3d' &&
          game.slug !== 'stratos-runner-3d' &&
          game.slug !== 'robot-balance-3d' &&
          game.slug !== 'mathbot-rush-3d' &&
          game.slug !== 'marble-rush-3d' && (
          <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {typeof hud.score === 'number' && (
                <div className="px-3 py-1.5 rounded-xl bg-black/65 backdrop-blur-md border border-white/10 text-xs font-mono text-white">
                  SCORE <span className="text-indigo-300 font-bold">{hud.score.toLocaleString()}</span>
                </div>
              )}
              {typeof hud.speedKmh === 'number' && (
                <div className="px-3 py-1.5 rounded-xl bg-black/65 backdrop-blur-md border border-white/10 text-xs font-mono text-white">
                  {hud.speedKmh} KM/H
                </div>
              )}
              {typeof hud.lap === 'number' && (
                <div className="px-3 py-1.5 rounded-xl bg-black/65 backdrop-blur-md border border-white/10 text-xs font-mono text-emerald-300">
                  LAP {hud.lap}/{hud.totalLaps ?? 3}
                </div>
              )}
              {typeof hud.coins === 'number' && (
                <div className="px-3 py-1.5 rounded-xl bg-black/65 backdrop-blur-md border border-white/10 text-xs font-mono text-amber-300">
                  CORES {hud.coins}
                </div>
              )}
              {typeof hud.health === 'number' && (
                <div className="px-3 py-1.5 rounded-xl bg-black/65 backdrop-blur-md border border-white/10 text-xs font-mono text-emerald-300">
                  HP {hud.health}/{hud.maxHealth ?? 100}
                </div>
              )}
              {typeof hud.timeRemainingSec === 'number' && (
                <div className="px-3 py-1.5 rounded-xl bg-black/65 backdrop-blur-md border border-white/10 text-xs font-mono text-amber-300">
                  {hud.timeRemainingSec}s
                </div>
              )}
            </div>

            {hud.leaderboard && hud.leaderboard.length > 0 && (
              <div className="hidden sm:block w-52 rounded-xl bg-black/65 backdrop-blur-md border border-white/10 p-2.5 text-[11px] space-y-1">
                <div className="text-slate-400 font-semibold uppercase tracking-wider">Match Scoreboard</div>
                {hud.leaderboard.slice(0, 5).map((p) => (
                  <div key={p.username} className="flex items-center justify-between text-slate-200">
                    <span className={p.isSelf ? 'text-indigo-300 font-semibold truncate' : 'truncate'}>
                      {p.username}
                    </span>
                    <span className="font-mono">{p.score}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Loading Overlay */}
        {loading && (
          <div className="absolute inset-0 bg-[#0A0D14]/95 flex flex-col items-center justify-center gap-4 p-6 text-center">
            <div className="w-12 h-12 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
            <div>
              <h2 className="text-lg font-bold text-white">Initializing {game.title}</h2>
              <p className="text-xs text-slate-400 mt-1">
                Lazy-loading {game.engine.toUpperCase()} runtime and assets...
              </p>
            </div>
          </div>
        )}

        {/* Error Overlay */}
        {errorMsg && (
          <div className="absolute inset-0 bg-[#0A0D14]/95 flex flex-col items-center justify-center gap-4 p-6 text-center">
            <Badge variant="rose">Runtime Error</Badge>
            <h2 className="text-lg font-bold text-white max-w-md">{errorMsg}</h2>
            <div className="flex gap-3">
              <Button onClick={() => void bootGame()}>Retry Connection</Button>
              <Button variant="secondary" onClick={() => void handleExit()}>
                Back to Details
              </Button>
            </div>
          </div>
        )}

        {/* Pause / Game Over Overlay (skip generic modal for Apex Circuit 3D & Stratos Runner 3D) */}
        {(paused || hud.isGameOver) &&
          !loading &&
          !errorMsg &&
          game.slug !== 'apex-circuit-3d' &&
          game.slug !== 'stratos-runner-3d' &&
          game.slug !== 'robot-balance-3d' &&
          game.slug !== 'mathbot-rush-3d' &&
          game.slug !== 'marble-rush-3d' && (
          <div className="absolute inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-6">
            <SurfaceCard className="p-6 max-w-sm w-full text-center space-y-4">
              <h2 className="text-2xl font-extrabold text-[#1E1B4B]">
                {hud.isGameOver ? (hud.winnerName ? `${hud.winnerName} Wins!` : 'Run Complete') : 'Game Paused'}
              </h2>
              {typeof hud.score === 'number' && (
                <p className="text-sm text-slate-600">
                  Final Score: <span className="font-mono font-bold text-violet-700">{hud.score.toLocaleString()}</span>
                </p>
              )}
              <div className="flex flex-col gap-2.5 pt-2">
                {paused && !hud.isGameOver && (
                  <Button onClick={handleTogglePause}>Resume Game</Button>
                )}
                <Button variant={paused && !hud.isGameOver ? 'secondary' : 'primary'} onClick={handleRestart}>
                  Play Again
                </Button>
                <Button variant="ghost" onClick={() => void handleExit()}>
                  Exit to Platform
                </Button>
              </div>
            </SurfaceCard>
          </div>
        )}

        {/* Mobile Touch Controls Overlay (custom-UI 3D games manage their own touch controls) */}
        {isTouchDevice &&
          !loading &&
          !paused &&
          !errorMsg &&
          game.slug !== 'apex-circuit-3d' &&
          game.slug !== 'stratos-runner-3d' &&
          game.slug !== 'robot-balance-3d' &&
          game.slug !== 'mathbot-rush-3d' &&
          game.slug !== 'marble-rush-3d' && (
          <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between pointer-events-auto">
            {game.slug === 'apex-circuit-3d' ? (
              <>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onTouchStart={() => instanceRef.current?.setTouchInput?.({ steer: -1 })}
                    onTouchEnd={() => instanceRef.current?.setTouchInput?.({ steer: 0 })}
                    className="w-14 h-14 rounded-2xl bg-black/60 border border-white/20 text-white font-bold"
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    onTouchStart={() => instanceRef.current?.setTouchInput?.({ steer: 1 })}
                    onTouchEnd={() => instanceRef.current?.setTouchInput?.({ steer: 0 })}
                    className="w-14 h-14 rounded-2xl bg-black/60 border border-white/20 text-white font-bold"
                  >
                    ▶
                  </button>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onTouchStart={() => instanceRef.current?.setTouchInput?.({ brake: 1 })}
                    onTouchEnd={() => instanceRef.current?.setTouchInput?.({ brake: 0 })}
                    className="w-16 h-14 rounded-2xl bg-rose-600/70 border border-white/20 text-white text-xs font-bold"
                  >
                    BRAKE
                  </button>
                  <button
                    type="button"
                    onTouchStart={() => instanceRef.current?.setTouchInput?.({ throttle: 1 })}
                    onTouchEnd={() => instanceRef.current?.setTouchInput?.({ throttle: 0 })}
                    className="w-16 h-14 rounded-2xl bg-emerald-600/70 border border-white/20 text-white text-xs font-bold"
                  >
                    GAS
                  </button>
                </div>
              </>
            ) : game.slug === 'stratos-runner-3d' ? (
              <>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => instanceRef.current?.setTouchInput?.({ laneDelta: -1 })}
                    className="w-14 h-14 rounded-2xl bg-black/60 border border-white/20 text-white font-bold"
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    onClick={() => instanceRef.current?.setTouchInput?.({ laneDelta: 1 })}
                    className="w-14 h-14 rounded-2xl bg-black/60 border border-white/20 text-white font-bold"
                  >
                    ▶
                  </button>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => instanceRef.current?.setTouchInput?.({ slide: true })}
                    className="w-16 h-14 rounded-2xl bg-amber-600/70 border border-white/20 text-white text-xs font-bold"
                  >
                    SLIDE
                  </button>
                  <button
                    type="button"
                    onClick={() => instanceRef.current?.setTouchInput?.({ jump: true })}
                    className="w-16 h-14 rounded-2xl bg-indigo-600/70 border border-white/20 text-white text-xs font-bold"
                  >
                    JUMP
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-1">
                  <div />
                  <button
                    type="button"
                    onTouchStart={() => instanceRef.current?.setTouchInput?.({ moveY: -1 })}
                    onTouchEnd={() => instanceRef.current?.setTouchInput?.({ moveY: 0 })}
                    className="w-11 h-11 rounded-xl bg-black/60 border border-white/20 text-white text-xs"
                  >
                    ▲
                  </button>
                  <div />
                  <button
                    type="button"
                    onTouchStart={() => instanceRef.current?.setTouchInput?.({ moveX: -1 })}
                    onTouchEnd={() => instanceRef.current?.setTouchInput?.({ moveX: 0 })}
                    className="w-11 h-11 rounded-xl bg-black/60 border border-white/20 text-white text-xs"
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    onTouchStart={() => instanceRef.current?.setTouchInput?.({ moveY: 1 })}
                    onTouchEnd={() => instanceRef.current?.setTouchInput?.({ moveY: 0 })}
                    className="w-11 h-11 rounded-xl bg-black/60 border border-white/20 text-white text-xs"
                  >
                    ▼
                  </button>
                  <button
                    type="button"
                    onTouchStart={() => instanceRef.current?.setTouchInput?.({ moveX: 1 })}
                    onTouchEnd={() => instanceRef.current?.setTouchInput?.({ moveX: 0 })}
                    className="w-11 h-11 rounded-xl bg-black/60 border border-white/20 text-white text-xs"
                  >
                    ▶
                  </button>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onTouchStart={() => instanceRef.current?.setTouchInput?.({ dash: true })}
                    onTouchEnd={() => instanceRef.current?.setTouchInput?.({ dash: false })}
                    className="w-14 h-14 rounded-2xl bg-amber-600/70 border border-white/20 text-white text-xs font-bold"
                  >
                    DASH
                  </button>
                  <button
                    type="button"
                    onTouchStart={() => instanceRef.current?.setTouchInput?.({ fire: true })}
                    onTouchEnd={() => instanceRef.current?.setTouchInput?.({ fire: false })}
                    className="w-16 h-14 rounded-2xl bg-indigo-600/70 border border-white/20 text-white text-xs font-bold"
                  >
                    FIRE
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Graphics Settings Dialog */}
      <Dialog open={showSettings} onClose={() => setShowSettings(false)} title="3D Graphics & Performance">
        <div className="space-y-5 text-sm">
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Quality Preset
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['low', 'medium', 'high'] as const).map((q) => (
                <Button
                  key={q}
                  variant={prefs.quality === q ? 'primary' : 'secondary'}
                  onClick={() => applyQuality(q)}
                  className="capitalize"
                >
                  {q}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#F8F6FF] border border-[#E7E1FA]">
            <div>
              <div className="font-semibold text-[#1E1B4B]">Adaptive Resolution</div>
              <div className="text-xs text-slate-500">Automatically adjusts render scale to hold smooth frame rates</div>
            </div>
            <input
              type="checkbox"
              checked={prefs.adaptiveResolution}
              onChange={(e) => {
                prefs.setAdaptiveResolution(e.target.checked);
                instanceRef.current?.setGraphics?.({ adaptiveResolution: e.target.checked });
              }}
              className="w-4 h-4 accent-indigo-500"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Rendering Backend (Requires Restart)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant={prefs.preferredBackend === 'webgl2' ? 'primary' : 'secondary'}
                onClick={() => applyBackend('webgl2')}
              >
                WebGL 2 (Baseline)
              </Button>
              <Button
                variant={prefs.preferredBackend === 'webgpu' ? 'primary' : 'secondary'}
                disabled={!webGpuSupported}
                onClick={() => applyBackend('webgpu')}
              >
                WebGPU {webGpuSupported ? '(Supported)' : '(Unavailable)'}
              </Button>
            </div>
          </div>
        </div>
      </Dialog>

      {/* Instructions Dialog */}
      <Dialog open={showHelp} onClose={() => setShowHelp(false)} title={`${game.title} — Instructions`}>
        <div className="space-y-4 text-sm">
          <p className="text-slate-600 leading-relaxed">{game.instructions}</p>
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Controls</h4>
            {game.controls.map((c) => (
              <div key={c.action} className="flex items-center justify-between py-1.5 border-b border-[#EFEAFB]">
                <span className="text-slate-700 font-medium">{c.action}</span>
                <div className="flex gap-1">
                  {c.keys.map((k) => (
                    <kbd key={k} className="px-2 py-0.5 rounded bg-[#F5F2FF] border border-[#DDD5F8] text-xs font-mono text-[#1E1B4B]">
                      {k}
                    </kbd>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Dialog>
    </div>
  );
}
