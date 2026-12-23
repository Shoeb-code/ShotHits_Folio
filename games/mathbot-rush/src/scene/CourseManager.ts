import {
  Color3,
  Color4,
  DirectionalLight,
  DynamicTexture,
  HemisphericLight,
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
import type { MathLevelConfig, MathQuestion, MathWorldTheme } from '../types.js';
import { PORTAL_X } from '../engine/MathRunnerSimulation.js';

export const CHUNK_LEN = 36;
export const CHUNK_COUNT = 14;

export interface CoinItem {
  id: number;
  x: number;
  y: number;
  z: number;
  isCrystal: boolean;
  collected: boolean;
  mesh: Mesh;
}

export interface BarrierObstacle {
  z: number;
  lane: 0 | 1 | 2;
  hit: boolean;
  mesh: Mesh;
}

interface SceneryChunk {
  z: number;
  root: TransformNode;
  meshes: Mesh[];
}

interface AmbientMote {
  mesh: Mesh;
  offsetX: number;
  baseY: number;
  offsetZ: number;
  speed: number;
  phase: number;
}

interface BurstParticle {
  mesh: Mesh;
  vel: Vector3;
  life: number;
  maxLife: number;
  mat: StandardMaterial;
}

export interface LabelTransformInfo {
  name: string;
  rotY: number;
  scaleX: number;
  scaleY: number;
  uScale: number;
  vScale: number;
}

export class CourseManager {
  public readonly worldRoot: TransformNode;
  public readonly courseRoot: TransformNode;
  public readonly shadowGen: ShadowGenerator;

  public coins: CoinItem[] = [];
  public barriers: BarrierObstacle[] = [];

  private chunks: SceneryChunk[] = [];
  private skyDomeMesh: Mesh | null = null;
  private activeGateRoot: TransformNode | null = null;
  private portalMeshes: Mesh[] = [];
  private portalTextures: DynamicTexture[] = [];
  private portalMats: StandardMaterial[] = [];
  private portalRingMats: StandardMaterial[] = [];
  private portalRings: Mesh[] = [];
  private portalOuterRings: Mesh[] = [];
  private portalOrbs: Mesh[] = [];
  private activeAccentHex = '#22D3EE';

  private bossCoreRoot: TransformNode | null = null;
  private bossRings: Mesh[] = [];
  private finishPortalMesh: Mesh | null = null;

  private animatedSpinners: Array<{ node: Mesh | TransformNode; rx: number; ry: number; rz: number }> = [];
  private floaters: Array<{ node: Mesh | TransformNode; baseY: number; amp: number; speed: number; phase: number }> = [];
  private ambientMotes: AmbientMote[] = [];
  private speedStreaks: Array<{ mesh: Mesh; x: number; y: number; z: number }> = [];
  private portalBackDiscs: Mesh[] = [];
  private activeLaneHighlight: 0 | 1 | 2 = 1;

  private hemiLight: HemisphericLight;
  private sunLight: DirectionalLight;
  private accentPointLight: PointLight;
  private disposableMeshes: Mesh[] = [];
  private disposableMats: Array<StandardMaterial | PBRMaterial> = [];
  private disposableTex: DynamicTexture[] = [];
  private particlePool: BurstParticle[] = [];

  constructor(private scene: Scene, shadowsEnabled = true) {
    this.worldRoot = new TransformNode('world-root', scene);
    this.courseRoot = new TransformNode('course-root', scene);
    this.courseRoot.parent = this.worldRoot;

    this.hemiLight = new HemisphericLight('mb-hemi', new Vector3(0.15, 1, 0.25), scene);
    this.hemiLight.intensity = 0.86;
    this.hemiLight.groundColor = new Color3(0.08, 0.1, 0.16);

    this.sunLight = new DirectionalLight('mb-sun', new Vector3(-0.35, -0.82, 0.45), scene);
    this.sunLight.position = new Vector3(18, 42, -16);
    this.sunLight.diffuse = new Color3(1.0, 0.96, 0.91);
    this.sunLight.intensity = 1.85;

    this.accentPointLight = new PointLight('mb-holo-glow', new Vector3(0, 6, 10), scene);
    this.accentPointLight.intensity = 1.05;
    this.accentPointLight.range = 42;

    this.shadowGen = new ShadowGenerator(shadowsEnabled ? 1024 : 512, this.sunLight);
    this.shadowGen.useBlurExponentialShadowMap = shadowsEnabled;
    this.shadowGen.blurKernel = 12;

    this.initParticlePool();
  }

  /**
   * Unified readable 3D label surface factory.
   * Always uses CreatePlane with rotation.y = 0, positive unit scaling, uScale = 1, vScale = 1,
   * and alpha transparency from the DynamicTexture so every text/number renders upright & unmirrored
   * when viewed from the gameplay camera (-Z looking +Z).
   */
  private createReadableTextPlane(
    name: string,
    parent: TransformNode,
    width: number,
    height: number,
    texWidth: number,
    texHeight: number
  ): { mesh: Mesh; tex: DynamicTexture; mat: StandardMaterial } {
    const tex = new DynamicTexture(`${name}-tex`, { width: texWidth, height: texHeight }, this.scene, true);
    tex.hasAlpha = true;
    tex.uScale = 1;
    tex.vScale = 1;

    const mat = new StandardMaterial(`${name}-mat`, this.scene);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.useAlphaFromDiffuseTexture = true;
    mat.disableLighting = true;
    mat.backFaceCulling = true;

    const mesh = MeshBuilder.CreatePlane(name, { width, height }, this.scene);
    mesh.parent = parent;
    mesh.rotation.set(0, 0, 0);
    mesh.scaling.set(1, 1, 1);
    mesh.material = mat;

    this.disposableTex.push(tex);
    this.disposableMats.push(mat);
    this.disposableMeshes.push(mesh);

    return { mesh, tex, mat };
  }

  public getTextPlanesDiagnostics(): LabelTransformInfo[] {
    const out: LabelTransformInfo[] = [];
    for (let i = 0; i < this.portalMeshes.length; i++) {
      const m = this.portalMeshes[i];
      const tex = this.portalTextures[i] ?? null;
      if (!m || !tex) continue;
      out.push({
        name: m.name,
        rotY: m.rotation.y,
        scaleX: m.scaling.x,
        scaleY: m.scaling.y,
        uScale: tex.uScale,
        vScale: tex.vScale,
      });
    }
    return out;
  }

  private initParticlePool(): void {
    for (let i = 0; i < 64; i++) {
      const mat = new StandardMaterial(`mb-part-mat-${i}`, this.scene);
      mat.emissiveColor = new Color3(0.15, 0.9, 1);
      mat.disableLighting = true;
      const mesh = MeshBuilder.CreatePolyhedron(`mb-part-${i}`, { type: 1, size: 0.2 }, this.scene);
      mesh.material = mat;
      mesh.isVisible = false;
      this.particlePool.push({
        mesh,
        vel: Vector3.Zero(),
        life: 0,
        maxLife: 0.7,
        mat,
      });
    }
  }

  public spawnBurst(pos: Vector3, color: Color3, count = 24): void {
    let spawned = 0;
    for (const p of this.particlePool) {
      if (p.life > 0) continue;
      p.mesh.position.copyFrom(pos);
      p.mesh.position.y += 1.2;
      p.vel.set(
        (Math.random() - 0.5) * 11.5,
        3.5 + Math.random() * 6.5,
        (Math.random() - 0.5) * 11.5
      );
      p.mat.emissiveColor.copyFrom(color);
      p.maxLife = 0.65 + Math.random() * 0.4;
      p.life = p.maxLife;
      p.mesh.isVisible = true;
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  public clearCourse(): void {
    this.chunks.forEach((ch) => ch.root.dispose());
    this.chunks = [];
    this.skyDomeMesh = null;
    this.coins = [];
    this.barriers = [];
    this.portalMeshes = [];
    this.portalTextures = [];
    this.portalMats = [];
    this.portalRingMats = [];
    this.portalRings = [];
    this.portalOuterRings = [];
    this.portalOrbs = [];
    this.portalBackDiscs = [];
    this.bossRings = [];
    this.animatedSpinners = [];
    this.floaters = [];
    this.ambientMotes = [];
    this.speedStreaks = [];

    if (this.activeGateRoot) {
      this.activeGateRoot.dispose();
      this.activeGateRoot = null;
    }
    if (this.bossCoreRoot) {
      this.bossCoreRoot.dispose();
      this.bossCoreRoot = null;
    }
    this.finishPortalMesh = null;

    this.disposableMeshes.forEach((m) => m.dispose());
    this.disposableMeshes = [];
    this.disposableMats.forEach((m) => m.dispose());
    this.disposableMats = [];
    this.disposableTex.forEach((t) => t.dispose());
    this.disposableTex = [];

    for (const p of this.particlePool) {
      p.life = 0;
      p.mesh.isVisible = false;
    }
  }

  private createTrackSurfaceTexture(accentHex: string, trackRgb: [number, number, number]): DynamicTexture {
    const tex = new DynamicTexture('mb-track-surface-tex', { width: 512, height: 512 }, this.scene, true);
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    const r = Math.round(trackRgb[0] * 255);
    const g = Math.round(trackRgb[1] * 255);
    const b = Math.round(trackRgb[2] * 255);

    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle aggregate grit variation for realistic asphalt/composite depth
    for (let gIdx = 0; gIdx < 420; gIdx++) {
      const gx = (gIdx * 73) % 512;
      const gy = (gIdx * 139) % 512;
      ctx.fillStyle = gIdx % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(gx, gy, 3, 4);
    }

    // Brushed composite deck expansion joints
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    for (let y = 0; y < 512; y += 64) {
      ctx.fillRect(0, y, 512, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(0, y + 2, 512, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
    }

    // Metallic lane channel markings aligned to x = ±1.9m
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.42;
    for (const lx of [175, 337]) {
      for (let y = 12; y < 512; y += 64) {
        ctx.fillRect(lx - 3, y, 6, 34);
      }
    }

    // Crisp lane center chevrons
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.24;
    for (const cx of [90, 256, 422]) {
      for (let y = 64; y < 512; y += 128) {
        ctx.beginPath();
        ctx.moveTo(cx - 22, y + 16);
        ctx.lineTo(cx, y - 4);
        ctx.lineTo(cx + 22, y + 16);
        ctx.stroke();
      }
    }

    // Outer shoulder warning lines
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.globalAlpha = 1;
    ctx.fillRect(14, 0, 4, 512);
    ctx.fillRect(494, 0, 4, 512);
    tex.update();
    tex.vScale = 3;
    this.disposableTex.push(tex);
    return tex;
  }

  private createSkyDome(world: MathWorldTheme): void {
    const tex = new DynamicTexture('mb-skydome-tex', { width: 64, height: 256 }, this.scene, false);
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    const toRgb = (c: [number, number, number]) =>
      `rgb(${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)})`;
    grad.addColorStop(0, toRgb(world.skyTop));
    grad.addColorStop(0.55, toRgb(world.skyHorizon));
    grad.addColorStop(1, toRgb(world.fogColor));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);
    tex.update();
    this.disposableTex.push(tex);

    const mat = new StandardMaterial('mb-skydome-mat', this.scene);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    this.disposableMats.push(mat);

    const dome = MeshBuilder.CreateSphere('mb-skydome', { diameter: 420, segments: 16 }, this.scene);
    dome.material = mat;
    dome.isPickable = false;
    this.disposableMeshes.push(dome);
    this.skyDomeMesh = dome;
  }

  public buildWorld(world: MathWorldTheme, level: MathLevelConfig): { coins: CoinItem[]; barriers: BarrierObstacle[] } {
    this.clearCourse();
    this.activeAccentHex = world.accentHex;

    this.scene.clearColor = new Color4(world.skyTop[0], world.skyTop[1], world.skyTop[2], 1);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogColor = new Color3(...world.fogColor);
    this.scene.fogDensity = 0.0046;

    const accent = Color3.FromHexString(world.accentHex);
    const secondary = Color3.FromHexString(world.secondaryHex);
    this.accentPointLight.diffuse = accent;
    this.createSkyDome(world);

    const trackTex = this.createTrackSurfaceTexture(world.accentHex, world.trackColor);
    const deckMat = new PBRMaterial('mb-deck-mat', this.scene);
    deckMat.albedoTexture = trackTex;
    deckMat.albedoColor = new Color3(0.95, 0.96, 1.0);
    deckMat.metallic = 0.34;
    deckMat.roughness = 0.38;
    deckMat.clearCoat.isEnabled = true;
    deckMat.clearCoat.intensity = 0.28;
    deckMat.clearCoat.roughness = 0.26;
    this.disposableMats.push(deckMat);

    const trimMat = new PBRMaterial('mb-arch-mat', this.scene);
    trimMat.albedoColor = new Color3(
      Math.max(0.11, world.trackColor[0] * 0.72),
      Math.max(0.13, world.trackColor[1] * 0.75),
      Math.max(0.18, world.trackColor[2] * 0.88)
    );
    trimMat.metallic = 0.78;
    trimMat.roughness = 0.28;
    this.disposableMats.push(trimMat);

    // Architectural concrete/slate cladding for realistic non-glowing grounded structures
    const structureMat = new PBRMaterial('mb-struct-mat', this.scene);
    structureMat.albedoColor = new Color3(0.11, 0.13, 0.18);
    structureMat.metallic = 0.56;
    structureMat.roughness = 0.44;
    this.disposableMats.push(structureMat);

    const railMat = new StandardMaterial('mb-rail-mat', this.scene);
    railMat.diffuseColor = new Color3(...world.railColor);
    railMat.emissiveColor = accent.scale(0.58);
    this.disposableMats.push(railMat);

    const secMat = new StandardMaterial('mb-sec-mat', this.scene);
    secMat.diffuseColor = secondary;
    secMat.emissiveColor = secondary.scale(0.45);
    this.disposableMats.push(secMat);

    const coinMat = new PBRMaterial('mb-coin-mat', this.scene);
    coinMat.albedoColor = new Color3(1, 0.84, 0.2);
    coinMat.emissiveColor = new Color3(0.45, 0.3, 0.02);
    coinMat.metallic = 0.94;
    coinMat.roughness = 0.12;
    this.disposableMats.push(coinMat);

    const crystalMat = new PBRMaterial('mb-crystal-mat', this.scene);
    crystalMat.albedoColor = accent;
    crystalMat.emissiveColor = accent.scale(0.75);
    crystalMat.metallic = 0.3;
    crystalMat.roughness = 0.08;
    crystalMat.clearCoat.isEnabled = true;
    this.disposableMats.push(crystalMat);

    const barrierMat = new StandardMaterial('mb-barrier-mat', this.scene);
    barrierMat.diffuseColor = new Color3(0.98, 0.36, 0.14);
    barrierMat.emissiveColor = new Color3(0.82, 0.24, 0.04);
    barrierMat.alpha = 0.86;
    this.disposableMats.push(barrierMat);

    // Build wide, open futuristic skyway chunks with expansive distant scenery (no claustrophobic corridors)
    let coinSeq = 0;
    for (let i = 0; i < CHUNK_COUNT; i++) {
      const z = (i - 1) * CHUNK_LEN;
      const chunkRoot = new TransformNode(`mb-chunk-${i}`, this.scene);
      chunkRoot.parent = this.courseRoot;
      chunkRoot.position.set(0, 0, z);

      const meshes: Mesh[] = [];

      // Main 12m wide elevated skyway surface + underside structural keel & truss ribs
      const bridge = MeshBuilder.CreateBox(`mb-ck-br-${i}`, { width: 12.0, height: 0.65, depth: CHUNK_LEN + 0.3 }, this.scene);
      bridge.position.set(0, -0.325, 0);
      bridge.parent = chunkRoot;
      bridge.material = deckMat;
      bridge.receiveShadows = true;
      meshes.push(bridge);

      const keel = MeshBuilder.CreateBox(`mb-ck-keel-${i}`, { width: 6.8, height: 0.92, depth: CHUNK_LEN + 0.2 }, this.scene);
      keel.position.set(0, -1.06, 0);
      keel.parent = chunkRoot;
      keel.material = trimMat;
      meshes.push(keel);

      // Transverse under-deck bridge ribs for physical structural depth
      for (const rz of [-8, 8]) {
        const rib = MeshBuilder.CreateBox(`mb-ck-rib-${i}-${rz}`, { width: 12.4, height: 0.42, depth: 0.6 }, this.scene);
        rib.position.set(0, -0.82, rz);
        rib.parent = chunkRoot;
        rib.material = structureMat;
        meshes.push(rib);
      }

      // Low-profile metallic lane divider rails between the 3 lanes (x = ±1.9m)
      for (const lx of [-1.9, 1.9]) {
        const laneRail = MeshBuilder.CreateBox(
          `mb-ck-lrail-${i}-${lx}`,
          { width: 0.1, height: 0.045, depth: CHUNK_LEN },
          this.scene
        );
        laneRail.position.set(lx, 0.022, 0);
        laneRail.parent = chunkRoot;
        laneRail.material = trimMat;
        laneRail.isPickable = false;
        meshes.push(laneRail);
      }

      // Chamfered metallic road curbs + subtle recessed edge light strip
      for (const rx of [-6.08, 6.08]) {
        const curb = MeshBuilder.CreateBox(`mb-ck-curb-${i}-${rx}`, { width: 0.42, height: 0.22, depth: CHUNK_LEN + 0.2 }, this.scene);
        curb.position.set(rx, 0.08, 0);
        curb.parent = chunkRoot;
        curb.material = structureMat;
        curb.receiveShadows = true;
        meshes.push(curb);

        const edgeStrip = MeshBuilder.CreateBox(
          `mb-ck-edge-${i}-${rx}`,
          { width: 0.1, height: 0.05, depth: CHUNK_LEN },
          this.scene
        );
        edgeStrip.position.set(rx - Math.sign(rx) * 0.16, 0.2, 0);
        edgeStrip.parent = chunkRoot;
        edgeStrip.material = railMat;
        meshes.push(edgeStrip);
      }

      this.populateChunkWorldProps(world, chunkRoot, i, meshes, structureMat, trimMat, railMat, secMat);
      meshes.forEach((m) => this.disposableMeshes.push(m));
      this.chunks.push({ z, root: chunkRoot, meshes });

      if (i >= 1) {
        const laneX = PORTAL_X[(i % 3) as 0 | 1 | 2];
        for (let c = 0; c < 3; c++) {
          coinSeq += 1;
          const cz = z - 9 + c * 8;
          const isCrystal = c === 2;
          const cMesh = isCrystal
            ? MeshBuilder.CreatePolyhedron(`mb-crys-${coinSeq}`, { type: 1, size: 0.48 }, this.scene)
            : MeshBuilder.CreateCylinder(`mb-coin-${coinSeq}`, { height: 0.16, diameter: 0.82, tessellation: 18 }, this.scene);
          if (!isCrystal) cMesh.rotation.x = Math.PI / 2;
          cMesh.position.set(laneX, 1.05, cz);
          cMesh.parent = this.courseRoot;
          cMesh.material = isCrystal ? crystalMat : coinMat;
          this.disposableMeshes.push(cMesh);
          this.coins.push({ id: coinSeq, x: laneX, y: 1.05, z: cz, isCrystal, collected: false, mesh: cMesh });
        }

        if (level.hasBarriers && i % 3 === 1) {
          const bLane = ((i + 1) % 3) as 0 | 1 | 2;
          const bx = PORTAL_X[bLane];
          const bMesh = MeshBuilder.CreateBox(`mb-bar-${i}`, { width: 2.8, height: 0.82, depth: 0.36 }, this.scene);
          bMesh.position.set(bx, 0.44, z + 6);
          bMesh.parent = this.courseRoot;
          bMesh.material = barrierMat;
          this.disposableMeshes.push(bMesh);
          this.barriers.push({ z: z + 6, lane: bLane, hit: false, mesh: bMesh });
        }
      }
    }

    // Pooled ambient floating energy motes along the skyway vista
    for (let m = 0; m < 28; m++) {
      const mote = MeshBuilder.CreateSphere(`mb-mote-${m}`, { diameter: 0.22, segments: 6 }, this.scene);
      const side = m % 2 === 0 ? -1 : 1;
      const offsetX = side * (9 + (m % 7) * 3.2);
      const baseY = 2.5 + (m % 6) * 2.2;
      const offsetZ = m * 8.5;
      mote.position.set(offsetX, baseY, offsetZ);
      mote.parent = this.courseRoot;
      mote.material = m % 3 === 0 ? secMat : railMat;
      this.disposableMeshes.push(mote);
      this.ambientMotes.push({ mesh: mote, offsetX, baseY, offsetZ, speed: 1.2 + (m % 4) * 0.35, phase: m * 0.7 });
    }

    // Pooled high-speed side streaks for strong forward velocity sensation
    for (let s = 0; s < 18; s++) {
      const streak = MeshBuilder.CreateBox(`mb-streak-${s}`, { width: 0.06, height: 0.06, depth: 3.2 }, this.scene);
      const side = s % 2 === 0 ? -1 : 1;
      const sx = side * (7.2 + (s % 5) * 1.6);
      const sy = 0.7 + (s % 6) * 1.1;
      const sz = s * 11;
      streak.position.set(sx, sy, sz);
      streak.parent = this.courseRoot;
      streak.material = s % 3 === 0 ? secMat : railMat;
      streak.isPickable = false;
      this.disposableMeshes.push(streak);
      this.speedStreaks.push({ mesh: streak, x: sx, y: sy, z: sz });
    }

    this.buildHorizonLandmarks(world, accent, secondary, trimMat);
    this.buildReusableChallengeGate(accent, secondary, trimMat);
    if (level.bossQuestions > 0) {
      this.createBossDrone(accent, secondary);
    }

    const portalMat = new StandardMaterial('mb-finish-mat', this.scene);
    portalMat.diffuseColor = new Color3(0.15, 0.96, 0.65);
    portalMat.emissiveColor = new Color3(0.08, 0.82, 0.48);
    this.disposableMats.push(portalMat);

    const finishTorus = MeshBuilder.CreateTorus(
      'mb-finish-portal',
      { diameter: 10.6, thickness: 0.7, tessellation: 36 },
      this.scene
    );
    finishTorus.rotation.x = Math.PI / 2;
    finishTorus.position.set(0, 4.8, 9999);
    finishTorus.parent = this.courseRoot;
    finishTorus.material = portalMat;
    finishTorus.isVisible = false;
    this.disposableMeshes.push(finishTorus);
    this.finishPortalMesh = finishTorus;

    return { coins: this.coins, barriers: this.barriers };
  }

  private populateChunkWorldProps(
    world: MathWorldTheme,
    parent: TransformNode,
    index: number,
    meshes: Mesh[],
    structMat: PBRMaterial,
    baseMat: PBRMaterial,
    glowMat: StandardMaterial,
    secMat: StandardMaterial
  ): void {
    // Grounded architectural structures on dedicated structural piers outside the skyway (±24m to ±44m)
    for (const side of [-1, 1]) {
      const dist = 25 + ((index * 5 + (side > 0 ? 7 : 3)) % 14);
      const height = 24 + ((index * 4 + (side > 0 ? 6 : 2)) % 18);
      const baseFloorY = -12;

      // Grounded foundation pier
      const found = MeshBuilder.CreateBox(
        `mb-sky-found-${index}-${side}`,
        { width: 9.5, height: 4.5, depth: 9.5 },
        this.scene
      );
      found.position.set(side * dist, baseFloorY + 2.25, 0);
      found.parent = parent;
      found.material = baseMat;
      meshes.push(found);

      // Main stepped building mass in slate cladding
      const tower = MeshBuilder.CreateBox(
        `mb-sky-tower-${index}-${side}`,
        { width: 6.4, height, depth: 6.4 },
        this.scene
      );
      tower.position.set(side * dist, baseFloorY + 4 + height * 0.5, 0);
      tower.parent = parent;
      tower.material = structMat;
      meshes.push(tower);

      // Stepped upper crown
      const crown = MeshBuilder.CreateBox(
        `mb-sky-crown-${index}-${side}`,
        { width: 4.2, height: 4.6, depth: 4.2 },
        this.scene
      );
      crown.position.set(side * dist, baseFloorY + 4 + height + 2.2, 0);
      crown.parent = parent;
      crown.material = baseMat;
      meshes.push(crown);

      // Controlled architectural light band
      const band = MeshBuilder.CreateBox(
        `mb-sky-band-${index}-${side}`,
        { width: 6.65, height: 0.4, depth: 6.65 },
        this.scene
      );
      band.position.set(side * dist, baseFloorY + 4 + height * 0.72, 0);
      band.parent = parent;
      band.material = (index + (side > 0 ? 1 : 0)) % 2 === 0 ? glowMat : secMat;
      meshes.push(band);

      // Grounded theme monument mounted atop the side pier (no random floating geometry)
      const monX = side * (dist - 5.2);
      const monY = baseFloorY + 5.8;
      if (world.propStyle === 'crystal') {
        const plinth = MeshBuilder.CreateCylinder(
          `mb-mon-plinth-${index}-${side}`,
          { height: 2.2, diameterTop: 2.4, diameterBottom: 3.1, tessellation: 8 },
          this.scene
        );
        plinth.position.set(monX, monY, (side > 0 ? -7 : 7));
        plinth.parent = parent;
        plinth.material = baseMat;
        meshes.push(plinth);

        const crystal = MeshBuilder.CreateCylinder(
          `mb-mon-crys-${index}-${side}`,
          { height: 6.5, diameterTop: 0.25, diameterBottom: 2.1, tessellation: 6 },
          this.scene
        );
        crystal.position.set(monX, monY + 4.1, (side > 0 ? -7 : 7));
        crystal.rotation.z = side * -0.14;
        crystal.parent = parent;
        crystal.material = secMat;
        meshes.push(crystal);
      } else if (world.propStyle === 'jungle') {
        const trunk = MeshBuilder.CreateCylinder(
          `mb-mon-trunk-${index}-${side}`,
          { height: 11, diameterTop: 1.4, diameterBottom: 2.6, tessellation: 10 },
          this.scene
        );
        trunk.position.set(monX, monY + 4.5, (side > 0 ? -7 : 7));
        trunk.parent = parent;
        trunk.material = structMat;
        meshes.push(trunk);

        const canopy = MeshBuilder.CreateCylinder(
          `mb-mon-can-${index}-${side}`,
          { height: 1.8, diameterTop: 5.8, diameterBottom: 1.6, tessellation: 12 },
          this.scene
        );
        canopy.position.set(monX, monY + 10.2, (side > 0 ? -7 : 7));
        canopy.parent = parent;
        canopy.material = secMat;
        meshes.push(canopy);
      } else {
        const mast = MeshBuilder.CreateCylinder(
          `mb-mon-mast-${index}-${side}`,
          { height: 7.5, diameterTop: 0.28, diameterBottom: 0.85, tessellation: 8 },
          this.scene
        );
        mast.position.set(monX, monY + 12 + height * 0.55, 0);
        mast.parent = parent;
        mast.material = baseMat;
        meshes.push(mast);
      }
    }

    // Elevated architectural overpass bridge gantry every 3 chunks (physical structural frame, non-cyan-washed)
    if (index % 3 === 0) {
      const bridgeBeam = MeshBuilder.CreateBox(
        `mb-sky-gantry-${index}`,
        { width: 34, height: 1.15, depth: 1.6 },
        this.scene
      );
      bridgeBeam.position.set(0, 12.2, 0);
      bridgeBeam.parent = parent;
      bridgeBeam.material = baseMat;
      bridgeBeam.isPickable = false;
      meshes.push(bridgeBeam);

      for (const side of [-1, 1]) {
        const leg = MeshBuilder.CreateBox(
          `mb-sky-gleg-${index}-${side}`,
          { width: 1.3, height: 22, depth: 1.4 },
          this.scene
        );
        leg.position.set(side * 16.2, 1.5, 0);
        leg.parent = parent;
        leg.material = structMat;
        leg.isPickable = false;
        meshes.push(leg);
      }
    }

    // Trackside anchored steel light bollards (low-profile metallic framing with subtle accent marker)
    for (const side of [-1, 1]) {
      const bollard = MeshBuilder.CreateBox(
        `mb-pylon-${index}-${side}`,
        { width: 0.34, height: 0.82, depth: 0.58 },
        this.scene
      );
      bollard.position.set(side * 6.32, 0.42, 0);
      bollard.parent = parent;
      bollard.material = baseMat;
      bollard.isPickable = false;
      meshes.push(bollard);

      const cap = MeshBuilder.CreateBox(
        `mb-pylon-cap-${index}-${side}`,
        { width: 0.38, height: 0.14, depth: 0.44 },
        this.scene
      );
      cap.position.set(side * 6.32, 0.86, 0);
      cap.parent = parent;
      cap.material = index % 2 === 0 ? glowMat : secMat;
      cap.isPickable = false;
      meshes.push(cap);
    }
  }

  private buildHorizonLandmarks(world: MathWorldTheme, accent: Color3, secondary: Color3, baseMat: PBRMaterial): void {
    if (world.propStyle === 'station' || world.propStyle === 'dimension') {
      const secLandmarkMat = new StandardMaterial('mb-sland-mat', this.scene);
      secLandmarkMat.diffuseColor = secondary;
      secLandmarkMat.emissiveColor = secondary.scale(0.5);
      this.disposableMats.push(secLandmarkMat);

      const planet = MeshBuilder.CreateSphere('mb-planet', { diameter: 26, segments: 20 }, this.scene);
      planet.position.set(-46, 30, 180);
      planet.parent = this.courseRoot;
      planet.material = baseMat;
      this.disposableMeshes.push(planet);

      const pRing = MeshBuilder.CreateTorus('mb-planet-ring', { diameter: 42, thickness: 1.5, tessellation: 36 }, this.scene);
      pRing.position.copyFrom(planet.position);
      pRing.rotation.set(1.2, 0.35, 0.2);
      pRing.parent = this.courseRoot;
      pRing.material = secLandmarkMat;
      this.disposableMeshes.push(pRing);
      void accent;
    }
  }

  private buildReusableChallengeGate(accent: Color3, secondary: Color3, alloyMat: PBRMaterial): void {
    const root = new TransformNode('mb-active-gate', this.scene);
    root.parent = this.courseRoot;
    root.setEnabled(false);
    this.activeGateRoot = root;

    // Note: Mathematical question lives strictly in the static top-center HTML HUD overlay (never attached to moving 3D world).
    // Build 3 futuristic metallic circular energy portals aligned with lanes 0, 1, 2.
    const darkChassisMat = new PBRMaterial('mb-portal-chassis-mat', this.scene);
    darkChassisMat.albedoColor = new Color3(0.08, 0.1, 0.15);
    darkChassisMat.metallic = 0.85;
    darkChassisMat.roughness = 0.32;
    this.disposableMats.push(darkChassisMat);

    const mirrorDiscMat = new PBRMaterial('mb-portal-mirror-mat', this.scene);
    mirrorDiscMat.albedoColor = new Color3(0.03, 0.06, 0.14);
    mirrorDiscMat.metallic = 0.92;
    mirrorDiscMat.roughness = 0.1;
    mirrorDiscMat.clearCoat.isEnabled = true;
    mirrorDiscMat.clearCoat.intensity = 0.9;
    mirrorDiscMat.alpha = 0.88;
    this.disposableMats.push(mirrorDiscMat);

    // Overhead structural gantry beam linking the 3 heavy portal machines into a unified gateway
    const overheadBeam = MeshBuilder.CreateBox('mb-gate-overhead', { width: 10.6, height: 0.32, depth: 0.72 }, this.scene);
    overheadBeam.parent = root;
    overheadBeam.position.set(0, 4.38, 0);
    overheadBeam.material = darkChassisMat;
    this.disposableMeshes.push(overheadBeam);

    for (let lane = 0; lane < 3; lane++) {
      const lx = PORTAL_X[lane];

      // Heavy anchored mechanical plinth bolted to the track deck
      const ped = MeshBuilder.CreateBox(
        `mb-gped-${lane}`,
        { width: 3.35, height: 0.36, depth: 1.45 },
        this.scene
      );
      ped.parent = root;
      ped.position.set(lx, 0.18, 0);
      ped.material = darkChassisMat;
      ped.receiveShadows = true;
      this.disposableMeshes.push(ped);

      const trimStep = MeshBuilder.CreateBox(
        `mb-gstep-${lane}`,
        { width: 2.95, height: 0.14, depth: 1.15 },
        this.scene
      );
      trimStep.parent = root;
      trimStep.position.set(lx, 0.42, 0);
      trimStep.material = alloyMat;
      this.disposableMeshes.push(trimStep);

      // Angled hydraulic buttress legs & upper gantry clamps
      for (const side of [-1, 1]) {
        const post = MeshBuilder.CreateBox(`mb-gpost-${lane}-${side}`, { width: 0.24, height: 2.15, depth: 0.46 }, this.scene);
        post.parent = root;
        post.position.set(lx + side * 1.66, 1.28, 0);
        post.rotation.z = side * 0.14;
        post.material = darkChassisMat;
        this.disposableMeshes.push(post);

        const clamp = MeshBuilder.CreateBox(`mb-gclamp-${lane}-${side}`, { width: 0.32, height: 0.44, depth: 0.56 }, this.scene);
        clamp.parent = root;
        clamp.position.set(lx + side * 1.54, 2.25, 0);
        clamp.material = alloyMat;
        this.disposableMeshes.push(clamp);
      }

      const topMount = MeshBuilder.CreateBox(`mb-gtop-${lane}`, { width: 0.9, height: 0.42, depth: 0.78 }, this.scene);
      topMount.parent = root;
      topMount.position.set(lx, 4.18, 0);
      topMount.material = alloyMat;
      this.disposableMeshes.push(topMount);

      // Heavy Metallic Outer Frame Ring (upright facing camera!)
      const outerRing = MeshBuilder.CreateTorus(
        `mb-gouter-${lane}`,
        { diameter: 3.68, thickness: 0.34, tessellation: 36 },
        this.scene
      );
      outerRing.parent = root;
      outerRing.position.set(lx, 2.28, 0);
      outerRing.rotation.x = Math.PI / 2;
      outerRing.material = alloyMat;
      this.portalOuterRings.push(outerRing);
      this.disposableMeshes.push(outerRing);

      // Glowing Inner Turbine Energy Ring (upright facing camera!)
      const rMat = new StandardMaterial(`mb-grmat-${lane}`, this.scene);
      rMat.diffuseColor = secondary;
      rMat.emissiveColor = accent.scale(0.85);
      this.portalRingMats.push(rMat);
      this.disposableMats.push(rMat);

      const innerRing = MeshBuilder.CreateTorus(
        `mb-gring-${lane}`,
        { diameter: 3.16, thickness: 0.14, tessellation: 32 },
        this.scene
      );
      innerRing.parent = root;
      innerRing.position.set(lx, 2.28, -0.06);
      innerRing.rotation.x = Math.PI / 2;
      innerRing.material = rMat;
      this.portalRings.push(innerRing);
      this.disposableMeshes.push(innerRing);

      // Dark reflective metallic aperture disc behind the answer plane
      const backDisc = MeshBuilder.CreateDisc(`mb-pback-${lane}`, { radius: 1.5, tessellation: 32 }, this.scene);
      backDisc.parent = root;
      backDisc.position.set(lx, 2.28, 0.08);
      backDisc.material = mirrorDiscMat;
      backDisc.isPickable = false;
      this.portalBackDiscs.push(backDisc);
      this.disposableMeshes.push(backDisc);

      // Twin Orbiting Energy Nodes around each upright portal perimeter (local XZ of torus)
      for (const orbIdx of [0, 1]) {
        const angle = orbIdx * Math.PI;
        const orb = MeshBuilder.CreateSphere(`mb-porb-${lane}-${orbIdx}`, { diameter: 0.24, segments: 10 }, this.scene);
        orb.parent = innerRing;
        orb.position.set(Math.cos(angle) * 1.58, 0, Math.sin(angle) * 1.58);
        orb.material = rMat;
        this.portalOrbs.push(orb);
        this.disposableMeshes.push(orb);
      }
      this.animatedSpinners.push({ node: innerRing, rx: 0, ry: lane % 2 === 0 ? 1.5 : -1.5, rz: 0 });

      // Crisp Upright Answer Number Plane (CreatePlane, rotY = 0, unmirrored!)
      const pPlane = this.createReadableTextPlane(`mb-portal-label-${lane}`, root, 2.95, 2.95, 320, 320);
      pPlane.mesh.position.set(lx, 2.28, -0.02);
      pPlane.mesh.isPickable = true;
      pPlane.mesh.metadata = { portalLane: lane as 0 | 1 | 2 };
      this.portalMeshes.push(pPlane.mesh);
      this.portalTextures.push(pPlane.tex);
      this.portalMats.push(pPlane.mat);
    }
  }

  private createBossDrone(accent: Color3, secondary: Color3): void {
    const root = new TransformNode('mb-boss-drone', this.scene);
    root.parent = this.courseRoot;
    root.setEnabled(false);
    this.bossCoreRoot = root;

    const bossMat = new StandardMaterial('mb-boss-mat', this.scene);
    bossMat.diffuseColor = new Color3(0.96, 0.24, 0.48);
    bossMat.emissiveColor = new Color3(0.7, 0.14, 0.36);
    this.disposableMats.push(bossMat);

    const nuc = MeshBuilder.CreatePolyhedron('mb-boss-nuc', { type: 2, size: 1.65 }, this.scene);
    nuc.parent = root;
    nuc.material = bossMat;
    this.disposableMeshes.push(nuc);
    this.animatedSpinners.push({ node: nuc, rx: 0.4, ry: 0.9, rz: 0.2 });

    for (let i = 0; i < 3; i++) {
      const rMat = new StandardMaterial(`mb-bring-mat-${i}`, this.scene);
      rMat.emissiveColor = i % 2 === 0 ? accent : secondary;
      this.disposableMats.push(rMat);

      const ring = MeshBuilder.CreateTorus(
        `mb-bring-${i}`,
        { diameter: 4.1 + i * 1.25, thickness: 0.22, tessellation: 30 },
        this.scene
      );
      ring.parent = root;
      ring.rotation.set(i * 0.7, i * 0.5, 0);
      ring.material = rMat;
      this.disposableMeshes.push(ring);
      this.bossRings.push(ring);
    }
  }

  public showChallengeGate(question: MathQuestion, gateWorldZ: number): void {
    if (!this.activeGateRoot) return;
    this.activeGateRoot.setEnabled(true);
    this.activeGateRoot.position.set(0, 0, gateWorldZ);

    const ringHex = question.isBoss
      ? Color3.FromHexString('#F43F5E')
      : question.isBonus
        ? Color3.FromHexString('#FBBF24')
        : Color3.FromHexString(this.activeAccentHex);

    for (let i = 0; i < 3; i++) {
      this.renderPortalChoiceTexture(this.portalTextures[i], question.choices[i], i, this.activeAccentHex, question.isBoss);
      this.portalMats[i].alpha = 0.96;
      this.portalRingMats[i].emissiveColor = ringHex.scale(0.95);
      this.portalMeshes[i].scaling.setAll(1);
      this.portalRings[i].scaling.setAll(1);
      this.portalOuterRings[i]?.scaling.setAll(1);
    }

    if (this.bossCoreRoot) {
      this.bossCoreRoot.setEnabled(Boolean(question.isBoss));
      this.bossCoreRoot.position.set(0, 9.6, gateWorldZ + 2.5);
    }
  }

  public updateGatePosition(gateWorldZ: number): void {
    if (this.activeGateRoot && this.activeGateRoot.isEnabled()) {
      this.activeGateRoot.position.z = gateWorldZ;
    }
    if (this.bossCoreRoot && this.bossCoreRoot.isEnabled()) {
      this.bossCoreRoot.position.z = gateWorldZ + 2.5;
    }
  }

  public hideChallengeGate(): void {
    this.activeGateRoot?.setEnabled(false);
    this.bossCoreRoot?.setEnabled(false);
  }

  public markGateOutcome(chosenLane: 0 | 1 | 2 | null, correctLane: 0 | 1 | 2, correct: boolean): void {
    for (let i = 0; i < 3; i++) {
      if (i === correctLane) {
        this.portalRingMats[i].emissiveColor = new Color3(0.14, 0.98, 0.62);
        this.portalMeshes[i].scaling.setAll(1.16);
        this.portalOuterRings[i]?.scaling.setAll(1.12);
      } else if (chosenLane === i && !correct) {
        this.portalRingMats[i].emissiveColor = new Color3(0.98, 0.24, 0.16);
        this.portalMats[i].alpha = 0.55;
      } else {
        this.portalMats[i].alpha = 0.32;
      }
    }
  }

  public setPortalHover(hoveredLane: 0 | 1 | 2 | null): void {
    for (let i = 0; i < 3; i++) {
      const s = hoveredLane === i ? 1.12 : this.activeLaneHighlight === i ? 1.04 : 1.0;
      if (this.portalMeshes[i]) this.portalMeshes[i].scaling.setAll(s);
      if (this.portalRings[i]) this.portalRings[i].scaling.setAll(s);
      if (this.portalOuterRings[i]) this.portalOuterRings[i].scaling.setAll(s);
      if (this.portalBackDiscs[i]) this.portalBackDiscs[i].scaling.setAll(s);
    }
  }

  public setActiveLane(lane: 0 | 1 | 2, hoveredLane: 0 | 1 | 2 | null): void {
    if (this.activeLaneHighlight === lane) return;
    this.activeLaneHighlight = lane;
    this.setPortalHover(hoveredLane);
  }

  public shatterBossRing(): void {
    const ring = this.bossRings.pop();
    if (ring) ring.isVisible = false;
  }

  public showFinishPortal(z: number): void {
    if (!this.finishPortalMesh) return;
    this.finishPortalMesh.isVisible = true;
    this.finishPortalMesh.position.z = z;
  }

  private renderPortalChoiceTexture(
    tex: DynamicTexture,
    val: string,
    laneIdx: number,
    accentHex: string,
    isBoss?: boolean
  ): void {
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 320, 320);

    const rim = isBoss ? '#F43F5E' : accentHex;
    const grad = ctx.createRadialGradient(160, 160, 18, 160, 160, 150);
    grad.addColorStop(0, 'rgba(6, 12, 26, 0.98)');
    grad.addColorStop(0.58, 'rgba(9, 18, 40, 0.96)');
    grad.addColorStop(0.88, 'rgba(15, 36, 74, 0.94)');
    grad.addColorStop(1, rim);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(160, 160, 148, 0, Math.PI * 2);
    ctx.fill();

    // Inner energy vortex ring highlight
    ctx.strokeStyle = rim;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.arc(160, 160, 122, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#7DD3FC';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`PORTAL [${laneIdx + 1}]`, 160, 68);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${val.length > 4 ? 62 : 90}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(val, 160, 174);
    tex.update();
  }

  public update(dt: number, elapsedSec: number, robotZ: number): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    if (this.skyDomeMesh) {
      this.skyDomeMesh.position.z = robotZ;
    }

    // Keep shadow frustum & dynamic accent lighting locked to MathBot's forward progress
    this.sunLight.position.set(18, 42, robotZ - 16);
    this.accentPointLight.position.set(0, 5.5, robotZ + 8);

    // Recycle scenic world chunks cleanly behind the camera far ahead past fog
    if (this.chunks.length > 0) {
      let maxZ = -Infinity;
      for (const ch of this.chunks) {
        if (ch.z > maxZ) maxZ = ch.z;
      }
      for (const ch of this.chunks) {
        if (ch.z < robotZ - CHUNK_LEN * 1.35) {
          maxZ += CHUNK_LEN;
          ch.z = maxZ;
          ch.root.position.z = maxZ;
        }
      }
    }

    // Recycle coins/crystals & barriers cleanly ahead of robotZ
    for (const c of this.coins) {
      if (c.z < robotZ - 16) {
        c.z += CHUNK_COUNT * CHUNK_LEN * 0.85;
        c.collected = false;
        c.mesh.isVisible = true;
        c.mesh.position.z = c.z;
      }
      if (!c.collected) {
        c.mesh.rotation.y += safeDt * 2.8;
        c.mesh.position.y = c.y + Math.sin(elapsedSec * 3.4 + c.id) * 0.14;
      }
    }

    for (const b of this.barriers) {
      if (b.z < robotZ - 16) {
        b.z += CHUNK_COUNT * CHUNK_LEN * 0.85;
        b.hit = false;
        b.mesh.position.z = b.z;
      }
    }

    for (const s of this.animatedSpinners) {
      s.node.rotation.x += s.rx * safeDt;
      s.node.rotation.y += s.ry * safeDt;
      s.node.rotation.z += s.rz * safeDt;
    }

    for (const f of this.floaters) {
      f.node.position.y = f.baseY + Math.sin(elapsedSec * f.speed + f.phase) * f.amp;
    }

    for (const m of this.ambientMotes) {
      let worldZ = m.offsetZ;
      while (worldZ < robotZ - 14) {
        worldZ += 220;
      }
      m.offsetZ = worldZ;
      m.mesh.position.set(m.offsetX, m.baseY + Math.sin(elapsedSec * m.speed + m.phase) * 0.65, worldZ);
    }

    for (const st of this.speedStreaks) {
      st.z -= safeDt * 18;
      while (st.z < robotZ - 12) {
        st.z += 198;
      }
      st.mesh.position.set(st.x, st.y, st.z);
    }

    if (this.bossCoreRoot && this.bossCoreRoot.isEnabled()) {
      this.bossCoreRoot.position.y = 9.6 + Math.sin(elapsedSec * 2.2) * 0.35;
      this.bossRings.forEach((r, idx) => {
        r.rotation.y += safeDt * (1.1 + idx * 0.4);
        r.rotation.x += safeDt * (idx % 2 === 0 ? 0.65 : -0.65);
      });
    }

    if (this.finishPortalMesh && this.finishPortalMesh.isVisible) {
      this.finishPortalMesh.rotation.y += safeDt * 1.1;
    }

    for (const p of this.particlePool) {
      if (p.life <= 0) continue;
      p.life -= safeDt;
      if (p.life <= 0) {
        p.mesh.isVisible = false;
        continue;
      }
      p.vel.y -= 13 * safeDt;
      p.mesh.position.addInPlace(p.vel.scale(safeDt));
      p.mesh.scaling.setAll(Math.max(0.1, p.life / p.maxLife));
    }
  }

  public dispose(): void {
    this.clearCourse();
    for (const p of this.particlePool) {
      p.mesh.dispose();
      p.mat.dispose();
    }
    this.particlePool = [];
    this.shadowGen.dispose();
    this.accentPointLight.dispose();
    this.hemiLight.dispose();
    this.sunLight.dispose();
    this.courseRoot.dispose();
    this.worldRoot.dispose();
  }
}
