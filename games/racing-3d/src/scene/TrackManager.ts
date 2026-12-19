import {
  Color3,
  Color4,
  DirectionalLight,
  DynamicTexture,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  RawCubeTexture,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import {
  ObstacleManager,
  TrackBoundaryManager,
  type DynamicObstacleBody,
} from '../collision/CollisionSystem.js';
import {
  ENVIRONMENT_THEMES,
  buildClosedSplineSamples,
  projectOntoTrackSpline,
} from '../levels/levelConfig.js';
import {
  computeTrackBounds,
  validateRaceTrack,
  type PlacedPropFootprint,
  type TrackValidationResult,
} from '../validation/TrackValidator.js';
import type { EnvironmentThemeId, RaceLevel, SplineSample } from '../types.js';

export interface ActiveTrackObjects {
  root: TransformNode;
  samples: SplineSample[];
  totalLength: number;
  validation: TrackValidationResult;
  checkpointGates: Array<{ sampleIndex: number; mesh: Mesh; material: StandardMaterial }>;
  obstacleManager: ObstacleManager;
  obstacles: DynamicObstacleBody[];
  sunLight: DirectionalLight;
  hemiLight: HemisphericLight;
  shadowGen: ShadowGenerator | null;
  highlightCheckpoint(activeCheckpointIdx: number): void;
  syncObstacles(elapsedSec: number): void;
  setDebugVisible(visible: boolean): void;
  dispose(): void;
}

/**
 * Generates an inline procedural 6-face studio/sky CubeTexture so metallic PBR car bodies
 * and glass canopies reflect authentic sky & horizon highlights with zero external HDR fetch.
 */
function createProceduralEnvCubeTexture(scene: Scene, themeId: EnvironmentThemeId): RawCubeTexture {
  const size = 16;
  const makeFace = (topRgb: [number, number, number], botRgb: [number, number, number]) => {
    const buf = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const v = y / (size - 1);
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        buf[idx] = Math.round(topRgb[0] * (1 - v) + botRgb[0] * v);
        buf[idx + 1] = Math.round(topRgb[1] * (1 - v) + botRgb[1] * v);
        buf[idx + 2] = Math.round(topRgb[2] * (1 - v) + botRgb[2] * v);
        buf[idx + 3] = 255;
      }
    }
    return buf;
  };

  const skyTop: [number, number, number] =
    themeId === 'night'
      ? [14, 24, 48]
      : themeId === 'sunset'
        ? [72, 92, 145]
        : [120, 185, 240];
  const horizon: [number, number, number] =
    themeId === 'night'
      ? [28, 70, 120]
      : themeId === 'sunset'
        ? [210, 148, 118]
        : [215, 236, 252];
  const groundBot: [number, number, number] = [20, 26, 36];

  const px = makeFace(skyTop, horizon);
  const py = makeFace(skyTop, skyTop);
  const ny = makeFace(groundBot, groundBot);
  return new RawCubeTexture(
    scene,
    [px, px, py, ny, px, px],
    size,
    undefined,
    undefined,
    false,
    false,
    undefined,
    null
  );
}

function createAsphaltTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('asphaltTex1024', { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;

  ctx.fillStyle = '#181F29';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle tire rubber wear bands along both driving lanes
  ctx.fillStyle = 'rgba(10, 14, 20, 0.35)';
  ctx.fillRect(88, 0, 110, 512);
  ctx.fillRect(314, 0, 110, 512);

  // Fine mineral asphalt grain
  for (let i = 0; i < 6400; i++) {
    const x = (i * 79) % 512;
    const y = (i * 211) % 512;
    const shade = 22 + ((i * 29) % 26);
    ctx.fillStyle = `rgb(${shade},${shade + 5},${shade + 11})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // White edge shoulder lines
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(14, 0, 10, 512);
  ctx.fillRect(488, 0, 10, 512);

  // Dashed lane divider
  ctx.fillStyle = '#38BDF8';
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(252, y, 8, 36);
  }

  tex.update();
  tex.wrapU = 1;
  tex.wrapV = 1;
  tex.uScale = 1;
  tex.vScale = 48;
  return tex;
}

function createCurbTexture(
  scene: Scene,
  primary: [number, number, number],
  secondary: [number, number, number]
): DynamicTexture {
  const tex = new DynamicTexture('curbTex', { width: 128, height: 256 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const pCol = `rgb(${Math.round(primary[0] * 255)},${Math.round(primary[1] * 255)},${Math.round(primary[2] * 255)})`;
  const sCol = `rgb(${Math.round(secondary[0] * 255)},${Math.round(secondary[1] * 255)},${Math.round(secondary[2] * 255)})`;
  ctx.fillStyle = pCol;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = sCol;
  ctx.fillRect(0, 128, 128, 128);
  tex.update();
  tex.wrapU = 1;
  tex.wrapV = 1;
  tex.vScale = 90;
  return tex;
}

function createCheckeredTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('startFinishTex', { width: 256, height: 64 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const cell = 16;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 16; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#FFFFFF' : '#0F172A';
      ctx.fillRect(c * cell, r * cell, cell, cell);
    }
  }
  tex.update();
  return tex;
}

function createBannerTexture(scene: Scene, label: string): DynamicTexture {
  const tex = new DynamicTexture(`bannerTex-${label}`, { width: 512, height: 128 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = '#0B111E';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#0284C7';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 66);
  tex.update();
  return tex;
}

function createSkyDomeTexture(
  scene: Scene,
  topRgb: [number, number, number],
  horizonRgb: [number, number, number],
  isNight: boolean
): DynamicTexture {
  const tex = new DynamicTexture('skyDomeTex', { width: 512, height: 256 }, scene, false);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  const tCol = `rgb(${Math.round(topRgb[0] * 255)},${Math.round(topRgb[1] * 255)},${Math.round(topRgb[2] * 255)})`;
  const hCol = `rgb(${Math.round(horizonRgb[0] * 255)},${Math.round(horizonRgb[1] * 255)},${Math.round(horizonRgb[2] * 255)})`;
  grad.addColorStop(0, tCol);
  grad.addColorStop(0.54, hCol);
  grad.addColorStop(1, hCol);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  if (isNight) {
    ctx.fillStyle = 'rgba(220,238,255,0.75)';
    for (let i = 0; i < 160; i++) {
      const sx = (i * 97) % 512;
      const sy = (i * 43) % 120;
      ctx.fillRect(sx, sy, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
    }
  }
  tex.update();
  return tex;
}

function createGravelTexture(scene: Scene, baseRgb: [number, number, number]): DynamicTexture {
  const tex = new DynamicTexture('gravelTex', { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const br = Math.round(baseRgb[0] * 255);
  const bg = Math.round(baseRgb[1] * 255);
  const bb = Math.round(baseRgb[2] * 255);
  ctx.fillStyle = `rgb(${br},${bg},${bb})`;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const x = (i * 73) % 256;
    const y = (i * 151) % 256;
    const d = ((i * 19) % 34) - 17;
    ctx.fillStyle = `rgb(${Math.max(0, Math.min(255, br + d))},${Math.max(0, Math.min(255, bg + d))},${Math.max(0, Math.min(255, bb + d))})`;
    ctx.fillRect(x, y, 2, 2);
  }
  tex.update();
  tex.wrapU = 1;
  tex.wrapV = 1;
  tex.vScale = 64;
  return tex;
}

function createGrassTexture(scene: Scene, baseRgb: [number, number, number]): DynamicTexture {
  const tex = new DynamicTexture('grassTex', { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const br = Math.round(baseRgb[0] * 255);
  const bg = Math.round(baseRgb[1] * 255);
  const bb = Math.round(baseRgb[2] * 255);
  ctx.fillStyle = `rgb(${br},${bg},${bb})`;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = (i * 89) % 256;
    const y = (i * 197) % 256;
    const d = ((i * 23) % 26) - 13;
    ctx.fillStyle = `rgb(${Math.max(0, Math.min(255, br + d))},${Math.max(0, Math.min(255, bg + d + 4))},${Math.max(0, Math.min(255, bb + d))})`;
    ctx.fillRect(x, y, 3, 5);
  }
  tex.update();
  tex.wrapU = 1;
  tex.wrapV = 1;
  tex.uScale = 24;
  tex.vScale = 24;
  return tex;
}

export function buildRaceTrackEnvironment(
  scene: Scene,
  level: RaceLevel,
  shadowsEnabled: boolean,
  quality: 'low' | 'medium' | 'high'
): ActiveTrackObjects {
  const theme = ENVIRONMENT_THEMES[level.environment];
  scene.clearColor = new Color4(theme.clearColor[0], theme.clearColor[1], theme.clearColor[2], 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = new Color3(theme.fogColor[0], theme.fogColor[1], theme.fogColor[2]);
  scene.fogDensity = theme.fogDensity;

  const envTex = createProceduralEnvCubeTexture(scene, level.environment);
  scene.environmentTexture = envTex;

  const root = new TransformNode(`trackRoot-${level.id}`, scene);

  // Build spline samples FIRST so every ground, sky, hill, mountain & prop anchors to TRUE track bounds
  const { samples, totalLength } = buildClosedSplineSamples(level.waypoints, 18);
  const bounds = computeTrackBounds(samples);
  const placedProps: PlacedPropFootprint[] = [];
  const boundaryMgr = new TrackBoundaryManager(level.roadWidth);
  const halfW = boundaryMgr.halfRoad;
  const curbOut = boundaryMgr.curbOuterOffset;
  const shoulderOut = boundaryMgr.shoulderOuterOffset;
  const railDist = boundaryMgr.guardrailVisualOffset;
  const groundY = -0.6;

  const isClearOfTrack = (x: number, z: number, radiusXZ: number, margin = 1.0): boolean => {
    const proj = projectOntoTrackSpline(samples, x, z);
    return proj.distanceToCenter - radiusXZ >= railDist + margin;
  };

  // Gradient Sky Dome centered on TRUE track centroid and sized cleanly beyond distant mountains
  const skyDomeTex = createSkyDomeTexture(
    scene,
    theme.skyTopColor,
    theme.skyHorizonColor,
    level.environment === 'night'
  );
  const skyDome = MeshBuilder.CreateSphere(
    'skyDome',
    { diameter: Math.max(2800, bounds.maxR * 7.2), segments: 20, sideOrientation: Mesh.BACKSIDE },
    scene
  );
  skyDome.parent = root;
  skyDome.position.set(bounds.cx, 0, bounds.cz);
  const skyMat = new StandardMaterial('skyDomeMat', scene);
  skyMat.emissiveTexture = skyDomeTex;
  skyMat.diffuseColor = Color3.Black();
  skyMat.specularColor = Color3.Black();
  skyMat.disableLighting = true;
  skyDome.material = skyMat;
  skyDome.isPickable = false;

  const hemiLight = new HemisphericLight('trackHemi', new Vector3(0, 1, 0), scene);
  hemiLight.intensity = theme.hemiIntensity;
  hemiLight.diffuse = new Color3(0.88, 0.94, 1);
  hemiLight.groundColor = new Color3(0.14, 0.19, 0.18);

  const sunLight = new DirectionalLight(
    'trackSun',
    new Vector3(theme.sunDirection[0], theme.sunDirection[1], theme.sunDirection[2]),
    scene
  );
  sunLight.position = new Vector3(bounds.cx, 240, bounds.cz + 100);
  sunLight.diffuse = new Color3(theme.sunColor[0], theme.sunColor[1], theme.sunColor[2]);
  sunLight.intensity = theme.sunIntensity;

  let shadowGen: ShadowGenerator | null = null;
  if (shadowsEnabled) {
    const sg = new ShadowGenerator(quality === 'high' ? 1024 : 512, sunLight);
    sg.useBlurExponentialShadowMap = true;
    sg.blurKernel = 12;
    shadowGen = sg;
  }

  // Wide Textured Terrain Floor well below spline troughs (y = -0.60) centered on TRUE track centroid
  const grassTex = createGrassTexture(scene, theme.groundColor);
  const gravelTex = createGravelTexture(scene, theme.shoulderColor);
  const groundSize = Math.max(3000, bounds.maxR * 8);
  const ground = MeshBuilder.CreateGround('circuitGround', { width: groundSize, height: groundSize }, scene);
  ground.parent = root;
  ground.position.set(bounds.cx, groundY, bounds.cz);
  const groundMat = new PBRMaterial('circuitGroundMat', scene);
  groundMat.albedoTexture = grassTex;
  groundMat.roughness = 0.94;
  groundMat.metallic = 0.02;
  ground.material = groundMat;
  ground.receiveShadows = true;

  // Build exact 5-zone cross-section matching TrackBoundaryManager with strict vertical separation (zero Z-fighting):
  // ground (-0.60) < verge (0.00) < shoulder (0.03) < asphalt road (0.09) < curb (0.11..0.15) < finish/drift (0.12)
  const leftEdge: Vector3[] = [];
  const rightEdge: Vector3[] = [];
  const leftCurbInner: Vector3[] = [];
  const leftCurbOuter: Vector3[] = [];
  const rightCurbInner: Vector3[] = [];
  const rightCurbOuter: Vector3[] = [];
  const leftShldInner: Vector3[] = [];
  const leftShldOuter: Vector3[] = [];
  const rightShldInner: Vector3[] = [];
  const rightShldOuter: Vector3[] = [];
  const leftVergeInner: Vector3[] = [];
  const leftVergeOuter: Vector3[] = [];
  const rightVergeInner: Vector3[] = [];
  const rightVergeOuter: Vector3[] = [];
  const leftRailBot: Vector3[] = [];
  const leftRailTop: Vector3[] = [];
  const rightRailBot: Vector3[] = [];
  const rightRailTop: Vector3[] = [];

  for (let i = 0; i <= samples.length; i++) {
    const s = samples[i % samples.length];
    const rx = s.tz;
    const rz = -s.tx;
    leftEdge.push(new Vector3(s.x - rx * halfW, s.y + 0.09, s.z - rz * halfW));
    rightEdge.push(new Vector3(s.x + rx * halfW, s.y + 0.09, s.z + rz * halfW));

    leftCurbInner.push(new Vector3(s.x - rx * (halfW + 0.01), s.y + 0.11, s.z - rz * (halfW + 0.01)));
    leftCurbOuter.push(new Vector3(s.x - rx * curbOut, s.y + 0.145, s.z - rz * curbOut));
    rightCurbInner.push(new Vector3(s.x + rx * (halfW + 0.01), s.y + 0.11, s.z + rz * (halfW + 0.01)));
    rightCurbOuter.push(new Vector3(s.x + rx * curbOut, s.y + 0.145, s.z + rz * curbOut));

    leftShldInner.push(new Vector3(s.x - rx * curbOut, s.y + 0.04, s.z - rz * curbOut));
    leftShldOuter.push(new Vector3(s.x - rx * shoulderOut, s.y + 0.025, s.z - rz * shoulderOut));
    rightShldInner.push(new Vector3(s.x + rx * curbOut, s.y + 0.04, s.z + rz * curbOut));
    rightShldOuter.push(new Vector3(s.x + rx * shoulderOut, s.y + 0.025, s.z + rz * shoulderOut));

    leftVergeInner.push(new Vector3(s.x - rx * shoulderOut, s.y + 0.0, s.z - rz * shoulderOut));
    leftVergeOuter.push(new Vector3(s.x - rx * (railDist + 0.35), s.y + 0.0, s.z - rz * (railDist + 0.35)));
    rightVergeInner.push(new Vector3(s.x + rx * shoulderOut, s.y + 0.0, s.z + rz * shoulderOut));
    rightVergeOuter.push(new Vector3(s.x + rx * (railDist + 0.35), s.y + 0.0, s.z + rz * (railDist + 0.35)));

    leftRailBot.push(new Vector3(s.x - rx * railDist, s.y + 0.34, s.z - rz * railDist));
    leftRailTop.push(new Vector3(s.x - rx * railDist, s.y + 1.1, s.z - rz * railDist));
    rightRailBot.push(new Vector3(s.x + rx * railDist, s.y + 0.34, s.z + rz * railDist));
    rightRailTop.push(new Vector3(s.x + rx * railDist, s.y + 1.1, s.z + rz * railDist));
  }

  const asphaltTex = createAsphaltTexture(scene);
  asphaltTex.uScale = 1;
  asphaltTex.vScale = 64;
  const roadMat = new PBRMaterial('asphaltPbrMat', scene);
  roadMat.albedoTexture = asphaltTex;
  roadMat.roughness = 0.66;
  roadMat.metallic = 0.06;

  // invertUV: true aligns Texture U across road width and Texture V along spline length!
  const roadRibbon = MeshBuilder.CreateRibbon(
    'roadRibbon',
    { pathArray: [leftEdge, rightEdge], sideOrientation: Mesh.DOUBLESIDE, invertUV: true },
    scene
  );
  roadRibbon.parent = root;
  roadRibbon.material = roadMat;
  roadRibbon.receiveShadows = true;

  const curbTex = createCurbTexture(scene, theme.curbPrimary, theme.curbSecondary);
  curbTex.uScale = 1;
  curbTex.vScale = 86;
  const curbMat = new PBRMaterial('curbPbrMat', scene);
  curbMat.albedoTexture = curbTex;
  curbMat.roughness = 0.48;
  curbMat.metallic = 0.1;

  for (const [idx, pair] of [
    [leftCurbInner, leftCurbOuter],
    [rightCurbOuter, rightCurbInner],
  ].entries()) {
    const curb = MeshBuilder.CreateRibbon(
      `curbRibbon-${idx}`,
      { pathArray: pair, sideOrientation: Mesh.DOUBLESIDE, invertUV: true },
      scene
    );
    curb.parent = root;
    curb.material = curbMat;
    curb.receiveShadows = true;
  }

  const shldMat = new PBRMaterial('shoulderGravelMat', scene);
  gravelTex.uScale = 1;
  gravelTex.vScale = 68;
  shldMat.albedoTexture = gravelTex;
  shldMat.roughness = 0.9;
  shldMat.metallic = 0.03;

  for (const [idx, pair] of [
    [leftShldInner, leftShldOuter],
    [rightShldOuter, rightShldInner],
  ].entries()) {
    const shld = MeshBuilder.CreateRibbon(
      `shoulderRibbon-${idx}`,
      { pathArray: pair, sideOrientation: Mesh.DOUBLESIDE, invertUV: true },
      scene
    );
    shld.parent = root;
    shld.material = shldMat;
    shld.receiveShadows = true;
  }

  for (const [idx, pair] of [
    [leftVergeInner, leftVergeOuter],
    [rightVergeOuter, rightVergeInner],
  ].entries()) {
    const verge = MeshBuilder.CreateRibbon(
      `vergeRibbon-${idx}`,
      { pathArray: pair, sideOrientation: Mesh.DOUBLESIDE, invertUV: true },
      scene
    );
    verge.parent = root;
    verge.material = groundMat;
    verge.receiveShadows = true;
  }

  // Continuous Metallic Safety Guardrails
  const railMat = new PBRMaterial('guardrailSteelMat', scene);
  railMat.albedoColor = new Color3(0.62, 0.68, 0.76);
  railMat.metallic = 0.8;
  railMat.roughness = 0.28;

  for (const [idx, pair] of [
    [leftRailBot, leftRailTop],
    [rightRailTop, rightRailBot],
  ].entries()) {
    const rail = MeshBuilder.CreateRibbon(
      `guardrail-${idx}`,
      { pathArray: pair, sideOrientation: Mesh.DOUBLESIDE },
      scene
    );
    rail.parent = root;
    rail.material = railMat;
  }

  // Instanced Guardrail Posts, Catch-Fence Poles, Corner Chevron Boards & Light Towers
  const postMaster = MeshBuilder.CreateBox('railPostMaster', { width: 0.32, height: 1.15, depth: 0.32 }, scene);
  postMaster.isVisible = false;
  postMaster.parent = root;
  postMaster.material = railMat;

  const poleMaster = MeshBuilder.CreateCylinder('lampPoleMaster', { diameter: 0.36, height: 9.8, tessellation: 8 }, scene);
  poleMaster.isVisible = false;
  poleMaster.parent = root;
  poleMaster.material = railMat;

  const lampGlowMat = new StandardMaterial('lampGlowMat', scene);
  lampGlowMat.emissiveColor = new Color3(0.7, 0.94, 1.0);
  lampGlowMat.diffuseColor = new Color3(0.9, 0.98, 1.0);

  const lampHeadMaster = MeshBuilder.CreateBox('lampHeadMaster', { width: 1.8, height: 0.28, depth: 0.7 }, scene);
  lampHeadMaster.isVisible = false;
  lampHeadMaster.parent = root;
  lampHeadMaster.material = lampGlowMat;

  // High-speed Parallax Distance Marker / Chevron Board
  const markerTex = createBannerTexture(scene, '» » »');
  const markerMat = new StandardMaterial('chevronMarkerMat', scene);
  markerMat.diffuseTexture = markerTex;
  markerMat.emissiveTexture = markerTex;
  const markerMaster = MeshBuilder.CreateBox('chevronMaster', { width: 0.24, height: 1.15, depth: 2.2 }, scene);
  markerMaster.isVisible = false;
  markerMaster.parent = root;
  markerMaster.material = markerMat;

  // 4 Detailed Multi-Part Instanced Vegetation Types (ZERO primitive single-cone trees!)
  const barkMat = new PBRMaterial('treeBarkMat', scene);
  barkMat.albedoColor = new Color3(0.24, 0.16, 0.11);
  barkMat.roughness = 0.92;
  barkMat.metallic = 0.02;

  const foliageMatA = new PBRMaterial('foliageMatA', scene);
  foliageMatA.albedoColor = new Color3(theme.foliagePrimary[0], theme.foliagePrimary[1], theme.foliagePrimary[2]);
  foliageMatA.roughness = 0.85;
  foliageMatA.metallic = 0.02;

  const foliageMatB = new PBRMaterial('foliageMatB', scene);
  foliageMatB.albedoColor = new Color3(theme.foliageSecondary[0], theme.foliageSecondary[1], theme.foliageSecondary[2]);
  foliageMatB.roughness = 0.82;
  foliageMatB.metallic = 0.02;

  // Type 1: Layered Alpine Pine (tapered trunk + 4 tiered jagged branch skirts)
  const pineTrunkM = MeshBuilder.CreateCylinder('pineTrunkM', { diameterTop: 0.36, diameterBottom: 0.78, height: 4.2, tessellation: 7 }, scene);
  pineTrunkM.isVisible = false;
  pineTrunkM.parent = root;
  pineTrunkM.material = barkMat;

  const pineTierM = MeshBuilder.CreateCylinder('pineTierM', { diameterTop: 0.35, diameterBottom: 4.6, height: 2.8, tessellation: 7 }, scene);
  pineTierM.isVisible = false;
  pineTierM.parent = root;
  pineTierM.material = foliageMatA;

  // Type 2: Broadleaf Oak (tapered trunk + organic multi-lobe icosphere crown)
  const oakTrunkM = MeshBuilder.CreateCylinder('oakTrunkM', { diameterTop: 0.48, diameterBottom: 0.96, height: 4.6, tessellation: 8 }, scene);
  oakTrunkM.isVisible = false;
  oakTrunkM.parent = root;
  oakTrunkM.material = barkMat;

  const oakCanopyM = MeshBuilder.CreateIcoSphere('oakCanopyM', { radius: 2.45, subdivisions: 1, flat: true }, scene);
  oakCanopyM.isVisible = false;
  oakCanopyM.parent = root;
  oakCanopyM.material = foliageMatB;

  // Type 3: Tall Roadside Cypress / Poplar (slender trunk + stacked rounded column crown)
  const cyLeafM = MeshBuilder.CreateIcoSphere('cyLeafM', { radius: 1.5, subdivisions: 1, flat: true }, scene);
  cyLeafM.isVisible = false;
  cyLeafM.parent = root;
  cyLeafM.material = foliageMatA;

  // Type 4: Low Roadside Shrub / Bush
  const shrubM = MeshBuilder.CreateIcoSphere('shrubM', { radius: 1.25, subdivisions: 1, flat: true }, scene);
  shrubM.isVisible = false;
  shrubM.parent = root;
  shrubM.material = foliageMatB;

  const railOffset = railDist + 0.16;
  for (let i = 0; i < samples.length; i += 2) {
    const s = samples[i];
    const rx = s.tz;
    const rz = -s.tx;
    const ang = Math.atan2(s.tx, s.tz);

    // Dense guardrail posts enhance 200 km/h peripheral parallax
    for (const side of [-1, 1]) {
      const post = postMaster.createInstance(`rp-${i}-${side}`);
      post.parent = root;
      post.position.set(s.x + side * rx * railOffset, s.y + 0.55, s.z + side * rz * railOffset);
      post.rotation.y = ang;
      post.freezeWorldMatrix();
    }

    // Distance/turn chevron signs along outer curves
    const nextS = samples[(i + 5) % samples.length];
    const curvature = 1 - (s.tx * nextS.tx + s.tz * nextS.tz);
    if (curvature > 0.035 && i % 4 === 0) {
      const turnSign = s.tx * nextS.tz - s.tz * nextS.tx > 0 ? 1 : -1;
      const ch = markerMaster.createInstance(`ch-${i}`);
      ch.parent = root;
      ch.position.set(
        s.x + turnSign * rx * (railOffset + 1.15),
        s.y + 1.65,
        s.z + turnSign * rz * (railOffset + 1.15)
      );
      ch.rotation.y = ang;
      ch.freezeWorldMatrix();
    }

    // Floodlight towers
    if (i % 10 === 0) {
      const side = (i / 10) % 2 === 0 ? 1 : -1;
      const px = s.x + side * rx * (railOffset + 1.5);
      const pz = s.z + side * rz * (railOffset + 1.5);
      const pole = poleMaster.createInstance(`lp-${i}`);
      pole.parent = root;
      pole.position.set(px, s.y + 4.8, pz);
      pole.freezeWorldMatrix();

      const head = lampHeadMaster.createInstance(`lh-${i}`);
      head.parent = root;
      head.position.set(px - side * rx * 0.7, s.y + 9.5, pz - side * rz * 0.7);
      head.rotation.y = ang;
      head.freezeWorldMatrix();
    }

    // Rich Natural Multi-Row Forest & Shrub Distribution (verified clear of ALL road segments!)
    if (i % 4 === 0) {
      const seed = (i * 17 + 7) % 100;
      const side = (i / 4) % 2 === 0 ? -1 : 1;
      const distOut = railOffset + 10.5 + (seed % 14) * 1.45;
      const tx = s.x + side * rx * distOut;
      const tz = s.z + side * rz * distOut;
      const scale = 0.85 + (seed % 7) * 0.1;
      const rotY = (seed * 0.37) % (Math.PI * 2);

      if (isClearOfTrack(tx, tz, 4.2 * scale, 2.5)) {
        placedProps.push({ name: `tree-${i}`, kind: 'tree', x: tx, y: s.y, z: tz, radiusXZ: 3.2 * scale });
        const treeKind =
          level.environment === 'mountain' || level.environment === 'forest'
            ? seed % 3 === 0
              ? 'oak'
              : 'pine'
            : seed % 3 === 0
              ? 'pine'
              : seed % 3 === 1
                ? 'oak'
                : 'cypress';

        if (treeKind === 'pine') {
          const trunk = pineTrunkM.createInstance(`pt-${i}`);
          trunk.parent = root;
          trunk.position.set(tx, s.y + 2.0 * scale, tz);
          trunk.scaling.setAll(scale);
          trunk.freezeWorldMatrix();

          // 4 overlapping jagged conifer branch tiers
          for (let t = 0; t < 4; t++) {
            const tier = pineTierM.createInstance(`pl-${i}-${t}`);
            tier.parent = root;
            const ts = scale * (1.05 - t * 0.18);
            tier.position.set(tx, s.y + (3.6 + t * 2.05) * scale, tz);
            tier.rotation.y = rotY + t * 0.75;
            tier.scaling.set(ts, scale * (0.9 + t * 0.05), ts);
            tier.freezeWorldMatrix();
          }
        } else if (treeKind === 'oak') {
          const trunk = oakTrunkM.createInstance(`ot-${i}`);
          trunk.parent = root;
          trunk.position.set(tx, s.y + 2.2 * scale, tz);
          trunk.scaling.setAll(scale);
          trunk.freezeWorldMatrix();

          const offsets = [
            [0, 5.6, 0, 1.15],
            [1.65, 4.7, 0.85, 0.78],
            [-1.5, 4.9, -0.95, 0.84],
            [0.45, 5.1, -1.45, 0.72],
          ];
          offsets.forEach(([ox, oy, oz, os], k) => {
            const lobe = oakCanopyM.createInstance(`oc-${i}-${k}`);
            lobe.parent = root;
            lobe.position.set(tx + ox * scale, s.y + oy * scale, tz + oz * scale);
            lobe.rotation.set(k * 0.4, rotY + k, 0.15);
            lobe.scaling.set(os * scale, os * scale * 0.82, os * scale);
            lobe.freezeWorldMatrix();
          });
        } else {
          const trunk = oakTrunkM.createInstance(`ct-${i}`);
          trunk.parent = root;
          trunk.position.set(tx, s.y + 1.8 * scale, tz);
          trunk.scaling.set(scale * 0.65, scale * 0.85, scale * 0.65);
          trunk.freezeWorldMatrix();

          for (let b = 0; b < 3; b++) {
            const tuft = cyLeafM.createInstance(`cl-${i}-${b}`);
            tuft.parent = root;
            const bs = scale * (1.0 - b * 0.16);
            tuft.position.set(tx, s.y + (4.2 + b * 2.55) * scale, tz);
            tuft.scaling.set(bs * 0.78, bs * 1.48, bs * 0.78);
            tuft.rotation.y = rotY + b * 1.1;
            tuft.freezeWorldMatrix();
          }
        }
      }

      // Companion roadside shrub cluster verified clear of ALL road segments
      const sDist = railOffset + 3.8 + (seed % 4) * 1.3;
      const sx = s.x - side * rx * sDist;
      const sz = s.z - side * rz * sDist;
      if (isClearOfTrack(sx, sz, 1.8, 1.2)) {
        placedProps.push({ name: `shrub-${i}`, kind: 'shrub', x: sx, y: s.y, z: sz, radiusXZ: 1.5 });
        const sh = shrubM.createInstance(`sh-${i}`);
        sh.parent = root;
        sh.position.set(sx, s.y + 0.52, sz);
        sh.scaling.set(1.25 + (seed % 3) * 0.25, 0.62, 1.05 + (seed % 2) * 0.25);
        sh.rotation.y = rotY;
        sh.freezeWorldMatrix();
      }
    }
  }

  // Start/Finish Checkered Line, Starting Grid & Overhead Timing Gantry
  const startSample = samples[0];
  const startAngle = Math.atan2(startSample.tx, startSample.tz);
  const startRx = startSample.tz;
  const startRz = -startSample.tx;

  const checkeredTex = createCheckeredTexture(scene);
  const finishMat = new StandardMaterial('finishStripMat', scene);
  finishMat.diffuseTexture = checkeredTex;
  finishMat.specularColor = Color3.Black();

  const finishStrip = MeshBuilder.CreateBox(
    'finishStrip',
    { width: level.roadWidth - 0.8, height: 0.04, depth: 3.4 },
    scene
  );
  finishStrip.parent = root;
  finishStrip.position.set(startSample.x, startSample.y + 0.12, startSample.z);
  finishStrip.rotation.y = startAngle;
  finishStrip.material = finishMat;
  finishStrip.receiveShadows = true;

  const gantryMat = new PBRMaterial('gantryMat', scene);
  gantryMat.albedoColor = new Color3(0.12, 0.16, 0.22);
  gantryMat.metallic = 0.72;
  gantryMat.roughness = 0.3;

  const bannerTex = createBannerTexture(scene, 'APEX CIRCUIT');
  const bannerMat = new StandardMaterial('gantryBannerMat', scene);
  bannerMat.diffuseTexture = bannerTex;
  bannerMat.emissiveTexture = bannerTex;

  const sponsorTex = createBannerTexture(scene, 'PLAYGRID GT');
  const sponsorMat = new StandardMaterial('sponsorBannerMat', scene);
  sponsorMat.diffuseTexture = sponsorTex;
  sponsorMat.emissiveTexture = sponsorTex;

  for (const side of [-1, 1]) {
    const leg = MeshBuilder.CreateBox(`gantryLeg-${side}`, { width: 1.2, height: 8.8, depth: 1.2 }, scene);
    leg.parent = root;
    leg.position.set(
      startSample.x + side * startRx * (railDist + 1.2),
      startSample.y + 4.4,
      startSample.z + side * startRz * (railDist + 1.2)
    );
    leg.rotation.y = startAngle;
    leg.material = gantryMat;
  }

  const bridge = MeshBuilder.CreateBox(
    'gantryBridge',
    { width: railDist * 2 + 2.8, height: 2.0, depth: 1.4 },
    scene
  );
  bridge.parent = root;
  bridge.position.set(startSample.x, startSample.y + 8.0, startSample.z);
  bridge.rotation.y = startAngle;
  bridge.material = bannerMat;

  // Grandstands & Trackside Advertising Billboards
  const standMat = new PBRMaterial('standMat', scene);
  standMat.albedoColor = new Color3(0.16, 0.22, 0.3);
  standMat.roughness = 0.55;

  const grandstand = MeshBuilder.CreateBox('grandstandMain', { width: 10, height: 8.5, depth: 56 }, scene);
  grandstand.parent = root;
  grandstand.position.set(
    startSample.x - startRx * (halfW + 13),
    startSample.y + 4.2,
    startSample.z - startRz * (halfW + 13)
  );
  grandstand.rotation.y = startAngle;
  grandstand.material = standMat;
  grandstand.freezeWorldMatrix();

  for (let b = 1; b <= 4; b++) {
    const bs = samples[Math.floor((b / 5) * samples.length)];
    const bAng = Math.atan2(bs.tx, bs.tz);
    const bRx = bs.tz;
    const bRz = -bs.tx;
    const sign = b % 2 === 0 ? 1 : -1;
    const bx = bs.x + sign * bRx * (railOffset + 5.2);
    const bz = bs.z + sign * bRz * (railOffset + 5.2);
    if (!isClearOfTrack(bx, bz, 3.0, 2.0)) continue;
    placedProps.push({ name: `adBoard-${b}`, kind: 'sign', x: bx, y: bs.y, z: bz, radiusXZ: 2.5 });
    const board = MeshBuilder.CreateBox(`adBoard-${b}`, { width: 1.2, height: 3.4, depth: 14 }, scene);
    board.parent = root;
    board.position.set(bx, bs.y + 2.2, bz);
    board.rotation.y = bAng;
    board.material = b % 2 === 0 ? sponsorMat : bannerMat;
    board.freezeWorldMatrix();
  }

  // Checkpoints (10 clean checkpoint gates)
  const checkpointGates: ActiveTrackObjects['checkpointGates'] = [];
  const cpCount = 10;
  for (let c = 0; c < cpCount; c++) {
    const sIdx = Math.floor((c / cpCount) * samples.length);
    const s = samples[sIdx];
    const ang = Math.atan2(s.tx, s.tz);
    const gateMat = new StandardMaterial(`cpGateMat-${c}`, scene);
    gateMat.diffuseColor = new Color3(0.1, 0.65, 0.98);
    gateMat.emissiveColor = new Color3(0.06, 0.3, 0.5);
    gateMat.alpha = 0.28;

    const gate = MeshBuilder.CreateBox(
      `cpGate-${c}`,
      { width: level.roadWidth - 0.8, height: 4.2, depth: 0.4 },
      scene
    );
    gate.parent = root;
    gate.position.set(s.x, s.y + 2.1, s.z);
    gate.rotation.y = ang;
    gate.material = gateMat;
    gate.isPickable = false;
    checkpointGates.push({ sampleIndex: sIdx, mesh: gate, material: gateMat });
  }

  // Drift-Zone Visual Polished Overlays
  if (level.driftZones && level.driftZones.length > 0) {
    const dzMat = new PBRMaterial('driftZoneMat', scene);
    dzMat.albedoColor = new Color3(0.12, 0.34, 0.56);
    dzMat.roughness = 0.22;
    dzMat.metallic = 0.15;
    dzMat.alpha = 0.42;

    level.driftZones.forEach((dz, dzIdx) => {
      const startIdx = Math.max(0, Math.floor(dz.startSampleFrac * samples.length));
      const endIdx = Math.min(samples.length - 1, Math.floor(dz.endSampleFrac * samples.length));
      const lPts: Vector3[] = [];
      const rPts: Vector3[] = [];
      for (let i = startIdx; i <= endIdx; i++) {
        const s = samples[i];
        const rx = s.tz;
        const rz = -s.tx;
        lPts.push(new Vector3(s.x - rx * (halfW - 0.5), s.y + 0.115, s.z - rz * (halfW - 0.5)));
        rPts.push(new Vector3(s.x + rx * (halfW - 0.5), s.y + 0.115, s.z + rz * (halfW - 0.5)));
      }
      if (lPts.length >= 2) {
        const pad = MeshBuilder.CreateRibbon(
          `driftZone-${dzIdx}`,
          { pathArray: [lPts, rPts], sideOrientation: Mesh.DOUBLESIDE },
          scene
        );
        pad.parent = root;
        pad.material = dzMat;
      }
    });
  }

  // Environmental Obstacles via ObstacleManager (Rocks, Barriers, Moving Barricades, Animated Track Bots)
  const obstacleManager = new ObstacleManager(level, samples);
  const obstacleNodes = new Map<string, { root: TransformNode; baseY: number; headNode?: TransformNode }>();

  const rockMat = new PBRMaterial('rockBoulderMat', scene);
  rockMat.albedoColor = new Color3(0.32, 0.36, 0.42);
  rockMat.roughness = 0.9;
  rockMat.metallic = 0.08;

  const barrierConcreteMat = new PBRMaterial('barrierConcreteMat', scene);
  barrierConcreteMat.albedoColor = new Color3(0.76, 0.8, 0.86);
  barrierConcreteMat.roughness = 0.55;
  barrierConcreteMat.metallic = 0.1;

  const hazardAmberMat = new StandardMaterial('hazardAmberMat', scene);
  hazardAmberMat.diffuseColor = new Color3(0.96, 0.58, 0.08);
  hazardAmberMat.emissiveColor = new Color3(0.65, 0.32, 0.04);

  const botArmorMat = new PBRMaterial('botArmorMat', scene);
  botArmorMat.albedoColor = new Color3(0.14, 0.22, 0.34);
  botArmorMat.metallic = 0.78;
  botArmorMat.roughness = 0.24;

  const botGlowMat = new StandardMaterial('botGlowMat', scene);
  botGlowMat.diffuseColor = new Color3(0.22, 0.84, 1.0);
  botGlowMat.emissiveColor = new Color3(0.2, 0.75, 1.0);

  const laneMarkMat = new StandardMaterial('hazardLaneMat', scene);
  laneMarkMat.diffuseColor = new Color3(0.96, 0.58, 0.08);
  laneMarkMat.emissiveColor = new Color3(0.25, 0.12, 0.02);
  laneMarkMat.alpha = 0.42;

  for (const ob of obstacleManager.bodies) {
    const obNode = new TransformNode(`obsNode-${ob.id}`, scene);
    obNode.parent = root;
    obNode.position.set(ob.x, ob.y, ob.z);
    obNode.rotation.y = ob.heading;

    // Place advance shoulder warning beacon posts a few samples before each hazard
    const warnIdx = (ob.sampleIndex - Math.min(8, ob.warningAheadSamples) + samples.length) % samples.length;
    const ws = samples[warnIdx];
    const wRx = ws.tz;
    const wRz = -ws.tx;
    for (const side of [-1, 1]) {
      const warnPost = MeshBuilder.CreateBox(
        `warn-${ob.id}-${side}`,
        { width: 0.32, height: 1.4, depth: 0.32 },
        scene
      );
      warnPost.parent = root;
      warnPost.position.set(
        ws.x + side * wRx * (halfW + 0.75),
        ws.y + 0.72,
        ws.z + side * wRz * (halfW + 0.75)
      );
      warnPost.material = hazardAmberMat;
    }

    if (ob.kind === 'rock') {
      const mainBoulder = MeshBuilder.CreateIcoSphere(
        `rockMain-${ob.id}`,
        { radius: ob.radius * 0.92, subdivisions: 1, flat: true },
        scene
      );
      mainBoulder.parent = obNode;
      mainBoulder.position.set(0, ob.radius * 0.58, 0);
      mainBoulder.scaling.set(1.18, 0.88, 1.05);
      mainBoulder.rotation.set(0.3, 0.6, 0.15);
      mainBoulder.material = rockMat;

      const sideStone = MeshBuilder.CreateIcoSphere(
        `rockSub-${ob.id}`,
        { radius: ob.radius * 0.48, subdivisions: 1, flat: true },
        scene
      );
      sideStone.parent = obNode;
      sideStone.position.set(ob.radius * 0.52, ob.radius * 0.3, ob.radius * 0.28);
      sideStone.material = rockMat;
      obstacleNodes.set(ob.id, { root: obNode, baseY: ob.y });
    } else if (ob.kind === 'barrier' || ob.kind === 'moving_barrier') {
      if (ob.kind === 'moving_barrier' && ob.patrolAmplitude > 0) {
        const trackStrip = MeshBuilder.CreateBox(
          `movTrack-${ob.id}`,
          { width: ob.patrolAmplitude * 2 + 1.8, height: 0.04, depth: 1.1 },
          scene
        );
        trackStrip.parent = root;
        trackStrip.position.set(ob.baseX, ob.baseY + 0.055, ob.baseZ);
        trackStrip.rotation.y = ob.heading;
        trackStrip.material = laneMarkMat;
      }

      const jersey = MeshBuilder.CreateBox(
        `barBody-${ob.id}`,
        { width: ob.radius * 1.9, height: 1.12, depth: 0.92 },
        scene
      );
      jersey.parent = obNode;
      jersey.position.set(0, 0.56, 0);
      jersey.material = barrierConcreteMat;

      const topStripe = MeshBuilder.CreateBox(
        `barTop-${ob.id}`,
        { width: ob.radius * 1.82, height: 0.22, depth: 0.96 },
        scene
      );
      topStripe.parent = obNode;
      topStripe.position.set(0, 0.98, 0);
      topStripe.material = hazardAmberMat;
      obstacleNodes.set(ob.id, { root: obNode, baseY: ob.y });
    } else {
      // Fictional Animated Robotic Track Creature / Hover Drone
      if (ob.patrolAmplitude > 0) {
        const crossingZone = MeshBuilder.CreateBox(
          `botZone-${ob.id}`,
          { width: ob.patrolAmplitude * 2 + 1.6, height: 0.04, depth: 1.5 },
          scene
        );
        crossingZone.parent = root;
        crossingZone.position.set(ob.baseX, ob.baseY + 0.055, ob.baseZ);
        crossingZone.rotation.y = ob.heading;
        crossingZone.material = laneMarkMat;
      }

      const hull = MeshBuilder.CreateCylinder(
        `botHull-${ob.id}`,
        { diameterTop: 1.65, diameterBottom: 2.15, height: 0.72, tessellation: 6 },
        scene
      );
      hull.parent = obNode;
      hull.position.set(0, 0.72, 0);
      hull.material = botArmorMat;

      const headTurret = new TransformNode(`botHead-${ob.id}`, scene);
      headTurret.parent = obNode;
      headTurret.position.set(0, 1.18, 0);

      const dome = MeshBuilder.CreateSphere(
        `botDome-${ob.id}`,
        { diameter: 1.05, segments: 10 },
        scene
      );
      dome.parent = headTurret;
      dome.material = botArmorMat;

      const visor = MeshBuilder.CreateBox(
        `botVisor-${ob.id}`,
        { width: 0.78, height: 0.2, depth: 0.35 },
        scene
      );
      visor.parent = headTurret;
      visor.position.set(0, 0.06, -0.36);
      visor.material = botGlowMat;

      for (const side of [-1, 1]) {
        const pod = MeshBuilder.CreateCylinder(
          `botPod-${ob.id}-${side}`,
          { diameter: 0.44, height: 0.9, tessellation: 8 },
          scene
        );
        pod.rotation.x = Math.PI / 2;
        pod.parent = obNode;
        pod.position.set(side * 1.15, 0.65, 0);
        pod.material = botArmorMat;

        const thruster = MeshBuilder.CreateSphere(
          `botGlow-${ob.id}-${side}`,
          { diameter: 0.28, segments: 6 },
          scene
        );
        thruster.parent = obNode;
        thruster.position.set(side * 1.15, 0.35, 0);
        thruster.material = botGlowMat;
      }

      obstacleNodes.set(ob.id, { root: obNode, baseY: ob.y, headNode: headTurret });
    }
  }

  // Mid-Ground Rolling Hills + Layered Distant Mountain Silhouettes
  // Positioned strictly OUTSIDE bounds.maxR + hillRadiusXZ + safetyMargin so ZERO terrain can ever touch the road!
  const hillMat = new PBRMaterial('rollingHillMat', scene);
  hillMat.albedoColor = new Color3(theme.hillColor[0], theme.hillColor[1], theme.hillColor[2]);
  hillMat.roughness = 0.94;
  hillMat.metallic = 0.02;

  const hillBaseRadius = 48;
  const hillMaster = MeshBuilder.CreateIcoSphere(
    'rollingHillMaster',
    { radius: hillBaseRadius, subdivisions: 1, flat: true },
    scene
  );
  hillMaster.isVisible = false;
  hillMaster.parent = root;
  hillMaster.material = hillMat;

  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2;
    const scaleXZ = 1.6 + (i % 3) * 0.3;
    const radiusXZ = hillBaseRadius * scaleXZ;
    const dist = bounds.maxR + radiusXZ + 115 + (i % 3) * 45;
    const hx = bounds.cx + Math.cos(ang) * dist;
    const hz = bounds.cz + Math.sin(ang) * dist;
    if (!isClearOfTrack(hx, hz, radiusXZ, 55)) continue;
    placedProps.push({ name: `hill-${i}`, kind: 'hill', x: hx, y: 0, z: hz, radiusXZ });
    const h = hillMaster.createInstance(`hill-${i}`);
    h.parent = root;
    h.position.set(hx, -8 + (i % 4) * 5, hz);
    h.scaling.set(scaleXZ, 0.55 + (i % 4) * 0.14, scaleXZ * 0.92);
    h.rotation.y = ang;
    h.freezeWorldMatrix();
  }

  const peakBaseRadius = 64;
  const peakMaster = MeshBuilder.CreateIcoSphere(
    'scenicPeakMaster',
    { radius: peakBaseRadius, subdivisions: 1, flat: true },
    scene
  );
  peakMaster.isVisible = false;
  peakMaster.parent = root;
  const peakMat = new PBRMaterial('scenicPeakMat', scene);
  peakMat.albedoColor =
    level.environment === 'mountain'
      ? new Color3(0.42, 0.48, 0.56)
      : new Color3(theme.hillColor[0] * 0.9, theme.hillColor[1] * 0.92, theme.hillColor[2] * 1.15);
  peakMat.roughness = 0.9;
  peakMaster.material = peakMat;

  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2 + 0.14;
    const scaleXZ = 1.5 + (i % 3) * 0.35;
    const radiusXZ = peakBaseRadius * scaleXZ;
    const dist = bounds.maxR + radiusXZ + 280 + (i % 3) * 65;
    const px = bounds.cx + Math.cos(ang) * dist;
    const pz = bounds.cz + Math.sin(ang) * dist;
    if (!isClearOfTrack(px, pz, radiusXZ, 80)) continue;
    placedProps.push({ name: `peak-${i}`, kind: 'peak', x: px, y: 0, z: pz, radiusXZ });
    const inst = peakMaster.createInstance(`peak-${i}`);
    inst.parent = root;
    inst.position.set(px, 18 + (i % 5) * 10, pz);
    inst.scaling.set(scaleXZ, 1.1 + (i % 4) * 0.45, scaleXZ * 0.94);
    inst.rotation.y = ang;
    inst.freezeWorldMatrix();
  }

  // Pit Lane Control Tower opposite main grandstand (outside guardrail)
  const towerGlassMat = new PBRMaterial('towerGlassMat', scene);
  towerGlassMat.albedoColor = new Color3(0.16, 0.32, 0.48);
  towerGlassMat.metallic = 0.72;
  towerGlassMat.roughness = 0.14;

  const pitBuilding = MeshBuilder.CreateBox('pitBuilding', { width: 10, height: 6.2, depth: 38 }, scene);
  pitBuilding.parent = root;
  pitBuilding.position.set(
    startSample.x + startRx * (railDist + 12.5),
    startSample.y + 3.0,
    startSample.z + startRz * (railDist + 12.5)
  );
  pitBuilding.rotation.y = startAngle;
  pitBuilding.material = standMat;
  pitBuilding.freezeWorldMatrix();

  const controlTower = MeshBuilder.CreateBox('controlTower', { width: 6.5, height: 15, depth: 7.5 }, scene);
  controlTower.parent = root;
  controlTower.position.set(
    startSample.x + startRx * (railDist + 14.5),
    startSample.y + 7.5,
    startSample.z + startRz * (railDist + 14.5) + 12
  );
  controlTower.rotation.y = startAngle;
  controlTower.material = standMat;
  controlTower.freezeWorldMatrix();

  const towerWindow = MeshBuilder.CreateBox('towerWindow', { width: 7.1, height: 2.8, depth: 8.1 }, scene);
  towerWindow.parent = root;
  towerWindow.position.set(
    startSample.x + startRx * (railDist + 14.5),
    startSample.y + 13.0,
    startSample.z + startRz * (railDist + 14.5) + 12
  );
  towerWindow.rotation.y = startAngle;
  towerWindow.material = towerGlassMat;
  towerWindow.freezeWorldMatrix();

  // Development-only Debug Overlay (hidden by default; toggle with F9)
  const debugRoot = new TransformNode('trackDebugOverlay', scene);
  debugRoot.parent = root;
  debugRoot.setEnabled(false);

  const centerPts = samples.map((s) => new Vector3(s.x, s.y + 0.35, s.z));
  centerPts.push(centerPts[0]);
  const centerLine = MeshBuilder.CreateLines('dbgCenterline', { points: centerPts }, scene);
  centerLine.color = new Color3(0.2, 0.85, 1.0);
  centerLine.parent = debugRoot;

  for (const [label, arr] of [
    ['dbgLeftRoad', leftEdge],
    ['dbgRightRoad', rightEdge],
    ['dbgLeftBarrier', leftRailBot],
    ['dbgRightBarrier', rightRailBot],
  ] as Array<[string, Vector3[]]>) {
    const line = MeshBuilder.CreateLines(
      label,
      { points: arr.map((p) => new Vector3(p.x, p.y + 0.25, p.z)) },
      scene
    );
    line.color = label.includes('Barrier') ? new Color3(1.0, 0.65, 0.1) : new Color3(1, 1, 1);
    line.parent = debugRoot;
  }

  // Run automated pre-race TrackValidator checks
  const validation = validateRaceTrack(level, samples, placedProps, groundY);
  if (!validation.valid) {
    console.error(`[ApexCircuit TrackValidator] Issues detected on ${level.id}:`, validation.errors);
  }

  return {
    root,
    samples,
    totalLength,
    validation,
    checkpointGates,
    obstacleManager,
    obstacles: obstacleManager.bodies,
    sunLight,
    hemiLight,
    shadowGen,
    highlightCheckpoint(activeCpIdx: number) {
      checkpointGates.forEach((g, idx) => {
        if (idx === activeCpIdx) {
          g.material.diffuseColor = new Color3(0.22, 0.82, 1.0);
          g.material.emissiveColor = new Color3(0.08, 0.45, 0.72);
          g.material.alpha = 0.56;
        } else {
          g.material.diffuseColor = new Color3(0.2, 0.34, 0.55);
          g.material.emissiveColor = new Color3(0.04, 0.08, 0.16);
          g.material.alpha = 0.12;
        }
      });
    },
    syncObstacles(elapsedSec: number) {
      obstacleManager.update(elapsedSec);
      for (const ob of obstacleManager.bodies) {
        const visual = obstacleNodes.get(ob.id);
        if (!visual) continue;
        const bob = ob.kind === 'bot' ? Math.sin(elapsedSec * 4.5 + ob.phaseOffset) * 0.14 : 0;
        visual.root.position.set(ob.x, visual.baseY + bob, ob.z);
        if (visual.headNode) {
          visual.headNode.rotation.y = Math.sin(elapsedSec * 2.4 + ob.phaseOffset) * 0.65;
        }
      }
    },
    setDebugVisible(visible: boolean) {
      debugRoot.setEnabled(visible);
    },
    dispose() {
      scene.environmentTexture = null;
      envTex.dispose();
      skyDomeTex.dispose();
      grassTex.dispose();
      gravelTex.dispose();
      asphaltTex.dispose();
      curbTex.dispose();
      checkeredTex.dispose();
      bannerTex.dispose();
      sponsorTex.dispose();
      markerTex.dispose();
      shadowGen?.dispose();
      root.dispose(false, true);
    },
  };
}
