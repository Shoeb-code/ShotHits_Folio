import {
  Color3,
  Color4,
  DirectionalLight,
  DynamicTexture,
  HemisphericLight,
  Material,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  PointLight,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { CELL_SIZE, SnakeSimulation } from '../engine/SnakeSimulation.js';
import type { CameraStyle, CollectibleItem, CollectibleType, Direction } from '../types.js';

const MAX_SNAKE_SEGMENTS = 140;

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
  core: Mesh;
  ring: Mesh | null;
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

export class SnakeScene {
  private hemiLight: HemisphericLight;
  private sunLight: DirectionalLight;
  private headAccentLight: PointLight;
  private shadowGen: ShadowGenerator;

  private arenaRoot: TransformNode;
  private snakeRoot: TransformNode;
  private dynamicRoot: TransformNode;
  private fxRoot: TransformNode;

  // Multi-part living 3D snake rig
  private headNode: TransformNode;
  private jawPivot: TransformNode;
  private tongueNode: Mesh;
  private shieldBubble: Mesh;
  private speedAuraRing: Mesh;
  private bodySegments: Mesh[] = [];
  private bodyRidges: Mesh[] = [];
  private headYaw = Math.PI * 0.5;
  private previewSegments: Array<{ x: number; z: number }> = [];

  // Pooled/reusable materials
  private scaleMatA: PBRMaterial;
  private scaleMatB: PBRMaterial;
  private headGoldMat: PBRMaterial;
  private darkTrimMat: PBRMaterial;
  private hazardMat: PBRMaterial;
  private warningMat: StandardMaterial;
  private trapActiveMat: StandardMaterial;
  private shieldMat: PBRMaterial;
  private speedAuraMat: StandardMaterial;
  private collectibleMats = new Map<CollectibleType, PBRMaterial>();

  // Dynamic arena nodes rebuilt per level/mode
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

  private camPos = new Vector3(0, 19, -15);
  private camLook = new Vector3(0, 0, 0);
  private shakeTimer = 0;
  private shakeIntensity = 0;

  private arenaDisposables: Array<{ dispose: () => void }> = [];
  private persistentDisposables: Array<{ dispose: () => void }> = [];
  private disposed = false;

  constructor(private scene: Scene, shadowsEnabled = true) {
    this.scene.clearColor = new Color4(0.035, 0.052, 0.095, 1);

    this.arenaRoot = new TransformNode('snk-arena-root', scene);
    this.snakeRoot = new TransformNode('snk-snake-root', scene);
    this.dynamicRoot = new TransformNode('snk-dyn-root', scene);
    this.fxRoot = new TransformNode('snk-fx-root', scene);

    this.hemiLight = new HemisphericLight('snk-hemi', new Vector3(0.1, 1, -0.2), scene);
    this.hemiLight.intensity = 0.88;
    this.hemiLight.groundColor = new Color3(0.07, 0.09, 0.14);

    this.sunLight = new DirectionalLight('snk-sun', new Vector3(-0.35, -0.84, 0.42), scene);
    this.sunLight.position = new Vector3(12, 26, -14);
    this.sunLight.diffuse = new Color3(1.0, 0.96, 0.9);
    this.sunLight.intensity = 1.95;

    this.headAccentLight = new PointLight('snk-head-light', new Vector3(0, 2, 0), scene);
    this.headAccentLight.diffuse = new Color3(0.2, 0.9, 0.72);
    this.headAccentLight.intensity = 0.9;
    this.headAccentLight.range = 10;

    this.shadowGen = new ShadowGenerator(shadowsEnabled ? 1024 : 512, this.sunLight);
    this.shadowGen.useBlurExponentialShadowMap = shadowsEnabled;
    this.shadowGen.blurKernel = 10;

    // Sophisticated architectural arcade snake PBR materials
    this.scaleMatA = this.trackPersist(new PBRMaterial('snk-scale-a', scene));
    this.scaleMatA.albedoColor = new Color3(0.07, 0.68, 0.52);
    this.scaleMatA.metallic = 0.36;
    this.scaleMatA.roughness = 0.24;
    this.scaleMatA.clearCoat.isEnabled = true;
    this.scaleMatA.clearCoat.intensity = 0.85;
    this.scaleMatA.clearCoat.roughness = 0.12;

    this.scaleMatB = this.trackPersist(new PBRMaterial('snk-scale-b', scene));
    this.scaleMatB.albedoColor = new Color3(0.09, 0.26, 0.34);
    this.scaleMatB.metallic = 0.48;
    this.scaleMatB.roughness = 0.28;
    this.scaleMatB.clearCoat.isEnabled = true;
    this.scaleMatB.clearCoat.intensity = 0.65;

    this.headGoldMat = this.trackPersist(new PBRMaterial('snk-head-accent', scene));
    this.headGoldMat.albedoColor = new Color3(0.92, 0.72, 0.22);
    this.headGoldMat.metallic = 0.84;
    this.headGoldMat.roughness = 0.22;

    this.darkTrimMat = this.trackPersist(new PBRMaterial('snk-dark-trim', scene));
    this.darkTrimMat.albedoColor = new Color3(0.11, 0.14, 0.21);
    this.darkTrimMat.metallic = 0.76;
    this.darkTrimMat.roughness = 0.32;

    this.hazardMat = this.trackPersist(new PBRMaterial('snk-hazard-mat', scene));
    this.hazardMat.albedoColor = new Color3(0.82, 0.18, 0.24);
    this.hazardMat.emissiveColor = new Color3(0.45, 0.06, 0.09);
    this.hazardMat.metallic = 0.58;
    this.hazardMat.roughness = 0.26;

    this.warningMat = this.trackPersist(new StandardMaterial('snk-warn-mat', scene));
    this.warningMat.diffuseColor = new Color3(0.96, 0.65, 0.12);
    this.warningMat.emissiveColor = new Color3(0.75, 0.48, 0.08);
    this.warningMat.alpha = 0.75;

    this.trapActiveMat = this.trackPersist(new StandardMaterial('snk-trap-act-mat', scene));
    this.trapActiveMat.diffuseColor = new Color3(0.96, 0.22, 0.28);
    this.trapActiveMat.emissiveColor = new Color3(0.88, 0.14, 0.18);

    this.shieldMat = this.trackPersist(new PBRMaterial('snk-shield-mat', scene));
    this.shieldMat.albedoColor = new Color3(0.24, 0.78, 1.0);
    this.shieldMat.emissiveColor = new Color3(0.12, 0.48, 0.78);
    this.shieldMat.metallic = 0.1;
    this.shieldMat.roughness = 0.08;
    this.shieldMat.alpha = 0.28;
    this.shieldMat.transparencyMode = Material.MATERIAL_ALPHABLEND;

    this.speedAuraMat = this.trackPersist(new StandardMaterial('snk-speed-aura', scene));
    this.speedAuraMat.diffuseColor = new Color3(0.22, 0.92, 0.98);
    this.speedAuraMat.emissiveColor = new Color3(0.16, 0.84, 0.96);
    this.speedAuraMat.alpha = 0.82;

    this.initCollectibleMaterials();

    // Build detailed 3D snake rig + particle pool
    const rig = this.buildSnakeCharacter();
    this.headNode = rig.headNode;
    this.jawPivot = rig.jawPivot;
    this.tongueNode = rig.tongueNode;
    this.shieldBubble = rig.shieldBubble;
    this.speedAuraRing = rig.speedAuraRing;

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

  private initCollectibleMaterials(): void {
    const specs: Array<[CollectibleType, Color3, Color3]> = [
      ['normal', new Color3(0.14, 0.88, 0.48), new Color3(0.06, 0.44, 0.22)],
      ['golden', new Color3(1.0, 0.8, 0.16), new Color3(0.55, 0.36, 0.04)],
      ['speed', new Color3(0.14, 0.86, 0.98), new Color3(0.08, 0.48, 0.68)],
      ['shield', new Color3(0.32, 0.62, 1.0), new Color3(0.12, 0.32, 0.72)],
      ['bonus', new Color3(0.82, 0.38, 0.98), new Color3(0.42, 0.14, 0.58)],
    ];
    for (const [type, albedo, emissive] of specs) {
      const m = this.trackPersist(new PBRMaterial(`snk-food-mat-${type}`, this.scene));
      m.albedoColor = albedo;
      m.emissiveColor = emissive;
      m.metallic = 0.24;
      m.roughness = 0.12;
      m.clearCoat.isEnabled = true;
      m.clearCoat.intensity = 0.9;
      this.collectibleMats.set(type, m);
    }
  }

  private buildSnakeCharacter(): {
    headNode: TransformNode;
    jawPivot: TransformNode;
    tongueNode: Mesh;
    shieldBubble: Mesh;
    speedAuraRing: Mesh;
  } {
    const headNode = new TransformNode('snk-head-node', this.scene);
    headNode.parent = this.snakeRoot;

    // Upper Cranium + Tapered Snout + Brow Plates
    const cranium = this.trackPersist(
      MeshBuilder.CreateSphere('snk-cranium', { diameterX: 1.04, diameterY: 0.66, diameterZ: 1.24, segments: 18 }, this.scene)
    );
    cranium.parent = headNode;
    cranium.position.set(0, 0.52, 0.05);
    cranium.material = this.scaleMatA;
    this.shadowGen.addShadowCaster(cranium);

    const snout = this.trackPersist(
      MeshBuilder.CreateBox('snk-snout', { width: 0.68, height: 0.34, depth: 0.54 }, this.scene)
    );
    snout.parent = headNode;
    snout.position.set(0, 0.46, 0.48);
    snout.material = this.scaleMatA;

    const crest = this.trackPersist(
      MeshBuilder.CreateBox('snk-crest', { width: 0.24, height: 0.16, depth: 0.72 }, this.scene)
    );
    crest.parent = headNode;
    crest.position.set(0, 0.84, -0.04);
    crest.material = this.headGoldMat;

    // Distinct Glowing Optical Eyes + Vertical Pupils
    const eyeMat = this.trackPersist(new StandardMaterial('snk-eye-mat', this.scene));
    eyeMat.diffuseColor = new Color3(1, 0.88, 0.32);
    eyeMat.emissiveColor = new Color3(0.98, 0.76, 0.18);

    const pupilMat = this.trackPersist(new StandardMaterial('snk-pupil-mat', this.scene));
    pupilMat.diffuseColor = new Color3(0.02, 0.03, 0.05);

    for (const side of [-1, 1]) {
      const brow = this.trackPersist(
        MeshBuilder.CreateBox(`snk-brow-${side}`, { width: 0.24, height: 0.12, depth: 0.34 }, this.scene)
      );
      brow.parent = headNode;
      brow.position.set(side * 0.36, 0.73, 0.22);
      brow.rotation.z = side * -0.22;
      brow.material = this.scaleMatB;

      const eye = this.trackPersist(
        MeshBuilder.CreateSphere(`snk-eye-${side}`, { diameter: 0.24, segments: 12 }, this.scene)
      );
      eye.parent = headNode;
      eye.position.set(side * 0.38, 0.6, 0.26);
      eye.material = eyeMat;

      const pupil = this.trackPersist(
        MeshBuilder.CreateBox(`snk-pupil-${side}`, { width: 0.06, height: 0.15, depth: 0.08 }, this.scene)
      );
      pupil.parent = eye;
      pupil.position.set(side * 0.08, 0, 0.07);
      pupil.material = pupilMat;
    }

    // Articulated Lower Jaw + Forked Tongue
    const jawPivot = new TransformNode('snk-jaw-pivot', this.scene);
    jawPivot.parent = headNode;
    jawPivot.position.set(0, 0.34, -0.05);

    const lowerJaw = this.trackPersist(
      MeshBuilder.CreateBox('snk-lower-jaw', { width: 0.68, height: 0.18, depth: 0.78 }, this.scene)
    );
    lowerJaw.parent = jawPivot;
    lowerJaw.position.set(0, -0.04, 0.34);
    lowerJaw.material = this.scaleMatB;

    const tongueMat = this.trackPersist(new StandardMaterial('snk-tongue-mat', this.scene));
    tongueMat.diffuseColor = new Color3(0.95, 0.26, 0.38);
    tongueMat.emissiveColor = new Color3(0.55, 0.08, 0.16);

    const tongueNode = this.trackPersist(
      MeshBuilder.CreateBox('snk-tongue', { width: 0.12, height: 0.04, depth: 0.42 }, this.scene)
    );
    tongueNode.parent = jawPivot;
    tongueNode.position.set(0, 0.06, 0.65);
    tongueNode.material = tongueMat;

    // Protective Shield Bubble + Speed Rush Aura
    const shieldBubble = this.trackPersist(
      MeshBuilder.CreateSphere('snk-shield-bubble', { diameter: 2.15, segments: 20 }, this.scene)
    );
    shieldBubble.parent = headNode;
    shieldBubble.position.set(0, 0.52, 0.05);
    shieldBubble.material = this.shieldMat;
    shieldBubble.isVisible = false;
    shieldBubble.isPickable = false;

    const speedAuraRing = this.trackPersist(
      MeshBuilder.CreateTorus('snk-speed-ring', { diameter: 1.55, thickness: 0.1, tessellation: 24 }, this.scene)
    );
    speedAuraRing.parent = headNode;
    speedAuraRing.position.set(0, 0.5, -0.2);
    speedAuraRing.rotation.x = Math.PI / 2;
    speedAuraRing.material = this.speedAuraMat;
    speedAuraRing.isVisible = false;
    speedAuraRing.isPickable = false;

    // Pre-pooled 140 Connected Scaled Body Segments + Dorsal Ridges (zero runtime allocations!)
    const segGeo = this.trackPersist(
      MeshBuilder.CreateSphere('snk-seg-proto', { diameter: 1.0, segments: 14 }, this.scene)
    );
    segGeo.isVisible = false;

    for (let i = 0; i < MAX_SNAKE_SEGMENTS; i++) {
      const seg = this.trackPersist(segGeo.clone(`snk-body-${i}`));
      seg.parent = this.snakeRoot;
      seg.material = i % 2 === 0 ? this.scaleMatB : this.scaleMatA;
      seg.isVisible = false;
      seg.isPickable = false;
      this.shadowGen.addShadowCaster(seg);
      this.bodySegments.push(seg);

      const ridge = this.trackPersist(
        MeshBuilder.CreateBox(`snk-ridge-${i}`, { width: 0.22, height: 0.16, depth: 0.36 }, this.scene)
      );
      ridge.parent = seg;
      ridge.position.set(0, 0.44, 0);
      ridge.material = i % 3 === 0 ? this.headGoldMat : this.darkTrimMat;
      ridge.isPickable = false;
      this.bodyRidges.push(ridge);
    }

    return { headNode, jawPivot, tongueNode, shieldBubble, speedAuraRing };
  }

  private initParticlePool(): void {
    const mat = this.trackPersist(new StandardMaterial('snk-burst-mat', this.scene));
    mat.diffuseColor = new Color3(1, 0.85, 0.28);
    mat.emissiveColor = new Color3(0.95, 0.72, 0.2);

    for (let i = 0; i < 36; i++) {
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

  public buildArenaForSim(sim: SnakeSimulation): void {
    this.clearArena();

    const gridCells = sim.gridHalf * 2 + 1;
    const arenaWorldSize = gridCells * CELL_SIZE;
    const halfWorld = arenaWorldSize * 0.5;

    // Studio sky backdrop dome
    const bgMat = this.trackArena(new StandardMaterial('snk-sky-mat', this.scene));
    bgMat.diffuseColor = new Color3(0.03, 0.05, 0.09);
    bgMat.emissiveColor = new Color3(0.025, 0.045, 0.085);
    bgMat.disableLighting = true;
    bgMat.backFaceCulling = false;

    const sky = this.trackArena(MeshBuilder.CreateSphere('snk-sky', { diameter: 140, segments: 14 }, this.scene));
    sky.material = bgMat;
    sky.isPickable = false;
    sky.parent = this.arenaRoot;

    // High-contrast subtle slate/titanium chessboard grid texture
    const texSize = 512;
    const gridTex = this.trackArena(new DynamicTexture('snk-floor-tex', { width: texSize, height: texSize }, this.scene, true));
    const ctx = gridTex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = '#0D1322';
    ctx.fillRect(0, 0, texSize, texSize);

    const tile = texSize / gridCells;
    for (let gx = 0; gx < gridCells; gx++) {
      for (let gz = 0; gz < gridCells; gz++) {
        ctx.fillStyle = (gx + gz) % 2 === 0 ? '#111A2E' : '#0E1628';
        ctx.fillRect(gx * tile + 1, gz * tile + 1, tile - 2, tile - 2);
      }
    }
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, texSize - 4, texSize - 4);
    gridTex.update();

    const floorMat = this.trackArena(new PBRMaterial('snk-floor-mat', this.scene));
    floorMat.albedoTexture = gridTex;
    floorMat.albedoColor = new Color3(1, 1, 1);
    floorMat.metallic = 0.25;
    floorMat.roughness = 0.48;

    const floor = this.trackArena(
      MeshBuilder.CreateBox('snk-floor', { width: arenaWorldSize, height: 0.6, depth: arenaWorldSize }, this.scene)
    );
    floor.position.y = -0.3;
    floor.material = floorMat;
    floor.receiveShadows = true;
    floor.parent = this.arenaRoot;

    // Perimeter metallic containment walls + corner beacon pylons
    const wallH = 1.05;
    const wallThick = 0.72;
    const wallSpan = arenaWorldSize + wallThick * 2;
    const wallSpecs: Array<[number, number, number, number]> = [
      [0, halfWorld + wallThick * 0.5, wallSpan, wallThick],
      [0, -halfWorld - wallThick * 0.5, wallSpan, wallThick],
      [halfWorld + wallThick * 0.5, 0, wallThick, arenaWorldSize],
      [-halfWorld - wallThick * 0.5, 0, wallThick, arenaWorldSize],
    ];
    for (let i = 0; i < wallSpecs.length; i++) {
      const [wx, wz, ww, wd] = wallSpecs[i];
      const wall = this.trackArena(
        MeshBuilder.CreateBox(`snk-wall-${i}`, { width: ww, height: wallH, depth: wd }, this.scene)
      );
      wall.position.set(wx, wallH * 0.5 - 0.1, wz);
      wall.material = this.darkTrimMat;
      wall.receiveShadows = true;
      wall.parent = this.arenaRoot;
      this.shadowGen.addShadowCaster(wall);
    }

    const cornerGlowMat = this.trackArena(new StandardMaterial('snk-corner-glow', this.scene));
    cornerGlowMat.diffuseColor = new Color3(0.2, 0.85, 0.96);
    cornerGlowMat.emissiveColor = new Color3(0.12, 0.62, 0.76);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pylon = this.trackArena(
          MeshBuilder.CreateBox(`snk-pylon-${sx}-${sz}`, { width: 1.15, height: 1.75, depth: 1.15 }, this.scene)
        );
        pylon.position.set(sx * (halfWorld + 0.36), 0.78, sz * (halfWorld + 0.36));
        pylon.material = this.darkTrimMat;
        pylon.parent = this.arenaRoot;

        const crown = this.trackArena(
          MeshBuilder.CreateBox(`snk-pylon-cap-${sx}-${sz}`, { width: 0.8, height: 0.22, depth: 0.8 }, this.scene)
        );
        crown.position.set(sx * (halfWorld + 0.36), 1.72, sz * (halfWorld + 0.36));
        crown.material = cornerGlowMat;
        crown.parent = this.arenaRoot;
      }
    }

    // Distant horizon monoliths around the floating arena for depth
    const horizonMat = this.trackArena(new PBRMaterial('snk-horizon-mat', this.scene));
    horizonMat.albedoColor = new Color3(0.08, 0.11, 0.18);
    horizonMat.metallic = 0.6;
    horizonMat.roughness = 0.42;

    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + 0.2;
      const dist = halfWorld + 11 + (i % 3) * 4;
      const h = 10 + (i % 4) * 5;
      const spire = this.trackArena(MeshBuilder.CreateBox(`snk-spire-${i}`, { width: 2.8, height: h, depth: 2.8 }, this.scene));
      spire.position.set(Math.cos(ang) * dist, -6 + h * 0.5, Math.sin(ang) * dist);
      spire.material = horizonMat;
      spire.parent = this.arenaRoot;
    }

    // Static Maze Walls
    for (let i = 0; i < sim.mazeWalls.length; i++) {
      const w = sim.mazeWalls[i];
      const block = this.trackArena(
        MeshBuilder.CreateBox(`snk-mwall-${i}`, { width: CELL_SIZE * 0.92, height: 0.95, depth: CELL_SIZE * 0.92 }, this.scene)
      );
      block.position.set(w.x * CELL_SIZE, 0.46, w.z * CELL_SIZE);
      block.material = this.darkTrimMat;
      block.parent = this.dynamicRoot;
      this.shadowGen.addShadowCaster(block);

      const cap = this.trackArena(
        MeshBuilder.CreateBox(`snk-mcap-${i}`, { width: CELL_SIZE * 0.72, height: 0.12, depth: CELL_SIZE * 0.72 }, this.scene)
      );
      cap.position.set(w.x * CELL_SIZE, 0.96, w.z * CELL_SIZE);
      cap.material = this.scaleMatB;
      cap.parent = this.dynamicRoot;
    }

    // Linked Teleport Portals
    if (sim.portals) {
      const cols = [new Color3(0.18, 0.78, 1.0), new Color3(0.98, 0.68, 0.18)];
      const pts = [sim.portals.a, sim.portals.b];
      pts.forEach((pt, idx) => {
        const pMat = this.trackArena(new StandardMaterial(`snk-portal-mat-${idx}`, this.scene));
        pMat.diffuseColor = cols[idx];
        pMat.emissiveColor = cols[idx].scale(0.85);

        const pad = this.trackArena(
          MeshBuilder.CreateCylinder(`snk-ppad-${idx}`, { height: 0.14, diameter: CELL_SIZE * 0.95, tessellation: 20 }, this.scene)
        );
        pad.position.set(pt.x * CELL_SIZE, 0.06, pt.z * CELL_SIZE);
        pad.material = this.darkTrimMat;
        pad.parent = this.dynamicRoot;

        const ring = this.trackArena(
          MeshBuilder.CreateTorus(`snk-pring-${idx}`, { diameter: CELL_SIZE * 0.95, thickness: 0.12, tessellation: 24 }, this.scene)
        );
        ring.position.set(pt.x * CELL_SIZE, 0.72, pt.z * CELL_SIZE);
        ring.rotation.x = Math.PI / 2;
        ring.material = pMat;
        ring.parent = this.dynamicRoot;
        this.portalRings.push(ring);
      });
    }

    // Moving Obstacles
    for (const m of sim.movingObstacles) {
      const pillar = this.trackArena(
        MeshBuilder.CreateCylinder(`snk-mov-${m.id}`, { height: 1.05, diameter: CELL_SIZE * 0.84, tessellation: 14 }, this.scene)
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
      pivot.position.set(r.centerX * CELL_SIZE, 0.55, r.centerZ * CELL_SIZE);

      const hub = this.trackArena(
        MeshBuilder.CreateCylinder(`snk-rhub-${r.id}`, { height: 1.15, diameter: 0.9, tessellation: 16 }, this.scene)
      );
      hub.parent = pivot;
      hub.material = this.darkTrimMat;

      const blade = this.trackArena(
        MeshBuilder.CreateBox(`snk-rblade-${r.id}`, { width: r.armLength * 2 * CELL_SIZE, height: 0.44, depth: 0.42 }, this.scene)
      );
      blade.parent = pivot;
      blade.material = this.hazardMat;
      this.shadowGen.addShadowCaster(blade);
      this.rotatingNodes.push(pivot);
    }

    // Periodic Traps
    for (const t of sim.traps) {
      const mat = this.trackArena(new StandardMaterial(`snk-trap-mat-${t.id}`, this.scene));
      mat.diffuseColor = new Color3(0.24, 0.28, 0.36);

      const tileMesh = this.trackArena(
        MeshBuilder.CreateBox(`snk-trap-${t.id}`, { width: CELL_SIZE * 0.86, height: 0.16, depth: CELL_SIZE * 0.86 }, this.scene)
      );
      tileMesh.position.set(t.x * CELL_SIZE, 0.08, t.z * CELL_SIZE);
      tileMesh.material = mat;
      tileMesh.parent = this.dynamicRoot;
      this.trapMeshes.push({ mesh: tileMesh, mat });
    }

    // Sentinel Boss Rig + Pre-allocated Hazard Tiles
    if (sim.boss.active) {
      const bRoot = this.trackArena(new TransformNode('snk-boss-root', this.scene));
      bRoot.parent = this.dynamicRoot;
      bRoot.position.set(0, 4.6, 0);

      const core = this.trackArena(MeshBuilder.CreatePolyhedron('snk-boss-core', { type: 1, size: 1.15 }, this.scene));
      core.parent = bRoot;
      core.material = this.hazardMat;

      const ringA = this.trackArena(
        MeshBuilder.CreateTorus('snk-boss-rA', { diameter: 3.1, thickness: 0.18, tessellation: 28 }, this.scene)
      );
      ringA.parent = bRoot;
      ringA.material = this.headGoldMat;

      const ringB = this.trackArena(
        MeshBuilder.CreateTorus('snk-boss-rB', { diameter: 2.4, thickness: 0.14, tessellation: 24 }, this.scene)
      );
      ringB.parent = bRoot;
      ringB.rotation.x = Math.PI / 2;
      ringB.material = this.darkTrimMat;

      this.bossRoot = bRoot;
      this.bossRingA = ringA;
      this.bossRingB = ringB;

      for (let i = 0; i < 16; i++) {
        const hm = this.trackArena(new StandardMaterial(`snk-bhz-mat-${i}`, this.scene));
        const mesh = this.trackArena(
          MeshBuilder.CreateBox(`snk-bhz-${i}`, { width: CELL_SIZE * 0.88, height: 0.14, depth: CELL_SIZE * 0.88 }, this.scene)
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

  public spawnBurst(gridX: number, gridZ: number, colorHex: string, count = 14): void {
    const mat = this.particles[0]?.mesh.material as StandardMaterial | undefined;
    if (mat) {
      const col = Color3.FromHexString(colorHex);
      mat.diffuseColor = col;
      mat.emissiveColor = col.scale(0.95);
    }

    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      p.mesh.position.set(gridX * CELL_SIZE, 0.65, gridZ * CELL_SIZE);
      p.mesh.scaling.setAll(1);
      p.mesh.isVisible = true;
      p.vx = Math.cos(ang) * (2.2 + Math.random() * 2.5);
      p.vy = 2.0 + Math.random() * 2.8;
      p.vz = Math.sin(ang) * (2.2 + Math.random() * 2.5);
      p.age = 0;
      p.maxAge = 0.45 + Math.random() * 0.2;
    }
  }

  public triggerShake(intensity = 0.26): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = 0.26;
  }

  private createCollectibleMesh(item: CollectibleItem): CollectibleVisual {
    const root = new TransformNode(`snk-item-${item.id}`, this.scene);
    root.parent = this.dynamicRoot;
    root.position.set(item.x * CELL_SIZE, 0.55, item.z * CELL_SIZE);

    const mat = this.collectibleMats.get(item.type)!;
    let core: Mesh;
    let ring: Mesh | null = null;

    if (item.type === 'normal') {
      core = MeshBuilder.CreatePolyhedron(`snk-icore-${item.id}`, { type: 1, size: 0.42 }, this.scene);
    } else if (item.type === 'golden') {
      core = MeshBuilder.CreatePolyhedron(`snk-icore-${item.id}`, { type: 2, size: 0.46 }, this.scene);
      ring = MeshBuilder.CreateTorus(`snk-iring-${item.id}`, { diameter: 1.05, thickness: 0.08, tessellation: 20 }, this.scene);
      ring.parent = root;
      ring.rotation.x = Math.PI / 2;
      ring.material = mat;
    } else if (item.type === 'speed') {
      core = MeshBuilder.CreateCylinder(`snk-icore-${item.id}`, { height: 0.72, diameterTop: 0.1, diameterBottom: 0.58, tessellation: 6 }, this.scene);
      core.rotation.z = Math.PI * 0.2;
    } else if (item.type === 'shield') {
      core = MeshBuilder.CreateSphere(`snk-icore-${item.id}`, { diameter: 0.62, segments: 12 }, this.scene);
      ring = MeshBuilder.CreateTorus(`snk-iring-${item.id}`, { diameter: 0.96, thickness: 0.09, tessellation: 20 }, this.scene);
      ring.parent = root;
      ring.material = mat;
    } else {
      core = MeshBuilder.CreatePolyhedron(`snk-icore-${item.id}`, { type: 3, size: 0.45 }, this.scene);
    }

    core.parent = root;
    core.material = mat;
    this.shadowGen.addShadowCaster(core);
    return { id: item.id, type: item.type, root, core, ring };
  }

  public update(
    dt: number,
    elapsedSec: number,
    sim: SnakeSimulation | null,
    cameraStyle: CameraStyle,
    aspectRatio: number,
    isStartPreview: boolean
  ): void {
    if (this.disposed) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    // Update burst particles
    for (const p of this.particles) {
      if (!p.mesh.isVisible) continue;
      p.age += safeDt;
      if (p.age >= p.maxAge) {
        p.mesh.isVisible = false;
        continue;
      }
      p.vy -= 11 * safeDt;
      p.mesh.position.x += p.vx * safeDt;
      p.mesh.position.y += p.vy * safeDt;
      p.mesh.position.z += p.vz * safeDt;
      p.mesh.scaling.setAll(Math.max(0.05, 1 - p.age / p.maxAge));
    }

    // Start menu living slithering snake showcase
    if (isStartPreview || !sim) {
      this.previewSegments = [];
      const count = 14;
      for (let i = 0; i < count; i++) {
        const theta = elapsedSec * 1.4 - i * 0.36;
        this.previewSegments.push({
          x: Math.cos(theta) * 4.4,
          z: Math.sin(theta * 1.2) * 3.1,
        });
      }
      const pHead = this.previewSegments[0];
      const pNext = this.previewSegments[1];
      const yaw = Math.atan2(pHead.x - pNext.x, pHead.z - pNext.z);
      this.headNode.position.set(pHead.x, 0, pHead.z);
      this.headNode.rotation.y = yaw;
      this.jawPivot.rotation.x = Math.max(0, Math.sin(elapsedSec * 2.5) * 0.2);
      this.shieldBubble.isVisible = false;
      this.speedAuraRing.isVisible = false;

      for (let i = 0; i < MAX_SNAKE_SEGMENTS; i++) {
        const segMesh = this.bodySegments[i];
        if (i + 1 < count) {
          const pt = this.previewSegments[i + 1];
          const taper = 0.96 - (i / count) * 0.52;
          segMesh.isVisible = true;
          segMesh.position.set(pt.x, 0.48, pt.z);
          segMesh.scaling.set(taper * 0.95, taper * 0.78, taper * 1.05);
          segMesh.rotation.y = yaw;
        } else {
          segMesh.isVisible = false;
        }
      }

      const cam = this.scene.activeCamera;
      if (cam) {
        const orbit = new Vector3(Math.sin(elapsedSec * 0.3) * 4, 8.8, -11.5);
        Vector3.LerpToRef(this.camPos, orbit, Math.min(1, safeDt * 4), this.camPos);
        Vector3.LerpToRef(this.camLook, new Vector3(0, 0.5, 0), Math.min(1, safeDt * 4), this.camLook);
        cam.position.copyFrom(this.camPos);
        if ('setTarget' in cam) (cam as { setTarget: (v: Vector3) => void }).setTarget(this.camLook);
      }
      return;
    }

    // Active Gameplay Snake Rendering
    const interp = sim.getInterpolatedSegments();
    const head = interp[0];
    const headWorldX = head.x * CELL_SIZE;
    const headWorldZ = head.z * CELL_SIZE;

    const targetYaw = DIR_YAW[sim.direction];
    this.headYaw += shortestAngleDiff(this.headYaw, targetYaw) * Math.min(1, safeDt * 18);
    this.headNode.position.set(headWorldX, Math.sin(elapsedSec * 8) * 0.03, headWorldZ);
    this.headNode.rotation.y = this.headYaw + Math.sin(elapsedSec * 9) * 0.04;
    this.jawPivot.rotation.x = sim.mouthOpenAmt * 0.42;
    this.tongueNode.scaling.z = 0.8 + Math.sin(elapsedSec * 14) * 0.25;

    this.headAccentLight.position.set(headWorldX, 2.2, headWorldZ);

    // Shield & Speed Rush visuals
    if (sim.shieldRemainingSec > 0) {
      this.shieldBubble.isVisible = true;
      const pulse = 1 + Math.sin(elapsedSec * 8) * 0.05;
      this.shieldBubble.scaling.setAll(pulse);
    } else {
      this.shieldBubble.isVisible = false;
    }

    if (sim.speedRushRemainingSec > 0) {
      this.speedAuraRing.isVisible = true;
      this.speedAuraRing.rotation.z += safeDt * 7;
    } else {
      this.speedAuraRing.isVisible = false;
    }

    // Connected Scaled Body Segments
    const totalBody = Math.min(MAX_SNAKE_SEGMENTS, Math.max(0, interp.length - 1));
    for (let i = 0; i < MAX_SNAKE_SEGMENTS; i++) {
      const segMesh = this.bodySegments[i];
      if (i < totalBody) {
        const pt = interp[i + 1];
        const frac = i / Math.max(1, totalBody);
        const taper = 0.96 - frac * 0.56;
        segMesh.isVisible = true;
        segMesh.position.set(pt.x * CELL_SIZE, 0.46, pt.z * CELL_SIZE);
        segMesh.scaling.set(taper * 0.98, taper * 0.78, taper * 1.06);

        const ahead = interp[i];
        const dx = ahead.x - pt.x;
        const dz = ahead.z - pt.z;
        if (Math.abs(dx) + Math.abs(dz) > 0.01 && Math.abs(dx) + Math.abs(dz) < 2.2) {
          segMesh.rotation.y = Math.atan2(dx, dz);
        }
      } else {
        segMesh.isVisible = false;
      }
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
      vis.root.position.set(c.x * CELL_SIZE, 0.58 + Math.sin(elapsedSec * 3.4 + c.id) * 0.14, c.z * CELL_SIZE);
      vis.core.rotation.y += safeDt * 2.2;
      if (vis.ring) vis.ring.rotation.y -= safeDt * 3.1;
    }
    for (const [id, vis] of this.collectiblesMap.entries()) {
      if (!liveIds.has(id)) {
        vis.root.dispose(false, true);
        this.collectiblesMap.delete(id);
      }
    }

    // Portal Rings
    for (let i = 0; i < this.portalRings.length; i++) {
      this.portalRings[i].rotation.y += safeDt * (i === 0 ? 2.4 : -2.4);
    }

    // Moving & Rotating Obstacles
    for (let i = 0; i < sim.movingObstacles.length; i++) {
      const m = sim.movingObstacles[i];
      const mesh = this.movingMeshes[i];
      if (mesh) mesh.position.set(m.currentX * CELL_SIZE, 0.54, m.currentZ * CELL_SIZE);
    }
    for (let i = 0; i < sim.rotatingObstacles.length; i++) {
      const r = sim.rotatingObstacles[i];
      const node = this.rotatingNodes[i];
      if (node) node.rotation.y = -r.angle;
    }

    // Periodic Traps
    for (let i = 0; i < sim.traps.length; i++) {
      const tr = sim.traps[i];
      const visual = this.trapMeshes[i];
      if (!visual) continue;
      if (tr.state === 'active') {
        visual.mesh.scaling.y = 4.6;
        visual.mesh.position.y = 0.38;
        visual.mat.diffuseColor = new Color3(0.95, 0.2, 0.25);
        visual.mat.emissiveColor = new Color3(0.85, 0.1, 0.15);
      } else if (tr.state === 'warning') {
        visual.mesh.scaling.y = 1.4;
        visual.mesh.position.y = 0.11;
        visual.mat.diffuseColor = new Color3(0.96, 0.65, 0.12);
        visual.mat.emissiveColor = new Color3(0.7, 0.45, 0.06);
      } else {
        visual.mesh.scaling.y = 1;
        visual.mesh.position.y = 0.08;
        visual.mat.diffuseColor = new Color3(0.24, 0.28, 0.36);
        visual.mat.emissiveColor = new Color3(0.02, 0.02, 0.04);
      }
    }

    // Sentinel Boss Hover & Hazard Tiles
    if (sim.boss.active && this.bossRoot) {
      this.bossRoot.position.set(
        sim.boss.hoverX * CELL_SIZE,
        4.6 + Math.sin(elapsedSec * 2.2) * 0.4,
        sim.boss.hoverZ * CELL_SIZE
      );
      if (this.bossRingA) this.bossRingA.rotation.y += safeDt * 1.8;
      if (this.bossRingB) this.bossRingB.rotation.z -= safeDt * 2.3;

      for (let i = 0; i < this.bossHazardPool.length; i++) {
        const hz = sim.boss.hazards[i];
        const tile = this.bossHazardPool[i];
        if (!hz) {
          tile.mesh.isVisible = false;
        } else {
          tile.mesh.isVisible = true;
          tile.mesh.position.set(hz.x * CELL_SIZE, hz.state === 'active' ? 0.32 : 0.08, hz.z * CELL_SIZE);
          tile.mesh.scaling.y = hz.state === 'active' ? 3.8 : 1;
          if (hz.state === 'active') {
            tile.mat.diffuseColor = new Color3(0.96, 0.2, 0.26);
            tile.mat.emissiveColor = new Color3(0.9, 0.12, 0.18);
          } else {
            tile.mat.diffuseColor = new Color3(0.98, 0.7, 0.14);
            tile.mat.emissiveColor = new Color3(0.75, 0.48, 0.06);
          }
        }
      }
    }

    // 3 Camera Modes (Isometric 3D / Dynamic Follow / Classic Top-Down)
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - safeDt);
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }

    const cam = this.scene.activeCamera;
    if (cam) {
      const portraitExtra = aspectRatio < 0.9 ? (1 - aspectRatio) * 11 : 0;
      const arenaRadius = sim.gridHalf * CELL_SIZE;
      let desiredPos: Vector3;
      let desiredLook: Vector3;
      let targetFov = aspectRatio < 0.9 ? 0.94 : 0.76;

      if (cameraStyle === 'topdown') {
        desiredPos = new Vector3(headWorldX * 0.15, arenaRadius * 2.15 + portraitExtra, -0.5);
        desiredLook = new Vector3(headWorldX * 0.15, 0, headWorldZ * 0.15);
        targetFov = aspectRatio < 0.9 ? 0.98 : 0.78;
      } else if (cameraStyle === 'follow') {
        const backX = -Math.sin(this.headYaw) * (7.2 + portraitExtra * 0.35);
        const backZ = -Math.cos(this.headYaw) * (7.2 + portraitExtra * 0.35);
        desiredPos = new Vector3(headWorldX + backX, 6.4 + portraitExtra * 0.2, headWorldZ + backZ);
        desiredLook = new Vector3(
          headWorldX + Math.sin(this.headYaw) * 3.8,
          0.6,
          headWorldZ + Math.cos(this.headYaw) * 3.8
        );
        targetFov = aspectRatio < 0.9 ? 0.95 : 0.8;
      } else {
        // Isometric 3D Arcade View
        desiredPos = new Vector3(
          headWorldX * 0.32,
          arenaRadius * 1.48 + 3.2 + portraitExtra * 0.5,
          headWorldZ * 0.25 - (arenaRadius * 1.38 + portraitExtra * 0.55)
        );
        desiredLook = new Vector3(headWorldX * 0.35, 0.2, headWorldZ * 0.35);
      }

      const blend = Math.min(1, safeDt * 6.5);
      Vector3.LerpToRef(this.camPos, desiredPos, blend, this.camPos);
      Vector3.LerpToRef(this.camLook, desiredLook, blend, this.camLook);

      if (this.shakeTimer > 0 && this.shakeIntensity > 0) {
        const mag = this.shakeIntensity * (this.shakeTimer / 0.26);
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
    this.clearArena();
    this.persistentDisposables.forEach((d) => d.dispose());
    this.persistentDisposables = [];
    this.arenaRoot.dispose();
    this.snakeRoot.dispose();
    this.dynamicRoot.dispose();
    this.fxRoot.dispose();
  }
}
