import {
  Engine,
  FreeCamera,
  Scene,
  Vector3,
  WebGPUEngine,
} from '@babylonjs/core';
import {
  PerformanceMonitor,
  type GameContext,
  type GameInstance,
  type GraphicsSettings,
  type TouchInputState,
} from '@playgrid/game-sdk';
import { AudioManager } from './audio/AudioManager.js';
import { BALANCE_LEVELS, BALANCE_WORLDS, getBalanceLevelsByWorld } from './config/levels.js';
import { CheckpointManager } from './managers/CheckpointManager.js';
import { CollectibleManager } from './managers/CollectibleManager.js';
import { ProgressManager } from './managers/ProgressManager.js';
import { PhysicsManager } from './physics/PhysicsManager.js';
import { PlatformManager } from './scene/PlatformManager.js';
import { CameraController } from './scene/CameraController.js';
import { RobotController } from './scene/RobotController.js';
import type { BalanceLevelDefinition, BalanceSettings, BalanceWorldDefinition } from './types.js';
import { BalanceUI, type BalanceHudData } from './ui/BalanceUI.js';

export * from './types.js';
export { BALANCE_WORLDS, BALANCE_LEVELS, getBalanceLevelsByWorld } from './config/levels.js';
export { PhysicsManager, FIXED_DT } from './physics/PhysicsManager.js';
export { BalanceController } from './physics/BalanceController.js';
export { CheckpointManager } from './managers/CheckpointManager.js';
export { CollectibleManager } from './managers/CollectibleManager.js';
export { ProgressManager } from './managers/ProgressManager.js';

export class RobotBalance3DGame implements GameInstance {
  public readonly id = 'robot-balance-3d';
  private canvas: HTMLCanvasElement | null = null;
  private engine: Engine | WebGPUEngine | null = null;
  private scene: Scene | null = null;
  private camera: FreeCamera | null = null;
  private context: GameContext | null = null;
  private graphicsSettings!: GraphicsSettings;

  private audio = new AudioManager();
  private perf = new PerformanceMonitor('webgl2');
  private progress = new ProgressManager();
  private ui: BalanceUI | null = null;

  private physics: PhysicsManager | null = null;
  private checkpoints: CheckpointManager | null = null;
  private collectibles = new CollectibleManager();
  private platformMgr: PlatformManager | null = null;
  private cameraCtrl: CameraController | null = null;
  private robot: RobotController | null = null;

  private settings: BalanceSettings = {
    sfxEnabled: true,
    musicEnabled: true,
    sfxVolume: 0.75,
    graphicsQuality: 'high',
    cameraSensitivity: 0.85,
    cameraSensitivityTier: 'low',
    cameraFollowStrength: 'medium',
    cameraDistance: 'normal',
    cameraHeight: 'normal',
    cameraAutoFollow: true,
    controlSensitivity: 1.0,
  };

  private activeWorld: BalanceWorldDefinition = BALANCE_WORLDS[0];
  private activeLevel: BalanceLevelDefinition = BALANCE_LEVELS[0];

  private screen: 'map' | 'playing' | 'paused' | 'victory' | 'gameover' = 'map';
  private disposed = false;

  // Input state
  private keys = new Set<string>();
  private jumpQueued = false;
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchBalance: -1 | 0 | 1 = 0;

  // Run telemetry
  private elapsedSec = 0;
  private falls = 0;
  private stabilitySamples = 0;
  private stabilitySum = 0;
  private lastHudEmit = 0;

  private keyDownHandler: ((e: KeyboardEvent) => void) | null = null;
  private keyUpHandler: ((e: KeyboardEvent) => void) | null = null;
  private resizeHandler: (() => void) | null = null;
  private pointerDownHandler: ((e: PointerEvent) => void) | null = null;
  private pointerMoveHandler: ((e: PointerEvent) => void) | null = null;
  private pointerUpHandler: ((e: PointerEvent) => void) | null = null;
  private contextMenuHandler: ((e: MouseEvent) => void) | null = null;
  private wheelHandler: ((e: WheelEvent) => void) | null = null;
  private activeCamPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;

  public async init(context: GameContext): Promise<void> {
    this.disposed = false;
    this.context = context;
    this.graphicsSettings = context.graphics;
    this.progress.load();
    this.loadSettings();
    this.settings.sfxEnabled = !context.muted;
    this.settings.sfxVolume = context.volume;
    this.settings.graphicsQuality = context.graphics.quality;
    this.audio.configure(context.muted, context.volume);

    const pState = this.progress.getState();
    const startLvl =
      BALANCE_LEVELS.find((l) => l.id === pState.highestUnlockedLevel) ?? BALANCE_LEVELS[0];
    this.activeLevel = startLvl;
    this.activeWorld = BALANCE_WORLDS.find((w) => w.id === startLvl.worldId) ?? BALANCE_WORLDS[0];

    const canvas = document.createElement('canvas');
    canvas.className = 'w-full h-full block outline-none';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.tabIndex = 0;
    context.container.innerHTML = '';
    context.container.appendChild(canvas);
    this.canvas = canvas;

    let useWebGPU = false;
    if (context.graphics.preferredBackend === 'webgpu' && (await WebGPUEngine.IsSupportedAsync)) {
      try {
        const gpu = new WebGPUEngine(canvas, { antialias: context.graphics.quality !== 'low' });
        await gpu.initAsync();
        this.engine = gpu;
        useWebGPU = true;
      } catch {
        useWebGPU = false;
      }
    }

    if (!this.engine) {
      this.engine = new Engine(canvas, context.graphics.quality !== 'low', {
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
      });
    }

    this.perf = new PerformanceMonitor(
      useWebGPU ? 'webgpu' : 'webgl2',
      context.graphics.hardwareScalingLevel
    );
    this.engine.setHardwareScalingLevel(context.graphics.hardwareScalingLevel);

    const scene = new Scene(this.engine);
    this.scene = scene;
    const cam = new FreeCamera('balanceCam', new Vector3(0, 4.5, -7.5), scene);
    cam.fov = 0.85;
    cam.minZ = 0.2;
    cam.maxZ = 320;
    this.camera = cam;
    this.cameraCtrl = new CameraController(cam);

    this.buildSceneForLevel(this.activeLevel);

    this.ui = new BalanceUI(context.container, {
      onSelectWorld: (id) => this.selectWorld(id),
      onSelectLevel: (id) => this.selectLevel(id),
      onPlayLevel: (lvl) => this.beginLevel(lvl),
      onTogglePause: () => {
        if (this.screen === 'playing') this.pause();
        else if (this.screen === 'paused') this.resume();
      },
      onToggleSound: () => {
        const nextMuted = !this.audio.isMuted();
        this.settings.sfxEnabled = !nextMuted;
        this.audio.configure(nextMuted, this.audio.getVolume());
        if (this.screen === 'map') this.openWorldMap();
        else if (this.screen === 'paused') this.ui?.renderPause(this.settings);
        else if (this.screen === 'playing') this.ui?.updateHud(this.buildHudData());
      },
      onVolumeChange: (vol) => {
        this.settings.sfxVolume = vol;
        this.audio.configure(this.audio.isMuted(), vol);
      },
      onUpdateSettings: (partial) => {
        this.settings = { ...this.settings, ...partial };
        this.saveSettings();
        if (partial.graphicsQuality && this.engine) {
          const scale = partial.graphicsQuality === 'low' ? 1.5 : partial.graphicsQuality === 'medium' ? 1.25 : 1;
          this.engine.setHardwareScalingLevel(scale);
        }
        if (this.screen === 'paused') this.ui?.renderPause(this.settings);
      },
      onResetSettings: () => {
        this.settings = {
          sfxEnabled: true,
          musicEnabled: true,
          sfxVolume: 0.75,
          graphicsQuality: 'high',
          cameraSensitivity: 0.85,
          cameraSensitivityTier: 'low',
          cameraFollowStrength: 'medium',
          cameraDistance: 'normal',
          cameraHeight: 'normal',
          cameraAutoFollow: true,
          controlSensitivity: 1.0,
        };
        this.saveSettings();
        this.audio.configure(false, this.settings.sfxVolume);
        this.engine?.setHardwareScalingLevel(1);
        return this.settings;
      },
      onResetCamera: () => {
        this.cameraCtrl?.resetManualCamera();
        this.ui?.showToast('Camera Reset');
      },
      onOpenSettings: () => this.pause(),
      onRetryCheckpoint: () => this.retryCheckpoint(),
      onRestartLevel: () => this.beginLevel(this.activeLevel),
      onBackToLevels: () => this.openWorldMap(),
      onNextLevel: (lvl) => this.beginLevel(lvl),
      onDismissTutorial: () => this.progress.markTutorialSeen(),
      onTouchMove: (x, z) => {
        this.touchMoveX = x;
        this.touchMoveZ = z;
      },
      onTouchBalance: (dir) => {
        this.touchBalance = dir;
      },
      onTouchJump: () => {
        this.jumpQueued = true;
      },
      onUserInteract: () => this.audio.unlock(),
    });

    this.bindInputs();
    this.openWorldMap();
    this.context?.onReady?.();

    this.engine.runRenderLoop(() => {
      if (this.disposed || !this.scene || !this.engine) return;
      const dt = Math.min(this.engine.getDeltaTime() / 1000, 0.05);
      const metrics = this.perf.recordFrame(dt * 1000, this.graphicsSettings.adaptiveResolution);
      if (metrics) {
        this.engine.setHardwareScalingLevel(metrics.adaptiveScale);
        this.context?.onMetrics?.(metrics);
      }
      this.tick(dt);
      this.scene.render();
    });
  }

  private buildSceneForLevel(level: BalanceLevelDefinition): void {
    if (!this.scene) return;
    this.activeLevel = level;
    this.activeWorld = BALANCE_WORLDS.find((w) => w.id === level.worldId) ?? BALANCE_WORLDS[0];

    this.platformMgr?.dispose();
    this.robot?.dispose();

    this.physics = new PhysicsManager(level);
    this.checkpoints = new CheckpointManager(level);
    this.collectibles.load(level.crystals);

    this.platformMgr = new PlatformManager(
      this.scene,
      this.activeWorld,
      level,
      this.physics.platforms,
      this.collectibles.getItems(),
      this.settings.graphicsQuality !== 'low',
      this.physics.obstacles,
      this.physics.creatures
    );
    this.cameraCtrl?.resetHeading(0);
    this.robot = new RobotController(this.scene, this.platformMgr.shadowGen);
    this.robot.updateVisual(
      0,
      this.physics.state,
      { stabilityPct: 100, status: 'stable', rollAngle: 0, balanceError: 0, appliedTorque: 0, centerOfMassOffset: 0, tippingOver: false },
      'idle'
    );
  }

  private selectWorld(worldId: number): void {
    if (!this.progress.isWorldUnlocked(worldId)) return;
    const w = BALANCE_WORLDS.find((item) => item.id === worldId);
    if (!w) return;
    this.audio.playClick();
    const lvls = getBalanceLevelsByWorld(worldId);
    const pState = this.progress.getState();
    const pick =
      lvls.find((l) => this.progress.isLevelUnlocked(l.id) && !pState.levels[l.id]?.completed) ??
      lvls[0];
    if (pick) this.buildSceneForLevel(pick);
    this.openWorldMap();
  }

  private selectLevel(levelId: number): void {
    if (!this.progress.isLevelUnlocked(levelId)) return;
    const lvl = BALANCE_LEVELS.find((l) => l.id === levelId);
    if (!lvl) return;
    this.audio.playClick();
    this.buildSceneForLevel(lvl);
    this.openWorldMap();
  }

  private openWorldMap(): void {
    this.screen = 'map';
    this.keys.clear();
    this.ui?.renderWorldSelect(
      this.progress.getState(),
      this.activeWorld,
      this.activeLevel,
      (id) => this.progress.isWorldUnlocked(id),
      (id) => this.progress.isLevelUnlocked(id),
      this.audio.isMuted()
    );
  }

  private beginLevel(level: BalanceLevelDefinition): void {
    this.buildSceneForLevel(level);
    this.screen = 'playing';
    this.elapsedSec = 0;
    this.falls = 0;
    this.stabilitySamples = 0;
    this.stabilitySum = 0;
    this.lastHudEmit = 0;
    this.jumpQueued = false;
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.touchBalance = 0;

    const showTut = level.id === 1 && !this.progress.getState().tutorialSeen;
    this.ui?.mountHud(this.buildHudData(), showTut);
    this.canvas?.focus();
    this.audio.playClick();
  }

  private retryCheckpoint(): void {
    if (!this.physics || !this.checkpoints) return;
    const pos = this.checkpoints.getRespawnPosition();
    this.physics.respawnAt(pos.x, pos.y, pos.z);
    const route = this.physics.getRouteProgress();
    this.cameraCtrl?.resetHeading(route.courseYawRad);
    this.screen = 'playing';
    this.jumpQueued = false;
    this.ui?.mountHud(this.buildHudData(), false);
    this.canvas?.focus();
    this.audio.playClick();
  }

  private loadSettings(): void {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem('playgrid-robot-balance-settings-v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<BalanceSettings>;
        this.settings = { ...this.settings, ...parsed };
      }
    } catch {
      // Ignore storage error
    }
  }

  private saveSettings(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem('playgrid-robot-balance-settings-v1', JSON.stringify(this.settings));
    } catch {
      // Ignore storage error
    }
  }

  private bindInputs(): void {
    this.keyDownHandler = (e: KeyboardEvent) => {
      if (this.disposed) return;
      this.audio.unlock();
      this.keys.add(e.code);

      if (e.code === 'Escape') {
        if (this.screen === 'playing') this.pause();
        else if (this.screen === 'paused') this.resume();
        return;
      }
      if (e.code === 'KeyC' && this.screen === 'playing') {
        this.cameraCtrl?.resetManualCamera();
        this.ui?.showToast('Camera Reset');
        return;
      }
      if (e.code === 'KeyR' && (this.screen === 'playing' || this.screen === 'gameover')) {
        this.retryCheckpoint();
        return;
      }
      if (e.code === 'Space' && this.screen === 'playing') {
        e.preventDefault();
        this.jumpQueued = true;
      }
    };

    this.keyUpHandler = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    this.resizeHandler = () => {
      this.engine?.resize();
    };

    this.pointerDownHandler = (e: PointerEvent) => {
      if (this.screen !== 'playing' || e.button !== 2) return;
      this.activeCamPointerId = e.pointerId;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.cameraCtrl?.setManualDragging(true);
      try {
        this.canvas?.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure
      }
    };

    this.pointerMoveHandler = (e: PointerEvent) => {
      if (this.activeCamPointerId !== e.pointerId || this.screen !== 'playing') return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.cameraCtrl?.applyManualDelta(
        dx * 0.0055,
        dy * 0.012,
        this.settings.cameraSensitivityTier
      );
    };

    this.pointerUpHandler = (e: PointerEvent) => {
      if (this.activeCamPointerId !== e.pointerId) return;
      this.activeCamPointerId = null;
      this.cameraCtrl?.setManualDragging(false);
      try {
        this.canvas?.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release error
      }
    };

    this.contextMenuHandler = (e: MouseEvent) => {
      if (this.screen === 'playing') e.preventDefault();
    };

    this.wheelHandler = (e: WheelEvent) => {
      if (this.screen !== 'playing') return;
      e.preventDefault();
      const modeMult = e.deltaMode === 1 ? 18 : 1;
      const nx = e.deltaX * modeMult;
      const ny = e.deltaY * modeMult;
      this.cameraCtrl?.applyManualDelta(
        nx * 0.0022,
        ny * 0.0055,
        this.settings.cameraSensitivityTier
      );
    };

    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
    window.addEventListener('resize', this.resizeHandler);
    this.canvas?.addEventListener('pointerdown', this.pointerDownHandler);
    window.addEventListener('pointermove', this.pointerMoveHandler);
    window.addEventListener('pointerup', this.pointerUpHandler);
    window.addEventListener('pointercancel', this.pointerUpHandler);
    this.canvas?.addEventListener('contextmenu', this.contextMenuHandler);
    this.canvas?.addEventListener('wheel', this.wheelHandler, { passive: false });
  }

  private getFinishZ(): number {
    const fin = this.activeLevel.platforms.find((p) => p.isFinish);
    return fin ? fin.position.z : 32;
  }

  private buildHudData(
    stabilityPct = 100,
    status: BalanceHudData['balanceStatus'] = 'stable',
    rollAngle = 0
  ): BalanceHudData {
    const route = this.physics?.getRouteProgress() ?? {
      progressPct: 0,
      distanceRemaining: 0,
      sectionName: 'Launch Pad',
      hintText: undefined,
      courseYawRad: 0,
    };

    return {
      level: this.activeLevel,
      world: this.activeWorld,
      checkpointIdx: this.checkpoints?.getActiveIndex() ?? 0,
      totalCheckpoints: this.checkpoints?.getTotalCheckpoints() ?? 0,
      progressPct: route.progressPct,
      distanceRemaining: route.distanceRemaining,
      sectionName: route.sectionName,
      hintText: route.hintText,
      stabilityPct,
      rollAngle,
      balanceStatus: status,
      crystals: this.collectibles.getCollectedCount(),
      totalCrystals: this.collectibles.getTotalCount(),
      muted: this.audio.isMuted(),
    };
  }

  private tick(dt: number): void {
    if (this.screen === 'map') {
      this.cameraCtrl?.updateIdle(performance.now() * 0.001);
      this.platformMgr?.sync(
        dt,
        this.elapsedSec,
        this.physics?.platforms ?? [],
        this.collectibles.getItems(),
        this.physics?.obstacles ?? [],
        this.physics?.creatures ?? []
      );
      return;
    }

    if (this.screen === 'victory' || this.screen === 'gameover') {
      if (this.robot && this.physics) {
        this.robot.updateVisual(
          dt,
          this.physics.state,
          { stabilityPct: 100, status: 'stable', rollAngle: 0, balanceError: 0, appliedTorque: 0, centerOfMassOffset: 0, tippingOver: false },
          this.screen === 'victory' ? 'celebrate' : 'fall'
        );
      }
      return;
    }

    if (this.screen !== 'playing' || !this.physics || !this.robot || !this.platformMgr || !this.checkpoints) {
      return;
    }

    this.elapsedSec += dt;

    // Gather keyboard + touch input
    let moveX = this.touchMoveX;
    let moveZ = this.touchMoveZ;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ -= 1;
    moveX = Math.max(-1, Math.min(1, moveX));
    moveZ = Math.max(-1, Math.min(1, moveZ));

    let bal = this.touchBalance;
    if (this.keys.has('KeyQ')) bal -= 1;
    if (this.keys.has('KeyE')) bal += 1;
    bal = Math.max(-1, Math.min(1, bal)) as -1 | 0 | 1;

    const jumpNow = this.jumpQueued;
    this.jumpQueued = false;

    const route = this.physics.getRouteProgress();

    // Fixed-timestep physics step uses ONLY automatic camera heading (manual orbit never steers the robot!)
    const events = this.physics.stepFrame(dt, {
      moveX,
      moveZ,
      balanceInput: bal,
      jumpRequested: jumpNow,
      controlSensitivity: this.settings.controlSensitivity,
      courseYawRad: route.courseYawRad,
      cameraYawRad: this.cameraCtrl?.getMovementYaw() ?? 0,
    });

    this.stabilitySamples += 1;
    this.stabilitySum += events.telemetry.stabilityPct;

    if (events.jumped) this.audio.playJump();
    if (events.landed) {
      this.robot.triggerLand();
      this.audio.playLand();
    }
    if (events.sprung) this.audio.playSpring();
    if (events.hitHazard) {
      this.audio.playBalanceWarning();
      if (events.hitLabel) this.ui?.showToast(events.hitLabel);
    }
    if (events.telemetry.status === 'critical') this.audio.playBalanceWarning();

    const horizSpeed = Math.hypot(this.physics.state.vx, this.physics.state.vz);
    if (this.physics.state.grounded && horizSpeed > 0.6) {
      this.audio.playFootstep(horizSpeed);
    }

    // Check collectible pickups
    const picked = this.collectibles.checkPickup(
      this.physics.state.x,
      this.physics.state.y,
      this.physics.state.z
    );
    if (picked) {
      this.audio.playCrystal();
      this.ui?.showToast(`+1 Crystal (${this.collectibles.getCollectedCount()}/${this.collectibles.getTotalCount()})`);
    }

    // Check checkpoints & finish platform
    const standing = events.standingPlatform;
    if (standing?.spec.isCheckpoint) {
      const activated = this.checkpoints.tryActivate(standing.spec.id, {
        x: standing.spec.position.x,
        y: standing.spec.position.y + standing.spec.size.y * 0.5,
        z: standing.spec.position.z,
      });
      if (activated) {
        this.platformMgr.activateCheckpointVisual(standing.spec.id);
        this.audio.playCheckpoint();
        this.ui?.showToast('Checkpoint Saved!');
      }
    }

    if (standing?.spec.isFinish) {
      this.handleVictory();
      return;
    }

    // Check fall below platform floor
    if (events.fellOutOfBounds) {
      this.handleFall();
      return;
    }

    // Sync 3D visual meshes & robot animations
    const animState = this.robot.resolveAnimState(this.physics.state, events.telemetry, 'playing');
    this.robot.updateVisual(dt, this.physics.state, events.telemetry, animState);
    this.platformMgr.sync(
      dt,
      this.elapsedSec,
      this.physics.platforms,
      this.collectibles.getItems(),
      this.physics.obstacles,
      this.physics.creatures
    );

    // Subtle heading-based follow camera + manual mouse/trackpad orbit
    this.cameraCtrl?.updateFollow(
      dt,
      this.physics.state,
      this.settings,
      !this.physics.state.grounded && this.physics.state.vy < -5,
      this.physics.platforms,
      this.physics.obstacles
    );

    const now = performance.now();
    if (now - this.lastHudEmit > 60) {
      this.lastHudEmit = now;
      this.ui?.updateHud(
        this.buildHudData(
          events.telemetry.stabilityPct,
          events.telemetry.status,
          events.telemetry.rollAngle
        )
      );
    }
  }

  private handleFall(): void {
    this.falls += 1;
    this.screen = 'gameover';
    this.audio.playFall();
    const progressPct = this.physics?.getRouteProgress().progressPct ?? 0;
    this.ui?.renderGameOver({
      level: this.activeLevel,
      checkpointIdx: this.checkpoints?.getActiveIndex() ?? 0,
      totalCheckpoints: this.checkpoints?.getTotalCheckpoints() ?? 0,
      falls: this.falls,
      progressPct,
    });
  }

  private handleVictory(): void {
    this.screen = 'victory';
    this.audio.playVictory();
    const avgStabilityPct =
      this.stabilitySamples > 0 ? this.stabilitySum / this.stabilitySamples : 100;
    const crystals = this.collectibles.getCollectedCount();
    const totalCrystals = this.collectibles.getTotalCount();

    const result = this.progress.recordLevelCompletion({
      level: this.activeLevel,
      elapsedSec: this.elapsedSec,
      avgStabilityPct,
      falls: this.falls,
      crystalsCollected: crystals,
      totalCrystals,
    });

    const meta = {
      levelId: this.activeLevel.id,
      worldId: this.activeWorld.id,
      stars: result.starsEarned,
      crystals,
      falls: this.falls,
    };
    this.context?.onScore?.(result.stabilityScore, meta);
    this.context?.onGameOver?.(result.stabilityScore, meta);

    this.ui?.renderVictory({
      level: this.activeLevel,
      world: this.activeWorld,
      elapsedSec: this.elapsedSec,
      avgStabilityPct,
      falls: this.falls,
      crystals,
      totalCrystals,
      result,
    });
  }

  public start(): void {
    this.openWorldMap();
  }

  public pause(): void {
    if (this.screen === 'playing') {
      this.screen = 'paused';
      this.context?.onHudUpdate?.({ isPaused: true });
      this.ui?.renderPause(this.settings);
    }
  }

  public resume(): void {
    if (this.screen === 'paused') {
      this.screen = 'playing';
      this.context?.onHudUpdate?.({ isPaused: false });
      this.ui?.mountHud(this.buildHudData(), false);
      this.canvas?.focus();
    }
  }

  public restart(): void {
    this.beginLevel(this.activeLevel);
  }

  public setGraphics(settings: Partial<GraphicsSettings>): void {
    this.graphicsSettings = { ...this.graphicsSettings, ...settings };
    if (this.engine && settings.hardwareScalingLevel) {
      this.engine.setHardwareScalingLevel(settings.hardwareScalingLevel);
    }
  }

  public setMuted(muted: boolean, volume = 0.75): void {
    this.audio.configure(muted, volume);
  }

  public setTouchInput(input: Partial<TouchInputState>): void {
    this.touchMoveX = input.moveX ?? 0;
    this.touchMoveZ = input.moveY ?? 0;
    if (input.jump) this.jumpQueued = true;
  }

  public dispose(): void {
    this.disposed = true;
    this.screen = 'map';
    if (this.keyDownHandler) window.removeEventListener('keydown', this.keyDownHandler);
    if (this.keyUpHandler) window.removeEventListener('keyup', this.keyUpHandler);
    if (this.resizeHandler) window.removeEventListener('resize', this.resizeHandler);
    if (this.pointerDownHandler) this.canvas?.removeEventListener('pointerdown', this.pointerDownHandler);
    if (this.pointerMoveHandler) window.removeEventListener('pointermove', this.pointerMoveHandler);
    if (this.pointerUpHandler) {
      window.removeEventListener('pointerup', this.pointerUpHandler);
      window.removeEventListener('pointercancel', this.pointerUpHandler);
    }
    if (this.contextMenuHandler) this.canvas?.removeEventListener('contextmenu', this.contextMenuHandler);
    if (this.wheelHandler) this.canvas?.removeEventListener('wheel', this.wheelHandler);
    this.ui?.dispose();
    this.ui = null;
    this.robot?.dispose();
    this.robot = null;
    this.platformMgr?.dispose();
    this.platformMgr = null;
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

export function createRobotBalanceGame(): GameInstance {
  return new RobotBalance3DGame();
}
