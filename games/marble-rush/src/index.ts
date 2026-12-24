import { Color3, Engine, FreeCamera, Scene, Vector3 } from '@babylonjs/core';
import {
  PerformanceMonitor,
  detectMobileDevice,
  type GameContext,
  type GameInstance,
  type GraphicsSettings,
  type TouchInputState,
} from '@playgrid/game-sdk';
import { AudioManager } from './audio/AudioManager.js';
import { MARBLE_LEVELS } from './config/levels.js';
import { MARBLE_SKINS } from './config/skins.js';
import { getWorldById } from './config/worlds.js';
import { ProgressManager } from './managers/ProgressManager.js';
import { FIXED_DT, MarblePhysicsEngine } from './physics/MarblePhysicsEngine.js';
import { MarbleCameraController } from './scene/MarbleCameraController.js';
import { MarbleVisual } from './scene/MarbleVisual.js';
import { WorldBuilder } from './scene/WorldBuilder.js';
import type { MarbleHudData, MarbleLevelConfig } from './types.js';
import { MarbleUI } from './ui/MarbleUI.js';

export * from './types.js';
export * from './config/skins.js';
export * from './config/worlds.js';
export * from './config/levels.js';
export * from './physics/MarblePhysicsEngine.js';
export * from './managers/ProgressManager.js';
export * from './scene/MarbleVisual.js';
export * from './scene/WorldBuilder.js';
export * from './scene/MarbleCameraController.js';

export class MarbleRush3DGame implements GameInstance {
  public readonly id = 'marble-rush-3d';

  private canvas: HTMLCanvasElement | null = null;
  private engine: Engine | null = null;
  private scene: Scene | null = null;
  private camera: FreeCamera | null = null;
  private context: GameContext | null = null;

  private audio = new AudioManager();
  private perf = new PerformanceMonitor('webgl2');
  private progress = new ProgressManager();

  private worldBuilder: WorldBuilder | null = null;
  private marbleVis: MarbleVisual | null = null;
  private cameraCtrl: MarbleCameraController | null = null;
  private physics: MarblePhysicsEngine | null = null;
  private ui: MarbleUI | null = null;

  private activeLevel: MarbleLevelConfig = MARBLE_LEVELS[0];
  private screen: 'map' | 'playing' | 'paused' | 'fall' | 'victory' = 'map';
  private disposed = false;

  private accumulator = 0;
  private elapsedSec = 0;
  private runScore = 0;
  private gemsCollected = 0;
  private secretsCollected = 0;
  private falls = 0;
  private lastHudEmit = 0;

  private keys = new Set<string>();
  private jumpQueued = false;
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private isTouch = false;

  private activeCamPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private keyDownHandler: ((e: KeyboardEvent) => void) | null = null;
  private keyUpHandler: ((e: KeyboardEvent) => void) | null = null;
  private resizeHandler: (() => void) | null = null;
  private pointerDownHandler: ((e: PointerEvent) => void) | null = null;
  private pointerMoveHandler: ((e: PointerEvent) => void) | null = null;
  private pointerUpHandler: ((e: PointerEvent) => void) | null = null;
  private contextMenuHandler: ((e: MouseEvent) => void) | null = null;
  private wheelHandler: ((e: WheelEvent) => void) | null = null;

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
    this.isTouch = detectMobileDevice();

    const settings = this.progress.getSettings();
    this.audio.configure(
      context.muted || !settings.sfxEnabled,
      Math.min(context.volume ?? 0.75, settings.sfxVolume),
      settings.musicEnabled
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
      settings.graphicsQuality === 'low' ? 1.5 : settings.graphicsQuality === 'medium' ? 1.15 : 1.0;
    this.engine.setHardwareScalingLevel(qScale);

    this.scene = new Scene(this.engine);
    this.camera = new FreeCamera('mr-cam', new Vector3(0, 4.5, -8.5), this.scene);
    this.camera.minZ = 0.2;
    this.camera.maxZ = 460;

    this.worldBuilder = new WorldBuilder(this.scene, this.graphicsSettings.shadowsEnabled);
    this.worldBuilder.setGraphicsQuality(settings.graphicsQuality);
    this.marbleVis = new MarbleVisual(this.scene, this.worldBuilder.shadowGen);
    this.cameraCtrl = new MarbleCameraController(this.camera);
    this.syncActiveSkin();

    this.ui = new MarbleUI(container, {
      onPreviewLevel: (lid) => {
        const lvl = MARBLE_LEVELS.find((l) => l.id === lid) ?? MARBLE_LEVELS[0];
        this.activeLevel = lvl;
        if (this.screen === 'map') {
          this.loadLevelVisuals(lvl);
        }
      },
      onStartLevel: (lid) => {
        this.audio.unlock();
        this.audio.playClick();
        const lvl = MARBLE_LEVELS.find((l) => l.id === lid) ?? MARBLE_LEVELS[0];
        this.beginLevel(lvl);
      },
      onPause: () => this.pause(),
      onResume: () => this.resume(),
      onRestartCheckpoint: () => this.retryFromCheckpoint(),
      onRestartLevel: () => this.restart(),
      onResetCamera: () => this.cameraCtrl?.resetManualOrbit(),
      onOpenWorldMap: () => this.openWorldMap(),
      onSelectSkin: (skinId) => {
        this.audio.unlock();
        const res = this.progress.unlockAndSelectSkin(skinId);
        if (res.ok) {
          this.audio.playGem(true);
          this.syncActiveSkin();
        }
        return res;
      },
      onUpdateSettings: (patch) => {
        const next = this.progress.updateSettings(patch);
        this.audio.configure(
          (this.context?.muted ?? false) || !next.sfxEnabled,
          next.sfxVolume,
          next.musicEnabled
        );
        if (patch.graphicsQuality) {
          const scale =
            next.graphicsQuality === 'low' ? 1.5 : next.graphicsQuality === 'medium' ? 1.15 : 1.0;
          this.engine?.setHardwareScalingLevel(scale);
          this.worldBuilder?.setGraphicsQuality(next.graphicsQuality);
        }
      },
      onResetSettings: () => {
        const next = this.progress.resetSettings();
        this.audio.configure(
          (this.context?.muted ?? false) || !next.sfxEnabled,
          next.sfxVolume,
          next.musicEnabled
        );
        this.engine?.setHardwareScalingLevel(1.0);
        this.worldBuilder?.setGraphicsQuality(next.graphicsQuality);
        return next;
      },
      onTouchControl: (mx, mz, jump) => {
        this.touchMoveX = mx;
        this.touchMoveZ = mz;
        if (jump) this.jumpQueued = true;
      },
    });

    this.bindInputs();
    this.loadLevelVisuals(MARBLE_LEVELS[0]);
    this.ui.renderWorldMap(this.progress.getProgress(), this.progress.getSettings(), (wId) =>
      this.progress.isWorldUnlocked(wId)
    );

    this.engine.runRenderLoop(() => {
      if (this.disposed || !this.scene || !this.engine) return;
      const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
      this.stepFrame(dt);
      this.scene.render();
      const metrics = this.perf.recordFrame(
        this.engine.getDeltaTime(),
        this.graphicsSettings.adaptiveResolution
      );
      if (metrics) {
        this.engine.setHardwareScalingLevel(metrics.adaptiveScale);
        this.context?.onMetrics?.(metrics);
      }
    });

    this.context.onReady?.();
  }

  private syncActiveSkin(): void {
    const id = this.progress.getProgress().selectedSkin;
    const spec = MARBLE_SKINS.find((s) => s.id === id) ?? MARBLE_SKINS[0];
    this.marbleVis?.applySkin(spec);
  }

  private loadLevelVisuals(level: MarbleLevelConfig): void {
    const world = getWorldById(level.worldId);
    this.physics = new MarblePhysicsEngine(
      level.segments,
      level.obstacles,
      level.gems,
      level.fallFloorY,
      world.style,
      level.powerups
    );
    this.worldBuilder?.build(
      world,
      level,
      this.physics.segments,
      this.physics.obstacles,
      this.physics.gems,
      this.physics.powerups
    );
    this.marbleVis?.sync(FIXED_DT, this.physics.state, 0);
    this.cameraCtrl?.reset(
      this.physics.state.courseYawRad,
      this.physics.state.x,
      this.physics.state.y,
      this.physics.state.z
    );
  }

  private beginLevel(level: MarbleLevelConfig): void {
    this.activeLevel = level;
    this.elapsedSec = 0;
    this.runScore = 0;
    this.gemsCollected = 0;
    this.secretsCollected = 0;
    this.falls = 0;
    this.accumulator = 0;
    this.keys.clear();
    this.jumpQueued = false;
    this.loadLevelVisuals(level);
    this.syncActiveSkin();
    this.screen = 'playing';
    this.context?.onHudUpdate?.({ isPaused: false, score: 0 });
    this.ui?.mountHud(this.buildHudData(), this.isTouch);
    this.canvas?.focus();
  }

  private retryFromCheckpoint(): void {
    if (!this.physics) return;
    this.physics.respawnAtCheckpoint();
    this.cameraCtrl?.reset(
      this.physics.state.checkpointYaw,
      this.physics.state.x,
      this.physics.state.y,
      this.physics.state.z
    );
    this.screen = 'playing';
    this.context?.onHudUpdate?.({ isPaused: false });
    this.ui?.mountHud(this.buildHudData(), this.isTouch);
    this.canvas?.focus();
  }

  private bindInputs(): void {
    this.keyDownHandler = (e: KeyboardEvent) => {
      if (this.disposed) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.screen === 'playing') this.pause();
        else if (this.screen === 'paused') this.resume();
        return;
      }
      if (e.code === 'KeyR' && (this.screen === 'playing' || this.screen === 'fall')) {
        this.retryFromCheckpoint();
        return;
      }
      if (e.code === 'KeyC' && this.screen === 'playing') {
        this.cameraCtrl?.resetManualOrbit();
        return;
      }
      if (e.code === 'Space') {
        if (this.screen === 'playing') {
          e.preventDefault();
          this.jumpQueued = true;
        }
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && this.screen === 'playing') {
        e.preventDefault();
      }
      this.keys.add(e.code);
    };
    window.addEventListener('keydown', this.keyDownHandler);

    this.keyUpHandler = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };
    window.addEventListener('keyup', this.keyUpHandler);

    this.resizeHandler = () => this.engine?.resize();
    window.addEventListener('resize', this.resizeHandler);

    if (this.canvas) {
      this.contextMenuHandler = (e: MouseEvent) => {
        if (this.screen === 'playing') e.preventDefault();
      };
      this.canvas.addEventListener('contextmenu', this.contextMenuHandler);

      this.pointerDownHandler = (e: PointerEvent) => {
        if (this.screen !== 'playing') return;
        this.audio.unlock();
        if (e.button === 2 || e.button === 0) {
          this.activeCamPointerId = e.pointerId;
          this.lastPointerX = e.clientX;
          this.lastPointerY = e.clientY;
          this.cameraCtrl?.setDragging(true);
        }
      };
      this.pointerMoveHandler = (e: PointerEvent) => {
        if (this.screen !== 'playing' || this.activeCamPointerId !== e.pointerId) return;
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.cameraCtrl?.applyManualDelta(
          dx * 0.0055,
          dy * 0.0085,
          this.progress.getSettings().cameraSensitivity
        );
      };
      this.pointerUpHandler = (e: PointerEvent) => {
        if (this.activeCamPointerId === e.pointerId) {
          this.activeCamPointerId = null;
          this.cameraCtrl?.setDragging(false);
        }
      };
      this.wheelHandler = (e: WheelEvent) => {
        if (this.screen !== 'playing') return;
        e.preventDefault();
        const scale = e.deltaMode === 1 ? 16 : 1;
        this.cameraCtrl?.applyManualDelta(
          e.deltaX * scale * 0.003,
          e.deltaY * scale * 0.0035,
          this.progress.getSettings().cameraSensitivity
        );
      };
      this.canvas.addEventListener('pointerdown', this.pointerDownHandler);
      window.addEventListener('pointermove', this.pointerMoveHandler);
      window.addEventListener('pointerup', this.pointerUpHandler);
      window.addEventListener('pointercancel', this.pointerUpHandler);
      this.canvas.addEventListener('wheel', this.wheelHandler, { passive: false });
    }
  }

  private buildHudData(): MarbleHudData {
    const world = getWorldById(this.activeLevel.worldId);
    const phys = this.physics;
    const totalCp = phys ? phys.segments.filter((s) => s.spec.isCheckpoint).length : 0;
    const passedCp = phys
      ? phys.segments.slice(0, phys.state.checkpointIdx + 1).filter((s) => s.spec.isCheckpoint).length
      : 0;
    return {
      worldName: world.name,
      worldAccent: world.accentHex,
      levelId: this.activeLevel.id,
      levelTitle: this.activeLevel.title,
      score: this.runScore,
      elapsedSec: this.elapsedSec,
      speedKmh: Math.round((phys?.state.speed ?? 0) * 3.6),
      gemsCollected: this.gemsCollected,
      totalGems: this.activeLevel.gems.length,
      progressPct: phys?.getProgressPct() ?? 0,
      checkpointIdx: passedCp,
      totalCheckpoints: totalCp,
      distanceRemainingM: phys?.getDistanceRemaining() ?? 0,
      canJump: Boolean(phys?.state.grounded),
      speedBoostSec: phys?.state.speedBoostRemaining ?? 0,
      magnetSec: phys?.state.magnetRemaining ?? 0,
      hasShield: Boolean(phys?.state.hasShield),
    };
  }

  private stepFrame(dt: number): void {
    const t = performance.now() * 0.001;
    if (this.screen === 'map') {
      if (this.camera && this.physics) {
        const s = this.physics.state;
        const yaw = t * 0.28;
        this.camera.position.set(s.x + Math.sin(yaw) * 14, s.y + 6.5, s.z - Math.cos(yaw) * 14);
        this.camera.setTarget(new Vector3(s.x, s.y + 1.0, s.z + 16));
        this.worldBuilder?.sync(
          t,
          this.physics.segments,
          this.physics.obstacles,
          this.physics.gems,
          0,
          this.physics.powerups
        );
      }
      return;
    }

    if (this.screen === 'victory' && this.physics) {
      const s = this.physics.state;
      this.cameraCtrl?.updateVictoryOrbit(dt, s.x, s.y, s.z, t);
      this.worldBuilder?.sync(
        t,
        this.physics.segments,
        this.physics.obstacles,
        this.physics.gems,
        s.checkpointIdx,
        this.physics.powerups
      );
      this.marbleVis?.sync(dt, s, 1);
      return;
    }

    if (this.screen !== 'playing' || !this.physics) {
      this.audio.updateRollingAudio(0, false);
      return;
    }

    this.elapsedSec += dt;
    this.accumulator += dt;

    let moveX = this.touchMoveX;
    let moveZ = this.touchMoveZ;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ -= 1;

    while (this.accumulator >= FIXED_DT) {
      this.accumulator -= FIXED_DT;
      const ev = this.physics.stepFixed(FIXED_DT, {
        moveX: Math.max(-1, Math.min(1, moveX)),
        moveZ: Math.max(-1, Math.min(1, moveZ)),
        jumpRequested: this.jumpQueued,
        cameraYawRad: this.cameraCtrl?.getMovementYaw() ?? 0,
      });
      this.jumpQueued = false;

      if (ev.jumped) {
        this.audio.playJump();
        this.cameraCtrl?.triggerFeedback('jump');
      }
      if (ev.landed && ev.landingSpeed > 4.5) {
        const k = Math.min(1, ev.landingSpeed / 16);
        this.audio.playLanding(k);
        this.cameraCtrl?.triggerFeedback('land', k);
      }
      if (ev.bounced) {
        this.audio.playCollision(0.75);
        this.cameraCtrl?.triggerFeedback('collision', 0.55);
      }
      if (ev.boosted) {
        this.audio.playBoost();
        this.cameraCtrl?.triggerFeedback('boost');
      }
      if (ev.shieldAbsorbed) {
        this.audio.playShieldAbsorb();
        this.cameraCtrl?.triggerFeedback('collision', 0.45);
        this.ui?.showToast('SHIELD ABSORBED!', '#34D399');
      } else if (ev.collidedIntensity > 0.15) {
        this.audio.playCollision(ev.collidedIntensity);
        this.cameraCtrl?.triggerFeedback('collision', ev.collidedIntensity);
        if (ev.impactPos) {
          this.marbleVis?.spawnBurst(
            new Vector3(ev.impactPos.x, ev.impactPos.y, ev.impactPos.z),
            new Color3(1, 0.82, 0.32),
            10,
            6.5
          );
        }
      }
      if (ev.collectedGems > 0) {
        this.gemsCollected += ev.collectedGems;
        this.runScore += ev.collectedGems * (ev.collectedSecret ? 120 : 55);
        if (ev.collectedSecret) this.secretsCollected += 1;
        this.audio.playGem(ev.collectedGems > 1);
        const wAccent = getWorldById(this.activeLevel.worldId).accentHex;
        this.ui?.showToast(
          ev.collectedSecret
            ? 'SECRET DIAMOND +5!'
            : ev.collectedGems > 1
              ? `+${ev.collectedGems} GEMS`
              : '+1 GEM',
          ev.collectedSecret ? '#F472B6' : '#FDE047'
        );
        this.marbleVis?.spawnBurst(
          new Vector3(this.physics.state.x, this.physics.state.y, this.physics.state.z),
          Color3.FromHexString(wAccent),
          14,
          7
        );
      }
      if (ev.activatedPowerup) {
        this.audio.playPowerup(ev.activatedPowerup);
        this.cameraCtrl?.triggerFeedback('boost');
        const label =
          ev.activatedPowerup === 'speed'
            ? 'SPEED BOOST'
            : ev.activatedPowerup === 'magnet'
              ? 'MAGNET ACTIVE'
              : 'SHIELD READY';
        this.ui?.showToast(label, '#67E8F9');
        this.marbleVis?.spawnBurst(
          new Vector3(this.physics.state.x, this.physics.state.y, this.physics.state.z),
          new Color3(0.4, 0.9, 1),
          18,
          8
        );
      }
      if (ev.activatedCheckpoint !== null) {
        this.runScore += 150;
        this.audio.playCheckpoint();
        this.cameraCtrl?.triggerFeedback('checkpoint');
        this.ui?.showToast('CHECKPOINT', '#34D399');
      }
      if (ev.fell) {
        this.falls += 1;
        this.screen = 'fall';
        this.audio.playFall();
        this.audio.updateRollingAudio(0, false);
        this.ui?.renderFallRetry(this.physics.state.checkpointIdx > 0);
        return;
      }
      if (ev.reachedFinish) {
        this.handleFinish();
        return;
      }
    }

    const density =
      this.graphicsSettings.quality === 'low' ? 0.35 : this.graphicsSettings.particleDensity;
    this.marbleVis?.sync(dt, this.physics.state, density);
    this.worldBuilder?.sync(
      this.elapsedSec,
      this.physics.segments,
      this.physics.obstacles,
      this.physics.gems,
      this.physics.state.checkpointIdx,
      this.physics.powerups
    );
    this.cameraCtrl?.update(dt, this.physics.state, this.physics.segments);
    this.audio.updateRollingAudio(this.physics.state.speed, this.physics.state.grounded);

    const progressBonus = (this.physics?.getProgressPct() ?? 0) * 10;
    const liveScore = Math.max(this.runScore, this.runScore + progressBonus);

    const now = performance.now();
    if (now - this.lastHudEmit > 60) {
      this.lastHudEmit = now;
      const hud = { ...this.buildHudData(), score: liveScore };
      this.ui?.updateHud(hud);
      this.context?.onHudUpdate?.({
        score: liveScore,
        speedKmh: hud.speedKmh,
        coins: this.gemsCollected,
      });
    }
  }

  private handleFinish(): void {
    if (this.screen === 'victory') return;
    this.screen = 'victory';
    this.audio.updateRollingAudio(0, false);
    this.audio.playVictory();
    if (this.physics) {
      this.marbleVis?.spawnBurst(
        new Vector3(this.physics.state.x, this.physics.state.y + 1, this.physics.state.z),
        new Color3(0.2, 0.96, 0.55),
        32,
        10
      );
    }

    const world = getWorldById(this.activeLevel.worldId);
    const timeBonus = Math.max(200, Math.round(6000 / Math.max(12, this.elapsedSec)));
    const totalScore = this.runScore + timeBonus + (this.falls === 0 ? 500 : 0);
    const result = this.progress.recordCompletion({
      level: this.activeLevel,
      world,
      elapsedSec: this.elapsedSec,
      gemsCollected: this.gemsCollected,
      secretsCollected: this.secretsCollected,
      falls: this.falls,
      score: totalScore,
    });
    const meta = {
      levelId: this.activeLevel.id,
      stars: result.starsEarned,
      gems: result.gemsCollected,
      timeSec: result.elapsedSec,
    };
    this.context?.onScore?.(result.score, meta);
    this.context?.onGameOver?.(result.score, meta);
    this.ui?.renderVictory(result);
  }

  public openWorldMap(): void {
    this.screen = 'map';
    this.audio.updateRollingAudio(0, false);
    this.loadLevelVisuals(this.activeLevel);
    this.context?.onHudUpdate?.({ isPaused: false, statusText: 'World Map' });
    this.ui?.renderWorldMap(this.progress.getProgress(), this.progress.getSettings(), (wId) =>
      this.progress.isWorldUnlocked(wId)
    );
  }

  public start(): void {
    this.openWorldMap();
  }

  public pause(): void {
    if (this.screen !== 'playing') return;
    this.screen = 'paused';
    this.audio.updateRollingAudio(0, false);
    this.context?.onHudUpdate?.({ isPaused: true });
    this.ui?.renderPause(this.progress.getProgress(), this.progress.getSettings());
  }

  public resume(): void {
    if (this.screen !== 'paused') return;
    this.screen = 'playing';
    this.context?.onHudUpdate?.({ isPaused: false });
    this.ui?.mountHud(this.buildHudData(), this.isTouch);
    this.canvas?.focus();
  }

  public restart(): void {
    this.beginLevel(this.activeLevel);
  }

  public setGraphics(settings: Partial<GraphicsSettings>): void {
    this.graphicsSettings = { ...this.graphicsSettings, ...settings };
    if (settings.quality) {
      this.worldBuilder?.setGraphicsQuality(settings.quality);
    }
    if (this.engine && settings.hardwareScalingLevel) {
      this.engine.setHardwareScalingLevel(settings.hardwareScalingLevel);
    }
  }

  public setMuted(muted: boolean, volume?: number): void {
    const s = this.progress.getSettings();
    this.audio.configure(muted || !s.sfxEnabled, volume ?? s.sfxVolume, s.musicEnabled);
  }

  public setTouchInput(input: Partial<TouchInputState>): void {
    this.touchMoveX = input.moveX ?? 0;
    this.touchMoveZ = input.moveY ?? 0;
    if (input.jump) this.jumpQueued = true;
  }

  public async dispose(): Promise<void> {
    this.disposed = true;
    this.screen = 'map';
    if (this.keyDownHandler) window.removeEventListener('keydown', this.keyDownHandler);
    if (this.keyUpHandler) window.removeEventListener('keyup', this.keyUpHandler);
    if (this.resizeHandler) window.removeEventListener('resize', this.resizeHandler);
    if (this.pointerDownHandler && this.canvas) this.canvas.removeEventListener('pointerdown', this.pointerDownHandler);
    if (this.pointerMoveHandler) window.removeEventListener('pointermove', this.pointerMoveHandler);
    if (this.pointerUpHandler) {
      window.removeEventListener('pointerup', this.pointerUpHandler);
      window.removeEventListener('pointercancel', this.pointerUpHandler);
    }
    if (this.contextMenuHandler && this.canvas) this.canvas.removeEventListener('contextmenu', this.contextMenuHandler);
    if (this.wheelHandler && this.canvas) this.canvas.removeEventListener('wheel', this.wheelHandler);

    this.ui?.dispose();
    this.ui = null;
    this.marbleVis?.dispose();
    this.marbleVis = null;
    this.worldBuilder?.dispose();
    this.worldBuilder = null;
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

export function createMarbleRushGame(): GameInstance {
  return new MarbleRush3DGame();
}
