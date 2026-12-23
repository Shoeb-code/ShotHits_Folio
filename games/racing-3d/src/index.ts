import { Engine, Scene, WebGPUEngine } from '@babylonjs/core';
import {
  PerformanceMonitor,
  type GameContext,
  type GameInstance,
  type GraphicsSettings,
  type TouchInputState,
} from '@playgrid/game-sdk';
import { OpponentAIController } from './ai/OpponentAI.js';
import { AudioManager } from './audio/AudioManager.js';
import { CollisionResponseSystem } from './collision/CollisionSystem.js';
import {
  CAR_MODELS,
  CAR_SKINS,
  ENVIRONMENT_THEMES,
  RACE_LEVELS,
  computeVehicleStats,
  projectOntoTrackSpline,
} from './levels/levelConfig.js';
import { VehiclePhysics } from './physics/VehiclePhysics.js';
import { ProgressionManager } from './progression/ProgressionManager.js';
import { CameraController } from './scene/CameraController.js';
import { buildRaceTrackEnvironment, type ActiveTrackObjects } from './scene/TrackManager.js';
import {
  DriftEffectsPool,
  createSportsCarMesh,
  type BuiltVehicleMesh,
} from './scene/VehicleRenderer.js';
import type { CarModelId, GameModeId, RaceLevel, UpgradeState } from './types.js';
import { RacingUI, type UIScreenState } from './ui/RacingUI.js';

export * from './types.js';
export * from './collision/CollisionSystem.js';
export * from './validation/TrackValidator.js';
export {
  RACE_LEVELS,
  CAR_MODELS,
  CAR_SKINS,
  ENVIRONMENT_THEMES,
  computeVehicleStats,
  projectOntoTrackSpline,
} from './levels/levelConfig.js';
export { VehiclePhysics } from './physics/VehiclePhysics.js';
export { OpponentAIController } from './ai/OpponentAI.js';
export { ProgressionManager } from './progression/ProgressionManager.js';

const FIXED_DT = 1 / 60;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + diff * t;
}

export class Racing3DGame implements GameInstance {
  public readonly id = 'apex-circuit-3d';
  private canvas: HTMLCanvasElement | null = null;
  private engine: Engine | WebGPUEngine | null = null;
  private scene: Scene | null = null;
  private context: GameContext | null = null;
  private graphicsSettings!: GraphicsSettings;

  private audio = new AudioManager();
  private perf = new PerformanceMonitor('webgl2');
  private progression = new ProgressionManager();
  private physics!: VehiclePhysics;
  private ai = new OpponentAIController();
  private collisionSystem = new CollisionResponseSystem();
  private cameraCtrl: CameraController | null = null;
  private ui: RacingUI | null = null;

  private trackObjects: ActiveTrackObjects | null = null;
  private playerCar: BuiltVehicleMesh | null = null;
  private opponentCars: Map<string, BuiltVehicleMesh> = new Map();
  private driftFx: DriftEffectsPool | null = null;

  private currentLevel: RaceLevel = RACE_LEVELS[0];
  private currentMode: GameModeId = 'career';
  private screenState: UIScreenState = 'menu';

  private keys = new Set<string>();
  private touch: Partial<TouchInputState> = {};
  private keyDownHandler: ((e: KeyboardEvent) => void) | null = null;
  private keyUpHandler: ((e: KeyboardEvent) => void) | null = null;
  private resizeHandler: (() => void) | null = null;
  private contextLostHandler: ((e: Event) => void) | null = null;
  private dragOrbitState = { active: false, lastX: 0 };

  private paused = false;
  private disposed = false;
  private debugOverlayEnabled = false;
  private physicsAccumulator = 0;

  // Race timing & telemetry
  private countdownSecRemaining = 0;
  private lastCountdownStep = 4;
  private lap = 1;
  private nextCheckpoint = 1;
  private raceElapsedMs = 0;
  private lapStartElapsedMs = 0;
  private bestLapMs: number | undefined;
  private totalDriftScore = 0;
  private collisions = 0;
  private collisionCooldownSec = 0;
  private lastRank = 1;
  private raceAlertText = '';
  private raceAlertTimerSec = 0;
  private raceFinished = false;
  private lastHudEmitMs = 0;

  // Automatic progression countdown state after winning a career level
  private autoAdvanceTimerSec = 0;
  private pendingNextLevel: RaceLevel | null = null;
  private lastAutoAdvanceDisplayed = -1;

  public async init(context: GameContext): Promise<void> {
    this.disposed = false;
    this.context = context;
    this.graphicsSettings = context.graphics;
    this.progression.load();
    this.audio.configure(context.muted, context.volume, 0.65, 0.85);
    const prog = this.progression.getState();
    this.physics = new VehiclePhysics(computeVehicleStats(prog.upgrades, prog.selectedCarId));

    const canvas = document.createElement('canvas');
    canvas.className = 'w-full h-full block outline-none';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.tabIndex = 0;
    context.container.innerHTML = '';
    context.container.appendChild(canvas);
    this.canvas = canvas;

    this.contextLostHandler = (e: Event) => {
      e.preventDefault();
      this.context?.onError?.(new Error('WebGL context lost. Try restarting the 3D viewport.'));
    };
    canvas.addEventListener('webglcontextlost', this.contextLostHandler);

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
        stencil: true,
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
    this.cameraCtrl = new CameraController(scene);
    this.driftFx = new DriftEffectsPool(scene, context.graphics.particleDensity);

    this.ui = new RacingUI(context.container, {
      onUserInteraction: () => this.audio.unlockFromUserGesture(),
      onSelectScreen: (next) => this.navigateScreen(next),
      onContinueCareer: () => this.startHighestUnlockedCareer(),
      onStartRace: (lvl, mode) => this.beginRace(lvl, mode),
      onSelectCar: (carId) => this.handleCarSelect(carId),
      onSelectSkin: (skinId) => this.handleSkinSelect(skinId),
      onSetUpgrade: (cat, tier) => this.handleUpgradeSelect(cat, tier),
      onShowroomCameraPreset: (preset) => this.cameraCtrl?.setShowroomPreset(preset),
      onCycleCamera: () => this.cameraCtrl?.cycleMode(),
      onRecoverVehicle: () => this.recoverVehicle(),
      onTogglePause: () => (this.paused ? this.resume() : this.pause()),
      onToggleMuteQuick: () => {
        const v = this.audio.getVolumes();
        this.audio.configure(!v.muted, v.masterVolume, v.engineVolume, v.sfxVolume);
      },
      onRestartRace: () => this.beginRace(this.currentLevel, this.currentMode),
      onCancelAutoAdvance: () => this.cancelAutoAdvance(),
      onQuitToMenu: () => this.returnToShowroomMenu(),
      onSetAudio: (m, master, eng, sfx) => {
        this.audio.configure(m, master, eng, sfx);
      },
      onGetAudioState: () => this.audio.getVolumes(),
      onTouchInput: (patch) => this.setTouchInput(patch),
    });

    this.loadLevelVisuals(this.currentLevel);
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

  private getActiveSkin() {
    const id = this.progression.getState().selectedSkinId;
    return CAR_SKINS.find((s) => s.id === id) ?? CAR_SKINS[0];
  }

  private rebuildPlayerCarMesh(): void {
    if (!this.scene || !this.trackObjects) return;
    const snap = this.physics.getSnapshot();
    this.playerCar?.dispose();
    const skin = this.getActiveSkin();
    const prog = this.progression.getState();
    const useSpots = ENVIRONMENT_THEMES[this.currentLevel.environment].useHeadlights;
    this.playerCar = createSportsCarMesh(
      this.scene,
      'playerCar',
      skin,
      this.trackObjects.shadowGen,
      useSpots,
      prog.selectedCarId
    );
    this.playerCar.root.position.set(snap.x, snap.y, snap.z);
    this.playerCar.root.rotation.y = snap.heading;
  }

  private loadLevelVisuals(level: RaceLevel): void {
    if (!this.scene) return;
    this.currentLevel = level;

    this.playerCar?.dispose();
    this.playerCar = null;
    for (const c of this.opponentCars.values()) c.dispose();
    this.opponentCars.clear();
    this.trackObjects?.dispose();
    this.trackObjects = null;
    this.driftFx?.clear();

    const track = buildRaceTrackEnvironment(
      this.scene,
      level,
      this.graphicsSettings.shadowsEnabled,
      this.graphicsSettings.quality
    );
    this.trackObjects = track;

    const prog = this.progression.getState();
    const skin = this.getActiveSkin();
    const useSpots = ENVIRONMENT_THEMES[level.environment].useHeadlights;
    this.playerCar = createSportsCarMesh(
      this.scene,
      'playerCar',
      skin,
      track.shadowGen,
      useSpots,
      prog.selectedCarId
    );

    const startSample = track.samples[0];
    const startHeading = Math.atan2(startSample.tx, startSample.tz);
    this.physics = new VehiclePhysics(computeVehicleStats(prog.upgrades, prog.selectedCarId));
    this.physics.reset(startSample.x, startSample.y, startSample.z, startHeading);
    this.applyCarPoseFromSnapshot(this.physics.getSnapshot());
    this.cameraCtrl?.snapToCar(startSample.x, startSample.y, startSample.z, startHeading);
  }

  private applyCarPoseFromSnapshot(snap: ReturnType<VehiclePhysics['getSnapshot']>): void {
    if (!this.playerCar) return;
    const theme = ENVIRONMENT_THEMES[this.currentLevel.environment];
    this.playerCar.root.position.set(snap.x, snap.y, snap.z);
    this.playerCar.root.rotation.y = snap.heading;
    this.playerCar.chassisPivot.rotation.x = snap.pitchRad;
    this.playerCar.chassisPivot.rotation.z = snap.rollRad;

    for (const fp of this.playerCar.frontSteerPivots) {
      fp.rotation.y = snap.steerAngle * 0.42;
    }
    for (const ws of this.playerCar.wheelSpins) {
      ws.rotation.x = snap.wheelSpinRad;
    }
    this.playerCar.setLights(theme.useHeadlights, snap.isBraking);
  }

  private cancelAutoAdvance(): void {
    this.autoAdvanceTimerSec = 0;
    this.pendingNextLevel = null;
    this.lastAutoAdvanceDisplayed = -1;
  }

  private navigateScreen(screen: UIScreenState): void {
    this.cancelAutoAdvance();
    this.audio.playUiClick();
    this.screenState = screen;
    const progress = this.progression.getState();

    if (screen === 'menu') {
      this.ui?.renderMenu(progress);
    } else if (screen === 'levels') {
      this.ui?.renderLevelSelect(progress, (id) => this.progression.isLevelUnlocked(id));
    } else if (screen === 'garage') {
      this.ui?.renderGarage(progress, this.progression.getMaxUpgradeTier());
    } else if (screen === 'settings') {
      this.ui?.renderSettings(this.audio.getVolumes());
    }
  }

  private startHighestUnlockedCareer(): void {
    let target = RACE_LEVELS[0];
    for (const lvl of RACE_LEVELS) {
      if (this.progression.isLevelUnlocked(lvl.id)) {
        target = lvl;
      }
    }
    this.beginRace(target, target.order === 3 ? 'drift' : 'career');
  }

  private returnToShowroomMenu(): void {
    this.cancelAutoAdvance();
    this.paused = false;
    this.audio.silenceContinuous();
    for (const c of this.opponentCars.values()) c.dispose();
    this.opponentCars.clear();
    this.driftFx?.clear();

    const startSample = this.trackObjects?.samples[0];
    if (startSample) {
      this.physics.reset(startSample.x, startSample.y, startSample.z, Math.atan2(startSample.tx, startSample.tz));
      this.applyCarPoseFromSnapshot(this.physics.getSnapshot());
    }
    this.navigateScreen('menu');
  }

  private beginRace(level: RaceLevel, mode: GameModeId): void {
    this.cancelAutoAdvance();
    this.audio.unlockFromUserGesture();
    this.audio.playUiClick();
    this.currentMode = mode;
    this.paused = false;
    this.raceFinished = false;
    this.lap = 1;
    this.nextCheckpoint = 1;
    this.raceElapsedMs = 0;
    this.lapStartElapsedMs = 0;
    this.bestLapMs = undefined;
    this.totalDriftScore = 0;
    this.collisions = 0;
    this.collisionCooldownSec = 0;
    const oppCount = mode === 'time_trial' ? 0 : level.opponentCount;
    this.lastRank = oppCount + 1;
    this.raceAlertText = '';
    this.raceAlertTimerSec = 0;
    this.collisionSystem.reset();
    this.physicsAccumulator = 0;
    this.countdownSecRemaining = 2.6;
    this.lastCountdownStep = 4;

    if (this.currentLevel.id !== level.id || !this.trackObjects) {
      this.loadLevelVisuals(level);
    } else {
      const s0 = this.trackObjects.samples[0];
      const prog = this.progression.getState();
      this.physics = new VehiclePhysics(computeVehicleStats(prog.upgrades, prog.selectedCarId));
      this.physics.reset(s0.x, s0.y, s0.z, Math.atan2(s0.tx, s0.tz));
      this.applyCarPoseFromSnapshot(this.physics.getSnapshot());
      this.cameraCtrl?.snapToCar(s0.x, s0.y, s0.z, Math.atan2(s0.tx, s0.tz));
      this.driftFx?.clear();
    }

    for (const c of this.opponentCars.values()) c.dispose();
    this.opponentCars.clear();

    const racers = this.ai.spawnOpponents(oppCount, level.difficulty, this.trackObjects!.samples);
    const modelCycle: CarModelId[] = ['supercar', 'track-racer', 'street-racer'];
    if (this.scene) {
      racers.forEach((r, idx) => {
        const oppSkin = {
          ...CAR_SKINS[0],
          id: r.id,
          name: r.name,
          bodyHex: r.colorHex,
          accentHex: '#FFFFFF',
        };
        const oppMesh = createSportsCarMesh(
          this.scene!,
          r.id,
          oppSkin,
          null,
          false,
          modelCycle[idx % modelCycle.length]
        );
        oppMesh.root.position.set(r.x, r.y, r.z);
        oppMesh.root.rotation.y = r.heading;
        this.opponentCars.set(r.id, oppMesh);
      });
    }

    this.trackObjects?.highlightCheckpoint(this.nextCheckpoint);
    this.screenState = 'racing';
    this.ui?.mountRaceHud({
      levelName: level.name,
      mode,
      countdownText: '3',
      position: 1,
      totalRacers: racers.length + 1,
      lap: 1,
      totalLaps: level.laps,
      elapsedMs: 0,
      speedKmh: 0,
      gear: 1,
      rpm: 1150,
      isDrifting: false,
      driftAngleDeg: 0,
      totalDriftScore: 0,
      checkpoint: 0,
      totalCheckpoints: this.trackObjects?.checkpointGates.length ?? 10,
      collisions: 0,
      objectiveSummary: level.objectives[0]?.label ?? 'Finish Race',
      isOffTrack: false,
      cameraMode: this.cameraCtrl?.getMode() ?? 'chase',
      muted: this.audio.getVolumes().muted,
    });
    this.canvas?.focus();
  }

  private handleCarSelect(carId: CarModelId): void {
    if (this.progression.setSelectedCar(carId)) {
      const prog = this.progression.getState();
      this.physics = new VehiclePhysics(computeVehicleStats(prog.upgrades, prog.selectedCarId));
      const s0 = this.trackObjects?.samples[0];
      if (s0) {
        this.physics.reset(s0.x, s0.y, s0.z, Math.atan2(s0.tx, s0.tz));
      }
      this.rebuildPlayerCarMesh();
      if (this.screenState === 'garage') {
        this.ui?.renderGarage(this.progression.getState(), this.progression.getMaxUpgradeTier());
      }
    }
  }

  private handleSkinSelect(skinId: string): void {
    if (this.progression.setSelectedSkin(skinId)) {
      this.playerCar?.setSkin(this.getActiveSkin());
      if (this.screenState === 'garage') {
        this.ui?.renderGarage(this.progression.getState(), this.progression.getMaxUpgradeTier());
      }
    }
  }

  private handleUpgradeSelect(cat: keyof UpgradeState, tier: number): void {
    if (this.progression.setUpgradeLevel(cat, tier)) {
      const prog = this.progression.getState();
      this.physics = new VehiclePhysics(computeVehicleStats(prog.upgrades, prog.selectedCarId));
      if (this.screenState === 'garage') {
        this.ui?.renderGarage(this.progression.getState(), this.progression.getMaxUpgradeTier());
      }
    }
  }

  private recoverVehicle(): void {
    if (this.screenState !== 'racing' || !this.trackObjects) return;
    this.physics.recoverToTrack(this.trackObjects.samples);
    this.applyCarPoseFromSnapshot(this.physics.getSnapshot());
  }

  private tickFrame(dtSec: number): void {
    if (!this.trackObjects || !this.cameraCtrl) return;

    // Handle automatic next-level progression countdown on Victory screen
    if (this.screenState === 'results' && this.pendingNextLevel && this.autoAdvanceTimerSec > 0) {
      this.autoAdvanceTimerSec -= dtSec;
      const ceilSec = Math.max(0, Math.ceil(this.autoAdvanceTimerSec));
      if (ceilSec !== this.lastAutoAdvanceDisplayed) {
        this.lastAutoAdvanceDisplayed = ceilSec;
        this.ui?.updateNextLevelCountdown(ceilSec);
        this.audio.playCountdownBeep(ceilSec === 0);
      }
      if (this.autoAdvanceTimerSec <= 0) {
        const target = this.pendingNextLevel;
        this.pendingNextLevel = null;
        this.beginRace(target, target.order === 3 ? 'drift' : 'career');
        return;
      }
    }

    // Showroom / Menu / Garage live 3D inspection camera
    if (this.screenState !== 'racing' && this.screenState !== 'paused') {
      const snap = this.physics.getSnapshot();
      const autoRotate =
        (this.screenState === 'menu' || this.screenState === 'garage') && !this.dragOrbitState.active;
      this.cameraCtrl.updateShowroom(dtSec, snap.x, snap.y, snap.z, autoRotate);
      this.playerCar?.setLights(true, false);
      this.audio.updateTelemetry(950, 1, 0, false, false);
      return;
    }

    if (this.paused || this.raceFinished) {
      this.audio.silenceContinuous();
      return;
    }

    // Pre-race countdown
    if (this.countdownSecRemaining > 0) {
      this.countdownSecRemaining -= dtSec;
      const step = Math.max(0, Math.ceil(this.countdownSecRemaining));
      if (step !== this.lastCountdownStep) {
        this.lastCountdownStep = step;
        this.audio.playCountdownBeep(step === 0);
      }
      const snap = this.physics.getSnapshot();
      this.cameraCtrl.updateRaceFollow(dtSec, snap.x, snap.y, snap.z, snap.heading, 0, 0);
      this.ui?.updateHud({
        levelName: this.currentLevel.name,
        mode: this.currentMode,
        countdownText: step > 0 ? String(step) : 'GO!',
        position: 1,
        totalRacers: this.ai.racers.length + 1,
        lap: this.lap,
        totalLaps: this.currentLevel.laps,
        elapsedMs: 0,
        bestLapMs: this.bestLapMs,
        speedKmh: 0,
        gear: 1,
        rpm: 1500,
        isDrifting: false,
        driftAngleDeg: 0,
        totalDriftScore: 0,
        checkpoint: 0,
        totalCheckpoints: this.trackObjects.checkpointGates.length,
        collisions: 0,
        objectiveSummary: this.currentLevel.objectives[0]?.label ?? '',
        isOffTrack: false,
        cameraMode: this.cameraCtrl.getMode(),
        muted: this.audio.getVolumes().muted,
      });
      return;
    }

    // Fixed physics timestep accumulator + render interpolation (eliminates vibration!)
    const throttle =
      this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : this.touch.throttle ?? 0;
    const brake =
      this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : this.touch.brake ?? 0;
    const steerLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
    const steerRight = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
    const steer = Math.max(-1, Math.min(1, steerRight - steerLeft + (this.touch.steer ?? 0)));
    const handbrake = this.keys.has('Space') || Boolean(this.touch.dash);

    this.raceElapsedMs += dtSec * 1000;
    if (this.collisionCooldownSec > 0) this.collisionCooldownSec -= dtSec;
    if (this.raceAlertTimerSec > 0) {
      this.raceAlertTimerSec = Math.max(0, this.raceAlertTimerSec - dtSec);
      if (this.raceAlertTimerSec === 0) this.raceAlertText = '';
    }

    this.physicsAccumulator += dtSec;
    let stepsThisFrame = 0;
    while (this.physicsAccumulator >= FIXED_DT && stepsThisFrame < 5) {
      this.physicsAccumulator -= FIXED_DT;
      stepsThisFrame += 1;

      this.collisionSystem.tickCooldowns(FIXED_DT);
      this.trackObjects.syncObstacles(this.raceElapsedMs / 1000);

      const oppBodies = this.ai.getCarBodies();
      const stepRes = this.physics.step(
        FIXED_DT,
        { throttle, brake, steer, handbrake },
        this.trackObjects.samples,
        this.currentLevel,
        this.trackObjects.obstacles,
        oppBodies,
        this.collisionSystem
      );

      for (const imp of stepRes.opponentImpulses) {
        this.ai.applyImpulseToRacer(
          imp.id,
          imp.sepX,
          imp.sepZ,
          imp.impulseX,
          imp.impulseZ,
          imp.yawKick
        );
      }

      this.totalDriftScore += stepRes.driftScoreDelta;

      if (
        stepRes.collision.type !== 'none' &&
        stepRes.collision.intensity > 0.16 &&
        this.collisionCooldownSec <= 0
      ) {
        this.collisions += 1;
        this.collisionCooldownSec = 0.42;
        this.audio.playImpact(stepRes.collision.intensity);
        this.cameraCtrl.triggerImpactImpulse(stepRes.collision.intensity);
        this.driftFx?.emitImpactBurst(stepRes.snapshot.x, stepRes.snapshot.y, stepRes.snapshot.z, 5);

        if (stepRes.collision.type === 'opponent') {
          const zLabel =
            stepRes.collision.zone === 'front'
              ? 'FRONT CAR IMPACT!'
              : stepRes.collision.zone === 'rear'
                ? 'REAR BUMP!'
                : 'SIDE CONTACT!';
          this.triggerRaceAlert(zLabel, 1.3);
        } else if (stepRes.collision.type === 'obstacle') {
          const kindLabel =
            stepRes.collision.obstacleKind === 'rock'
              ? 'BOULDER IMPACT!'
              : stepRes.collision.obstacleKind === 'bot'
                ? 'TRACK BOT COLLISION!'
                : 'BARRICADE IMPACT!';
          this.triggerRaceAlert(kindLabel, 1.4);
        } else if (stepRes.collision.intensity > 0.35) {
          this.triggerRaceAlert('BARRIER IMPACT!', 1.1);
        }
      }

      const snap = stepRes.snapshot;
      this.ai.step(
        FIXED_DT,
        this.trackObjects.samples,
        this.currentLevel.laps,
        this.raceElapsedMs,
        snap.x,
        snap.z,
        this.physics.stats.maxForwardSpeed,
        this.currentLevel.roadWidth,
        this.trackObjects.obstacles,
        this.collisionSystem
      );
    }

    // Interpolation factor alpha in [0, 1] for ultra-smooth 60/120Hz visuals
    const alpha = Math.max(0, Math.min(1, this.physicsAccumulator / FIXED_DT));
    const interpSnap = this.physics.getInterpolatedSnapshot(alpha);
    this.applyCarPoseFromSnapshot(interpSnap);

    // Smoothly interpolate AI opponent vehicles too
    for (const r of this.ai.racers) {
      const m = this.opponentCars.get(r.id);
      if (m) {
        m.root.position.set(
          lerp(r.prevX, r.x, alpha),
          lerp(r.prevY, r.y, alpha),
          lerp(r.prevZ, r.z, alpha)
        );
        m.root.rotation.y = lerpAngle(r.prevHeading, r.heading, alpha);
        m.chassisPivot.rotation.z = lerp(r.prevRollRad, r.rollRad, alpha);
        const wSpin = lerp(r.prevWheelSpinRad, r.wheelSpinRad, alpha);
        for (const ws of m.wheelSpins) ws.rotation.x = wSpin;
      }
    }

    this.driftFx?.update(
      dtSec,
      interpSnap.x,
      interpSnap.y,
      interpSnap.z,
      interpSnap.heading,
      interpSnap.isDrifting
    );
    this.cameraCtrl.updateRaceFollow(
      dtSec,
      interpSnap.x,
      interpSnap.y,
      interpSnap.z,
      interpSnap.heading,
      interpSnap.steerAngle,
      interpSnap.forwardSpeed
    );
    this.audio.updateTelemetry(
      interpSnap.rpm,
      interpSnap.gear,
      interpSnap.speedKmh,
      interpSnap.isDrifting,
      true
    );

    // Checkpoints & Laps
    const cpGates = this.trackObjects.checkpointGates;
    const activeGate = cpGates[this.nextCheckpoint];
    const distGate = Math.hypot(
      interpSnap.x - activeGate.mesh.position.x,
      interpSnap.z - activeGate.mesh.position.z
    );

    if (distGate < this.currentLevel.roadWidth * 0.72) {
      this.audio.playCheckpoint();
      if (this.nextCheckpoint === 0) {
        const lapTime = Math.round(this.raceElapsedMs - this.lapStartElapsedMs);
        if (!this.bestLapMs || lapTime < this.bestLapMs) {
          this.bestLapMs = lapTime;
        }
        this.lapStartElapsedMs = this.raceElapsedMs;

        if (this.lap >= this.currentLevel.laps) {
          this.finishCurrentRace();
          return;
        }
        this.lap += 1;
      }
      this.nextCheckpoint = (this.nextCheckpoint + 1) % cpGates.length;
      this.trackObjects.highlightCheckpoint(this.nextCheckpoint);
    }

    const proj = projectOntoTrackSpline(this.trackObjects.samples, interpSnap.x, interpSnap.z);
    const rank = this.ai.computePlayerRank(
      this.lap,
      proj.continuousProgress,
      this.trackObjects.samples.length
    );
    const totalRacers = this.ai.racers.length + 1;

    if (this.raceElapsedMs > 1800 && totalRacers > 1) {
      if (rank < this.lastRank) {
        this.triggerRaceAlert(`OVERTAKE! NOW P${rank}`, 1.6);
      } else if (rank > this.lastRank) {
        this.triggerRaceAlert(`OVERTAKEN — P${rank}`, 1.6);
      }
      this.lastRank = rank;
    }

    const upcomingOb = this.trackObjects.obstacleManager.getUpcomingWarning(
      proj.segmentIndex,
      this.trackObjects.samples.length
    );
    const hazardWarning = upcomingOb
      ? upcomingOb.kind === 'bot'
        ? '⚠ TRACK BOT CROSSING AHEAD'
        : upcomingOb.kind === 'rock'
          ? '⚠ BOULDER HAZARD AHEAD'
          : upcomingOb.kind === 'moving_barrier'
            ? '⚠ MOVING BARRIER AHEAD'
            : '⚠ CHICANE BARRIER AHEAD'
      : undefined;

    this.ui?.updateHud({
      levelName: this.currentLevel.name,
      mode: this.currentMode,
      position: rank,
      totalRacers,
      lap: this.lap,
      totalLaps: this.currentLevel.laps,
      elapsedMs: this.raceElapsedMs,
      bestLapMs: this.bestLapMs,
      speedKmh: interpSnap.speedKmh,
      gear: interpSnap.gear,
      rpm: interpSnap.rpm,
      isDrifting: interpSnap.isDrifting,
      driftAngleDeg: interpSnap.driftAngleDeg,
      totalDriftScore: this.totalDriftScore,
      checkpoint: this.nextCheckpoint,
      totalCheckpoints: cpGates.length,
      collisions: this.collisions,
      objectiveSummary: this.buildObjectiveSummary(),
      isOffTrack: interpSnap.isOffTrack,
      surface: interpSnap.surface,
      integrity: interpSnap.integrity,
      hazardWarning,
      raceAlert: this.raceAlertText || undefined,
      cameraMode: this.cameraCtrl.getMode(),
      muted: this.audio.getVolumes().muted,
    });

    const now = performance.now();
    if (now - this.lastHudEmitMs >= 100) {
      this.lastHudEmitMs = now;
      this.context?.onHudUpdate?.({
        speedKmh: interpSnap.speedKmh,
        lap: this.lap,
        totalLaps: this.currentLevel.laps,
        lapTimeMs: Math.round(this.raceElapsedMs - this.lapStartElapsedMs),
        bestLapMs: this.bestLapMs,
        score: this.totalDriftScore,
      });
    }
  }

  private triggerRaceAlert(msg: string, durationSec = 1.4): void {
    this.raceAlertText = msg;
    this.raceAlertTimerSec = durationSec;
  }

  private buildObjectiveSummary(): string {
    if (this.currentMode === 'drift' || this.currentLevel.requiredDriftScore) {
      const target = this.currentLevel.requiredDriftScore ?? 4500;
      return `Drift Goal: ${this.totalDriftScore.toLocaleString()} / ${target.toLocaleString()}`;
    }
    if (this.currentLevel.maxCollisions !== undefined) {
      return `Impacts: ${this.collisions} / ${this.currentLevel.maxCollisions} max`;
    }
    if (this.currentLevel.requiredPosition) {
      return `Target: Top ${this.currentLevel.requiredPosition} Finish`;
    }
    return this.currentLevel.objectives[1]?.label ?? 'Finish Race';
  }

  private finishCurrentRace(): void {
    this.raceFinished = true;
    this.audio.silenceContinuous();

    const snap = this.physics.getSnapshot();
    const proj = projectOntoTrackSpline(this.trackObjects!.samples, snap.x, snap.z);
    const rank = this.ai.computePlayerRank(
      this.lap,
      proj.continuousProgress,
      this.trackObjects!.samples.length
    );
    const totalRacers = this.ai.racers.length + 1;

    const summary = this.progression.evaluateAndRecordRace({
      level: this.currentLevel,
      mode: this.currentMode,
      elapsedMs: Math.round(this.raceElapsedMs),
      bestLapMs: this.bestLapMs,
      driftScore: this.totalDriftScore,
      collisions: this.collisions,
      position: rank,
    });

    if (summary.won) {
      this.audio.playFinishFanfare();
      this.context?.onScore?.(summary.totalScore, {
        levelId: this.currentLevel.id,
        stars: summary.starsEarned,
        bestLapMs: this.bestLapMs ?? Math.round(this.raceElapsedMs),
      });
      this.context?.onGameOver?.(summary.totalScore, {
        stars: summary.starsEarned,
        xp: summary.xpAwarded,
      });
    } else {
      this.audio.playImpact(0.8);
    }

    const nextLevel =
      summary.won && (this.currentMode === 'career' || this.currentMode === 'drift')
        ? RACE_LEVELS.find(
            (l) => l.order === this.currentLevel.order + 1 && this.progression.isLevelUnlocked(l.id)
          )
        : undefined;

    this.screenState = 'results';
    if (nextLevel) {
      this.pendingNextLevel = nextLevel;
      this.autoAdvanceTimerSec = 4.2;
      this.lastAutoAdvanceDisplayed = 4;
    } else {
      this.cancelAutoAdvance();
    }

    this.ui?.renderResults(
      this.currentLevel,
      this.currentMode,
      Math.round(this.raceElapsedMs),
      this.bestLapMs,
      this.totalDriftScore,
      rank,
      totalRacers,
      summary,
      nextLevel,
      nextLevel ? 4 : 0
    );
  }

  private bindInputs(): void {
    this.keyDownHandler = (e: KeyboardEvent) => {
      this.audio.unlockFromUserGesture();
      this.keys.add(e.code);

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'KeyC' && !e.repeat && this.screenState === 'racing') {
        this.cameraCtrl?.cycleMode();
      } else if (e.code === 'KeyR' && !e.repeat && this.screenState === 'racing') {
        this.recoverVehicle();
      } else if (e.code === 'F9' && !e.repeat) {
        this.debugOverlayEnabled = !this.debugOverlayEnabled;
        this.trackObjects?.setDebugVisible(this.debugOverlayEnabled);
      } else if (e.code === 'Escape' && !e.repeat) {
        if (this.screenState === 'racing') this.pause();
        else if (this.screenState === 'paused') this.resume();
      }
    };

    this.keyUpHandler = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    this.resizeHandler = () => {
      this.engine?.resize();
    };

    if (this.canvas) {
      this.canvas.addEventListener('pointerdown', (e) => {
        this.audio.unlockFromUserGesture();
        if (this.screenState === 'menu' || this.screenState === 'garage') {
          this.dragOrbitState = { active: true, lastX: e.clientX };
        }
      });
      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.dragOrbitState.active) return;
        const dx = e.clientX - this.dragOrbitState.lastX;
        this.dragOrbitState.lastX = e.clientX;
        this.cameraCtrl?.setShowroomOrbit(-dx * 0.01);
      });
      const stopOrbit = () => {
        this.dragOrbitState.active = false;
      };
      this.canvas.addEventListener('pointerup', stopOrbit);
      this.canvas.addEventListener('pointerleave', stopOrbit);
    }

    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
    window.addEventListener('resize', this.resizeHandler);
  }

  public start(): void {
    this.paused = false;
    this.navigateScreen('menu');
  }

  public pause(): void {
    if (this.screenState === 'racing') {
      this.paused = true;
      this.audio.silenceContinuous();
      this.screenState = 'paused';
      this.context?.onHudUpdate?.({ isPaused: true });
      this.ui?.renderPauseOverlay(this.currentLevel);
    }
  }

  public resume(): void {
    if (this.screenState === 'paused') {
      this.paused = false;
      this.screenState = 'racing';
      this.context?.onHudUpdate?.({ isPaused: false });
      this.ui?.mountRaceHud({
        levelName: this.currentLevel.name,
        mode: this.currentMode,
        position: 1,
        totalRacers: this.ai.racers.length + 1,
        lap: this.lap,
        totalLaps: this.currentLevel.laps,
        elapsedMs: this.raceElapsedMs,
        bestLapMs: this.bestLapMs,
        speedKmh: 0,
        gear: 1,
        rpm: 1150,
        isDrifting: false,
        driftAngleDeg: 0,
        totalDriftScore: this.totalDriftScore,
        checkpoint: this.nextCheckpoint,
        totalCheckpoints: this.trackObjects?.checkpointGates.length ?? 10,
        collisions: this.collisions,
        objectiveSummary: this.buildObjectiveSummary(),
        isOffTrack: false,
        cameraMode: this.cameraCtrl?.getMode() ?? 'chase',
        muted: this.audio.getVolumes().muted,
      });
      this.canvas?.focus();
    }
  }

  public restart(): void {
    this.cancelAutoAdvance();
    if (this.screenState === 'racing' || this.screenState === 'paused' || this.screenState === 'results') {
      this.beginRace(this.currentLevel, this.currentMode);
    } else {
      this.returnToShowroomMenu();
    }
  }

  public setGraphics(settings: Partial<GraphicsSettings>): void {
    this.graphicsSettings = { ...this.graphicsSettings, ...settings };
    if (this.engine && settings.hardwareScalingLevel) {
      this.engine.setHardwareScalingLevel(settings.hardwareScalingLevel);
    }
  }

  public setMuted(muted: boolean, volume = 0.75): void {
    const prev = this.audio.getVolumes();
    this.audio.configure(muted, volume, prev.engineVolume, prev.sfxVolume);
  }

  public setTouchInput(input: Partial<TouchInputState>): void {
    this.touch = { ...this.touch, ...input };
  }

  public dispose(): void {
    this.disposed = true;
    this.paused = true;
    this.cancelAutoAdvance();

    if (this.keyDownHandler) window.removeEventListener('keydown', this.keyDownHandler);
    if (this.keyUpHandler) window.removeEventListener('keyup', this.keyUpHandler);
    if (this.resizeHandler) window.removeEventListener('resize', this.resizeHandler);
    if (this.canvas && this.contextLostHandler) {
      this.canvas.removeEventListener('webglcontextlost', this.contextLostHandler);
    }

    this.audio.dispose();
    this.ui?.dispose();
    this.ui = null;
    this.playerCar?.dispose();
    this.playerCar = null;
    for (const c of this.opponentCars.values()) c.dispose();
    this.opponentCars.clear();
    this.driftFx?.dispose();
    this.driftFx = null;
    this.trackObjects?.dispose();
    this.trackObjects = null;

    this.scene?.dispose();
    this.engine?.stopRenderLoop();
    this.engine?.dispose();
    this.scene = null;
    this.engine = null;
    this.cameraCtrl = null;

    if (this.context) {
      this.context.container.innerHTML = '';
    }
    this.canvas = null;
    this.context = null;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }
}

export function createRacing3DGame(): GameInstance {
  return new Racing3DGame();
}
