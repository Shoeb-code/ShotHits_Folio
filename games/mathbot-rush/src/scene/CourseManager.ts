import {
  Color3,
  Color4,
  DirectionalLight,
  DynamicTexture,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { MathLevelConfig, MathQuestion, MathWorldTheme } from '../types.js';

export const LANE_X: readonly [number, number, number] = [-3.2, 0, 3.2];

export interface GateInstance {
  index: number;
  z: number;
  question: MathQuestion;
  resolved: boolean;
  isBonusShortcut: boolean;
  isTimed: boolean;
  root: TransformNode;
  portalMats: [StandardMaterial, StandardMaterial, StandardMaterial];
  portalMeshes: [Mesh, Mesh, Mesh];
  portalLabels: [DynamicTexture, DynamicTexture, DynamicTexture];
  promptTex: DynamicTexture;
  archMat: StandardMaterial;
  shutterMesh?: Mesh;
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

  public gates: GateInstance[] = [];
  public coins: CoinItem[] = [];
  public barriers: BarrierObstacle[] = [];
  public movingDecks: MovingDeck[] = [];
  public checkpoints: CheckpointPad[] = [];
  public finishZ = 220;
  public bossZ = 0;

  private bossCoreRoot: TransformNode | null = null;
  private bossRings: Mesh[] = [];
  private finishPortalMesh: Mesh | null = null;

  private hemiLight: HemisphericLight;
  private sunLight: DirectionalLight;
  private disposableMeshes: Mesh[] = [];
  private disposableMats: Array<StandardMaterial | PBRMaterial> = [];
  private disposableTex: DynamicTexture[] = [];
  private particlePool: BurstParticle[] = [];

  constructor(private scene: Scene, shadowsEnabled = true) {
    this.worldRoot = new TransformNode('world-root', scene);
    this.courseRoot = new TransformNode('course-root', scene);
    this.courseRoot.parent = this.worldRoot;

    this.hemiLight = new HemisphericLight('mb-hemi', new Vector3(0.15, 1, 0.25), scene);
    this.hemiLight.intensity = 0.88;

    this.sunLight = new DirectionalLight('mb-sun', new Vector3(-0.35, -0.82, 0.45), scene);
    this.sunLight.position = new Vector3(16, 36, -12);
    this.sunLight.intensity = 1.65;

    this.shadowGen = new ShadowGenerator(shadowsEnabled ? 1024 : 512, this.sunLight);
    this.shadowGen.useBlurExponentialShadowMap = shadowsEnabled;
    this.shadowGen.blurKernel = 12;

    this.initParticlePool();
  }

  private initParticlePool(): void {
    for (let i = 0; i < 42; i++) {
      const mat = new StandardMaterial(`mb-part-mat-${i}`, this.scene);
      mat.emissiveColor = new Color3(0.15, 0.9, 1);
      mat.disableLighting = true;
      const mesh = MeshBuilder.CreatePolyhedron(`mb-part-${i}`, { type: 1, size: 0.18 }, this.scene);
      mesh.material = mat;
      mesh.isVisible = false;
      this.particlePool.push({
        mesh,
        vel: Vector3.Zero(),
        life: 0,
        maxLife: 0.6,
        mat,
      });
    }
  }

  public spawnBurst(pos: Vector3, color: Color3, count = 18): void {
    let spawned = 0;
    for (const p of this.particlePool) {
      if (p.life > 0) continue;
      p.mesh.position.copyFrom(pos);
      p.mesh.position.y += 1.0;
      p.vel.set(
        (Math.random() - 0.5) * 9.5,
        3.2 + Math.random() * 5.8,
        (Math.random() - 0.5) * 9.5
      );
      p.mat.emissiveColor.copyFrom(color);
      p.maxLife = 0.55 + Math.random() * 0.35;
      p.life = p.maxLife;
      p.mesh.isVisible = true;
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  public clearCourse(): void {
    for (const g of this.gates) {
      g.portalLabels.forEach((t) => t.dispose());
      g.portalMats.forEach((m) => m.dispose());
      g.promptTex.dispose();
      g.archMat.dispose();
      g.root.dispose();
    }
    this.gates = [];
    this.coins = [];
    this.barriers = [];
    this.movingDecks = [];
    this.checkpoints = [];
    this.bossRings = [];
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

    this.scene.clearColor = new Color4(world.skyHorizon[0], world.skyHorizon[1], world.skyHorizon[2], 1);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogColor = new Color3(...world.fogColor);
    this.scene.fogDensity = 0.0085;

    const accent = Color3.FromHexString(world.accentHex);
    const secondary = Color3.FromHexString(world.secondaryHex);

    const trackMat = new PBRMaterial('mb-track-mat', this.scene);
    trackMat.albedoColor = new Color3(...world.trackColor);
    trackMat.metallic = 0.45;
    trackMat.roughness = 0.42;
    this.disposableMats.push(trackMat);

    const railMat = new StandardMaterial('mb-rail-mat', this.scene);
    railMat.diffuseColor = new Color3(...world.railColor);
    railMat.emissiveColor = new Color3(world.railColor[0] * 0.7, world.railColor[1] * 0.7, world.railColor[2] * 0.7);
    this.disposableMats.push(railMat);

    const dividerMat = new StandardMaterial('mb-div-mat', this.scene);
    dividerMat.emissiveColor = accent.scale(0.38);
    dividerMat.diffuseColor = accent.scale(0.45);
    this.disposableMats.push(dividerMat);

    const gateSpanCount = Math.max(1, questions.length);
    const bossExtraSpace = level.bossQuestions > 0 ? 40 : 18;
    const totalLen = gateSpanCount * level.gateSpacing + bossExtraSpace + 26;
    this.finishZ = totalLen - 14;
    this.bossZ = level.bossQuestions > 0 ? this.finishZ - 20 : 0;

    // Main futuristic highway deck
    const deck = MeshBuilder.CreateBox('mb-main-deck', { width: 12.2, height: 1.1, depth: totalLen }, this.scene);
    deck.position.set(0, -0.55, totalLen / 2 - 12);
    deck.parent = this.courseRoot;
    deck.material = trackMat;
    deck.receiveShadows = true;
    this.disposableMeshes.push(deck);

    // Side glowing energy rails
    for (const sideX of [-6.05, 6.05]) {
      const rail = MeshBuilder.CreateBox(`mb-rail-${sideX}`, { width: 0.28, height: 0.34, depth: totalLen }, this.scene);
      rail.position.set(sideX, 0.16, totalLen / 2 - 12);
      rail.parent = this.courseRoot;
      rail.material = railMat;
      this.disposableMeshes.push(rail);
    }

    // Lane strips between the 3 lanes
    for (const divX of [-1.6, 1.6]) {
      const strip = MeshBuilder.CreateBox(`mb-strip-${divX}`, { width: 0.09, height: 0.02, depth: totalLen }, this.scene);
      strip.position.set(divX, 0.015, totalLen / 2 - 12);
      strip.parent = this.courseRoot;
      strip.material = dividerMat;
      this.disposableMeshes.push(strip);
    }

    // Decorative 3D world-themed scenery along left & right flanks
    this.buildSceneryProps(world, totalLen, accent, secondary);

    // Coin & Crystal materials
    const coinMat = new PBRMaterial('mb-coin-mat', this.scene);
    coinMat.albedoColor = new Color3(1, 0.8, 0.15);
    coinMat.emissiveColor = new Color3(0.42, 0.28, 0.02);
    coinMat.metallic = 0.88;
    coinMat.roughness = 0.16;
    this.disposableMats.push(coinMat);

    const crystalMat = new StandardMaterial('mb-crystal-mat', this.scene);
    crystalMat.diffuseColor = accent;
    crystalMat.emissiveColor = accent.scale(0.8);
    this.disposableMats.push(crystalMat);

    const barrierMat = new StandardMaterial('mb-barrier-mat', this.scene);
    barrierMat.diffuseColor = new Color3(0.96, 0.35, 0.12);
    barrierMat.emissiveColor = new Color3(0.75, 0.2, 0.05);
    barrierMat.alpha = 0.88;
    this.disposableMats.push(barrierMat);

    let coinSeq = 0;
    const cpIndices = new Set<number>();
    if (level.checkpoints >= 1) cpIndices.add(Math.floor(gateSpanCount / 2));
    if (level.checkpoints >= 2) cpIndices.add(Math.floor(gateSpanCount * 0.75));

    // Build interactive Math Gates, Coins, Barriers, Moving Decks & Checkpoints
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const gateZ = 28 + i * level.gateSpacing;
      const isBonus = Boolean(q.isBonus);
      const isTimed = level.hasTimedGates && !isBonus && i % 2 === 1;

      const gate = this.createMathGate(i, gateZ, q, isBonus, isTimed, accent, secondary);
      this.gates.push(gate);

      // Trail of collectible coins leading into a lane prior to each gate
      const coinLane = (i % 3) as 0 | 1 | 2;
      for (let c = 0; c < 3; c++) {
        coinSeq += 1;
        const cz = gateZ - 16 + c * 3.8;
        const isCrystal = c === 2;
        const mesh = isCrystal
          ? MeshBuilder.CreatePolyhedron(`mb-crys-${coinSeq}`, { type: 1, size: 0.42 }, this.scene)
          : MeshBuilder.CreateCylinder(`mb-coin-${coinSeq}`, { height: 0.14, diameter: 0.72, tessellation: 14 }, this.scene);
        if (!isCrystal) {
          mesh.rotation.x = Math.PI / 2;
        }
        mesh.position.set(LANE_X[coinLane], 0.95, cz);
        mesh.parent = this.courseRoot;
        mesh.material = isCrystal ? crystalMat : coinMat;
        this.disposableMeshes.push(mesh);
        this.coins.push({
          id: coinSeq,
          x: LANE_X[coinLane],
          y: 0.95,
          z: cz,
          isCrystal,
          collected: false,
          mesh,
        });
      }

      // Energy Jump Barriers (on levels with barriers enabled)
      if (level.hasBarriers && i > 0 && i % 2 === 0) {
        const bLane = ((i + 1) % 3) as 0 | 1 | 2;
        const bz = gateZ - 11;
        const bMesh = MeshBuilder.CreateBox(`mb-bar-${i}`, { width: 2.75, height: 0.85, depth: 0.42 }, this.scene);
        bMesh.position.set(LANE_X[bLane], 0.45, bz);
        bMesh.parent = this.courseRoot;
        bMesh.material = barrierMat;
        this.disposableMeshes.push(bMesh);
        this.barriers.push({ z: bz, lane: bLane, hit: false, mesh: bMesh });

        // Bonus coin hovering above barrier to reward jumping!
        coinSeq += 1;
        const arcCoin = MeshBuilder.CreatePolyhedron(`mb-arc-c-${coinSeq}`, { type: 1, size: 0.45 }, this.scene);
        arcCoin.position.set(LANE_X[bLane], 2.25, bz);
        arcCoin.parent = this.courseRoot;
        arcCoin.material = crystalMat;
        this.disposableMeshes.push(arcCoin);
        this.coins.push({
          id: coinSeq,
          x: LANE_X[bLane],
          y: 2.25,
          z: bz,
          isCrystal: true,
          collected: false,
          mesh: arcCoin,
        });
      }

      // Moving energy booster decks on advanced levels
      if (level.hasMovingPlatforms && i % 2 === 1) {
        const mz = gateZ - 9;
        const mMesh = MeshBuilder.CreateBox(`mb-mdeck-${i}`, { width: 3.1, height: 0.22, depth: 4.5 }, this.scene);
        mMesh.position.set(0, 0.14, mz);
        mMesh.parent = this.courseRoot;
        mMesh.material = railMat;
        this.disposableMeshes.push(mMesh);
        this.movingDecks.push({
          z: mz,
          baseX: 0,
          amp: 3.0,
          freq: 1.5,
          phase: i * 1.1,
          currentX: 0,
          mesh: mMesh,
        });
      }

      // Checkpoint pads
      if (cpIndices.has(i)) {
        const cpMat = new StandardMaterial(`mb-cp-mat-${i}`, this.scene);
        cpMat.diffuseColor = new Color3(0.2, 0.6, 0.95);
        cpMat.emissiveColor = new Color3(0.08, 0.35, 0.72);
        this.disposableMats.push(cpMat);
        const cpMesh = MeshBuilder.CreateBox(`mb-cp-${i}`, { width: 11.4, height: 0.08, depth: 2.2 }, this.scene);
        cpMesh.position.set(0, 0.04, gateZ + 6);
        cpMesh.parent = this.courseRoot;
        cpMesh.material = cpMat;
        this.disposableMeshes.push(cpMesh);
        this.checkpoints.push({
          index: this.checkpoints.length + 1,
          z: gateZ + 6,
          activated: false,
          mesh: cpMesh,
          mat: cpMat,
        });
      }
    }

    // Boss Guardian Core when level has bossQuestions > 0
    if (level.bossQuestions > 0) {
      this.createBossCore(this.bossZ, accent, secondary);
    }

    // Victory Finish Portal
    const portalMat = new StandardMaterial('mb-finish-mat', this.scene);
    portalMat.diffuseColor = new Color3(0.15, 0.95, 0.65);
    portalMat.emissiveColor = new Color3(0.08, 0.75, 0.45);
    this.disposableMats.push(portalMat);

    const finishTorus = MeshBuilder.CreateTorus('mb-finish-portal', { diameter: 8.8, thickness: 0.6, tessellation: 32 }, this.scene);
    finishTorus.position.set(0, 4.1, this.finishZ);
    finishTorus.parent = this.courseRoot;
    finishTorus.material = portalMat;
    this.disposableMeshes.push(finishTorus);
    this.finishPortalMesh = finishTorus;
  }

  private buildSceneryProps(
    world: MathWorldTheme,
    totalLen: number,
    accent: Color3,
    secondary: Color3
  ): void {
    const propMat = new PBRMaterial('mb-prop-mat', this.scene);
    propMat.albedoColor = new Color3(world.trackColor[0] * 1.25, world.trackColor[1] * 1.25, world.trackColor[2] * 1.25);
    propMat.metallic = 0.55;
    propMat.roughness = 0.32;
    this.disposableMats.push(propMat);

    const glowPropMat = new StandardMaterial('mb-prop-glow', this.scene);
    glowPropMat.diffuseColor = accent;
    glowPropMat.emissiveColor = accent.scale(0.65);
    this.disposableMats.push(glowPropMat);

    const secPropMat = new StandardMaterial('mb-prop-sec', this.scene);
    secPropMat.diffuseColor = secondary;
    secPropMat.emissiveColor = secondary.scale(0.5);
    this.disposableMats.push(secPropMat);

    const step = 18;
    for (let z = 6; z < totalLen; z += step) {
      for (const side of [-1, 1]) {
        const px = side * (9.5 + (z % 36 === 6 ? 1.5 : 3.2));
        if (world.propStyle === 'crystal' || world.propStyle === 'dimension') {
          const spire = MeshBuilder.CreateCylinder(
            `mb-spire-${z}-${side}`,
            { height: 7 + (z % 5), diameterTop: 0.2, diameterBottom: 2.2, tessellation: 6 },
            this.scene
          );
          spire.position.set(px, 2.5, z);
          spire.rotation.z = side * -0.18;
          spire.parent = this.courseRoot;
          spire.material = side > 0 ? glowPropMat : propMat;
          this.disposableMeshes.push(spire);
        } else if (world.propStyle === 'jungle') {
          const trunk = MeshBuilder.CreateCylinder(`mb-vine-${z}-${side}`, { height: 6.5, diameter: 0.9, tessellation: 8 }, this.scene);
          trunk.position.set(px, 2.8, z);
          trunk.parent = this.courseRoot;
          trunk.material = propMat;
          this.disposableMeshes.push(trunk);

          const canopy = MeshBuilder.CreateSphere(`mb-canopy-${z}-${side}`, { diameter: 3.4, segments: 10 }, this.scene);
          canopy.position.set(px, 6.2, z);
          canopy.parent = this.courseRoot;
          canopy.material = glowPropMat;
          this.disposableMeshes.push(canopy);
        } else {
          // Academy / City / Station futuristic monoliths & rings
          const tower = MeshBuilder.CreateBox(
            `mb-tower-${z}-${side}`,
            { width: 2.4, height: 8 + ((z * 3) % 7), depth: 2.4 },
            this.scene
          );
          tower.position.set(px, 3.2, z);
          tower.parent = this.courseRoot;
          tower.material = propMat;
          this.disposableMeshes.push(tower);

          const ring = MeshBuilder.CreateBox(`mb-band-${z}-${side}`, { width: 2.6, height: 0.36, depth: 2.6 }, this.scene);
          ring.position.set(px, 5.2, z);
          ring.parent = this.courseRoot;
          ring.material = side > 0 ? glowPropMat : secPropMat;
          this.disposableMeshes.push(ring);
        }
      }
    }
  }

  private createMathGate(
    index: number,
    z: number,
    question: MathQuestion,
    isBonus: boolean,
    isTimed: boolean,
    accent: Color3,
    secondary: Color3
  ): GateInstance {
    const root = new TransformNode(`mb-gate-${index}`, this.scene);
    root.parent = this.courseRoot;
    root.position.set(0, 0, z);

    const archMat = new StandardMaterial(`mb-arch-mat-${index}`, this.scene);
    const frameColor = isBonus ? new Color3(0.98, 0.78, 0.16) : isTimed ? new Color3(0.96, 0.42, 0.16) : accent;
    archMat.diffuseColor = frameColor;
    archMat.emissiveColor = frameColor.scale(0.55);

    // Pillars flanking lanes + overhead beam
    for (const px of [-5.2, 5.2]) {
      const pillar = MeshBuilder.CreateBox(`mb-gp-${index}-${px}`, { width: 0.55, height: 5.4, depth: 0.7 }, this.scene);
      pillar.parent = root;
      pillar.position.set(px, 2.7, 0);
      pillar.material = archMat;
      this.disposableMeshes.push(pillar);
    }

    const headerBeam = MeshBuilder.CreateBox(`mb-gbeam-${index}`, { width: 11.1, height: 0.55, depth: 0.8 }, this.scene);
    headerBeam.parent = root;
    headerBeam.position.set(0, 5.45, 0);
    headerBeam.material = archMat;
    this.disposableMeshes.push(headerBeam);

    // Floating holographic equation banner above gate
    const promptTex = new DynamicTexture(`mb-qtex-${index}`, { width: 512, height: 140 }, this.scene, true);
    this.renderPromptTexture(promptTex, question.prompt, isBonus, isTimed);

    const signMat = new StandardMaterial(`mb-sign-mat-${index}`, this.scene);
    signMat.diffuseTexture = promptTex;
    signMat.emissiveTexture = promptTex;
    signMat.backFaceCulling = false;
    this.disposableMats.push(signMat);

    const signBoard = MeshBuilder.CreatePlane(`mb-qsign-${index}`, { width: 9.2, height: 2.3 }, this.scene);
    signBoard.parent = root;
    signBoard.position.set(0, 6.75, 0);
    signBoard.rotation.y = Math.PI;
    signBoard.material = signMat;
    this.disposableMeshes.push(signBoard);

    let shutterMesh: Mesh | undefined;
    if (isTimed) {
      shutterMesh = MeshBuilder.CreateBox(`mb-shutter-${index}`, { width: 10.2, height: 0.28, depth: 0.25 }, this.scene);
      shutterMesh.parent = root;
      shutterMesh.position.set(0, 4.9, 0);
      shutterMesh.material = archMat;
      this.disposableMeshes.push(shutterMesh);
    }

    const portalMats: StandardMaterial[] = [];
    const portalMeshes: Mesh[] = [];
    const portalLabels: DynamicTexture[] = [];

    for (let lane = 0; lane < 3; lane++) {
      const lx = LANE_X[lane];
      const pTex = new DynamicTexture(`mb-ptex-${index}-${lane}`, { width: 256, height: 256 }, this.scene, true);
      this.renderPortalNumberTexture(pTex, question.choices[lane], isBonus ? '#F59E0B' : '#0EA5E9');
      portalLabels.push(pTex);

      const pMat = new StandardMaterial(`mb-pmat-${index}-${lane}`, this.scene);
      pMat.diffuseTexture = pTex;
      pMat.emissiveTexture = pTex;
      pMat.alpha = 0.92;
      pMat.backFaceCulling = false;
      portalMats.push(pMat);

      // Glowing portal arch frame
      const ringMat = new StandardMaterial(`mb-pring-${index}-${lane}`, this.scene);
      ringMat.diffuseColor = secondary;
      ringMat.emissiveColor = (isBonus ? frameColor : secondary).scale(0.65);
      this.disposableMats.push(ringMat);

      const frame = MeshBuilder.CreateTorus(`mb-pframe-${index}-${lane}`, { diameter: 2.55, thickness: 0.16, tessellation: 24 }, this.scene);
      frame.parent = root;
      frame.position.set(lx, 1.8, 0);
      frame.material = ringMat;
      this.disposableMeshes.push(frame);

      const disc = MeshBuilder.CreateDisc(`mb-pdisc-${index}-${lane}`, { radius: 1.18, tessellation: 24 }, this.scene);
      disc.parent = root;
      disc.position.set(lx, 1.8, 0);
      disc.rotation.y = Math.PI;
      disc.material = pMat;
      this.disposableMeshes.push(disc);
      portalMeshes.push(disc);
    }

    return {
      index,
      z,
      question,
      resolved: false,
      isBonusShortcut: isBonus,
      isTimed,
      root,
      portalMats: portalMats as [StandardMaterial, StandardMaterial, StandardMaterial],
      portalMeshes: portalMeshes as [Mesh, Mesh, Mesh],
      portalLabels: portalLabels as [DynamicTexture, DynamicTexture, DynamicTexture],
      promptTex,
      archMat,
      shutterMesh,
    };
  }

  private createBossCore(z: number, accent: Color3, secondary: Color3): void {
    const root = new TransformNode('mb-boss-core', this.scene);
    root.parent = this.courseRoot;
    root.position.set(0, 3.6, z);
    this.bossCoreRoot = root;

    const bossMat = new StandardMaterial('mb-boss-mat', this.scene);
    bossMat.diffuseColor = new Color3(0.95, 0.25, 0.45);
    bossMat.emissiveColor = new Color3(0.65, 0.12, 0.35);
    this.disposableMats.push(bossMat);

    const nucleus = MeshBuilder.CreatePolyhedron('mb-boss-nuc', { type: 2, size: 1.7 }, this.scene);
    nucleus.parent = root;
    nucleus.material = bossMat;
    this.disposableMeshes.push(nucleus);

    for (let i = 0; i < 3; i++) {
      const rMat = new StandardMaterial(`mb-bring-mat-${i}`, this.scene);
      rMat.emissiveColor = i % 2 === 0 ? accent : secondary;
      this.disposableMats.push(rMat);

      const ring = MeshBuilder.CreateTorus(`mb-bring-${i}`, { diameter: 4.5 + i * 1.35, thickness: 0.22, tessellation: 30 }, this.scene);
      ring.parent = root;
      ring.rotation.set(i * 0.7, i * 0.5, 0);
      ring.material = rMat;
      this.disposableMeshes.push(ring);
      this.bossRings.push(ring);
    }
  }

  public shatterBossRing(): void {
    const ring = this.bossRings.pop();
    if (ring) {
      ring.isVisible = false;
    }
    if (this.bossCoreRoot && this.bossRings.length === 0) {
      this.bossCoreRoot.setEnabled(false);
    }
  }

  public markGateResult(gate: GateInstance, chosenLane: 0 | 1 | 2, correct: boolean): void {
    gate.resolved = true;
    const hitColor = correct ? new Color3(0.18, 0.96, 0.55) : new Color3(0.98, 0.38, 0.16);
    gate.archMat.emissiveColor = hitColor;
    gate.portalMats.forEach((m, idx) => {
      m.alpha = idx === chosenLane ? 0.22 : 0.35;
    });
  }

  private renderPromptTexture(tex: DynamicTexture, text: string, isBonus: boolean, isTimed: boolean): void {
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = isBonus ? '#3B2305' : isTimed ? '#331208' : '#08152B';
    ctx.fillRect(0, 0, 512, 140);

    ctx.strokeStyle = isBonus ? '#FBBF24' : isTimed ? '#FB923C' : '#22D3EE';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 500, 128);

    if (isBonus || isTimed) {
      ctx.fillStyle = isBonus ? '#FDE047' : '#FDBA74';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isBonus ? 'BONUS SHORTCUT' : 'TIMED GATE', 256, 36);
    }

    ctx.fillStyle = '#F8FAFC';
    ctx.font = `900 ${text.length > 16 ? 34 : 44}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, isBonus || isTimed ? 88 : 72);
    tex.update();
  }

  private renderPortalNumberTexture(tex: DynamicTexture, val: string, accentHex: string): void {
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 256, 256);

    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
    grad.addColorStop(0, '#0F172A');
    grad.addColorStop(0.75, '#091834');
    grad.addColorStop(1, accentHex);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(128, 128, 120, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${val.length > 4 ? 54 : 74}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(val, 128, 130);
    tex.update();
  }

  public update(dt: number, elapsedSec: number): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    // Rotate floating coins & crystals
    for (const c of this.coins) {
      if (!c.collected) {
        c.mesh.rotation.y += safeDt * 2.8;
        c.mesh.position.y = c.y + Math.sin(elapsedSec * 3.4 + c.id) * 0.14;
      }
    }

    // Oscillate moving decks
    for (const d of this.movingDecks) {
      d.currentX = d.baseX + Math.sin(elapsedSec * d.freq + d.phase) * d.amp;
      d.mesh.position.x = d.currentX;
    }

    // Animate Boss Core rings
    if (this.bossCoreRoot && this.bossCoreRoot.isEnabled()) {
      this.bossCoreRoot.position.y = 3.6 + Math.sin(elapsedSec * 2.4) * 0.35;
      this.bossRings.forEach((r, idx) => {
        r.rotation.y += safeDt * (1.2 + idx * 0.45);
        r.rotation.x += safeDt * (idx % 2 === 0 ? 0.7 : -0.7);
      });
    }

    if (this.finishPortalMesh) {
      this.finishPortalMesh.rotation.z += safeDt * 1.1;
    }

    // Step pooled 3D particle bursts
    for (const p of this.particlePool) {
      if (p.life <= 0) continue;
      p.life -= safeDt;
      if (p.life <= 0) {
        p.mesh.isVisible = false;
        continue;
      }
      p.vel.y -= 14 * safeDt;
      p.mesh.position.addInPlace(p.vel.scale(safeDt));
      const scale = Math.max(0.1, p.life / p.maxLife);
      p.mesh.scaling.setAll(scale);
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
    this.hemiLight.dispose();
    this.sunLight.dispose();
    this.courseRoot.dispose();
    this.worldRoot.dispose();
  }
}
