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
import { RUNNER_SKINS, RUNNER_WORLDS } from './config/worlds.js';
import { ProgressionManager } from './progression/ProgressionManager.js';
import { CartoonRunnerCharacter } from './scene/RunnerCharacter.js';
import { buildCartoonWorld, type BuiltWorldEnv } from './scene/WorldBuilder.js';
import type {
  ObstacleKind,
  PowerUpKind,
  RunnerAnimState,
  RunnerSkinId,
  WorldDefinition,
  WorldId,
} from './types.js';
import { RunnerUI } from './ui/RunnerUI.js';

export * from './types.js';
export { RUNNER_WORLDS, RUNNER_SKINS } from './config/worlds.js';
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
  private character: CartoonRunnerCharacter | null = null;

  private activeWorld: WorldDefinition = RUNNER_WORLDS[0];
  private obstacles: ObstacleEntity[] = [];
  private coins: CoinEntity[] = [];
  private powerUps: PowerUpEntity[] = [];

  private keyDownHandler: ((e: KeyboardEvent) => void) | null = null;
  private resizeHandler: (() => void) | null = null;

  private screen: 'map' | 'skins' | 'racing' | 'paused' | 'results' = 'map';
  private disposed = false;
  private animState: RunnerAnimState = 'idle';
  private resultWasVictory = false;

  // Live Run Telemetry
  private currentLane = 1;
  private runnerX = 0;
  private runnerY = 0;
  private vy = 0;
  private isGrounded = true;
  private slideTimer = 0;
  private forwardSpeed = 24;
  private distance = 0;
  private coinCount = 0;
  private jumpsCleared = 0;
  private slidesCleared = 0;
  private spawnTimer = 0;
  private powerUpSpawnTimer = 9;
  private elapsedRunSec = 0;
  private lastHudEmit = 0;
  private announcedMissions = new Set<string>();

  // Functional Power-Up Timers (seconds)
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
        const gpuEngine = new WebGPUEngine(canvas, { antialias: context.graphics.quality !== 'low' });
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

    this.perf = new PerformanceMonitor(useWebGPU ? 'webgpu' : 'webgl2', context.graphics.hardwareScalingLevel);
    this.engine.setHardwareScalingLevel(context.graphics.hardwareScalingLevel);

    const scene = new Scene(this.engine);
    this.scene = scene;
    const cam = new FreeCamera('runnerCam', new Vector3(0, 3.8, -8.4), scene);
    cam.fov = 0.85;
    cam.minZ = 0.25;
    cam.maxZ = 520;
    cam.setTarget(new Vector3(0, 1.4, 8));
    scene.activeCamera = cam;
    this.camera = cam;

    this.ui = new RunnerUI(context.container, {
      onUserInteract: () => this.audio.unlock(),
      onSelectWorld: (worldId) => this.handleSelectWorld(worldId),
      onPlayWorld: (world) => this.beginWorldRun(world),
      onOpenSkins: () => this.openSkins(),
      onBackToMap: () => this.openWorldMap(),
      onSelectOrBuySkin: (skinId) => this.handleSkinAction(skinId),
      onTogglePause: () => (this.screen === 'paused' ? this.resume() : this.pause()),
      onRestart: () => this.beginWorldRun(this.activeWorld),
      onToggleMute: () => this.handleToggleMute(),
      onTouchLane: (d) => this.shiftLane(d),
      onTouchJump: () => this.triggerJump(),
      onTouchSlide: () => this.triggerSlide(),
    });

    this.loadWorldScene(this.activeWorld);
    this.bindInputs();

    this.engine.runRenderLoop(() => {
      if (this.disposed || !this.scene || !this.engine) return;
      const dtMs = this.engine.getDeltaTime();
      const dtSec = Math.min(0.05, Math.max(0.0005, dtMs / 1000));
      this.tickFrame(dtSec);
      this.scene.render();

      const metrics = this.perf.recordFrame(dtMs, this.graphicsSettings.adaptiveResolution);
      if (metrics) {
        if (this.graphicsSettings.adaptiveResolution) {
          this.engine.setHardwareScalingLevel(metrics.adaptiveScale);
        }
        this.context?.onMetrics?.(metrics);
      }
    });

    context.onReady?.();
  }

  private getActiveSkinSpec() {
    const id = this.progression.getState().selectedSkinId;
    return RUNNER_SKINS.find((s) => s.id === id) ?? RUNNER_SKINS[0];
  }

  private loadWorldScene(world: WorldDefinition): void {
    if (!this.scene) return;
    this.activeWorld = world;
    this.clearEntities();
    this.worldEnv?.dispose();
    this.worldEnv = buildCartoonWorld(this.scene, world);

    if (!this.character) {
      this.character = new CartoonRunnerCharacter(this.scene, this.getActiveSkinSpec());
    } else {
      this.character.applySkin(this.scene, this.getActiveSkinSpec());
    }
    this.character.root.position.set(0, 0, 0);
    this.character.root.rotation.set(0, 0, 0);
    this.character.setPowerUpAura(false, false);
  }

  private handleSelectWorld(worldId: WorldId): void {
    const found = RUNNER_WORLDS.find((w) => w.id === worldId);
    if (!found) return;
    this.audio.playUiClick();
    if (this.activeWorld.id !== found.id) {
      this.loadWorldScene(found);
    }
    this.ui?.renderWorldMap(
      this.progression.getState(),
      this.activeWorld,
      (id) => this.progression.isWorldUnlocked(id),
      this.audio.isMuted()
    );
  }

  private openWorldMap(): void {
    this.audio.playUiClick();
    this.screen = 'map';
    this.clearEntities();
    this.animState = 'idle';
    this.character?.root.position.set(0, 0, 0);
    this.character?.root.rotation.set(0, 0, 0);
    this.character?.setPowerUpAura(false, false);
    this.ui?.renderWorldMap(
      this.progression.getState(),
      this.activeWorld,
      (id) => this.progression.isWorldUnlocked(id),
      this.audio.isMuted()
    );
  }

  private openSkins(): void {
    this.audio.playUiClick();
    this.screen = 'skins';
    this.animState = 'celebrate';
    this.ui?.renderSkins(this.progression.getState());
  }

  private handleSkinAction(skinId: RunnerSkinId): void {
    const res = this.progression.unlockOrSelectSkin(skinId);
    if (res.ok && this.scene && this.character) {
      this.character.applySkin(this.scene, this.getActiveSkinSpec());
      if (res.bought) this.audio.playUnlock();
      else this.audio.playUiClick();
      this.ui?.renderSkins(this.progression.getState());
    }
  }

  private handleToggleMute(): void {
    const next = !this.audio.isMuted();
    this.audio.configure(next, this.audio.getVolume());
    if (this.screen === 'map') {
      this.ui?.renderWorldMap(
        this.progression.getState(),
        this.activeWorld,
        (id) => this.progression.isWorldUnlocked(id),
        next
      );
    } else if (this.screen === 'paused') {
      this.ui?.renderPause(next);
    }
  }

  private beginWorldRun(world: WorldDefinition): void {
    this.audio.unlock();
    this.audio.playUiClick();
    if (this.activeWorld.id !== world.id || !this.worldEnv) {
      this.loadWorldScene(world);
    }
    this.clearEntities();

    this.currentLane = 1;
    this.runnerX = 0;
    this.runnerY = 0;
    this.vy = 0;
    this.isGrounded = true;
    this.slideTimer = 0;
    this.forwardSpeed = world.baseSpeed;
    this.distance = 0;
    this.coinCount = 0;
    this.jumpsCleared = 0;
    this.slidesCleared = 0;
    this.spawnTimer = 0.6;
    this.powerUpSpawnTimer = 8.5;
    this.elapsedRunSec = 0;
    this.magnetTimer = 0;
    this.hasShield = false;
    this.boostTimer = 0;
    this.doubleCoinsTimer = 0;
    this.invulnTimer = 0;
    this.announcedMissions = new Set(
      this.progression.getState().worlds[world.id]?.completedMissionIds ?? []
    );

    this.character?.root.position.set(0, 0, 0);
    this.character?.root.rotation.set(0, 0, 0);
    this.character?.setPowerUpAura(false, false);

    this.screen = 'racing';
    this.animState = 'run';
    this.ui?.mountHud(this.buildHudState());
    this.canvas?.focus();
  }

  private bindInputs(): void {
    this.keyDownHandler = (e: KeyboardEvent) => {
      this.audio.unlock();
      if (e.code === 'Escape' && !e.repeat) {
        if (this.screen === 'racing') this.pause();
        else if (this.screen === 'paused') this.resume();
        return;
      }
      if (this.screen !== 'racing') return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.shiftLane(-1);
      else if (e.code === 'KeyD' || e.code === 'ArrowRight') this.shiftLane(1);
      else if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'Space') this.triggerJump();
      else if (e.code === 'KeyS' || e.code === 'ArrowDown') this.triggerSlide();
    };
    this.resizeHandler = () => this.engine?.resize();
    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('resize', this.resizeHandler);
  }

  private shiftLane(delta: -1 | 1): void {
    if (this.screen !== 'racing') return;
    this.currentLane = Math.max(0, Math.min(2, this.currentLane + delta));
  }

  private triggerJump(): void {
    if (this.screen !== 'racing' || !this.isGrounded) return;
    this.vy = 14.8;
    this.isGrounded = false;
    this.slideTimer = 0;
    this.audio.playJump();
  }

  private triggerSlide(): void {
    if (this.screen !== 'racing') return;
    if (!this.isGrounded) {
      this.vy = -24;
    }
    this.slideTimer = 0.65;
    this.audio.playSlide();
  }

  private clearEntities(): void {
    for (const o of this.obstacles) o.root.dispose(false, true);
    for (const c of this.coins) c.mesh.dispose();
    for (const p of this.powerUps) p.root.dispose(false, true);
    this.obstacles = [];
    this.coins = [];
    this.powerUps = [];
  }

  private spawnWave(): void {
    if (!this.worldEnv) return;
    const zPos = 148;
    const lane = Math.floor(Math.random() * 3);
    const roll = Math.random();

    let kind: ObstacleKind = 'low';
    if (this.activeWorld.order >= 4 && roll > 0.84) kind = 'moving_gate';
    else if (this.activeWorld.order >= 3 && roll > 0.72) kind = 'boulder';
    else if (roll < 0.36) kind = 'low';
    else if (roll < 0.66) kind = 'overhead';
    else kind = 'tall';

    const root = this.worldEnv.buildObstacleMesh(kind, LANE_X[lane], zPos);
    this.obstacles.push({
      root,
      lane,
      x: LANE_X[lane],
      z: zPos,
      kind,
      phase: Math.random() * Math.PI * 2,
      clearedCounted: false,
    });

    // Guaranteed safe collectible trail in adjacent open lane
    const coinLane = (lane + 1 + Math.floor(Math.random() * 2)) % 3;
    for (let i = 0; i < 4; i++) {
      const cz = zPos + i * 3.8;
      const mesh = this.worldEnv.buildCoinMesh(LANE_X[coinLane], cz);
      this.coins.push({ mesh, lane: coinLane, x: LANE_X[coinLane], z: cz, collected: false });
    }
  }

  private spawnPowerUp(): void {
    if (!this.worldEnv) return;
    const kinds: PowerUpKind[] = ['magnet', 'shield', 'boost', 'double_coins'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const lane = Math.floor(Math.random() * 3);
    const zPos = 142;
    const root = this.worldEnv.buildPowerUpMesh(kind, LANE_X[lane], zPos);
    this.powerUps.push({ root, kind, lane, z: zPos, collected: false });
  }

  private tickFrame(dt: number): void {
    if (!this.worldEnv || !this.character || !this.camera) return;

    // Gentle camera choreography for World Map, Skins Locker, and Victory/Game Over popups
    if (this.screen === 'map') {
      this.character.updateAnimation(dt, 'idle', 0);
      this.character.root.rotation.y = Math.sin(performance.now() * 0.001) * 0.35;
      this.camera.position = Vector3.Lerp(this.camera.position, new Vector3(0, 4.2, -9.2), Math.min(1, dt * 4));
      this.camera.setTarget(new Vector3(0, 1.5, 10));
      return;
    }

    if (this.screen === 'skins') {
      this.character.updateAnimation(dt, 'celebrate', 0);
      this.character.root.rotation.y += dt * 0.9;
      this.camera.position = Vector3.Lerp(this.camera.position, new Vector3(-2.1, 1.85, -4.4), Math.min(1, dt * 5));
      this.camera.setTarget(new Vector3(-0.6, 1.1, 0));
      return;
    }

    if (this.screen === 'results') {
      this.character.updateAnimation(dt, this.resultWasVictory ? 'celebrate' : 'crash', 0);
      this.character.root.rotation.y = this.resultWasVictory
        ? Math.sin(performance.now() * 0.002) * 0.45
        : Math.PI * 0.1;
      this.camera.position = Vector3.Lerp(
        this.camera.position,
        new Vector3(this.runnerX, 2.2, -5.2),
        Math.min(1, dt * 4)
      );
      this.camera.setTarget(new Vector3(this.runnerX, 1.15, 0));
      return;
    }

    if (this.screen !== 'racing') return;

    // Active Racing Simulation
    this.elapsedRunSec += dt;
    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    if (this.doubleCoinsTimer > 0) this.doubleCoinsTimer = Math.max(0, this.doubleCoinsTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);

    const speedBoostAdd = this.boostTimer > 0 ? 15 : 0;
    const baseProg = Math.min(
      this.activeWorld.maxSpeed,
      this.activeWorld.baseSpeed + this.elapsedRunSec * this.activeWorld.speedRamp
    );
    this.forwardSpeed = baseProg + speedBoostAdd;
    this.distance += this.forwardSpeed * dt;

    // Smooth Chase Camera with speed FOV feel
    const speedRatio = Math.min(1, (this.forwardSpeed - 22) / 36);
    this.camera.position = Vector3.Lerp(
      this.camera.position,
      new Vector3(this.runnerX * 0.6, 3.85 - speedRatio * 0.3, -8.2 - speedRatio * 0.6),
      Math.min(1, dt * 9)
    );
    this.camera.fov += (0.82 + speedRatio * 0.16 - this.camera.fov) * Math.min(1, dt * 6);
    this.camera.setTarget(new Vector3(this.runnerX * 0.45, 1.4, 12));

    // Loop Track & Themed Parallax Scenery
    for (const strip of this.worldEnv.trackStrips) {
      strip.position.z -= this.forwardSpeed * dt;
      if (strip.position.z < -20) strip.position.z += 180;
    }
    for (const sc of this.worldEnv.sceneryNodes) {
      sc.z -= this.forwardSpeed * dt * sc.speedMult;
      if (sc.z < -24) sc.z += sc.span;
      sc.node.position.z = sc.z;
    }

    // Lateral Lane Switch + Banking
    const targetX = LANE_X[this.currentLane];
    const diffX = targetX - this.runnerX;
    this.runnerX += diffX * Math.min(1, dt * 15);
    this.character.root.position.x = this.runnerX;
    this.character.root.rotation.y = 0;
    this.character.root.rotation.z = -diffX * 0.09;

    // Jump & Gravity
    if (!this.isGrounded) {
      this.vy -= 38 * dt;
      this.runnerY += this.vy * dt;
      if (this.runnerY <= 0) {
        this.runnerY = 0;
        this.vy = 0;
        this.isGrounded = true;
        this.character.triggerLandSquash();
        this.audio.playLand();
      }
    }
    this.character.root.position.y = this.runnerY;

    // Slide & Animation State
    const sliding = this.slideTimer > 0;
    if (sliding) this.slideTimer = Math.max(0, this.slideTimer - dt);
    this.animState = sliding ? 'slide' : !this.isGrounded ? 'jump' : 'run';
    this.character.setPowerUpAura(this.hasShield, this.boostTimer > 0);
    this.character.updateAnimation(dt, this.animState, this.forwardSpeed);

    // Spawn Obstacles & Power-Ups
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnWave();
      this.spawnTimer = Math.max(0.55, 1.38 - (baseProg - 24) * 0.022);
    }
    this.powerUpSpawnTimer -= dt;
    if (this.powerUpSpawnTimer <= 0) {
      this.spawnPowerUp();
      this.powerUpSpawnTimer = 11 + Math.random() * 6;
    }

    // Obstacles Collision & Mission Counting
    const nextObs: ObstacleEntity[] = [];
    for (const obs of this.obstacles) {
      obs.z -= this.forwardSpeed * dt;
      if (obs.kind === 'moving_gate') {
        obs.phase += dt * 2.1;
        obs.x = Math.sin(obs.phase) * 3.15;
      } else if (obs.kind === 'boulder') {
        obs.root.rotation.x += dt * 5;
      }
      obs.root.position.set(obs.x, 0, obs.z);

      if (Math.abs(obs.z) < 0.95 && Math.abs(this.runnerX - obs.x) < 1.18) {
        const hitLow = obs.kind === 'low' && this.runnerY < 0.95;
        const hitBoulder = obs.kind === 'boulder' && this.runnerY < 1.15;
        const hitOverhead = obs.kind === 'overhead' && !sliding;
        const hitSolid = obs.kind === 'tall' || obs.kind === 'moving_gate';

        if (hitLow || hitBoulder || hitOverhead || hitSolid) {
          if (this.boostTimer > 0 || this.invulnTimer > 0) {
            obs.root.dispose(false, true);
            continue;
          }
          if (this.hasShield) {
            this.hasShield = false;
            this.invulnTimer = 1.0;
            this.audio.playShieldBreak();
            this.ui?.showToast('SHIELD SAVED YOU!');
            obs.root.dispose(false, true);
            continue;
          }
          const reason =
            obs.kind === 'overhead'
              ? 'Clipped an overhead beam gate'
              : obs.kind === 'boulder'
                ? 'Hit a rolling boulder'
                : obs.kind === 'moving_gate'
                  ? 'Caught by a moving gate'
                  : 'Ran into a barrier';
          this.finishRun(reason);
          return;
        }
      }

      if (!obs.clearedCounted && obs.z < -1.1) {
        obs.clearedCounted = true;
        if (Math.abs(this.runnerX - obs.x) < 1.6) {
          if ((obs.kind === 'low' || obs.kind === 'boulder') && this.runnerY > 0.4) {
            this.jumpsCleared += 1;
          } else if (obs.kind === 'overhead' && sliding) {
            this.slidesCleared += 1;
          }
        }
      }

      if (obs.z > -14) nextObs.push(obs);
      else obs.root.dispose(false, true);
    }
    this.obstacles = nextObs;

    // Collectibles (Magnet Pull + Double Coins!)
    const nextCoins: CoinEntity[] = [];
    for (const c of this.coins) {
      c.z -= this.forwardSpeed * dt;
      if (this.magnetTimer > 0 && c.z > -2 && c.z < 14) {
        c.x += (this.runnerX - c.x) * Math.min(1, dt * 11);
      }
      c.mesh.position.set(c.x, 1.15, c.z);
      c.mesh.rotation.y += dt * 4.2;

      if (
        !c.collected &&
        Math.abs(c.z) < 1.35 &&
        Math.abs(this.runnerX - c.x) < 1.45 &&
        this.runnerY < 2.25
      ) {
        c.collected = true;
        this.coinCount += this.doubleCoinsTimer > 0 ? 2 : 1;
        this.audio.playCoin();
        c.mesh.dispose();
        continue;
      }

      if (c.z > -10 && !c.collected) nextCoins.push(c);
      else c.mesh.dispose();
    }
    this.coins = nextCoins;

    // Power-Ups
    const nextPUs: PowerUpEntity[] = [];
    for (const p of this.powerUps) {
      p.z -= this.forwardSpeed * dt;
      p.root.position.z = p.z;
      p.root.rotation.y += dt * 3;

      if (!p.collected && Math.abs(p.z) < 1.3 && Math.abs(this.runnerX - LANE_X[p.lane]) < 1.4) {
        p.collected = true;
        this.audio.playPowerUp();
        if (p.kind === 'magnet') {
          this.magnetTimer = 8;
          this.ui?.showToast('MAGNET ACTIVE!');
        } else if (p.kind === 'shield') {
          this.hasShield = true;
          this.ui?.showToast('SHIELD READY!');
        } else if (p.kind === 'boost') {
          this.boostTimer = 4.5;
          this.ui?.showToast('TURBO BOOST!');
        } else {
          this.doubleCoinsTimer = 8;
          this.ui?.showToast('2× COINS ACTIVE!');
        }
        p.root.dispose(false, true);
        continue;
      }

      if (p.z > -10 && !p.collected) nextPUs.push(p);
      else p.root.dispose(false, true);
    }
    this.powerUps = nextPUs;

    // Check Live Mission Alerts
    for (const m of this.activeWorld.missions) {
      if (this.announcedMissions.has(m.id)) continue;
      const val = this.getMissionProgressValue(m.type);
      if (val >= m.target) {
        this.announcedMissions.add(m.id);
        this.audio.playMissionComplete();
        this.ui?.showToast(`MISSION DONE: ${m.label}!`);
      }
    }

    const now = performance.now();
    if (now - this.lastHudEmit >= 80) {
      this.lastHudEmit = now;
      this.ui?.updateHud(this.buildHudState(), 0.08);
      this.context?.onHudUpdate?.({
        score: this.getCurrentScore(),
        coins: this.coinCount,
        speedKmh: Math.round(this.forwardSpeed * 3.6),
      });
    }
  }

  private getCurrentScore(): number {
    return Math.round(this.distance) + this.coinCount * 50;
  }

  private getMissionProgressValue(type: string): number {
    if (type === 'distance') return Math.round(this.distance);
    if (type === 'coins') return this.coinCount;
    if (type === 'jumps') return this.jumpsCleared;
    if (type === 'slides') return this.slidesCleared;
    if (type === 'score') return this.getCurrentScore();
    return 0;
  }

  private buildHudState() {
    const score = this.getCurrentScore();
    const rec = this.progression.getState().worlds[this.activeWorld.id];
    const nextMission =
      this.activeWorld.missions.find((m) => this.getMissionProgressValue(m.type) < m.target) ??
      this.activeWorld.missions[0];
    const mVal = this.getMissionProgressValue(nextMission.type);
    const mPct = Math.min(100, Math.round((mVal / nextMission.target) * 100));

    let activePowerUp:
      | { kind: PowerUpKind; label: string; pct: number }
      | undefined;
    if (this.boostTimer > 0) {
      activePowerUp = { kind: 'boost', label: 'TURBO BOOST', pct: (this.boostTimer / 4.5) * 100 };
    } else if (this.magnetTimer > 0) {
      activePowerUp = { kind: 'magnet', label: 'MAGNET', pct: (this.magnetTimer / 8) * 100 };
    } else if (this.doubleCoinsTimer > 0) {
      activePowerUp = { kind: 'double_coins', label: '2× COINS', pct: (this.doubleCoinsTimer / 8) * 100 };
    } else if (this.hasShield) {
      activePowerUp = { kind: 'shield', label: 'SHIELD ACTIVE', pct: 100 };
    }

    return {
      world: this.activeWorld,
      score,
      distance: Math.round(this.distance),
      coins: this.coinCount,
      bestScore: Math.max(score, rec?.bestScore ?? 0),
      missionLabel: `${nextMission.label} (${Math.min(mVal, nextMission.target)}/${nextMission.target})`,
      missionPct: mPct,
      activePowerUp,
      hasShield: this.hasShield,
      doubleCoins: this.doubleCoinsTimer > 0,
      muted: this.audio.isMuted(),
    };
  }

  private finishRun(crashReason: string): void {
    const score = this.getCurrentScore();
    const evalRes = this.progression.evaluateAndRecordRun({
      world: this.activeWorld,
      distance: this.distance,
      coins: this.coinCount,
      score,
      jumpsCleared: this.jumpsCleared,
      slidesCleared: this.slidesCleared,
      crashed: true,
      crashReason,
    });

    this.resultWasVictory = evalRes.completedTarget;
    this.screen = 'results';

    if (evalRes.unlockedWorld) {
      this.audio.playUnlock();
    } else if (evalRes.completedTarget) {
      this.audio.playVictory();
    } else {
      this.audio.playCrash();
    }

    this.ui?.renderResultPopup(
      this.activeWorld,
      score,
      this.distance,
      this.coinCount,
      evalRes,
      crashReason
    );

    // Emit real score for PlayGrid backend persistence (without triggering generic white modal)
    this.context?.onScore?.(score, {
      worldId: this.activeWorld.id,
      coins: this.coinCount,
      distance: Math.round(this.distance),
      stars: evalRes.starsEarned,
    });
    this.context?.onGameOver?.(score, {
      worldId: this.activeWorld.id,
      coins: this.coinCount,
      distance: Math.round(this.distance),
      stars: evalRes.starsEarned,
    });
  }

  public start(): void {
    this.openWorldMap();
  }

  public pause(): void {
    if (this.screen === 'racing') {
      this.screen = 'paused';
      this.ui?.renderPause(this.audio.isMuted());
    }
  }

  public resume(): void {
    if (this.screen === 'paused') {
      this.screen = 'racing';
      this.ui?.mountHud(this.buildHudState());
      this.canvas?.focus();
    }
  }

  public restart(): void {
    this.beginWorldRun(this.activeWorld);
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
    this.screen = 'map';
    if (this.keyDownHandler) window.removeEventListener('keydown', this.keyDownHandler);
    if (this.resizeHandler) window.removeEventListener('resize', this.resizeHandler);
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
