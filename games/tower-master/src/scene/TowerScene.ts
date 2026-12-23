import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { GraphicsSettings } from '@playgrid/game-sdk';
import { BLOCK_HEIGHT, INITIAL_BLOCK_SIZE, TowerSimulation } from '../engine/TowerSimulation.js';
import type {
  FallingDebrisState,
  TowerBlockState,
  TowerPlacementResult,
} from '../types.js';

interface PlacedMeshRecord {
  id: number;
  mesh: THREE.Mesh;
  settleTimer: number;
}

interface DebrisMeshRecord {
  id: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  maxScale: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
}

interface CloudCluster {
  group: THREE.Group;
  baseY: number;
  speed: number;
  driftRange: number;
  baseX: number;
  phase: number;
}

function getArchitecturalColor(colorIndex: number, target = new THREE.Color()): THREE.Color {
  // Refined curated arcade palette shifting smoothly up the tower without harsh neon
  const hue = ((0.06 + colorIndex * 0.032) % 1 + 1) % 1;
  const sat = 0.56;
  const light = 0.54 + Math.sin(colorIndex * 0.45) * 0.05;
  return target.setHSL(hue, sat, light);
}

const SKY_STAGES = [
  { top: new THREE.Color('#1E3A5F'), bottom: new THREE.Color('#C7D9EA'), fog: new THREE.Color('#B5CCE0') },
  { top: new THREE.Color('#273366'), bottom: new THREE.Color('#E8B89A'), fog: new THREE.Color('#D3B3A3') },
  { top: new THREE.Color('#1A214A'), bottom: new THREE.Color('#7C6F9E'), fog: new THREE.Color('#5E5882') },
  { top: new THREE.Color('#0B1126'), bottom: new THREE.Color('#24426B'), fog: new THREE.Color('#1B3052') },
];

export class TowerScene {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private resizeObserver: ResizeObserver | null = null;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private skyDome: THREE.Mesh;
  private skyUniforms: {
    uTopColor: { value: THREE.Color };
    uBottomColor: { value: THREE.Color };
  };

  private towerGroup = new THREE.Group();
  private debrisGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private envGroup = new THREE.Group();

  private placedMeshes = new Map<number, PlacedMeshRecord>();
  private debrisMeshes = new Map<number, DebrisMeshRecord>();
  private activeMesh: THREE.Mesh | null = null;
  private activeMeshId = -1;
  private activeMat: THREE.MeshStandardMaterial;

  private previewGroup = new THREE.Group();
  private clouds: CloudCluster[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private sparkPool: SparkParticle[] = [];
  private sparkCursor = 0;

  private camPos = new THREE.Vector3(7.6, 5.8, 7.6);
  private camLook = new THREE.Vector3(0, 1.4, 0);
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private showcaseAngle = 0.68;

  private disposableGeos: THREE.BufferGeometry[] = [];
  private disposableMats: THREE.Material[] = [];
  private disposed = false;

  constructor(private container: HTMLElement, private graphics: GraphicsSettings) {
    // Graceful WebGL capability check
    const probeCanvas = document.createElement('canvas');
    const gl =
      probeCanvas.getContext('webgl2', { antialias: true }) ||
      probeCanvas.getContext('webgl', { antialias: true });
    if (!gl) {
      throw new Error('WebGL is unavailable on this browser or GPU driver.');
    }

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.applyGraphics(graphics);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(SKY_STAGES[0].fog.getHex(), 0.0085);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.2, 260);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Atmospheric gradient sky dome
    this.skyUniforms = {
      uTopColor: { value: SKY_STAGES[0].top.clone() },
      uBottomColor: { value: SKY_STAGES[0].bottom.clone() },
    };
    const skyGeo = this.trackGeo(new THREE.SphereGeometry(180, 24, 16));
    const skyMat = this.trackMat(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: this.skyUniforms,
        vertexShader: `
          varying vec3 vLocalPos;
          void main() {
            vLocalPos = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uTopColor;
          uniform vec3 uBottomColor;
          varying vec3 vLocalPos;
          void main() {
            float h = clamp(vLocalPos.y * 0.65 + 0.35, 0.0, 1.0);
            gl_FragColor = vec4(mix(uBottomColor, uTopColor, pow(h, 0.85)), 1.0);
          }
        `,
      })
    );
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // Balanced multi-point daylight + architectural fill lighting
    this.hemiLight = new THREE.HemisphereLight('#DCEEFF', '#3A465C', 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFF6E8', 1.75);
    this.sunLight.position.set(11, 20, 9);
    this.sunLight.castShadow = graphics.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(
      graphics.quality === 'high' ? 1024 : 512,
      graphics.quality === 'high' ? 1024 : 512
    );
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 56;
    const d = 10;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.fillLight = new THREE.DirectionalLight('#93C5FD', 0.48);
    this.fillLight.position.set(-10, 6, -8);
    this.scene.add(this.fillLight);

    this.activeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#E07A5F',
        roughness: 0.32,
        metalness: 0.12,
      })
    );

    this.scene.add(this.envGroup);
    this.scene.add(this.towerGroup);
    this.scene.add(this.debrisGroup);
    this.scene.add(this.fxGroup);
    this.scene.add(this.previewGroup);

    this.buildCourtyardEnvironment();
    this.buildStartShowcaseTower();
    this.initSparkPool();
    this.resize();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(container);
    }
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposableGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.disposableMats.push(m);
    return m;
  }

  private makeBlockGeo(w: number, h: number, d: number): THREE.BufferGeometry {
    const safeW = Math.max(0.04, w);
    const safeH = Math.max(0.08, h);
    const safeD = Math.max(0.04, d);
    const bevel = Math.min(0.042, safeW * 0.24, safeD * 0.24, safeH * 0.22);
    return new RoundedBoxGeometry(safeW, safeH, safeD, 2, bevel);
  }

  private buildCourtyardEnvironment(): void {
    const plinthStoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#1F2937', roughness: 0.58, metalness: 0.16 })
    );
    const plazaFloorMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#283548', roughness: 0.72, metalness: 0.08 })
    );
    const trimMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#D4A373', roughness: 0.28, metalness: 0.55 })
    );
    const skylineMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#2B3B52', roughness: 0.65, metalness: 0.15 })
    );
    const cloudMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.92, metalness: 0.02, transparent: true, opacity: 0.88 })
    );

    // Broad courtyard deck beneath the foundation
    const deck = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(11.5, 13.5, 1.2, 32)), plazaFloorMat);
    deck.position.y = -1.6;
    deck.receiveShadow = true;
    this.envGroup.add(deck);

    // Architectural stepped pedestal directly under Tower Floor 0 (y = 0)
    const upperPlinth = new THREE.Mesh(this.trackGeo(this.makeBlockGeo(4.2, 0.5, 4.2)), plinthStoneMat);
    upperPlinth.position.y = -0.25;
    upperPlinth.receiveShadow = true;
    this.envGroup.add(upperPlinth);

    const trimRing = new THREE.Mesh(this.trackGeo(this.makeBlockGeo(4.42, 0.12, 4.42)), trimMat);
    trimRing.position.y = -0.52;
    this.envGroup.add(trimRing);

    const lowerPlinth = new THREE.Mesh(this.trackGeo(this.makeBlockGeo(5.6, 0.75, 5.6)), plinthStoneMat);
    lowerPlinth.position.y = -0.9;
    lowerPlinth.receiveShadow = true;
    this.envGroup.add(lowerPlinth);

    // 4 subtle corner terrace bollards
    for (const sx of [-3.6, 3.6]) {
      for (const sz of [-3.6, 3.6]) {
        const bollard = new THREE.Mesh(this.trackGeo(this.makeBlockGeo(0.32, 0.65, 0.32)), skylineMat);
        bollard.position.set(sx, -0.68, sz);
        bollard.castShadow = true;
        bollard.receiveShadow = true;
        this.envGroup.add(bollard);
      }
    }

    // Minimalist distant architectural skyline pillars framing horizon depth
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2 + 0.22;
      const dist = 24 + (i % 3) * 7.5;
      const height = 10 + ((i * 5) % 16);
      const width = 2.4 + (i % 3) * 1.1;
      const pillar = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(width, height, width)), skylineMat);
      pillar.position.set(Math.cos(angle) * dist, -12 + height * 0.5, Math.sin(angle) * dist);
      this.envGroup.add(pillar);
    }

    // Floating architectural milestone rings circling outer sky bands
    for (let band = 1; band <= 6; band++) {
      const ringY = band * 12;
      const ringGeo = this.trackGeo(new THREE.TorusGeometry(9.8 + (band % 2) * 2.2, 0.08, 8, 48));
      const ring = new THREE.Mesh(ringGeo, trimMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = ringY;
      this.envGroup.add(ring);
    }

    // Soft multi-puff 3D clouds drifting gently across altitude bands
    const puffGeo = this.trackGeo(new THREE.IcosahedronGeometry(1, 1));
    for (let c = 0; c < 14; c++) {
      const group = new THREE.Group();
      const angle = c * 1.7;
      const radius = 14 + (c % 4) * 5;
      const baseX = Math.cos(angle) * radius;
      const baseZ = Math.sin(angle) * radius;
      const baseY = 4.5 + c * 4.4;

      const puffSpecs = [
        [0, 0, 0, 1.35],
        [-1.05, -0.18, 0.2, 0.95],
        [1.1, -0.14, -0.15, 1.0],
        [0.15, 0.45, 0.1, 0.88],
      ];
      for (const [px, py, pz, ps] of puffSpecs) {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        puff.position.set(px, py, pz);
        puff.scale.set(ps * 1.25, ps * 0.65, ps * 0.95);
        group.add(puff);
      }

      group.position.set(baseX, baseY, baseZ);
      group.rotation.y = angle + 0.5;
      this.envGroup.add(group);
      this.clouds.push({
        group,
        baseX,
        baseY,
        speed: 0.22 + (c % 4) * 0.09,
        driftRange: 3.5 + (c % 3) * 1.2,
        phase: c * 0.9,
      });
    }
  }

  private buildStartShowcaseTower(): void {
    // Showcase a multi-floor architectural preview tower on the start screen
    for (let i = 0; i <= 6; i++) {
      const shrink = i * 0.12;
      const size = Math.max(1.8, INITIAL_BLOCK_SIZE - shrink);
      const geo = this.makeBlockGeo(size, BLOCK_HEIGHT, size);
      const mat = new THREE.MeshStandardMaterial({
        color: getArchitecturalColor(i),
        roughness: 0.34,
        metalness: 0.1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(i % 2 === 1 ? 0.06 : 0, i * BLOCK_HEIGHT + BLOCK_HEIGHT * 0.5, i % 2 === 0 && i > 0 ? -0.05 : 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.previewGroup.add(mesh);
    }
  }

  private initSparkPool(): void {
    const geo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.14, 0.14));
    const mat = this.trackMat(new THREE.MeshBasicMaterial({ color: '#FDE68A' }));
    for (let i = 0; i < 36; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.sparkPool.push({ mesh, vx: 0, vy: 0, vz: 0, age: 0, maxAge: 0 });
    }
  }

  public applyGraphics(settings: GraphicsSettings): void {
    this.graphics = settings;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const maxDpr = settings.quality === 'low' ? 1.0 : settings.quality === 'medium' ? 1.5 : 2.0;
    this.renderer.setPixelRatio(Math.min(dpr, maxDpr));
    this.renderer.shadowMap.enabled = settings.shadowsEnabled && settings.quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (this.sunLight) {
      this.sunLight.castShadow = this.renderer.shadowMap.enabled;
    }
  }

  public resize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    // Widen FOV slightly on narrow portrait screens so active block sweeps stay framed
    this.camera.fov = this.camera.aspect < 0.85 ? 54 : this.camera.aspect < 1.15 ? 49 : 44;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  public clearRunVisuals(): void {
    for (const rec of this.placedMeshes.values()) {
      this.towerGroup.remove(rec.mesh);
      rec.mesh.geometry.dispose();
      (rec.mesh.material as THREE.Material).dispose();
    }
    this.placedMeshes.clear();

    for (const rec of this.debrisMeshes.values()) {
      this.debrisGroup.remove(rec.mesh);
      rec.mesh.geometry.dispose();
      rec.mat.dispose();
    }
    this.debrisMeshes.clear();

    if (this.activeMesh) {
      this.towerGroup.remove(this.activeMesh);
      this.activeMesh.geometry.dispose();
      this.activeMesh = null;
      this.activeMeshId = -1;
    }

    for (const sw of this.shockwaves) {
      this.fxGroup.remove(sw.mesh);
      sw.mesh.geometry.dispose();
      sw.mat.dispose();
    }
    this.shockwaves = [];

    for (const sp of this.sparkPool) {
      sp.mesh.visible = false;
      sp.maxAge = 0;
    }
  }

  public syncBlocks(sim: TowerSimulation): void {
    const showPreview = sim.status === 'start';
    this.previewGroup.visible = showPreview;
    this.towerGroup.visible = !showPreview;

    if (showPreview) return;

    // Ensure every placed block in simulation has a corresponding Three.js beveled mesh
    for (const b of sim.blocks) {
      if (!this.placedMeshes.has(b.id)) {
        const mesh = this.createBlockMesh(b);
        this.towerGroup.add(mesh);
        this.placedMeshes.set(b.id, {
          id: b.id,
          mesh,
          settleTimer: b.floor === 0 ? 0 : 0.16,
        });
      }
    }

    // Sync moving active block
    const ab = sim.activeBlock;
    if (!ab) {
      if (this.activeMesh) {
        this.towerGroup.remove(this.activeMesh);
        this.activeMesh.geometry.dispose();
        this.activeMesh = null;
        this.activeMeshId = -1;
      }
    } else {
      if (!this.activeMesh || this.activeMeshId !== ab.id) {
        if (this.activeMesh) {
          this.towerGroup.remove(this.activeMesh);
          this.activeMesh.geometry.dispose();
        }
        const geo = this.makeBlockGeo(ab.w, ab.h, ab.d);
        this.activeMat.color.copy(getArchitecturalColor(ab.colorIndex));
        this.activeMat.emissive.set(ab.isBonusFloor ? '#B45309' : '#000000');
        this.activeMat.emissiveIntensity = ab.isBonusFloor ? 0.35 : 0;
        this.activeMesh = new THREE.Mesh(geo, this.activeMat);
        this.activeMesh.castShadow = this.renderer.shadowMap.enabled;
        this.activeMesh.receiveShadow = true;
        this.towerGroup.add(this.activeMesh);
        this.activeMeshId = ab.id;
      }
      this.activeMesh.position.set(ab.x, ab.y, ab.z);
    }

    // Sync falling debris
    const liveDebrisIds = new Set<number>();
    for (const d of sim.debris) {
      liveDebrisIds.add(d.id);
      let rec = this.debrisMeshes.get(d.id);
      if (!rec) {
        rec = this.createDebrisMesh(d);
        this.debrisGroup.add(rec.mesh);
        this.debrisMeshes.set(d.id, rec);
      }
      rec.mesh.position.set(d.x, d.y, d.z);
      rec.mesh.rotation.set(d.rx, d.ry, d.rz);
      const fadeStart = d.maxAge * 0.55;
      if (d.age > fadeStart) {
        rec.mat.transparent = true;
        rec.mat.opacity = Math.max(0, 1 - (d.age - fadeStart) / (d.maxAge - fadeStart));
      }
    }

    for (const [id, rec] of this.debrisMeshes.entries()) {
      if (!liveDebrisIds.has(id)) {
        this.debrisGroup.remove(rec.mesh);
        rec.mesh.geometry.dispose();
        rec.mat.dispose();
        this.debrisMeshes.delete(id);
      }
    }
  }

  private createBlockMesh(b: TowerBlockState): THREE.Mesh {
    const geo = this.makeBlockGeo(b.w, b.h, b.d);
    const mat = new THREE.MeshStandardMaterial({
      color: getArchitecturalColor(b.colorIndex),
      roughness: b.isPerfect ? 0.24 : 0.34,
      metalness: b.isPerfect ? 0.18 : 0.08,
      emissive: b.isBonusFloor ? new THREE.Color('#D97706') : new THREE.Color('#000000'),
      emissiveIntensity: b.isBonusFloor ? 0.25 : 0,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(b.x, b.y, b.z);
    mesh.castShadow = this.renderer.shadowMap.enabled;
    mesh.receiveShadow = true;
    return mesh;
  }

  private createDebrisMesh(d: FallingDebrisState): DebrisMeshRecord {
    const geo = this.makeBlockGeo(d.w, d.h, d.d);
    const mat = new THREE.MeshStandardMaterial({
      color: getArchitecturalColor(d.colorIndex),
      roughness: 0.38,
      metalness: 0.08,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(d.x, d.y, d.z);
    mesh.castShadow = this.renderer.shadowMap.enabled;
    return { id: d.id, mesh, mat };
  }

  public triggerPlacementFx(result: TowerPlacementResult): void {
    if (result.grade === 'miss') {
      this.shakeTimer = 0.28;
      this.shakeIntensity = 0.18;
      return;
    }

    if (result.placedBlock && result.grade === 'perfect') {
      const b = result.placedBlock;
      this.spawnShockwave(b.x, b.y - b.h * 0.44, b.z, Math.max(b.w, b.d), result.combo >= 3 ? '#FDE047' : '#FFFFFF');
      this.spawnSparks(b.x, b.y, b.z, Math.max(b.w, b.d), Math.min(20, 8 + result.combo * 2));
      this.shakeTimer = 0.12;
      this.shakeIntensity = Math.min(0.08, 0.035 + result.combo * 0.008);
    } else if (result.grade === 'close' || result.grade === 'normal') {
      this.shakeTimer = 0.08;
      this.shakeIntensity = 0.025;
    }

    if (result.levelUpTo !== null && result.placedBlock) {
      const b = result.placedBlock;
      this.spawnShockwave(b.x, b.y, b.z, INITIAL_BLOCK_SIZE * 1.4, '#38BDF8', 0.65);
    }
  }

  private spawnShockwave(
    x: number,
    y: number,
    z: number,
    size: number,
    colorHex: string,
    duration = 0.46
  ): void {
    const half = size * 0.52;
    const ringGeo = new THREE.RingGeometry(half, half + 0.16, 4);
    ringGeo.rotateZ(Math.PI / 4);
    ringGeo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.position.set(x, y, z);
    this.fxGroup.add(mesh);
    this.shockwaves.push({ mesh, mat, age: 0, duration, maxScale: 1.75 });
  }

  private spawnSparks(x: number, y: number, z: number, spread: number, count: number): void {
    const scaled = Math.max(4, Math.round(count * this.graphics.particleDensity));
    for (let i = 0; i < scaled; i++) {
      const p = this.sparkPool[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparkPool.length;

      const angle = (i / scaled) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const edgeDist = spread * 0.46;
      p.mesh.position.set(x + Math.cos(angle) * edgeDist, y, z + Math.sin(angle) * edgeDist);
      p.mesh.scale.setScalar(1);
      p.mesh.visible = true;
      p.vx = Math.cos(angle) * (1.8 + Math.random() * 2.2);
      p.vy = 1.6 + Math.random() * 2.8;
      p.vz = Math.sin(angle) * (1.8 + Math.random() * 2.2);
      p.age = 0;
      p.maxAge = 0.42 + Math.random() * 0.22;
    }
  }

  public updateVisuals(dt: number, elapsedSec: number, sim: TowerSimulation): void {
    if (this.disposed) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    this.syncBlocks(sim);

    // Block landing settle spring
    if (sim.status !== 'paused') {
      for (const rec of this.placedMeshes.values()) {
        if (rec.settleTimer > 0) {
          rec.settleTimer = Math.max(0, rec.settleTimer - safeDt);
          const p = 1 - rec.settleTimer / 0.16;
          const squash = 1 - Math.sin(p * Math.PI) * 0.12;
          rec.mesh.scale.set(1 + (1 - squash) * 0.25, squash, 1 + (1 - squash) * 0.25);
        } else if (rec.mesh.scale.y !== 1) {
          rec.mesh.scale.set(1, 1, 1);
        }
      }

      // Shockwaves
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.age += safeDt;
        const frac = Math.min(1, sw.age / sw.duration);
        const s = 1 + (sw.maxScale - 1) * (1 - Math.pow(1 - frac, 3));
        sw.mesh.scale.set(s, 1, s);
        sw.mat.opacity = 0.92 * (1 - frac);
        if (sw.age >= sw.duration) {
          this.fxGroup.remove(sw.mesh);
          sw.mesh.geometry.dispose();
          sw.mat.dispose();
          this.shockwaves.splice(i, 1);
        }
      }

      // Particle sparks
      for (const sp of this.sparkPool) {
        if (!sp.mesh.visible) continue;
        sp.age += safeDt;
        if (sp.age >= sp.maxAge) {
          sp.mesh.visible = false;
          continue;
        }
        sp.vy -= 11 * safeDt;
        sp.mesh.position.x += sp.vx * safeDt;
        sp.mesh.position.y += sp.vy * safeDt;
        sp.mesh.position.z += sp.vz * safeDt;
        const scale = Math.max(0.05, 1 - sp.age / sp.maxAge);
        sp.mesh.scale.setScalar(scale);
      }
    }

    // Determine target tower height for camera, lighting, and altitude sky gradient
    const topBlock = sim.blocks[sim.blocks.length - 1];
    const focusY = sim.status === 'start' ? 1.85 : topBlock ? topBlock.y : 0.4;
    const focusX = sim.status === 'start' ? 0 : topBlock ? topBlock.x * 0.65 : 0;
    const focusZ = sim.status === 'start' ? 0 : topBlock ? topBlock.z * 0.65 : 0;

    // Gentle cloud drift & altitude wrapping so clouds accompany tall towers indefinitely
    if (sim.status !== 'paused') {
      for (const cl of this.clouds) {
        cl.group.position.x = cl.baseX + Math.sin(elapsedSec * cl.speed + cl.phase) * cl.driftRange;
        if (cl.group.position.y < focusY - 22) {
          cl.group.position.y += 62;
        } else if (cl.group.position.y > focusY + 46) {
          cl.group.position.y -= 62;
        }
      }
    }

    // Smooth atmospheric altitude sky progression
    const altNorm = Math.min(SKY_STAGES.length - 1.001, Math.max(0, focusY / 11.5));
    const idxA = Math.floor(altNorm);
    const idxB = Math.min(SKY_STAGES.length - 1, idxA + 1);
    const blendSky = altNorm - idxA;
    this.skyUniforms.uTopColor.value.lerpColors(SKY_STAGES[idxA].top, SKY_STAGES[idxB].top, blendSky);
    this.skyUniforms.uBottomColor.value.lerpColors(SKY_STAGES[idxA].bottom, SKY_STAGES[idxB].bottom, blendSky);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.lerpColors(SKY_STAGES[idxA].fog, SKY_STAGES[idxB].fog, blendSky);
    }
    this.skyDome.position.copy(this.camera.position);

    // Keep shadow frustum locked cleanly onto active upper tower
    this.sunLight.position.set(focusX + 11, focusY + 18, focusZ + 9);
    this.sunLight.target.position.set(focusX, focusY, focusZ);
    this.sunLight.target.updateMatrixWorld();

    // Cinematic Third-Person Perspective Camera
    const portraitExtra = this.camera.aspect < 0.9 ? 2.2 : 0;
    let desiredPos: THREE.Vector3;
    let desiredLook: THREE.Vector3;

    if (sim.status === 'start') {
      if (sim.status === 'start') this.showcaseAngle += safeDt * 0.24;
      const dist = 7.4 + portraitExtra;
      desiredPos = new THREE.Vector3(Math.cos(this.showcaseAngle) * dist, 4.3, Math.sin(this.showcaseAngle) * dist);
      desiredLook = new THREE.Vector3(0, 1.85, 0);
    } else if (sim.status === 'gameover') {
      const pullDist = Math.min(18, 8.8 + sim.floor * 0.22 + portraitExtra);
      desiredPos = new THREE.Vector3(focusX + pullDist * 0.72, Math.max(4.5, focusY + 3.4), focusZ + pullDist * 0.72);
      desiredLook = new THREE.Vector3(focusX, Math.max(1.2, focusY * 0.58), focusZ);
    } else {
      const dist = 7.4 + portraitExtra;
      desiredPos = new THREE.Vector3(focusX + dist * 0.72, focusY + 4.35, focusZ + dist * 0.72);
      desiredLook = new THREE.Vector3(focusX, focusY - 0.35, focusZ);
    }

    const camLerp = 1 - Math.exp(-5.4 * safeDt);
    this.camPos.lerp(desiredPos, camLerp);
    this.camLook.lerp(desiredLook, camLerp);

    if (this.shakeTimer > 0 && sim.status !== 'paused') {
      this.shakeTimer = Math.max(0, this.shakeTimer - safeDt);
      const mag = this.shakeIntensity * (this.shakeTimer / 0.28);
      this.camera.position.set(
        this.camPos.x + (Math.random() - 0.5) * mag * 2,
        this.camPos.y + (Math.random() - 0.5) * mag * 1.4,
        this.camPos.z
      );
    } else {
      this.camera.position.copy(this.camPos);
    }
    this.camera.lookAt(this.camLook);

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.clearRunVisuals();

    this.previewGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });

    this.disposableGeos.forEach((g) => g.dispose());
    this.disposableMats.forEach((m) => m.dispose());
    this.disposableGeos = [];
    this.disposableMats = [];

    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
