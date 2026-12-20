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

export const LANE_X: readonly [number, number, number] = [-4.2, 0, 4.2];

export interface ArenaNode {
  index: number;
  stopZ: number;
  portalZ: number;
  question: MathQuestion;
  resolved: boolean;
  isBonusShortcut: boolean;
  root: TransformNode;
  portalMats: [StandardMaterial, StandardMaterial, StandardMaterial];
  portalRingMats: [StandardMaterial, StandardMaterial, StandardMaterial];
  portalMeshes: [Mesh, Mesh, Mesh];
  portalRings: [Mesh, Mesh, Mesh];
  portalCrystals: [Mesh, Mesh, Mesh];
  portalLabels: [DynamicTexture, DynamicTexture, DynamicTexture];
  promptTex: DynamicTexture;
  holoSignBoard: Mesh;
}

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

export interface MovingDeck {
  z: number;
  baseX: number;
  amp: number;
  freq: number;
  phase: number;
  currentX: number;
  mesh: Mesh;
}

export interface CheckpointPad {
  index: number;
  z: number;
  activated: boolean;
  mesh: Mesh;
  mat: StandardMaterial;
}

interface BurstParticle {
  mesh: Mesh;
  vel: Vector3;
  life: number;
  maxLife: number;
  mat: StandardMaterial;
}

export class CourseManager {
  public readonly worldRoot: TransformNode;
  public readonly courseRoot: TransformNode;
  public readonly shadowGen: ShadowGenerator;

  public arenas: ArenaNode[] = [];
  public coins: CoinItem[] = [];
  public barriers: BarrierObstacle[] = [];
  public movingDecks: MovingDeck[] = [];
  public checkpoints: CheckpointPad[] = [];
  public finishZ = 220;
  public bossZ = 0;

  private bossCoreRoot: TransformNode | null = null;
  private bossRings: Mesh[] = [];
  private bossHoloBoard: Mesh | null = null;
  private bossPromptTex: DynamicTexture | null = null;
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
    this.accentPointLight.range = 36;

    this.shadowGen = new ShadowGenerator(shadowsEnabled ? 1024 : 512, this.sunLight);
    this.shadowGen.useBlurExponentialShadowMap = shadowsEnabled;
    this.shadowGen.blurKernel = 12;

    this.initParticlePool();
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
    for (const a of this.arenas) {
      a.portalLabels.forEach((t) => t.dispose());
      a.portalMats.forEach((m) => m.dispose());
      a.portalRingMats.forEach((m) => m.dispose());
      a.promptTex.dispose();
      a.root.dispose();
    }
    this.arenas = [];
    this.coins = [];
    this.barriers = [];
    this.movingDecks = [];
    this.checkpoints = [];
    this.bossRings = [];
    this.animatedSpinners = [];
    this.floaters = [];
    if (this.bossPromptTex) {
      this.bossPromptTex.dispose();
      this.bossPromptTex = null;
    }
    this.bossHoloBoard = null;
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

  public buildCourse(
    world: MathWorldTheme,
    level: MathLevelConfig,
    questions: MathQuestion[]
  ): void {
    this.clearCourse();

    this.scene.clearColor = new Color4(world.skyTop[0], world.skyTop[1], world.skyTop[2], 1);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogColor = new Color3(...world.fogColor);
    this.scene.fogDensity = 0.0072;

    const accent = Color3.FromHexString(world.accentHex);
    const secondary = Color3.FromHexString(world.secondaryHex);
    this.accentPointLight.diffuse = accent;

    const platformMat = new PBRMaterial('mb-plat-mat', this.scene);
    platformMat.albedoColor = new Color3(...world.trackColor);
    platformMat.metallic = 0.56;
    platformMat.roughness = 0.34;
    this.disposableMats.push(platformMat);

    const railMat = new StandardMaterial('mb-rail-mat', this.scene);
    railMat.diffuseColor = new Color3(...world.railColor);
    railMat.emissiveColor = accent.scale(0.75);
    this.disposableMats.push(railMat);

    const bridgeMat = new PBRMaterial('mb-bridge-mat', this.scene);
    bridgeMat.albedoColor = new Color3(world.trackColor[0] * 1.15, world.trackColor[1] * 1.15, world.trackColor[2] * 1.25);
    bridgeMat.metallic = 0.62;
    bridgeMat.roughness = 0.28;
    this.disposableMats.push(bridgeMat);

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

    // Starting sanctuary platform
    const startIsland = MeshBuilder.CreateCylinder(
      'mb-start-pad',
      { height: 1.2, diameter: 14, tessellation: 12 },
      this.scene
    );
    startIsland.position.set(0, -0.6, 0);
    startIsland.parent = this.courseRoot;
    startIsland.material = platformMat;
    startIsland.receiveShadows = true;
    this.disposableMeshes.push(startIsland);

    let coinSeq = 0;
    const spacing = Math.max(40, level.gateSpacing);
    const totalCount = Math.max(1, questions.length);
    const bossExtra = level.bossQuestions > 0 ? 44 : 26;
    const totalLen = totalCount * spacing + bossExtra;
    this.bossZ = level.bossQuestions > 0 ? totalCount * spacing + 14 : 0;
    this.finishZ = totalLen;

    const cpIndices = new Set<number>();
    if (level.checkpoints >= 1) cpIndices.add(Math.floor(totalCount / 2));
    if (level.checkpoints >= 2) cpIndices.add(Math.floor(totalCount * 0.75));

    // Build discrete Challenge Arena Islands joined by Scenic Energy Skybridges
    let prevZ = 4;
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const stopZ = 24 + i * spacing;
      const portalZ = stopZ + 9.2;
      const arenaCenterZ = stopZ + 4.8;

      // Scenic bridge connecting previous pad -> this arena
      const bridgeStart = prevZ;
      const bridgeEnd = stopZ - 6.5;
      const bridgeLen = Math.max(6, bridgeEnd - bridgeStart);
      const bridgeMidZ = (bridgeStart + bridgeEnd) / 2;

      const bridge = MeshBuilder.CreateBox(
        `mb-bridge-${i}`,
        { width: 8.6, height: 0.65, depth: bridgeLen },
        this.scene
      );
      bridge.position.set(0, -0.32, bridgeMidZ);
      bridge.parent = this.courseRoot;
      bridge.material = bridgeMat;
      bridge.receiveShadows = true;
      this.disposableMeshes.push(bridge);

      for (const sideX of [-4.25, 4.25]) {
        const rail = MeshBuilder.CreateBox(
          `mb-brail-${i}-${sideX}`,
          { width: 0.22, height: 0.28, depth: bridgeLen },
          this.scene
        );
        rail.position.set(sideX, 0.14, bridgeMidZ);
        rail.parent = this.courseRoot;
        rail.material = railMat;
        this.disposableMeshes.push(rail);
      }

      // Coins & floating crystals along the bridge between challenge chambers
      const coinLane = (i % 3 === 0 ? 1 : i % 3 === 1 ? 0 : 2) as 0 | 1 | 2;
      const coinX = coinLane === 0 ? -2.4 : coinLane === 2 ? 2.4 : 0;
      for (let c = 0; c < 3; c++) {
        coinSeq += 1;
        const cz = bridgeStart + ((c + 1) / 4) * bridgeLen;
        const isCrystal = c === 2;
        const cMesh = isCrystal
          ? MeshBuilder.CreatePolyhedron(`mb-crys-${coinSeq}`, { type: 1, size: 0.42 }, this.scene)
          : MeshBuilder.CreateCylinder(`mb-coin-${coinSeq}`, { height: 0.15, diameter: 0.72, tessellation: 14 }, this.scene);
        if (!isCrystal) cMesh.rotation.x = Math.PI / 2;
        cMesh.position.set(coinX, 1.0, cz);
        cMesh.parent = this.courseRoot;
        cMesh.material = isCrystal ? crystalMat : coinMat;
        this.disposableMeshes.push(cMesh);
        this.coins.push({ id: coinSeq, x: coinX, y: 1.0, z: cz, isCrystal, collected: false, mesh: cMesh });
      }

      // Energy Jump Barrier on selected bridges
      if (level.hasBarriers && i > 0 && i % 2 === 1) {
        const bz = bridgeMidZ;
        const bLane = (i % 3) as 0 | 1 | 2;
        const bx = bLane === 0 ? -2.2 : bLane === 2 ? 2.2 : 0;
        const bMesh = MeshBuilder.CreateBox(`mb-bar-${i}`, { width: 2.6, height: 0.85, depth: 0.4 }, this.scene);
        bMesh.position.set(bx, 0.42, bz);
        bMesh.parent = this.courseRoot;
        bMesh.material = barrierMat;
        this.disposableMeshes.push(bMesh);
        this.barriers.push({ z: bz, lane: bLane, hit: false, mesh: bMesh });

        coinSeq += 1;
        const hiCrystal = MeshBuilder.CreatePolyhedron(`mb-hcrys-${coinSeq}`, { type: 1, size: 0.46 }, this.scene);
        hiCrystal.position.set(bx, 2.25, bz);
        hiCrystal.parent = this.courseRoot;
        hiCrystal.material = crystalMat;
        this.disposableMeshes.push(hiCrystal);
        this.coins.push({ id: coinSeq, x: bx, y: 2.25, z: bz, isCrystal: true, collected: false, mesh: hiCrystal });
      }

      // Floating Science Arena Island
      const island = MeshBuilder.CreateCylinder(
        `mb-arena-pad-${i}`,
        { height: 1.35, diameter: 16.5, tessellation: 10 },
        this.scene
      );
      island.position.set(0, -0.68, arenaCenterZ);
      island.parent = this.courseRoot;
      island.material = platformMat;
      island.receiveShadows = true;
      this.disposableMeshes.push(island);

      const glowRing = MeshBuilder.CreateTorus(
        `mb-arena-ring-${i}`,
        { diameter: 16.2, thickness: 0.24, tessellation: 28 },
        this.scene
      );
      glowRing.rotation.x = Math.PI / 2;
      glowRing.position.set(0, 0.05, arenaCenterZ);
      glowRing.parent = this.courseRoot;
      glowRing.material = railMat;
      this.disposableMeshes.push(glowRing);

      // World-specific under-platform / flanking architecture per Arena
      this.buildWorldArenaArchitecture(world, arenaCenterZ, i, accent, secondary, platformMat, railMat);

      // Build the Holographic Math Display + 3 Interactive 3D Answer Portals
      const arena = this.createArenaChallenge(i, stopZ, portalZ, q, accent, secondary, world);
      this.arenas.push(arena);

      // Checkpoints on Arena exit
      if (cpIndices.has(i)) {
        const cpMat = new StandardMaterial(`mb-cp-mat-${i}`, this.scene);
        cpMat.diffuseColor = new Color3(0.18, 0.65, 0.98);
        cpMat.emissiveColor = new Color3(0.08, 0.4, 0.78);
        this.disposableMats.push(cpMat);

        const cpMesh = MeshBuilder.CreateCylinder(`mb-cp-${i}`, { height: 0.14, diameter: 4.5, tessellation: 16 }, this.scene);
        cpMesh.position.set(0, 0.08, portalZ + 4.5);
        cpMesh.parent = this.courseRoot;
        cpMesh.material = cpMat;
        this.disposableMeshes.push(cpMesh);
        this.checkpoints.push({ index: this.checkpoints.length + 1, z: portalZ + 4.5, activated: false, mesh: cpMesh, mat: cpMat });
      }

      prevZ = arenaCenterZ + 7.5;
    }

    // Final bridge to Boss Sanctum / Finish Portal
    const endBridgeLen = Math.max(8, this.finishZ - prevZ);
    const endBridge = MeshBuilder.CreateBox(
      'mb-end-bridge',
      { width: 10, height: 0.7, depth: endBridgeLen },
      this.scene
    );
    endBridge.position.set(0, -0.35, prevZ + endBridgeLen / 2);
    endBridge.parent = this.courseRoot;
    endBridge.material = bridgeMat;
    endBridge.receiveShadows = true;
    this.disposableMeshes.push(endBridge);

    const finishPad = MeshBuilder.CreateCylinder(
      'mb-finish-pad',
      { height: 1.4, diameter: 16, tessellation: 16 },
      this.scene
    );
    finishPad.position.set(0, -0.7, this.finishZ);
    finishPad.parent = this.courseRoot;
    finishPad.material = platformMat;
    this.disposableMeshes.push(finishPad);

    if (level.bossQuestions > 0) {
      this.createBossSanctum(this.bossZ, accent, secondary);
    }

    // Victory Sanctuary Portal
    const portalMat = new StandardMaterial('mb-finish-mat', this.scene);
    portalMat.diffuseColor = new Color3(0.15, 0.96, 0.65);
    portalMat.emissiveColor = new Color3(0.08, 0.78, 0.45);
    this.disposableMats.push(portalMat);

    const finishTorus = MeshBuilder.CreateTorus(
      'mb-finish-portal',
      { diameter: 9.2, thickness: 0.65, tessellation: 32 },
      this.scene
    );
    finishTorus.position.set(0, 4.4, this.finishZ);
    finishTorus.parent = this.courseRoot;
    finishTorus.material = portalMat;
    this.disposableMeshes.push(finishTorus);
    this.finishPortalMesh = finishTorus;

    this.buildHorizonLandmark(world, totalLen, accent, secondary, platformMat);
  }

  private buildWorldArenaArchitecture(
    world: MathWorldTheme,
    zCenter: number,
    index: number,
    accent: Color3,
    secondary: Color3,
    baseMat: PBRMaterial,
    glowMat: StandardMaterial
  ): void {
    const secMat = new StandardMaterial(`mb-sec-w-${index}`, this.scene);
    secMat.diffuseColor = secondary;
    secMat.emissiveColor = secondary.scale(0.6);
    this.disposableMats.push(secMat);

    if (world.propStyle === 'academy') {
      // Rotating floating geometric math solids flanking each Neon Academy island
      for (const side of [-1, 1]) {
        const poly = MeshBuilder.CreatePolyhedron(
          `mb-acad-poly-${index}-${side}`,
          { type: (index + (side > 0 ? 1 : 2)) % 4, size: 1.55 },
          this.scene
        );
        poly.position.set(side * 12.5, 4.4, zCenter);
        poly.parent = this.courseRoot;
        poly.material = side > 0 ? glowMat : secMat;
        this.disposableMeshes.push(poly);
        this.animatedSpinners.push({ node: poly, rx: 0.6, ry: 0.9, rz: 0.3 });
        this.floaters.push({ node: poly, baseY: 4.4, amp: 0.55, speed: 1.9, phase: index + side });
      }
    } else if (world.propStyle === 'city') {
      // Tiered floating cyberpunk skyscrapers with illuminated crown bands
      for (const side of [-1, 1]) {
        const h = 14 + ((index * 3 + (side > 0 ? 2 : 0)) % 9);
        const tower = MeshBuilder.CreateBox(`mb-city-tw-${index}-${side}`, { width: 4.2, height: h, depth: 4.2 }, this.scene);
        tower.position.set(side * 14.5, h * 0.28 - 2, zCenter + 3);
        tower.parent = this.courseRoot;
        tower.material = baseMat;
        this.disposableMeshes.push(tower);

        const crown = MeshBuilder.CreateBox(`mb-city-cr-${index}-${side}`, { width: 4.5, height: 0.55, depth: 4.5 }, this.scene);
        crown.position.set(side * 14.5, h * 0.28 - 2 + h * 0.44, zCenter + 3);
        crown.parent = this.courseRoot;
        crown.material = side > 0 ? glowMat : secMat;
        this.disposableMeshes.push(crown);
      }
    } else if (world.propStyle === 'crystal') {
      // Giant under-island gear ring + prism spire clusters
      const gearRing = MeshBuilder.CreateTorus(
        `mb-gear-${index}`,
        { diameter: 18.8, thickness: 0.45, tessellation: 12 },
        this.scene
      );
      gearRing.rotation.x = Math.PI / 2;
      gearRing.position.set(0, -1.6, zCenter);
      gearRing.parent = this.courseRoot;
      gearRing.material = secMat;
      this.disposableMeshes.push(gearRing);
      this.animatedSpinners.push({ node: gearRing, rx: 0, ry: 0.45 * (index % 2 === 0 ? 1 : -1), rz: 0 });

      for (const side of [-1, 1]) {
        const spire = MeshBuilder.CreateCylinder(
          `mb-crys-sp-${index}-${side}`,
          { height: 8.5, diameterTop: 0.15, diameterBottom: 2.5, tessellation: 6 },
          this.scene
        );
        spire.position.set(side * 11.8, 2.8, zCenter);
        spire.rotation.z = side * -0.22;
        spire.parent = this.courseRoot;
        spire.material = side > 0 ? glowMat : secMat;
        this.disposableMeshes.push(spire);
      }
    } else if (world.propStyle === 'jungle') {
      // Bioluminescent vine arches & luminous canopies
      const arch = MeshBuilder.CreateTorus(
        `mb-jarch-${index}`,
        { diameter: 19, thickness: 0.42, tessellation: 22 },
        this.scene
      );
      arch.position.set(0, 1.5, zCenter - 2);
      arch.parent = this.courseRoot;
      arch.material = glowMat;
      this.disposableMeshes.push(arch);

      for (const side of [-1, 1]) {
        const pod = MeshBuilder.CreateSphere(`mb-jpod-${index}-${side}`, { diameter: 3.2, segments: 12 }, this.scene);
        pod.position.set(side * 11.5, 5.2, zCenter + 1);
        pod.parent = this.courseRoot;
        pod.material = secMat;
        this.disposableMeshes.push(pod);
        this.floaters.push({ node: pod, baseY: 5.2, amp: 0.45, speed: 1.5, phase: index * 0.9 + side });
      }
    } else if (world.propStyle === 'station') {
      // Orbital centrifuge rings & angled solar wing panels
      const orbRing = MeshBuilder.CreateTorus(
        `mb-orb-${index}`,
        { diameter: 21, thickness: 0.34, tessellation: 28 },
        this.scene
      );
      orbRing.position.set(0, 2.2, zCenter);
      orbRing.rotation.z = 0.25 * (index % 2 === 0 ? 1 : -1);
      orbRing.parent = this.courseRoot;
      orbRing.material = glowMat;
      this.disposableMeshes.push(orbRing);
      this.animatedSpinners.push({ node: orbRing, rx: 0, ry: 0, rz: 0.32 });

      for (const side of [-1, 1]) {
        const solar = MeshBuilder.CreateBox(`mb-sol-${index}-${side}`, { width: 5.5, height: 0.16, depth: 2.6 }, this.scene);
        solar.position.set(side * 13.5, 3.6, zCenter);
        solar.rotation.z = side * 0.28;
        solar.parent = this.courseRoot;
        solar.material = secMat;
        this.disposableMeshes.push(solar);
      }
    } else {
      // Math Dimension: nested giant sacred crystal octahedra & dimension arcs
      for (const side of [-1, 1]) {
        const frame = MeshBuilder.CreatePolyhedron(
          `mb-dim-${index}-${side}`,
          { type: 1, size: 2.4 },
          this.scene
        );
        frame.position.set(side * 13, 5.2, zCenter);
        frame.parent = this.courseRoot;
        frame.material = side > 0 ? glowMat : secMat;
        this.disposableMeshes.push(frame);
        this.animatedSpinners.push({ node: frame, rx: 0.5, ry: 0.85, rz: 0.4 });
      }
      const halo = MeshBuilder.CreateTorus(
        `mb-dhalo-${index}`,
        { diameter: 22, thickness: 0.38, tessellation: 30 },
        this.scene
      );
      halo.position.set(0, 4.0, zCenter + 4);
      halo.material = secMat;
      halo.parent = this.courseRoot;
      this.disposableMeshes.push(halo);
    }
  }

  private buildHorizonLandmark(
    world: MathWorldTheme,
    totalLen: number,
    accent: Color3,
    secondary: Color3,
    baseMat: PBRMaterial
  ): void {
    const landmarkMat = new StandardMaterial('mb-land-mat', this.scene);
    landmarkMat.diffuseColor = accent;
    landmarkMat.emissiveColor = accent.scale(0.5);
    this.disposableMats.push(landmarkMat);

    const secLandmarkMat = new StandardMaterial('mb-sland-mat', this.scene);
    secLandmarkMat.diffuseColor = secondary;
    secLandmarkMat.emissiveColor = secondary.scale(0.45);
    this.disposableMats.push(secLandmarkMat);

    if (world.propStyle === 'station' || world.propStyle === 'dimension') {
      // Ringed cosmic planet visible in the deep sky
      const planet = MeshBuilder.CreateSphere('mb-planet', { diameter: 28, segments: 20 }, this.scene);
      planet.position.set(-48, 32, totalLen * 0.65);
      planet.parent = this.courseRoot;
      planet.material = baseMat;
      this.disposableMeshes.push(planet);

      const pRing = MeshBuilder.CreateTorus('mb-planet-ring', { diameter: 44, thickness: 1.5, tessellation: 36 }, this.scene);
      pRing.position.copyFrom(planet.position);
      pRing.rotation.set(1.2, 0.35, 0.2);
      pRing.parent = this.courseRoot;
      pRing.material = secLandmarkMat;
      this.disposableMeshes.push(pRing);
    }
  }

  private createArenaChallenge(
    index: number,
    stopZ: number,
    portalZ: number,
    question: MathQuestion,
    accent: Color3,
    secondary: Color3,
    world: MathWorldTheme
  ): ArenaNode {
    const root = new TransformNode(`mb-arena-${index}`, this.scene);
    root.parent = this.courseRoot;
    root.position.set(0, 0, portalZ);

    // Floating holographic equation display overhead
    const promptTex = new DynamicTexture(`mb-qtex-${index}`, { width: 768, height: 220 }, this.scene, true);
    this.renderHologramEquation(promptTex, question, world.accentHex);

    const holoMat = new StandardMaterial(`mb-hmat-${index}`, this.scene);
    holoMat.diffuseTexture = promptTex;
    holoMat.emissiveTexture = promptTex;
    holoMat.opacityTexture = promptTex;
    holoMat.backFaceCulling = false;
    holoMat.alpha = 0.96;
    this.disposableMats.push(holoMat);

    const holoSignBoard = MeshBuilder.CreatePlane(`mb-hsign-${index}`, { width: 11.4, height: 3.1 }, this.scene);
    holoSignBoard.parent = root;
    holoSignBoard.position.set(0, 5.75, 0);
    holoSignBoard.rotation.y = Math.PI;
    holoSignBoard.material = holoMat;
    this.disposableMeshes.push(holoSignBoard);

    // Projector base bar below portals
    const barMat = new StandardMaterial(`mb-hbar-${index}`, this.scene);
    barMat.emissiveColor = accent.scale(0.65);
    barMat.diffuseColor = accent;
    this.disposableMats.push(barMat);

    const portalMats: StandardMaterial[] = [];
    const portalRingMats: StandardMaterial[] = [];
    const portalMeshes: Mesh[] = [];
    const portalRings: Mesh[] = [];
    const portalCrystals: Mesh[] = [];
    const portalLabels: DynamicTexture[] = [];

    const isBonus = Boolean(question.isBonus);

    for (let lane = 0; lane < 3; lane++) {
      const lx = LANE_X[lane];

      // Crystal Pedestal beneath each 3D portal
      const ped = MeshBuilder.CreateCylinder(
        `mb-ped-${index}-${lane}`,
        { height: 0.42, diameterTop: 2.3, diameterBottom: 2.9, tessellation: 12 },
        this.scene
      );
      ped.parent = root;
      ped.position.set(lx, 0.21, 0);
      ped.material = barMat;
      this.disposableMeshes.push(ped);

      // Glowing Energy Portal Ring
      const rMat = new StandardMaterial(`mb-pring-${index}-${lane}`, this.scene);
      const baseRingColor = isBonus ? new Color3(0.98, 0.78, 0.16) : secondary;
      rMat.diffuseColor = baseRingColor;
      rMat.emissiveColor = baseRingColor.scale(0.75);
      portalRingMats.push(rMat);

      const ring = MeshBuilder.CreateTorus(
        `mb-ptorus-${index}-${lane}`,
        { diameter: 3.1, thickness: 0.22, tessellation: 28 },
        this.scene
      );
      ring.parent = root;
      ring.position.set(lx, 2.2, 0);
      ring.material = rMat;
      this.disposableMeshes.push(ring);
      portalRings.push(ring);

      // Levitating Crystal Prism above each portal
      const crystal = MeshBuilder.CreatePolyhedron(
        `mb-pcrys-${index}-${lane}`,
        { type: 1, size: 0.36 },
        this.scene
      );
      crystal.parent = root;
      crystal.position.set(lx, 3.85, 0);
      crystal.material = rMat;
      this.disposableMeshes.push(crystal);
      portalCrystals.push(crystal);
      this.animatedSpinners.push({ node: crystal, rx: 0, ry: 1.8, rz: 0 });
      this.floaters.push({ node: crystal, baseY: 3.85, amp: 0.22, speed: 2.8, phase: lane * 1.4 });

      // Clickable / glowing Answer Portal Disc
      const pTex = new DynamicTexture(`mb-ptex-${index}-${lane}`, { width: 256, height: 256 }, this.scene, true);
      this.renderPortalChoiceTexture(pTex, question.choices[lane], lane, world.accentHex);
      portalLabels.push(pTex);

      const pMat = new StandardMaterial(`mb-pmat-${index}-${lane}`, this.scene);
      pMat.diffuseTexture = pTex;
      pMat.emissiveTexture = pTex;
      pMat.alpha = 0.94;
      pMat.backFaceCulling = false;
      portalMats.push(pMat);

      const disc = MeshBuilder.CreateDisc(`mb-pdisc-${index}-${lane}`, { radius: 1.4, tessellation: 28 }, this.scene);
      disc.parent = root;
      disc.position.set(lx, 2.2, 0);
      disc.rotation.y = Math.PI;
      disc.material = pMat;
      disc.isPickable = true;
      disc.metadata = { arenaIndex: index, portalLane: lane as 0 | 1 | 2 };
      this.disposableMeshes.push(disc);
      portalMeshes.push(disc);
    }

    return {
      index,
      stopZ,
      portalZ,
      question,
      resolved: false,
      isBonusShortcut: isBonus,
      root,
      portalMats: portalMats as [StandardMaterial, StandardMaterial, StandardMaterial],
      portalRingMats: portalRingMats as [StandardMaterial, StandardMaterial, StandardMaterial],
      portalMeshes: portalMeshes as [Mesh, Mesh, Mesh],
      portalRings: portalRings as [Mesh, Mesh, Mesh],
      portalCrystals: portalCrystals as [Mesh, Mesh, Mesh],
      portalLabels: portalLabels as [DynamicTexture, DynamicTexture, DynamicTexture],
      promptTex,
      holoSignBoard,
    };
  }

  private createBossSanctum(z: number, accent: Color3, secondary: Color3): void {
    const root = new TransformNode('mb-boss-core', this.scene);
    root.parent = this.courseRoot;
    root.position.set(0, 3.8, z);
    this.bossCoreRoot = root;

    const bossMat = new StandardMaterial('mb-boss-mat', this.scene);
    bossMat.diffuseColor = new Color3(0.96, 0.24, 0.48);
    bossMat.emissiveColor = new Color3(0.7, 0.14, 0.36);
    this.disposableMats.push(bossMat);

    const nucleus = MeshBuilder.CreatePolyhedron('mb-boss-nuc', { type: 2, size: 1.9 }, this.scene);
    nucleus.parent = root;
    nucleus.material = bossMat;
    this.disposableMeshes.push(nucleus);
    this.animatedSpinners.push({ node: nucleus, rx: 0.4, ry: 0.9, rz: 0.2 });

    for (let i = 0; i < 3; i++) {
      const rMat = new StandardMaterial(`mb-bring-mat-${i}`, this.scene);
      rMat.emissiveColor = i % 2 === 0 ? accent : secondary;
      this.disposableMats.push(rMat);

      const ring = MeshBuilder.CreateTorus(
        `mb-bring-${i}`,
        { diameter: 4.8 + i * 1.45, thickness: 0.24, tessellation: 32 },
        this.scene
      );
      ring.parent = root;
      ring.rotation.set(i * 0.7, i * 0.5, 0);
      ring.material = rMat;
      this.disposableMeshes.push(ring);
      this.bossRings.push(ring);
    }

    this.bossPromptTex = new DynamicTexture('mb-boss-qtex', { width: 768, height: 220 }, this.scene, true);
    const bHoloMat = new StandardMaterial('mb-boss-hmat', this.scene);
    bHoloMat.diffuseTexture = this.bossPromptTex;
    bHoloMat.emissiveTexture = this.bossPromptTex;
    bHoloMat.backFaceCulling = false;
    bHoloMat.alpha = 0.96;
    this.disposableMats.push(bHoloMat);

    const board = MeshBuilder.CreatePlane('mb-boss-board', { width: 11.4, height: 3.1 }, this.scene);
    board.parent = root;
    board.position.set(0, 4.1, 0);
    board.rotation.y = Math.PI;
    board.material = bHoloMat;
    board.isVisible = false;
    this.disposableMeshes.push(board);
    this.bossHoloBoard = board;
  }

  public showBossChallenge(question: MathQuestion | null, accentHex: string): void {
    if (!this.bossHoloBoard || !this.bossPromptTex) return;
    if (!question) {
      this.bossHoloBoard.isVisible = false;
      return;
    }
    this.renderHologramEquation(this.bossPromptTex, question, accentHex);
    this.bossHoloBoard.isVisible = true;
  }

  public shatterBossRing(): void {
    const ring = this.bossRings.pop();
    if (ring) ring.isVisible = false;
    if (this.bossCoreRoot && this.bossRings.length === 0) {
      this.bossCoreRoot.setEnabled(false);
    }
  }

  public setPortalHover(arenaIndex: number, hoveredLane: 0 | 1 | 2 | null): void {
    const arena = this.arenas[arenaIndex];
    if (!arena || arena.resolved) return;
    for (let i = 0; i < 3; i++) {
      const hovered = hoveredLane === i;
      const scale = hovered ? 1.14 : 1.0;
      arena.portalMeshes[i].scaling.setAll(scale);
      arena.portalRings[i].scaling.setAll(scale);
    }
  }

  public markArenaPortalOutcome(arenaIndex: number, chosenLane: 0 | 1 | 2 | null, correct: boolean, correctLane: 0 | 1 | 2): void {
    const arena = this.arenas[arenaIndex];
    if (!arena) return;
    arena.resolved = true;

    for (let i = 0; i < 3; i++) {
      if (i === correctLane) {
        arena.portalRingMats[i].emissiveColor = new Color3(0.14, 0.96, 0.56);
        arena.portalMeshes[i].scaling.setAll(1.16);
      } else if (chosenLane === i && !correct) {
        arena.portalRingMats[i].emissiveColor = new Color3(0.98, 0.34, 0.14);
        arena.portalMats[i].alpha = 0.45;
      } else {
        arena.portalMats[i].alpha = 0.3;
      }
    }
  }

  private renderHologramEquation(tex: DynamicTexture, question: MathQuestion, accentHex: string): void {
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 768, 220);

    // Translucent science-tech holographic backing
    const bgGrad = ctx.createLinearGradient(0, 0, 768, 220);
    bgGrad.addColorStop(0, 'rgba(6, 15, 36, 0.92)');
    bgGrad.addColorStop(0.5, 'rgba(11, 24, 54, 0.95)');
    bgGrad.addColorStop(1, 'rgba(6, 15, 36, 0.92)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(10, 10, 748, 200);

    ctx.strokeStyle = question.isBoss ? '#F43F5E' : question.isBonus ? '#FBBF24' : accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 748, 200);

    // Corner holo brackets
    ctx.fillStyle = question.isBoss ? '#FB7185' : question.isBonus ? '#FDE047' : '#38BDF8';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${question.challengeType.toUpperCase()}  •  ${question.difficultyLabel.toUpperCase()}`,
      384,
      48
    );

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${question.prompt.length > 18 ? 48 : 62}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(question.prompt, 384, 134);
    tex.update();
  }

  private renderPortalChoiceTexture(tex: DynamicTexture, val: string, laneIdx: number, accentHex: string): void {
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 256, 256);

    const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 122);
    grad.addColorStop(0, '#0E1C3D');
    grad.addColorStop(0.7, '#08132B');
    grad.addColorStop(1, accentHex);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(128, 128, 122, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#7DD3FC';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`PORTAL ${laneIdx + 1}`, 128, 56);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${val.length > 4 ? 54 : 76}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(val, 128, 140);
    tex.update();
  }

  public update(dt: number, elapsedSec: number): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    for (const s of this.animatedSpinners) {
      s.node.rotation.x += s.rx * safeDt;
      s.node.rotation.y += s.ry * safeDt;
      s.node.rotation.z += s.rz * safeDt;
    }

    for (const f of this.floaters) {
      f.node.position.y = f.baseY + Math.sin(elapsedSec * f.speed + f.phase) * f.amp;
    }

    for (const c of this.coins) {
      if (!c.collected) {
        c.mesh.rotation.y += safeDt * 2.8;
        c.mesh.position.y = c.y + Math.sin(elapsedSec * 3.4 + c.id) * 0.14;
      }
    }

    if (this.bossCoreRoot && this.bossCoreRoot.isEnabled()) {
      this.bossCoreRoot.position.y = 3.8 + Math.sin(elapsedSec * 2.2) * 0.35;
      this.bossRings.forEach((r, idx) => {
        r.rotation.y += safeDt * (1.1 + idx * 0.4);
        r.rotation.x += safeDt * (idx % 2 === 0 ? 0.65 : -0.65);
      });
    }

    if (this.finishPortalMesh) {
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
