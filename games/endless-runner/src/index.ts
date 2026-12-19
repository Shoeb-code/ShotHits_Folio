import {
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  FreeCamera,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  RawCubeTexture,
  Scene,
  StandardMaterial,
  TransformNode,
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
  root: TransformNode;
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

interface SkylineTower {
  mesh: Mesh;
  z: number;
  side: -1 | 1;
}

const LANE_X = [-3.2, 0, 3.2];
const BEST_SCORE_STORAGE_KEY = 'playgrid-stratos-runner-best-v1';

function createRunnerEnvCube(scene: Scene): RawCubeTexture {
  const size = 8;
  const makeFace = (top: [number, number, number], bot: [number, number, number]) => {
    const buf = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const v = y / (size - 1);
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        buf[i] = Math.round(top[0] * (1 - v) + bot[0] * v);
        buf[i + 1] = Math.round(top[1] * (1 - v) + bot[1] * v);
        buf[i + 2] = Math.round(top[2] * (1 - v) + bot[2] * v);
        buf[i + 3] = 255;
      }
    }
    return buf;
  };
  const side = makeFace([12, 24, 52], [38, 128, 198]);
  const top = makeFace([8, 18, 42], [12, 24, 52]);
  const bot = makeFace([10, 14, 24], [10, 14, 24]);
  return new RawCubeTexture(scene, [side, side, top, bot, side, side], size, undefined, undefined, false, false, undefined, null);
}

export class EndlessRunner3DGame implements GameInstance {
  public readonly id = 'stratos-runner-3d';
  private canvas: HTMLCanvasElement | null = null;
  private engine: Engine | WebGPUEngine | null = null;
  private scene: Scene | null = null;
  private context: GameContext | null = null;
  private audio = new GameAudioController();
  private perf = new PerformanceMonitor('webgl2');
  private graphicsSettings!: GraphicsSettings;

  private envTex: RawCubeTexture | null = null;
  private runnerRoot: TransformNode | null = null;
  private bodyPivot: TransformNode | null = null;
  private leftArmPivot: TransformNode | null = null;
  private rightArmPivot: TransformNode | null = null;
  private leftLegPivot: TransformNode | null = null;
  private rightLegPivot: TransformNode | null = null;

  private trackStrips: TransformNode[] = [];
  private skylineTowers: SkylineTower[] = [];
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
  private runnerY = 0.0;
  private vy = 0;
  private isGrounded = true;
  private slideTimer = 0;
  private stridePhase = 0;
  private forwardSpeed = 26;
  private distance = 0;
  private coinCount = 0;
  private bestScore = 0;
  private spawnTimer = 0;
  private lastHudEmit = 0;

  private obstacleMat!: PBRMaterial;
  private hazardMat!: StandardMaterial;
  private frameMat!: PBRMaterial;
  private overheadMat!: StandardMaterial;
  private coinMat!: PBRMaterial;

  public async init(context: GameContext): Promise<void> {
    this.disposed = false;
    this.context = context;
    this.graphicsSettings = context.graphics;
    this.audio.configure(context.muted, context.volume);
    this.loadBestScore();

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
      const dtSec = Math.min(0.05, Math.max(0.0005, dtMs / 1000));
      if (this.running && !this.paused && !this.gameOver) {
        this.stepSimulation(dtSec);
      } else if (!this.running && !this.gameOver) {
        this.animateIdle(dtSec);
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

  private loadBestScore(): void {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(BEST_SCORE_STORAGE_KEY) : null;
      const parsed = raw ? Number(raw) : 0;
      this.bestScore = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      this.bestScore = 0;
    }
  }

  private saveBestScore(score: number): void {
    if (score <= this.bestScore) return;
    this.bestScore = score;
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(score));
      }
    } catch {
      // Ignore storage quota issues
    }
  }

  private buildScene(): void {
    if (!this.engine) return;
    const scene = new Scene(this.engine);
    scene.clearColor = new Color4(0.025, 0.045, 0.095, 1);
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogColor = new Color3(0.035, 0.065, 0.13);
    scene.fogDensity = 0.0082;
    this.envTex = createRunnerEnvCube(scene);
    scene.environmentTexture = this.envTex;
    this.scene = scene;

    const hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);
    hemi.intensity = 0.85;
    hemi.diffuse = new Color3(0.82, 0.92, 1.0);
    hemi.groundColor = new Color3(0.08, 0.14, 0.24);

    const dir = new DirectionalLight('dir', new Vector3(-0.35, -1, 0.45), scene);
    dir.intensity = 1.45;
    dir.diffuse = new Color3(0.92, 0.97, 1.0);

    const cam = new FreeCamera('runnerCam', new Vector3(0, 4.1, -8.2), scene);
    cam.fov = 0.86;
    cam.setTarget(new Vector3(0, 1.45, 12));
    scene.activeCamera = cam;

    // Materials
    const deckMat = new PBRMaterial('deckMat', scene);
    deckMat.albedoColor = new Color3(0.09, 0.13, 0.2);
    deckMat.metallic = 0.55;
    deckMat.roughness = 0.34;

    const sideRailMat = new PBRMaterial('sideRailMat', scene);
    sideRailMat.albedoColor = new Color3(0.24, 0.34, 0.48);
    sideRailMat.metallic = 0.8;
    sideRailMat.roughness = 0.25;

    const cyanGlowMat = new StandardMaterial('cyanGlowMat', scene);
    cyanGlowMat.diffuseColor = new Color3(0.22, 0.78, 0.98);
    cyanGlowMat.emissiveColor = new Color3(0.14, 0.56, 0.82);

    // 10 Looping Elevated Skyway Modules with Overhead Arches
    this.trackStrips = [];
    for (let i = 0; i < 10; i++) {
      const stripRoot = new TransformNode(`stripRoot-${i}`, scene);
      stripRoot.position.set(0, 0, i * 18);

      const deck = MeshBuilder.CreateBox(`strip-${i}`, { width: 10.8, height: 0.42, depth: 18 }, scene);
      deck.parent = stripRoot;
      deck.position.y = -0.21;
      deck.material = deckMat;

      for (const lx of [-1.6, 1.6]) {
        const line = MeshBuilder.CreateBox(`line-${i}-${lx}`, { width: 0.1, height: 0.03, depth: 13.5 }, scene);
        line.parent = stripRoot;
        line.position.set(lx, 0.02, 0);
        line.material = cyanGlowMat;
      }

      for (const sx of [-5.25, 5.25]) {
        const rail = MeshBuilder.CreateBox(`rail-${i}-${sx}`, { width: 0.36, height: 0.55, depth: 18 }, scene);
        rail.parent = stripRoot;
        rail.position.set(sx, 0.22, 0);
        rail.material = sideRailMat;

        const stripLight = MeshBuilder.CreateBox(`sl-${i}-${sx}`, { width: 0.08, height: 0.12, depth: 16 }, scene);
        stripLight.parent = stripRoot;
        stripLight.position.set(sx * 0.96, 0.42, 0);
        stripLight.material = cyanGlowMat;
      }

      // Alternating futuristic overhead skyway portal arches for strong speed parallax
      if (i % 2 === 0) {
        for (const sx of [-5.35, 5.35]) {
          const pillar = MeshBuilder.CreateBox(`archP-${i}-${sx}`, { width: 0.42, height: 7.4, depth: 0.6 }, scene);
          pillar.parent = stripRoot;
          pillar.position.set(sx, 3.6, 0);
          pillar.material = sideRailMat;
        }
        const archTop = MeshBuilder.CreateBox(`archT-${i}`, { width: 11.4, height: 0.45, depth: 0.65 }, scene);
        archTop.parent = stripRoot;
        archTop.position.set(0, 7.25, 0);
        archTop.material = sideRailMat;

        const archAccent = MeshBuilder.CreateBox(`archA-${i}`, { width: 9.6, height: 0.1, depth: 0.2 }, scene);
        archAccent.parent = stripRoot;
        archAccent.position.set(0, 7.0, 0);
        archAccent.material = cyanGlowMat;
      }

      this.trackStrips.push(stripRoot);
    }

    // Flanking Sci-Fi City Skyline Towers & Floating Platforms
    const towerMat = new PBRMaterial('towerMat', scene);
    towerMat.albedoColor = new Color3(0.06, 0.1, 0.18);
    towerMat.metallic = 0.65;
    towerMat.roughness = 0.35;

    const towerWinMat = new StandardMaterial('towerWinMat', scene);
    towerWinMat.diffuseColor = new Color3(0.2, 0.65, 0.92);
    towerWinMat.emissiveColor = new Color3(0.08, 0.35, 0.56);

    this.skylineTowers = [];
    for (let i = 0; i < 24; i++) {
      const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
      const h = 24 + (i % 5) * 14;
      const w = 7 + (i % 3) * 3.5;
      const d = 8 + (i % 4) * 2.5;
      const z = (Math.floor(i / 2) * 16) % 192;
      const distX = 16 + (i % 4) * 9.5;

      const tower = MeshBuilder.CreateBox(`tower-${i}`, { width: w, height: h, depth: d }, scene);
      tower.position.set(side * distX, h * 0.5 - 26, z);
      tower.material = towerMat;

      const beacon = MeshBuilder.CreateBox(`beacon-${i}`, { width: w * 0.72, height: 0.4, depth: 0.4 }, scene);
      beacon.parent = tower;
      beacon.position.set(0, h * 0.35, -d * 0.51);
      beacon.material = towerWinMat;

      this.skylineTowers.push({ mesh: tower, z, side });
    }

    // Obstacle Materials
    this.obstacleMat = new PBRMaterial('obsMat', scene);
    this.obstacleMat.albedoColor = new Color3(0.14, 0.19, 0.28);
    this.obstacleMat.metallic = 0.78;
    this.obstacleMat.roughness = 0.28;

    this.frameMat = new PBRMaterial('obsFrameMat', scene);
    this.frameMat.albedoColor = new Color3(0.32, 0.39, 0.5);
    this.frameMat.metallic = 0.85;
    this.frameMat.roughness = 0.22;

    this.hazardMat = new StandardMaterial('hazardMat', scene);
    this.hazardMat.diffuseColor = new Color3(0.95, 0.26, 0.32);
    this.hazardMat.emissiveColor = new Color3(0.55, 0.1, 0.12);

    this.overheadMat = new StandardMaterial('overMat', scene);
    this.overheadMat.diffuseColor = new Color3(0.22, 0.82, 0.98);
    this.overheadMat.emissiveColor = new Color3(0.18, 0.62, 0.9);

    this.coinMat = new PBRMaterial('coinMat', scene);
    this.coinMat.albedoColor = new Color3(0.3, 0.86, 1.0);
    this.coinMat.emissiveColor = new Color3(0.16, 0.58, 0.85);
    this.coinMat.metallic = 0.6;
    this.coinMat.roughness = 0.18;

    this.buildArticulatedRunner(scene);
  }

  private buildArticulatedRunner(scene: Scene): void {
    const suitMat = new PBRMaterial('runnerSuitMat', scene);
    suitMat.albedoColor = new Color3(0.1, 0.16, 0.24);
    suitMat.metallic = 0.45;
    suitMat.roughness = 0.42;

    const armorMat = new PBRMaterial('runnerArmorMat', scene);
    armorMat.albedoColor = new Color3(0.02, 0.52, 0.78);
    armorMat.metallic = 0.72;
    armorMat.roughness = 0.22;
    armorMat.clearCoat.isEnabled = true;

    const visorMat = new StandardMaterial('runnerVisorMat', scene);
    visorMat.diffuseColor = new Color3(0.75, 0.95, 1.0);
    visorMat.emissiveColor = new Color3(0.35, 0.82, 1.0);

    const root = new TransformNode('runnerRoot', scene);
    const pivot = new TransformNode('bodyPivot', scene);
    pivot.parent = root;
    pivot.position.set(0, 1.02, 0);

    // Sculpted Torso + Chest Armor Plate + Jetpack
    const torso = MeshBuilder.CreateBox('runnerTorso', { width: 0.56, height: 0.64, depth: 0.34 }, scene);
    torso.parent = pivot;
    torso.position.set(0, 0.26, 0);
    torso.material = suitMat;

    const chest = MeshBuilder.CreateBox('runnerChest', { width: 0.6, height: 0.34, depth: 0.38 }, scene);
    chest.parent = pivot;
    chest.position.set(0, 0.38, 0.02);
    chest.material = armorMat;

    const pack = MeshBuilder.CreateBox('runnerPack', { width: 0.4, height: 0.44, depth: 0.18 }, scene);
    pack.parent = pivot;
    pack.position.set(0, 0.32, -0.24);
    pack.material = armorMat;

    const thruster = MeshBuilder.CreateCylinder('runnerThruster', { diameter: 0.14, height: 0.2, tessellation: 10 }, scene);
    thruster.parent = pack;
    thruster.position.set(0, -0.2, 0);
    thruster.material = visorMat;

    // Helmet + Curved Visor
    const head = MeshBuilder.CreateSphere('runnerHead', { diameter: 0.42, segments: 12 }, scene);
    head.parent = pivot;
    head.position.set(0, 0.84, 0.02);
    head.material = armorMat;

    const visor = MeshBuilder.CreateBox('runnerVisor', { width: 0.34, height: 0.14, depth: 0.14 }, scene);
    visor.parent = head;
    visor.position.set(0, 0.02, 0.17);
    visor.material = visorMat;

    // Pivoting Arms
    const buildArm = (side: -1 | 1) => {
      const armPivot = new TransformNode(`armPivot-${side}`, scene);
      armPivot.parent = pivot;
      armPivot.position.set(side * 0.38, 0.5, 0);

      const upper = MeshBuilder.CreateCylinder(`upperArm-${side}`, { diameter: 0.14, height: 0.48, tessellation: 8 }, scene);
      upper.parent = armPivot;
      upper.position.set(0, -0.22, 0);
      upper.material = suitMat;

      const bracer = MeshBuilder.CreateCylinder(`bracer-${side}`, { diameter: 0.16, height: 0.24, tessellation: 8 }, scene);
      bracer.parent = armPivot;
      bracer.position.set(0, -0.44, 0.06);
      bracer.rotation.x = -0.35;
      bracer.material = armorMat;
      return armPivot;
    };

    // Pivoting Legs + Cyber Boots
    const buildLeg = (side: -1 | 1) => {
      const legPivot = new TransformNode(`legPivot-${side}`, scene);
      legPivot.parent = pivot;
      legPivot.position.set(side * 0.16, -0.06, 0);

      const thigh = MeshBuilder.CreateCylinder(`thigh-${side}`, { diameter: 0.19, height: 0.48, tessellation: 8 }, scene);
      thigh.parent = legPivot;
      thigh.position.set(0, -0.24, 0);
      thigh.material = suitMat;

      const shin = MeshBuilder.CreateCylinder(`shin-${side}`, { diameter: 0.16, height: 0.44, tessellation: 8 }, scene);
      shin.parent = legPivot;
      shin.position.set(0, -0.66, -0.03);
      shin.material = armorMat;

      const boot = MeshBuilder.CreateBox(`boot-${side}`, { width: 0.19, height: 0.12, depth: 0.32 }, scene);
      boot.parent = legPivot;
      boot.position.set(0, -0.9, 0.06);
      boot.material = visorMat;
      return legPivot;
    };

    this.leftArmPivot = buildArm(-1);
    this.rightArmPivot = buildArm(1);
    this.leftLegPivot = buildLeg(-1);
    this.rightLegPivot = buildLeg(1);
    this.runnerRoot = root;
    this.bodyPivot = pivot;
  }

  private animateIdle(dt: number): void {
    this.stridePhase += dt * 4.2;
    if (!this.bodyPivot || !this.leftArmPivot || !this.rightArmPivot || !this.leftLegPivot || !this.rightLegPivot) return;
    this.bodyPivot.position.y = 1.02 + Math.sin(this.stridePhase) * 0.03;
    this.bodyPivot.rotation.x = 0.08;
    this.leftArmPivot.rotation.x = Math.sin(this.stridePhase * 0.5) * 0.12;
    this.rightArmPivot.rotation.x = -Math.sin(this.stridePhase * 0.5) * 0.12;
    this.leftLegPivot.rotation.x = 0;
    this.rightLegPivot.rotation.x = 0;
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
    this.vy = 14.5;
    this.isGrounded = false;
    this.slideTimer = 0;
    this.audio.playTone(460, 0.09, 'triangle', 0.14);
  }

  private triggerSlide(): void {
    if (!this.isGrounded) {
      this.vy = -22;
    }
    this.slideTimer = 0.65;
  }

  private clearEntities(): void {
    for (const o of this.obstacles) o.root.dispose(false, true);
    for (const c of this.coins) c.mesh.dispose();
    this.obstacles = [];
    this.coins = [];
  }

  private resetRun(): void {
    this.clearEntities();
    this.currentLane = 1;
    this.runnerX = 0;
    this.runnerY = 0;
    this.vy = 0;
    this.isGrounded = true;
    this.slideTimer = 0;
    this.stridePhase = 0;
    this.forwardSpeed = 26;
    this.distance = 0;
    this.coinCount = 0;
    this.spawnTimer = 0.55;
    this.gameOver = false;
    if (this.runnerRoot && this.bodyPivot) {
      this.runnerRoot.position.set(0, 0, 0);
      this.runnerRoot.rotation.z = 0;
      this.bodyPivot.position.set(0, 1.02, 0);
      this.bodyPivot.rotation.x = 0.18;
    }
    this.emitHud(true);
  }

  private spawnWave(): void {
    if (!this.scene) return;
    const zPos = 148;
    const lane = Math.floor(Math.random() * 3);
    const roll = Math.random();
    const kind: ObstacleEntity['kind'] = roll < 0.38 ? 'low' : roll < 0.7 ? 'tall' : 'overhead';

    const obsRoot = new TransformNode(`obs-${Date.now()}-${Math.random()}`, this.scene);
    obsRoot.position.set(LANE_X[lane], 0, zPos);

    if (kind === 'low') {
      const base = MeshBuilder.CreateBox('lowBase', { width: 2.5, height: 0.72, depth: 0.75 }, this.scene);
      base.parent = obsRoot;
      base.position.y = 0.36;
      base.material = this.obstacleMat;

      const bar = MeshBuilder.CreateBox('lowBar', { width: 2.6, height: 0.24, depth: 0.85 }, this.scene);
      bar.parent = obsRoot;
      bar.position.y = 0.96;
      bar.material = this.hazardMat;
    } else if (kind === 'tall') {
      const pylon = MeshBuilder.CreateBox('tallPylon', { width: 2.25, height: 3.3, depth: 1.15 }, this.scene);
      pylon.parent = obsRoot;
      pylon.position.y = 1.65;
      pylon.material = this.obstacleMat;

      const strip = MeshBuilder.CreateBox('tallStrip', { width: 2.32, height: 0.28, depth: 1.2 }, this.scene);
      strip.parent = obsRoot;
      strip.position.y = 1.5;
      strip.material = this.hazardMat;
    } else {
      // Twin grounded stanchions + suspended cyan beam gate -> clear slide opening below!
      for (const sx of [-1.25, 1.25]) {
        const stanchion = MeshBuilder.CreateBox(`ohPost-${sx}`, { width: 0.26, height: 3.0, depth: 0.48 }, this.scene);
        stanchion.parent = obsRoot;
        stanchion.position.set(sx, 1.5, 0);
        stanchion.material = this.frameMat;
      }
      const beam = MeshBuilder.CreateBox('ohBeam', { width: 2.75, height: 1.05, depth: 0.7 }, this.scene);
      beam.parent = obsRoot;
      beam.position.y = 2.05;
      beam.material = this.overheadMat;
    }

    this.obstacles.push({ root: obsRoot, lane, z: zPos, kind });

    // Collectible Energy Cores on guaranteed safe adjacent lane
    const coinLane = (lane + 1 + Math.floor(Math.random() * 2)) % 3;
    for (let i = 0; i < 3; i++) {
      const cz = zPos + i * 3.8;
      const coin = MeshBuilder.CreatePolyhedron(`core-${Date.now()}-${i}`, { type: 1, size: 0.42 }, this.scene);
      coin.position.set(LANE_X[coinLane], 1.15, cz);
      coin.material = this.coinMat;
      this.coins.push({ mesh: coin, lane: coinLane, z: cz, collected: false });
    }
  }

  private stepSimulation(dt: number): void {
    if (!this.runnerRoot || !this.bodyPivot) return;

    this.forwardSpeed = Math.min(58, this.forwardSpeed + dt * 0.55);
    this.distance += this.forwardSpeed * dt;

    // Move track skyway modules
    for (const strip of this.trackStrips) {
      strip.position.z -= this.forwardSpeed * dt;
      if (strip.position.z < -20) {
        strip.position.z += 180;
      }
    }

    // Move flanking sci-fi skyline towers (parallax speed)
    for (const t of this.skylineTowers) {
      t.z -= this.forwardSpeed * dt * 0.85;
      if (t.z < -24) t.z += 192;
      t.mesh.position.z = t.z;
    }

    // Lane lateral interpolation + banking lean
    const targetX = LANE_X[this.currentLane];
    const diffX = targetX - this.runnerX;
    this.runnerX += diffX * Math.min(1, dt * 15);
    this.runnerRoot.position.x = this.runnerX;
    this.runnerRoot.rotation.z = -diffX * 0.085;

    // Jump & gravity
    if (!this.isGrounded) {
      this.vy -= 36 * dt;
      this.runnerY += this.vy * dt;
      if (this.runnerY <= 0) {
        this.runnerY = 0;
        this.vy = 0;
        this.isGrounded = true;
      }
    }
    this.runnerRoot.position.y = this.runnerY;

    // Procedural Character Animation (Run / Jump / Slide)
    const sliding = this.slideTimer > 0;
    if (sliding) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
      this.bodyPivot.position.y += (0.48 - this.bodyPivot.position.y) * Math.min(1, dt * 18);
      this.bodyPivot.rotation.x += (-1.05 - this.bodyPivot.rotation.x) * Math.min(1, dt * 18);
      if (this.leftLegPivot) this.leftLegPivot.rotation.x = 0.25;
      if (this.rightLegPivot) this.rightLegPivot.rotation.x = -0.15;
      if (this.leftArmPivot) this.leftArmPivot.rotation.x = -0.6;
      if (this.rightArmPivot) this.rightArmPivot.rotation.x = -0.6;
    } else if (!this.isGrounded) {
      this.bodyPivot.position.y += (1.06 - this.bodyPivot.position.y) * Math.min(1, dt * 12);
      this.bodyPivot.rotation.x += (0.28 - this.bodyPivot.rotation.x) * Math.min(1, dt * 12);
      if (this.leftLegPivot) this.leftLegPivot.rotation.x = -0.65;
      if (this.rightLegPivot) this.rightLegPivot.rotation.x = 0.45;
      if (this.leftArmPivot) this.leftArmPivot.rotation.x = -0.8;
      if (this.rightArmPivot) this.rightArmPivot.rotation.x = 0.6;
    } else {
      this.stridePhase += dt * (this.forwardSpeed * 0.42);
      const bob = Math.abs(Math.sin(this.stridePhase)) * 0.1;
      const swing = Math.sin(this.stridePhase) * 0.72;
      this.bodyPivot.position.y += (1.02 + bob - this.bodyPivot.position.y) * Math.min(1, dt * 18);
      this.bodyPivot.rotation.x += (0.22 - this.bodyPivot.rotation.x) * Math.min(1, dt * 12);
      if (this.leftLegPivot) this.leftLegPivot.rotation.x = swing;
      if (this.rightLegPivot) this.rightLegPivot.rotation.x = -swing;
      if (this.leftArmPivot) this.leftArmPivot.rotation.x = -swing * 0.85;
      if (this.rightArmPivot) this.rightArmPivot.rotation.x = swing * 0.85;
    }

    // Spawner
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnWave();
      this.spawnTimer = Math.max(0.46, 1.32 - (this.forwardSpeed - 26) * 0.025);
    }

    // Update obstacles and check collisions
    const nextObs: ObstacleEntity[] = [];
    for (const obs of this.obstacles) {
      obs.z -= this.forwardSpeed * dt;
      obs.root.position.z = obs.z;

      if (Math.abs(obs.z) < 0.95 && Math.abs(this.runnerX - LANE_X[obs.lane]) < 1.15) {
        const hitLow = obs.kind === 'low' && this.runnerY < 0.98;
        const hitTall = obs.kind === 'tall';
        const hitOverhead = obs.kind === 'overhead' && !sliding;
        if (hitLow || hitTall || hitOverhead) {
          this.handleCrash();
          return;
        }
      }

      if (obs.z > -14) {
        nextObs.push(obs);
      } else {
        obs.root.dispose(false, true);
      }
    }
    this.obstacles = nextObs;

    // Update energy cores
    const nextCoins: CoinEntity[] = [];
    for (const coin of this.coins) {
      coin.z -= this.forwardSpeed * dt;
      coin.mesh.position.z = coin.z;
      coin.mesh.rotation.y += dt * 3.8;
      coin.mesh.rotation.x += dt * 1.4;

      if (
        !coin.collected &&
        Math.abs(coin.z) < 1.25 &&
        Math.abs(this.runnerX - LANE_X[coin.lane]) < 1.35 &&
        this.runnerY < 2.15
      ) {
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
    this.saveBestScore(totalScore);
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
        speedKmh: Math.round(this.forwardSpeed * 3.6),
        isGameOver: this.gameOver,
        statusText: this.gameOver
          ? `RUN ENDED · BEST ${Math.max(score, this.bestScore)}`
          : `${Math.round(this.distance)}m`,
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
    if (this.scene) this.scene.environmentTexture = null;
    this.envTex?.dispose();
    this.envTex = null;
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
