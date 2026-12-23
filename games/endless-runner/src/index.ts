import {
  Engine,
  FreeCamera,
  Mesh,
  Scene,
  TransformNode,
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
import { RunnerAudioManager } from './audio/AudioManager.js';
import { ROBOT_SKINS, RUNNER_LEVELS, RUNNER_WORLDS, getLevelsByWorld } from './config/levels.js';
import { ProgressionManager } from './progression/ProgressionManager.js';
import { RobotCharacter } from './scene/RobotCharacter.js';
import { buildFuturisticWorld, type BuiltWorldEnv } from './scene/WorldBuilder.js';
import type {
  ObstacleKind,
  PowerUpKind,
  RobotAnimState,
  RobotSkinId,
  RunnerLevel,
  WorldDefinition,
} from './types.js';
import { RunnerUI, type GarageCameraPreset, type RunnerHudState } from './ui/RunnerUI.js';

export * from './types.js';
export { RUNNER_WORLDS, RUNNER_LEVELS, ROBOT_SKINS, getLevelsByWorld } from './config/levels.js';
export { ProgressionManager } from './progression/ProgressionManager.js';

interface ObstacleEntity {
  root: TransformNode;
  lane: number;
  x: number;
  z: number;
  kind: ObstacleKind;
  phase: number;
  clearedCounted: boolean;
}

interface CoinEntity {
  mesh: Mesh;
  lane: number;
  x: number;
  z: number;
  collected: boolean;
}

interface PowerUpEntity {
  root: TransformNode;
  kind: PowerUpKind;
  lane: number;
  z: number;
  collected: boolean;
}

const LANE_X = [-3.2, 0, 3.2];

export class EndlessRunner3DGame implements GameInstance {
  public readonly id = 'stratos-runner-3d';
  private canvas: HTMLCanvasElement | null = null;
  private engine: Engine | WebGPUEngine | null = null;
  private scene: Scene | null = null;
  private camera: FreeCamera | null = null;
  private context: GameContext | null = null;
  private graphicsSettings!: GraphicsSettings;

  private audio = new RunnerAudioManager();
  private perf = new PerformanceMonitor('webgl2');
  private progression = new ProgressionManager();
  private ui: RunnerUI | null = null;
  private worldEnv: BuiltWorldEnv | null = null;
  private character: RobotCharacter | null = null;

  private activeWorld: WorldDefinition = RUNNER_WORLDS[0];
  private activeLevel: RunnerLevel = RUNNER_LEVELS[0];
  private obstacles: ObstacleEntity[] = [];
  private coins: CoinEntity[] = [];
  private powerUps: PowerUpEntity[] = [];

  private keyDownHandler: ((e: KeyboardEvent) => void) | null = null;
  private resizeHandler: (() => void) | null = null;
  private pointerDownHandler: ((e: PointerEvent) => void) | null = null;
  private pointerMoveHandler: ((e: PointerEvent) => void) | null = null;
  private pointerUpHandler: (() => void) | null = null;

  private screen: 'map' | 'skins' | 'racing' | 'paused' | 'results' = 'map';
  private disposed = false;
  private animState: RobotAnimState = 'idle';
  private resultWasVictory = false;

  // Garage camera rotation state
  private garageOrbitAngle = 0.52;
  private isDraggingGarage = false;
  private dragStartX = 0;
  private dragStartAngle = 0;

  // Auto-advance countdown timer after victory
  private autoAdvanceTimerId: number | null = null;
  private autoAdvanceRemaining = 0;

  // Live Run Telemetry
  private currentLane = 1;
  private runnerX = 0;
  private runnerY = 0;
  private vy = 0;
  private isGrounded = true;
  private slideTimer = 0;
  private forwardSpeed = 23;
  private distance = 0;
  private coinCount = 0;
  private jumpsCleared = 0;
  private slidesCleared = 0;
  private spawnTimer = 0;
  private powerUpSpawnTimer = 8.5;
  private elapsedRunSec = 0;
  private lastHudEmit = 0;
  private announcedMissions = new Set<string>();

  // Functional Power-Up Timers
  private magnetTimer = 0;
  private hasShield = false;
  private boostTimer = 0;
  private doubleCoinsTimer = 0;
  private invulnTimer = 0;

  public async init(context: GameContext): Promise<void> {
    this.disposed = false;
    this.context = context;
    this.graphicsSettings = context.graphics;
    this.progression.load();
    this.audio.configure(context.muted, context.volume);

    // Pre-select highest unlocked level for convenience
    const pState = this.progression.getState();
    const startLvl =
      RUNNER_LEVELS.find((l) => l.id === pState.highestUnlockedLevel) ?? RUNNER_LEVELS[0];
    this.activeLevel = startLvl;
    this.activeWorld = RUNNER_WORLDS.find((w) => w.id === startLvl.worldId) ?? RUNNER_WORLDS[0];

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
        const gpuEngine = new WebGPUEngine(canvas, {
          antialias: context.graphics.quality !== 'low',
        });
        await gpuEngine.initAsync();
        this.engine = gpuEngine;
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
    const cam = new FreeCamera('runnerCam', new Vector3(0, 3.8, -8.4), scene);
    cam.fov = 0.85;
    cam.minZ = 0.25;
    cam.maxZ = 520;
    this.camera = cam;

    this.rebuildWorld(this.activeWorld);

    this.ui = new RunnerUI(context.container, {
      onSelectWorld: (worldId) => this.selectWorld(worldId),
      onSelectLevel: (levelId) => this.selectLevel(levelId),
      onPlayLevel: (level) => this.beginLevelRun(level),
      onOpenGarage: () => this.openGarage(),
      onBackToMap: () => this.openWorldMap(),
      onSelectOrBuySkin: (skinId) => this.handleSkinSelect(skinId),
      onGarageCameraPreset: (preset) => this.applyGarageCameraPreset(preset),
      onTogglePause: () => {
        if (this.screen === 'racing') this.pause();
        else if (this.screen === 'paused') this.resume();
      },
      onRestart: () => this.beginLevelRun(this.activeLevel),
      onNextLevel: (level) => this.beginLevelRun(level),
      onCancelAutoAdvance: () => this.cancelAutoAdvance(),
      onToggleMute: () => {
        const nextMuted = !this.audio.isMuted();
        this.audio.configure(nextMuted, this.audio.getVolume());
        this.refreshCurrentScreen();
      },
      onSetVolume: (vol) => {
        this.audio.configure(vol === 0 ? true : this.audio.isMuted(), vol);
      },
      onGetAudioState: () => ({
        muted: this.audio.isMuted(),
        volume: this.audio.getVolume(),
      }),
      onTouchLane: (delta) => this.shiftLane(delta),
      onTouchJump: () => this.triggerJump(),
      onTouchSlide: () => this.triggerSlide(),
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

  private getActiveSkinSpec() {
    const id = this.progression.getState().selectedSkinId;
    return ROBOT_SKINS.find((s) => s.id === id) ?? ROBOT_SKINS[0];
  }

  private rebuildWorld(world: WorldDefinition): void {
    if (!this.scene) return;
    this.clearEntities();
    this.worldEnv?.dispose();
    this.activeWorld = world;
    this.worldEnv = buildFuturisticWorld(this.scene, world);
    if (!this.character) {
      this.character = new RobotCharacter(this.scene, this.getActiveSkinSpec());
    } else {
      this.character.applySkin(this.getActiveSkinSpec());
    }
    this.character.root.position.set(0, 0, 0);
  }

  private selectWorld(worldId: number): void {
    if (!this.progression.isWorldUnlocked(worldId)) return;
    const found = RUNNER_WORLDS.find((w) => w.id === worldId);
    if (!found) return;
    this.audio.playUiClick();
    if (found.id !== this.activeWorld.id) this.rebuildWorld(found);

    // Select first unlocked uncompleted level in world, or first level in world
    const wLevels = getLevelsByWorld(worldId);
    const pState = this.progression.getState();
    const preferred =
      wLevels.find((l) => this.progression.isLevelUnlocked(l.id) && !pState.levels[l.id]?.completed) ??
      wLevels[0];
    if (preferred) this.activeLevel = preferred;
    this.openWorldMap();
  }

  private selectLevel(levelId: number): void {
    if (!this.progression.isLevelUnlocked(levelId)) return;
    const found = RUNNER_LEVELS.find((l) => l.id === levelId);
    if (!found) return;
    this.audio.playUiClick();
    this.activeLevel = found;
    const w = RUNNER_WORLDS.find((item) => item.id === found.worldId);
    if (w && w.id !== this.activeWorld.id) this.rebuildWorld(w);
    this.openWorldMap();
  }

  private openWorldMap(): void {
    this.cancelAutoAdvance();
    this.screen = 'map';
    this.animState = 'idle';
    this.character?.root.position.set(0, 0, 0);
    this.character?.root.rotation.set(0, Math.PI, 0);
    this.character?.setPowerUpAura(false, false);
    this.ui?.renderWorldAndLevelSelect(
      this.progression.getState(),
      this.activeWorld,
      this.activeLevel,
      (id) => this.progression.isWorldUnlocked(id),
      (id) => this.progression.isLevelUnlocked(id),
      this.audio.isMuted()
    );
  }

  private openGarage(): void {
    this.cancelAutoAdvance();
    this.screen = 'skins';
    this.animState = 'idle';
    this.garageOrbitAngle = 0.52;
    this.character?.root.position.set(-0.9, 0, 0);
    this.character?.root.rotation.set(0, Math.PI, 0);
    this.ui?.renderGarage(this.progression.getState(), (id) =>
      this.progression.canUnlockSkin(id)
    );
  }

  private applyGarageCameraPreset(preset: GarageCameraPreset): void {
    if (preset === 'quarter') this.garageOrbitAngle = 0.52;
    else if (preset === 'side') this.garageOrbitAngle = Math.PI / 2;
    else this.garageOrbitAngle = Math.PI;
  }

  private handleSkinSelect(skinId: RobotSkinId): void {
    const res = this.progression.unlockOrSelectSkin(skinId);
    if (!res.ok) {
      this.ui?.showToast(res.reason ?? 'Locked skin');
      return;
    }
    this.character?.applySkin(this.getActiveSkinSpec());
    if (res.bought) this.audio.playUnlock();
    else this.audio.playUiClick();
    this.ui?.renderGarage(this.progression.getState(), (id) =>
      this.progression.canUnlockSkin(id)
    );
  }

  private refreshCurrentScreen(): void {
    if (this.screen === 'map') {
      this.openWorldMap();
    } else if (this.screen === 'racing') {
      this.ui?.updateHud(this.buildHudState());
    } else if (this.screen === 'paused') {
      this.ui?.renderPause(this.audio.isMuted());
    }
  }

  private cancelAutoAdvance(): void {
    if (this.autoAdvanceTimerId !== null) {
      window.clearInterval(this.autoAdvanceTimerId);
      this.autoAdvanceTimerId = null;
    }
    this.autoAdvanceRemaining = 0;
  }

  private clearEntities(): void {
    for (const o of this.obstacles) o.root.dispose(false, true);
    for (const c of this.coins) c.mesh.dispose();
    for (const p of this.powerUps) p.root.dispose(false, true);
    this.obstacles = [];
    this.coins = [];
    this.powerUps = [];
  }

  private beginLevelRun(level: RunnerLevel): void {
    this.cancelAutoAdvance();
    const world = RUNNER_WORLDS.find((w) => w.id === level.worldId) ?? RUNNER_WORLDS[0];
    this.activeLevel = level;
    if (world.id !== this.activeWorld.id) this.rebuildWorld(world);
    this.clearEntities();

    this.screen = 'racing';
    this.animState = 'run';
    this.currentLane = 1;
    this.runnerX = 0;
    this.runnerY = 0;
    this.vy = 0;
    this.isGrounded = true;
    this.slideTimer = 0;
    this.forwardSpeed = level.baseSpeed;
    this.distance = 0;
    this.coinCount = 0;
    this.jumpsCleared = 0;
    this.slidesCleared = 0;
    this.spawnTimer = 1.05;
    this.powerUpSpawnTimer = 8.0;
    this.elapsedRunSec = 0;
    this.lastHudEmit = 0;
    this.announcedMissions.clear();
    this.magnetTimer = 0;
    this.hasShield = false;
    this.boostTimer = 0;
    this.doubleCoinsTimer = 0;
    this.invulnTimer = 0;

    this.character?.root.position.set(0, 0, 0);
    this.character?.root.rotation.set(0, 0, 0);
    this.character?.setPowerUpAura(false, false);

    // Pre-populate starter coins leading straight ahead
    for (let i = 0; i < 4; i++) this.spawnCoin(1, 22 + i * 5);

    this.ui?.mountHud(this.buildHudState());
    this.canvas?.focus();
    this.audio.playUiClick();
  }

  private shiftLane(delta: -1 | 1): void {
    if (this.screen !== 'racing') return;
    this.currentLane = Math.max(0, Math.min(2, this.currentLane + delta));
  }

  private triggerJump(): void {
    if (this.screen !== 'racing' || !this.isGrounded) return;
    this.vy = 13.8;
    this.isGrounded = false;
    this.slideTimer = 0;
    this.animState = 'jump';
    this.audio.playJump();
  }

  private triggerSlide(): void {
    if (this.screen !== 'racing') return;
    if (!this.isGrounded) {
      this.vy = -24;
    }
    this.slideTimer = 0.68;
    this.animState = 'slide';
    this.audio.playSlide();
  }

  private bindInputs(): void {
    this.keyDownHandler = (e: KeyboardEvent) => {
      if (this.disposed) return;
      this.audio.unlock();

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.screen === 'racing') this.pause();
        else if (this.screen === 'paused') this.resume();
        return;
      }

      if (this.screen !== 'racing') return;

      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        this.shiftLane(-1);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        this.shiftLane(1);
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
        e.preventDefault();
        this.triggerJump();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        this.triggerSlide();
      }
    };

    this.resizeHandler = () => {
      this.engine?.resize();
    };

    this.pointerDownHandler = (e: PointerEvent) => {
      if (this.screen !== 'skins') return;
      this.isDraggingGarage = true;
      this.dragStartX = e.clientX;
      this.dragStartAngle = this.garageOrbitAngle;
    };
    this.pointerMoveHandler = (e: PointerEvent) => {
      if (!this.isDraggingGarage || this.screen !== 'skins') return;
      const dx = e.clientX - this.dragStartX;
      this.garageOrbitAngle = this.dragStartAngle - dx * 0.008;
    };
    this.pointerUpHandler = () => {
      this.isDraggingGarage = false;
    };

    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('resize', this.resizeHandler);
    this.canvas?.addEventListener('pointerdown', this.pointerDownHandler);
    window.addEventListener('pointermove', this.pointerMoveHandler);
    window.addEventListener('pointerup', this.pointerUpHandler);
  }

  private spawnWave(): void {
    if (!this.worldEnv) return;
    const lvl = this.activeLevel;
    const pool = lvl.obstaclePool.length > 0 ? lvl.obstaclePool : (['low', 'tall'] as ObstacleKind[]);

    // Always guarantee at least 1 clear safe lane with collectibles
    const safeLane = Math.floor(Math.random() * 3);
    const blockedCount = Math.random() < lvl.obstacleDensity * 0.72 ? 2 : 1;
    const candidateLanes = [0, 1, 2].filter((l) => l !== safeLane);

    for (let i = 0; i < blockedCount && i < candidateLanes.length; i++) {
      const lane = candidateLanes[i];
      const kind = pool[Math.floor(Math.random() * pool.length)];
      const z = 128 + i * 2;
      const mesh = this.worldEnv.buildObstacleMesh(kind, LANE_X[lane], z);
      this.obstacles.push({
        root: mesh,
        lane,
        x: LANE_X[lane],
        z,
        kind,
        phase: Math.random() * Math.PI * 2,
        clearedCounted: false,
      });
    }

    // Spawn reward trail on the safe lane
    if (Math.random() < lvl.collectibleDensity) {
      for (let i = 0; i < 3; i++) {
        this.spawnCoin(safeLane, 126 + i * 5.2);
      }
    }
  }

  private spawnCoin(lane: number, z: number): void {
    if (!this.worldEnv) return;
    const mesh = this.worldEnv.buildCoinMesh(LANE_X[lane], z);
    this.coins.push({ mesh, lane, x: LANE_X[lane], z, collected: false });
  }

  private spawnPowerUp(): void {
    if (!this.worldEnv) return;
    const kinds: PowerUpKind[] = ['magnet', 'shield', 'boost', 'double_coins'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const lane = Math.floor(Math.random() * 3);
    const z = 132;
    const root = this.worldEnv.buildPowerUpMesh(kind, LANE_X[lane], z);
    this.powerUps.push({ root, kind, lane, z, collected: false });
  }

  private buildHudState(): RunnerHudState {
    const score = Math.floor(this.distance + this.coinCount * 10);
    const pState = this.progression.getState();
    const lvlRec = pState.levels[this.activeLevel.id];
    const completedIds = lvlRec?.completedMissionIds ?? [];

    let missionLabel = 'All level missions complete!';
    let missionPct = 1;
    const nextM = this.activeLevel.missions.find((m) => !completedIds.includes(m.id));
    if (nextM) {
      let cur = 0;
      if (nextM.type === 'distance') cur = this.distance;
      else if (nextM.type === 'coins') cur = this.coinCount;
      else if (nextM.type === 'jumps') cur = this.jumpsCleared;
      else if (nextM.type === 'slides') cur = this.slidesCleared;
      else if (nextM.type === 'score') cur = score;
      missionLabel = `${nextM.label} (${Math.min(nextM.target, Math.floor(cur))}/${nextM.target})`;
      missionPct = Math.max(0, Math.min(1, cur / nextM.target));
    }

    let activePowerUp: RunnerHudState['activePowerUp'];
    if (this.boostTimer > 0) {
      activePowerUp = { kind: 'boost', label: 'HYPER BOOST', pct: this.boostTimer / 4.5 };
    } else if (this.magnetTimer > 0) {
      activePowerUp = { kind: 'magnet', label: 'CREDIT MAGNET', pct: this.magnetTimer / 6.5 };
    } else if (this.doubleCoinsTimer > 0) {
      activePowerUp = { kind: 'double_coins', label: '2X COLLECTIBLES', pct: this.doubleCoinsTimer / 7.5 };
    }

    return {
      level: this.activeLevel,
      world: this.activeWorld,
      score,
      distance: this.distance,
      coins: this.coinCount,
      bestScore: Math.max(lvlRec?.bestScore ?? 0, score),
      missionLabel,
      missionPct,
      objectivePct: Math.min(1, this.distance / this.activeLevel.targetDistance),
      activePowerUp,
      hasShield: this.hasShield,
      doubleCoins: this.doubleCoinsTimer > 0,
      muted: this.audio.isMuted(),
    };
  }

  private tick(dt: number): void {
    // Rotate animated futuristic machinery in ALL screens
    if (this.worldEnv) {
      for (const sc of this.worldEnv.sceneryNodes) {
        if (sc.spinNode) sc.spinNode.rotation.z += dt * 0.7;
      }
    }

    if (this.screen === 'map') {
      const t = performance.now() * 0.0005;
      this.camera?.position.set(Math.sin(t) * 2.2, 4.3, -9.2);
      this.camera?.setTarget(new Vector3(0, 1.5, 4));
      this.character?.updateAnimation(dt, 'idle', 0);
      return;
    }

    if (this.screen === 'skins') {
      const dist = 4.9;
      const cx = -0.9 + Math.sin(this.garageOrbitAngle) * dist;
      const cz = -Math.cos(this.garageOrbitAngle) * dist;
      this.camera?.position.set(cx, 2.05, cz);
      this.camera?.setTarget(new Vector3(-0.35, 1.15, 0));
      this.character?.updateAnimation(dt, 'idle', 0);
      return;
    }

    if (this.screen === 'results') {
      this.camera?.position.set(0.5, 2.5, -5.8);
      this.camera?.setTarget(new Vector3(0, 1.3, 0));
      this.character?.updateAnimation(dt, this.resultWasVictory ? 'celebrate' : 'crash', 0);
      return;
    }

    if (this.screen !== 'racing') return;

    // Active Gameplay Simulation
    this.elapsedRunSec += dt;
    const lvl = this.activeLevel;
    const targetSpeed = Math.min(lvl.maxSpeed, lvl.baseSpeed + this.elapsedRunSec * lvl.speedRamp);
    const boostAdd = this.boostTimer > 0 ? 11.5 : 0;
    this.forwardSpeed = targetSpeed + boostAdd;
    this.distance += this.forwardSpeed * dt;

    // Power-up countdowns
    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    if (this.doubleCoinsTimer > 0) this.doubleCoinsTimer = Math.max(0, this.doubleCoinsTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);

    // Smooth lateral lane interpolation
    const targetX = LANE_X[this.currentLane];
    this.runnerX += (targetX - this.runnerX) * Math.min(1, dt * 15);

    // Vertical physics
    if (!this.isGrounded) {
      this.vy -= 36 * dt;
      this.runnerY += this.vy * dt;
      if (this.runnerY <= 0) {
        this.runnerY = 0;
        this.vy = 0;
        this.isGrounded = true;
        this.character?.triggerLandSquash();
        this.audio.playLand();
      }
    }

    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);

    this.animState = !this.isGrounded ? 'jump' : this.slideTimer > 0 ? 'slide' : 'run';

    if (this.character) {
      this.character.root.position.set(this.runnerX, this.runnerY, 0);
      this.character.root.rotation.z = (this.runnerX - targetX) * 0.08;
      this.character.setPowerUpAura(this.hasShield, this.boostTimer > 0);
      this.character.updateAnimation(dt, this.animState, this.forwardSpeed);
    }

    // Dynamic chase camera with subtle FOV speed sensation
    if (this.camera) {
      const targetCamX = this.runnerX * 0.48;
      this.camera.position.x += (targetCamX - this.camera.position.x) * Math.min(1, dt * 9);
      this.camera.position.y = 4.0 + this.runnerY * 0.35;
      this.camera.position.z = this.boostTimer > 0 ? -9.3 : -8.5;
      const desiredFov = this.boostTimer > 0 ? 0.94 : 0.85 + Math.min(0.06, (this.forwardSpeed - 22) * 0.0014);
      this.camera.fov += (desiredFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.setTarget(new Vector3(this.runnerX * 0.55, 1.45, 9));
    }

    // Scroll track modules and scenery
    if (this.worldEnv) {
      for (const strip of this.worldEnv.trackStrips) {
        strip.position.z -= this.forwardSpeed * dt;
        if (strip.position.z < -24) strip.position.z += 180;
      }
      for (const sc of this.worldEnv.sceneryNodes) {
        sc.z -= this.forwardSpeed * dt * sc.speedMult;
        if (sc.z < -24) sc.z += sc.span;
        sc.node.position.z = sc.z;
      }
    }

    // Spawn waves & power-ups
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnWave();
      const baseInterval = Math.max(0.76, 1.85 - lvl.obstacleDensity * 0.82 - (this.forwardSpeed - 22) * 0.01);
      this.spawnTimer = baseInterval;
    }

    this.powerUpSpawnTimer -= dt;
    if (this.powerUpSpawnTimer <= 0) {
      this.spawnPowerUp();
      this.powerUpSpawnTimer = 11.5 + Math.random() * 5.0;
    }

    // Update obstacles + collisions
    const pState = this.progression.getState();
    const completedIds = pState.levels[lvl.id]?.completedMissionIds ?? [];

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      o.z -= this.forwardSpeed * dt;
      if (o.kind === 'moving_gate') {
        o.x = Math.sin(this.elapsedRunSec * 2.1 + o.phase) * 3.15;
      } else if (o.kind === 'gear') {
        o.root.rotation.z += dt * 4.5;
      } else if (o.kind === 'boulder') {
        o.root.rotation.x -= dt * 3.4;
      }
      o.root.position.set(o.x, 0, o.z);

      // Award jump/slide clears once passed safely
      if (!o.clearedCounted && o.z < -1.4) {
        o.clearedCounted = true;
        if ((o.kind === 'low' || o.kind === 'gear' || o.kind === 'boulder') && this.runnerY > 0.4) {
          this.jumpsCleared += 1;
        }
        if (o.kind === 'overhead' && this.slideTimer > 0) {
          this.slidesCleared += 1;
        }
      }

      // Collision check
      if (Math.abs(o.z) < 0.92 && Math.abs(o.x - this.runnerX) < 1.38) {
        const hitLow = (o.kind === 'low' || o.kind === 'gear' || o.kind === 'boulder') && this.runnerY < 1.1;
        const hitOverhead = o.kind === 'overhead' && this.slideTimer <= 0;
        const hitSolid = o.kind === 'tall' || o.kind === 'moving_gate';
        if (hitLow || hitOverhead || hitSolid) {
          if (this.invulnTimer <= 0) {
            if (this.boostTimer > 0) {
              // Boost smashes through safely
              o.z = -99;
            } else if (this.hasShield) {
              this.hasShield = false;
              this.invulnTimer = 1.2;
              this.audio.playShieldBreak();
              this.ui?.showToast('Shield absorbed impact!');
              o.z = -99;
            } else {
              const reason =
                o.kind === 'gear'
                  ? 'Hit a rotating factory gear'
                  : o.kind === 'boulder'
                    ? 'Struck by a rolling boulder'
                    : o.kind === 'overhead'
                      ? 'Missed slide under overhead gate'
                      : o.kind === 'moving_gate'
                        ? 'Collided with a moving barrier'
                        : 'Crashed into a track barrier';
              this.finishRun(reason);
              return;
            }
          }
        }
      }

      if (o.z < -18) {
        o.root.dispose(false, true);
        this.obstacles.splice(i, 1);
      }
    }

    // Update collectibles
    const coinVal = this.doubleCoinsTimer > 0 ? 2 : 1;
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.z -= this.forwardSpeed * dt;
      if (this.magnetTimer > 0 && c.z < 18 && c.z > -2) {
        c.x += (this.runnerX - c.x) * Math.min(1, dt * 11);
      }
      c.mesh.position.set(c.x, 1.15 + Math.sin(this.elapsedRunSec * 5 + i) * 0.14, c.z);
      c.mesh.rotation.y += dt * 3.8;

      if (!c.collected && Math.abs(c.z) < 1.2 && Math.abs(c.x - this.runnerX) < 1.35 && this.runnerY < 2.2) {
        c.collected = true;
        this.coinCount += coinVal;
        this.audio.playCoin();
      }

      if (c.collected || c.z < -14) {
        c.mesh.dispose();
        this.coins.splice(i, 1);
      }
    }

    // Update power-ups
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pu = this.powerUps[i];
      pu.z -= this.forwardSpeed * dt;
      pu.root.position.set(LANE_X[pu.lane], 1.25 + Math.sin(this.elapsedRunSec * 4) * 0.18, pu.z);
      pu.root.rotation.y += dt * 2.5;

      if (!pu.collected && Math.abs(pu.z) < 1.25 && Math.abs(LANE_X[pu.lane] - this.runnerX) < 1.45) {
        pu.collected = true;
        this.audio.playPowerUp();
        if (pu.kind === 'magnet') {
          this.magnetTimer = 6.5;
          this.ui?.showToast('Magnet Activated!');
        } else if (pu.kind === 'shield') {
          this.hasShield = true;
          this.ui?.showToast('Energy Shield Ready!');
        } else if (pu.kind === 'boost') {
          this.boostTimer = 4.5;
          this.ui?.showToast('Hyper Boost Engaged!');
        } else {
          this.doubleCoinsTimer = 7.5;
          this.ui?.showToast('2x Collectibles Active!');
        }
      }

      if (pu.collected || pu.z < -14) {
        pu.root.dispose(false, true);
        this.powerUps.splice(i, 1);
      }
    }

    // Live mission toast notifications
    const liveScore = Math.floor(this.distance + this.coinCount * 10);
    for (const m of lvl.missions) {
      if (completedIds.includes(m.id) || this.announcedMissions.has(m.id)) continue;
      let hit = false;
      if (m.type === 'distance' && this.distance >= m.target) hit = true;
      if (m.type === 'coins' && this.coinCount >= m.target) hit = true;
      if (m.type === 'jumps' && this.jumpsCleared >= m.target) hit = true;
      if (m.type === 'slides' && this.slidesCleared >= m.target) hit = true;
      if (m.type === 'score' && liveScore >= m.target) hit = true;
      if (hit) {
        this.announcedMissions.add(m.id);
        this.audio.playMissionComplete();
        this.ui?.showToast(`Mission Complete: ${m.label}`);
      }
    }

    // Throttle DOM HUD update to ~16 Hz
    const now = performance.now();
    if (now - this.lastHudEmit > 62) {
      this.lastHudEmit = now;
      this.ui?.updateHud(this.buildHudState());
    }
  }

  private finishRun(crashReason: string): void {
    const score = Math.floor(this.distance + this.coinCount * 10);
    // Persist progress BEFORE displaying popup
    const evalRes = this.progression.evaluateAndRecordRun({
      level: this.activeLevel,
      distance: this.distance,
      coins: this.coinCount,
      score,
      jumpsCleared: this.jumpsCleared,
      slidesCleared: this.slidesCleared,
      crashed: true,
      crashReason,
    });

    this.screen = 'results';
    this.resultWasVictory = evalRes.completedTarget;
    this.animState = evalRes.completedTarget ? 'celebrate' : 'crash';
    this.character?.root.position.set(0, 0, 0);
    this.character?.root.rotation.set(0, Math.PI, 0);
    this.character?.setPowerUpAura(false, false);

    if (evalRes.completedTarget) {
      this.audio.playVictory();
    } else {
      this.audio.playCrash();
    }

    const meta = {
      worldId: this.activeWorld.id,
      levelId: this.activeLevel.id,
      coins: this.coinCount,
      distance: Math.round(this.distance),
      stars: evalRes.starsEarned,
    };
    this.context?.onScore?.(score, meta);
    this.context?.onGameOver?.(score, meta);

    const nextLvl = evalRes.unlockedNextLevel;
    this.autoAdvanceRemaining = evalRes.completedTarget && nextLvl ? 6 : 0;

    this.ui?.renderResultPopup(
      this.activeLevel,
      this.activeWorld,
      score,
      this.distance,
      this.coinCount,
      evalRes,
      crashReason,
      this.autoAdvanceRemaining > 0 ? this.autoAdvanceRemaining : undefined
    );

    if (this.autoAdvanceRemaining > 0 && nextLvl) {
      this.autoAdvanceTimerId = window.setInterval(() => {
        this.autoAdvanceRemaining -= 1;
        this.ui?.updateNextCountdown(this.autoAdvanceRemaining);
        if (this.autoAdvanceRemaining <= 0) {
          this.cancelAutoAdvance();
          this.beginLevelRun(nextLvl);
        }
      }, 1000);
    }
  }

  public start(): void {
    this.openWorldMap();
  }

  public pause(): void {
    if (this.screen === 'racing') {
      this.screen = 'paused';
      this.context?.onHudUpdate?.({ isPaused: true });
      this.ui?.renderPause(this.audio.isMuted());
    }
  }

  public resume(): void {
    if (this.screen === 'paused') {
      this.screen = 'racing';
      this.context?.onHudUpdate?.({ isPaused: false });
      this.ui?.mountHud(this.buildHudState());
      this.canvas?.focus();
    }
  }

  public restart(): void {
    this.beginLevelRun(this.activeLevel);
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
    if (input.laneDelta === -1 || input.laneDelta === 1) this.shiftLane(input.laneDelta);
    if (input.jump) this.triggerJump();
    if (input.slide) this.triggerSlide();
  }

  public dispose(): void {
    this.disposed = true;
    this.cancelAutoAdvance();
    this.screen = 'map';
    if (this.keyDownHandler) window.removeEventListener('keydown', this.keyDownHandler);
    if (this.resizeHandler) window.removeEventListener('resize', this.resizeHandler);
    if (this.pointerDownHandler) this.canvas?.removeEventListener('pointerdown', this.pointerDownHandler);
    if (this.pointerMoveHandler) window.removeEventListener('pointermove', this.pointerMoveHandler);
    if (this.pointerUpHandler) window.removeEventListener('pointerup', this.pointerUpHandler);
    this.clearEntities();
    this.ui?.dispose();
    this.ui = null;
    this.character?.dispose();
    this.character = null;
    this.worldEnv?.dispose();
    this.worldEnv = null;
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

export function createEndlessRunnerGame(): GameInstance {
  return new EndlessRunner3DGame();
}
