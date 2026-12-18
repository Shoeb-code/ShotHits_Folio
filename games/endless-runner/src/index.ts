import {
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  FreeCamera,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  Scene,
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

interface ObstacleEntity {
  mesh: Mesh;
  lane: number;
  z: number;
  kind: 'low' | 'tall' | 'overhead';
}

interface CoinEntity {
  mesh: Mesh;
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
  private context: GameContext | null = null;
  private audio = new GameAudioController();
  private perf = new PerformanceMonitor('webgl2');
  private graphicsSettings!: GraphicsSettings;

  private runnerRoot: Mesh | null = null;
  private runnerBody: Mesh | null = null;
  private trackStrips: Mesh[] = [];
  private obstacles: ObstacleEntity[] = [];
  private coins: CoinEntity[] = [];

  private keyDownHandler: ((e: KeyboardEvent) => void) | null = null;
  private resizeHandler: (() => void) | null = null;

  private running = false;
  private paused = false;
  private disposed = false;
  private gameOver = false;

  private currentLane = 1; // 0, 1, 2
  private runnerX = 0;
  private runnerY = 0.85;
  private vy = 0;
  private isGrounded = true;
  private slideTimer = 0;
  private forwardSpeed = 24;
  private distance = 0;
  private coinCount = 0;
  private spawnTimer = 0;
  private lastHudEmit = 0;

  private obstacleMat!: StandardMaterial;
  private overheadMat!: StandardMaterial;
  private coinMat!: StandardMaterial;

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
        powerPreference: 'high-performance',
      });
    }

    this.perf = new PerformanceMonitor(useWebGPU ? 'webgpu' : 'webgl2', context.graphics.hardwareScalingLevel);
    this.engine.setHardwareScalingLevel(context.graphics.hardwareScalingLevel);

    this.buildScene();
    this.bindInputs();
    this.resetRun();

    this.engine.runRenderLoop(() => {
      if (this.disposed || !this.scene || !this.engine) return;
      const dtMs = this.engine.getDeltaTime();
      if (this.running && !this.paused && !this.gameOver) {
        this.stepSimulation(Math.min(0.05, dtMs / 1000));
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
    scene.clearColor = new Color4(0.03, 0.04, 0.08, 1);
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogColor = new Color3(0.04, 0.06, 0.12);
    scene.fogDensity = 0.012;
    this.scene = scene;

    const hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);
    hemi.intensity = 0.75;

    const dir = new DirectionalLight('dir', new Vector3(-0.3, -1, 0.5), scene);
    dir.intensity = 1.0;

    const cam = new FreeCamera('runnerCam', new Vector3(0, 4.4, -8.8), scene);
    cam.setTarget(new Vector3(0, 1.5, 10));
    scene.activeCamera = cam;

    // Skyway base & lane lines
    const deckMat = new StandardMaterial('deckMat', scene);
    deckMat.diffuseColor = new Color3(0.11, 0.14, 0.22);

    const railMat = new StandardMaterial('railMat', scene);
    railMat.diffuseColor = new Color3(0.28, 0.34, 0.85);
    railMat.emissiveColor = new Color3(0.1, 0.14, 0.4);

    this.trackStrips = [];
    for (let i = 0; i < 10; i++) {
      const strip = MeshBuilder.CreateBox(`strip-${i}`, { width: 10.6, height: 0.3, depth: 18 }, scene);
      strip.position = new Vector3(0, -0.15, i * 18);
      strip.material = deckMat;
      for (const lx of [-1.6, 1.6]) {
        const line = MeshBuilder.CreateBox(`line-${i}-${lx}`, { width: 0.12, height: 0.04, depth: 14 }, scene);
        line.parent = strip;
        line.position = new Vector3(lx, 0.16, 0);
        line.material = railMat;
      }
      this.trackStrips.push(strip);
    }

    this.obstacleMat = new StandardMaterial('obsMat', scene);
    this.obstacleMat.diffuseColor = new Color3(0.92, 0.24, 0.32);
    this.obstacleMat.emissiveColor = new Color3(0.32, 0.06, 0.08);

    this.overheadMat = new StandardMaterial('overMat', scene);
    this.overheadMat.diffuseColor = new Color3(0.95, 0.58, 0.12);
    this.overheadMat.emissiveColor = new Color3(0.35, 0.16, 0.02);

    this.coinMat = new StandardMaterial('coinMat', scene);
    this.coinMat.diffuseColor = new Color3(0.98, 0.8, 0.2);
    this.coinMat.emissiveColor = new Color3(0.45, 0.32, 0.04);

    // Original hovering cyber-atlas runner character
    const root = new Mesh('runnerRoot', scene);
    const bodyMat = new StandardMaterial('runnerBodyMat', scene);
    bodyMat.diffuseColor = new Color3(0.22, 0.78, 0.96);
    bodyMat.emissiveColor = new Color3(0.06, 0.22, 0.35);

    const body = MeshBuilder.CreateBox('runnerBody', { width: 1.0, height: 1.65, depth: 0.9 }, scene);
    body.parent = root;
    body.material = bodyMat;

    const visorMat = new StandardMaterial('visorMat', scene);
    visorMat.diffuseColor = new Color3(0.95, 0.98, 1);
    visorMat.emissiveColor = new Color3(0.4, 0.65, 0.95);
    const visor = MeshBuilder.CreateBox('visor', { width: 0.76, height: 0.28, depth: 0.2 }, scene);
    visor.parent = body;
    visor.position = new Vector3(0, 0.45, 0.42);
    visor.material = visorMat;

    this.runnerRoot = root;
    this.runnerBody = body;
  }

  private bindInputs(): void {
    this.keyDownHandler = (e: KeyboardEvent) => {
      if (!this.running || this.paused) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        this.shiftLane(-1);
      } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        this.shiftLane(1);
      } else if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'Space') {
        this.triggerJump();
      } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
        this.triggerSlide();
      }
    };
    this.resizeHandler = () => {
      this.engine?.resize();
    };
    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('resize', this.resizeHandler);
  }

  private shiftLane(delta: -1 | 1): void {
    this.currentLane = Math.max(0, Math.min(2, this.currentLane + delta));
  }

  private triggerJump(): void {
    if (!this.isGrounded) return;
    this.vy = 13.5;
    this.isGrounded = false;
    this.slideTimer = 0;
    this.audio.playTone(440, 0.09, 'triangle', 0.14);
  }

  private triggerSlide(): void {
    if (!this.isGrounded) {
      this.vy = -18;
    }
    this.slideTimer = 0.65;
  }

  private clearEntities(): void {
    for (const o of this.obstacles) o.mesh.dispose();
    for (const c of this.coins) c.mesh.dispose();
    this.obstacles = [];
    this.coins = [];
  }

  private resetRun(): void {
    this.clearEntities();
    this.currentLane = 1;
    this.runnerX = 0;
    this.runnerY = 0.85;
    this.vy = 0;
    this.isGrounded = true;
    this.slideTimer = 0;
    this.forwardSpeed = 24;
    this.distance = 0;
    this.coinCount = 0;
    this.spawnTimer = 0.6;
    this.gameOver = false;
    if (this.runnerRoot && this.runnerBody) {
      this.runnerRoot.position = new Vector3(0, 0.85, 0);
      this.runnerRoot.rotation.z = 0;
      this.runnerBody.scaling.y = 1;
    }
    this.emitHud(true);
  }

  private spawnWave(): void {
    if (!this.scene) return;
    const zPos = 135;
    const lane = Math.floor(Math.random() * 3);
    const roll = Math.random();
    const kind: ObstacleEntity['kind'] = roll < 0.4 ? 'low' : roll < 0.72 ? 'tall' : 'overhead';

    let mesh: Mesh;
    if (kind === 'low') {
      mesh = MeshBuilder.CreateBox(`obs-${Date.now()}-${Math.random()}`, { width: 2.3, height: 1.2, depth: 1.2 }, this.scene);
      mesh.position = new Vector3(LANE_X[lane], 0.6, zPos);
      mesh.material = this.obstacleMat;
    } else if (kind === 'tall') {
      mesh = MeshBuilder.CreateBox(`obs-${Date.now()}-${Math.random()}`, { width: 2.1, height: 3.1, depth: 1.3 }, this.scene);
      mesh.position = new Vector3(LANE_X[lane], 1.55, zPos);
      mesh.material = this.obstacleMat;
    } else {
      mesh = MeshBuilder.CreateBox(`obs-${Date.now()}-${Math.random()}`, { width: 2.5, height: 1.3, depth: 1.2 }, this.scene);
      mesh.position = new Vector3(LANE_X[lane], 2.05, zPos);
      mesh.material = this.overheadMat;
    }
    this.obstacles.push({ mesh, lane, z: zPos, kind });

    // Spawn collectible coins on a safe adjacent lane
    const coinLane = (lane + 1 + Math.floor(Math.random() * 2)) % 3;
    for (let i = 0; i < 3; i++) {
      const cz = zPos + i * 3.5;
      const coin = MeshBuilder.CreateCylinder(`coin-${Date.now()}-${i}`, { diameter: 0.9, height: 0.2, tessellation: 14 }, this.scene);
      coin.rotation.x = Math.PI / 2;
      coin.position = new Vector3(LANE_X[coinLane], 1.15, cz);
      coin.material = this.coinMat;
      this.coins.push({ mesh: coin, lane: coinLane, z: cz, collected: false });
    }
  }

  private stepSimulation(dt: number): void {
    if (!this.runnerRoot || !this.runnerBody) return;

    this.forwardSpeed = Math.min(54, this.forwardSpeed + dt * 0.48);
    this.distance += this.forwardSpeed * dt;

    // Move track strips
    for (const strip of this.trackStrips) {
      strip.position.z -= this.forwardSpeed * dt;
      if (strip.position.z < -20) {
        strip.position.z += 180;
      }
    }

    // Lane lateral interpolation
    const targetX = LANE_X[this.currentLane];
    const diffX = targetX - this.runnerX;
    this.runnerX += diffX * Math.min(1, dt * 14);
    this.runnerRoot.rotation.z = -diffX * 0.08;

    // Jump & gravity
    if (!this.isGrounded) {
      this.vy -= 34 * dt;
      this.runnerY += this.vy * dt;
      if (this.runnerY <= 0.85) {
        this.runnerY = 0.85;
        this.vy = 0;
        this.isGrounded = true;
      }
    }

    // Slide state
    const sliding = this.slideTimer > 0;
    if (sliding) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
      this.runnerBody.scaling.y = 0.48;
      this.runnerRoot.position.y = this.runnerY - 0.35;
    } else {
      this.runnerBody.scaling.y = 1.0;
      this.runnerRoot.position.y = this.runnerY;
    }
    this.runnerRoot.position.x = this.runnerX;

    // Spawner
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnWave();
      this.spawnTimer = Math.max(0.48, 1.35 - (this.forwardSpeed - 24) * 0.025);
    }

    // Update obstacles and check collisions
    const nextObs: ObstacleEntity[] = [];
    for (const obs of this.obstacles) {
      obs.z -= this.forwardSpeed * dt;
      obs.mesh.position.z = obs.z;

      if (Math.abs(obs.z) < 1.05 && Math.abs(this.runnerX - LANE_X[obs.lane]) < 1.15) {
        const hitLow = obs.kind === 'low' && this.runnerY < 1.75;
        const hitTall = obs.kind === 'tall';
        const hitOverhead = obs.kind === 'overhead' && !sliding;
        if (hitLow || hitTall || hitOverhead) {
          this.handleCrash();
          return;
        }
      }

      if (obs.z > -12) {
        nextObs.push(obs);
      } else {
        obs.mesh.dispose();
      }
    }
    this.obstacles = nextObs;

    // Update coins
    const nextCoins: CoinEntity[] = [];
    for (const coin of this.coins) {
      coin.z -= this.forwardSpeed * dt;
      coin.mesh.position.z = coin.z;
      coin.mesh.rotation.y += dt * 4;

      if (!coin.collected && Math.abs(coin.z) < 1.2 && Math.abs(this.runnerX - LANE_X[coin.lane]) < 1.3 && this.runnerY < 2.2) {
        coin.collected = true;
        this.coinCount += 1;
        this.audio.playPickup();
        coin.mesh.dispose();
        continue;
      }

      if (coin.z > -10 && !coin.collected) {
        nextCoins.push(coin);
      } else {
        coin.mesh.dispose();
      }
    }
    this.coins = nextCoins;

    const now = performance.now();
    if (now - this.lastHudEmit >= 80) {
      this.lastHudEmit = now;
      this.emitHud(false);
    }
  }

  private handleCrash(): void {
    this.gameOver = true;
    this.audio.playImpact();
    const totalScore = Math.round(this.distance) + this.coinCount * 50;
    this.emitHud(true);
    this.context?.onScore?.(totalScore, { coins: this.coinCount, distance: Math.round(this.distance) });
    this.context?.onGameOver?.(totalScore, { coins: this.coinCount, distance: Math.round(this.distance) });
  }

  private emitHud(force: boolean): void {
    if (!this.context?.onHudUpdate) return;
    if (force || this.running) {
      const score = Math.round(this.distance) + this.coinCount * 50;
      this.context.onHudUpdate({
        score,
        coins: this.coinCount,
        speedKmh: Math.round(this.forwardSpeed * 3.2),
        isGameOver: this.gameOver,
        statusText: this.gameOver ? 'RUN ENDED' : `${Math.round(this.distance)}m`,
      });
    }
  }

  public start(): void {
    this.running = true;
    this.paused = false;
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
    this.resetRun();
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
    if (input.laneDelta === -1 || input.laneDelta === 1) {
      this.shiftLane(input.laneDelta);
    }
    if (input.jump) this.triggerJump();
    if (input.slide) this.triggerSlide();
  }

  public dispose(): void {
    this.disposed = true;
    this.running = false;
    if (this.keyDownHandler) window.removeEventListener('keydown', this.keyDownHandler);
    if (this.resizeHandler) window.removeEventListener('resize', this.resizeHandler);
    this.clearEntities();
    this.audio.dispose();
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

export function createEndlessRunnerGame(): GameInstance {
  return new EndlessRunner3DGame();
}
