import {
  PerformanceMonitor,
  type GameContext,
  type GameInstance,
  type GraphicsSettings,
  type TouchInputState,
} from '@playgrid/game-sdk';
import { TowerAudio } from './audio/TowerAudio.js';
import { TowerSimulation } from './engine/TowerSimulation.js';
import { TowerScene } from './scene/TowerScene.js';
import type { TowerPlacementResult, TowerSnapshot } from './types.js';

export * from './types.js';
export * from './engine/TowerSimulation.js';
export * from './audio/TowerAudio.js';
export * from './scene/TowerScene.js';

export interface TowerMasterHostBridge {
  onSnapshot?: (snapshot: TowerSnapshot) => void;
  onPlacement?: (result: TowerPlacementResult) => void;
}

const FIXED_DT = 1 / 60;

export class TowerMaster3DGame implements GameInstance {
  public readonly id = 'tower-master-3d';

  private context: GameContext | null = null;
  private bridge: TowerMasterHostBridge = {};
  private sim = new TowerSimulation();
  private audio = new TowerAudio();
  private perf = new PerformanceMonitor('webgl2');
  private scene3d: TowerScene | null = null;

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private accumulator = 0;
  private animClock = 0;
  private disposed = false;
  private pausedByVisibility = false;
  private lastHudPush = 0;

  private graphics: GraphicsSettings = {
    quality: 'high',
    adaptiveResolution: true,
    preferredBackend: 'webgl2',
    hardwareScalingLevel: 1,
    shadowsEnabled: true,
    particleDensity: 1,
  };

  private keyDownHandler: ((e: KeyboardEvent) => void) | null = null;
  private visibilityHandler: (() => void) | null = null;

  public setHostBridge(bridge: TowerMasterHostBridge): void {
    this.bridge = bridge;
    this.bridge.onSnapshot?.(this.sim.getSnapshot());
  }

  public getSnapshot(): TowerSnapshot {
    return this.sim.getSnapshot();
  }

  public async init(context: GameContext): Promise<void> {
    this.context = context;
    this.graphics = { ...this.graphics, ...context.graphics };
    this.audio.configure(context.muted, context.volume);

    const container = context.container;
    container.innerHTML = '';
    container.style.position = 'relative';

    try {
      this.scene3d = new TowerScene(container, this.graphics);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to initialize Three.js WebGL renderer.');
      this.context.onError?.(error);
      throw error;
    }

    this.bindInputs();
    this.emitSnapshot(true);

    this.lastFrameMs = performance.now();
    const tick = (now: number) => {
      if (this.disposed) return;
      const frameMs = Math.min(50, Math.max(0.5, now - this.lastFrameMs));
      this.lastFrameMs = now;
      const dt = frameMs / 1000;

      this.stepFrame(dt);

      const metrics = this.perf.recordFrame(frameMs, false);
      if (metrics) {
        this.context?.onMetrics?.(metrics);
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);

    this.context.onReady?.();
  }

  private bindInputs(): void {
    this.keyDownHandler = (e: KeyboardEvent) => {
      if (this.disposed || e.repeat) return;

      if (e.code === 'Space') {
        if (this.sim.status === 'playing') {
          e.preventDefault();
          this.dropBlock();
        } else if (this.sim.status === 'start') {
          e.preventDefault();
          this.startPlay();
        }
        return;
      }

      if (e.code === 'Escape') {
        if (this.sim.status === 'playing') {
          e.preventDefault();
          this.pause();
        } else if (this.sim.status === 'paused') {
          e.preventDefault();
          this.resume();
        }
        return;
      }

      if (e.code === 'KeyR') {
        if (this.sim.status === 'gameover' || this.sim.status === 'paused') {
          e.preventDefault();
          this.restart();
        }
      }
    };
    window.addEventListener('keydown', this.keyDownHandler);

    this.visibilityHandler = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden && this.sim.status === 'playing') {
        this.pausedByVisibility = true;
        this.pause();
      } else if (!document.hidden && this.pausedByVisibility && this.sim.status === 'paused') {
        this.pausedByVisibility = false;
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.visibilityHandler);
    }
  }

  private stepFrame(dt: number): void {
    if (this.sim.status !== 'paused') {
      this.animClock += dt;
      this.accumulator += dt;
      while (this.accumulator >= FIXED_DT) {
        this.accumulator -= FIXED_DT;
        this.sim.step(FIXED_DT);
      }
    }

    this.scene3d?.updateVisuals(dt, this.animClock, this.sim);

    const now = performance.now();
    if (now - this.lastHudPush > 90) {
      this.lastHudPush = now;
      this.emitSnapshot(false);
    }
  }

  private emitSnapshot(forceTelemetry: boolean): void {
    const snap = this.sim.getSnapshot();
    this.bridge.onSnapshot?.(snap);
    if (forceTelemetry || snap.status === 'playing') {
      this.context?.onHudUpdate?.({
        score: snap.score,
        isPaused: snap.status === 'paused',
        isGameOver: snap.status === 'gameover',
        statusText: snap.status === 'playing' ? `LV ${snap.level} · FLOOR ${snap.floor}` : undefined,
      });
    }
  }

  public start(): void {
    // Stay on scenic 3D start showcase until player presses Play
    this.emitSnapshot(true);
  }

  public startPlay(): void {
    if (this.disposed) return;
    this.audio.unlock();
    this.audio.playClick();
    this.scene3d?.clearRunVisuals();
    this.accumulator = 0;
    this.sim.startNewGame();
    this.emitSnapshot(true);
  }

  public dropBlock(): TowerPlacementResult | null {
    if (this.disposed || this.sim.status !== 'playing') return null;
    this.audio.unlock();
    const res = this.sim.dropActiveBlock();
    if (!res) return null;

    this.scene3d?.triggerPlacementFx(res);
    this.bridge.onPlacement?.(res);

    if (res.grade === 'miss') {
      this.audio.playGameOver();
      const snap = this.sim.getSnapshot();
      this.context?.onScore?.(snap.score, {
        level: snap.level,
        floor: snap.floor,
        perfectCount: snap.perfectCount,
      });
      this.context?.onGameOver?.(snap.score, {
        level: snap.level,
        floor: snap.floor,
        perfectCount: snap.perfectCount,
        bestCombo: snap.bestCombo,
      });
    } else {
      this.audio.playPlacement(res.grade, res.combo);
      if (res.levelUpTo !== null) {
        this.audio.playLevelUp();
      }
    }

    this.emitSnapshot(true);
    return res;
  }

  public pause(): void {
    if (this.sim.pause()) {
      this.emitSnapshot(true);
    }
  }

  public resume(): void {
    this.pausedByVisibility = false;
    if (this.sim.resume()) {
      this.audio.unlock();
      this.emitSnapshot(true);
    }
  }

  public restart(): void {
    this.pausedByVisibility = false;
    this.audio.unlock();
    this.audio.playClick();
    this.scene3d?.clearRunVisuals();
    this.accumulator = 0;
    this.sim.startNewGame();
    this.emitSnapshot(true);
  }

  public returnToMenu(): void {
    this.pausedByVisibility = false;
    this.audio.playClick();
    this.scene3d?.clearRunVisuals();
    this.sim.resetToPreview();
    this.emitSnapshot(true);
  }

  public setGraphics(settings: Partial<GraphicsSettings>): void {
    this.graphics = { ...this.graphics, ...settings };
    this.scene3d?.applyGraphics(this.graphics);
  }

  public setMuted(muted: boolean, volume?: number): void {
    this.audio.configure(muted, volume ?? 0.72);
    if (!muted) this.audio.unlock();
  }

  public setTouchInput(_input: Partial<TouchInputState>): void {
    // Handled via direct pointer tap on the play surface to prevent duplicate drops
  }

  public async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.keyDownHandler) {
      window.removeEventListener('keydown', this.keyDownHandler);
      this.keyDownHandler = null;
    }
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
    this.scene3d?.dispose();
    this.scene3d = null;
    this.audio.dispose();
    if (this.context) this.context.container.innerHTML = '';
    this.context = null;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }
}

export function createTowerMasterGame(): GameInstance {
  return new TowerMaster3DGame();
}
