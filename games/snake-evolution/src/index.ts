import { Engine, FreeCamera, Scene, Vector3 } from '@babylonjs/core';
import {
  PerformanceMonitor,
  type GameContext,
  type GameInstance,
  type GraphicsSettings,
  type TouchInputState,
} from '@playgrid/game-sdk';
import { SnakeAudio } from './audio/SnakeAudio.js';
import { TOTAL_SNAKE_LEVELS } from './config/levels.js';
import { SnakeSimulation } from './engine/SnakeSimulation.js';
import {
  loadSnakeProgress,
  loadSnakeSettings,
  saveSnakeProgress,
  saveSnakeSettings,
} from './managers/SnakeStorage.js';
import { SnakeScene } from './scene/SnakeScene.js';
import type {
  CameraStyle,
  Direction,
  SnakeDifficulty,
  SnakeHudSnapshot,
  SnakeMode,
  SnakeProgressState,
  SnakeRunSummary,
  SnakeSettings,
  SnakeSimEvent,
} from './types.js';
import { SnakeUI } from './ui/SnakeUI.js';

export * from './types.js';
export * from './config/levels.js';
export * from './engine/SnakeSimulation.js';
export * from './audio/SnakeAudio.js';
export * from './managers/SnakeStorage.js';
export * from './scene/SnakeScene.js';

const FIXED_DT = 1 / 60;
const CAMERA_ORDER: CameraStyle[] = ['isometric', 'follow', 'topdown'];

function mapRelativeTurn(current: Direction, input: 'left' | 'right'): Direction {
  const cw: Direction[] = ['up', 'right', 'down', 'left'];
  const idx = cw.indexOf(current);
  return input === 'right' ? cw[(idx + 1) % 4] : cw[(idx + 3) % 4];
}

export class SnakeEvolution3DGame implements GameInstance {
  public readonly id = 'snake-evolution-3d';

  private canvas: HTMLCanvasElement | null = null;
  private engine: Engine | null = null;
  private scene: Scene | null = null;
  private camera: FreeCamera | null = null;
  private context: GameContext | null = null;

  private audio = new SnakeAudio();
  private perf = new PerformanceMonitor('webgl2');
  private scene3d: SnakeScene | null = null;
  private sim: SnakeSimulation | null = null;
  private ui: SnakeUI | null = null;

  private progress: SnakeProgressState = loadSnakeProgress();
  private settings: SnakeSettings = loadSnakeSettings();

  private activeMode: SnakeMode = 'classic';
  private activeDifficulty: SnakeDifficulty = 'medium';
  private activeLevel = 1;
  private screen: 'menu' | 'playing' | 'paused' | 'results' = 'menu';

  private accumulator = 0;
  private lastHudEmit = 0;
  private pausedByVisibility = false;
  private disposed = false;

  private touchStart: { x: number; y: number } | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private keyDownHandler: ((e: KeyboardEvent) => void) | null = null;
  private resizeHandler: (() => void) | null = null;
  private visibilityHandler: (() => void) | null = null;
  private pointerDownHandler: ((e: PointerEvent) => void) | null = null;
  private pointerUpHandler: ((e: PointerEvent) => void) | null = null;

  private graphicsSettings: GraphicsSettings = {
    quality: 'high',
    adaptiveResolution: true,
    preferredBackend: 'webgl2',
    hardwareScalingLevel: 1,
    shadowsEnabled: true,
    particleDensity: 1,
  };

  public async init(context: GameContext): Promise<void> {
    this.context = context;
    this.graphicsSettings = { ...this.graphicsSettings, ...context.graphics };
    this.audio.configure(
      context.muted || !this.settings.sfxEnabled,
      Math.min(context.volume ?? 0.72, this.settings.sfxVolume)
    );

    const container = context.container;
    container.innerHTML = '';
    container.style.position = 'relative';

    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.outline = 'none';
    canvas.style.touchAction = 'none';
    canvas.tabIndex = 0;
    container.appendChild(canvas);
    this.canvas = canvas;

    this.engine = new Engine(canvas, true, { preserveDrawingBuffer: false, stencil: true });
    const qScale =
      this.settings.graphicsQuality === 'low' ? 1.5 : this.settings.graphicsQuality === 'medium' ? 1.15 : 1;
    this.engine.setHardwareScalingLevel(qScale);

    this.scene = new Scene(this.engine);
    this.camera = new FreeCamera('snk-cam', new Vector3(0, 19, -15), this.scene);
    this.camera.setTarget(new Vector3(0, 0, 0));
    this.camera.minZ = 0.2;
    this.camera.maxZ = 220;

    this.scene3d = new SnakeScene(this.scene, this.graphicsSettings.shadowsEnabled);
    this.scene3d.setGraphicsQuality(this.settings.graphicsQuality, this.graphicsSettings.shadowsEnabled);

    this.ui = new SnakeUI(container, {
      onStartPlay: (mode, diff, lv) => {
        this.audio.unlock();
        this.audio.playClick();
        this.beginRun(mode, diff, lv);
      },
      onPause: () => this.pause(),
      onResume: () => this.resume(),
      onRestart: () => this.restart(),
      onReturnToLobby: () => this.openLobby(),
      onDirectionInput: (dir) => {
        this.audio.unlock();
        this.handleDirectionInput(dir);
      },
      onCycleCamera: () => {
        this.audio.playClick();
        const nextIdx = (CAMERA_ORDER.indexOf(this.settings.cameraStyle) + 1) % CAMERA_ORDER.length;
        this.updateSettings({ cameraStyle: CAMERA_ORDER[nextIdx] });
        if (this.screen === 'playing') {
          this.ui?.updateGameplayHud(this.buildHudSnapshot(), this.isEffectivelyMuted());
        }
      },
      onToggleMute: () => {
        const next = !this.settings.sfxEnabled;
        this.updateSettings({ sfxEnabled: next });
        if (next) this.audio.unlock();
        if (this.screen === 'playing') {
          this.ui?.updateGameplayHud(this.buildHudSnapshot(), this.isEffectivelyMuted());
        }
      },
      onRequestRestartConfirm: () => {
        this.audio.playClick();
        if (this.screen === 'playing') {
          this.screen = 'paused';
          this.context?.onHudUpdate?.({ isPaused: true, statusText: undefined });
        }
        this.ui?.renderRestartConfirm(this.activeLevel, this.settings);
      },
      onUpdateSettings: (patch) => this.updateSettings(patch),
    });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.engine?.resize());
      this.resizeObserver.observe(container);
    }

    this.bindInputs();
    this.openLobby();

    this.engine.runRenderLoop(() => {
      if (this.disposed || !this.scene || !this.engine) return;
      const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
      this.stepFrame(dt);
      this.scene.render();

      const metrics = this.perf.recordFrame(this.engine.getDeltaTime(), this.graphicsSettings.adaptiveResolution);
      if (metrics) {
        this.engine.setHardwareScalingLevel(metrics.adaptiveScale);
        this.context?.onMetrics?.(metrics);
      }
    });

    this.context.onReady?.();
  }

  private isEffectivelyMuted(): boolean {
    return (this.context?.muted ?? false) || !this.settings.sfxEnabled;
  }

  private updateSettings(patch: Partial<SnakeSettings>): void {
    this.settings = { ...this.settings, ...patch };
    saveSnakeSettings(this.settings);
    this.audio.configure(
      this.isEffectivelyMuted(),
      Math.min(this.context?.volume ?? 0.72, this.settings.sfxVolume)
    );
    if (patch.graphicsQuality && this.engine && this.scene3d) {
      const scale = patch.graphicsQuality === 'low' ? 1.5 : patch.graphicsQuality === 'medium' ? 1.15 : 1;
      this.engine.setHardwareScalingLevel(scale);
      this.scene3d.setGraphicsQuality(patch.graphicsQuality, this.graphicsSettings.shadowsEnabled);
    }
  }

  private handleDirectionInput(dir: Direction): void {
    if (!this.sim || this.screen !== 'playing') return;
    let resolved = dir;
    if (this.settings.cameraStyle === 'follow') {
      if (dir === 'left' || dir === 'right') {
        resolved = mapRelativeTurn(this.sim.direction, dir);
      } else {
        return; // Up/Down forward/backward ignored in chase view so player cannot self-reverse
      }
    }
    if (this.sim.queueDirection(resolved)) {
      this.audio.playTurn();
    }
  }

  private bindInputs(): void {
    this.keyDownHandler = (e: KeyboardEvent) => {
      if (this.disposed || e.repeat) return;

      if (e.code === 'KeyM') {
        e.preventDefault();
        const next = !this.settings.sfxEnabled;
        this.updateSettings({ sfxEnabled: next });
        if (next) {
          this.audio.unlock();
          this.audio.playClick();
        }
        if (this.screen === 'playing') {
          this.ui?.updateGameplayHud(this.buildHudSnapshot(), this.isEffectivelyMuted());
        } else if (this.screen === 'menu') {
          this.ui?.renderStartScreen(this.progress, this.settings);
        } else if (this.screen === 'paused') {
          this.ui?.renderPause(this.activeLevel, this.settings);
        }
        return;
      }

      if (e.code === 'Space' || e.code === 'Escape') {
        if (this.screen === 'playing') {
          e.preventDefault();
          this.pause();
          return;
        }
        if (this.screen === 'paused') {
          e.preventDefault();
          if (e.code === 'Escape' && this.ui?.hasSubModalOpen()) {
            this.ui.closeSubModal(this.activeLevel, this.settings);
          } else {
            this.resume();
          }
          return;
        }
        if (e.code === 'Escape' && this.screen === 'menu' && this.ui?.hasSubModalOpen()) {
          e.preventDefault();
          this.ui.closeLobbySubModal(this.progress, this.settings);
          return;
        }
      }

      if (e.code === 'KeyR') {
        if (this.screen === 'playing' || this.screen === 'paused') {
          e.preventDefault();
          if (this.screen === 'playing') {
            this.screen = 'paused';
            this.context?.onHudUpdate?.({ isPaused: true, statusText: undefined });
          }
          this.ui?.renderRestartConfirm(this.activeLevel, this.settings);
          return;
        }
        if (this.screen === 'results') {
          e.preventDefault();
          this.restart();
          return;
        }
      }

      if (this.screen !== 'playing' || !this.sim) return;

      this.audio.unlock();
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        this.handleDirectionInput('up');
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        this.handleDirectionInput('down');
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        this.handleDirectionInput('left');
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        this.handleDirectionInput('right');
      } else if (e.code === 'KeyC') {
        const nextIdx = (CAMERA_ORDER.indexOf(this.settings.cameraStyle) + 1) % CAMERA_ORDER.length;
        this.updateSettings({ cameraStyle: CAMERA_ORDER[nextIdx] });
        this.ui?.updateGameplayHud(this.buildHudSnapshot(), this.isEffectivelyMuted());
      }
    };
    window.addEventListener('keydown', this.keyDownHandler);

    this.resizeHandler = () => this.engine?.resize();
    window.addEventListener('resize', this.resizeHandler);

    this.visibilityHandler = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden && this.screen === 'playing') {
        this.pausedByVisibility = true;
        this.pause();
      } else if (!document.hidden && this.pausedByVisibility && this.screen === 'paused') {
        this.pausedByVisibility = false;
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.visibilityHandler);
    }

    if (this.canvas) {
      this.pointerDownHandler = (e: PointerEvent) => {
        this.touchStart = { x: e.clientX, y: e.clientY };
      };
      this.pointerUpHandler = (e: PointerEvent) => {
        if (!this.touchStart || this.screen !== 'playing') return;
        const dx = e.clientX - this.touchStart.x;
        const dy = e.clientY - this.touchStart.y;
        this.touchStart = null;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
        this.audio.unlock();
        if (Math.abs(dx) > Math.abs(dy)) {
          this.handleDirectionInput(dx > 0 ? 'right' : 'left');
        } else {
          this.handleDirectionInput(dy < 0 ? 'up' : 'down');
        }
      };
      this.canvas.addEventListener('pointerdown', this.pointerDownHandler);
      window.addEventListener('pointerup', this.pointerUpHandler);
    }
  }

  public openLobby(): void {
    this.screen = 'menu';
    this.sim = null;
    const previewSim = new SnakeSimulation('classic', 'medium', 1);
    this.scene3d?.buildArenaForSim(previewSim, false);
    this.context?.onHudUpdate?.({ isPaused: false, statusText: undefined });
    this.ui?.renderStartScreen(this.progress, this.settings);
  }

  private beginRun(mode: SnakeMode, difficulty: SnakeDifficulty, level: number): void {
    this.activeMode = mode;
    this.activeDifficulty = difficulty;
    this.activeLevel = Math.max(1, Math.min(TOTAL_SNAKE_LEVELS, level));
    this.sim = new SnakeSimulation(mode, difficulty, this.activeLevel, Date.now() & 0xffff);
    this.accumulator = 0;
    this.screen = 'playing';

    this.audio.unlock();
    this.audio.playStart();
    this.scene3d?.buildArenaForSim(this.sim, true);
    this.context?.onHudUpdate?.({
      score: 0,
      isPaused: false,
      statusText: undefined,
    });
    this.ui?.mountGameplayHud(this.buildHudSnapshot(), this.isEffectivelyMuted());
    this.canvas?.focus();
  }

  private processSimEvents(events: SnakeSimEvent[]): void {
    if (!this.sim) return;
    for (const ev of events) {
      if (ev.type === 'eat') {
        if (ev.item.type === 'golden') {
          this.audio.playGolden();
          this.scene3d?.spawnBurst(ev.item.x, ev.item.z, '#FFB52E', 18);
          this.ui?.showToast(`GOLDEN CORE +${ev.points}`, '#FFB52E');
        } else {
          this.audio.playEat(ev.combo);
          this.scene3d?.spawnBurst(ev.item.x, ev.item.z, '#FFB52E', 10);
        }
      } else if (ev.type === 'powerup') {
        this.audio.playPowerup(ev.power);
        this.scene3d?.spawnBurst(this.sim.segments[0]?.x ?? 0, this.sim.segments[0]?.z ?? 0, '#A66BFF', 14);
        const labels: Record<typeof ev.power, string> = {
          speed: 'SPEED BOOST',
          shield: 'SHIELD ACTIVE',
          multiplier: '2X SCORE',
          slowmo: 'SLOW MOTION',
          magnet: 'MAGNET FIELD',
        };
        this.ui?.showToast(labels[ev.power], '#A66BFF');
      } else if (ev.type === 'portal') {
        this.audio.playPortal();
        this.scene3d?.spawnBurst(ev.from.x, ev.from.z, '#38BDF8', 12);
        this.scene3d?.spawnBurst(ev.to.x, ev.to.z, '#F59E0B', 12);
      } else if (ev.type === 'shield_absorb') {
        this.audio.playShieldAbsorb();
        this.scene3d?.triggerShake(0.18);
        this.ui?.showToast(ev.reason, '#93C5FD');
      } else if (ev.type === 'boss_hit') {
        this.audio.playBossHit();
        this.scene3d?.triggerShake(0.28);
        this.ui?.showToast(`BOSS HIT! HP: ${ev.remainingHp}`, '#FDA4AF');
      } else if (ev.type === 'level_win' || ev.type === 'gameover') {
        this.finishRun();
        return;
      }
    }
  }

  private finishRun(): void {
    if (!this.sim) return;
    this.screen = 'results';

    if (this.sim.won) {
      this.audio.playVictory();
    } else {
      this.audio.playGameOver();
      this.scene3d?.triggerShake(0.35);
    }

    const prevBest = this.progress.bestScore;
    const isNewBest = this.sim.score > prevBest;
    if (isNewBest) this.progress.bestScore = this.sim.score;
    this.progress.bestByMode[this.activeMode] = Math.max(
      this.progress.bestByMode[this.activeMode] ?? 0,
      this.sim.score
    );

    let starsEarned: 0 | 1 | 2 | 3 = 0;
    let nextUnlocked: number | null = null;
    if (this.sim.won) {
      starsEarned = this.sim.bestCombo >= 4 ? 3 : this.sim.bestCombo >= 2 ? 2 : 1;
      const curStar = this.progress.levelStars[this.activeLevel] ?? 0;
      if (starsEarned > curStar) this.progress.levelStars[this.activeLevel] = starsEarned;

      if (this.activeLevel >= this.progress.unlockedLevel && this.activeLevel < TOTAL_SNAKE_LEVELS) {
        this.progress.unlockedLevel = this.activeLevel + 1;
        nextUnlocked = this.progress.unlockedLevel;
      }
    }
    saveSnakeProgress(this.progress);

    const summary: SnakeRunSummary = {
      won: this.sim.won,
      mode: this.activeMode,
      level: this.activeLevel,
      levelTitle: this.sim.levelConfig.title,
      score: this.sim.score,
      bestScore: this.progress.bestScore,
      isNewBest,
      snakeLength: this.sim.segments.length,
      foodCollected: this.sim.foodCollected,
      bestCombo: this.sim.bestCombo,
      starsEarned,
      nextLevelUnlocked: nextUnlocked,
      reason: this.sim.finishReason,
    };

    this.context?.onScore?.(summary.score, {
      mode: this.activeMode,
      level: this.activeLevel,
      snakeLength: summary.snakeLength,
    });
    this.context?.onGameOver?.(summary.score, {
      won: summary.won,
      mode: this.activeMode,
      level: this.activeLevel,
      snakeLength: summary.snakeLength,
    });

    this.ui?.renderResults(summary, this.settings, this.progress);
  }

  private buildHudSnapshot(): SnakeHudSnapshot {
    const sim = this.sim;
    if (!sim) {
      return {
        mode: this.activeMode,
        difficulty: this.activeDifficulty,
        level: this.activeLevel,
        levelTitle: 'Genesis Grid',
        score: 0,
        bestScore: this.progress.bestScore,
        snakeLength: 4,
        foodCollected: 0,
        targetFood: 8,
        combo: 0,
        comboRemainingSec: 0,
        speedRushRemainingSec: 0,
        shieldRemainingSec: 0,
        multiplierRemainingSec: 0,
        slowMoRemainingSec: 0,
        magnetRemainingSec: 0,
        modeTimerRemainingSec: null,
        bossHp: null,
        bossMaxHp: null,
        cameraStyle: this.settings.cameraStyle,
        mouthOpenAmt: 0,
      };
    }

    return {
      mode: sim.mode,
      difficulty: sim.difficulty,
      level: sim.levelConfig.level,
      levelTitle: sim.levelConfig.title,
      score: sim.score,
      bestScore: Math.max(this.progress.bestScore, sim.score),
      snakeLength: sim.segments.length,
      foodCollected: sim.foodCollected,
      targetFood: sim.targetFood,
      combo: sim.combo,
      comboRemainingSec: sim.comboTimer,
      speedRushRemainingSec: sim.speedRushRemainingSec,
      shieldRemainingSec: sim.shieldRemainingSec,
      multiplierRemainingSec: sim.multiplierRemainingSec,
      slowMoRemainingSec: sim.slowMoRemainingSec,
      magnetRemainingSec: sim.magnetRemainingSec,
      modeTimerRemainingSec: sim.modeTimerRemainingSec,
      bossHp: sim.boss.active ? sim.boss.hp : null,
      bossMaxHp: sim.boss.active ? sim.boss.maxHp : null,
      cameraStyle: this.settings.cameraStyle,
      mouthOpenAmt: sim.mouthOpenAmt,
    };
  }

  private stepFrame(dt: number): void {
    const aspect = this.engine && this.camera ? this.engine.getAspectRatio(this.camera) : 1.6;
    const t = performance.now() / 1000;

    if (this.screen === 'menu') {
      this.scene3d?.update(dt, t, null, 'isometric', aspect, true, false);
      return;
    }

    if (!this.sim) {
      return;
    }

    if (this.screen === 'paused') {
      this.scene3d?.update(dt, t, this.sim, this.settings.cameraStyle, aspect, false, true);
      return;
    }

    if (this.screen === 'playing') {
      this.accumulator += dt;
      while (this.accumulator >= FIXED_DT) {
        this.accumulator -= FIXED_DT;
        const evs = this.sim.step(FIXED_DT);
        if (evs.length > 0) this.processSimEvents(evs);
        if (this.screen !== 'playing') break;
      }
    }

    this.scene3d?.update(dt, t, this.sim, this.settings.cameraStyle, aspect, false, false);

    if (this.screen === 'playing') {
      const now = performance.now();
      if (now - this.lastHudEmit > 60) {
        this.lastHudEmit = now;
        const snap = this.buildHudSnapshot();
        this.ui?.updateGameplayHud(snap, this.isEffectivelyMuted());
        this.context?.onHudUpdate?.({
          score: snap.score,
          isPaused: false,
          statusText: undefined,
        });
      }
    }
  }

  public start(): void {
    this.openLobby();
  }

  public pause(): void {
    if (this.screen !== 'playing') return;
    this.screen = 'paused';
    this.context?.onHudUpdate?.({ isPaused: true });
    this.ui?.renderPause(this.activeLevel, this.settings);
  }

  public resume(): void {
    if (this.screen !== 'paused' || !this.sim) return;
    this.pausedByVisibility = false;
    this.screen = 'playing';
    this.audio.unlock();
    this.context?.onHudUpdate?.({ isPaused: false });
    this.ui?.mountGameplayHud(this.buildHudSnapshot(), this.isEffectivelyMuted());
    this.canvas?.focus();
  }

  public restart(): void {
    this.beginRun(this.activeMode, this.activeDifficulty, this.activeLevel);
  }

  public setGraphics(settings: Partial<GraphicsSettings>): void {
    this.graphicsSettings = { ...this.graphicsSettings, ...settings };
    if (settings.quality) {
      this.updateSettings({ graphicsQuality: settings.quality });
    } else if (this.engine && settings.hardwareScalingLevel) {
      this.engine.setHardwareScalingLevel(settings.hardwareScalingLevel);
    }
  }

  public setMuted(muted: boolean, volume?: number): void {
    this.audio.configure(
      muted || !this.settings.sfxEnabled,
      Math.min(volume ?? 0.72, this.settings.sfxVolume)
    );
    if (this.screen === 'playing') {
      this.ui?.updateGameplayHud(this.buildHudSnapshot(), muted || !this.settings.sfxEnabled);
    }
  }

  public setTouchInput(input: Partial<TouchInputState>): void {
    if (!this.sim || this.screen !== 'playing') return;
    if (typeof input.moveX === 'number' && Math.abs(input.moveX) > 0.5) {
      this.handleDirectionInput(input.moveX > 0 ? 'right' : 'left');
    } else if (typeof input.moveY === 'number' && Math.abs(input.moveY) > 0.5) {
      this.handleDirectionInput(input.moveY < 0 ? 'up' : 'down');
    }
  }

  public async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.screen = 'menu';
    if (this.keyDownHandler) window.removeEventListener('keydown', this.keyDownHandler);
    if (this.resizeHandler) window.removeEventListener('resize', this.resizeHandler);
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
    }
    if (this.pointerDownHandler && this.canvas) {
      this.canvas.removeEventListener('pointerdown', this.pointerDownHandler);
    }
    if (this.pointerUpHandler) window.removeEventListener('pointerup', this.pointerUpHandler);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.ui?.dispose();
    this.ui = null;
    this.scene3d?.dispose();
    this.scene3d = null;
    this.audio.dispose();
    this.scene?.dispose();
    this.engine?.stopRenderLoop();
    this.engine?.dispose();
    this.scene = null;
    this.engine = null;
    this.camera = null;
    if (this.context) this.context.container.innerHTML = '';
    this.canvas = null;
    this.context = null;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }
}

export function createSnakeEvolutionGame(): GameInstance {
  return new SnakeEvolution3DGame();
}
