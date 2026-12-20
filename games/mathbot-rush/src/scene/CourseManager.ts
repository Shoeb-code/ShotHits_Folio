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
  private activeGateRoot: TransformNode | null = null;
  private holoBoardMesh: Mesh | null = null;
  private holoTex: DynamicTexture | null = null;
  private portalMeshes: Mesh[] = [];
  private portalTextures: DynamicTexture[] = [];
  private portalMats: StandardMaterial[] = [];
  private portalRingMats: StandardMaterial[] = [];
  private portalRings: Mesh[] = [];
  private portalCrystals: Mesh[] = [];
  private activeAccentHex = '#22D3EE';

  private bossCoreRoot: TransformNode | null = null;
  private bossRings: Mesh[] = [];
  private finishPortalMesh: Mesh | null = null;

  private animatedSpinners: Array<{ node: Mesh | TransformNode; rx: number; ry: number; rz: number }> = [];
  private floaters: Array<{ node: Mesh | TransformNode; baseY: number; amp: number; speed: number; phase: number }> = [];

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
    this.hemiLight.intensity = 0.92;

    this.sunLight = new DirectionalLight('mb-sun', new Vector3(-0.35, -0.82, 0.45), scene);
    this.sunLight.position = new Vector3(18, 42, -16);
    this.sunLight.intensity = 1.7;

    this.accentPointLight = new PointLight('mb-holo-glow', new Vector3(0, 6, 10), scene);
    this.accentPointLight.intensity = 1.25;
    this.accentPointLight.range = 40;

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
    const inspect = (m: Mesh | null, tex: DynamicTexture | null) => {
      if (!m || !tex) return;
      out.push({
        name: m.name,
        rotY: m.rotation.y,
        scaleX: m.scaling.x,
        scaleY: m.scaling.y,
        uScale: tex.uScale,
        vScale: tex.vScale,
      });
    };
    inspect(this.holoBoardMesh, this.holoTex);
    for (let i = 0; i < this.portalMeshes.length; i++) {
      inspect(this.portalMeshes[i], this.portalTextures[i] ?? null);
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
    this.coins = [];
    this.barriers = [];
    this.portalMeshes = [];
    this.portalTextures = [];
    this.portalMats = [];
    this.portalRingMats = [];
    this.portalRings = [];
    this.portalCrystals = [];
    this.bossRings = [];
    this.animatedSpinners = [];
    this.floaters = [];

    this.holoBoardMesh = null;
    this.holoTex = null;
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

  public buildWorld(world: MathWorldTheme, level: MathLevelConfig): { coins: CoinItem[]; barriers: BarrierObstacle[] } {
    this.clearCourse();
    this.activeAccentHex = world.accentHex;

    this.scene.clearColor = new Color4(world.skyTop[0], world.skyTop[1], world.skyTop[2], 1);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogColor = new Color3(...world.fogColor);
    this.scene.fogDensity = 0.0068;

    const accent = Color3.FromHexString(world.accentHex);
    const secondary = Color3.FromHexString(world.secondaryHex);
    this.accentPointLight.diffuse = accent;

    const deckMat = new PBRMaterial('mb-deck-mat', this.scene);
    deckMat.albedoColor = new Color3(...world.trackColor);
    deckMat.metallic = 0.56;
    deckMat.roughness = 0.34;
    this.disposableMats.push(deckMat);

    const railMat = new StandardMaterial('mb-rail-mat', this.scene);
    railMat.diffuseColor = new Color3(...world.railColor);
    railMat.emissiveColor = accent.scale(0.75);
    this.disposableMats.push(railMat);

    const secMat = new StandardMaterial('mb-sec-mat', this.scene);
    secMat.diffuseColor = secondary;
    secMat.emissiveColor = secondary.scale(0.58);
    this.disposableMats.push(secMat);

    const coinMat = new PBRMaterial('mb-coin-mat', this.scene);
    coinMat.albedoColor = new Color3(1, 0.82, 0.16);
    coinMat.emissiveColor = new Color3(0.45, 0.3, 0.02);
    coinMat.metallic = 0.9;
    coinMat.roughness = 0.15;
    this.disposableMats.push(coinMat);

    const crystalMat = new StandardMaterial('mb-crystal-mat', this.scene);
    crystalMat.diffuseColor = accent;
    crystalMat.emissiveColor = accent.scale(0.85);
    this.disposableMats.push(crystalMat);

    const barrierMat = new StandardMaterial('mb-barrier-mat', this.scene);
    barrierMat.diffuseColor = new Color3(0.98, 0.42, 0.14);
    barrierMat.emissiveColor = new Color3(0.72, 0.22, 0.04);
    barrierMat.alpha = 0.85;
    this.disposableMats.push(barrierMat);

    // Build recyclable 36m scenic world chunks so robot can run continuously across long sessions
    let coinSeq = 0;
    for (let i = 0; i < CHUNK_COUNT; i++) {
      const z = (i - 1) * CHUNK_LEN;
      const chunkRoot = new TransformNode(`mb-chunk-${i}`, this.scene);
      chunkRoot.parent = this.courseRoot;
      chunkRoot.position.set(0, 0, z);

      const meshes: Mesh[] = [];

      // Runway deck + octagonal plaza pad every 2nd chunk
      const bridge = MeshBuilder.CreateBox(`mb-ck-br-${i}`, { width: 11.4, height: 0.7, depth: CHUNK_LEN + 0.4 }, this.scene);
      bridge.position.set(0, -0.35, 0);
      bridge.parent = chunkRoot;
      bridge.material = deckMat;
      bridge.receiveShadows = true;
      meshes.push(bridge);

      if (i % 2 === 0) {
        const plaza = MeshBuilder.CreateCylinder(
          `mb-ck-plaza-${i}`,
          { height: 0.9, diameter: 16.5, tessellation: 10 },
          this.scene
        );
        plaza.position.set(0, -0.45, 0);
        plaza.parent = chunkRoot;
        plaza.material = deckMat;
        plaza.receiveShadows = true;
        meshes.push(plaza);
      }

      for (const rx of [-5.6, 5.6]) {
        const rail = MeshBuilder.CreateBox(`mb-ck-rail-${i}-${rx}`, { width: 0.26, height: 0.28, depth: CHUNK_LEN }, this.scene);
        rail.position.set(rx, 0.14, 0);
        rail.parent = chunkRoot;
        rail.material = railMat;
        meshes.push(rail);
      }

      this.populateChunkWorldProps(world, chunkRoot, i, meshes, deckMat, railMat, secMat);
      meshes.forEach((m) => this.disposableMeshes.push(m));
      this.chunks.push({ z, root: chunkRoot, meshes });

      // Generate initial collectible coins & energy crystals spanning forward
      if (i >= 1) {
        const laneX = PORTAL_X[(i % 3) as 0 | 1 | 2] * 0.6;
        for (let c = 0; c < 3; c++) {
          coinSeq += 1;
          const cz = z - 8 + c * 7.5;
          const isCrystal = c === 2;
          const cMesh = isCrystal
            ? MeshBuilder.CreatePolyhedron(`mb-crys-${coinSeq}`, { type: 1, size: 0.42 }, this.scene)
            : MeshBuilder.CreateCylinder(`mb-coin-${coinSeq}`, { height: 0.15, diameter: 0.72, tessellation: 14 }, this.scene);
          if (!isCrystal) cMesh.rotation.x = Math.PI / 2;
          cMesh.position.set(laneX, 1.0, cz);
          cMesh.parent = this.courseRoot;
          cMesh.material = isCrystal ? crystalMat : coinMat;
          this.disposableMeshes.push(cMesh);
          this.coins.push({ id: coinSeq, x: laneX, y: 1.0, z: cz, isCrystal, collected: false, mesh: cMesh });
        }

        if (level.hasBarriers && i % 3 === 1) {
          const bLane = ((i + 1) % 3) as 0 | 1 | 2;
          const bx = bLane === 0 ? -2.4 : bLane === 2 ? 2.4 : 0;
          const bMesh = MeshBuilder.CreateBox(`mb-bar-${i}`, { width: 2.6, height: 0.85, depth: 0.4 }, this.scene);
          bMesh.position.set(bx, 0.42, z + 6);
          bMesh.parent = this.courseRoot;
          bMesh.material = barrierMat;
          this.disposableMeshes.push(bMesh);
          this.barriers.push({ z: z + 6, lane: bLane, hit: false, mesh: bMesh });
        }
      }
    }

    this.buildHorizonLandmarks(world, accent, secondary, deckMat);
    this.buildReusableChallengeGate(accent, secondary);
    if (level.bossQuestions > 0) {
      this.createBossDrone(accent, secondary);
    }

    const portalMat = new StandardMaterial('mb-finish-mat', this.scene);
    portalMat.diffuseColor = new Color3(0.15, 0.96, 0.65);
    portalMat.emissiveColor = new Color3(0.08, 0.78, 0.45);
    this.disposableMats.push(portalMat);

    const finishTorus = MeshBuilder.CreateTorus(
      'mb-finish-portal',
      { diameter: 9.2, thickness: 0.65, tessellation: 32 },
      this.scene
    );
    finishTorus.position.set(0, 4.4, 9999);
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
    baseMat: PBRMaterial,
    glowMat: StandardMaterial,
    secMat: StandardMaterial
  ): void {
    if (world.propStyle === 'academy') {
      for (const side of [-1, 1]) {
        const poly = MeshBuilder.CreatePolyhedron(
          `mb-acad-poly-${index}-${side}`,
          { type: (index + (side > 0 ? 1 : 2)) % 4, size: 1.55 },
          this.scene
        );
        poly.position.set(side * 12, 4.4, 0);
        poly.parent = parent;
        poly.material = side > 0 ? glowMat : secMat;
        meshes.push(poly);
        this.animatedSpinners.push({ node: poly, rx: 0.6, ry: 0.9, rz: 0.3 });
        this.floaters.push({ node: poly, baseY: 4.4, amp: 0.55, speed: 1.9, phase: index + side });
      }
    } else if (world.propStyle === 'city') {
      for (const side of [-1, 1]) {
        const h = 14 + ((index * 3 + (side > 0 ? 2 : 0)) % 9);
        const tw = MeshBuilder.CreateBox(`mb-city-tw-${index}-${side}`, { width: 4.2, height: h, depth: 4.2 }, this.scene);
        tw.position.set(side * 14.5, h * 0.28 - 2, 0);
        tw.parent = parent;
        tw.material = baseMat;
        meshes.push(tw);

        const cr = MeshBuilder.CreateBox(`mb-city-cr-${index}-${side}`, { width: 4.5, height: 0.55, depth: 4.5 }, this.scene);
        cr.position.set(side * 14.5, h * 0.28 - 2 + h * 0.44, 0);
        cr.parent = parent;
        cr.material = side > 0 ? glowMat : secMat;
        meshes.push(cr);
      }
    } else if (world.propStyle === 'crystal') {
      const gearRing = MeshBuilder.CreateTorus(
        `mb-gear-${index}`,
        { diameter: 18.8, thickness: 0.45, tessellation: 12 },
        this.scene
      );
      gearRing.rotation.x = Math.PI / 2;
      gearRing.position.set(0, -1.6, 0);
      gearRing.parent = parent;
      gearRing.material = secMat;
      meshes.push(gearRing);
      this.animatedSpinners.push({ node: gearRing, rx: 0, ry: 0.45 * (index % 2 === 0 ? 1 : -1), rz: 0 });

      for (const side of [-1, 1]) {
        const sp = MeshBuilder.CreateCylinder(
          `mb-crys-sp-${index}-${side}`,
          { height: 8.5, diameterTop: 0.15, diameterBottom: 2.5, tessellation: 6 },
          this.scene
        );
        sp.position.set(side * 11.8, 2.8, 0);
        sp.rotation.z = side * -0.22;
        sp.parent = parent;
        sp.material = side > 0 ? glowMat : secMat;
        meshes.push(sp);
      }
    } else if (world.propStyle === 'jungle') {
      const arch = MeshBuilder.CreateTorus(`mb-jarch-${index}`, { diameter: 19, thickness: 0.42, tessellation: 22 }, this.scene);
      arch.position.set(0, 1.5, 0);
      arch.parent = parent;
      arch.material = glowMat;
      meshes.push(arch);

      for (const side of [-1, 1]) {
        const pod = MeshBuilder.CreateSphere(`mb-jpod-${index}-${side}`, { diameter: 3.2, segments: 12 }, this.scene);
        pod.position.set(side * 11.5, 5.2, 0);
        pod.parent = parent;
        pod.material = secMat;
        meshes.push(pod);
        this.floaters.push({ node: pod, baseY: 5.2, amp: 0.45, speed: 1.5, phase: index + side });
      }
    } else if (world.propStyle === 'station') {
      const orb = MeshBuilder.CreateTorus(`mb-orb-${index}`, { diameter: 21, thickness: 0.34, tessellation: 28 }, this.scene);
      orb.position.set(0, 2.2, 0);
      orb.rotation.z = 0.25 * (index % 2 === 0 ? 1 : -1);
      orb.parent = parent;
      orb.material = glowMat;
      meshes.push(orb);
      this.animatedSpinners.push({ node: orb, rx: 0, ry: 0, rz: 0.32 });

      for (const side of [-1, 1]) {
        const sol = MeshBuilder.CreateBox(`mb-sol-${index}-${side}`, { width: 5.5, height: 0.16, depth: 2.6 }, this.scene);
        sol.position.set(side * 13.5, 3.6, 0);
        sol.rotation.z = side * 0.28;
        sol.parent = parent;
        sol.material = secMat;
        meshes.push(sol);
      }
    } else {
      for (const side of [-1, 1]) {
        const frame = MeshBuilder.CreatePolyhedron(`mb-dim-${index}-${side}`, { type: 1, size: 2.4 }, this.scene);
        frame.position.set(side * 13, 5.2, 0);
        frame.parent = parent;
        frame.material = side > 0 ? glowMat : secMat;
        meshes.push(frame);
        this.animatedSpinners.push({ node: frame, rx: 0.5, ry: 0.85, rz: 0.4 });
      }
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

  private buildReusableChallengeGate(accent: Color3, secondary: Color3): void {
    const root = new TransformNode('mb-active-gate', this.scene);
    root.parent = this.courseRoot;
    root.setEnabled(false);
    this.activeGateRoot = root;

    // Holographic Question Board overhead (CreatePlane with rotation.y = 0 -> upright, unmirrored!)
    const holo = this.createReadableTextPlane('mb-holo-question', root, 11.2, 3.0, 800, 220);
    holo.mesh.position.set(0, 6.2, 0);
    this.holoBoardMesh = holo.mesh;
    this.holoTex = holo.tex;

    // Flanking energy pillars
    const pMat = new StandardMaterial('mb-gate-pillar-mat', this.scene);
    pMat.diffuseColor = accent;
    pMat.emissiveColor = accent.scale(0.55);
    this.disposableMats.push(pMat);

    for (const px of [-6.0, 6.0]) {
      const pil = MeshBuilder.CreateBox(`mb-gpil-${px}`, { width: 0.45, height: 6.8, depth: 0.55 }, this.scene);
      pil.parent = root;
      pil.position.set(px, 3.4, 0);
      pil.material = pMat;
      this.disposableMeshes.push(pil);
    }

    for (let lane = 0; lane < 3; lane++) {
      const lx = PORTAL_X[lane];

      const ped = MeshBuilder.CreateCylinder(
        `mb-gped-${lane}`,
        { height: 0.36, diameterTop: 2.3, diameterBottom: 2.8, tessellation: 12 },
        this.scene
      );
      ped.parent = root;
      ped.position.set(lx, 0.18, 0);
      ped.material = pMat;
      this.disposableMeshes.push(ped);

      const rMat = new StandardMaterial(`mb-grmat-${lane}`, this.scene);
      rMat.diffuseColor = secondary;
      rMat.emissiveColor = secondary.scale(0.75);
      this.portalRingMats.push(rMat);
      this.disposableMats.push(rMat);

      const ring = MeshBuilder.CreateTorus(
        `mb-gring-${lane}`,
        { diameter: 3.15, thickness: 0.22, tessellation: 28 },
        this.scene
      );
      ring.parent = root;
      ring.position.set(lx, 2.25, 0);
      ring.material = rMat;
      this.portalRings.push(ring);
      this.disposableMeshes.push(ring);

      const crys = MeshBuilder.CreatePolyhedron(`mb-gcrys-${lane}`, { type: 1, size: 0.36 }, this.scene);
      crys.parent = root;
      crys.position.set(lx, 4.05, 0);
      crys.material = rMat;
      this.portalCrystals.push(crys);
      this.disposableMeshes.push(crys);
      this.animatedSpinners.push({ node: crys, rx: 0, ry: 1.8, rz: 0 });
      this.floaters.push({ node: crys, baseY: 4.05, amp: 0.22, speed: 2.8, phase: lane * 1.4 });

      // Portal choice plane (CreatePlane, rotation.y = 0 -> guaranteed upright & readable!)
      const pPlane = this.createReadableTextPlane(`mb-portal-label-${lane}`, root, 2.9, 2.9, 280, 280);
      pPlane.mesh.position.set(lx, 2.25, 0);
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
    if (!this.activeGateRoot || !this.holoTex) return;
    this.activeGateRoot.setEnabled(true);
    this.activeGateRoot.position.set(0, 0, gateWorldZ);

    this.renderHologramEquation(this.holoTex, question, this.activeAccentHex);
    const ringHex = question.isBoss ? Color3.FromHexString('#F43F5E') : question.isBonus ? Color3.FromHexString('#FBBF24') : Color3.FromHexString(this.activeAccentHex);

    for (let i = 0; i < 3; i++) {
      this.renderPortalChoiceTexture(this.portalTextures[i], question.choices[i], i, this.activeAccentHex, question.isBoss);
      this.portalMats[i].alpha = 0.96;
      this.portalRingMats[i].emissiveColor = ringHex.scale(0.8);
      this.portalMeshes[i].scaling.setAll(1);
      this.portalRings[i].scaling.setAll(1);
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
        this.portalRingMats[i].emissiveColor = new Color3(0.14, 0.96, 0.56);
        this.portalMeshes[i].scaling.setAll(1.16);
      } else if (chosenLane === i && !correct) {
        this.portalRingMats[i].emissiveColor = new Color3(0.98, 0.34, 0.14);
        this.portalMats[i].alpha = 0.45;
      } else {
        this.portalMats[i].alpha = 0.35;
      }
    }
  }

  public setPortalHover(hoveredLane: 0 | 1 | 2 | null): void {
    for (let i = 0; i < 3; i++) {
      const s = hoveredLane === i ? 1.14 : 1.0;
      if (this.portalMeshes[i]) this.portalMeshes[i].scaling.setAll(s);
      if (this.portalRings[i]) this.portalRings[i].scaling.setAll(s);
    }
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

  private renderHologramEquation(tex: DynamicTexture, question: MathQuestion, accentHex: string): void {
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 800, 220);

    const bgGrad = ctx.createLinearGradient(0, 0, 800, 220);
    bgGrad.addColorStop(0, 'rgba(6, 15, 36, 0.94)');
    bgGrad.addColorStop(0.5, 'rgba(11, 24, 54, 0.96)');
    bgGrad.addColorStop(1, 'rgba(6, 15, 36, 0.94)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(10, 10, 780, 200);

    ctx.strokeStyle = question.isBoss ? '#F43F5E' : question.isBonus ? '#FBBF24' : accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 780, 200);

    ctx.fillStyle = question.isBoss ? '#FB7185' : question.isBonus ? '#FDE047' : '#38BDF8';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${question.challengeType.toUpperCase()}  •  ${question.difficultyLabel.toUpperCase()}`,
      400,
      48
    );

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${question.prompt.length > 18 ? 48 : 62}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(question.prompt, 400, 134);
    tex.update();
  }

  private renderPortalChoiceTexture(
    tex: DynamicTexture,
    val: string,
    laneIdx: number,
    accentHex: string,
    isBoss?: boolean
  ): void {
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 280, 280);

    const rim = isBoss ? '#F43F5E' : accentHex;
    const grad = ctx.createRadialGradient(140, 140, 16, 140, 140, 132);
    grad.addColorStop(0, 'rgba(14, 28, 61, 0.96)');
    grad.addColorStop(0.75, 'rgba(8, 19, 43, 0.95)');
    grad.addColorStop(1, rim);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(140, 140, 132, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#7DD3FC';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`PORTAL ${laneIdx + 1}`, 140, 62);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${val.length > 4 ? 54 : 78}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(val, 140, 152);
    tex.update();
  }

  public update(dt: number, elapsedSec: number, robotZ: number): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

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

    if (this.bossCoreRoot && this.bossCoreRoot.isEnabled()) {
      this.bossCoreRoot.position.y = 9.6 + Math.sin(elapsedSec * 2.2) * 0.35;
      this.bossRings.forEach((r, idx) => {
        r.rotation.y += safeDt * (1.1 + idx * 0.4);
        r.rotation.x += safeDt * (idx % 2 === 0 ? 0.65 : -0.65);
      });
    }

    if (this.finishPortalMesh && this.finishPortalMesh.isVisible) {
      this.finishPortalMesh.rotation.z += safeDt * 1.1;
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
