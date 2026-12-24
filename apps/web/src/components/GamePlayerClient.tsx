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
import { Badge, Button } from '@playgrid/ui';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COLYSEUS_URL, apiFetch } from '@/lib/api-client';
import { useAuthStore } from '@/store/useAuthStore';
import { usePlayerPrefsStore } from '@/store/usePlayerPrefsStore';
import { GameHeader } from './game-ui/GameHeader';
import { GameModals, type ShellModalKind } from './game-ui/GameModals';
import { getGameVisualTheme } from './game-ui/gameThemes';
import { TowerMasterOverlay } from './tower/TowerMasterOverlay';
import type { TowerMaster3DGame, TowerPlacementResult, TowerSnapshot } from '@playgrid/game-tower-master';

const CUSTOM_UI_SLUGS = new Set([
  'apex-circuit-3d',
  'stratos-runner-3d',
  'robot-balance-3d',
  'mathbot-rush-3d',
  'marble-rush-3d',
  'tower-master-3d',
  'snake-evolution-3d',
  'water-sort-3d',
]);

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
  loader.registerInternal('tower-master-3d', async () => {
    const mod = await import('@playgrid/game-tower-master');
    return mod.createTowerMasterGame;
  });
  loader.registerInternal('snake-evolution-3d', async () => {
    const mod = await import('@playgrid/game-snake-evolution');
    return mod.createSnakeEvolutionGame;
  });
  loader.registerInternal('water-sort-3d', async () => {
    const mod = await import('@playgrid/game-water-sort');
    return mod.createWaterSortGame;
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
  const isCustomUiGame = CUSTOM_UI_SLUGS.has(game.slug);
  const visualTheme = useMemo(() => getGameVisualTheme(game), [game]);

  const router = useRouter();
  const searchParams = useSearchParams();
  const stageRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const loaderRef = useRef<GameLoader | null>(null);
  const instanceRef = useRef<GameInstance | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const latestScoreRef = useRef<number>(0);
  const pausedByModalRef = useRef(false);

  const { user, token } = useAuthStore();
  const prefs = usePlayerPrefsStore();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [activeModal, setActiveModal] = useState<ShellModalKind>(null);
  const [webGpuSupported, setWebGpuSupported] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [hud, setHud] = useState<GameHudState>({});
  const [metrics, setMetrics] = useState<PerformanceMetrics | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [bestScore, setBestScore] = useState(0);
  const [towerSnapshot, setTowerSnapshot] = useState<TowerSnapshot | null>(null);
  const [towerLastPlacement, setTowerLastPlacement] = useState<TowerPlacementResult | null>(null);

  const mpMode =
    (searchParams.get('mode') as 'matchmaking' | 'private_create' | 'private_join') ?? 'matchmaking';
  const mpRoomCode = searchParams.get('roomCode') ?? undefined;

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(`playgrid-best-score-${game.slug}`) ?? 0);
      if (Number.isFinite(saved) && saved > 0) setBestScore(saved);
    } catch {
      // Ignore storage access error
    }
  }, [game.slug]);

  const recordBestScore = useCallback(
    (score: number) => {
      if (score <= 0) return;
      setBestScore((prev) => {
        const next = Math.max(prev, score);
        try {
          localStorage.setItem(`playgrid-best-score-${game.slug}`, String(next));
        } catch {
          // Ignore quota error
        }
        return next;
      });
    },
    [game.slug]
  );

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
    setActiveModal(null);
    pausedByModalRef.current = false;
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
            recordBestScore(nextHud.score);
          }
          if (typeof nextHud.isPaused === 'boolean') {
            setPaused(nextHud.isPaused);
          }
          setHud(nextHud);
        },
        onScore: (score) => {
          latestScoreRef.current = score;
          recordBestScore(score);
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
          recordBestScore(finalScore);
        },
        onMetrics: (m) => setMetrics(m),
        onError: (err) => {
          setErrorMsg(err.message);
          setLoading(false);
        },
      });

      instanceRef.current = instance;
      if (game.slug === 'tower-master-3d') {
        const tm = instance as TowerMaster3DGame;
        tm.setHostBridge({
          onSnapshot: (snap) => setTowerSnapshot(snap),
          onPlacement: (res) => setTowerLastPlacement(res),
        });
      }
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

  const openShellModal = (kind: Exclude<ShellModalKind, null>) => {
    if (!paused && instanceRef.current) {
      instanceRef.current.pause();
      pausedByModalRef.current = true;
      setPaused(true);
    }
    setActiveModal(kind);
  };

  const closeShellModal = () => {
    setActiveModal(null);
    if (pausedByModalRef.current && instanceRef.current) {
      pausedByModalRef.current = false;
      instanceRef.current.resume();
      setPaused(false);
    }
  };

  const handleTogglePause = () => {
    const inst = instanceRef.current;
    if (!inst) return;
    if (paused) {
      pausedByModalRef.current = false;
      setActiveModal(null);
      inst.resume();
      setPaused(false);
    } else {
      inst.pause();
      setPaused(true);
      if (!isCustomUiGame) {
        setActiveModal('pause');
      }
    }
  };

  const handleConfirmRestart = () => {
    pausedByModalRef.current = false;
    setActiveModal(null);
    setPaused(false);
    setHud((prev) => ({ ...prev, isGameOver: false, score: 0 }));
    instanceRef.current?.restart();
  };

  const handleConfirmExit = async () => {
    pausedByModalRef.current = false;
    setActiveModal(null);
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

  const changeVolume = (vol: number) => {
    prefs.setVolume(vol);
    if (vol > 0 && prefs.muted) prefs.setMuted(false);
    instanceRef.current?.setMuted?.(vol === 0, vol);
  };

  const resetSettings = () => {
    prefs.resetPrefs();
    const defaultGfx = buildGraphicsSettings('medium', 'webgl2', true);
    instanceRef.current?.setGraphics?.(defaultGfx);
    instanceRef.current?.setMuted?.(false, 0.7);
  };

  const handleCopyRoomCode = () => {
    if (!hud.roomCode) return;
    void navigator.clipboard.writeText(hud.roomCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const effectiveModal: ShellModalKind =
    !loading && !errorMsg && !isCustomUiGame && hud.isGameOver && activeModal !== 'confirm_exit'
      ? 'gameover'
      : activeModal;

  return (
    <div
      ref={wrapperRef}
      className={
        isDarkRacing
          ? 'w-full space-y-3 sm:space-y-4'
          : 'max-w-7xl mx-auto px-3 sm:px-6 py-3 sm:py-5 space-y-3 sm:space-y-4'
      }
    >
      {/* Premium Game-Themed Header */}
      <GameHeader
        game={game}
        theme={visualTheme}
        hud={hud}
        metrics={metrics}
        paused={paused}
        muted={prefs.muted}
        fullscreen={fullscreen}
        copiedCode={copiedCode}
        onExit={() => openShellModal('confirm_exit')}
        onTogglePause={handleTogglePause}
        onRestart={() => openShellModal('confirm_restart')}
        onToggleMute={toggleMute}
        onOpenSettings={() => openShellModal('settings')}
        onOpenHelp={() => openShellModal('instructions')}
        onToggleFullscreen={() => void handleToggleFullscreen()}
        onCopyRoomCode={handleCopyRoomCode}
      />

      {/* Main Game Viewport */}
      <div
        className={`relative ${visualTheme.roundedStyle} overflow-hidden bg-black ${
          game.slug === 'tower-master-3d' || game.slug === 'water-sort-3d'
            ? 'aspect-[4/5] sm:aspect-video'
            : 'aspect-[16/10] sm:aspect-video'
        } w-full shadow-2xl`}
        style={{
          border: `1px solid ${visualTheme.borderColor}`,
          boxShadow: `0 28px 68px -22px rgba(0,0,0,0.85), 0 0 36px -18px ${visualTheme.accentHex}44`,
        }}
      >
        <div ref={stageRef} className="w-full h-full" />

        {!loading && !errorMsg && game.slug === 'tower-master-3d' && towerSnapshot && (
          <TowerMasterOverlay
            snapshot={towerSnapshot}
            lastPlacement={towerLastPlacement}
            muted={prefs.muted}
            volume={prefs.volume}
            quality={prefs.quality}
            onStartPlay={() => (instanceRef.current as TowerMaster3DGame | null)?.startPlay()}
            onDrop={() => (instanceRef.current as TowerMaster3DGame | null)?.dropBlock()}
            onPause={handleTogglePause}
            onResume={handleTogglePause}
            onRestart={handleConfirmRestart}
            onReturnToMenu={() => (instanceRef.current as TowerMaster3DGame | null)?.returnToMenu()}
            onExitToLobby={() => void handleConfirmExit()}
            onToggleMute={toggleMute}
            onChangeVolume={changeVolume}
            onChangeQuality={applyQuality}
          />
        )}

        {/* Live Telemetry Overlay for non-custom-UI games (Arena & HTML5 games) */}
        {!loading && !errorMsg && !isCustomUiGame && (
          <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {typeof hud.score === 'number' && (
                <div
                  className="px-3 py-1.5 rounded-xl bg-slate-950/80 backdrop-blur-md text-xs font-mono text-white border"
                  style={{ borderColor: visualTheme.borderColor }}
                >
                  SCORE <span className="font-black" style={{ color: visualTheme.accentHex }}>{hud.score.toLocaleString()}</span>
                </div>
              )}
              {typeof hud.health === 'number' && (
                <div className="px-3 py-1.5 rounded-xl bg-slate-950/80 backdrop-blur-md border border-emerald-400/35 text-xs font-mono text-emerald-300">
                  HP {hud.health}/{hud.maxHealth ?? 100}
                </div>
              )}
              {typeof hud.timeRemainingSec === 'number' && (
                <div className="px-3 py-1.5 rounded-xl bg-slate-950/80 backdrop-blur-md border border-amber-400/35 text-xs font-mono text-amber-300">
                  {hud.timeRemainingSec}s
                </div>
              )}
              {hud.statusText && (
                <div className="px-3 py-1.5 rounded-xl bg-slate-950/80 backdrop-blur-md border border-slate-700 text-xs font-mono text-slate-200">
                  {hud.statusText}
                </div>
              )}
            </div>

            {hud.leaderboard && hud.leaderboard.length > 0 && (
              <div
                className="hidden sm:block w-52 rounded-xl bg-slate-950/80 backdrop-blur-md border p-2.5 text-[11px] space-y-1"
                style={{ borderColor: visualTheme.borderColor }}
              >
                <div className="text-slate-400 font-bold uppercase tracking-wider">Match Scoreboard</div>
                {hud.leaderboard.slice(0, 5).map((p) => (
                  <div key={p.username} className="flex items-center justify-between text-slate-200">
                    <span className={p.isSelf ? 'font-bold truncate' : 'truncate'} style={p.isSelf ? { color: visualTheme.accentHex } : undefined}>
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
          <div className="absolute inset-0 bg-[#060B16]/95 flex flex-col items-center justify-center gap-4 p-6 text-center">
            <div
              className="w-12 h-12 rounded-full border-2 border-t-transparent animate-spin"
              style={{ borderColor: visualTheme.accentHex, borderTopColor: 'transparent' }}
            />
            <div>
              <h2 className="text-lg font-black text-white">Initializing {game.title}</h2>
              <p className="text-xs text-slate-400 mt-1">
                Loading {game.engine.toUpperCase()} runtime &amp; assets...
              </p>
            </div>
          </div>
        )}

        {/* Error Overlay */}
        {errorMsg && (
          <div className="absolute inset-0 bg-[#060B16]/95 flex flex-col items-center justify-center gap-4 p-6 text-center">
            <Badge variant="rose">Runtime Error</Badge>
            <h2 className="text-lg font-bold text-white max-w-md">{errorMsg}</h2>
            <div className="flex gap-3">
              <Button onClick={() => void bootGame()}>Retry Connection</Button>
              <Button variant="secondary" onClick={() => void handleConfirmExit()}>
                Back to Details
              </Button>
            </div>
          </div>
        )}

        {/* Mobile Touch Controls Overlay for Arena */}
        {isTouchDevice && !loading && !paused && !errorMsg && !isCustomUiGame && game.slug === 'strike-sector-arena' && (
          <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between pointer-events-auto">
            <div className="grid grid-cols-3 gap-1">
              <div />
              <button
                type="button"
                onTouchStart={() => instanceRef.current?.setTouchInput?.({ moveY: -1 })}
                onTouchEnd={() => instanceRef.current?.setTouchInput?.({ moveY: 0 })}
                className="w-11 h-11 rounded-xl bg-slate-950/75 border border-white/20 text-white text-xs"
              >
                ▲
              </button>
              <div />
              <button
                type="button"
                onTouchStart={() => instanceRef.current?.setTouchInput?.({ moveX: -1 })}
                onTouchEnd={() => instanceRef.current?.setTouchInput?.({ moveX: 0 })}
                className="w-11 h-11 rounded-xl bg-slate-950/75 border border-white/20 text-white text-xs"
              >
                ◀
              </button>
              <button
                type="button"
                onTouchStart={() => instanceRef.current?.setTouchInput?.({ moveY: 1 })}
                onTouchEnd={() => instanceRef.current?.setTouchInput?.({ moveY: 0 })}
                className="w-11 h-11 rounded-xl bg-slate-950/75 border border-white/20 text-white text-xs"
              >
                ▼
              </button>
              <button
                type="button"
                onTouchStart={() => instanceRef.current?.setTouchInput?.({ moveX: 1 })}
                onTouchEnd={() => instanceRef.current?.setTouchInput?.({ moveX: 0 })}
                className="w-11 h-11 rounded-xl bg-slate-950/75 border border-white/20 text-white text-xs"
              >
                ▶
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onTouchStart={() => instanceRef.current?.setTouchInput?.({ dash: true })}
                onTouchEnd={() => instanceRef.current?.setTouchInput?.({ dash: false })}
                className="w-14 h-14 rounded-2xl bg-amber-600/75 border border-white/20 text-white text-xs font-bold"
              >
                DASH
              </button>
              <button
                type="button"
                onTouchStart={() => instanceRef.current?.setTouchInput?.({ fire: true })}
                onTouchEnd={() => instanceRef.current?.setTouchInput?.({ fire: false })}
                className="w-16 h-14 rounded-2xl bg-indigo-600/75 border border-white/20 text-white text-xs font-bold"
              >
                FIRE
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Unified Gaming Modals (Pause, Settings, Instructions, Confirmations, Results) */}
      <GameModals
        activeModal={effectiveModal}
        game={game}
        theme={visualTheme}
        hud={hud}
        bestScore={bestScore}
        prefs={{
          muted: prefs.muted,
          volume: prefs.volume,
          sensitivity: prefs.sensitivity,
          quality: prefs.quality,
          adaptiveResolution: prefs.adaptiveResolution,
          preferredBackend: prefs.preferredBackend,
        }}
        webGpuSupported={webGpuSupported}
        onClose={closeShellModal}
        onResume={handleTogglePause}
        onRequestRestart={() => setActiveModal('confirm_restart')}
        onConfirmRestart={handleConfirmRestart}
        onRequestExit={() => setActiveModal('confirm_exit')}
        onConfirmExit={() => void handleConfirmExit()}
        onOpenSettings={() => setActiveModal('settings')}
        onOpenInstructions={() => setActiveModal('instructions')}
        onToggleMute={toggleMute}
        onChangeVolume={changeVolume}
        onChangeSensitivity={(s) => prefs.setSensitivity(s)}
        onChangeQuality={applyQuality}
        onChangeAdaptiveRes={(enabled) => {
          prefs.setAdaptiveResolution(enabled);
          instanceRef.current?.setGraphics?.({ adaptiveResolution: enabled });
        }}
        onChangeBackend={applyBackend}
        onResetSettings={resetSettings}
      />
    </div>
  );
}
