import {
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  FollowCamera,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  Vector3,
  WebGPUEngine,
} from '@babylonjs/core';
import {
  GameAudioController,
  PerformanceMonitor,
  type GameContext,
  type GameInstance,
  type GraphicsSettings,
  type TouchInputState,
} from '@playgrid/game-sdk';

interface TrackPoint {
  x: number;
  z: number;
}

const TRACK_WAYPOINTS: TrackPoint[] = [
  { x: 0, z: 0 },
  { x: 0, z: 85 },
  { x: 45, z: 135 },
  { x: 115, z: 120 },
  { x: 130, z: 45 },
  { x: 90, z: -20 },
  { x: 125, z: -95 },
  { x: 65, z: -140 },
  { x: -15, z: -115 },
  { x: -10, z: -55 },
];

export class Racing3DGame implements GameInstance {
  public readonly id = 'apex-circuit-3d';
  private canvas: HTMLCanvasElement | null = null;
  private engine: Engine | WebGPUEngine | null = null;
  private scene: Scene | null = null;
  private context: GameContext | null = null;
  private audio = new GameAudioController();
  private perf = new PerformanceMonitor('webgl2');

  private carRoot: Mesh | null = null;
  private wheels: Mesh[] = [];
  private checkpointMeshes: Mesh[] = [];
  private shadowGen: ShadowGenerator | null = null;

  private keys = new Set<string>();
  private touch: Partial<TouchInputState> = {};
  private keyDownHandler: ((e: KeyboardEvent) => void) | null = null;
  private keyUpHandler: ((e: KeyboardEvent) => void) | null = null;
  private resizeHandler: (() => void) | null = null;

  private running = false;
  private paused = false;
  private disposed = false;

  // Vehicle physics state
  private carPos = new Vector3(0, 0.55, 0);
  private carHeading = 0;
  private speed = 0; // m/s
  private lap = 1;
  private readonly totalLaps = 3;
  private nextCheckpoint = 1;
  private lapStartTime = 0;
  private bestLapMs: number | undefined;
  private totalScore = 0;
  private raceFinished = false;
  private lastHudEmit = 0;
  private graphicsSettings!: GraphicsSettings;

  public async init(context: GameContext): Promise<void> {
    this.disposed = false;
    this.context = context;
    this.graphicsSettings = context.graphics;
    this.audio.configure(context.muted, context.volume);

    const canvas = document.createElement('canvas');
    canvas.className = 'w-full h-full block outline-none';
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
        stencil: true,
        powerPreference: 'high-performance',
      });
    }

    this.perf = new PerformanceMonitor(useWebGPU ? 'webgpu' : 'webgl2', context.graphics.hardwareScalingLevel);
    this.engine.setHardwareScalingLevel(context.graphics.hardwareScalingLevel);

    this.buildScene();
    this.bindInputs();
    this.resetRaceState();

    this.engine.runRenderLoop(() => {
      if (this.disposed || !this.scene || !this.engine) return;
      const dtMs = this.engine.getDeltaTime();
      if (this.running && !this.paused && !this.raceFinished) {
        this.stepPhysics(Math.min(0.05, dtMs / 1000));
      }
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

  private buildScene(): void {
    if (!this.engine) return;
    const scene = new Scene(this.engine);
    scene.clearColor = new Color4(0.04, 0.05, 0.09, 1);
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogColor = new Color3(0.05, 0.07, 0.12);
    scene.fogDensity = 0.0028;
    this.scene = scene;

    const hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);
    hemi.intensity = 0.65;
    hemi.diffuse = new Color3(0.75, 0.82, 1);
    hemi.groundColor = new Color3(0.12, 0.14, 0.2);

    const sun = new DirectionalLight('sun', new Vector3(-0.5, -1, -0.35), scene);
    sun.position = new Vector3(90, 140, 80);
    sun.intensity = 1.15;

    if (this.graphicsSettings.shadowsEnabled) {
      const sg = new ShadowGenerator(this.graphicsSettings.quality === 'high' ? 1024 : 512, sun);
      sg.useBlurExponentialShadowMap = true;
      this.shadowGen = sg;
    }

    // Ground plane
    const ground = MeshBuilder.CreateGround('ground', { width: 520, height: 520 }, scene);
    const groundMat = new StandardMaterial('groundMat', scene);
    groundMat.diffuseColor = new Color3(0.07, 0.09, 0.13);
    groundMat.specularColor = Color3.Black();
    ground.material = groundMat;
    ground.receiveShadows = true;

    // Build closed circuit road segments between waypoints
    const roadMat = new StandardMaterial('roadMat', scene);
    roadMat.diffuseColor = new Color3(0.14, 0.16, 0.2);
    roadMat.specularColor = new Color3(0.08, 0.08, 0.1);

    const curbMat = new StandardMaterial('curbMat', scene);
    curbMat.diffuseColor = new Color3(0.32, 0.36, 0.85);
    curbMat.emissiveColor = new Color3(0.08, 0.1, 0.25);

    this.checkpointMeshes = [];

    for (let i = 0; i < TRACK_WAYPOINTS.length; i++) {
      const a = TRACK_WAYPOINTS[i];
      const b = TRACK_WAYPOINTS[(i + 1) % TRACK_WAYPOINTS.length];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);

      const seg = MeshBuilder.CreateBox(`road-${i}`, { width: 16, height: 0.14, depth: len + 6 }, scene);
      seg.position = new Vector3((a.x + b.x) / 2, 0.05, (a.z + b.z) / 2);
      seg.rotation.y = angle;
      seg.material = roadMat;
      seg.receiveShadows = true;

      // Side curbs
      for (const side of [-8.4, 8.4]) {
        const curb = MeshBuilder.CreateBox(`curb-${i}-${side}`, { width: 0.8, height: 0.45, depth: len + 4 }, scene);
        curb.position = new Vector3(
          (a.x + b.x) / 2 + Math.cos(angle) * side,
          0.24,
          (a.z + b.z) / 2 - Math.sin(angle) * side
        );
        curb.rotation.y = angle;
        curb.material = curbMat;
      }

      // Checkpoint gate at waypoint
      const gateMat = new StandardMaterial(`gateMat-${i}`, scene);
      gateMat.diffuseColor = i === 0 ? new Color3(0.95, 0.65, 0.1) : new Color3(0.38, 0.4, 0.95);
      gateMat.emissiveColor = i === 0 ? new Color3(0.45, 0.28, 0.02) : new Color3(0.15, 0.18, 0.45);
      gateMat.alpha = 0.55;

      const gate = MeshBuilder.CreateBox(`gate-${i}`, { width: 14.5, height: 4.5, depth: 0.6 }, scene);
      gate.position = new Vector3(a.x, 2.3, a.z);
      gate.rotation.y = angle;
      gate.material = gateMat;
      gate.isPickable = false;
      this.checkpointMeshes.push(gate);
    }

    // Trackside scenery pylons
    const pylonMat = new StandardMaterial('pylonMat', scene);
    pylonMat.diffuseColor = new Color3(0.16, 0.2, 0.28);
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const dist = 168 + (i % 3) * 18;
      const tower = MeshBuilder.CreateBox(`tower-${i}`, { width: 10, height: 18 + (i % 4) * 8, depth: 10 }, scene);
      tower.position = new Vector3(Math.cos(ang) * dist, 9, Math.sin(ang) * dist);
      tower.material = pylonMat;
      tower.freezeWorldMatrix();
    }

    // Build player race car
    const carRoot = new Mesh('carRoot', scene);
    const bodyMat = new StandardMaterial('carBodyMat', scene);
    bodyMat.diffuseColor = new Color3(0.38, 0.4, 0.96);
    bodyMat.specularColor = new Color3(0.8, 0.85, 1);

    const chassis = MeshBuilder.CreateBox('chassis', { width: 2.0, height: 0.65, depth: 4.2 }, scene);
    chassis.parent = carRoot;
    chassis.position.y = 0.45;
    chassis.material = bodyMat;

    const cabinMat = new StandardMaterial('cabinMat', scene);
    cabinMat.diffuseColor = new Color3(0.08, 0.1, 0.15);
    const cabin = MeshBuilder.CreateBox('cabin', { width: 1.5, height: 0.5, depth: 2.0 }, scene);
    cabin.parent = carRoot;
    cabin.position = new Vector3(0, 0.95, -0.2);
    cabin.material = cabinMat;

    const spoiler = MeshBuilder.CreateBox('spoiler', { width: 2.0, height: 0.12, depth: 0.45 }, scene);
    spoiler.parent = carRoot;
    spoiler.position = new Vector3(0, 0.95, -1.85);
    spoiler.material = bodyMat;

    const wheelMat = new StandardMaterial('wheelMat', scene);
    wheelMat.diffuseColor = new Color3(0.08, 0.08, 0.1);
    this.wheels = [];
    const wheelOffsets = [
      [-1.05, 0.36, 1.35],
      [1.05, 0.36, 1.35],
      [-1.05, 0.36, -1.35],
      [1.05, 0.36, -1.35],
    ];
    for (let w = 0; w < wheelOffsets.length; w++) {
      const [wx, wy, wz] = wheelOffsets[w];
      const wheel = MeshBuilder.CreateCylinder(`wheel-${w}`, { diameter: 0.72, height: 0.38, tessellation: 16 }, scene);
      wheel.rotation.z = Math.PI / 2;
      wheel.parent = carRoot;
      wheel.position = new Vector3(wx, wy, wz);
      wheel.material = wheelMat;
      this.wheels.push(wheel);
    }

    if (this.shadowGen) {
      this.shadowGen.addShadowCaster(chassis);
      this.shadowGen.addShadowCaster(cabin);
    }

    this.carRoot = carRoot;

    const camera = new FollowCamera('chaseCam', new Vector3(0, 5, -12), scene);
    camera.lockedTarget = carRoot;
    camera.radius = 10.5;
    camera.heightOffset = 4.2;
    camera.rotationOffset = 180;
    camera.cameraAcceleration = 0.08;
    camera.maxCameraSpeed = 24;
    scene.activeCamera = camera;
  }

  private bindInputs(): void {
    this.keyDownHandler = (e: KeyboardEvent) => {
      this.keys.add(e.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
    };
    this.keyUpHandler = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };
    this.resizeHandler = () => {
      this.engine?.resize();
    };
    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
    window.addEventListener('resize', this.resizeHandler);
  }

  private resetRaceState(): void {
    this.carPos = new Vector3(0, 0.12, 6);
    this.carHeading = 0;
    this.speed = 0;
    this.lap = 1;
    this.nextCheckpoint = 1;
    this.lapStartTime = performance.now();
    this.totalScore = 0;
    this.raceFinished = false;
    if (this.carRoot) {
      this.carRoot.position.copyFrom(this.carPos);
      this.carRoot.rotation.y = this.carHeading;
    }
    this.updateCheckpointHighlights();
    this.emitHud(true);
  }

  private updateCheckpointHighlights(): void {
    this.checkpointMeshes.forEach((gate, i) => {
      const mat = gate.material as StandardMaterial | null;
      if (!mat) return;
      if (i === this.nextCheckpoint) {
        mat.diffuseColor = new Color3(0.06, 0.85, 0.55);
        mat.emissiveColor = new Color3(0.02, 0.35, 0.2);
        mat.alpha = 0.72;
      } else {
        mat.diffuseColor = new Color3(0.35, 0.38, 0.7);
        mat.emissiveColor = new Color3(0.06, 0.08, 0.2);
        mat.alpha = 0.25;
      }
    });
  }

  private distanceToTrack(x: number, z: number): number {
    let minD = Infinity;
    for (let i = 0; i < TRACK_WAYPOINTS.length; i++) {
      const a = TRACK_WAYPOINTS[i];
      const b = TRACK_WAYPOINTS[(i + 1) % TRACK_WAYPOINTS.length];
      const vx = b.x - a.x;
      const vz = b.z - a.z;
      const wx = x - a.x;
      const wz = z - a.z;
      const lenSq = vx * vx + vz * vz;
      const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
      const px = a.x + t * vx;
      const pz = a.z + t * vz;
      const d = Math.hypot(x - px, z - pz);
      if (d < minD) minD = d;
    }
    return minD;
  }

  private stepPhysics(dt: number): void {
    if (!this.carRoot) return;

    const throttle =
      this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : this.touch.throttle ?? 0;
    const brake =
      this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : this.touch.brake ?? 0;
    const steerLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
    const steerRight = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
    const steer = steerRight - steerLeft + (this.touch.steer ?? 0);
    const drifting = this.keys.has('Space');

    const maxForward = 46;
    const maxReverse = -16;
    const accel = 28;
    const brakingForce = 38;

    if (throttle > 0) {
      this.speed += accel * throttle * dt;
    }
    if (brake > 0) {
      this.speed -= brakingForce * brake * dt;
    }
    if (throttle === 0 && brake === 0) {
      this.speed *= Math.pow(0.45, dt);
    }

    // Off-track drag & barrier clamp
    const trackOffset = this.distanceToTrack(this.carPos.x, this.carPos.z);
    if (trackOffset > 8.5) {
      this.speed *= Math.pow(0.25, dt);
    }
    if (trackOffset > 13.5) {
      this.speed = -this.speed * 0.45;
      this.audio.playImpact();
    }

    this.speed = Math.max(maxReverse, Math.min(maxForward, this.speed));

    const speedRatio = Math.min(1, Math.abs(this.speed) / 14);
    const turnRate = (drifting ? 2.65 : 2.05) * speedRatio * (this.speed >= 0 ? 1 : -1);
    this.carHeading += Math.max(-1, Math.min(1, steer)) * turnRate * dt;

    this.carPos.x += Math.sin(this.carHeading) * this.speed * dt;
    this.carPos.z += Math.cos(this.carHeading) * this.speed * dt;

    this.carRoot.position.copyFrom(this.carPos);
    this.carRoot.rotation.y = this.carHeading;
    this.carRoot.rotation.z = -steer * 0.045 * speedRatio;

    for (const w of this.wheels) {
      w.rotation.x += this.speed * dt * 1.4;
    }

    // Checkpoint check
    const target = TRACK_WAYPOINTS[this.nextCheckpoint];
    const distToGate = Math.hypot(this.carPos.x - target.x, this.carPos.z - target.z);
    if (distToGate < 12.5) {
      this.audio.playCheckpoint();
      this.totalScore += 250;
      if (this.nextCheckpoint === 0) {
        const lapMs = Math.round(performance.now() - this.lapStartTime);
        if (!this.bestLapMs || lapMs < this.bestLapMs) {
          this.bestLapMs = lapMs;
        }
        this.lapStartTime = performance.now();
        this.totalScore += Math.max(500, Math.round(5000 - lapMs / 40));

        if (this.lap >= this.totalLaps) {
          this.raceFinished = true;
          this.context?.onScore?.(this.totalScore, { bestLapMs: this.bestLapMs ?? lapMs, laps: this.totalLaps });
          this.context?.onGameOver?.(this.totalScore, { bestLapMs: this.bestLapMs ?? lapMs, laps: this.totalLaps });
          this.emitHud(true);
          return;
        }
        this.lap += 1;
      }
      this.nextCheckpoint = (this.nextCheckpoint + 1) % TRACK_WAYPOINTS.length;
      this.updateCheckpointHighlights();
    }

    const now = performance.now();
    if (now - this.lastHudEmit >= 80) {
      this.lastHudEmit = now;
      this.emitHud(false);
    }
  }

  private emitHud(force: boolean): void {
    if (!this.context?.onHudUpdate) return;
    if (force || this.running) {
      this.context.onHudUpdate({
        speedKmh: Math.round(Math.abs(this.speed) * 4.2),
        lap: this.lap,
        totalLaps: this.totalLaps,
        lapTimeMs: Math.round(performance.now() - this.lapStartTime),
        bestLapMs: this.bestLapMs,
        score: this.totalScore,
        isGameOver: this.raceFinished,
        statusText: this.raceFinished ? 'RACE COMPLETE' : `CP ${this.nextCheckpoint}/${TRACK_WAYPOINTS.length}`,
      });
    }
  }

  public start(): void {
    this.running = true;
    this.paused = false;
    this.lapStartTime = performance.now();
    this.canvas?.focus();
  }

  public pause(): void {
    this.paused = true;
  }

  public resume(): void {
    this.paused = false;
    this.canvas?.focus();
  }

  public restart(): void {
    this.resetRaceState();
    this.running = true;
    this.paused = false;
    this.canvas?.focus();
  }

  public setGraphics(settings: Partial<GraphicsSettings>): void {
    this.graphicsSettings = { ...this.graphicsSettings, ...settings };
    if (this.engine && settings.hardwareScalingLevel) {
      this.engine.setHardwareScalingLevel(settings.hardwareScalingLevel);
    }
  }

  public setMuted(muted: boolean, volume = 0.7): void {
    this.audio.configure(muted, volume);
  }

  public setTouchInput(input: Partial<TouchInputState>): void {
    this.touch = { ...this.touch, ...input };
  }

  public dispose(): void {
    this.disposed = true;
    this.running = false;
    if (this.keyDownHandler) window.removeEventListener('keydown', this.keyDownHandler);
    if (this.keyUpHandler) window.removeEventListener('keyup', this.keyUpHandler);
    if (this.resizeHandler) window.removeEventListener('resize', this.resizeHandler);
    this.audio.dispose();
    this.shadowGen?.dispose();
    this.scene?.dispose();
    this.engine?.stopRenderLoop();
    this.engine?.dispose();
    this.scene = null;
    this.engine = null;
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
