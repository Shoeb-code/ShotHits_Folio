import {
  Color3,
  Color4,
  Constants,
  DirectionalLight,
  DynamicTexture,
  HemisphericLight,
  ImageProcessingConfiguration,
  Material,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  PointLight,
  RawCubeTexture,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { TUBE_CAPACITY } from '../engine/WaterSortPuzzle.js';
import { LIQUID_COLORS, type LiquidColorId, type TubeState } from '../types.js';

const OUTER_R = 0.56;
const INNER_R = 0.485;
const LIQUID_R = 0.454;
const UNIT_H = 0.54;
const LIQUID_BASE_Y = 0.29;
const POUR_PIVOT_Y = 2.86;
const TUBE_RIM_Y = 3.56;
const STREAM_SEGMENTS = 18;

interface TubeVisualRig {
  index: number;
  root: TransformNode;
  tiltPivot: TransformNode;
  meshAnchor: TransformNode;
  homePos: Vector3;
  coasterRing: Mesh;
  coasterMat: PBRMaterial;
  riserMesh: Mesh | null;
  hitMesh: Mesh;
  capMesh: Mesh;
  layers: Mesh[];
  meniscus: Mesh;
  currentLift: number;
  settleTimer: number;
  celebratePhase: number;
}

interface PourAnimation {
  fromIdx: number;
  toIdx: number;
  srcOldTubes: LiquidColorId[];
  srcNewTubes: LiquidColorId[];
  destOldTubes: LiquidColorId[];
  destNewTubes: LiquidColorId[];
  color: LiquidColorId;
  amount: number;
  completedDest: boolean;
  elapsed: number;
  duration: number;
  side: -1 | 1;
  onComplete: () => void;
}

interface SparkParticle {
  mesh: Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
}

interface AmbientMote {
  mesh: Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
}

function easeOutCubic(t: number): number {
  const k = 1 - Math.max(0, Math.min(1, t));
  return 1 - k * k * k;
}

function easeInOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

/**
 * Generates a high-contrast Dark Crystal Laboratory cubemap:
 * dark charcoal/navy ceiling and floor (zero blown-out tabletop glare) with crisp
 * narrow studio vertical softboxes so crystal glassware rims gleam cleanly.
 */
function createDarkCrystalStudioCube(scene: Scene): RawCubeTexture | null {
  try {
    const size = 32;
    const faces: Uint8Array[] = [];
    for (let f = 0; f < 6; f++) {
      const buf = new Uint8Array(size * size * 4);
      for (let y = 0; y < size; y++) {
        const ny = 1 - (2 * (y + 0.5)) / size;
        for (let x = 0; x < size; x++) {
          const nx = (2 * (x + 0.5)) / size - 1;
          let dx = 0;
          let dy = 0;
          let dz = 0;
          if (f === 0) { dx = 1; dy = ny; dz = -nx; }
          else if (f === 1) { dx = -1; dy = ny; dz = nx; }
          else if (f === 2) { dx = nx; dy = 1; dz = -ny; }
          else if (f === 3) { dx = nx; dy = -1; dz = ny; }
          else if (f === 4) { dx = nx; dy = ny; dz = 1; }
          else { dx = -nx; dy = ny; dz = -1; }

          const len = Math.hypot(dx, dy, dz) || 1;
          dx /= len;
          dy /= len;
          dz /= len;

          // Deep midnight-navy studio base
          let r = 8 + Math.max(0, dy) * 14;
          let g = 13 + Math.max(0, dy) * 20;
          let b = 26 + Math.max(0, dy) * 34;

          // Sharp lateral softbox strips catch curved crystal shoulders & necks cleanly
          const leftSoftbox =
            Math.exp(-Math.pow(dx + 0.86, 2) / 0.012) *
            Math.exp(-Math.pow(dy - 0.14, 2) / 0.28) *
            235;
          const rightSoftbox =
            Math.exp(-Math.pow(dx - 0.86, 2) / 0.012) *
            Math.exp(-Math.pow(dy - 0.14, 2) / 0.28) *
            205;
          // Angled rear-top rim strip catches liquid meniscus & rolled glass mouth lips without hitting floor
          const rearKeyStrip =
            dz > 0.35 && dy > 0.45
              ? Math.exp(-Math.pow(dy - 0.68, 2) / 0.018) * 175
              : 0;

          r = Math.min(255, r + leftSoftbox * 0.9 + rightSoftbox * 0.94 + rearKeyStrip * 0.96);
          g = Math.min(255, g + leftSoftbox * 0.96 + rightSoftbox * 0.98 + rearKeyStrip * 0.98);
          b = Math.min(255, b + leftSoftbox + rightSoftbox + rearKeyStrip);

          const idx = (y * size + x) * 4;
          buf[idx] = Math.round(r);
          buf[idx + 1] = Math.round(g);
          buf[idx + 2] = Math.round(b);
          buf[idx + 3] = 255;
        }
      }
      faces.push(buf);
    }

    return new RawCubeTexture(
      scene,
      faces,
      size,
      Constants.TEXTUREFORMAT_RGBA,
      Constants.TEXTURETYPE_UNSIGNED_INT,
      false,
      false,
      Constants.TEXTURE_TRILINEAR_SAMPLINGMODE
    );
  } catch {
    return null;
  }
}

export class WaterSortScene {
  private hemiLight: HemisphericLight;
  private keyLight: DirectionalLight;
  private rimLight: DirectionalLight;
  private blueAtmoLight: PointLight;
  private shadowGen: ShadowGenerator;
  private envCube: RawCubeTexture | null = null;

  private studioRoot: TransformNode;
  private rackRoot: TransformNode;
  private fxRoot: TransformNode;

  private glassOuterMat: PBRMaterial;
  private glassInnerMat: PBRMaterial;
  private glassCrystalRimMat: PBRMaterial;
  private standBaseMat: PBRMaterial;
  private liquidMats = new Map<LiquidColorId, PBRMaterial>();
  private liquidHexLinear = new Map<LiquidColorId, Color3>();

  private pourStreamMesh: Mesh;
  private pourStreamMat: PBRMaterial;
  private splashRingMesh: Mesh;
  private splashRingMat: StandardMaterial;

  private tubes: TubeVisualRig[] = [];
  private activePour: PourAnimation | null = null;
  private selectedIdx: number | null = null;
  private hoveredIdx: number | null = null;
  private hintPair: { from: number; to: number } | null = null;
  private invalidShake: { idx: number; timer: number } | null = null;
  private celebratingTimer = 0;

  private camPos = new Vector3(0, 4.4, -13.6);
  private camLook = new Vector3(0, 1.72, 0);
  private targetCamPos = new Vector3(0, 4.4, -13.6);
  private targetCamLook = new Vector3(0, 1.72, 0);
  private targetFov = 0.58;

  private sparks: SparkParticle[] = [];
  private motes: AmbientMote[] = [];
  private sparkCursor = 0;
  private disposableMeshes: Mesh[] = [];
  private disposableMats: Array<PBRMaterial | StandardMaterial> = [];
  private disposableTex: DynamicTexture[] = [];
  private disposed = false;

  constructor(private scene: Scene, shadowsEnabled = true) {
    this.studioRoot = new TransformNode('ws-studio-root', scene);
    this.rackRoot = new TransformNode('ws-rack-root', scene);
    this.fxRoot = new TransformNode('ws-fx-root', scene);

    this.scene.clearColor = new Color4(0.025, 0.038, 0.075, 1);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogColor = new Color3(0.025, 0.038, 0.075);
    this.scene.fogDensity = 0.015;

    if (scene.imageProcessingConfiguration) {
      scene.imageProcessingConfiguration.toneMappingEnabled = true;
      scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
      scene.imageProcessingConfiguration.exposure = 1.04;
      scene.imageProcessingConfiguration.contrast = 1.16;
    }

    this.envCube = createDarkCrystalStudioCube(scene);
    if (this.envCube) {
      scene.environmentTexture = this.envCube;
      scene.environmentIntensity = 1.05;
    }

    // Controlled dark-laboratory lighting (rich saturated shadows, zero blown-out white floor glare)
    this.hemiLight = new HemisphericLight('ws-hemi', new Vector3(0, 1, -0.15), scene);
    this.hemiLight.intensity = 0.34;
    this.hemiLight.diffuse = new Color3(0.76, 0.86, 1.0);
    this.hemiLight.groundColor = new Color3(0.03, 0.04, 0.08);

    this.keyLight = new DirectionalLight('ws-key', new Vector3(-0.42, -0.78, 0.45), scene);
    this.keyLight.position = new Vector3(11, 18, -11);
    this.keyLight.diffuse = new Color3(0.98, 0.98, 1.0);
    this.keyLight.intensity = 1.25;

    this.rimLight = new DirectionalLight('ws-rim', new Vector3(0.35, -0.32, -0.88), scene);
    this.rimLight.position = new Vector3(-8, 10, 15);
    this.rimLight.diffuse = new Color3(0.58, 0.82, 1.0);
    this.rimLight.intensity = 0.95;

    // Subtle cool atmospheric backlight focused on distant laboratory crystals
    this.blueAtmoLight = new PointLight('ws-atmo-blue', new Vector3(0, 4.2, 11.5), scene);
    this.blueAtmoLight.diffuse = new Color3(0.24, 0.56, 0.95);
    this.blueAtmoLight.intensity = 1.4;
    this.blueAtmoLight.range = 24;

    this.shadowGen = new ShadowGenerator(shadowsEnabled ? 1024 : 512, this.keyLight);
    this.shadowGen.useBlurExponentialShadowMap = shadowsEnabled;
    this.shadowGen.blurKernel = 14;

    // Crystal-clear outer glass shell with high IOR & sharp Fresnel softbox speculars
    this.glassOuterMat = new PBRMaterial('ws-glass-outer', scene);
    this.glassOuterMat.albedoColor = new Color3(0.86, 0.94, 1.0);
    this.glassOuterMat.metallic = 0.05;
    this.glassOuterMat.roughness = 0.025;
    this.glassOuterMat.alpha = 0.16;
    this.glassOuterMat.indexOfRefraction = 1.54;
    this.glassOuterMat.transparencyMode = Material.MATERIAL_ALPHABLEND;
    this.glassOuterMat.separateCullingPass = true;
    this.glassOuterMat.backFaceCulling = true;
    this.glassOuterMat.clearCoat.isEnabled = true;
    this.glassOuterMat.clearCoat.intensity = 1.0;
    this.glassOuterMat.clearCoat.roughness = 0.02;
    this.glassOuterMat.emissiveColor = Color3.Black();
    this.disposableMats.push(this.glassOuterMat);

    this.glassInnerMat = new PBRMaterial('ws-glass-inner', scene);
    this.glassInnerMat.albedoColor = new Color3(0.76, 0.88, 1.0);
    this.glassInnerMat.metallic = 0.02;
    this.glassInnerMat.roughness = 0.05;
    this.glassInnerMat.alpha = 0.08;
    this.glassInnerMat.transparencyMode = Material.MATERIAL_ALPHABLEND;
    this.glassInnerMat.backFaceCulling = false;
    this.glassInnerMat.emissiveColor = Color3.Black();
    this.disposableMats.push(this.glassInnerMat);

    // Optical-glass rolled lip & solid rounded bottom base
    this.glassCrystalRimMat = new PBRMaterial('ws-glass-rim', scene);
    this.glassCrystalRimMat.albedoColor = new Color3(0.88, 0.95, 1.0);
    this.glassCrystalRimMat.metallic = 0.08;
    this.glassCrystalRimMat.roughness = 0.02;
    this.glassCrystalRimMat.alpha = 0.34;
    this.glassCrystalRimMat.indexOfRefraction = 1.56;
    this.glassCrystalRimMat.transparencyMode = Material.MATERIAL_ALPHABLEND;
    this.glassCrystalRimMat.clearCoat.isEnabled = true;
    this.glassCrystalRimMat.clearCoat.intensity = 1.0;
    this.glassCrystalRimMat.clearCoat.roughness = 0.015;
    this.glassCrystalRimMat.emissiveColor = Color3.Black();
    this.disposableMats.push(this.glassCrystalRimMat);

    this.standBaseMat = new PBRMaterial('ws-stand-mat', scene);
    this.standBaseMat.albedoColor = new Color3(0.03, 0.04, 0.07).toLinearSpace();
    this.standBaseMat.metallic = 0.6;
    this.standBaseMat.roughness = 0.38;
    this.disposableMats.push(this.standBaseMat);

    // Pre-build 12 deep, jewel-saturated liquid materials converted properly to linear PBR space!
    for (const c of LIQUID_COLORS) {
      const linearCol = Color3.FromHexString(c.hex).toLinearSpace();
      this.liquidHexLinear.set(c.id, linearCol);

      const m = new PBRMaterial(`ws-liq-${c.id}`, scene);
      m.albedoColor = linearCol;
      // Rich subtle deep self-radiance preserves jewel saturation inside dark shadows without washing out
      m.emissiveColor = linearCol.scale(0.14);
      m.metallic = 0.02;
      m.roughness = 0.09;
      m.clearCoat.isEnabled = true;
      m.clearCoat.intensity = 0.95;
      m.clearCoat.roughness = 0.04;
      this.liquidMats.set(c.id, m);
      this.disposableMats.push(m);
    }

    // Reusable procedural curved liquid stream
    this.pourStreamMat = new PBRMaterial('ws-stream-mat', scene);
    this.pourStreamMat.metallic = 0.02;
    this.pourStreamMat.roughness = 0.06;
    this.pourStreamMat.clearCoat.isEnabled = true;
    this.pourStreamMat.clearCoat.intensity = 1.0;
    this.pourStreamMat.clearCoat.roughness = 0.03;
    this.disposableMats.push(this.pourStreamMat);

    const initPath = this.computeStreamCurve(new Vector3(0, 3, 0), new Vector3(1, 1, 0), 0);
    this.pourStreamMesh = MeshBuilder.CreateTube(
      'ws-pour-stream',
      {
        path: initPath,
        radius: 0.062,
        tessellation: 14,
        cap: Mesh.CAP_ALL,
        updatable: true,
      },
      scene
    );
    this.pourStreamMesh.material = this.pourStreamMat;
    this.pourStreamMesh.isVisible = false;
    this.pourStreamMesh.isPickable = false;
    this.pourStreamMesh.parent = this.fxRoot;
    this.disposableMeshes.push(this.pourStreamMesh);

    this.splashRingMat = new StandardMaterial('ws-splash-ring-mat', scene);
    this.splashRingMat.alpha = 0.65;
    this.disposableMats.push(this.splashRingMat);

    this.splashRingMesh = MeshBuilder.CreateTorus(
      'ws-splash-ring',
      { diameter: 0.48, thickness: 0.036, tessellation: 24 },
      scene
    );
    this.splashRingMesh.material = this.splashRingMat;
    this.splashRingMesh.isVisible = false;
    this.splashRingMesh.isPickable = false;
    this.splashRingMesh.parent = this.fxRoot;
    this.disposableMeshes.push(this.splashRingMesh);

    this.buildDarkCrystalLaboratory();
    this.initSparks();
    this.initAmbientMotes();
  }

  private computeStreamCurve(start: Vector3, end: Vector3, progress: number): Vector3[] {
    const pts: Vector3[] = [];
    const midX = start.x + (end.x - start.x) * 0.44;
    const ctrlY = Math.max(start.y, end.y) + 0.12 - progress * 0.06;
    const ctrl = new Vector3(midX, ctrlY, (start.z + end.z) * 0.5);
    for (let i = 0; i <= STREAM_SEGMENTS; i++) {
      const t = i / STREAM_SEGMENTS;
      const omt = 1 - t;
      pts.push(
        new Vector3(
          omt * omt * start.x + 2 * omt * t * ctrl.x + t * t * end.x,
          omt * omt * start.y + 2 * omt * t * ctrl.y + t * t * end.y,
          omt * omt * start.z + 2 * omt * t * ctrl.z + t * t * end.z
        )
      );
    }
    return pts;
  }

  /**
   * Builds the Dark Crystal Laboratory environment: deep midnight navy gradient sky dome,
   * dark reflective obsidian floor (zero white floor glare), distant faceted dark-crystal clusters,
   * fluted architectural laboratory alcove ribs, and understated ambient motes.
   */
  private buildDarkCrystalLaboratory(): void {
    // Smooth midnight navy atmospheric gradient dome
    const bgTex = new DynamicTexture('ws-studio-bg-tex', { width: 64, height: 256 }, this.scene, false);
    const ctx = bgTex.getContext() as unknown as CanvasRenderingContext2D;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#040710');
    grad.addColorStop(0.48, '#091124');
    grad.addColorStop(0.82, '#060B17');
    grad.addColorStop(1, '#04060E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);
    bgTex.update();
    this.disposableTex.push(bgTex);

    const bgMat = new StandardMaterial('ws-studio-bg-mat', this.scene);
    bgMat.diffuseTexture = bgTex;
    bgMat.emissiveTexture = bgTex;
    bgMat.disableLighting = true;
    bgMat.backFaceCulling = false;
    this.disposableMats.push(bgMat);

    const dome = MeshBuilder.CreateSphere('ws-studio-dome', { diameter: 112, segments: 20 }, this.scene);
    dome.material = bgMat;
    dome.isPickable = false;
    dome.parent = this.studioRoot;
    this.disposableMeshes.push(dome);

    // Controlled reflective dark charcoal-obsidian floor (low linear albedo prevents white glare)
    const floorMat = new PBRMaterial('ws-obsidian-floor-mat', this.scene);
    floorMat.albedoColor = Color3.FromHexString('#0E1320').toLinearSpace();
    floorMat.metallic = 0.28;
    floorMat.roughness = 0.36;
    this.disposableMats.push(floorMat);

    const floor = MeshBuilder.CreateDisc('ws-horizon-floor', { radius: 72, tessellation: 56 }, this.scene);
    floor.rotation.x = Math.PI / 2;
    floor.position.y = -0.34;
    floor.material = floorMat;
    floor.receiveShadows = true;
    floor.isPickable = false;
    floor.parent = this.studioRoot;
    this.disposableMeshes.push(floor);

    // Sculpted dark charcoal laboratory bottle stage with brushed gunmetal chamfered trim
    const trayMat = new PBRMaterial('ws-tray-mat', this.scene);
    trayMat.albedoColor = Color3.FromHexString('#141A29').toLinearSpace();
    trayMat.metallic = 0.35;
    trayMat.roughness = 0.44;
    this.disposableMats.push(trayMat);

    const tray = MeshBuilder.CreateCylinder(
      'ws-lab-tray',
      { height: 0.26, diameterTop: 21.8, diameterBottom: 23.0, tessellation: 56 },
      this.scene
    );
    tray.position.set(0, -0.17, 0.2);
    tray.material = trayMat;
    tray.receiveShadows = true;
    tray.isPickable = false;
    tray.parent = this.studioRoot;
    this.disposableMeshes.push(tray);

    const gunmetalTrimMat = new PBRMaterial('ws-tray-trim-mat', this.scene);
    gunmetalTrimMat.albedoColor = Color3.FromHexString('#334155').toLinearSpace();
    gunmetalTrimMat.metallic = 0.85;
    gunmetalTrimMat.roughness = 0.3;
    this.disposableMats.push(gunmetalTrimMat);

    const trayTrim = MeshBuilder.CreateTorus(
      'ws-tray-trim',
      { diameter: 21.9, thickness: 0.045, tessellation: 64 },
      this.scene
    );
    trayTrim.position.set(0, -0.045, 0.2);
    trayTrim.scaling.y = 0.5;
    trayTrim.material = gunmetalTrimMat;
    trayTrim.isPickable = false;
    trayTrim.parent = this.studioRoot;
    this.disposableMeshes.push(trayTrim);

    // Distant curved architectural laboratory alcove wall & subtle vertical ribs behind stage
    const archMat = new PBRMaterial('ws-lab-arch-mat', this.scene);
    archMat.albedoColor = Color3.FromHexString('#101728').toLinearSpace();
    archMat.metallic = 0.52;
    archMat.roughness = 0.48;
    this.disposableMats.push(archMat);

    const ribCount = 9;
    for (let i = 0; i < ribCount; i++) {
      const ang = -0.82 + (i / (ribCount - 1)) * 1.64;
      const dist = 19.5;
      const rx = Math.sin(ang) * dist;
      const rz = Math.cos(ang) * dist + 1.2;

      const rib = MeshBuilder.CreateBox(
        `ws-lab-rib-${i}`,
        { width: 1.15, height: 15, depth: 0.7 },
        this.scene
      );
      rib.position.set(rx, 6.6, rz);
      rib.rotation.y = ang;
      rib.material = archMat;
      rib.isPickable = false;
      rib.parent = this.studioRoot;
      this.disposableMeshes.push(rib);
    }

    // Faceted dark sapphire & turquoise crystal formations framing distant laboratory flanks
    const crystalSapphireMat = new PBRMaterial('ws-bg-crystal-sapphire', this.scene);
    crystalSapphireMat.albedoColor = Color3.FromHexString('#0B3B7A').toLinearSpace();
    crystalSapphireMat.emissiveColor = Color3.FromHexString('#07234D').toLinearSpace();
    crystalSapphireMat.metallic = 0.15;
    crystalSapphireMat.roughness = 0.14;
    crystalSapphireMat.alpha = 0.88;
    crystalSapphireMat.transparencyMode = Material.MATERIAL_ALPHABLEND;
    crystalSapphireMat.clearCoat.isEnabled = true;
    crystalSapphireMat.clearCoat.intensity = 0.9;
    this.disposableMats.push(crystalSapphireMat);

    const crystalTealMat = new PBRMaterial('ws-bg-crystal-teal', this.scene);
    crystalTealMat.albedoColor = Color3.FromHexString('#0A5266').toLinearSpace();
    crystalTealMat.emissiveColor = Color3.FromHexString('#052734').toLinearSpace();
    crystalTealMat.metallic = 0.15;
    crystalTealMat.roughness = 0.14;
    crystalTealMat.alpha = 0.86;
    crystalTealMat.transparencyMode = Material.MATERIAL_ALPHABLEND;
    crystalTealMat.clearCoat.isEnabled = true;
    crystalTealMat.clearCoat.intensity = 0.9;
    this.disposableMats.push(crystalTealMat);

    const crystalSpecs = [
      { x: -10.8, z: 9.2, h: 3.4, r: 0.72, rx: 0.12, rz: 0.22, mat: crystalSapphireMat },
      { x: -9.7, z: 10.1, h: 2.2, r: 0.52, rx: -0.08, rz: 0.34, mat: crystalTealMat },
      { x: -11.5, z: 10.3, h: 1.8, r: 0.45, rx: 0.16, rz: -0.18, mat: crystalSapphireMat },
      { x: 10.6, z: 9.4, h: 3.2, r: 0.68, rx: 0.1, rz: -0.24, mat: crystalTealMat },
      { x: 9.6, z: 10.3, h: 2.1, r: 0.5, rx: -0.12, rz: -0.32, mat: crystalSapphireMat },
      { x: 11.4, z: 10.5, h: 1.7, r: 0.44, rx: 0.14, rz: 0.16, mat: crystalTealMat },
      { x: -6.4, z: 13.8, h: 4.1, r: 0.78, rx: 0.08, rz: 0.14, mat: crystalSapphireMat },
      { x: 6.5, z: 13.6, h: 3.9, r: 0.75, rx: -0.06, rz: -0.16, mat: crystalTealMat },
    ];

    crystalSpecs.forEach((sp, idx) => {
      const shard = MeshBuilder.CreateCylinder(
        `ws-bg-crystal-${idx}`,
        { height: sp.h, diameterTop: 0.02, diameterBottom: sp.r * 2, tessellation: 6 },
        this.scene
      );
      shard.position.set(sp.x, sp.h * 0.42 - 0.34, sp.z);
      shard.rotation.set(sp.rx, idx * 0.65, sp.rz);
      shard.material = sp.mat;
      shard.isPickable = false;
      shard.parent = this.studioRoot;
      this.disposableMeshes.push(shard);
    });
  }

  private initSparks(): void {
    const sparkMat = new StandardMaterial('ws-spark-mat', this.scene);
    sparkMat.diffuseColor = new Color3(0.98, 0.88, 0.45);
    sparkMat.emissiveColor = new Color3(0.85, 0.72, 0.26);
    this.disposableMats.push(sparkMat);

    for (let i = 0; i < 32; i++) {
      const m = MeshBuilder.CreatePolyhedron(`ws-spark-${i}`, { type: 1, size: 0.075 }, this.scene);
      m.material = sparkMat;
      m.isVisible = false;
      m.isPickable = false;
      m.parent = this.fxRoot;
      this.disposableMeshes.push(m);
      this.sparks.push({ mesh: m, vx: 0, vy: 0, vz: 0, age: 0, maxAge: 0 });
    }
  }

  private initAmbientMotes(): void {
    const moteMat = new StandardMaterial('ws-mote-mat', this.scene);
    moteMat.diffuseColor = new Color3(0.45, 0.76, 1.0);
    moteMat.emissiveColor = new Color3(0.32, 0.62, 0.92);
    moteMat.alpha = 0.42;
    this.disposableMats.push(moteMat);

    for (let i = 0; i < 16; i++) {
      const m = MeshBuilder.CreateSphere(`ws-mote-${i}`, { diameter: 0.055, segments: 6 }, this.scene);
      const bx = ((i % 8) - 3.5) * 2.9;
      const by = 1.1 + (i % 5) * 1.25;
      const bz = 7.2 + (i % 4) * 2.2;
      m.position.set(bx, by, bz);
      m.material = moteMat;
      m.isPickable = false;
      m.parent = this.studioRoot;
      this.disposableMeshes.push(m);
      this.motes.push({
        mesh: m,
        baseX: bx,
        baseY: by,
        baseZ: bz,
        phase: i * 1.1,
        speed: 0.38 + (i % 3) * 0.12,
      });
    }
  }

  public setGraphicsQuality(quality: 'low' | 'medium' | 'high', shadowsEnabled: boolean): void {
    const useShadows = shadowsEnabled && quality !== 'low';
    this.keyLight.shadowEnabled = useShadows;
    this.shadowGen.useBlurExponentialShadowMap = quality === 'high' && useShadows;
  }

  private clearTubes(): void {
    this.activePour = null;
    this.pourStreamMesh.isVisible = false;
    this.splashRingMesh.isVisible = false;
    for (const rig of this.tubes) {
      this.shadowGen.removeShadowCaster(rig.root.getChildMeshes()[0] ?? rig.hitMesh);
      rig.coasterRing.dispose();
      rig.coasterMat.dispose();
      rig.riserMesh?.dispose();
      rig.root.dispose(false, true);
    }
    this.tubes = [];
  }

  public buildPuzzleTubes(tubesState: readonly TubeState[], aspectRatio: number, snapCamera = true): void {
    this.clearTubes();
    this.selectedIdx = null;
    this.hoveredIdx = null;
    this.hintPair = null;
    this.invalidShake = null;
    this.celebratingTimer = 0;

    const count = tubesState.length;
    const isPortrait = aspectRatio < 0.92;
    const maxPerRow = isPortrait ? 5 : 7;
    const rows = count > maxPerRow ? 2 : 1;
    const topRowCount = rows === 2 ? Math.ceil(count / 2) : count;
    const bottomRowCount = rows === 2 ? count - topRowCount : 0;

    const maxCols = Math.max(topRowCount, bottomRowCount);
    const xSpacing = isPortrait ? (maxCols >= 6 ? 1.44 : 1.54) : 1.72;
    const zSpacing = 2.45;

    for (let i = 0; i < count; i++) {
      let row = 0;
      let col = i;
      let colsInRow = topRowCount;
      if (rows === 2 && i >= bottomRowCount) {
        row = 1;
        col = i - bottomRowCount;
        colsInRow = topRowCount;
      } else if (rows === 2) {
        colsInRow = bottomRowCount;
      }

      const x = (col - (colsInRow - 1) * 0.5) * xSpacing;
      const z = rows === 2 ? (row === 0 ? -zSpacing * 0.5 : zSpacing * 0.5) : 0;
      const y = rows === 2 && row === 1 ? 0.54 : 0;

      const rig = this.createTubeRig(i, new Vector3(x, y, z));
      this.tubes.push(rig);
      this.applyTubeLiquids(rig, tubesState[i]);
    }

    this.updateCameraFraming(count, rows, maxCols, aspectRatio, false, snapCamera);
  }

  public updateCameraFraming(
    tubeCount: number,
    rows?: number,
    maxCols?: number,
    aspectRatio = 1.6,
    isStartShowcase = false,
    snapImmediate = false
  ): void {
    const safeAspect = Math.max(0.45, aspectRatio || 1.6);
    const isPortrait = safeAspect < 0.92;
    const computedRows = rows ?? (tubeCount > (isPortrait ? 5 : 7) ? 2 : 1);
    const cols = maxCols ?? (computedRows === 2 ? Math.ceil(tubeCount / 2) : tubeCount);

    const xSpacing = isPortrait ? (cols >= 6 ? 1.44 : 1.54) : 1.72;
    const spanWidth = Math.max(4.4, (cols - 1) * xSpacing + 2.8);
    const rackHeight = computedRows === 2 ? 4.35 : 3.72;

    const fov = isPortrait ? 0.7 : 0.58;
    const halfTanY = Math.tan(fov * 0.5);
    const halfTanX = halfTanY * safeAspect;

    const vertOccupancy = isStartShowcase ? 0.48 : computedRows === 2 ? 0.54 : 0.51;
    const horizOccupancy = isPortrait ? 0.85 : 0.8;

    const distV = rackHeight / (2 * vertOccupancy * halfTanY);
    const distH = spanWidth / (2 * horizOccupancy * halfTanX);
    const dist = Math.max(11.6, distV, distH) + (isStartShowcase ? 0.8 : 0);

    const lookY = isStartShowcase ? 1.65 : computedRows === 2 ? 1.9 : 1.74;
    const camY = lookY + dist * (computedRows === 2 ? 0.23 : 0.19);

    this.targetFov = fov;
    this.targetCamPos.set(0, camY, -dist);
    this.targetCamLook.set(0, lookY, 0);

    if (snapImmediate) {
      this.camPos.copyFrom(this.targetCamPos);
      this.camLook.copyFrom(this.targetCamLook);
    }
  }

  private createTubeRig(index: number, homePos: Vector3): TubeVisualRig {
    const root = new TransformNode(`ws-tube-root-${index}`, this.scene);
    root.parent = this.rackRoot;
    root.position.copyFrom(homePos);

    const coasterMat = new PBRMaterial(`ws-coaster-mat-${index}`, this.scene);
    coasterMat.albedoColor = Color3.FromHexString('#1E293B').toLinearSpace();
    coasterMat.metallic = 0.78;
    coasterMat.roughness = 0.28;
    coasterMat.emissiveColor = Color3.Black();

    const coasterRing = MeshBuilder.CreateTorus(
      `ws-coaster-ring-${index}`,
      { diameter: 1.24, thickness: 0.06, tessellation: 32 },
      this.scene
    );
    coasterRing.parent = this.rackRoot;
    coasterRing.position.set(homePos.x, homePos.y - 0.03, homePos.z);
    coasterRing.scaling.y = 0.55;
    coasterRing.material = coasterMat;
    coasterRing.isPickable = false;

    let riserMesh: Mesh | null = null;
    if (homePos.y > 0.1) {
      riserMesh = MeshBuilder.CreateCylinder(
        `ws-riser-${index}`,
        { height: homePos.y, diameter: 1.38, tessellation: 28 },
        this.scene
      );
      riserMesh.parent = this.rackRoot;
      riserMesh.position.set(homePos.x, homePos.y * 0.5 - 0.04, homePos.z);
      riserMesh.material = this.standBaseMat;
      riserMesh.isPickable = false;
      riserMesh.receiveShadows = true;
    }

    const tiltPivot = new TransformNode(`ws-tube-tilt-${index}`, this.scene);
    tiltPivot.parent = root;
    tiltPivot.position.set(0, POUR_PIVOT_Y, 0);

    const meshAnchor = new TransformNode(`ws-tube-body-${index}`, this.scene);
    meshAnchor.parent = tiltPivot;
    meshAnchor.position.set(0, -POUR_PIVOT_Y, 0);

    // Sculpted borosilicate flask with thick rounded base, gentle curved shoulders, bottleneck, and rolled rim
    const outerProfile = [
      new Vector3(0.001, 0.03, 0),
      new Vector3(0.24, 0.015, 0),
      new Vector3(0.43, 0.05, 0),
      new Vector3(0.535, 0.15, 0),
      new Vector3(OUTER_R, 0.31, 0),
      new Vector3(OUTER_R, 2.46, 0),
      new Vector3(0.54, 2.63, 0),
      new Vector3(0.48, 2.79, 0),
      new Vector3(0.415, 2.93, 0),
      new Vector3(0.39, 3.04, 0),
      new Vector3(0.39, 3.42, 0),
      new Vector3(0.44, 3.49, 0),
      new Vector3(0.45, 3.55, 0),
      new Vector3(0.41, 3.59, 0),
      new Vector3(0.35, 3.56, 0),
    ];
    const outerGlass = MeshBuilder.CreateLathe(
      `ws-glass-outer-${index}`,
      { shape: outerProfile, tessellation: 40, sideOrientation: Mesh.FRONTSIDE },
      this.scene
    );
    outerGlass.parent = meshAnchor;
    outerGlass.material = this.glassOuterMat;
    outerGlass.alphaIndex = 2;
    outerGlass.isPickable = false;
    this.shadowGen.addShadowCaster(outerGlass);

    // Inner glass wall showing authentic glass thickness along bottom and curved shoulder
    const innerProfile = [
      new Vector3(0.001, 0.25, 0),
      new Vector3(0.32, 0.26, 0),
      new Vector3(0.455, 0.31, 0),
      new Vector3(INNER_R, 0.4, 0),
      new Vector3(INNER_R, 2.44, 0),
      new Vector3(0.45, 2.66, 0),
      new Vector3(0.37, 2.86, 0),
      new Vector3(0.33, 3.04, 0),
      new Vector3(0.33, 3.46, 0),
    ];
    const innerGlass = MeshBuilder.CreateLathe(
      `ws-glass-inner-${index}`,
      { shape: innerProfile, tessellation: 32, sideOrientation: Mesh.DOUBLESIDE },
      this.scene
    );
    innerGlass.parent = meshAnchor;
    innerGlass.material = this.glassInnerMat;
    innerGlass.alphaIndex = 1;
    innerGlass.isPickable = false;

    const glassRim = MeshBuilder.CreateTorus(
      `ws-glass-rim-${index}`,
      { diameter: 0.82, thickness: 0.08, tessellation: 36 },
      this.scene
    );
    glassRim.parent = meshAnchor;
    glassRim.position.y = TUBE_RIM_Y;
    glassRim.material = this.glassCrystalRimMat;
    glassRim.alphaIndex = 3;
    glassRim.isPickable = false;

    const glassBase = MeshBuilder.CreateCylinder(
      `ws-glass-base-${index}`,
      { height: 0.16, diameterTop: INNER_R * 1.9, diameterBottom: OUTER_R * 1.5, tessellation: 32 },
      this.scene
    );
    glassBase.parent = meshAnchor;
    glassBase.position.y = 0.14;
    glassBase.material = this.glassCrystalRimMat;
    glassBase.alphaIndex = 3;
    glassBase.isPickable = false;

    // 4 Pre-allocated contoured 3D liquid segments fitting tightly inside lower chamber
    const layers: Mesh[] = [];
    for (let slot = 0; slot < TUBE_CAPACITY; slot++) {
      const half = UNIT_H * 0.5;
      const isBottomSlot = slot === 0;
      const segProfile = isBottomSlot
        ? [
            new Vector3(0.001, -half - 0.02, 0),
            new Vector3(0.34, -half, 0),
            new Vector3(LIQUID_R - 0.015, -half + 0.06, 0),
            new Vector3(LIQUID_R, -half + 0.13, 0),
            new Vector3(LIQUID_R, half - 0.025, 0),
            new Vector3(LIQUID_R - 0.015, half + 0.003, 0),
            new Vector3(0.001, half + 0.004, 0),
          ]
        : [
            new Vector3(0.001, -half - 0.004, 0),
            new Vector3(LIQUID_R - 0.015, -half - 0.002, 0),
            new Vector3(LIQUID_R, -half + 0.025, 0),
            new Vector3(LIQUID_R, half - 0.025, 0),
            new Vector3(LIQUID_R - 0.015, half + 0.003, 0),
            new Vector3(0.001, half + 0.004, 0),
          ];

      const layer = MeshBuilder.CreateLathe(
        `ws-liq-mesh-${index}-${slot}`,
        { shape: segProfile, tessellation: 32, sideOrientation: Mesh.FRONTSIDE },
        this.scene
      );
      layer.parent = meshAnchor;
      layer.position.y = LIQUID_BASE_Y + slot * UNIT_H + UNIT_H * 0.5;
      layer.isVisible = false;
      layer.isPickable = false;
      layers.push(layer);
    }

    const meniscus = MeshBuilder.CreateSphere(
      `ws-liq-meniscus-${index}`,
      { diameter: (LIQUID_R - 0.01) * 2, segments: 24, slice: 0.5 },
      this.scene
    );
    meniscus.parent = meshAnchor;
    meniscus.scaling.y = 0.16;
    meniscus.isVisible = false;
    meniscus.isPickable = false;

    const capMat = new PBRMaterial(`ws-cap-mat-${index}`, this.scene);
    capMat.albedoColor = Color3.FromHexString('#D4AF37').toLinearSpace();
    capMat.metallic = 0.9;
    capMat.roughness = 0.18;
    capMat.clearCoat.isEnabled = true;
    this.disposableMats.push(capMat);

    const capMesh = MeshBuilder.CreateCylinder(
      `ws-cap-${index}`,
      { height: 0.34, diameterTop: 0.56, diameterBottom: 0.7, tessellation: 24 },
      this.scene
    );
    capMesh.parent = meshAnchor;
    capMesh.position.y = TUBE_RIM_Y + 0.15;
    capMesh.material = capMat;
    capMesh.isVisible = false;
    capMesh.isPickable = false;

    const hitMesh = MeshBuilder.CreateCylinder(
      `ws-hit-${index}`,
      { height: 4.0, diameter: 1.44, tessellation: 12 },
      this.scene
    );
    hitMesh.parent = meshAnchor;
    hitMesh.position.y = 1.9;
    hitMesh.visibility = 0;
    hitMesh.isPickable = true;
    hitMesh.metadata = { tubeIndex: index };

    return {
      index,
      root,
      tiltPivot,
      meshAnchor,
      homePos: homePos.clone(),
      coasterRing,
      coasterMat,
      riserMesh,
      hitMesh,
      capMesh,
      layers,
      meniscus,
      currentLift: 0,
      settleTimer: 0,
      celebratePhase: 0,
    };
  }

  public getTubeCount(): number {
    return this.tubes.length;
  }

  public syncAllTubes(tubesState: readonly TubeState[]): void {
    for (let i = 0; i < this.tubes.length && i < tubesState.length; i++) {
      this.applyTubeLiquids(this.tubes[i], tubesState[i]);
    }
  }

  private applyTubeLiquids(
    rig: TubeVisualRig,
    colors: readonly LiquidColorId[],
    overrideTopFill?: { slot: number; frac: number },
    gravityTiltRad = 0
  ): void {
    const count = colors.length;
    for (let s = 0; s < TUBE_CAPACITY; s++) {
      const mesh = rig.layers[s];
      if (s < count) {
        mesh.material = this.liquidMats.get(colors[s])!;
        mesh.isVisible = true;
        const frac = overrideTopFill && overrideTopFill.slot === s ? Math.max(0.02, overrideTopFill.frac) : 1;
        mesh.scaling.y = frac;
        mesh.position.y = LIQUID_BASE_Y + s * UNIT_H + UNIT_H * frac * 0.5;
      } else {
        mesh.isVisible = false;
        mesh.scaling.y = 1;
      }
    }

    if (count > 0) {
      const topSlot = count - 1;
      const topFrac = overrideTopFill && overrideTopFill.slot === topSlot ? Math.max(0.02, overrideTopFill.frac) : 1;
      rig.meniscus.material = this.liquidMats.get(colors[topSlot])!;
      rig.meniscus.position.y = LIQUID_BASE_Y + topSlot * UNIT_H + UNIT_H * topFrac;
      rig.meniscus.position.x = -Math.sin(gravityTiltRad) * 0.03;
      rig.meniscus.rotation.z = -gravityTiltRad * 0.6;
      rig.meniscus.scaling.x = 1 + Math.abs(Math.sin(gravityTiltRad)) * 0.04;
      rig.meniscus.isVisible = true;
    } else {
      rig.meniscus.isVisible = false;
      rig.meniscus.position.x = 0;
      rig.meniscus.scaling.x = 1;
    }

    const isComplete =
      count === TUBE_CAPACITY &&
      colors[0] === colors[1] &&
      colors[1] === colors[2] &&
      colors[2] === colors[3];
    rig.capMesh.isVisible = isComplete && (!this.activePour || this.activePour.toIdx !== rig.index);
  }

  public setInteractionState(
    selectedIdx: number | null,
    hoveredIdx: number | null,
    hintPair: { from: number; to: number } | null
  ): void {
    this.selectedIdx = selectedIdx;
    this.hoveredIdx = hoveredIdx;
    this.hintPair = hintPair;
  }

  public triggerInvalidShake(tubeIdx: number): void {
    this.invalidShake = { idx: tubeIdx, timer: 0.34 };
  }

  public triggerPourAnimation(params: {
    fromIdx: number;
    toIdx: number;
    srcOldTubes: LiquidColorId[];
    srcNewTubes: LiquidColorId[];
    destOldTubes: LiquidColorId[];
    destNewTubes: LiquidColorId[];
    color: LiquidColorId;
    amount: number;
    completedDest: boolean;
    onComplete: () => void;
  }): void {
    const src = this.tubes[params.fromIdx];
    const dest = this.tubes[params.toIdx];
    if (!src || !dest) {
      params.onComplete();
      return;
    }

    const side: -1 | 1 = src.homePos.x <= dest.homePos.x ? -1 : 1;
    this.activePour = {
      ...params,
      elapsed: 0,
      duration: 0.88 + params.amount * 0.08,
      side,
    };
  }

  private spawnSparksAt(pos: Vector3, colorHex: string, count = 12): void {
    const mat = this.sparks[0]?.mesh.material as StandardMaterial | undefined;
    if (mat) {
      const c = Color3.FromHexString(colorHex);
      mat.diffuseColor = c;
      mat.emissiveColor = c.scale(0.8);
    }

    for (let i = 0; i < count; i++) {
      const p = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      p.mesh.position.set(pos.x + Math.cos(angle) * 0.3, pos.y + 3.5, pos.z + Math.sin(angle) * 0.3);
      p.mesh.scaling.setAll(1);
      p.mesh.isVisible = true;
      p.vx = Math.cos(angle) * (1.2 + Math.random() * 1.4);
      p.vy = 1.4 + Math.random() * 1.8;
      p.vz = Math.sin(angle) * (1.2 + Math.random() * 1.4);
      p.age = 0;
      p.maxAge = 0.48 + Math.random() * 0.2;
    }
  }

  public celebrateVictory(): void {
    this.celebratingTimer = 2.4;
    for (let i = 0; i < this.tubes.length; i++) {
      const rig = this.tubes[i];
      rig.celebratePhase = i * 0.35;
      if (rig.capMesh.isVisible) {
        this.spawnSparksAt(rig.homePos, '#D4AF37', 8);
      }
    }
  }

  public update(dt: number, elapsedSec: number, aspectRatio: number, isStartShowcase: boolean): void {
    if (this.disposed) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    for (const mote of this.motes) {
      mote.mesh.position.y = mote.baseY + Math.sin(elapsedSec * mote.speed + mote.phase) * 0.28;
      mote.mesh.position.x = mote.baseX + Math.cos(elapsedSec * 0.32 + mote.phase) * 0.18;
    }

    for (const sp of this.sparks) {
      if (!sp.mesh.isVisible) continue;
      sp.age += safeDt;
      if (sp.age >= sp.maxAge) {
        sp.mesh.isVisible = false;
        continue;
      }
      sp.vy -= 9.0 * safeDt;
      sp.mesh.position.x += sp.vx * safeDt;
      sp.mesh.position.y += sp.vy * safeDt;
      sp.mesh.position.z += sp.vz * safeDt;
      sp.mesh.rotation.y += safeDt * 4.5;
      sp.mesh.scaling.setAll(Math.max(0.05, 1 - sp.age / sp.maxAge));
    }

    if (this.invalidShake) {
      this.invalidShake.timer = Math.max(0, this.invalidShake.timer - safeDt);
      if (this.invalidShake.timer === 0) this.invalidShake = null;
    }

    if (this.celebratingTimer > 0) {
      this.celebratingTimer = Math.max(0, this.celebratingTimer - safeDt);
    }

    let pourHandledSrc = -1;
    let pourHandledDest = -1;

    if (this.activePour) {
      const p = this.activePour;
      pourHandledSrc = p.fromIdx;
      pourHandledDest = p.toIdx;
      p.elapsed += safeDt;
      const frac = Math.min(1, p.elapsed / p.duration);

      const srcRig = this.tubes[p.fromIdx];
      const destRig = this.tubes[p.toIdx];

      const tiltMax = -p.side * 1.15;
      const pourSpotX = destRig.homePos.x + p.side * 0.78;
      const pourSpotY = destRig.homePos.y + 1.54;
      const pourSpotZ = destRig.homePos.z;

      if (frac < 0.24) {
        const k = easeInOutQuad(frac / 0.24);
        const arcLift = Math.sin(k * Math.PI) * 0.42;
        srcRig.root.position.set(
          srcRig.homePos.x + (pourSpotX - srcRig.homePos.x) * k,
          srcRig.homePos.y + srcRig.currentLift * (1 - k) + (pourSpotY - srcRig.homePos.y) * k + arcLift,
          srcRig.homePos.z + (pourSpotZ - srcRig.homePos.z) * k
        );
        const curTilt = tiltMax * k;
        srcRig.tiltPivot.rotation.z = curTilt;
        this.applyTubeLiquids(srcRig, p.srcOldTubes, undefined, curTilt);
        this.pourStreamMesh.isVisible = false;
        this.splashRingMesh.isVisible = false;
      } else if (frac < 0.78) {
        const pourFrac = easeInOutQuad((frac - 0.24) / 0.54);
        srcRig.root.position.set(pourSpotX, pourSpotY, pourSpotZ);
        const curTilt = tiltMax * (0.93 + 0.1 * pourFrac);
        srcRig.tiltPivot.rotation.z = curTilt;

        const remainingFloat = p.srcOldTubes.length - p.amount * pourFrac;
        const visibleCount = Math.max(p.srcNewTubes.length, Math.ceil(remainingFloat));
        const topSlot = visibleCount - 1;
        const topFrac = topSlot >= 0 ? Math.max(0.02, remainingFloat - topSlot) : 0;
        this.applyTubeLiquids(
          srcRig,
          p.srcOldTubes.slice(0, visibleCount),
          topSlot >= 0 ? { slot: topSlot, frac: Math.min(1, topFrac) } : undefined,
          curTilt
        );

        const destFloat = p.destOldTubes.length + p.amount * pourFrac;
        const destVisCount = Math.min(TUBE_CAPACITY, Math.ceil(destFloat));
        const destTopSlot = destVisCount - 1;
        const destTopFrac = destTopSlot >= 0 ? Math.max(0.04, destFloat - destTopSlot) : 0;
        this.applyTubeLiquids(
          destRig,
          p.destNewTubes.slice(0, destVisCount),
          destTopSlot >= 0 ? { slot: destTopSlot, frac: Math.min(1, destTopFrac) } : undefined,
          0
        );

        srcRig.tiltPivot.computeWorldMatrix(true);
        const lipWorld = Vector3.TransformCoordinates(
          new Vector3(-p.side * 0.36, TUBE_RIM_Y - POUR_PIVOT_Y, 0),
          srcRig.tiltPivot.getWorldMatrix()
        );
        const destSurfaceY = destRig.homePos.y + LIQUID_BASE_Y + destFloat * UNIT_H;
        const streamTarget = new Vector3(destRig.homePos.x, destSurfaceY, destRig.homePos.z);

        const linearCol = this.liquidHexLinear.get(p.color) ?? new Color3(0.1, 0.5, 0.8);
        this.pourStreamMat.albedoColor = linearCol;
        this.pourStreamMat.emissiveColor = linearCol.scale(0.16);

        const streamEnvelope = Math.sin(Math.min(1, pourFrac) * Math.PI);
        const thickness = 0.026 + streamEnvelope * 0.042;
        const curvePath = this.computeStreamCurve(lipWorld, streamTarget, pourFrac);
        MeshBuilder.CreateTube(
          'ws-pour-stream',
          {
            path: curvePath,
            radius: thickness,
            tessellation: 14,
            updatable: true,
            instance: this.pourStreamMesh,
          },
          this.scene
        );
        this.pourStreamMesh.isVisible = true;

        this.splashRingMat.diffuseColor = linearCol;
        this.splashRingMat.emissiveColor = linearCol.scale(0.45);
        this.splashRingMesh.position.set(destRig.homePos.x, destSurfaceY + 0.015, destRig.homePos.z);
        const rippleScale = 0.4 + ((pourFrac * 3.0) % 1) * 0.52;
        this.splashRingMesh.scaling.set(rippleScale, 0.3, rippleScale);
        this.splashRingMesh.isVisible = true;
      } else {
        const k = easeInOutQuad((frac - 0.78) / 0.22);
        this.pourStreamMesh.isVisible = false;
        this.splashRingMesh.isVisible = false;
        this.applyTubeLiquids(srcRig, p.srcNewTubes, undefined, tiltMax * (1 - k));
        this.applyTubeLiquids(destRig, p.destNewTubes, undefined, 0);
        srcRig.root.position.set(
          pourSpotX + (srcRig.homePos.x - pourSpotX) * k,
          pourSpotY + (srcRig.homePos.y - pourSpotY) * k,
          pourSpotZ + (srcRig.homePos.z - pourSpotZ) * k
        );
        srcRig.tiltPivot.rotation.z = tiltMax * (1 - k);
      }

      if (frac >= 1) {
        srcRig.root.position.copyFrom(srcRig.homePos);
        srcRig.tiltPivot.rotation.z = 0;
        srcRig.currentLift = 0;
        destRig.settleTimer = 0.45;
        this.applyTubeLiquids(srcRig, p.srcNewTubes);
        this.applyTubeLiquids(destRig, p.destNewTubes);
        this.pourStreamMesh.isVisible = false;
        this.splashRingMesh.isVisible = false;
        if (p.completedDest) {
          const col = LIQUID_COLORS.find((c) => c.id === p.color);
          this.spawnSparksAt(destRig.homePos, col?.hex ?? '#D4AF37', 12);
        }
        const cb = p.onComplete;
        this.activePour = null;
        cb();
      }
    }

    for (const rig of this.tubes) {
      if (rig.settleTimer > 0) {
        rig.settleTimer = Math.max(0, rig.settleTimer - safeDt);
      }

      if (rig.index !== pourHandledSrc) {
        const isSel = !isStartShowcase && this.selectedIdx === rig.index;
        const isHov = !isStartShowcase && !isSel && this.hoveredIdx === rig.index;
        const celebrateHop =
          this.celebratingTimer > 0 && rig.capMesh.isVisible
            ? Math.max(0, Math.sin(elapsedSec * 6.4 - rig.celebratePhase)) * 0.2
            : 0;
        const targetLift = isSel
          ? 0.56
          : isHov
            ? 0.12
            : isStartShowcase
              ? Math.sin(elapsedSec * 1.3 + rig.index * 0.7) * 0.1
              : celebrateHop;

        rig.currentLift += (targetLift - rig.currentLift) * Math.min(1, safeDt * 13);

        const shakeX =
          this.invalidShake && this.invalidShake.idx === rig.index
            ? Math.sin(this.invalidShake.timer * 44) * 0.1 * (this.invalidShake.timer / 0.34)
            : 0;
        rig.root.position.set(rig.homePos.x + shakeX, rig.homePos.y + rig.currentLift, rig.homePos.z);
        rig.tiltPivot.rotation.z += (0 - rig.tiltPivot.rotation.z) * Math.min(1, safeDt * 13);

        if (rig.meniscus.isVisible) {
          const settleAmp = rig.settleTimer > 0 ? (rig.settleTimer / 0.45) * 0.07 : 0;
          const wave = Math.sin(elapsedSec * (rig.settleTimer > 0 ? 12 : 2.1) + rig.index) * (0.012 + settleAmp);
          rig.meniscus.scaling.y = 0.16 + wave;
          rig.meniscus.rotation.z = wave * 0.38;
        }
      }

      if (rig.index !== pourHandledDest) {
        const isSel = this.selectedIdx === rig.index;
        const isHov = this.hoveredIdx === rig.index;
        const isHintFrom = this.hintPair?.from === rig.index;
        const isHintTo = this.hintPair?.to === rig.index;
        const isComplete = rig.capMesh.isVisible;

        if (isHintFrom) {
          const p = 0.65 + Math.sin(elapsedSec * 6) * 0.25;
          rig.coasterMat.albedoColor = Color3.FromHexString('#D97706').toLinearSpace();
          rig.coasterMat.emissiveColor = new Color3(0.42 * p, 0.28 * p, 0.05 * p);
        } else if (isHintTo) {
          const p = 0.65 + Math.sin(elapsedSec * 6 + 1.4) * 0.25;
          rig.coasterMat.albedoColor = Color3.FromHexString('#008B62').toLinearSpace();
          rig.coasterMat.emissiveColor = new Color3(0.05 * p, 0.42 * p, 0.28 * p);
        } else if (isSel) {
          rig.coasterMat.albedoColor = Color3.FromHexString('#38BDF8').toLinearSpace();
          rig.coasterMat.emissiveColor = new Color3(0.1, 0.28, 0.46);
        } else if (isComplete) {
          rig.coasterMat.albedoColor = Color3.FromHexString('#D4AF37').toLinearSpace();
          rig.coasterMat.emissiveColor = new Color3(0.18, 0.14, 0.04);
        } else if (isHov) {
          rig.coasterMat.albedoColor = Color3.FromHexString('#38BDF8').toLinearSpace();
          rig.coasterMat.emissiveColor = new Color3(0.04, 0.12, 0.22);
        } else {
          rig.coasterMat.albedoColor = Color3.FromHexString('#1E293B').toLinearSpace();
          rig.coasterMat.emissiveColor = Color3.Black();
        }
      }
    }

    const cam = this.scene.activeCamera;
    if (cam) {
      const blend = easeOutCubic(Math.min(1, safeDt * 6.5));
      if (isStartShowcase) {
        const orbitX = Math.sin(elapsedSec * 0.24) * 0.9;
        Vector3.LerpToRef(
          this.camPos,
          new Vector3(orbitX, this.targetCamPos.y, this.targetCamPos.z),
          blend,
          this.camPos
        );
      } else {
        Vector3.LerpToRef(this.camPos, this.targetCamPos, blend, this.camPos);
      }
      Vector3.LerpToRef(this.camLook, this.targetCamLook, blend, this.camLook);
      cam.position.copyFrom(this.camPos);
      if ('setTarget' in cam && typeof (cam as { setTarget: (v: Vector3) => void }).setTarget === 'function') {
        (cam as { setTarget: (v: Vector3) => void }).setTarget(this.camLook);
      }
      cam.fov += (this.targetFov - cam.fov) * Math.min(1, safeDt * 8);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearTubes();
    this.disposableMeshes.forEach((m) => m.dispose());
    this.disposableMats.forEach((m) => m.dispose());
    this.disposableTex.forEach((t) => t.dispose());
    this.envCube?.dispose();
    this.envCube = null;
    this.disposableMeshes = [];
    this.disposableMats = [];
    this.disposableTex = [];
    this.studioRoot.dispose();
    this.rackRoot.dispose();
    this.fxRoot.dispose();
  }
}
