import {
  Color3,
  Color4,
  DefaultRenderingPipeline,
  DirectionalLight,
  DynamicTexture,
  HemisphericLight,
  ImageProcessingConfiguration,
  Material,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  PointLight,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  VertexBuffer,
  Vector3,
} from '@babylonjs/core';
import { CELL_SIZE, SnakeSimulation, type InterpolatedSegment } from '../engine/SnakeSimulation.js';
import type { CameraStyle, CollectibleItem, CollectibleType, Direction } from '../types.js';

const MAX_SPINE_RINGS = 220;
const RING_SIDES = 10;

// Exact Redesigned Palette
const COL_BG_NAVY = new Color4(0.063, 0.094, 0.169, 1); // #10182B
const COL_SNAKE_BODY = [0.125, 0.851, 0.604] as const; // #20D99A Vibrant Emerald
const COL_SNAKE_MINT = [0.561, 1.0, 0.796] as const; // #8FFFCB Mint Highlights
const COL_SNAKE_BELLY = [0.031, 0.482, 0.376] as const; // #087B60 Deep Emerald Underside
const COL_FOOD_GOLD = Color3.FromHexString('#FFB52E');
const COL_POWER_VIOLET = Color3.FromHexString('#A66BFF');
const COL_HAZARD_CORAL = Color3.FromHexString('#FF5265');

const DIR_YAW: Record<Direction, number> = {
  up: 0,
  right: Math.PI * 0.5,
  down: Math.PI,
  left: -Math.PI * 0.5,
};

interface CollectibleVisual {
  id: number;
  type: CollectibleType;
  root: TransformNode;
  core: TransformNode | Mesh;
  ring: Mesh | null;
  basePad: Mesh;
}

interface BurstParticle {
  mesh: Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
}

function shortestAngleDiff(current: number, target: number): number {
  let d = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function resamplePolyline(pts: InterpolatedSegment[], targetCount: number): InterpolatedSegment[] {
  if (pts.length === 0) return [];
  if (pts.length === 1 || targetCount <= 1) return [pts[0]];

  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    // Treat portal discontinuities cleanly by clamping jump Contribution
    const len = d > 2.2 ? 0.001 : d;
    segLengths.push(len);
    totalLen += len;
  }

  if (totalLen <= 0.001) {
    return Array.from({ length: targetCount }, () => ({ ...pts[0] }));
  }

  const out: InterpolatedSegment[] = [{ ...pts[0] }];
  for (let k = 1; k < targetCount - 1; k++) {
    const targetDist = (k / (targetCount - 1)) * totalLen;
    let accum = 0;
    let placed = false;
    for (let i = 0; i < segLengths.length; i++) {
      const segLen = segLengths[i];
      if (accum + segLen >= targetDist) {
        const localT = segLen > 0.0001 ? (targetDist - accum) / segLen : 0;
        const a = pts[i];
        const b = pts[i + 1];
        if (Math.hypot(b.x - a.x, b.z - a.z) > 2.2) {
          out.push({ ...b });
        } else {
          out.push({
            x: a.x + (b.x - a.x) * localT,
            z: a.z + (b.z - a.z) * localT,
          });
        }
        placed = true;
        break;
      }
      accum += segLen;
    }
    if (!placed) out.push({ ...pts[pts.length - 1] });
  }
  out.push({ ...pts[pts.length - 1] });
  return out;
}

export class SnakeScene {
  private hemiLight: HemisphericLight;
  private sunLight: DirectionalLight;
  private rimLight: DirectionalLight;
  private headAccentLight: PointLight;
  private shadowGen: ShadowGenerator;
  private pipeline: DefaultRenderingPipeline | null = null;

  private arenaRoot: TransformNode;
  private snakeRoot: TransformNode;
  private dynamicRoot: TransformNode;
  private fxRoot: TransformNode;

  // Sculpted 3D Snake Head + Continuous Procedural Body Mesh
  private headNode: TransformNode;
  private headInnerTilt: TransformNode;
  private jawPivot: TransformNode;
  private tongueGroup: TransformNode;
  private shieldBubble: Mesh;
  private speedAuraRing: Mesh;

  private tubeMesh: Mesh;
  private tubePositions: Float32Array;
  private tubeNormals: Float32Array;
  private tubeColors: Float32Array;

  private headYaw = Math.PI * 0.5;
  private introCamTimer = 0;

  // Reusable Materials
  private snakeBodyMat: PBRMaterial;
  private headTopMat: PBRMaterial;
  private headBellyMat: PBRMaterial;
  private mintMat: PBRMaterial;
  private frameDarkMat: PBRMaterial;
  private tabletopTrimMat: PBRMaterial;
  private hazardMat: PBRMaterial;
  private shieldMat: PBRMaterial;
  private speedAuraMat: StandardMaterial;
  private foodBaseMat: StandardMaterial;
  private collectibleMats = new Map<CollectibleType, PBRMaterial>();
  private metallicSilverMat: PBRMaterial;

  // Dynamic Arena Elements
  private movingMeshes: Mesh[] = [];
  private rotatingNodes: TransformNode[] = [];
  private trapMeshes: Array<{ mesh: Mesh; mat: StandardMaterial }> = [];
  private bossRoot: TransformNode | null = null;
  private bossRingA: Mesh | null = null;
  private bossRingB: Mesh | null = null;
  private bossHazardPool: Array<{ mesh: Mesh; mat: StandardMaterial }> = [];
  private portalRings: Mesh[] = [];
  private collectiblesMap = new Map<number, CollectibleVisual>();
  private particles: BurstParticle[] = [];
  private particleCursor = 0;

  private camPos = new Vector3(0, 17, -13);
  private camLook = new Vector3(0, 0, 0);
  private shakeTimer = 0;
  private shakeIntensity = 0;

  private arenaDisposables: Array<{ dispose: () => void }> = [];
  private persistentDisposables: Array<{ dispose: () => void }> = [];
  private disposed = false;

  constructor(private scene: Scene, shadowsEnabled = true) {
    this.scene.clearColor = COL_BG_NAVY.clone();

    this.arenaRoot = new TransformNode('snk-arena-root', scene);
    this.snakeRoot = new TransformNode('snk-snake-root', scene);
    this.dynamicRoot = new TransformNode('snk-dyn-root', scene);
    this.fxRoot = new TransformNode('snk-fx-root', scene);

    this.hemiLight = new HemisphericLight('snk-hemi', new Vector3(0.15, 1, -0.25), scene);
    this.hemiLight.intensity = 1.02;
    this.hemiLight.diffuse = new Color3(0.92, 0.96, 1.0);
    this.hemiLight.groundColor = new Color3(0.14, 0.2, 0.34);

    this.sunLight = new DirectionalLight('snk-sun', new Vector3(-0.36, -0.85, 0.4), scene);
    this.sunLight.position = new Vector3(13, 28, -14);
    this.sunLight.diffuse = new Color3(1.0, 0.97, 0.92);
    this.sunLight.intensity = 2.05;

    this.rimLight = new DirectionalLight('snk-rim', new Vector3(0.4, -0.5, -0.75), scene);
    this.rimLight.position = new Vector3(-12, 14, 16);
    this.rimLight.diffuse = new Color3(0.62, 0.84, 1.0);
    this.rimLight.intensity = 0.85;

    this.headAccentLight = new PointLight('snk-head-light', new Vector3(0, 2.2, 0), scene);
    this.headAccentLight.diffuse = Color3.FromHexString('#8FFFCB');
    this.headAccentLight.intensity = 0.65;
    this.headAccentLight.range = 8;

    this.shadowGen = new ShadowGenerator(shadowsEnabled ? 1024 : 512, this.sunLight);
    this.shadowGen.useBlurExponentialShadowMap = shadowsEnabled;
    this.shadowGen.blurKernel = 12;

    // Materials matching the curated arcade palette
    this.snakeBodyMat = this.trackPersist(new PBRMaterial('snk-tube-mat', scene));
    this.snakeBodyMat.albedoColor = new Color3(1, 1, 1);
    this.snakeBodyMat.metallic = 0.22;
    this.snakeBodyMat.roughness = 0.24;
    this.snakeBodyMat.clearCoat.isEnabled = true;
    this.snakeBodyMat.clearCoat.intensity = 0.82;
    this.snakeBodyMat.clearCoat.roughness = 0.14;

    this.headTopMat = this.trackPersist(new PBRMaterial('snk-head-top-mat', scene));
    this.headTopMat.albedoColor = Color3.FromHexString('#20D99A');
    this.headTopMat.metallic = 0.24;
    this.headTopMat.roughness = 0.22;
    this.headTopMat.clearCoat.isEnabled = true;
    this.headTopMat.clearCoat.intensity = 0.9;

    this.headBellyMat = this.trackPersist(new PBRMaterial('snk-head-belly-mat', scene));
    this.headBellyMat.albedoColor = Color3.FromHexString('#087B60');
    this.headBellyMat.metallic = 0.18;
    this.headBellyMat.roughness = 0.34;

    this.mintMat = this.trackPersist(new PBRMaterial('snk-mint-mat', scene));
    this.mintMat.albedoColor = Color3.FromHexString('#8FFFCB');
    this.mintMat.emissiveColor = Color3.FromHexString('#8FFFCB').scale(0.16);
    this.mintMat.metallic = 0.3;
    this.mintMat.roughness = 0.2;

    this.frameDarkMat = this.trackPersist(new PBRMaterial('snk-frame-mat', scene));
    this.frameDarkMat.albedoColor = Color3.FromHexString('#172238');
    this.frameDarkMat.metallic = 0.62;
    this.frameDarkMat.roughness = 0.36;

    this.tabletopTrimMat = this.trackPersist(new PBRMaterial('snk-tt-trim-mat', scene));
    this.tabletopTrimMat.albedoColor = Color3.FromHexString('#20D99A');
    this.tabletopTrimMat.emissiveColor = Color3.FromHexString('#20D99A').scale(0.32);
    this.tabletopTrimMat.metallic = 0.5;
    this.tabletopTrimMat.roughness = 0.25;

    this.hazardMat = this.trackPersist(new PBRMaterial('snk-hazard-mat', scene));
    this.hazardMat.albedoColor = COL_HAZARD_CORAL;
    this.hazardMat.emissiveColor = COL_HAZARD_CORAL.scale(0.35);
    this.hazardMat.metallic = 0.42;
    this.hazardMat.roughness = 0.26;

    this.shieldMat = this.trackPersist(new PBRMaterial('snk-shield-mat', scene));
    this.shieldMat.albedoColor = Color3.FromHexString('#A66BFF');
    this.shieldMat.emissiveColor = Color3.FromHexString('#A66BFF').scale(0.42);
    this.shieldMat.metallic = 0.1;
    this.shieldMat.roughness = 0.08;
    this.shieldMat.alpha = 0.28;
    this.shieldMat.transparencyMode = Material.MATERIAL_ALPHABLEND;

    this.speedAuraMat = this.trackPersist(new StandardMaterial('snk-speed-aura', scene));
    this.speedAuraMat.diffuseColor = COL_POWER_VIOLET;
    this.speedAuraMat.emissiveColor = COL_POWER_VIOLET;
    this.speedAuraMat.alpha = 0.78;

    this.foodBaseMat = this.trackPersist(new StandardMaterial('snk-food-base', scene));
    this.foodBaseMat.diffuseColor = COL_FOOD_GOLD;
    this.foodBaseMat.emissiveColor = COL_FOOD_GOLD.scale(0.7);
    this.foodBaseMat.alpha = 0.48;

    this.metallicSilverMat = this.trackPersist(new PBRMaterial('snk-silver-mat', scene));
    this.metallicSilverMat.albedoColor = new Color3(0.84, 0.89, 0.96);
    this.metallicSilverMat.metallic = 0.88;
    this.metallicSilverMat.roughness = 0.18;

    this.initCollectibleMaterials();

    // Build continuous procedural body mesh buffer
    const tubeData = this.createProceduralSnakeTube();
    this.tubeMesh = tubeData.mesh;
    this.tubePositions = tubeData.positions;
    this.tubeNormals = tubeData.normals;
    this.tubeColors = tubeData.colors;

    // Build sculpted 3D snake head
    const headRig = this.buildStylizedHead();
    this.headNode = headRig.headNode;
    this.headInnerTilt = headRig.headInnerTilt;
    this.jawPivot = headRig.jawPivot;
    this.tongueGroup = headRig.tongueGroup;
    this.shieldBubble = headRig.shieldBubble;
    this.speedAuraRing = headRig.speedAuraRing;

    this.initParticlePool();
  }

  private trackPersist<T extends { dispose: () => void }>(res: T): T {
    this.persistentDisposables.push(res);
    return res;
  }

  private trackArena<T extends { dispose: () => void }>(res: T): T {
    this.arenaDisposables.push(res);
    return res;
  }

  public initPostProcessing(quality: 'low' | 'medium' | 'high'): void {
    const cam = this.scene.activeCamera;
    if (!cam) return;
    // Skip pipeline cleanly under NullEngine headless unit tests
    if (this.scene.getEngine().constructor.name === 'NullEngine') return;

    try {
      if (!this.pipeline) {
        this.pipeline = new DefaultRenderingPipeline('snk-render-pipe', true, this.scene, [cam]);
        this.pipeline.imageProcessingEnabled = true;
        this.pipeline.imageProcessing.toneMappingEnabled = true;
        this.pipeline.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
        this.pipeline.imageProcessing.exposure = 1.1;
      }
      this.pipeline.fxaaEnabled = quality !== 'low';
      this.pipeline.bloomEnabled = quality === 'high' || quality === 'medium';
      this.pipeline.bloomThreshold = 0.78;
      this.pipeline.bloomWeight = quality === 'high' ? 0.25 : 0.16;
      this.pipeline.bloomKernel = 48;
    } catch {
      this.pipeline = null;
    }
  }

  private initCollectibleMaterials(): void {
    const specs: Array<[CollectibleType, Color3, number]> = [
      ['normal', COL_FOOD_GOLD, 0.36],
      ['golden', new Color3(1.0, 0.84, 0.24), 0.52],
      ['speed', COL_POWER_VIOLET, 0.42],
      ['shield', Color3.FromHexString('#38BDF8'), 0.38],
      ['multiplier', COL_POWER_VIOLET, 0.44],
      ['slowmo', Color3.FromHexString('#8FFFCB'), 0.36],
      ['magnet', COL_POWER_VIOLET, 0.42],
    ];
    for (const [type, col, glow] of specs) {
      const m = this.trackPersist(new PBRMaterial(`snk-cmat-${type}`, this.scene));
      m.albedoColor = col;
      m.emissiveColor = col.scale(glow);
      m.metallic = 0.25;
      m.roughness = 0.14;
      m.clearCoat.isEnabled = true;
      m.clearCoat.intensity = 0.9;
      this.collectibleMats.set(type, m);
    }
  }

  private createProceduralSnakeTube(): {
    mesh: Mesh;
    positions: Float32Array;
    normals: Float32Array;
    colors: Float32Array;
  } {
    const vertCount = MAX_SPINE_RINGS * RING_SIDES;
    const positions = new Float32Array(vertCount * 3);
    const normals = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 4);
    const indices: number[] = [];

    for (let r = 0; r < MAX_SPINE_RINGS - 1; r++) {
      for (let s = 0; s < RING_SIDES; s++) {
        const nextS = (s + 1) % RING_SIDES;
        const a = r * RING_SIDES + s;
        const b = r * RING_SIDES + nextS;
        const c = (r + 1) * RING_SIDES + s;
        const d = (r + 1) * RING_SIDES + nextS;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    const mesh = new Mesh('snk-continuous-body', this.scene);
    mesh.parent = this.snakeRoot;
    mesh.setVerticesData(VertexBuffer.PositionKind, positions, true);
    mesh.setVerticesData(VertexBuffer.NormalKind, normals, true);
    mesh.setVerticesData(VertexBuffer.ColorKind, colors, true);
    mesh.setIndices(indices);
    mesh.material = this.snakeBodyMat;
    mesh.hasVertexAlpha = false;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    this.shadowGen.addShadowCaster(mesh);
    this.trackPersist(mesh);

    return { mesh, positions, normals, colors };
  }

  private updateContinuousSnakeTube(
    spine: InterpolatedSegment[],
    elapsedSec: number,
    eatPulseTimer: number,
    paused: boolean
  ): void {
    const activeRings = Math.min(MAX_SPINE_RINGS, Math.max(12, spine.length * 2));
    const sampled = resamplePolyline(spine, activeRings);
    const breathPhase = paused ? elapsedSec * 2.2 : elapsedSec * 4.5;

    for (let r = 0; r < MAX_SPINE_RINGS; r++) {
      const clampedR = Math.min(r, activeRings - 1);
      const pt = sampled[clampedR] ?? sampled[sampled.length - 1];
      const frac = clampedR / Math.max(1, activeRings - 1);

      // Compute local tangent vector cleanly, skipping portal discontinuities
      const prevPt = sampled[Math.max(0, clampedR - 1)];
      const nextPt = sampled[Math.min(activeRings - 1, clampedR + 1)];
      let tx = nextPt.x - prevPt.x;
      let tz = nextPt.z - prevPt.z;
      if (Math.hypot(nextPt.x - pt.x, nextPt.z - pt.z) > 2.2 || Math.hypot(pt.x - prevPt.x, pt.z - prevPt.z) > 2.2) {
        tx = 0.001;
        tz = 1;
      }
      const tLen = Math.hypot(tx, tz) || 1;
      tx /= tLen;
      tz /= tLen;
      // Perpendicular right vector on XZ plane
      const rxVec = -tz;
      const rzVec = tx;

      // Anatomical taper + subtle digestive eat pulse + zero bridge across portal break
      const isPortalJump =
        clampedR > 0 && Math.hypot(pt.x - prevPt.x, pt.z - prevPt.z) > 2.2;
      let radius = 0.36;
      if (frac < 0.08) {
        radius = 0.31 + (frac / 0.08) * 0.07; // slight sculpted neck taper
      } else if (frac > 0.72) {
        const tailT = (frac - 0.72) / 0.28;
        radius = 0.38 * (1 - tailT * 0.88);
      } else {
        radius = 0.38;
      }
      if (eatPulseTimer > 0) {
        const bulgeCenter = (1 - eatPulseTimer / 0.55) * 0.55;
        const bulge = Math.exp(-Math.pow(frac - bulgeCenter, 2) * 42) * 0.13;
        radius += bulge;
      }
      radius *= 1 + Math.sin(breathPhase - clampedR * 0.32) * 0.028;
      if (r >= activeRings || isPortalJump) {
        radius = 0.001;
      }

      const centerY = Math.max(0.24, radius * 0.78 + 0.14);
      const scaleBand = Math.sin(clampedR * 1.15) > 0.45 ? 1.0 : 0.0;

      for (let s = 0; s < RING_SIDES; s++) {
        const angle = (s / RING_SIDES) * Math.PI * 2;
        const ca = Math.cos(angle);
        const sa = Math.sin(angle);

        // Stylized angular-rounded cross-section: flat belly, sculpted dorsal ridge
        const hScale = ca * radius * 1.08;
        const dorsalBoost = sa > 0.75 ? 1.14 : 1.0;
        const vScale = (sa < 0 ? sa * 0.62 : sa * 0.96 * dorsalBoost) * radius;

        const wx = pt.x * CELL_SIZE + rxVec * hScale;
        const wy = centerY + vScale;
        const wz = pt.z * CELL_SIZE + rzVec * hScale;

        const vIdx = r * RING_SIDES + s;
        const pOff = vIdx * 3;
        this.tubePositions[pOff] = wx;
        this.tubePositions[pOff + 1] = wy;
        this.tubePositions[pOff + 2] = wz;

        // Smooth analytical surface normal
        const nx = rxVec * ca;
        const ny = sa;
        const nz = rzVec * ca;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        this.tubeNormals[pOff] = nx / nLen;
        this.tubeNormals[pOff + 1] = ny / nLen;
        this.tubeNormals[pOff + 2] = nz / nLen;

        // Curated palette colors: Deep Emerald belly, Vibrant Emerald flanks, Mint dorsal chevron scales
        const cOff = vIdx * 4;
        if (sa < -0.18) {
          this.tubeColors[cOff] = COL_SNAKE_BELLY[0];
          this.tubeColors[cOff + 1] = COL_SNAKE_BELLY[1];
          this.tubeColors[cOff + 2] = COL_SNAKE_BELLY[2];
        } else if (sa > 0.72 && scaleBand > 0.5) {
          this.tubeColors[cOff] = COL_SNAKE_MINT[0];
          this.tubeColors[cOff + 1] = COL_SNAKE_MINT[1];
          this.tubeColors[cOff + 2] = COL_SNAKE_MINT[2];
        } else {
          this.tubeColors[cOff] = COL_SNAKE_BODY[0];
          this.tubeColors[cOff + 1] = COL_SNAKE_BODY[1];
          this.tubeColors[cOff + 2] = COL_SNAKE_BODY[2];
        }
        this.tubeColors[cOff + 3] = 1.0;
      }
    }

    this.tubeMesh.updateVerticesData(VertexBuffer.PositionKind, this.tubePositions);
    this.tubeMesh.updateVerticesData(VertexBuffer.NormalKind, this.tubeNormals);
    this.tubeMesh.updateVerticesData(VertexBuffer.ColorKind, this.tubeColors);
  }

  private buildStylizedHead(): {
    headNode: TransformNode;
    headInnerTilt: TransformNode;
    jawPivot: TransformNode;
    tongueGroup: TransformNode;
    shieldBubble: Mesh;
    speedAuraRing: Mesh;
  } {
    const headNode = new TransformNode('snk-head-node', this.scene);
    headNode.parent = this.snakeRoot;

    const headInnerTilt = new TransformNode('snk-head-tilt', this.scene);
    headInnerTilt.parent = headNode;

    // Larger stylized sculpted cranium (rounded angular faceted bevels)
    const cranium = this.trackPersist(
      MeshBuilder.CreateBox('snk-head-cranium', { width: 0.94, height: 0.52, depth: 0.92 }, this.scene)
    );
    cranium.parent = headInnerTilt;
    cranium.position.set(0, 0.52, 0.02);
    cranium.material = this.headTopMat;
    this.shadowGen.addShadowCaster(cranium);

    const snout = this.trackPersist(
      MeshBuilder.CreateCylinder(
        'snk-head-snout',
        { height: 0.58, diameterTop: 0.58, diameterBottom: 0.92, tessellation: 6 },
        this.scene
      )
    );
    snout.parent = headInnerTilt;
    snout.rotation.x = Math.PI / 2;
    snout.scaling.y = 0.72;
    snout.position.set(0, 0.48, 0.6);
    snout.material = this.headTopMat;
    this.shadowGen.addShadowCaster(snout);

    // Mint dorsal crown & sculpted cheek armor plates
    const crest = this.trackPersist(
      MeshBuilder.CreateBox('snk-head-crest', { width: 0.34, height: 0.14, depth: 0.72 }, this.scene)
    );
    crest.parent = headInnerTilt;
    crest.position.set(0, 0.8, 0.04);
    crest.material = this.mintMat;

    // Expressive 3D Eyes with dark pupils & crisp white specular highlights
    const scleraMat = this.trackPersist(new StandardMaterial('snk-eye-sclera', this.scene));
    scleraMat.diffuseColor = new Color3(1, 0.96, 0.84);
    scleraMat.emissiveColor = new Color3(0.42, 0.36, 0.2);

    const pupilMat = this.trackPersist(new StandardMaterial('snk-eye-pupil', this.scene));
    pupilMat.diffuseColor = new Color3(0.03, 0.04, 0.07);

    const glintMat = this.trackPersist(new StandardMaterial('snk-eye-glint', this.scene));
    glintMat.diffuseColor = new Color3(1, 1, 1);
    glintMat.emissiveColor = new Color3(1, 1, 1);

    for (const side of [-1, 1]) {
      const brow = this.trackPersist(
        MeshBuilder.CreateBox(`snk-brow-${side}`, { width: 0.26, height: 0.13, depth: 0.38 }, this.scene)
      );
      brow.parent = headInnerTilt;
      brow.position.set(side * 0.38, 0.74, 0.24);
      brow.rotation.z = side * -0.24;
      brow.material = this.mintMat;

      const eye = this.trackPersist(
        MeshBuilder.CreateSphere(`snk-eye-${side}`, { diameter: 0.28, segments: 14 }, this.scene)
      );
      eye.parent = headInnerTilt;
      eye.position.set(side * 0.41, 0.6, 0.28);
      eye.material = scleraMat;

      const pupil = this.trackPersist(
        MeshBuilder.CreateSphere(`snk-pupil-${side}`, { diameter: 0.16, segments: 10 }, this.scene)
      );
      pupil.parent = eye;
      pupil.position.set(side * 0.08, 0, 0.09);
      pupil.scaling.set(0.65, 1.15, 0.75);
      pupil.material = pupilMat;

      const glint = this.trackPersist(
        MeshBuilder.CreateSphere(`snk-glint-${side}`, { diameter: 0.065, segments: 8 }, this.scene)
      );
      glint.parent = eye;
      glint.position.set(side * 0.1, 0.06, 0.12);
      glint.material = glintMat;
    }

    // Deep Emerald Lower Jaw + Forked Coral Tongue
    const jawPivot = new TransformNode('snk-jaw-pivot', this.scene);
    jawPivot.parent = headInnerTilt;
    jawPivot.position.set(0, 0.28, -0.05);

    const lowerJaw = this.trackPersist(
      MeshBuilder.CreateBox('snk-lower-jaw', { width: 0.76, height: 0.18, depth: 0.88 }, this.scene)
    );
    lowerJaw.parent = jawPivot;
    lowerJaw.position.set(0, -0.02, 0.42);
    lowerJaw.material = this.headBellyMat;

    const tongueMat = this.trackPersist(new StandardMaterial('snk-tongue-mat', this.scene));
    tongueMat.diffuseColor = COL_HAZARD_CORAL;
    tongueMat.emissiveColor = COL_HAZARD_CORAL.scale(0.45);

    const tongueGroup = new TransformNode('snk-tongue-grp', this.scene);
    tongueGroup.parent = jawPivot;
    tongueGroup.position.set(0, 0.08, 0.8);

    const tongueStem = this.trackPersist(
      MeshBuilder.CreateBox('snk-tongue-stem', { width: 0.08, height: 0.03, depth: 0.34 }, this.scene)
    );
    tongueStem.parent = tongueGroup;
    tongueStem.position.z = 0.14;
    tongueStem.material = tongueMat;

    for (const side of [-1, 1]) {
      const fork = this.trackPersist(
        MeshBuilder.CreateBox(`snk-tfork-${side}`, { width: 0.06, height: 0.03, depth: 0.16 }, this.scene)
      );
      fork.parent = tongueGroup;
      fork.position.set(side * 0.06, 0, 0.34);
      fork.rotation.y = side * 0.45;
      fork.material = tongueMat;
    }

    // Shield Bubble & Speed Aura
    const shieldBubble = this.trackPersist(
      MeshBuilder.CreateSphere('snk-shield-bubble', { diameter: 2.1, segments: 20 }, this.scene)
    );
    shieldBubble.parent = headNode;
    shieldBubble.position.set(0, 0.52, 0.1);
    shieldBubble.material = this.shieldMat;
    shieldBubble.isVisible = false;
    shieldBubble.isPickable = false;

    const speedAuraRing = this.trackPersist(
      MeshBuilder.CreateTorus('snk-speed-ring', { diameter: 1.55, thickness: 0.09, tessellation: 24 }, this.scene)
    );
    speedAuraRing.parent = headNode;
    speedAuraRing.position.set(0, 0.48, -0.1);
    speedAuraRing.rotation.x = Math.PI / 2;
    speedAuraRing.material = this.speedAuraMat;
    speedAuraRing.isVisible = false;
    speedAuraRing.isPickable = false;

    return { headNode, headInnerTilt, jawPivot, tongueGroup, shieldBubble, speedAuraRing };
  }

  private initParticlePool(): void {
    const mat = this.trackPersist(new StandardMaterial('snk-burst-mat', this.scene));
    mat.diffuseColor = COL_FOOD_GOLD;
    mat.emissiveColor = COL_FOOD_GOLD.scale(0.85);

    for (let i = 0; i < 32; i++) {
      const m = this.trackPersist(MeshBuilder.CreatePolyhedron(`snk-p-${i}`, { type: 1, size: 0.12 }, this.scene));
      m.material = mat;
      m.isVisible = false;
      m.isPickable = false;
      m.parent = this.fxRoot;
      this.particles.push({ mesh: m, vx: 0, vy: 0, vz: 0, age: 0, maxAge: 0 });
    }
  }

  public setGraphicsQuality(quality: 'low' | 'medium' | 'high', shadowsEnabled: boolean): void {
    const on = shadowsEnabled && quality !== 'low';
    this.sunLight.shadowEnabled = on;
    this.shadowGen.useBlurExponentialShadowMap = on && quality === 'high';
    this.initPostProcessing(quality);
  }

  private clearArena(): void {
    for (const c of this.collectiblesMap.values()) {
      c.root.dispose(false, true);
    }
    this.collectiblesMap.clear();
    this.movingMeshes = [];
    this.rotatingNodes = [];
    this.trapMeshes = [];
    this.bossRoot = null;
    this.bossRingA = null;
    this.bossRingB = null;
    this.bossHazardPool = [];
    this.portalRings = [];

    this.arenaDisposables.forEach((d) => d.dispose());
    this.arenaDisposables = [];
  }

  public buildArenaForSim(sim: SnakeSimulation, playIntroSweep = true): void {
    this.clearArena();
    this.introCamTimer = playIntroSweep ? 0.85 : 0;

    const lv = sim.levelConfig.level;
    // Theme trim shifts subtly across progression tiers while keeping Slate Blue #263653 board super crisp
    const themeAccentHex =
      lv <= 5 ? '#20D99A' : lv <= 15 ? '#38BDF8' : lv <= 30 ? '#A66BFF' : '#FFB52E';
    this.tabletopTrimMat.albedoColor = Color3.FromHexString(themeAccentHex);
    this.tabletopTrimMat.emissiveColor = Color3.FromHexString(themeAccentHex).scale(0.35);

    const gridCells = sim.gridHalf * 2 + 1;
    const arenaWorldSize = gridCells * CELL_SIZE;
    const halfWorld = arenaWorldSize * 0.5;

    // Stylized Slate Blue #263653 alternating tabletop tile texture with soft perimeter AO border
    const texSize = 512;
    const gridTex = this.trackArena(new DynamicTexture('snk-floor-tex', { width: texSize, height: texSize }, this.scene, true));
    const ctx = gridTex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = '#1C2942';
    ctx.fillRect(0, 0, texSize, texSize);

    const tile = texSize / gridCells;
    for (let gx = 0; gx < gridCells; gx++) {
      for (let gz = 0; gz < gridCells; gz++) {
        ctx.fillStyle = (gx + gz) % 2 === 0 ? '#263653' : '#2D4164';
        ctx.fillRect(gx * tile + 1.5, gz * tile + 1.5, tile - 3, tile - 3);
      }
    }
    // Subtle inset ambient vignette around rim for physical depth
    const edgeGrad = ctx.createRadialGradient(256, 256, 150, 256, 256, 285);
    edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(1, 'rgba(10,16,30,0.34)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, texSize, texSize);
    gridTex.update();

    const floorMat = this.trackArena(new PBRMaterial('snk-floor-mat', this.scene));
    floorMat.albedoTexture = gridTex;
    floorMat.albedoColor = new Color3(1, 1, 1);
    floorMat.metallic = 0.14;
    floorMat.roughness = 0.48;

    // Layered Physical Tabletop Platform (Raised board with beveled apron + stepped base)
    const boardDeck = this.trackArena(
      MeshBuilder.CreateBox('snk-board-deck', { width: arenaWorldSize, height: 0.44, depth: arenaWorldSize }, this.scene)
    );
    boardDeck.position.y = -0.22;
    boardDeck.material = floorMat;
    boardDeck.receiveShadows = true;
    boardDeck.parent = this.arenaRoot;

    const upperBevel = this.trackArena(
      MeshBuilder.CreateBox(
        'snk-board-apron',
        { width: arenaWorldSize + 1.2, height: 0.72, depth: arenaWorldSize + 1.2 },
        this.scene
      )
    );
    upperBevel.position.y = -0.62;
    upperBevel.material = this.frameDarkMat;
    upperBevel.receiveShadows = true;
    upperBevel.parent = this.arenaRoot;

    const lowerPlinth = this.trackArena(
      MeshBuilder.CreateBox(
        'snk-board-plinth',
        { width: arenaWorldSize + 2.1, height: 0.9, depth: arenaWorldSize + 2.1 },
        this.scene
      )
    );
    lowerPlinth.position.y = -1.38;
    lowerPlinth.material = this.frameDarkMat;
    lowerPlinth.parent = this.arenaRoot;

    // Low readable containment edge rails (never obscuring the arena or snake!)
    const railH = 0.42;
    const railThick = 0.46;
    const railSpan = arenaWorldSize + railThick * 2;
    const railSpecs: Array<[number, number, number, number]> = [
      [0, halfWorld + railThick * 0.5, railSpan, railThick],
      [0, -halfWorld - railThick * 0.5, railSpan, railThick],
      [halfWorld + railThick * 0.5, 0, railThick, arenaWorldSize],
      [-halfWorld - railThick * 0.5, 0, railThick, arenaWorldSize],
    ];
    for (let i = 0; i < railSpecs.length; i++) {
      const [wx, wz, ww, wd] = railSpecs[i];
      const rail = this.trackArena(
        MeshBuilder.CreateBox(`snk-rail-${i}`, { width: ww, height: railH, depth: wd }, this.scene)
      );
      rail.position.set(wx, railH * 0.5 - 0.08, wz);
      rail.material = this.frameDarkMat;
      rail.receiveShadows = true;
      rail.parent = this.arenaRoot;
      this.shadowGen.addShadowCaster(rail);

      // Subtle glowing inset edge line
      const strip = this.trackArena(
        MeshBuilder.CreateBox(
          `snk-rstrip-${i}`,
          { width: ww > wd ? ww - 0.6 : 0.08, height: 0.06, depth: wd > ww ? wd - 0.6 : 0.08 },
          this.scene
        )
      );
      strip.position.set(wx, railH - 0.05, wz);
      strip.material = this.tabletopTrimMat;
      strip.parent = this.arenaRoot;
    }

    // 4 Sculpted Corner Structures (compact, tactile arcade aesthetic)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cx = sx * (halfWorld + 0.3);
        const cz = sz * (halfWorld + 0.3);
        const corner = this.trackArena(
          MeshBuilder.CreateCylinder(
            `snk-corner-${sx}-${sz}`,
            { height: 0.92, diameterTop: 0.96, diameterBottom: 1.25, tessellation: 8 },
            this.scene
          )
        );
        corner.position.set(cx, 0.25, cz);
        corner.material = this.frameDarkMat;
        corner.parent = this.arenaRoot;

        const cap = this.trackArena(
          MeshBuilder.CreateCylinder(
            `snk-ccap-${sx}-${sz}`,
            { height: 0.14, diameter: 0.72, tessellation: 8 },
            this.scene
          )
        );
        cap.position.set(cx, 0.76, cz);
        cap.material = this.tabletopTrimMat;
        cap.parent = this.arenaRoot;
      }
    }

    // Stylized floating geometric tabletop backdrop islands in the #10182B navy void
    const islandMat = this.trackArena(new PBRMaterial('snk-island-mat', this.scene));
    islandMat.albedoColor = Color3.FromHexString('#1B2740');
    islandMat.metallic = 0.35;
    islandMat.roughness = 0.55;

    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.3;
      const dist = halfWorld + 9.5 + (i % 3) * 4.2;
      const size = 2.6 + (i % 3) * 1.4;
      const h = 1.6 + (i % 4) * 1.2;
      const y = -3.8 + (i % 3) * 1.4;
      const block = this.trackArena(
        MeshBuilder.CreateCylinder(`snk-isle-${i}`, { height: h, diameterTop: size, diameterBottom: size * 0.65, tessellation: 6 }, this.scene)
      );
      block.position.set(Math.cos(ang) * dist, y, Math.sin(ang) * dist);
      block.material = islandMat;
      block.parent = this.arenaRoot;
    }

    // Maze Walls (beveled stepped blocks with subtle theme cap)
    for (let i = 0; i < sim.mazeWalls.length; i++) {
      const w = sim.mazeWalls[i];
      const block = this.trackArena(
        MeshBuilder.CreateBox(`snk-mwall-${i}`, { width: CELL_SIZE * 0.9, height: 0.74, depth: CELL_SIZE * 0.9 }, this.scene)
      );
      block.position.set(w.x * CELL_SIZE, 0.37, w.z * CELL_SIZE);
      block.material = this.frameDarkMat;
      block.parent = this.dynamicRoot;
      this.shadowGen.addShadowCaster(block);

      const cap = this.trackArena(
        MeshBuilder.CreateBox(`snk-mcap-${i}`, { width: CELL_SIZE * 0.68, height: 0.12, depth: CELL_SIZE * 0.68 }, this.scene)
      );
      cap.position.set(w.x * CELL_SIZE, 0.78, w.z * CELL_SIZE);
      cap.material = this.tabletopTrimMat;
      cap.parent = this.dynamicRoot;
    }

    // Linked Portals
    if (sim.portals) {
      const cols = [Color3.FromHexString('#38BDF8'), COL_FOOD_GOLD];
      [sim.portals.a, sim.portals.b].forEach((pt, idx) => {
        const pMat = this.trackArena(new StandardMaterial(`snk-pmat-${idx}`, this.scene));
        pMat.diffuseColor = cols[idx];
        pMat.emissiveColor = cols[idx].scale(0.8);

        const pad = this.trackArena(
          MeshBuilder.CreateCylinder(`snk-ppad-${idx}`, { height: 0.12, diameter: CELL_SIZE * 0.94, tessellation: 22 }, this.scene)
        );
        pad.position.set(pt.x * CELL_SIZE, 0.06, pt.z * CELL_SIZE);
        pad.material = this.frameDarkMat;
        pad.parent = this.dynamicRoot;

        const ring = this.trackArena(
          MeshBuilder.CreateTorus(`snk-pring-${idx}`, { diameter: CELL_SIZE * 0.92, thickness: 0.11, tessellation: 24 }, this.scene)
        );
        ring.position.set(pt.x * CELL_SIZE, 0.68, pt.z * CELL_SIZE);
        ring.rotation.x = Math.PI / 2;
        ring.material = pMat;
        ring.parent = this.dynamicRoot;
        this.portalRings.push(ring);
      });
    }

    // Moving Obstacles (Coral Red #FF5265 hazards)
    for (const m of sim.movingObstacles) {
      const pillar = this.trackArena(
        MeshBuilder.CreateCylinder(`snk-mov-${m.id}`, { height: 0.88, diameterTop: CELL_SIZE * 0.64, diameterBottom: CELL_SIZE * 0.84, tessellation: 12 }, this.scene)
      );
      pillar.material = this.hazardMat;
      pillar.parent = this.dynamicRoot;
      this.shadowGen.addShadowCaster(pillar);
      this.movingMeshes.push(pillar);
    }

    // Rotating Blade Arms
    for (const r of sim.rotatingObstacles) {
      const pivot = this.trackArena(new TransformNode(`snk-rot-${r.id}`, this.scene));
      pivot.parent = this.dynamicRoot;
      pivot.position.set(r.centerX * CELL_SIZE, 0.44, r.centerZ * CELL_SIZE);

      const hub = this.trackArena(
        MeshBuilder.CreateCylinder(`snk-rhub-${r.id}`, { height: 0.94, diameter: 0.85, tessellation: 16 }, this.scene)
      );
      hub.parent = pivot;
      hub.material = this.frameDarkMat;

      const blade = this.trackArena(
        MeshBuilder.CreateBox(`snk-rblade-${r.id}`, { width: r.armLength * 2 * CELL_SIZE, height: 0.34, depth: 0.36 }, this.scene)
      );
      blade.parent = pivot;
      blade.material = this.hazardMat;
      this.shadowGen.addShadowCaster(blade);
      this.rotatingNodes.push(pivot);
    }

    // Periodic Traps
    for (const t of sim.traps) {
      const mat = this.trackArena(new StandardMaterial(`snk-trap-mat-${t.id}`, this.scene));
      mat.diffuseColor = new Color3(0.24, 0.32, 0.46);

      const tileMesh = this.trackArena(
        MeshBuilder.CreateBox(`snk-trap-${t.id}`, { width: CELL_SIZE * 0.84, height: 0.14, depth: CELL_SIZE * 0.84 }, this.scene)
      );
      tileMesh.position.set(t.x * CELL_SIZE, 0.07, t.z * CELL_SIZE);
      tileMesh.material = mat;
      tileMesh.parent = this.dynamicRoot;
      this.trapMeshes.push({ mesh: tileMesh, mat });
    }

    // Sentinel Boss
    if (sim.boss.active) {
      const bRoot = this.trackArena(new TransformNode('snk-boss-root', this.scene));
      bRoot.parent = this.dynamicRoot;
      bRoot.position.set(0, 4.4, 0);

      const core = this.trackArena(MeshBuilder.CreatePolyhedron('snk-boss-core', { type: 1, size: 1.05 }, this.scene));
      core.parent = bRoot;
      core.material = this.hazardMat;

      const ringA = this.trackArena(
        MeshBuilder.CreateTorus('snk-boss-rA', { diameter: 2.9, thickness: 0.16, tessellation: 28 }, this.scene)
      );
      ringA.parent = bRoot;
      ringA.material = this.collectibleMats.get('golden')!;

      const ringB = this.trackArena(
        MeshBuilder.CreateTorus('snk-boss-rB', { diameter: 2.2, thickness: 0.14, tessellation: 24 }, this.scene)
      );
      ringB.parent = bRoot;
      ringB.rotation.x = Math.PI / 2;
      ringB.material = this.frameDarkMat;

      this.bossRoot = bRoot;
      this.bossRingA = ringA;
      this.bossRingB = ringB;

      for (let i = 0; i < 16; i++) {
        const hm = this.trackArena(new StandardMaterial(`snk-bhz-mat-${i}`, this.scene));
        const mesh = this.trackArena(
          MeshBuilder.CreateBox(`snk-bhz-${i}`, { width: CELL_SIZE * 0.86, height: 0.14, depth: CELL_SIZE * 0.86 }, this.scene)
        );
        mesh.parent = this.dynamicRoot;
        mesh.material = hm;
        mesh.isVisible = false;
        this.bossHazardPool.push({ mesh, mat: hm });
      }
    }

    this.headYaw = DIR_YAW[sim.direction];
    this.headNode.rotation.y = this.headYaw;
  }

  public spawnBurst(gridX: number, gridZ: number, colorHex: string, count = 12): void {
    const mat = this.particles[0]?.mesh.material as StandardMaterial | undefined;
    if (mat) {
      const col = Color3.FromHexString(colorHex);
      mat.diffuseColor = col;
      mat.emissiveColor = col.scale(0.85);
    }

    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      p.mesh.position.set(gridX * CELL_SIZE, 0.58, gridZ * CELL_SIZE);
      p.mesh.scaling.setAll(1);
      p.mesh.isVisible = true;
      p.vx = Math.cos(ang) * (2.0 + Math.random() * 2.1);
      p.vy = 1.8 + Math.random() * 2.4;
      p.vz = Math.sin(ang) * (2.0 + Math.random() * 2.1);
      p.age = 0;
      p.maxAge = 0.4 + Math.random() * 0.18;
    }
  }

  public triggerShake(intensity = 0.22): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = 0.24;
  }

  private createCollectibleMesh(item: CollectibleItem): CollectibleVisual {
    const root = new TransformNode(`snk-item-${item.id}`, this.scene);
    root.parent = this.dynamicRoot;
    root.position.set(item.visualX * CELL_SIZE, 0, item.visualZ * CELL_SIZE);

    // Subtle soft glowing floor marker disc under food/collectibles
    const basePad = MeshBuilder.CreateDisc(`snk-ipad-${item.id}`, { radius: 0.44, tessellation: 20 }, this.scene);
    basePad.parent = root;
    basePad.rotation.x = Math.PI / 2;
    basePad.position.y = 0.025;
    basePad.material = this.foodBaseMat;
    basePad.isPickable = false;

    const mat = this.collectibleMats.get(item.type) ?? this.collectibleMats.get('normal')!;
    const core = new TransformNode(`snk-icore-${item.id}`, this.scene);
    core.parent = root;
    core.position.y = 0.58;

    let ring: Mesh | null = null;

    if (item.type === 'normal') {
      // Faceted Golden-Orange energy crystal fruit + Mint stem leaf
      const gem = MeshBuilder.CreatePolyhedron(`snk-gem-${item.id}`, { type: 2, size: 0.36 }, this.scene);
      gem.parent = core;
      gem.material = mat;
      this.shadowGen.addShadowCaster(gem);

      const leaf = MeshBuilder.CreateBox(`snk-leaf-${item.id}`, { width: 0.18, height: 0.06, depth: 0.26 }, this.scene);
      leaf.parent = core;
      leaf.position.set(0.08, 0.34, 0);
      leaf.rotation.z = 0.38;
      leaf.material = this.mintMat;
    } else if (item.type === 'golden') {
      const gem = MeshBuilder.CreatePolyhedron(`snk-gem-${item.id}`, { type: 1, size: 0.42 }, this.scene);
      gem.parent = core;
      gem.material = mat;
      this.shadowGen.addShadowCaster(gem);

      ring = MeshBuilder.CreateTorus(`snk-iring-${item.id}`, { diameter: 0.98, thickness: 0.075, tessellation: 20 }, this.scene);
      ring.parent = core;
      ring.rotation.x = Math.PI / 2;
      ring.material = mat;
    } else if (item.type === 'speed') {
      // Stylized 3D Lightning Chevron Bolt
      const upper = MeshBuilder.CreateBox(`snk-bolt1-${item.id}`, { width: 0.2, height: 0.44, depth: 0.14 }, this.scene);
      upper.parent = core;
      upper.position.set(-0.08, 0.12, 0);
      upper.rotation.z = -0.35;
      upper.material = mat;
      const lower = MeshBuilder.CreateBox(`snk-bolt2-${item.id}`, { width: 0.18, height: 0.44, depth: 0.14 }, this.scene);
      lower.parent = core;
      lower.position.set(0.08, -0.14, 0);
      lower.rotation.z = -0.35;
      lower.material = mat;
    } else if (item.type === 'shield') {
      const hex = MeshBuilder.CreateCylinder(`snk-sh-${item.id}`, { height: 0.18, diameter: 0.62, tessellation: 6 }, this.scene);
      hex.parent = core;
      hex.rotation.x = Math.PI / 2;
      hex.material = mat;
      ring = MeshBuilder.CreateTorus(`snk-iring-${item.id}`, { diameter: 0.9, thickness: 0.08, tessellation: 20 }, this.scene);
      ring.parent = core;
      ring.material = mat;
    } else if (item.type === 'multiplier') {
      // Dual crossed 3D Star/Diamond Crown (2x Multiplier)
      const a = MeshBuilder.CreateBox(`snk-m1-${item.id}`, { width: 0.44, height: 0.44, depth: 0.14 }, this.scene);
      a.parent = core;
      a.rotation.z = Math.PI / 4;
      a.material = mat;
      const b = MeshBuilder.CreateBox(`snk-m2-${item.id}`, { width: 0.44, height: 0.44, depth: 0.14 }, this.scene);
      b.parent = core;
      b.rotation.y = Math.PI / 2;
      b.rotation.z = Math.PI / 4;
      b.material = mat;
    } else if (item.type === 'slowmo') {
      // 3D Chrono Hourglass
      const topCone = MeshBuilder.CreateCylinder(`snk-sl1-${item.id}`, { height: 0.34, diameterTop: 0.5, diameterBottom: 0.08, tessellation: 12 }, this.scene);
      topCone.parent = core;
      topCone.position.y = 0.17;
      topCone.material = mat;
      const botCone = MeshBuilder.CreateCylinder(`snk-sl2-${item.id}`, { height: 0.34, diameterTop: 0.08, diameterBottom: 0.5, tessellation: 12 }, this.scene);
      botCone.parent = core;
      botCone.position.y = -0.17;
      botCone.material = mat;
    } else {
      // 3D Horseshoe Magnet
      const arc = MeshBuilder.CreateTorus(`snk-mg0-${item.id}`, { diameter: 0.56, thickness: 0.15, tessellation: 18 }, this.scene);
      arc.parent = core;
      arc.scaling.y = 1.15;
      arc.material = mat;
      for (const sx of [-0.26, 0.26]) {
        const tip = MeshBuilder.CreateBox(`snk-mgt-${item.id}-${sx}`, { width: 0.16, height: 0.22, depth: 0.16 }, this.scene);
        tip.parent = core;
        tip.position.set(sx, -0.24, 0);
        tip.material = this.metallicSilverMat;
      }
    }

    return { id: item.id, type: item.type, root, core, ring, basePad };
  }

  public update(
    dt: number,
    elapsedSec: number,
    sim: SnakeSimulation | null,
    cameraStyle: CameraStyle,
    aspectRatio: number,
    isStartPreview: boolean,
    isPaused = false
  ): void {
    if (this.disposed) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    // Burst Particles
    if (!isPaused) {
      for (const p of this.particles) {
        if (!p.mesh.isVisible) continue;
        p.age += safeDt;
        if (p.age >= p.maxAge) {
          p.mesh.isVisible = false;
          continue;
        }
        p.vy -= 10 * safeDt;
        p.mesh.position.x += p.vx * safeDt;
        p.mesh.position.y += p.vy * safeDt;
        p.mesh.position.z += p.vz * safeDt;
        p.mesh.scaling.setAll(Math.max(0.05, 1 - p.age / p.maxAge));
      }
    }

    // Lobby Start Preview: living continuous 3D snake gliding calmly across the tabletop board
    if (isStartPreview || !sim) {
      const previewSpine: InterpolatedSegment[] = [];
      const count = 14;
      for (let i = 0; i < count; i++) {
        const th = elapsedSec * 1.15 - i * 0.26;
        previewSpine.push({
          x: Math.cos(th) * 4.4,
          z: Math.sin(th * 1.1) * 3.1,
        });
      }
      this.updateContinuousSnakeTube(previewSpine, elapsedSec, 0, false);

      const pHead = previewSpine[0];
      const pNext = previewSpine[1];
      const yaw = Math.atan2(pHead.x - pNext.x, pHead.z - pNext.z);
      this.headNode.position.set(pHead.x * CELL_SIZE, Math.sin(elapsedSec * 2.4) * 0.04, pHead.z * CELL_SIZE);
      this.headNode.rotation.y = yaw;
      this.headInnerTilt.rotation.z = Math.sin(elapsedSec * 2.4) * 0.05;
      this.jawPivot.rotation.x = Math.max(0, Math.sin(elapsedSec * 2.2) * 0.14);
      this.tongueGroup.scaling.z = 0.7 + Math.max(0, Math.sin(elapsedSec * 6)) * 0.45;
      this.shieldBubble.isVisible = false;
      this.speedAuraRing.isVisible = false;

      const cam = this.scene.activeCamera;
      if (cam) {
        const dist = aspectRatio < 0.9 ? 17.5 : 14.5;
        const desired = new Vector3(Math.sin(elapsedSec * 0.22) * 4.5, dist * 0.78, -dist * 0.85);
        Vector3.LerpToRef(this.camPos, desired, Math.min(1, safeDt * 4), this.camPos);
        Vector3.LerpToRef(this.camLook, new Vector3(0, 0.2, 0), Math.min(1, safeDt * 4), this.camLook);
        cam.position.copyFrom(this.camPos);
        if ('setTarget' in cam) (cam as { setTarget: (v: Vector3) => void }).setTarget(this.camLook);
      }
      return;
    }

    // Active Gameplay & Paused Continuous 3D Snake Rendering
    const spine = sim.getSmoothSpinePoints(3);
    this.updateContinuousSnakeTube(spine, elapsedSec, sim.eatPulseTimer, isPaused);

    const head = spine[0];
    const headWorldX = head.x * CELL_SIZE;
    const headWorldZ = head.z * CELL_SIZE;

    const targetYaw = DIR_YAW[sim.direction] + sim.getTurnAnticipationOffset();
    this.headYaw += shortestAngleDiff(this.headYaw, targetYaw) * Math.min(1, safeDt * 18);
    this.headNode.position.set(headWorldX, Math.sin(elapsedSec * 3.2) * 0.03, headWorldZ);
    this.headNode.rotation.y = this.headYaw;
    this.headInnerTilt.rotation.z = -sim.getTurnAnticipationOffset() * 0.75;
    this.jawPivot.rotation.x = sim.mouthOpenAmt * 0.42;
    this.tongueGroup.scaling.z = 0.75 + Math.max(0, Math.sin(elapsedSec * 8)) * 0.4;
    this.headAccentLight.position.set(headWorldX, 2.2, headWorldZ);

    // Shield & Speed Rush visuals
    if (sim.shieldRemainingSec > 0) {
      this.shieldBubble.isVisible = true;
      this.shieldBubble.scaling.setAll(1 + Math.sin(elapsedSec * 7) * 0.04);
    } else {
      this.shieldBubble.isVisible = false;
    }
    if (sim.speedRushRemainingSec > 0) {
      this.speedAuraRing.isVisible = true;
      this.speedAuraRing.rotation.z += safeDt * 6;
    } else {
      this.speedAuraRing.isVisible = false;
    }

    // Sync Collectibles
    const liveIds = new Set<number>();
    for (const c of sim.collectibles) {
      liveIds.add(c.id);
      let vis = this.collectiblesMap.get(c.id);
      if (!vis) {
        vis = this.createCollectibleMesh(c);
        this.collectiblesMap.set(c.id, vis);
      }
      vis.root.position.set(c.visualX * CELL_SIZE, 0, c.visualZ * CELL_SIZE);
      if (!isPaused) {
        vis.core.position.y = 0.58 + Math.sin(elapsedSec * 3.2 + c.id) * 0.12;
        vis.core.rotation.y += safeDt * 2.0;
        if (vis.ring) vis.ring.rotation.y -= safeDt * 2.8;
      }
    }
    for (const [id, vis] of this.collectiblesMap.entries()) {
      if (!liveIds.has(id)) {
        vis.root.dispose(false, true);
        this.collectiblesMap.delete(id);
      }
    }

    // Portals, Moving Obstacles, Rotating Arms, Traps, Boss
    if (!isPaused) {
      for (let i = 0; i < this.portalRings.length; i++) {
        this.portalRings[i].rotation.y += safeDt * (i === 0 ? 2.4 : -2.4);
      }
    }
    for (let i = 0; i < sim.movingObstacles.length; i++) {
      const m = sim.movingObstacles[i];
      const mesh = this.movingMeshes[i];
      if (mesh) mesh.position.set(m.currentX * CELL_SIZE, 0.44, m.currentZ * CELL_SIZE);
    }
    for (let i = 0; i < sim.rotatingObstacles.length; i++) {
      const r = sim.rotatingObstacles[i];
      const node = this.rotatingNodes[i];
      if (node) node.rotation.y = -r.angle;
    }
    for (let i = 0; i < sim.traps.length; i++) {
      const tr = sim.traps[i];
      const visual = this.trapMeshes[i];
      if (!visual) continue;
      if (tr.state === 'active') {
        visual.mesh.scaling.y = 4.4;
        visual.mesh.position.y = 0.34;
        visual.mat.diffuseColor = COL_HAZARD_CORAL;
        visual.mat.emissiveColor = COL_HAZARD_CORAL.scale(0.65);
      } else if (tr.state === 'warning') {
        visual.mesh.scaling.y = 1.4;
        visual.mesh.position.y = 0.11;
        visual.mat.diffuseColor = COL_FOOD_GOLD;
        visual.mat.emissiveColor = COL_FOOD_GOLD.scale(0.5);
      } else {
        visual.mesh.scaling.y = 1;
        visual.mesh.position.y = 0.07;
        visual.mat.diffuseColor = new Color3(0.24, 0.32, 0.46);
        visual.mat.emissiveColor = new Color3(0.02, 0.03, 0.06);
      }
    }

    if (sim.boss.active && this.bossRoot) {
      this.bossRoot.position.set(
        sim.boss.hoverX * CELL_SIZE,
        4.4 + Math.sin(elapsedSec * 2.2) * 0.36,
        sim.boss.hoverZ * CELL_SIZE
      );
      if (!isPaused) {
        if (this.bossRingA) this.bossRingA.rotation.y += safeDt * 1.6;
        if (this.bossRingB) this.bossRingB.rotation.z -= safeDt * 2.1;
      }
      for (let i = 0; i < this.bossHazardPool.length; i++) {
        const hz = sim.boss.hazards[i];
        const tile = this.bossHazardPool[i];
        if (!hz) {
          tile.mesh.isVisible = false;
        } else {
          tile.mesh.isVisible = true;
          tile.mesh.position.set(hz.x * CELL_SIZE, hz.state === 'active' ? 0.3 : 0.08, hz.z * CELL_SIZE);
          tile.mesh.scaling.y = hz.state === 'active' ? 3.8 : 1;
          if (hz.state === 'active') {
            tile.mat.diffuseColor = COL_HAZARD_CORAL;
            tile.mat.emissiveColor = COL_HAZARD_CORAL.scale(0.75);
          } else {
            tile.mat.diffuseColor = COL_FOOD_GOLD;
            tile.mat.emissiveColor = COL_FOOD_GOLD.scale(0.5);
          }
        }
      }
    }

    // Smooth Stable Camera Framing + Subtle Intro Sweep
    if (this.introCamTimer > 0 && !isPaused) {
      this.introCamTimer = Math.max(0, this.introCamTimer - safeDt);
    }
    if (this.shakeTimer > 0 && !isPaused) {
      this.shakeTimer = Math.max(0, this.shakeTimer - safeDt);
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }

    const cam = this.scene.activeCamera;
    if (cam) {
      const portraitExtra = aspectRatio < 0.9 ? (1 - aspectRatio) * 12.5 : 0;
      const arenaRadius = sim.gridHalf * CELL_SIZE;
      const introLift = this.introCamTimer > 0 ? (this.introCamTimer / 0.85) * 4.5 : 0;
      let desiredPos: Vector3;
      let desiredLook: Vector3;
      let targetFov = aspectRatio < 0.9 ? 0.92 : 0.72;

      if (cameraStyle === 'topdown') {
        desiredPos = new Vector3(0, arenaRadius * 2.15 + portraitExtra + introLift, -1.6);
        desiredLook = new Vector3(0, 0, 0);
      } else if (cameraStyle === 'follow') {
        const backX = -Math.sin(this.headYaw) * (7.8 + portraitExtra * 0.35);
        const backZ = -Math.cos(this.headYaw) * (7.8 + portraitExtra * 0.35);
        desiredPos = new Vector3(headWorldX + backX, 6.8 + portraitExtra * 0.2 + introLift * 0.5, headWorldZ + backZ);
        desiredLook = new Vector3(
          headWorldX + Math.sin(this.headYaw) * 3.8,
          0.5,
          headWorldZ + Math.cos(this.headYaw) * 3.8
        );
        targetFov = aspectRatio < 0.9 ? 0.94 : 0.78;
      } else {
        // Stable Angled Top-Down 3D Board Framing (keeps full playable area readable without dizzying turn shifts)
        desiredPos = new Vector3(
          headWorldX * 0.14,
          arenaRadius * 1.56 + 4.4 + portraitExtra * 0.55 + introLift,
          headWorldZ * 0.12 - (arenaRadius * 1.38 + portraitExtra * 0.6)
        );
        desiredLook = new Vector3(headWorldX * 0.16, -0.2, headWorldZ * 0.16);
      }

      const blend = Math.min(1, safeDt * 5.8);
      Vector3.LerpToRef(this.camPos, desiredPos, blend, this.camPos);
      Vector3.LerpToRef(this.camLook, desiredLook, blend, this.camLook);

      if (this.shakeTimer > 0 && this.shakeIntensity > 0) {
        const mag = this.shakeIntensity * (this.shakeTimer / 0.24);
        cam.position.set(
          this.camPos.x + (Math.random() - 0.5) * mag * 2,
          this.camPos.y + (Math.random() - 0.5) * mag,
          this.camPos.z
        );
      } else {
        cam.position.copyFrom(this.camPos);
      }
      if ('setTarget' in cam) (cam as { setTarget: (v: Vector3) => void }).setTarget(this.camLook);
      cam.fov += (targetFov - cam.fov) * Math.min(1, safeDt * 6);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.pipeline?.dispose();
    this.pipeline = null;
    this.clearArena();
    this.persistentDisposables.forEach((d) => d.dispose());
    this.persistentDisposables = [];
    this.arenaRoot.dispose();
    this.snakeRoot.dispose();
    this.dynamicRoot.dispose();
    this.fxRoot.dispose();
  }
}
