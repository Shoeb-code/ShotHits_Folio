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
import { TUBE_CAPACITY } from '../engine/WaterSortPuzzle.js';
import { LIQUID_COLORS, type LiquidColorId, type TubeState } from '../types.js';

const OUTER_R = 0.56;
const INNER_R = 0.49;
const LIQUID_R = 0.45;
const UNIT_H = 0.66;
const LIQUID_BASE_Y = 0.24;
const POUR_PIVOT_Y = 2.65;
const TUBE_RIM_Y = 3.55;

interface TubeVisualRig {
  index: number;
  root: TransformNode;
  tiltPivot: TransformNode;
  homePos: Vector3;
  standRing: Mesh;
  standRingMat: StandardMaterial;
  riserMesh: Mesh | null;
  hitMesh: Mesh;
  capMesh: Mesh;
  layers: Mesh[];
  meniscus: Mesh;
  currentLift: number;
  hintPulse: number;
  completedAnim: number;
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

function easeOutCubic(t: number): number {
  const k = 1 - Math.max(0, Math.min(1, t));
  return 1 - k * k * k;
}

function easeInOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

export class WaterSortScene {
  private hemiLight: HemisphericLight;
  private keyLight: DirectionalLight;
  private rimLight: DirectionalLight;
  private frontHighlightLight: PointLight;
  private shadowGen: ShadowGenerator;

  private studioRoot: TransformNode;
  private rackRoot: TransformNode;
  private fxRoot: TransformNode;

  private glassMat: PBRMaterial;
  private innerGlassMat: PBRMaterial;
  private standBaseMat: PBRMaterial;
  private liquidMats = new Map<LiquidColorId, PBRMaterial>();
  private pourStreamMesh: Mesh;
  private pourStreamMat: PBRMaterial;

  private tubes: TubeVisualRig[] = [];
  private activePour: PourAnimation | null = null;
  private selectedIdx: number | null = null;
  private hoveredIdx: number | null = null;
  private hintPair: { from: number; to: number } | null = null;
  private invalidShake: { idx: number; timer: number } | null = null;

  private camPos = new Vector3(0, 6.2, -14.5);
  private camLook = new Vector3(0, 1.85, 0);
  private targetCamPos = new Vector3(0, 6.2, -14.5);
  private targetCamLook = new Vector3(0, 1.85, 0);
  private targetFov = 0.72;

  private sparks: SparkParticle[] = [];
  private sparkCursor = 0;
  private disposableMeshes: Mesh[] = [];
  private disposableMats: Array<PBRMaterial | StandardMaterial> = [];
  private disposableTex: DynamicTexture[] = [];
  private disposed = false;

  constructor(private scene: Scene, shadowsEnabled = true) {
    this.studioRoot = new TransformNode('ws-studio-root', scene);
    this.rackRoot = new TransformNode('ws-rack-root', scene);
    this.fxRoot = new TransformNode('ws-fx-root', scene);

    this.scene.clearColor = new Color4(0.04, 0.06, 0.12, 1);

    this.hemiLight = new HemisphericLight('ws-hemi', new Vector3(0, 1, -0.2), scene);
    this.hemiLight.intensity = 0.92;
    this.hemiLight.diffuse = new Color3(0.92, 0.96, 1.0);
    this.hemiLight.groundColor = new Color3(0.08, 0.11, 0.18);

    this.keyLight = new DirectionalLight('ws-key', new Vector3(-0.32, -0.82, 0.48), scene);
    this.keyLight.position = new Vector3(9, 18, -11);
    this.keyLight.diffuse = new Color3(1.0, 0.97, 0.93);
    this.keyLight.intensity = 2.0;

    this.rimLight = new DirectionalLight('ws-rim', new Vector3(0.35, -0.4, -0.85), scene);
    this.rimLight.position = new Vector3(-8, 10, 14);
    this.rimLight.diffuse = new Color3(0.65, 0.85, 1.0);
    this.rimLight.intensity = 1.25;

    this.frontHighlightLight = new PointLight('ws-spec-highlight', new Vector3(-4, 7, -9), scene);
    this.frontHighlightLight.intensity = 1.1;
    this.frontHighlightLight.range = 40;

    this.shadowGen = new ShadowGenerator(shadowsEnabled ? 1024 : 512, this.keyLight);
    this.shadowGen.useBlurExponentialShadowMap = shadowsEnabled;
    this.shadowGen.blurKernel = 10;

    // Realistic PBR transparent borosilicate glass materials
    this.glassMat = new PBRMaterial('ws-glass-outer', scene);
    this.glassMat.albedoColor = new Color3(0.84, 0.93, 1.0);
    this.glassMat.metallic = 0.06;
    this.glassMat.roughness = 0.05;
    this.glassMat.alpha = 0.25;
    this.glassMat.transparencyMode = Material.MATERIAL_ALPHABLEND;
    this.glassMat.separateCullingPass = true;
    this.glassMat.backFaceCulling = true;
    this.glassMat.clearCoat.isEnabled = true;
    this.glassMat.clearCoat.intensity = 1.0;
    this.glassMat.clearCoat.roughness = 0.04;
    this.glassMat.emissiveColor = new Color3(0.05, 0.09, 0.14);
    this.disposableMats.push(this.glassMat);

    this.innerGlassMat = new PBRMaterial('ws-glass-inner', scene);
    this.innerGlassMat.albedoColor = new Color3(0.75, 0.88, 1.0);
    this.innerGlassMat.metallic = 0.04;
    this.innerGlassMat.roughness = 0.08;
    this.innerGlassMat.alpha = 0.12;
    this.innerGlassMat.transparencyMode = Material.MATERIAL_ALPHABLEND;
    this.innerGlassMat.backFaceCulling = false;
    this.disposableMats.push(this.innerGlassMat);

    this.standBaseMat = new PBRMaterial('ws-stand-mat', scene);
    this.standBaseMat.albedoColor = new Color3(0.11, 0.15, 0.24);
    this.standBaseMat.metallic = 0.72;
    this.standBaseMat.roughness = 0.28;
    this.disposableMats.push(this.standBaseMat);

    // Pre-build 12 reusable glossy liquid PBR materials
    for (const c of LIQUID_COLORS) {
      const m = new PBRMaterial(`ws-liq-${c.id}`, scene);
      const col = new Color3(c.rgb[0], c.rgb[1], c.rgb[2]);
      m.albedoColor = col;
      m.emissiveColor = col.scale(0.18);
      m.metallic = 0.03;
      m.roughness = 0.12;
      m.clearCoat.isEnabled = true;
      m.clearCoat.intensity = 0.85;
      m.clearCoat.roughness = 0.06;
      this.liquidMats.set(c.id, m);
      this.disposableMats.push(m);
    }

    // Reusable procedural liquid stream cylinder mesh for pouring animation
    this.pourStreamMat = new PBRMaterial('ws-stream-mat', scene);
    this.pourStreamMat.metallic = 0.02;
    this.pourStreamMat.roughness = 0.1;
    this.pourStreamMat.clearCoat.isEnabled = true;
    this.pourStreamMat.clearCoat.intensity = 0.9;
    this.disposableMats.push(this.pourStreamMat);

    this.pourStreamMesh = MeshBuilder.CreateCylinder(
      'ws-pour-stream',
      { diameter: 0.16, height: 1, tessellation: 14 },
      scene
    );
    this.pourStreamMesh.material = this.pourStreamMat;
    this.pourStreamMesh.isVisible = false;
    this.pourStreamMesh.isPickable = false;
    this.pourStreamMesh.parent = this.fxRoot;
    this.disposableMeshes.push(this.pourStreamMesh);

    this.buildStudioEnvironment();
    this.initSparks();
  }

  private buildStudioEnvironment(): void {
    // Soft studio horizon gradient backdrop
    const bgTex = new DynamicTexture('ws-studio-bg-tex', { width: 64, height: 256 }, this.scene, false);
    const ctx = bgTex.getContext() as unknown as CanvasRenderingContext2D;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#070B16');
    grad.addColorStop(0.55, '#0F1B33');
    grad.addColorStop(1, '#09101E');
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

    const dome = MeshBuilder.CreateSphere('ws-studio-dome', { diameter: 96, segments: 18 }, this.scene);
    dome.material = bgMat;
    dome.isPickable = false;
    dome.parent = this.studioRoot;
    this.disposableMeshes.push(dome);

    // Polished slate laboratory workbench top
    const benchMat = new PBRMaterial('ws-bench-mat', this.scene);
    benchMat.albedoColor = new Color3(0.07, 0.1, 0.17);
    benchMat.metallic = 0.45;
    benchMat.roughness = 0.34;
    benchMat.clearCoat.isEnabled = true;
    benchMat.clearCoat.intensity = 0.35;
    this.disposableMats.push(benchMat);

    const bench = MeshBuilder.CreateBox('ws-bench-top', { width: 34, height: 0.7, depth: 18 }, this.scene);
    bench.position.set(0, -0.45, 0.8);
    bench.material = benchMat;
    bench.receiveShadows = true;
    bench.isPickable = false;
    bench.parent = this.studioRoot;
    this.disposableMeshes.push(bench);

    // Architectural trim inlay strip along bench front edge
    const trimMat = new StandardMaterial('ws-bench-trim', this.scene);
    trimMat.diffuseColor = new Color3(0.22, 0.75, 0.96);
    trimMat.emissiveColor = new Color3(0.12, 0.48, 0.72);
    this.disposableMats.push(trimMat);

    const trim = MeshBuilder.CreateBox('ws-bench-strip', { width: 22, height: 0.06, depth: 0.08 }, this.scene);
    trim.position.set(0, -0.1, -3.9);
    trim.material = trimMat;
    trim.isPickable = false;
    trim.parent = this.studioRoot;
    this.disposableMeshes.push(trim);
  }

  private initSparks(): void {
    const sparkMat = new StandardMaterial('ws-spark-mat', this.scene);
    sparkMat.diffuseColor = new Color3(1, 0.88, 0.35);
    sparkMat.emissiveColor = new Color3(1, 0.78, 0.25);
    this.disposableMats.push(sparkMat);

    for (let i = 0; i < 28; i++) {
      const m = MeshBuilder.CreatePolyhedron(`ws-spark-${i}`, { type: 1, size: 0.09 }, this.scene);
      m.material = sparkMat;
      m.isVisible = false;
      m.isPickable = false;
      m.parent = this.fxRoot;
      this.disposableMeshes.push(m);
      this.sparks.push({ mesh: m, vx: 0, vy: 0, vz: 0, age: 0, maxAge: 0 });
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
    for (const rig of this.tubes) {
      this.shadowGen.removeShadowCaster(rig.root.getChildMeshes()[0] ?? rig.hitMesh);
      rig.standRing.dispose();
      rig.standRingMat.dispose();
      rig.riserMesh?.dispose();
      rig.root.dispose(false, true);
    }
    this.tubes = [];
  }

  /**
   * Builds responsive single-row or 2-row 3D glass tubes for the given puzzle state.
   */
  public buildPuzzleTubes(tubesState: readonly TubeState[], aspectRatio: number): void {
    this.clearTubes();
    this.selectedIdx = null;
    this.hoveredIdx = null;
    this.hintPair = null;
    this.invalidShake = null;

    const count = tubesState.length;
    const isPortrait = aspectRatio < 0.92;
    const maxPerRow = isPortrait ? 5 : 7;
    const rows = count > maxPerRow ? 2 : 1;
    const topRowCount = rows === 2 ? Math.ceil(count / 2) : count;
    const bottomRowCount = rows === 2 ? count - topRowCount : 0;

    const xSpacing = isPortrait ? 1.56 : 1.72;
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
      const y = rows === 2 && row === 1 ? 0.52 : 0;

      const rig = this.createTubeRig(i, new Vector3(x, y, z));
      this.tubes.push(rig);
      this.applyTubeLiquids(rig, tubesState[i]);
    }

    this.updateCameraFraming(count, rows, Math.max(topRowCount, bottomRowCount), aspectRatio, false);
  }

  public updateCameraFraming(
    tubeCount: number,
    rows?: number,
    maxCols?: number,
    aspectRatio = 1.6,
    isStartShowcase = false
  ): void {
    const isPortrait = aspectRatio < 0.92;
    const computedRows = rows ?? (tubeCount > (isPortrait ? 5 : 7) ? 2 : 1);
    const cols = maxCols ?? (computedRows === 2 ? Math.ceil(tubeCount / 2) : tubeCount);
    const spanWidth = cols * (isPortrait ? 1.6 : 1.75);

    if (isStartShowcase) {
      this.targetFov = isPortrait ? 0.88 : 0.7;
      this.targetCamPos.set(0, 4.4, isPortrait ? -12.8 : -10.4);
      this.targetCamLook.set(0, 1.9, 0);
      return;
    }

    const distFactor = isPortrait ? 1.48 : 1.02;
    const dist = Math.max(9.6, spanWidth * distFactor + (computedRows === 2 ? 2.4 : 0));
    this.targetFov = isPortrait ? 0.9 : 0.72;
    this.targetCamPos.set(0, computedRows === 2 ? 6.9 : 5.4, -dist);
    this.targetCamLook.set(0, computedRows === 2 ? 1.85 : 1.75, 0);
  }

  private createTubeRig(index: number, homePos: Vector3): TubeVisualRig {
    const root = new TransformNode(`ws-tube-root-${index}`, this.scene);
    root.parent = this.rackRoot;
    root.position.copyFrom(homePos);

    // Pedestal ring & elevated back-row riser remain stationary on bench
    const standRingMat = new StandardMaterial(`ws-stand-ring-mat-${index}`, this.scene);
    standRingMat.diffuseColor = new Color3(0.28, 0.42, 0.62);
    standRingMat.emissiveColor = new Color3(0.08, 0.14, 0.25);

    const standRing = MeshBuilder.CreateTorus(
      `ws-stand-ring-${index}`,
      { diameter: 1.24, thickness: 0.08, tessellation: 26 },
      this.scene
    );
    standRing.parent = this.rackRoot;
    standRing.position.set(homePos.x, homePos.y - 0.06, homePos.z);
    standRing.material = standRingMat;
    standRing.isPickable = false;

    let riserMesh: Mesh | null = null;
    if (homePos.y > 0.1) {
      riserMesh = MeshBuilder.CreateCylinder(
        `ws-riser-${index}`,
        { height: homePos.y, diameter: 1.38, tessellation: 22 },
        this.scene
      );
      riserMesh.parent = this.rackRoot;
      riserMesh.position.set(homePos.x, homePos.y * 0.5 - 0.08, homePos.z);
      riserMesh.material = this.standBaseMat;
      riserMesh.isPickable = false;
      riserMesh.receiveShadows = true;
    }

    // Neck tilt pivot ensures pouring leans smoothly without swinging base wildly offscreen
    const tiltPivot = new TransformNode(`ws-tube-tilt-${index}`, this.scene);
    tiltPivot.parent = root;
    tiltPivot.position.set(0, POUR_PIVOT_Y, 0);

    const meshAnchor = new TransformNode(`ws-tube-body-${index}`, this.scene);
    meshAnchor.parent = tiltPivot;
    meshAnchor.position.set(0, -POUR_PIVOT_Y, 0);

    // Outer glass cylinder + rounded glass hemisphere bottom + flared mouth rim
    const glassBody = MeshBuilder.CreateCylinder(
      `ws-glass-body-${index}`,
      { height: TUBE_RIM_Y - OUTER_R, diameter: OUTER_R * 2, tessellation: 28, cap: Mesh.NO_CAP },
      this.scene
    );
    glassBody.parent = meshAnchor;
    glassBody.position.y = OUTER_R + (TUBE_RIM_Y - OUTER_R) * 0.5;
    glassBody.material = this.glassMat;
    glassBody.isPickable = false;
    this.shadowGen.addShadowCaster(glassBody);

    const glassBottom = MeshBuilder.CreateSphere(
      `ws-glass-bot-${index}`,
      { diameter: OUTER_R * 2, segments: 20, slice: 0.5 },
      this.scene
    );
    glassBottom.parent = meshAnchor;
    glassBottom.position.y = OUTER_R;
    glassBottom.rotation.x = Math.PI;
    glassBottom.material = this.glassMat;
    glassBottom.isPickable = false;

    const glassRim = MeshBuilder.CreateTorus(
      `ws-glass-rim-${index}`,
      { diameter: (OUTER_R + 0.035) * 2, thickness: 0.095, tessellation: 28 },
      this.scene
    );
    glassRim.parent = meshAnchor;
    glassRim.position.y = TUBE_RIM_Y;
    glassRim.material = this.glassMat;
    glassRim.isPickable = false;

    // Visible inner glass wall for genuine refraction rim & wall thickness
    const innerBody = MeshBuilder.CreateCylinder(
      `ws-inner-body-${index}`,
      { height: TUBE_RIM_Y - OUTER_R - 0.04, diameter: INNER_R * 2, tessellation: 24, cap: Mesh.NO_CAP },
      this.scene
    );
    innerBody.parent = meshAnchor;
    innerBody.position.y = OUTER_R + (TUBE_RIM_Y - OUTER_R) * 0.5;
    innerBody.material = this.innerGlassMat;
    innerBody.isPickable = false;

    // 4 Pre-allocated 3D Liquid Layers + Glossy Meniscus Top Cap (zero mid-game GC!)
    const layers: Mesh[] = [];
    for (let slot = 0; slot < TUBE_CAPACITY; slot++) {
      const layer = MeshBuilder.CreateCylinder(
        `ws-liq-mesh-${index}-${slot}`,
        { height: UNIT_H, diameter: LIQUID_R * 2, tessellation: 24 },
        this.scene
      );
      layer.parent = meshAnchor;
      layer.position.y = LIQUID_BASE_Y + slot * UNIT_H + UNIT_H * 0.5;
      layer.isVisible = false;
      layer.isPickable = false;
      layers.push(layer);
    }

    // Rounded liquid floor cap matching slot 0
    const bottomLiqDome = MeshBuilder.CreateSphere(
      `ws-liq-dome-${index}`,
      { diameter: LIQUID_R * 2, segments: 18, slice: 0.5 },
      this.scene
    );
    bottomLiqDome.parent = layers[0];
    bottomLiqDome.position.y = -UNIT_H * 0.5 + 0.04;
    bottomLiqDome.rotation.x = Math.PI;
    bottomLiqDome.scaling.y = 0.45;
    bottomLiqDome.isPickable = false;

    // Meniscus glossy top dome sitting at highest occupied liquid surface
    const meniscus = MeshBuilder.CreateSphere(
      `ws-liq-meniscus-${index}`,
      { diameter: LIQUID_R * 2, segments: 18, slice: 0.5 },
      this.scene
    );
    meniscus.parent = meshAnchor;
    meniscus.scaling.y = 0.18;
    meniscus.isVisible = false;
    meniscus.isPickable = false;

    // Crystal stopper cap shown when tube holds 4 matching units
    const capMat = new PBRMaterial(`ws-cap-mat-${index}`, this.scene);
    capMat.albedoColor = new Color3(0.98, 0.82, 0.28);
    capMat.emissiveColor = new Color3(0.35, 0.24, 0.04);
    capMat.metallic = 0.88;
    capMat.roughness = 0.14;
    this.disposableMats.push(capMat);

    const capMesh = MeshBuilder.CreateCylinder(
      `ws-cap-${index}`,
      { height: 0.34, diameterTop: 0.72, diameterBottom: 0.92, tessellation: 16 },
      this.scene
    );
    capMesh.parent = meshAnchor;
    capMesh.position.y = TUBE_RIM_Y + 0.14;
    capMesh.material = capMat;
    capMesh.isVisible = false;
    capMesh.isPickable = false;

    // Invisible generous hit collider for effortless desktop click & mobile tap
    const hitMesh = MeshBuilder.CreateCylinder(
      `ws-hit-${index}`,
      { height: 3.9, diameter: 1.48, tessellation: 12 },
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
      homePos: homePos.clone(),
      standRing,
      standRingMat,
      riserMesh,
      hitMesh,
      capMesh,
      layers,
      meniscus,
      currentLift: 0,
      hintPulse: 0,
      completedAnim: 0,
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

  private applyTubeLiquids(rig: TubeVisualRig, colors: readonly LiquidColorId[], overrideTopFill?: { slot: number; frac: number }): void {
    const count = colors.length;
    for (let s = 0; s < TUBE_CAPACITY; s++) {
      const mesh = rig.layers[s];
      if (s < count) {
        const mat = this.liquidMats.get(colors[s])!;
        mesh.material = mat;
        mesh.getChildMeshes().forEach((c) => {
          c.material = mat;
        });
        mesh.isVisible = true;
        const frac = overrideTopFill && overrideTopFill.slot === s ? Math.max(0.02, overrideTopFill.frac) : 1;
        mesh.scaling.y = frac;
        mesh.position.y = LIQUID_BASE_Y + s * UNIT_H + (UNIT_H * frac) * 0.5;
      } else {
        mesh.isVisible = false;
        mesh.scaling.y = 1;
      }
    }

    if (count > 0) {
      const topSlot = count - 1;
      const topFrac = overrideTopFill && overrideTopFill.slot === topSlot ? Math.max(0.02, overrideTopFill.frac) : 1;
      const topColor = colors[topSlot];
      rig.meniscus.material = this.liquidMats.get(topColor)!;
      rig.meniscus.position.y = LIQUID_BASE_Y + topSlot * UNIT_H + UNIT_H * topFrac;
      rig.meniscus.isVisible = true;
    } else {
      rig.meniscus.isVisible = false;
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
      duration: 0.78 + params.amount * 0.06,
      side,
    };
  }

  private spawnSparksAt(pos: Vector3, colorHex: string, count = 14): void {
    const mat = this.sparks[0]?.mesh.material as StandardMaterial | undefined;
    if (mat) {
      const c = Color3.FromHexString(colorHex);
      mat.diffuseColor = c;
      mat.emissiveColor = c.scale(0.95);
    }

    for (let i = 0; i < count; i++) {
      const p = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      p.mesh.position.set(pos.x + Math.cos(angle) * 0.35, pos.y + 3.4, pos.z + Math.sin(angle) * 0.35);
      p.mesh.scaling.setAll(1);
      p.mesh.isVisible = true;
      p.vx = Math.cos(angle) * (1.5 + Math.random() * 1.8);
      p.vy = 1.4 + Math.random() * 2.2;
      p.vz = Math.sin(angle) * (1.5 + Math.random() * 1.8);
      p.age = 0;
      p.maxAge = 0.48 + Math.random() * 0.2;
    }
  }

  public celebrateVictory(): void {
    for (const rig of this.tubes) {
      if (rig.capMesh.isVisible) {
        this.spawnSparksAt(rig.homePos, '#FDE047', 8);
      }
    }
  }

  public update(dt: number, elapsedSec: number, aspectRatio: number, isStartShowcase: boolean): void {
    if (this.disposed) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    // Update subtle sparkle particles
    for (const sp of this.sparks) {
      if (!sp.mesh.isVisible) continue;
      sp.age += safeDt;
      if (sp.age >= sp.maxAge) {
        sp.mesh.isVisible = false;
        continue;
      }
      sp.vy -= 9.5 * safeDt;
      sp.mesh.position.x += sp.vx * safeDt;
      sp.mesh.position.y += sp.vy * safeDt;
      sp.mesh.position.z += sp.vz * safeDt;
      sp.mesh.rotation.y += safeDt * 5;
      sp.mesh.scaling.setAll(Math.max(0.05, 1 - sp.age / sp.maxAge));
    }

    if (this.invalidShake) {
      this.invalidShake.timer = Math.max(0, this.invalidShake.timer - safeDt);
      if (this.invalidShake.timer === 0) this.invalidShake = null;
    }

    // Update active pouring choreography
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

      // Lip aligns directly over dest mouth when tilted around neck pivot:
      // local lip offset (0, TUBE_RIM_Y - POUR_PIVOT_Y = +0.9, 0) rotated by rz = -side * 1.15
      const tiltMax = -p.side * 1.16;
      const pourSpotX = destRig.homePos.x + p.side * 0.92;
      const pourSpotY = destRig.homePos.y + 1.48;
      const pourSpotZ = destRig.homePos.z;

      if (frac < 0.25) {
        const k = easeInOutQuad(frac / 0.25);
        srcRig.root.position.set(
          srcRig.homePos.x + (pourSpotX - srcRig.homePos.x) * k,
          srcRig.homePos.y + srcRig.currentLift * (1 - k) + (pourSpotY - srcRig.homePos.y) * k,
          srcRig.homePos.z + (pourSpotZ - srcRig.homePos.z) * k
        );
        srcRig.tiltPivot.rotation.z = tiltMax * k;
        this.pourStreamMesh.isVisible = false;
      } else if (frac < 0.78) {
        const pourFrac = easeInOutQuad((frac - 0.25) / 0.53);
        srcRig.root.position.set(pourSpotX, pourSpotY, pourSpotZ);
        // Slightly increase tilt as source level drops
        srcRig.tiltPivot.rotation.z = tiltMax * (0.94 + 0.1 * pourFrac);

        // Smoothly drain source liquid height across poured units
        const remainingFloat = p.srcOldTubes.length - p.amount * pourFrac;
        const visibleCount = Math.max(p.srcNewTubes.length, Math.ceil(remainingFloat));
        const topSlot = visibleCount - 1;
        const topFrac = topSlot >= 0 ? Math.max(0.02, remainingFloat - topSlot) : 0;
        const sliceColors = p.srcOldTubes.slice(0, visibleCount);
        this.applyTubeLiquids(
          srcRig,
          sliceColors,
          topSlot >= 0 ? { slot: topSlot, frac: Math.min(1, topFrac) } : undefined
        );

        // Smoothly fill destination liquid height across incoming units
        const destFloat = p.destOldTubes.length + p.amount * pourFrac;
        const destVisCount = Math.min(TUBE_CAPACITY, Math.ceil(destFloat));
        const destTopSlot = destVisCount - 1;
        const destTopFrac = destTopSlot >= 0 ? Math.max(0.04, destFloat - destTopSlot) : 0;
        const destSliceColors = p.destNewTubes.slice(0, destVisCount);
        this.applyTubeLiquids(
          destRig,
          destSliceColors,
          destTopSlot >= 0 ? { slot: destTopSlot, frac: Math.min(1, destTopFrac) } : undefined
        );

        // Continuous glossy 3D stream bridging exact tilted source rim to rising dest surface
        srcRig.tiltPivot.computeWorldMatrix(true);
        const lipWorld = Vector3.TransformCoordinates(
          new Vector3(0, TUBE_RIM_Y - POUR_PIVOT_Y, 0),
          srcRig.tiltPivot.getWorldMatrix()
        );
        const destSurfaceY = destRig.homePos.y + LIQUID_BASE_Y + destFloat * UNIT_H;
        const streamTarget = new Vector3(destRig.homePos.x, destSurfaceY, destRig.homePos.z);
        const mid = Vector3.Lerp(lipWorld, streamTarget, 0.5);
        const diff = streamTarget.subtract(lipWorld);
        const streamLen = Math.max(0.2, diff.length());

        const col = LIQUID_COLORS.find((c) => c.id === p.color) ?? LIQUID_COLORS[0];
        this.pourStreamMat.albedoColor = new Color3(col.rgb[0], col.rgb[1], col.rgb[2]);
        this.pourStreamMat.emissiveColor = this.pourStreamMat.albedoColor.scale(0.28);

        this.pourStreamMesh.isVisible = true;
        this.pourStreamMesh.position.copyFrom(mid);
        this.pourStreamMesh.scaling.set(0.95, streamLen, 0.95);
        this.pourStreamMesh.rotation.z = Math.atan2(diff.x, -diff.y);
      } else {
        const k = easeInOutQuad((frac - 0.78) / 0.22);
        this.pourStreamMesh.isVisible = false;
        this.applyTubeLiquids(srcRig, p.srcNewTubes);
        this.applyTubeLiquids(destRig, p.destNewTubes);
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
        this.applyTubeLiquids(srcRig, p.srcNewTubes);
        this.applyTubeLiquids(destRig, p.destNewTubes);
        this.pourStreamMesh.isVisible = false;
        if (p.completedDest) {
          const col = LIQUID_COLORS.find((c) => c.id === p.color);
          this.spawnSparksAt(destRig.homePos, col?.hex ?? '#FDE047', 16);
        }
        const cb = p.onComplete;
        this.activePour = null;
        cb();
      }
    }

    // Idle lifts, hover highlights, hint beacons, invalid shake, and showcase motion
    for (const rig of this.tubes) {
      if (rig.index !== pourHandledSrc) {
        const isSel = !isStartShowcase && this.selectedIdx === rig.index;
        const targetLift = isSel ? 0.68 : isStartShowcase ? Math.sin(elapsedSec * 1.6 + rig.index * 0.8) * 0.14 : 0;
        rig.currentLift += (targetLift - rig.currentLift) * Math.min(1, safeDt * 14);

        const shakeX =
          this.invalidShake && this.invalidShake.idx === rig.index
            ? Math.sin(this.invalidShake.timer * 48) * 0.12 * (this.invalidShake.timer / 0.34)
            : 0;
        rig.root.position.set(rig.homePos.x + shakeX, rig.homePos.y + rig.currentLift, rig.homePos.z);
        rig.tiltPivot.rotation.z += (0 - rig.tiltPivot.rotation.z) * Math.min(1, safeDt * 14);
      }

      if (rig.index !== pourHandledDest) {
        const isSel = this.selectedIdx === rig.index;
        const isHov = this.hoveredIdx === rig.index;
        const isHintFrom = this.hintPair?.from === rig.index;
        const isHintTo = this.hintPair?.to === rig.index;
        const isComplete = rig.capMesh.isVisible;

        if (isHintFrom) {
          const p = 0.7 + Math.sin(elapsedSec * 7) * 0.3;
          rig.standRingMat.emissiveColor = new Color3(0.96 * p, 0.75 * p, 0.12 * p);
        } else if (isHintTo) {
          const p = 0.7 + Math.sin(elapsedSec * 7 + 1.5) * 0.3;
          rig.standRingMat.emissiveColor = new Color3(0.1 * p, 0.92 * p, 0.56 * p);
        } else if (isSel) {
          rig.standRingMat.emissiveColor = new Color3(0.15, 0.85, 1.0);
        } else if (isComplete) {
          rig.standRingMat.emissiveColor = new Color3(0.88, 0.68, 0.16);
        } else if (isHov) {
          rig.standRingMat.emissiveColor = new Color3(0.22, 0.55, 0.85);
        } else {
          rig.standRingMat.emissiveColor = new Color3(0.08, 0.14, 0.25);
        }
      }
    }

    // Smooth camera tracking & responsive FOV
    const cam = this.scene.activeCamera;
    if (cam) {
      const blend = easeOutCubic(Math.min(1, safeDt * 6));
      if (isStartShowcase) {
        const orbitX = Math.sin(elapsedSec * 0.28) * 1.4;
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
      cam.fov += ((aspectRatio < 0.92 ? 0.9 : this.targetFov) - cam.fov) * Math.min(1, safeDt * 8);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearTubes();
    this.disposableMeshes.forEach((m) => m.dispose());
    this.disposableMats.forEach((m) => m.dispose());
    this.disposableTex.forEach((t) => t.dispose());
    this.disposableMeshes = [];
    this.disposableMats = [];
    this.disposableTex = [];
    this.studioRoot.dispose();
    this.rackRoot.dispose();
    this.fxRoot.dispose();
  }
}
