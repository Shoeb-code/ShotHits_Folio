import {
  Color3,
  Color4,
  DefaultRenderingPipeline,
  DirectionalLight,
  DynamicTexture,
  Engine,
  HemisphericLight,
  ImageProcessingConfiguration,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  RawCubeTexture,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type {
  GemRuntime,
  ObstacleRuntime,
  PowerupRuntime,
  SegmentRuntime,
} from '../physics/MarblePhysicsEngine.js';
import type { MarbleLevelConfig, MarbleWorldTheme, TrackSurfaceMaterial } from '../types.js';

interface SegmentVisual {
  node: TransformNode;
  deckMesh?: Mesh;
  discNode?: Mesh;
  disappearMat?: PBRMaterial;
  baseMat?: StandardMaterial;
}

interface ObstacleVisual {
  root: TransformNode;
  armOrBob: Mesh | TransformNode;
}

interface AnimatedSnowFlake {
  mesh: Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  speed: number;
  phase: number;
}

function makeSolidFaceBytes(r: number, g: number, b: number, size = 4): Uint8Array {
  const arr = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    arr[i * 4] = r;
    arr[i * 4 + 1] = g;
    arr[i * 4 + 2] = b;
    arr[i * 4 + 3] = 255;
  }
  return arr;
}

export class WorldBuilder {
  public readonly worldRoot: TransformNode;
  public readonly trackRoot: TransformNode;
  public readonly shadowGen: ShadowGenerator;

  private hemiLight: HemisphericLight;
  private sunLight: DirectionalLight;
  private pipeline: DefaultRenderingPipeline | null = null;
  private envCubeTex: RawCubeTexture | null = null;

  private segVisuals: SegmentVisual[] = [];
  private obsVisuals: ObstacleVisual[] = [];
  private gemMeshes: Mesh[] = [];
  private powerupNodes: TransformNode[] = [];
  private sceneryNodes: Array<Mesh | TransformNode> = [];
  private waterFalls: Array<{ tex: DynamicTexture }> = [];
  private lavaFlows: Array<{ tex: DynamicTexture }> = [];
  private clouds: Array<{ node: TransformNode; baseX: number; speed: number; amp: number }> = [];
  private hoveringProps: Array<{ node: TransformNode; baseY: number; speed: number; spin: number }> = [];
  private snowFlakes: AnimatedSnowFlake[] = [];
  private mats: Array<StandardMaterial | PBRMaterial> = [];
  private texs: DynamicTexture[] = [];
  private finishRing: Mesh | null = null;

  constructor(private scene: Scene, shadowsEnabled = true) {
    this.worldRoot = new TransformNode('mr-world-root', scene);
    this.trackRoot = new TransformNode('mr-track-root', scene);
    this.trackRoot.parent = this.worldRoot;

    this.hemiLight = new HemisphericLight('mr-hemi', new Vector3(0.2, 1, 0.25), scene);
    this.hemiLight.intensity = 0.9;

    this.sunLight = new DirectionalLight('mr-sun', new Vector3(-0.38, -0.82, 0.42), scene);
    this.sunLight.position = new Vector3(28, 65, -24);
    this.sunLight.intensity = 1.85;

    this.shadowGen = new ShadowGenerator(shadowsEnabled ? 1024 : 512, this.sunLight);
    this.shadowGen.useBlurExponentialShadowMap = shadowsEnabled;
    this.shadowGen.blurKernel = 12;

    this.initPostProcessing('high');
  }

  public initPostProcessing(quality: 'low' | 'medium' | 'high'): void {
    this.pipeline?.dispose();
    this.pipeline = null;
    if (!this.scene.getEngine().getRenderingCanvas() || quality === 'low') return;
    try {
      const pipe = new DefaultRenderingPipeline('mr-pipeline', true, this.scene, this.scene.cameras);
      pipe.fxaaEnabled = true;
      pipe.samples = quality === 'high' ? 2 : 1;
      pipe.imageProcessingEnabled = true;
      pipe.imageProcessing.toneMappingEnabled = true;
      pipe.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
      pipe.imageProcessing.exposure = 1.06;
      pipe.bloomEnabled = true;
      pipe.bloomThreshold = 0.78;
      pipe.bloomWeight = quality === 'high' ? 0.22 : 0.14;
      pipe.bloomKernel = 48;
      this.pipeline = pipe;
    } catch {
      this.pipeline = null;
    }
  }

  public setGraphicsQuality(quality: 'low' | 'medium' | 'high'): void {
    this.initPostProcessing(quality);
  }

  public clear(): void {
    this.segVisuals.forEach((s) => s.node.dispose());
    this.segVisuals = [];
    this.obsVisuals.forEach((o) => o.root.dispose());
    this.obsVisuals = [];
    this.gemMeshes.forEach((g) => g.dispose());
    this.gemMeshes = [];
    this.powerupNodes.forEach((p) => p.dispose());
    this.powerupNodes = [];
    this.sceneryNodes.forEach((m) => m.dispose());
    this.sceneryNodes = [];
    this.waterFalls = [];
    this.lavaFlows = [];
    this.clouds = [];
    this.hoveringProps = [];
    this.snowFlakes = [];
    this.mats.forEach((m) => m.dispose());
    this.mats = [];
    this.texs.forEach((t) => t.dispose());
    this.texs = [];
    if (this.envCubeTex) {
      this.scene.environmentTexture = null;
      this.envCubeTex.dispose();
      this.envCubeTex = null;
    }
    this.finishRing = null;
  }

  private buildEnvironmentReflection(world: MarbleWorldTheme): void {
    if (!this.scene.getEngine().getRenderingCanvas()) return;
    try {
      const top = world.skyTop.map((v) => Math.round(v * 255));
      const hor = world.skyHorizon.map((v) => Math.round(v * 255));
      const bot = world.fogColor.map((v) => Math.round(v * 185));
      const faces = [
        makeSolidFaceBytes(hor[0], hor[1], hor[2]),
        makeSolidFaceBytes(hor[0], hor[1], hor[2]),
        makeSolidFaceBytes(top[0], top[1], top[2]),
        makeSolidFaceBytes(bot[0], bot[1], bot[2]),
        makeSolidFaceBytes(hor[0], hor[1], hor[2]),
        makeSolidFaceBytes(hor[0], hor[1], hor[2]),
      ];
      this.envCubeTex = new RawCubeTexture(
        this.scene,
        faces,
        4,
        Engine.TEXTUREFORMAT_RGBA,
        Engine.TEXTURETYPE_UNSIGNED_BYTE,
        true,
        false,
        Texture.TRILINEAR_SAMPLINGMODE
      );
      this.scene.environmentTexture = this.envCubeTex;
      this.scene.environmentIntensity = world.style === 'neon' || world.style === 'crystal' ? 0.95 : 0.78;
    } catch {
      this.envCubeTex = null;
    }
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
      { diameter: 780, segments: 24, sideOrientation: Mesh.BACKSIDE },
      this.scene
    );
    dome.parent = this.worldRoot;
    dome.material = skyMat;
    dome.isPickable = false;
    this.sceneryNodes.push(dome);
  }

  private createSurfaceMaterialLibrary(world: MarbleWorldTheme): Record<TrackSurfaceMaterial, PBRMaterial> {
    const makeTexMat = (
      id: string,
      baseRgb: [number, number, number],
      accentHex: string,
      metallic: number,
      roughness: number,
      pattern: 'stone' | 'metal' | 'wood' | 'ice' | 'crystal' | 'lava',
      alpha = 1
    ): PBRMaterial => {
      const tex = new DynamicTexture(`mr-tex-${id}`, { width: 256, height: 256 }, this.scene, true);
      const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
      ctx.fillStyle = `rgb(${baseRgb.map((v) => Math.round(v * 255)).join(',')})`;
      ctx.fillRect(0, 0, 256, 256);

      if (pattern === 'wood') {
        ctx.fillStyle = '#5C3A21';
        ctx.fillRect(0, 0, 256, 256);
        ctx.fillStyle = '#734B2B';
        for (let x = 0; x < 256; x += 32) {
          ctx.fillRect(x + 2, 0, 28, 256);
        }
        ctx.fillStyle = 'rgba(20,10,4,0.35)';
        for (let y = 0; y < 256; y += 48) ctx.fillRect(0, y, 256, 2);
      } else if (pattern === 'metal') {
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        for (let y = 0; y < 256; y += 32) ctx.fillRect(0, y, 256, 2);
        ctx.strokeStyle = accentHex;
        ctx.lineWidth = 4;
        ctx.strokeRect(4, 4, 248, 248);
      } else if (pattern === 'lava') {
        ctx.fillStyle = '#241412';
        ctx.fillRect(0, 0, 256, 256);
        ctx.strokeStyle = '#F97316';
        ctx.lineWidth = 6;
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.moveTo(0, i * 44);
          ctx.lineTo(128, i * 44 + 20);
          ctx.lineTo(256, i * 44 - 10);
          ctx.stroke();
        }
      } else if (pattern === 'ice' || pattern === 'crystal') {
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        for (let i = 0; i < 10; i++) {
          ctx.fillRect((i * 41) % 240, 0, 6, 256);
        }
      } else {
        // stone pavers
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        for (let y = 0; y < 256; y += 32) ctx.fillRect(0, y, 256, 2);
        ctx.fillStyle = accentHex;
        ctx.globalAlpha = 0.22;
        ctx.fillRect(124, 0, 8, 256);
        ctx.globalAlpha = 1;
      }

      tex.update();
      this.texs.push(tex);

      const mat = new PBRMaterial(`mr-mat-${id}`, this.scene);
      mat.albedoTexture = tex;
      mat.metallic = metallic;
      mat.roughness = roughness;
      mat.alpha = alpha;
      if (pattern === 'lava') {
        mat.emissiveColor = new Color3(0.55, 0.18, 0.04);
      } else if (pattern === 'crystal' || pattern === 'ice') {
        mat.clearCoat.isEnabled = true;
        mat.clearCoat.intensity = 0.85;
        mat.clearCoat.roughness = 0.06;
      }
      this.mats.push(mat);
      return mat;
    };

    return {
      stone: makeTexMat('stone', world.trackColor, world.accentHex, 0.14, 0.62, 'stone'),
      metal: makeTexMat('metal', [0.16, 0.2, 0.3], world.accentHex, 0.84, 0.24, 'metal'),
      wood: makeTexMat('wood', [0.42, 0.26, 0.14], '#F59E0B', 0.04, 0.78, 'wood'),
      ice: makeTexMat('ice', [0.68, 0.92, 1.0], '#E0F2FE', 0.18, 0.06, 'ice', 0.92),
      crystal: makeTexMat('crystal', [0.34, 0.26, 0.56], '#C084FC', 0.25, 0.08, 'crystal', 0.88),
      lava: makeTexMat('lava', [0.2, 0.1, 0.08], '#F97316', 0.22, 0.45, 'lava'),
    };
  }

  public build(
    world: MarbleWorldTheme,
    _level: MarbleLevelConfig,
    segments: SegmentRuntime[],
    obstacles: ObstacleRuntime[],
    gems: GemRuntime[],
    powerups: PowerupRuntime[] = []
  ): void {
    this.clear();

    this.sunLight.direction = new Vector3(...world.sunDirection);
    this.sunLight.intensity = world.sunIntensity;

    this.scene.clearColor = new Color4(world.skyHorizon[0], world.skyHorizon[1], world.skyHorizon[2], 1);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogColor = new Color3(...world.fogColor);
    this.scene.fogDensity = world.style === 'neon' || world.style === 'lava' ? 0.0038 : 0.0032;

    this.buildEnvironmentReflection(world);
    this.buildSkyDome(world);

    const accent = Color3.FromHexString(world.accentHex);
    const secondary = Color3.FromHexString(world.secondaryHex);
    const surfMats = this.createSurfaceMaterialLibrary(world);

    const underTrussMat = new PBRMaterial('mr-truss-mat', this.scene);
    underTrussMat.albedoColor = new Color3(
      world.trackColor[0] * 0.48,
      world.trackColor[1] * 0.48,
      world.trackColor[2] * 0.56
    );
    underTrussMat.metallic = 0.72;
    underTrussMat.roughness = 0.36;
    this.mats.push(underTrussMat);

    const glassMat = new PBRMaterial('mr-glass-mat', this.scene);
    glassMat.albedoColor = new Color3(0.76, 0.94, 1.0);
    glassMat.metallic = 0.12;
    glassMat.roughness = 0.04;
    glassMat.alpha = 0.38;
    glassMat.clearCoat.isEnabled = true;
    this.mats.push(glassMat);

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

    // 1. Open-Edge Elevated 3D Track Geometry (with surface materials, tunnels, elevators, disappearing slabs)
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const sp = seg.spec;
      const node = new TransformNode(`mr-seg-${i}`, this.scene);
      node.parent = this.trackRoot;
      node.position.set(seg.x, seg.y, seg.z);
      node.rotation.set(-sp.pitchRad, sp.yawRad, sp.rollRad);

      const matKey: TrackSurfaceMaterial = sp.surfaceMaterial ?? (sp.isIce ? 'ice' : 'stone');
      const baseSurfaceMat = surfMats[matKey];

      let discNode: Mesh | undefined;
      let deckMesh: Mesh | undefined;
      let disappearMat: PBRMaterial | undefined;

      if (sp.isRotatingDisc) {
        const disc = MeshBuilder.CreateCylinder(
          `mr-rdisc-${i}`,
          { height: sp.thickness, diameter: sp.width, tessellation: 32 },
          this.scene
        );
        disc.parent = node;
        disc.material = surfMats.metal;
        disc.receiveShadows = true;
        discNode = disc;

        for (const rot of [0, Math.PI / 2]) {
          const spoke = MeshBuilder.CreateBox(
            `mr-rspk-${i}-${rot}`,
            { width: sp.width * 0.9, height: 0.03, depth: 0.3 },
            this.scene
          );
          spoke.parent = disc;
          spoke.position.y = sp.thickness * 0.5 + 0.015;
          spoke.rotation.y = rot;
          spoke.material = edgeInlayMat;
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
          rib.material = baseSurfaceMat;
          rib.receiveShadows = true;
        }
      } else {
        const deck = MeshBuilder.CreateBox(
          `mr-deck-${i}`,
          { width: sp.width, height: sp.thickness, depth: sp.length },
          this.scene
        );
        deck.parent = node;
        if (sp.isDisappearing) {
          disappearMat = surfMats.crystal.clone(`mr-dis-mat-${i}`);
          this.mats.push(disappearMat);
          deck.material = disappearMat;
        } else if (sp.kind === 'boost_pad') {
          deck.material = boostMat;
        } else if (sp.kind === 'bounce_pad') {
          deck.material = bounceMat;
        } else if (sp.isBreakable) {
          deck.material = breakMat;
        } else {
          deck.material = baseSurfaceMat;
        }
        deck.receiveShadows = true;
        deckMesh = deck;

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
          flushTrim.material = sp.isShortcut ? bounceMat : edgeInlayMat;
        }

        // Narrow tunnel arched ceiling & ribs
        if (sp.isTunnel) {
          const wallH = 3.1;
          for (const side of [-1, 1]) {
            const sidePillar = MeshBuilder.CreateBox(
              `mr-tunw-${i}-${side}`,
              { width: 0.35, height: wallH, depth: sp.length },
              this.scene
            );
            sidePillar.parent = node;
            sidePillar.position.set(side * (sp.width * 0.5 - 0.18), sp.thickness * 0.5 + wallH * 0.5, 0);
            sidePillar.material = surfMats.stone;
          }
          const roof = MeshBuilder.CreateBox(
            `mr-tunr-${i}`,
            { width: sp.width, height: 0.28, depth: sp.length },
            this.scene
          );
          roof.parent = node;
          roof.position.set(0, sp.thickness * 0.5 + wallH, 0);
          roof.material = glassMat;
        }
      }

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

      this.segVisuals.push({ node, deckMesh, discNode, disappearMat, baseMat: segCpMat });
    }

    // 2. Build Physical Obstacles
    const obsMat = new PBRMaterial('mr-obs-mat', this.scene);
    obsMat.albedoColor = secondary;
    obsMat.emissiveColor = secondary.scale(0.38);
    obsMat.metallic = 0.78;
    obsMat.roughness = 0.2;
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
      } else if (sp.kind === 'moving_wall') {
        const wall = MeshBuilder.CreateBox(
          `mr-mwall-${i}`,
          { width: sp.length, height: 2.5, depth: sp.radius * 2 },
          this.scene
        );
        wall.parent = root;
        wall.rotation.y = sp.yawRad;
        wall.material = obsMat;
        this.obsVisuals.push({ root, armOrBob: wall });
      } else if (sp.kind === 'spinning_wheel') {
        const wheelPivot = new TransformNode(`mr-swheel-${i}`, this.scene);
        wheelPivot.parent = root;
        wheelPivot.rotation.y = sp.yawRad;
        const rim = MeshBuilder.CreateTorus(
          `mr-srim-${i}`,
          { diameter: sp.length, thickness: sp.radius * 1.4, tessellation: 24 },
          this.scene
        );
        rim.parent = wheelPivot;
        rim.material = obsMat;
        for (let k = 0; k < 2; k++) {
          const spoke = MeshBuilder.CreateCylinder(
            `mr-sspoke-${i}-${k}`,
            { height: sp.length, diameter: sp.radius * 1.35, tessellation: 10 },
            this.scene
          );
          spoke.parent = wheelPivot;
          spoke.rotation.z = k === 0 ? 0 : Math.PI * 0.5;
          spoke.material = bounceMat;
        }
        this.obsVisuals.push({ root, armOrBob: wheelPivot });
      } else if (sp.kind === 'pendulum') {
        const beam = MeshBuilder.CreateBox(`mr-pbeam-${i}`, { width: 5.8, height: 0.32, depth: 0.32 }, this.scene);
        beam.parent = root;
        beam.rotation.y = sp.yawRad;
        beam.material = underTrussMat;

        const arm = new TransformNode(`mr-parm-${i}`, this.scene);
        arm.parent = root;
        arm.rotation.y = sp.yawRad;
        const rod = MeshBuilder.CreateCylinder(
          `mr-prod-${i}`,
          { height: sp.length, diameter: 0.16, tessellation: 10 },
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
          { width: sp.radius * 2.3, height: sp.radius * 2.3, depth: sp.radius * 2.3 },
          this.scene
        );
        blk.parent = root;
        blk.material = obsMat;
        this.obsVisuals.push({ root, armOrBob: blk });
      } else if (sp.kind === 'rolling_boulder') {
        const bdr = MeshBuilder.CreatePolyhedron(`mr-rbdr-${i}`, { type: 2, size: sp.radius * 0.92 }, this.scene);
        bdr.parent = root;
        bdr.material = stoneMat;
        this.obsVisuals.push({ root, armOrBob: bdr });
      } else if (sp.kind === 'falling_rock') {
        const warnRing = MeshBuilder.CreateTorus(
          `mr-frw-${i}`,
          { diameter: sp.radius * 2.2, thickness: 0.1, tessellation: 18 },
          this.scene
        );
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
        // rotating_bar / spinning_hammer / rotating_gate
        const hub = MeshBuilder.CreateCylinder(`mr-rhub-${i}`, { height: 1.0, diameter: 0.76, tessellation: 14 }, this.scene);
        hub.parent = root;
        hub.material = edgeInlayMat;

        const barPivot = new TransformNode(`mr-rbarpiv-${i}`, this.scene);
        barPivot.parent = root;
        const barCount = sp.kind === 'rotating_gate' ? 2 : 1;
        for (let b = 0; b < barCount; b++) {
          const bar = MeshBuilder.CreateCylinder(
            `mr-rbar-${i}-${b}`,
            { height: sp.length, diameter: sp.radius * 1.6, tessellation: 14 },
            this.scene
          );
          bar.parent = barPivot;
          bar.rotation.z = Math.PI / 2;
          if (b === 1) bar.rotation.y = Math.PI / 2;
          bar.material = obsMat;
        }

        if (sp.kind === 'spinning_hammer') {
          for (const end of [-1, 1]) {
            const head = MeshBuilder.CreateBox(
              `mr-hhead-${i}-${end}`,
              { width: 0.75, height: 1.15, depth: 0.75 },
              this.scene
            );
            head.parent = barPivot;
            head.position.set(end * sp.length * 0.48, 0, 0);
            head.material = bounceMat;
          }
        }
        this.obsVisuals.push({ root, armOrBob: barPivot });
      }
    }

    // 3. Collectible Gems & Secret Diamonds
    const gemMat = new StandardMaterial('mr-gem-mat', this.scene);
    gemMat.diffuseColor = accent;
    gemMat.emissiveColor = accent.scale(0.85);
    this.mats.push(gemMat);

    const starGemMat = new StandardMaterial('mr-stargem-mat', this.scene);
    starGemMat.diffuseColor = new Color3(1, 0.84, 0.16);
    starGemMat.emissiveColor = new Color3(0.85, 0.62, 0.08);
    this.mats.push(starGemMat);

    const secretGemMat = new StandardMaterial('mr-secretgem-mat', this.scene);
    secretGemMat.diffuseColor = new Color3(0.95, 0.42, 0.96);
    secretGemMat.emissiveColor = new Color3(0.88, 0.25, 0.95);
    this.mats.push(secretGemMat);

    for (let i = 0; i < gems.length; i++) {
      const g = gems[i];
      const m = MeshBuilder.CreatePolyhedron(
        `mr-gem-${i}`,
        { type: 1, size: g.spec.isSecret ? 0.62 : g.spec.isStarGem ? 0.5 : 0.36 },
        this.scene
      );
      m.position.set(g.x, g.y, g.z);
      m.parent = this.trackRoot;
      m.material = g.spec.isSecret ? secretGemMat : g.spec.isStarGem ? starGemMat : gemMat;
      this.gemMeshes.push(m);
    }

    // 3b. Power-Up Orbs (Speed Boost, Magnet, Shield)
    const pwrColors = {
      speed: new Color3(0.18, 0.92, 1.0),
      magnet: new Color3(0.68, 0.36, 1.0),
      shield: new Color3(0.16, 0.95, 0.64),
    } as const;

    for (let i = 0; i < powerups.length; i++) {
      const p = powerups[i];
      const node = new TransformNode(`mr-pwr-${i}`, this.scene);
      node.position.set(p.spec.x, p.spec.y, p.spec.z);
      node.parent = this.trackRoot;

      const mat = new StandardMaterial(`mr-pwrm-${i}`, this.scene);
      mat.diffuseColor = pwrColors[p.spec.kind];
      mat.emissiveColor = pwrColors[p.spec.kind].scale(0.88);
      this.mats.push(mat);

      const core = MeshBuilder.CreatePolyhedron(`mr-pwrc-${i}`, { type: 2, size: 0.48 }, this.scene);
      core.parent = node;
      core.material = mat;

      const ring = MeshBuilder.CreateTorus(
        `mr-pwrr-${i}`,
        { diameter: 1.45, thickness: 0.08, tessellation: 20 },
        this.scene
      );
      ring.parent = node;
      ring.material = mat;
      this.powerupNodes.push(node);
    }

    // 4. Distinct World-Specific 3D Environment Architecture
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
            ? new Color3(0.92, 0.97, 1.0)
            : new Color3(...world.trackColor);
    grassMat.roughness = 0.75;
    grassMat.metallic = 0.05;
    this.mats.push(grassMat);

    const rockMat = new PBRMaterial('mr-rock-mat', this.scene);
    rockMat.albedoColor =
      world.style === 'lava'
        ? new Color3(0.16, 0.11, 0.1)
        : world.style === 'arctic'
          ? new Color3(0.45, 0.62, 0.78)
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

    // Horizon ring of distant towering mountains / skyline silhouettes
    for (let m = 0; m < 18; m++) {
      const ang = (m / 18) * Math.PI * 2;
      const dist = 250 + (m % 3) * 38;
      const h = 95 + (m % 5) * 28;
      const mtn = MeshBuilder.CreateCylinder(
        `mr-mtn-${m}`,
        { height: h, diameterTop: world.style === 'neon' ? 18 : 2.5, diameterBottom: 72, tessellation: 5 },
        this.scene
      );
      mtn.position.set(Math.cos(ang) * dist, -42 + h * 0.35, Math.sin(ang) * dist + 60);
      mtn.parent = this.worldRoot;
      mtn.material = mountainMat;
      this.sceneryNodes.push(mtn);
    }

    // Animated waterfall or magma river plane below world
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
      this.waterFalls.push({ tex: wTex });
    } else if (world.style === 'lava') {
      const lTex = new DynamicTexture('mr-lava-sea-tex', { width: 256, height: 256 }, this.scene, true);
      const lCtx = lTex.getContext() as unknown as CanvasRenderingContext2D;
      lCtx.fillStyle = '#5B1406';
      lCtx.fillRect(0, 0, 256, 256);
      lCtx.fillStyle = '#F97316';
      for (let i = 0; i < 8; i++) lCtx.fillRect(0, i * 32, 256, 12);
      lCtx.fillStyle = '#FDE047';
      for (let i = 0; i < 12; i++) lCtx.fillRect((i * 43) % 230, (i * 29) % 230, 18, 8);
      lTex.update();
      this.texs.push(lTex);
      const lavaSeaMat = new StandardMaterial('mr-lavasea-mat', this.scene);
      lavaSeaMat.diffuseTexture = lTex;
      lavaSeaMat.emissiveTexture = lTex;
      this.mats.push(lavaSeaMat);
      this.lavaFlows.push({ tex: lTex });

      const lavaGround = MeshBuilder.CreateGround('mr-lavasea', { width: 520, height: 520 }, this.scene);
      lavaGround.position.set(0, -34, 140);
      lavaGround.parent = this.worldRoot;
      lavaGround.material = lavaSeaMat;
      this.sceneryNodes.push(lavaGround);
    }

    const secPropMat = new StandardMaterial('mr-secprop-mat', this.scene);
    secPropMat.diffuseColor = secondary;
    secPropMat.emissiveColor = secondary.scale(0.45);
    this.mats.push(secPropMat);

    // Distinct landmarks placed cleanly along the extended track corridor
    const stride = Math.max(4, Math.floor(segments.length / 26));
    for (let i = 0; i < segments.length; i += stride) {
      const s = segments[i];
      const side = (Math.floor(i / stride) % 2 === 0 ? 1 : -1);
      const rightX = Math.cos(s.spec.yawRad);
      const rightZ = -Math.sin(s.spec.yawRad);
      const px = s.x + rightX * side * (19 + (i % 11));
      const pz = s.z + rightZ * side * (19 + (i % 11));
      const py = s.y - 2 + ((i % 5) - 2) * 2.5;

      if (world.style === 'sky') {
        const islandRoot = new TransformNode(`mr-isl-${i}`, this.scene);
        islandRoot.position.set(px, py, pz);
        islandRoot.parent = this.worldRoot;
        this.sceneryNodes.push(islandRoot);

        const diameter = 12 + (i % 6);
        const cone = MeshBuilder.CreateCylinder(
          `mr-isl-body-${i}`,
          { height: 15, diameterTop: diameter, diameterBottom: 1.5, tessellation: 7 },
          this.scene
        );
        cone.parent = islandRoot;
        cone.position.y = -7.5;
        cone.material = rockMat;

        const cap = MeshBuilder.CreateCylinder(
          `mr-isl-cap-${i}`,
          { height: 1.5, diameter: diameter * 1.05, tessellation: 7 },
          this.scene
        );
        cap.parent = islandRoot;
        cap.position.y = 0.5;
        cap.material = grassMat;

        for (let t = 0; t < 2; t++) {
          const tx = (t === 0 ? -1 : 1) * diameter * 0.22;
          const tz = (t === 0 ? 1 : -1) * diameter * 0.18;
          const trunk = MeshBuilder.CreateCylinder(`mr-itrk-${i}-${t}`, { height: 2.2, diameter: 0.55, tessellation: 6 }, this.scene);
          trunk.parent = islandRoot;
          trunk.position.set(tx, 2.2, tz);
          trunk.material = baseMat;
          const crown = MeshBuilder.CreateCylinder(`mr-icrn-${i}-${t}`, { height: 3.4, diameterTop: 0.2, diameterBottom: 2.8, tessellation: 7 }, this.scene);
          crown.parent = islandRoot;
          crown.position.set(tx, 4.2, tz);
          crown.material = grassMat;
        }

        if (waterMat && (i / stride) % 2 === 0) {
          const wf = MeshBuilder.CreateBox(`mr-wf-${i}`, { width: 2.4, height: 26, depth: 0.45 }, this.scene);
          wf.parent = islandRoot;
          wf.position.set(-side * diameter * 0.46, -12, 0);
          wf.material = waterMat;

          const mist = MeshBuilder.CreateSphere(`mr-wmist-${i}`, { diameterX: 4.8, diameterY: 1.8, diameterZ: 4.8, segments: 10 }, this.scene);
          mist.parent = islandRoot;
          mist.position.set(-side * diameter * 0.46, -24.5, 0);
          mist.material = cloudMat;
        }
      } else if (world.style === 'neon') {
        const h = 38 + (i % 22);
        const tw = MeshBuilder.CreateBox(`mr-skysc-${i}`, { width: 8.0, height: h, depth: 8.0 }, this.scene);
        tw.position.set(px, s.y - 12, pz);
        tw.parent = this.worldRoot;
        tw.material = baseMat;
        this.sceneryNodes.push(tw);

        const crown = MeshBuilder.CreateBox(`mr-skyt-${i}`, { width: 8.4, height: 0.9, depth: 8.4 }, this.scene);
        crown.position.set(px, s.y - 12 + h * 0.46, pz);
        crown.parent = this.worldRoot;
        crown.material = i % 2 === 0 ? glowMat : secPropMat;
        this.sceneryNodes.push(crown);

        // Animated hovering cyber drone above skyline
        const drone = new TransformNode(`mr-drone-${i}`, this.scene);
        drone.position.set(px, s.y + 9 + (i % 5), pz);
        drone.parent = this.worldRoot;
        const hull = MeshBuilder.CreateBox(`mr-drh-${i}`, { width: 3.4, height: 0.65, depth: 1.4 }, this.scene);
        hull.parent = drone;
        hull.material = secPropMat;
        this.sceneryNodes.push(drone);
        this.hoveringProps.push({ node: drone, baseY: drone.position.y, speed: 1.1 + (i % 3) * 0.2, spin: 0.4 });
      } else if (world.style === 'lava') {
        const spire = MeshBuilder.CreateCylinder(
          `mr-vol-${i}`,
          { height: 28, diameterTop: 1.2, diameterBottom: 10.5, tessellation: 6 },
          this.scene
        );
        spire.position.set(px, s.y - 13, pz);
        spire.parent = this.worldRoot;
        spire.material = rockMat;
        this.sceneryNodes.push(spire);

        const crystal = MeshBuilder.CreateCylinder(
          `mr-lcrys-${i}`,
          { height: 6.5, diameterTop: 0.2, diameterBottom: 2.2, tessellation: 5 },
          this.scene
        );
        crystal.position.set(px - side * 4.5, s.y - 2, pz);
        crystal.rotation.z = side * 0.28;
        crystal.parent = this.worldRoot;
        crystal.material = secPropMat;
        this.sceneryNodes.push(crystal);
      } else if (world.style === 'crystal') {
        const mesa = MeshBuilder.CreateCylinder(
          `mr-cmesa-${i}`,
          { height: 18, diameterTop: 11, diameterBottom: 5, tessellation: 6 },
          this.scene
        );
        mesa.position.set(px, py - 9, pz);
        mesa.parent = this.worldRoot;
        mesa.material = rockMat;
        this.sceneryNodes.push(mesa);

        for (let c = 0; c < 3; c++) {
          const crys = MeshBuilder.CreateCylinder(
            `mr-crys-${i}-${c}`,
            { height: 8.5 + c * 2.2, diameterTop: 0.2, diameterBottom: 2.6, tessellation: 6 },
            this.scene
          );
          crys.position.set(px + (c - 1) * 2.6, py + 4, pz + (c === 1 ? 1.8 : -1.2));
          crys.rotation.z = (c - 1) * 0.22;
          crys.parent = this.worldRoot;
          crys.material = c === 1 ? secPropMat : glowMat;
          this.sceneryNodes.push(crys);
        }

        const floater = new TransformNode(`mr-cflt-${i}`, this.scene);
        floater.position.set(px, s.y + 8, pz);
        floater.parent = this.worldRoot;
        const shard = MeshBuilder.CreatePolyhedron(`mr-cshd-${i}`, { type: 1, size: 1.9 }, this.scene);
        shard.parent = floater;
        shard.material = glowMat;
        this.sceneryNodes.push(floater);
        this.hoveringProps.push({ node: floater, baseY: floater.position.y, speed: 0.9, spin: 0.85 });
      } else if (world.style === 'jungle') {
        // Stepped Mayan stone pyramid & canopy trees
        const temple = MeshBuilder.CreateBox(`mr-jtmp-${i}`, { width: 12, height: 12, depth: 12 }, this.scene);
        temple.position.set(px, py - 6, pz);
        temple.parent = this.worldRoot;
        temple.material = rockMat;
        this.sceneryNodes.push(temple);

        const topTier = MeshBuilder.CreateBox(`mr-jtmpt-${i}`, { width: 7.5, height: 4.5, depth: 7.5 }, this.scene);
        topTier.position.set(px, py + 2.2, pz);
        topTier.parent = this.worldRoot;
        topTier.material = rockMat;
        this.sceneryNodes.push(topTier);

        const canopy = MeshBuilder.CreateSphere(
          `mr-jcan-${i}`,
          { diameterX: 9, diameterY: 5, diameterZ: 9, segments: 8 },
          this.scene
        );
        canopy.position.set(px - side * 4.5, py + 4, pz + 3.2);
        canopy.parent = this.worldRoot;
        canopy.material = grassMat;
        this.sceneryNodes.push(canopy);
      } else {
        // Arctic Peaks: Icebergs + Snow Flakes
        const berg = MeshBuilder.CreateCylinder(
          `mr-aberg-${i}`,
          { height: 24, diameterTop: 2.2, diameterBottom: 12, tessellation: 6 },
          this.scene
        );
        berg.position.set(px, py - 4, pz);
        berg.parent = this.worldRoot;
        berg.material = grassMat;
        this.sceneryNodes.push(berg);
      }

      if (world.style === 'sky' || world.style === 'arctic' || world.style === 'jungle') {
        const cloudRoot = new TransformNode(`mr-cld-${i}`, this.scene);
        const cx = s.x - rightX * side * (28 + (i % 14));
        const cz = s.z - rightZ * side * (28 + (i % 14));
        cloudRoot.position.set(cx, s.y + 9 + (i % 7), cz);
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
          const puff = MeshBuilder.CreateSphere(
            `mr-cpuf-${i}-${p}`,
            { diameterX: dia * 1.45, diameterY: dia * 0.9, diameterZ: dia * 1.25, segments: 10 },
            this.scene
          );
          puff.parent = cloudRoot;
          puff.position.set(ox, oy, oz);
          puff.material = cloudMat;
        }
        this.clouds.push({ node: cloudRoot, baseX: cx, speed: 0.35 + (i % 3) * 0.12, amp: 4.5 });
      }
    }

    // Animated falling snow flakes across Arctic Peaks track
    if (world.style === 'arctic') {
      const snowMat = new StandardMaterial('mr-snow-mat', this.scene);
      snowMat.emissiveColor = new Color3(0.92, 0.98, 1.0);
      snowMat.disableLighting = true;
      this.mats.push(snowMat);

      for (let f = 0; f < 45; f++) {
        const seg = segments[(f * 3) % segments.length];
        const flake = MeshBuilder.CreatePolyhedron(`mr-snow-${f}`, { type: 1, size: 0.14 }, this.scene);
        const bx = seg.x + ((f % 7) - 3) * 3.5;
        const by = seg.y + 6 + (f % 6);
        const bz = seg.z + (((f * 2) % 7) - 3) * 3.5;
        flake.position.set(bx, by, bz);
        flake.parent = this.worldRoot;
        flake.material = snowMat;
        this.sceneryNodes.push(flake);
        this.snowFlakes.push({
          mesh: flake,
          baseX: bx,
          baseY: by,
          baseZ: bz,
          speed: 2.2 + (f % 4) * 0.65,
          phase: f * 0.7,
        });
      }
    }

    void accent;
  }

  public sync(
    elapsedSec: number,
    segments: SegmentRuntime[],
    obstacles: ObstacleRuntime[],
    gems: GemRuntime[],
    activeCheckpointIdx: number,
    powerups: PowerupRuntime[] = []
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
      if (s.spec.isDisappearing && vis.disappearMat) {
        if (s.disappearState === 'gone') {
          vis.node.setEnabled(false);
        } else {
          vis.node.setEnabled(true);
          vis.disappearMat.alpha = s.disappearState === 'warning' ? (Math.sin(elapsedSec * 28) > 0 ? 0.35 : 0.85) : 0.88;
        }
      } else {
        vis.node.setEnabled(s.fallOffset > -18);
      }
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
      } else if (o.spec.kind === 'spinning_wheel') {
        (vis.armOrBob as TransformNode).rotation.z = o.angle;
      } else if (o.spec.kind === 'sliding_block' || o.spec.kind === 'moving_wall') {
        vis.root.position.set(o.bobX, o.bobY, o.bobZ);
      } else if (o.spec.kind === 'rolling_boulder') {
        vis.root.position.set(o.bobX, o.bobY, o.bobZ);
        vis.armOrBob.rotation.z = -o.angle;
      } else if (o.spec.kind === 'falling_rock') {
        vis.root.position.set(o.bobX, o.bobY, o.bobZ);
        vis.armOrBob.rotation.x += 0.02;
      } else if (o.spec.kind === 'magnet_node') {
        vis.armOrBob.rotation.y = elapsedSec * 2.4;
      } else if (
        o.spec.kind === 'rotating_bar' ||
        o.spec.kind === 'spinning_hammer' ||
        o.spec.kind === 'rotating_gate'
      ) {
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
        m.position.set(
          gems[i].x,
          gems[i].y + Math.sin(elapsedSec * 3.4 + i) * 0.14,
          gems[i].z
        );
      }
    }

    for (let i = 0; i < powerups.length; i++) {
      const node = this.powerupNodes[i];
      if (!node) continue;
      if (powerups[i].collected) {
        node.setEnabled(false);
      } else {
        node.setEnabled(true);
        node.rotation.y = elapsedSec * 2.2 + i;
        node.position.y = powerups[i].spec.y + Math.sin(elapsedSec * 2.8 + i) * 0.18;
      }
    }

    for (const c of this.clouds) {
      c.node.position.x = c.baseX + Math.sin(elapsedSec * c.speed) * c.amp;
    }

    for (const h of this.hoveringProps) {
      h.node.position.y = h.baseY + Math.sin(elapsedSec * h.speed) * 1.1;
      h.node.rotation.y = elapsedSec * h.spin;
    }

    for (const wf of this.waterFalls) {
      wf.tex.vOffset = (elapsedSec * 0.9) % 1;
    }

    for (const lf of this.lavaFlows) {
      lf.tex.uOffset = (elapsedSec * 0.08) % 1;
      lf.tex.vOffset = (elapsedSec * 0.05) % 1;
    }

    for (const sf of this.snowFlakes) {
      const fallOffset = ((elapsedSec * sf.speed + sf.phase) % 14);
      sf.mesh.position.set(
        sf.baseX + Math.sin(elapsedSec * 1.5 + sf.phase) * 0.8,
        sf.baseY + 7 - fallOffset,
        sf.baseZ + Math.cos(elapsedSec * 1.2 + sf.phase) * 0.8
      );
    }

    if (this.finishRing) {
      this.finishRing.rotation.z = elapsedSec * 1.1;
    }
  }

  public dispose(): void {
    this.clear();
    this.pipeline?.dispose();
    this.pipeline = null;
    this.shadowGen.dispose();
    this.hemiLight.dispose();
    this.sunLight.dispose();
    this.trackRoot.dispose();
    this.worldRoot.dispose();
  }
}
