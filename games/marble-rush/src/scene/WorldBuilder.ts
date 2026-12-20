import {
  Color3,
  Color4,
  DirectionalLight,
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
import type { GemRuntime, ObstacleRuntime, SegmentRuntime } from '../physics/MarblePhysicsEngine.js';
import type { MarbleLevelConfig, MarbleWorldTheme } from '../types.js';

interface SegmentVisual {
  node: TransformNode;
  baseMat?: StandardMaterial;
}

interface ObstacleVisual {
  root: TransformNode;
  armOrBob: Mesh | TransformNode;
}

export class WorldBuilder {
  public readonly worldRoot: TransformNode;
  public readonly trackRoot: TransformNode;
  public readonly shadowGen: ShadowGenerator;

  private hemiLight: HemisphericLight;
  private sunLight: DirectionalLight;

  private segVisuals: SegmentVisual[] = [];
  private obsVisuals: ObstacleVisual[] = [];
  private gemMeshes: Mesh[] = [];
  private sceneryMeshes: Mesh[] = [];
  private mats: Array<StandardMaterial | PBRMaterial> = [];
  private finishRing: Mesh | null = null;

  constructor(private scene: Scene, shadowsEnabled = true) {
    this.worldRoot = new TransformNode('mr-world-root', scene);
    this.trackRoot = new TransformNode('mr-track-root', scene);
    this.trackRoot.parent = this.worldRoot;

    this.hemiLight = new HemisphericLight('mr-hemi', new Vector3(0.2, 1, 0.25), scene);
    this.hemiLight.intensity = 0.88;

    this.sunLight = new DirectionalLight('mr-sun', new Vector3(-0.38, -0.82, 0.42), scene);
    this.sunLight.position = new Vector3(24, 54, -20);
    this.sunLight.intensity = 1.65;

    this.shadowGen = new ShadowGenerator(shadowsEnabled ? 1024 : 512, this.sunLight);
    this.shadowGen.useBlurExponentialShadowMap = shadowsEnabled;
    this.shadowGen.blurKernel = 12;
  }

  public clear(): void {
    this.segVisuals.forEach((s) => s.node.dispose());
    this.segVisuals = [];
    this.obsVisuals.forEach((o) => o.root.dispose());
    this.obsVisuals = [];
    this.gemMeshes.forEach((g) => g.dispose());
    this.gemMeshes = [];
    this.sceneryMeshes.forEach((m) => m.dispose());
    this.sceneryMeshes = [];
    this.mats.forEach((m) => m.dispose());
    this.mats = [];
    this.finishRing = null;
  }

  public build(
    world: MarbleWorldTheme,
    level: MarbleLevelConfig,
    segments: SegmentRuntime[],
    obstacles: ObstacleRuntime[],
    gems: GemRuntime[]
  ): void {
    this.clear();

    this.scene.clearColor = new Color4(world.skyHorizon[0], world.skyHorizon[1], world.skyHorizon[2], 1);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogColor = new Color3(...world.fogColor);
    this.scene.fogDensity = 0.0052;

    const accent = Color3.FromHexString(world.accentHex);
    const secondary = Color3.FromHexString(world.secondaryHex);

    const trackMat = new PBRMaterial('mr-track-mat', this.scene);
    trackMat.albedoColor = new Color3(...world.trackColor);
    trackMat.metallic = world.style === 'neon' ? 0.55 : 0.25;
    trackMat.roughness = world.style === 'arctic' ? 0.09 : 0.42;
    this.mats.push(trackMat);

    const iceMat = new PBRMaterial('mr-ice-mat', this.scene);
    iceMat.albedoColor = new Color3(0.68, 0.92, 1.0);
    iceMat.metallic = 0.2;
    iceMat.roughness = 0.05;
    iceMat.alpha = 0.92;
    this.mats.push(iceMat);

    const railMat = new StandardMaterial('mr-rail-mat', this.scene);
    railMat.diffuseColor = new Color3(...world.railColor);
    railMat.emissiveColor = accent.scale(world.style === 'neon' || world.style === 'lava' ? 0.72 : 0.35);
    this.mats.push(railMat);

    const boostMat = new StandardMaterial('mr-boost-mat', this.scene);
    boostMat.diffuseColor = new Color3(0.08, 0.92, 0.65);
    boostMat.emissiveColor = new Color3(0.05, 0.65, 0.42);
    this.mats.push(boostMat);

    const bounceMat = new StandardMaterial('mr-bounce-mat', this.scene);
    bounceMat.diffuseColor = new Color3(0.98, 0.52, 0.14);
    bounceMat.emissiveColor = new Color3(0.75, 0.32, 0.06);
    this.mats.push(bounceMat);

    const breakMat = new StandardMaterial('mr-break-mat', this.scene);
    breakMat.diffuseColor = new Color3(0.88, 0.62, 0.36);
    breakMat.emissiveColor = new Color3(0.28, 0.14, 0.04);
    this.mats.push(breakMat);

    const cpMat = new StandardMaterial('mr-cp-mat', this.scene);
    cpMat.diffuseColor = accent;
    cpMat.emissiveColor = accent.scale(0.5);
    this.mats.push(cpMat);

    // 1. Build 3D Track Segments directly aligned to Physics Segments
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const sp = seg.spec;
      const node = new TransformNode(`mr-seg-${i}`, this.scene);
      node.parent = this.trackRoot;
      node.position.set(seg.x, seg.y, seg.z);
      // Matching exact physics rotation: Roll (Z) -> -Pitch (X) -> Yaw (Y)
      node.rotation.set(-sp.pitchRad, sp.yawRad, sp.rollRad);

      if (sp.isHalfPipe) {
        // Curved U-trough composed of 7 continuous longitudinal rib facets matching parabolic curve
        const strips = 7;
        const halfW = sp.width * 0.5;
        for (let sIdx = 0; sIdx < strips; sIdx++) {
          const u0 = -1 + (sIdx / strips) * 2;
          const u1 = -1 + ((sIdx + 1) / strips) * 2;
          const uMid = (u0 + u1) * 0.5;
          const xMid = uMid * halfW;
          const yMid = uMid * uMid * 1.45;
          const stripW = (sp.width / strips) * 1.15;
          const tilt = Math.atan((2.9 * uMid) / Math.max(0.5, halfW));
          const rib = MeshBuilder.CreateBox(
            `mr-hp-${i}-${sIdx}`,
            { width: stripW, height: sp.thickness, depth: sp.length },
            this.scene
          );
          rib.parent = node;
          rib.position.set(xMid, yMid, 0);
          rib.rotation.z = tilt;
          rib.material = trackMat;
          rib.receiveShadows = true;
        }
      } else {
        const deck = MeshBuilder.CreateBox(
          `mr-deck-${i}`,
          { width: sp.width, height: sp.thickness, depth: sp.length },
          this.scene
        );
        deck.parent = node;
        deck.material = sp.isIce
          ? iceMat
          : sp.kind === 'boost_pad'
            ? boostMat
            : sp.kind === 'bounce_pad'
              ? bounceMat
              : sp.isBreakable
                ? breakMat
                : trackMat;
        deck.receiveShadows = true;
      }

      // Guardrails
      if (sp.hasWalls) {
        for (const side of [-1, 1]) {
          const wall = MeshBuilder.CreateBox(
            `mr-wall-${i}-${side}`,
            { width: 0.24, height: 0.65, depth: sp.length },
            this.scene
          );
          wall.parent = node;
          wall.position.set(side * (sp.width * 0.5 - 0.12), sp.thickness * 0.5 + 0.32, 0);
          wall.material = railMat;
        }
      } else {
        // Subtle glowing edge trim strips even on open paths
        for (const side of [-1, 1]) {
          const trim = MeshBuilder.CreateBox(
            `mr-trim-${i}-${side}`,
            { width: 0.12, height: 0.08, depth: sp.length },
            this.scene
          );
          trim.parent = node;
          trim.position.set(side * (sp.width * 0.5 - 0.06), sp.thickness * 0.5 + 0.04, 0);
          trim.material = railMat;
        }
      }

      let segCpMat: StandardMaterial | undefined;
      if (sp.isCheckpoint) {
        segCpMat = cpMat.clone(`mr-cp-arch-${i}`);
        this.mats.push(segCpMat);
        const arch = MeshBuilder.CreateTorus(
          `mr-cparch-${i}`,
          { diameter: sp.width * 0.85, thickness: 0.28, tessellation: 24 },
          this.scene
        );
        arch.parent = node;
        arch.position.set(0, sp.thickness * 0.5 + 2.2, 0);
        arch.material = segCpMat;
      }

      if (sp.isFinish) {
        const finMat = new StandardMaterial(`mr-fin-mat-${i}`, this.scene);
        finMat.diffuseColor = new Color3(0.16, 0.96, 0.62);
        finMat.emissiveColor = new Color3(0.08, 0.78, 0.45);
        this.mats.push(finMat);
        const finTorus = MeshBuilder.CreateTorus(
          `mr-fin-torus-${i}`,
          { diameter: sp.width * 0.92, thickness: 0.42, tessellation: 30 },
          this.scene
        );
        finTorus.parent = node;
        finTorus.position.set(0, sp.thickness * 0.5 + 3.2, 0);
        finTorus.material = finMat;
        this.finishRing = finTorus;
      }

      this.segVisuals.push({ node, baseMat: segCpMat });
    }

    // 2. Build Physical Obstacle Meshes
    const obsMat = new PBRMaterial('mr-obs-mat', this.scene);
    obsMat.albedoColor = secondary;
    obsMat.emissiveColor = secondary.scale(0.45);
    obsMat.metallic = 0.72;
    obsMat.roughness = 0.24;
    this.mats.push(obsMat);

    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      const sp = ob.spec;
      const root = new TransformNode(`mr-obs-${i}`, this.scene);
      root.parent = this.trackRoot;
      root.position.set(ob.x, ob.y, ob.z);

      if (sp.kind === 'bouncer') {
        const dome = MeshBuilder.CreateSphere(`mr-bnc-${i}`, { diameter: sp.radius * 2, segments: 18 }, this.scene);
        dome.parent = root;
        dome.material = bounceMat;
        this.obsVisuals.push({ root, armOrBob: dome });
      } else if (sp.kind === 'pendulum') {
        // Overhead support crossbar
        const beam = MeshBuilder.CreateBox(`mr-pbeam-${i}`, { width: 5.5, height: 0.3, depth: 0.3 }, this.scene);
        beam.parent = root;
        beam.rotation.y = sp.yawRad;
        beam.material = trackMat;

        const arm = new TransformNode(`mr-parm-${i}`, this.scene);
        arm.parent = root;
        arm.rotation.y = sp.yawRad;
        const rod = MeshBuilder.CreateCylinder(
          `mr-prod-${i}`,
          { height: sp.length, diameter: 0.14, tessellation: 10 },
          this.scene
        );
        rod.parent = arm;
        rod.position.y = -sp.length * 0.5;
        rod.material = obsMat;

        const bob = MeshBuilder.CreateSphere(`mr-pbob-${i}`, { diameter: sp.radius * 2, segments: 16 }, this.scene);
        bob.parent = arm;
        bob.position.y = -sp.length;
        bob.material = bounceMat;
        this.obsVisuals.push({ root, armOrBob: arm });
      } else if (sp.kind === 'sliding_block') {
        const blk = MeshBuilder.CreateBox(
          `mr-sblk-${i}`,
          { width: sp.radius * 2.2, height: sp.radius * 2.2, depth: sp.radius * 2.2 },
          this.scene
        );
        blk.parent = root;
        blk.material = obsMat;
        this.obsVisuals.push({ root, armOrBob: blk });
      } else {
        // rotating_bar / spinning_hammer
        const hub = MeshBuilder.CreateCylinder(`mr-rhub-${i}`, { height: 0.9, diameter: 0.7, tessellation: 14 }, this.scene);
        hub.parent = root;
        hub.material = railMat;

        const bar = MeshBuilder.CreateCylinder(
          `mr-rbar-${i}`,
          { height: sp.length, diameter: sp.radius * 1.9, tessellation: 14 },
          this.scene
        );
        bar.parent = root;
        bar.rotation.z = Math.PI / 2;
        bar.material = obsMat;
        this.obsVisuals.push({ root, armOrBob: bar });
      }
    }

    // 3. Collectible Gems (Instanced template + crisp crystal mesh)
    const gemMat = new StandardMaterial('mr-gem-mat', this.scene);
    gemMat.diffuseColor = accent;
    gemMat.emissiveColor = accent.scale(0.85);
    this.mats.push(gemMat);

    const starGemMat = new StandardMaterial('mr-stargem-mat', this.scene);
    starGemMat.diffuseColor = new Color3(1, 0.84, 0.16);
    starGemMat.emissiveColor = new Color3(0.85, 0.62, 0.08);
    this.mats.push(starGemMat);

    for (let i = 0; i < gems.length; i++) {
      const g = gems[i];
      const m = MeshBuilder.CreatePolyhedron(
        `mr-gem-${i}`,
        { type: 1, size: g.spec.isStarGem ? 0.5 : 0.36 },
        this.scene
      );
      m.position.set(g.spec.x, g.spec.y, g.spec.z);
      m.parent = this.trackRoot;
      m.material = g.spec.isStarGem ? starGemMat : gemMat;
      this.gemMeshes.push(m);
    }

    // 4. Distinct World Environments Surrounding the Track
    this.buildWorldScenery(world, level, segments, accent, secondary, trackMat, railMat);
  }

  private buildWorldScenery(
    world: MarbleWorldTheme,
    _level: MarbleLevelConfig,
    segments: SegmentRuntime[],
    accent: Color3,
    secondary: Color3,
    baseMat: PBRMaterial,
    glowMat: StandardMaterial
  ): void {
    const propMat = new PBRMaterial('mr-prop-mat', this.scene);
    propMat.metallic = 0.25;
    propMat.roughness = 0.6;
    this.mats.push(propMat);

    const secPropMat = new StandardMaterial('mr-secprop-mat', this.scene);
    secPropMat.diffuseColor = secondary;
    secPropMat.emissiveColor = secondary.scale(0.45);
    this.mats.push(secPropMat);

    if (world.style === 'lava') {
      propMat.albedoColor = new Color3(0.18, 0.12, 0.13);
      const lavaFloor = MeshBuilder.CreateGround('mr-lava-sea', { width: 420, height: 420 }, this.scene);
      lavaFloor.position.set(0, -28, 60);
      lavaFloor.parent = this.worldRoot;
      const lavaMat = new StandardMaterial('mr-lava-floor', this.scene);
      lavaMat.emissiveColor = new Color3(0.85, 0.24, 0.04);
      lavaMat.diffuseColor = new Color3(0.95, 0.35, 0.05);
      this.mats.push(lavaMat);
      lavaFloor.material = lavaMat;
      this.sceneryMeshes.push(lavaFloor);
    } else if (world.style === 'sky') {
      propMat.albedoColor = new Color3(0.96, 0.98, 1.0);
    } else if (world.style === 'jungle') {
      propMat.albedoColor = new Color3(0.14, 0.42, 0.18);
    } else if (world.style === 'arctic') {
      propMat.albedoColor = new Color3(0.88, 0.95, 1.0);
    } else {
      propMat.albedoColor = new Color3(...world.trackColor);
    }

    for (let i = 0; i < segments.length; i += 2) {
      const s = segments[i];
      const side = i % 4 === 0 ? 1 : -1;
      const rightX = Math.cos(s.spec.yawRad);
      const rightZ = -Math.sin(s.spec.yawRad);
      const px = s.x + rightX * side * (12 + (i % 6));
      const pz = s.z + rightZ * side * (12 + (i % 6));

      if (world.style === 'sky') {
        // Floating islands & cloud puffs
        const cloud = MeshBuilder.CreateSphere(`mr-cloud-${i}`, { diameterX: 10, diameterY: 3.4, diameterZ: 6.5, segments: 10 }, this.scene);
        cloud.position.set(px, s.y + 4 + (i % 4), pz);
        cloud.parent = this.worldRoot;
        cloud.material = propMat;
        this.sceneryMeshes.push(cloud);
      } else if (world.style === 'neon') {
        // Towering illuminated skyscrapers
        const h = 26 + (i % 15);
        const tower = MeshBuilder.CreateBox(`mr-skysc-${i}`, { width: 6, height: h, depth: 6 }, this.scene);
        tower.position.set(px * 1.15, s.y - 6, pz * 1.15);
        tower.parent = this.worldRoot;
        tower.material = baseMat;
        this.sceneryMeshes.push(tower);

        const trim = MeshBuilder.CreateBox(`mr-skyt-${i}`, { width: 6.3, height: 0.7, depth: 6.3 }, this.scene);
        trim.position.set(px * 1.15, s.y - 6 + h * 0.45, pz * 1.15);
        trim.parent = this.worldRoot;
        trim.material = i % 4 === 0 ? glowMat : secPropMat;
        this.sceneryMeshes.push(trim);
      } else if (world.style === 'lava') {
        // Volcanic basalt spires & glowing magma crystals
        const spire = MeshBuilder.CreateCylinder(`mr-vol-${i}`, { height: 18, diameterTop: 1.0, diameterBottom: 7.5, tessellation: 6 }, this.scene);
        spire.position.set(px, s.y - 10, pz);
        spire.parent = this.worldRoot;
        spire.material = propMat;
        this.sceneryMeshes.push(spire);
      } else if (world.style === 'crystal') {
        // Giant reflective crystal clusters
        const crys = MeshBuilder.CreateCylinder(`mr-crv-${i}`, { height: 13 + (i % 6), diameterTop: 0.1, diameterBottom: 3.6, tessellation: 6 }, this.scene);
        crys.position.set(px, s.y - 2, pz);
        crys.rotation.z = side * -0.22;
        crys.parent = this.worldRoot;
        crys.material = i % 4 === 0 ? glowMat : secPropMat;
        this.sceneryMeshes.push(crys);
      } else if (world.style === 'jungle') {
        // Tropical palm trunks + lush canopies
        const trunk = MeshBuilder.CreateCylinder(`mr-palm-${i}`, { height: 11, diameterTop: 0.7, diameterBottom: 1.3, tessellation: 8 }, this.scene);
        trunk.position.set(px, s.y - 2, pz);
        trunk.parent = this.worldRoot;
        trunk.material = baseMat;
        this.sceneryMeshes.push(trunk);

        const crown = MeshBuilder.CreateSphere(`mr-can-${i}`, { diameter: 6.2, segments: 10 }, this.scene);
        crown.position.set(px, s.y + 4.5, pz);
        crown.parent = this.worldRoot;
        crown.material = propMat;
        this.sceneryMeshes.push(crown);
      } else {
        // Arctic snow-capped peaks & glacial cones
        const peak = MeshBuilder.CreateCylinder(`mr-peak-${i}`, { height: 22, diameterTop: 0.3, diameterBottom: 11, tessellation: 5 }, this.scene);
        peak.position.set(px * 1.15, s.y - 8, pz * 1.15);
        peak.parent = this.worldRoot;
        peak.material = propMat;
        this.sceneryMeshes.push(peak);
      }
    }
    void accent;
  }

  public sync(
    elapsedSec: number,
    segments: SegmentRuntime[],
    obstacles: ObstacleRuntime[],
    gems: GemRuntime[],
    activeCheckpointIdx: number
  ): void {
    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      const vis = this.segVisuals[i];
      if (!vis) continue;
      vis.node.position.set(s.x, s.y + s.fallOffset, s.z);
      if (s.breakTriggered && !s.broken) {
        vis.node.position.x += Math.sin(elapsedSec * 45) * 0.08;
      }
      vis.node.setEnabled(s.fallOffset > -16);
      if (s.spec.isCheckpoint && vis.baseMat && activeCheckpointIdx >= i) {
        vis.baseMat.emissiveColor = new Color3(0.14, 0.96, 0.56);
      }
    }

    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      const vis = this.obsVisuals[i];
      if (!vis) continue;
      if (o.spec.kind === 'pendulum') {
        (vis.armOrBob as TransformNode).rotation.z = o.pendulumAngle;
      } else if (o.spec.kind === 'sliding_block') {
        vis.root.position.set(o.bobX, o.bobY, o.bobZ);
      } else if (o.spec.kind === 'rotating_bar' || o.spec.kind === 'spinning_hammer') {
        vis.armOrBob.rotation.y = -o.angle;
      }
    }

    for (let i = 0; i < gems.length; i++) {
      const m = this.gemMeshes[i];
      if (!m) continue;
      if (gems[i].collected) {
        m.isVisible = false;
      } else {
        m.isVisible = true;
        m.rotation.y = elapsedSec * 2.6 + i;
        m.position.y = gems[i].spec.y + Math.sin(elapsedSec * 3.4 + i) * 0.14;
      }
    }

    if (this.finishRing) {
      this.finishRing.rotation.z = elapsedSec * 1.1;
    }
  }

  public dispose(): void {
    this.clear();
    this.shadowGen.dispose();
    this.hemiLight.dispose();
    this.sunLight.dispose();
    this.trackRoot.dispose();
    this.worldRoot.dispose();
  }
}
