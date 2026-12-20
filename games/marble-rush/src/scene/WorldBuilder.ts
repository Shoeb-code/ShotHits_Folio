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
import type { GemRuntime, ObstacleRuntime, SegmentRuntime } from '../physics/MarblePhysicsEngine.js';
import type { MarbleLevelConfig, MarbleWorldTheme } from '../types.js';

interface SegmentVisual {
  node: TransformNode;
  discNode?: Mesh;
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
  private sceneryNodes: Array<Mesh | TransformNode> = [];
  private waterFalls: Array<{ mesh: Mesh; tex: DynamicTexture }> = [];
  private clouds: Array<{ node: TransformNode; baseX: number; speed: number; amp: number }> = [];
  private mats: Array<StandardMaterial | PBRMaterial> = [];
  private texs: DynamicTexture[] = [];
  private finishRing: Mesh | null = null;

  constructor(private scene: Scene, shadowsEnabled = true) {
    this.worldRoot = new TransformNode('mr-world-root', scene);
    this.trackRoot = new TransformNode('mr-track-root', scene);
    this.trackRoot.parent = this.worldRoot;

    this.hemiLight = new HemisphericLight('mr-hemi', new Vector3(0.2, 1, 0.25), scene);
    this.hemiLight.intensity = 0.92;

    this.sunLight = new DirectionalLight('mr-sun', new Vector3(-0.38, -0.82, 0.42), scene);
    this.sunLight.position = new Vector3(28, 60, -24);
    this.sunLight.intensity = 1.75;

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
    this.sceneryNodes.forEach((m) => m.dispose());
    this.sceneryNodes = [];
    this.waterFalls = [];
    this.clouds = [];
    this.mats.forEach((m) => m.dispose());
    this.mats = [];
    this.texs.forEach((t) => t.dispose());
    this.texs = [];
    this.finishRing = null;
  }

  private buildSkyDome(world: MarbleWorldTheme): void {
    const skyTex = new DynamicTexture('mr-sky-grad', { width: 64, height: 256 }, this.scene, true);
    const ctx = skyTex.getContext() as unknown as CanvasRenderingContext2D;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    const top = `rgb(${world.skyTop.map((v) => Math.round(v * 255)).join(',')})`;
    const mid = `rgb(${world.skyHorizon.map((v) => Math.round(v * 255)).join(',')})`;
    const fog = `rgb(${world.fogColor.map((v) => Math.round(v * 255)).join(',')})`;
    grad.addColorStop(0, top);
    grad.addColorStop(0.55, mid);
    grad.addColorStop(1, fog);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);
    skyTex.update();
    this.texs.push(skyTex);

    const skyMat = new StandardMaterial('mr-skydome-mat', this.scene);
    skyMat.diffuseTexture = skyTex;
    skyMat.emissiveTexture = skyTex;
    skyMat.disableLighting = true;
    skyMat.backFaceCulling = false;
    this.mats.push(skyMat);

    const dome = MeshBuilder.CreateSphere(
      'mr-skydome',
      { diameter: 760, segments: 24, sideOrientation: Mesh.BACKSIDE },
      this.scene
    );
    dome.parent = this.worldRoot;
    dome.material = skyMat;
    dome.isPickable = false;
    this.sceneryNodes.push(dome);
  }

  public build(
    world: MarbleWorldTheme,
    _level: MarbleLevelConfig,
    segments: SegmentRuntime[],
    obstacles: ObstacleRuntime[],
    gems: GemRuntime[]
  ): void {
    this.clear();

    this.scene.clearColor = new Color4(world.skyHorizon[0], world.skyHorizon[1], world.skyHorizon[2], 1);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogColor = new Color3(...world.fogColor);
    this.scene.fogDensity = 0.0042;

    this.buildSkyDome(world);

    const accent = Color3.FromHexString(world.accentHex);
    const secondary = Color3.FromHexString(world.secondaryHex);

    // Rich patterned track deck texture so speed & rolling depth read clearly!
    const trackTex = new DynamicTexture('mr-track-tex', { width: 256, height: 256 }, this.scene, true);
    const tCtx = trackTex.getContext() as unknown as CanvasRenderingContext2D;
    tCtx.fillStyle = `rgb(${world.trackColor.map((v) => Math.round(v * 255)).join(',')})`;
    tCtx.fillRect(0, 0, 256, 256);
    tCtx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let y = 0; y < 256; y += 32) {
      tCtx.fillRect(0, y, 256, 2);
    }
    tCtx.fillStyle = world.accentHex;
    tCtx.globalAlpha = 0.25;
    tCtx.fillRect(124, 0, 8, 256);
    tCtx.globalAlpha = 1;
    trackTex.update();
    this.texs.push(trackTex);

    const trackMat = new PBRMaterial('mr-track-mat', this.scene);
    trackMat.albedoTexture = trackTex;
    trackMat.metallic = world.style === 'neon' ? 0.55 : 0.28;
    trackMat.roughness = world.style === 'arctic' ? 0.1 : 0.36;
    this.mats.push(trackMat);

    const underTrussMat = new PBRMaterial('mr-truss-mat', this.scene);
    underTrussMat.albedoColor = new Color3(
      world.trackColor[0] * 0.55,
      world.trackColor[1] * 0.55,
      world.trackColor[2] * 0.65
    );
    underTrussMat.metallic = 0.65;
    underTrussMat.roughness = 0.4;
    this.mats.push(underTrussMat);

    const iceMat = new PBRMaterial('mr-ice-mat', this.scene);
    iceMat.albedoColor = new Color3(0.68, 0.92, 1.0);
    iceMat.metallic = 0.2;
    iceMat.roughness = 0.05;
    iceMat.alpha = 0.92;
    this.mats.push(iceMat);

    // Subtle FLUSH edge inlay strip (NO raised boundary walls!)
    const edgeInlayMat = new StandardMaterial('mr-edge-inlay', this.scene);
    edgeInlayMat.diffuseColor = accent.scale(0.85);
    edgeInlayMat.emissiveColor = accent.scale(world.style === 'neon' || world.style === 'lava' ? 0.6 : 0.32);
    this.mats.push(edgeInlayMat);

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

    // 1. Open-Edge Elevated 3D Track Geometry (ZERO tall boundary walls!)
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const sp = seg.spec;
      const node = new TransformNode(`mr-seg-${i}`, this.scene);
      node.parent = this.trackRoot;
      node.position.set(seg.x, seg.y, seg.z);
      node.rotation.set(-sp.pitchRad, sp.yawRad, sp.rollRad);

      let discNode: Mesh | undefined;

      if (sp.isRotatingDisc) {
        const disc = MeshBuilder.CreateCylinder(
          `mr-rdisc-${i}`,
          { height: sp.thickness, diameter: sp.width, tessellation: 32 },
          this.scene
        );
        disc.parent = node;
        disc.material = trackMat;
        disc.receiveShadows = true;
        discNode = disc;

        // Visual spokes so turntable spin is clearly readable
        const spokeMat = edgeInlayMat;
        for (const rot of [0, Math.PI / 2]) {
          const spoke = MeshBuilder.CreateBox(
            `mr-rspk-${i}-${rot}`,
            { width: sp.width * 0.9, height: 0.03, depth: 0.3 },
            this.scene
          );
          spoke.parent = disc;
          spoke.position.y = sp.thickness * 0.5 + 0.015;
          spoke.rotation.y = rot;
          spoke.material = spokeMat;
        }
      } else if (sp.isHalfPipe) {
        const strips = 9;
        const halfW = sp.width * 0.5;
        for (let sIdx = 0; sIdx < strips; sIdx++) {
          const uMid = -1 + ((sIdx + 0.5) / strips) * 2;
          const xMid = uMid * halfW;
          const yMid = uMid * uMid * 1.5;
          const stripW = (sp.width / strips) * 1.15;
          const tilt = Math.atan((3.0 * uMid) / Math.max(0.5, halfW));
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

        // Tapered structural underside beam + flush recessed edge markers (never raised walls!)
        const underKeel = MeshBuilder.CreateBox(
          `mr-keel-${i}`,
          { width: Math.max(1.2, sp.width * 0.55), height: 0.45, depth: sp.length * 0.96 },
          this.scene
        );
        underKeel.parent = node;
        underKeel.position.y = -sp.thickness * 0.5 - 0.22;
        underKeel.material = underTrussMat;

        for (const side of [-1, 1]) {
          const flushTrim = MeshBuilder.CreateBox(
            `mr-trim-${i}-${side}`,
            { width: 0.14, height: 0.02, depth: sp.length },
            this.scene
          );
          flushTrim.parent = node;
          flushTrim.position.set(side * (sp.width * 0.5 - 0.12), sp.thickness * 0.5 + 0.01, 0);
          flushTrim.material = edgeInlayMat;
        }
      }

      // Support pillar beneath checkpoints & major deck nodes
      if (sp.isCheckpoint || sp.kind === 'start' || sp.isFinish) {
        const pillar = MeshBuilder.CreateCylinder(
          `mr-pylon-${i}`,
          { height: 28, diameterTop: 1.8, diameterBottom: 0.6, tessellation: 8 },
          this.scene
        );
        pillar.parent = node;
        pillar.position.y = -14.8;
        pillar.material = underTrussMat;
      }

      let segCpMat: StandardMaterial | undefined;
      if (sp.isCheckpoint) {
        segCpMat = cpMat.clone(`mr-cp-arch-${i}`);
        this.mats.push(segCpMat);
        const arch = MeshBuilder.CreateTorus(
          `mr-cparch-${i}`,
          { diameter: sp.width * 0.85, thickness: 0.24, tessellation: 24 },
          this.scene
        );
        arch.parent = node;
        arch.position.set(0, sp.thickness * 0.5 + 2.4, 0);
        arch.material = segCpMat;
      }

      if (sp.isFinish) {
        const finMat = new StandardMaterial(`mr-fin-mat-${i}`, this.scene);
        finMat.diffuseColor = new Color3(0.16, 0.96, 0.62);
        finMat.emissiveColor = new Color3(0.08, 0.78, 0.45);
        this.mats.push(finMat);
        const finTorus = MeshBuilder.CreateTorus(
          `mr-fin-torus-${i}`,
          { diameter: sp.width * 0.9, thickness: 0.44, tessellation: 32 },
          this.scene
        );
        finTorus.parent = node;
        finTorus.position.set(0, sp.thickness * 0.5 + 3.4, 0);
        finTorus.material = finMat;
        this.finishRing = finTorus;
      }

      this.segVisuals.push({ node, discNode, baseMat: segCpMat });
    }

    // 2. Build Physical Obstacles
    const obsMat = new PBRMaterial('mr-obs-mat', this.scene);
    obsMat.albedoColor = secondary;
    obsMat.emissiveColor = secondary.scale(0.4);
    obsMat.metallic = 0.74;
    obsMat.roughness = 0.22;
    this.mats.push(obsMat);

    const stoneMat = new PBRMaterial('mr-stone-mat', this.scene);
    stoneMat.albedoColor = new Color3(0.46, 0.44, 0.48);
    stoneMat.roughness = 0.82;
    stoneMat.metallic = 0.1;
    this.mats.push(stoneMat);

    const magnetMat = new StandardMaterial('mr-mag-mat', this.scene);
    magnetMat.diffuseColor = new Color3(0.58, 0.24, 0.98);
    magnetMat.emissiveColor = new Color3(0.48, 0.2, 0.95);
    this.mats.push(magnetMat);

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
        const beam = MeshBuilder.CreateBox(`mr-pbeam-${i}`, { width: 5.8, height: 0.32, depth: 0.32 }, this.scene);
        beam.parent = root;
        beam.rotation.y = sp.yawRad;
        beam.material = underTrussMat;

        const arm = new TransformNode(`mr-parm-${i}`, this.scene);
        arm.parent = root;
        arm.rotation.y = sp.yawRad;
        const rod = MeshBuilder.CreateCylinder(`mr-prod-${i}`, { height: sp.length, diameter: 0.16, tessellation: 10 }, this.scene);
        rod.parent = arm;
        rod.position.y = -sp.length * 0.5;
        rod.material = obsMat;

        const bob = MeshBuilder.CreateSphere(`mr-pbob-${i}`, { diameter: sp.radius * 2, segments: 16 }, this.scene);
        bob.parent = arm;
        bob.position.y = -sp.length;
        bob.material = bounceMat;
        this.obsVisuals.push({ root, armOrBob: arm });
      } else if (sp.kind === 'sliding_block') {
        const blk = MeshBuilder.CreateBox(`mr-sblk-${i}`, { width: sp.radius * 2.3, height: sp.radius * 2.3, depth: sp.radius * 2.3 }, this.scene);
        blk.parent = root;
        blk.material = obsMat;
        this.obsVisuals.push({ root, armOrBob: blk });
      } else if (sp.kind === 'rolling_boulder') {
        const bdr = MeshBuilder.CreatePolyhedron(`mr-rbdr-${i}`, { type: 2, size: sp.radius * 0.92 }, this.scene);
        bdr.parent = root;
        bdr.material = stoneMat;
        this.obsVisuals.push({ root, armOrBob: bdr });
      } else if (sp.kind === 'falling_rock') {
        const warnRing = MeshBuilder.CreateTorus(`mr-frw-${i}`, { diameter: sp.radius * 2.2, thickness: 0.1, tessellation: 18 }, this.scene);
        warnRing.rotation.x = Math.PI / 2;
        warnRing.position.set(ob.x, ob.y - 0.72, ob.z);
        warnRing.parent = this.trackRoot;
        warnRing.material = bounceMat;
        this.sceneryNodes.push(warnRing);

        const rock = MeshBuilder.CreatePolyhedron(`mr-frock-${i}`, { type: 2, size: sp.radius * 0.92 }, this.scene);
        rock.parent = root;
        rock.material = stoneMat;
        this.obsVisuals.push({ root, armOrBob: rock });
      } else if (sp.kind === 'magnet_node') {
        const core = MeshBuilder.CreateTorus(`mr-magr-${i}`, { diameter: 2.2, thickness: 0.25, tessellation: 24 }, this.scene);
        core.parent = root;
        core.position.y = 1.1;
        core.material = magnetMat;
        this.obsVisuals.push({ root, armOrBob: core });
      } else {
        // rotating_bar / spinning_hammer
        const hub = MeshBuilder.CreateCylinder(`mr-rhub-${i}`, { height: 1.0, diameter: 0.76, tessellation: 14 }, this.scene);
        hub.parent = root;
        hub.material = edgeInlayMat;

        const barPivot = new TransformNode(`mr-rbarpiv-${i}`, this.scene);
        barPivot.parent = root;
        const bar = MeshBuilder.CreateCylinder(`mr-rbar-${i}`, { height: sp.length, diameter: sp.radius * 1.6, tessellation: 14 }, this.scene);
        bar.parent = barPivot;
        bar.rotation.z = Math.PI / 2;
        bar.material = obsMat;

        if (sp.kind === 'spinning_hammer') {
          for (const end of [-1, 1]) {
            const head = MeshBuilder.CreateBox(`mr-hhead-${i}-${end}`, { width: 0.75, height: 1.15, depth: 0.75 }, this.scene);
            head.parent = barPivot;
            head.position.set(end * sp.length * 0.48, 0, 0);
            head.material = bounceMat;
          }
        }
        this.obsVisuals.push({ root, armOrBob: barPivot });
      }
    }

    // 3. Collectible Gems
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
      const m = MeshBuilder.CreatePolyhedron(`mr-gem-${i}`, { type: 1, size: g.spec.isStarGem ? 0.52 : 0.38 }, this.scene);
      m.position.set(g.spec.x, g.spec.y, g.spec.z);
      m.parent = this.trackRoot;
      m.material = g.spec.isStarGem ? starGemMat : gemMat;
      this.gemMeshes.push(m);
    }

    // 4. Rich 3D Multi-Layered World Architecture
    this.buildRich3DEnvironment(world, segments, accent, secondary, underTrussMat, edgeInlayMat);
  }

  private buildRich3DEnvironment(
    world: MarbleWorldTheme,
    segments: SegmentRuntime[],
    accent: Color3,
    secondary: Color3,
    baseMat: PBRMaterial,
    glowMat: StandardMaterial
  ): void {
    const grassMat = new PBRMaterial('mr-grass-mat', this.scene);
    grassMat.albedoColor =
      world.style === 'sky'
        ? new Color3(0.24, 0.72, 0.38)
        : world.style === 'jungle'
          ? new Color3(0.14, 0.45, 0.2)
          : world.style === 'arctic'
            ? new Color3(0.92, 0.96, 1.0)
            : new Color3(...world.trackColor);
    grassMat.roughness = 0.75;
    grassMat.metallic = 0.05;
    this.mats.push(grassMat);

    const rockMat = new PBRMaterial('mr-rock-mat', this.scene);
    rockMat.albedoColor =
      world.style === 'lava'
        ? new Color3(0.2, 0.14, 0.13)
        : world.style === 'arctic'
          ? new Color3(0.45, 0.6, 0.76)
          : new Color3(0.38, 0.35, 0.36);
    rockMat.roughness = 0.85;
    rockMat.metallic = 0.08;
    this.mats.push(rockMat);

    const cloudMat = new PBRMaterial('mr-cloud-mat', this.scene);
    cloudMat.albedoColor = new Color3(0.98, 0.99, 1.0);
    cloudMat.emissiveColor = new Color3(0.22, 0.26, 0.34);
    cloudMat.roughness = 0.9;
    cloudMat.alpha = 0.9;
    this.mats.push(cloudMat);

    const mountainMat = new PBRMaterial('mr-mtn-mat', this.scene);
    mountainMat.albedoColor = new Color3(
      world.fogColor[0] * 0.75,
      world.fogColor[1] * 0.78,
      world.fogColor[2] * 0.88
    );
    mountainMat.roughness = 0.9;
    this.mats.push(mountainMat);

    // Horizon ring of distant towering mountains
    for (let m = 0; m < 18; m++) {
      const ang = (m / 18) * Math.PI * 2;
      const dist = 240 + (m % 3) * 35;
      const h = 85 + (m % 5) * 26;
      const mtn = MeshBuilder.CreateCylinder(
        `mr-mtn-${m}`,
        { height: h, diameterTop: 2.0, diameterBottom: 70, tessellation: 5 },
        this.scene
      );
      mtn.position.set(Math.cos(ang) * dist, -38 + h * 0.35, Math.sin(ang) * dist + 40);
      mtn.parent = this.worldRoot;
      mtn.material = mountainMat;
      this.sceneryNodes.push(mtn);
    }

    // Waterfalls texture (Sky Islands / Crystal / Jungle)
    let waterMat: StandardMaterial | null = null;
    if (world.style === 'sky' || world.style === 'jungle' || world.style === 'crystal') {
      const wTex = new DynamicTexture('mr-wf-tex', { width: 128, height: 256 }, this.scene, true);
      const wCtx = wTex.getContext() as unknown as CanvasRenderingContext2D;
      const wGrad = wCtx.createLinearGradient(0, 0, 128, 0);
      wGrad.addColorStop(0, '#0EA5E9');
      wGrad.addColorStop(0.5, '#E0F2FE');
      wGrad.addColorStop(1, '#38BDF8');
      wCtx.fillStyle = wGrad;
      wCtx.fillRect(0, 0, 128, 256);
      wCtx.fillStyle = 'rgba(255,255,255,0.5)';
      for (let y = 0; y < 256; y += 32) {
        wCtx.fillRect(20, y, 16, 18);
        wCtx.fillRect(84, (y + 16) % 256, 18, 18);
      }
      wTex.update();
      this.texs.push(wTex);
      waterMat = new StandardMaterial('mr-wf-mat', this.scene);
      waterMat.diffuseTexture = wTex;
      waterMat.emissiveTexture = wTex;
      waterMat.alpha = 0.86;
      this.mats.push(waterMat);
      this.waterFalls.push({ mesh: new Mesh('dummy-wf-ref', this.scene), tex: wTex });
    }

    const secPropMat = new StandardMaterial('mr-secprop-mat', this.scene);
    secPropMat.diffuseColor = secondary;
    secPropMat.emissiveColor = secondary.scale(0.45);
    this.mats.push(secPropMat);

    // Sculpted Floating Islands, Volumetric Cloud Clusters, Waterfalls & World Architecture along track
    for (let i = 0; i < segments.length; i += 3) {
      const s = segments[i];
      const side = i % 6 === 0 ? 1 : -1;
      const rightX = Math.cos(s.spec.yawRad);
      const rightZ = -Math.sin(s.spec.yawRad);
      const px = s.x + rightX * side * (18 + (i % 10));
      const pz = s.z + rightZ * side * (18 + (i % 10));
      const py = s.y - 2 + ((i % 5) - 2) * 2.5;

      if (world.style === 'sky' || world.style === 'jungle' || world.style === 'crystal' || world.style === 'arctic') {
        // Multi-part sculpted Floating Island (tapered underside cone + grass/snow cap + rock boulders + trees + waterfall)
        const islandRoot = new TransformNode(`mr-isl-${i}`, this.scene);
        islandRoot.position.set(px, py, pz);
        islandRoot.parent = this.worldRoot;
        this.sceneryNodes.push(islandRoot);

        const diameter = 11 + (i % 6);
        const cone = MeshBuilder.CreateCylinder(
          `mr-isl-body-${i}`,
          { height: 14, diameterTop: diameter, diameterBottom: 1.4, tessellation: 7 },
          this.scene
        );
        cone.parent = islandRoot;
        cone.position.y = -7;
        cone.material = rockMat;

        const cap = MeshBuilder.CreateCylinder(
          `mr-isl-cap-${i}`,
          { height: 1.4, diameter: diameter * 1.04, tessellation: 7 },
          this.scene
        );
        cap.parent = islandRoot;
        cap.position.y = 0.5;
        cap.material = grassMat;

        // Low-poly trees/crystal spires on island surface
        for (let t = 0; t < 2; t++) {
          const tx = (t === 0 ? -1 : 1) * diameter * 0.22;
          const tz = (t === 0 ? 1 : -1) * diameter * 0.18;
          if (world.style === 'crystal') {
            const sp = MeshBuilder.CreateCylinder(`mr-icrys-${i}-${t}`, { height: 6.5, diameterTop: 0.1, diameterBottom: 2.2, tessellation: 6 }, this.scene);
            sp.parent = islandRoot;
            sp.position.set(tx, 3.8, tz);
            sp.rotation.z = t === 0 ? 0.2 : -0.18;
            sp.material = glowMat;
          } else {
            const trunk = MeshBuilder.CreateCylinder(`mr-itrk-${i}-${t}`, { height: 2.2, diameter: 0.55, tessellation: 6 }, this.scene);
            trunk.parent = islandRoot;
            trunk.position.set(tx, 2.2, tz);
            trunk.material = baseMat;
            const crown = MeshBuilder.CreateCylinder(`mr-icrn-${i}-${t}`, { height: 3.4, diameterTop: 0.2, diameterBottom: 2.8, tessellation: 7 }, this.scene);
            crown.parent = islandRoot;
            crown.position.set(tx, 4.2, tz);
            crown.material = grassMat;
          }
        }

        // Waterfall cascading off every 2nd Sky/Jungle island
        if (waterMat && i % 6 === 0) {
          const wf = MeshBuilder.CreateBox(`mr-wf-${i}`, { width: 2.2, height: 24, depth: 0.4 }, this.scene);
          wf.parent = islandRoot;
          wf.position.set(-side * diameter * 0.46, -11.5, 0);
          wf.material = waterMat;

          const mist = MeshBuilder.CreateSphere(`mr-wmist-${i}`, { diameterX: 4.5, diameterY: 1.8, diameterZ: 4.5, segments: 10 }, this.scene);
          mist.parent = islandRoot;
          mist.position.set(-side * diameter * 0.46, -23, 0);
          mist.material = cloudMat;
        }
      } else if (world.style === 'neon') {
        const h = 34 + (i % 18);
        const tw = MeshBuilder.CreateBox(`mr-skysc-${i}`, { width: 7.5, height: h, depth: 7.5 }, this.scene);
        tw.position.set(px, s.y - 10, pz);
        tw.parent = this.worldRoot;
        tw.material = baseMat;
        this.sceneryNodes.push(tw);

        const crown = MeshBuilder.CreateBox(`mr-skyt-${i}`, { width: 7.8, height: 0.85, depth: 7.8 }, this.scene);
        crown.position.set(px, s.y - 10 + h * 0.46, pz);
        crown.parent = this.worldRoot;
        crown.material = i % 2 === 0 ? glowMat : secPropMat;
        this.sceneryNodes.push(crown);
      } else {
        const spire = MeshBuilder.CreateCylinder(`mr-vol-${i}`, { height: 24, diameterTop: 1.2, diameterBottom: 9.0, tessellation: 6 }, this.scene);
        spire.position.set(px, s.y - 12, pz);
        spire.parent = this.worldRoot;
        spire.material = rockMat;
        this.sceneryNodes.push(spire);
      }

      // Volumetric multi-sphere cloud cluster drifting cleanly at mid/far altitudes
      if (world.style === 'sky' || world.style === 'arctic' || world.style === 'jungle') {
        const cloudRoot = new TransformNode(`mr-cld-${i}`, this.scene);
        const cx = s.x - rightX * side * (26 + (i % 14));
        const cz = s.z - rightZ * side * (26 + (i % 14));
        cloudRoot.position.set(cx, s.y + 8 + (i % 7), cz);
        cloudRoot.parent = this.worldRoot;
        this.sceneryNodes.push(cloudRoot);

        const puffs = [
          [0, 0, 0, 5.2],
          [-3.2, -0.5, 0.8, 3.8],
          [3.4, -0.4, -0.6, 4.1],
          [0.8, 1.4, 0.4, 3.6],
        ];
        for (let p = 0; p < puffs.length; p++) {
          const [ox, oy, oz, dia] = puffs[p];
          const puff = MeshBuilder.CreateSphere(`mr-cpuf-${i}-${p}`, { diameterX: dia * 1.45, diameterY: dia * 0.9, diameterZ: dia * 1.25, segments: 10 }, this.scene);
          puff.parent = cloudRoot;
          puff.position.set(ox, oy, oz);
          puff.material = cloudMat;
        }
        this.clouds.push({ node: cloudRoot, baseX: cx, speed: 0.35 + (i % 3) * 0.12, amp: 4.5 });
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
      if (vis.discNode) {
        vis.discNode.rotation.y = s.discAngle;
      }
      if (s.breakTriggered && !s.broken) {
        vis.node.position.x += Math.sin(elapsedSec * 45) * 0.08;
      }
      vis.node.setEnabled(s.fallOffset > -18);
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
      } else if (o.spec.kind === 'rolling_boulder') {
        vis.root.position.set(o.bobX, o.bobY, o.bobZ);
        vis.armOrBob.rotation.z = -o.angle;
      } else if (o.spec.kind === 'falling_rock') {
        vis.root.position.set(o.bobX, o.bobY, o.bobZ);
        vis.armOrBob.rotation.x += 0.02;
      } else if (o.spec.kind === 'magnet_node') {
        vis.armOrBob.rotation.y = elapsedSec * 2.4;
      } else if (o.spec.kind === 'rotating_bar' || o.spec.kind === 'spinning_hammer') {
        (vis.armOrBob as TransformNode).rotation.y = -o.angle;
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

    for (const c of this.clouds) {
      c.node.position.x = c.baseX + Math.sin(elapsedSec * c.speed) * c.amp;
    }

    for (const wf of this.waterFalls) {
      wf.tex.vOffset = (elapsedSec * 0.9) % 1;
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
