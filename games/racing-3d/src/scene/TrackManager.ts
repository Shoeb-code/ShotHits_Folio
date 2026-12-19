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
import { ENVIRONMENT_THEMES, buildClosedSplineSamples } from '../levels/levelConfig.js';
import type { EnvironmentThemeId, RaceLevel, SplineSample } from '../types.js';

export interface ActiveTrackObjects {
  root: TransformNode;
  samples: SplineSample[];
  totalLength: number;
  checkpointGates: Array<{ sampleIndex: number; mesh: Mesh; material: StandardMaterial }>;
  obstacleManager: ObstacleManager;
  obstacles: DynamicObstacleBody[];
  sunLight: DirectionalLight;
  hemiLight: HemisphericLight;
  shadowGen: ShadowGenerator | null;
  highlightCheckpoint(activeCheckpointIdx: number): void;
  syncObstacles(elapsedSec: number): void;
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

  const hemiLight = new HemisphericLight('trackHemi', new Vector3(0, 1, 0), scene);
  hemiLight.intensity = theme.hemiIntensity;
  hemiLight.diffuse = new Color3(0.84, 0.92, 1);
  hemiLight.groundColor = new Color3(0.12, 0.16, 0.22);

  const sunLight = new DirectionalLight(
    'trackSun',
    new Vector3(theme.sunDirection[0], theme.sunDirection[1], theme.sunDirection[2]),
    scene
  );
  sunLight.position = new Vector3(140, 210, 120);
  sunLight.diffuse = new Color3(theme.sunColor[0], theme.sunColor[1], theme.sunColor[2]);
  sunLight.intensity = theme.sunIntensity;

  let shadowGen: ShadowGenerator | null = null;
  if (shadowsEnabled) {
    const sg = new ShadowGenerator(quality === 'high' ? 1024 : 512, sunLight);
    sg.useBlurExponentialShadowMap = true;
    sg.blurKernel = 12;
    shadowGen = sg;
  }

  // Wide Terrain Floor covering Grand Prix perimeter
  const ground = MeshBuilder.CreateGround('circuitGround', { width: 1200, height: 1200 }, scene);
  ground.parent = root;
  ground.position.set(140, -0.25, 20);
  const groundMat = new StandardMaterial('circuitGroundMat', scene);
  groundMat.diffuseColor = new Color3(theme.groundColor[0], theme.groundColor[1], theme.groundColor[2]);
  groundMat.specularColor = Color3.Black();
  ground.material = groundMat;
  ground.receiveShadows = true;

  // Build spline samples & smooth ribbon road + striped curbs + continuous guardrails synced to TrackBoundaryManager
  const { samples, totalLength } = buildClosedSplineSamples(level.waypoints, 18);
  const boundaryMgr = new TrackBoundaryManager(level.roadWidth);
  const halfW = boundaryMgr.halfRoad;
  const railDist = boundaryMgr.guardrailVisualOffset;
  const leftEdge: Vector3[] = [];
  const rightEdge: Vector3[] = [];
  const leftCurbInner: Vector3[] = [];
  const leftCurbOuter: Vector3[] = [];
  const rightCurbInner: Vector3[] = [];
  const rightCurbOuter: Vector3[] = [];
  const leftRailBot: Vector3[] = [];
  const leftRailTop: Vector3[] = [];
  const rightRailBot: Vector3[] = [];
  const rightRailTop: Vector3[] = [];

  for (let i = 0; i <= samples.length; i++) {
    const s = samples[i % samples.length];
    const rx = s.tz;
    const rz = -s.tx;
    leftEdge.push(new Vector3(s.x - rx * halfW, s.y + 0.03, s.z - rz * halfW));
    rightEdge.push(new Vector3(s.x + rx * halfW, s.y + 0.03, s.z + rz * halfW));

    leftCurbInner.push(new Vector3(s.x - rx * (halfW + 0.02), s.y + 0.04, s.z - rz * (halfW + 0.02)));
    leftCurbOuter.push(new Vector3(s.x - rx * (railDist + 0.08), s.y + 0.14, s.z - rz * (railDist + 0.08)));

    rightCurbInner.push(new Vector3(s.x + rx * (halfW + 0.02), s.y + 0.04, s.z + rz * (halfW + 0.02)));
    rightCurbOuter.push(new Vector3(s.x + rx * (railDist + 0.08), s.y + 0.14, s.z + rz * (railDist + 0.08)));

    leftRailBot.push(new Vector3(s.x - rx * railDist, s.y + 0.36, s.z - rz * railDist));
    leftRailTop.push(new Vector3(s.x - rx * railDist, s.y + 1.02, s.z - rz * railDist));
    rightRailBot.push(new Vector3(s.x + rx * railDist, s.y + 0.36, s.z + rz * railDist));
    rightRailTop.push(new Vector3(s.x + rx * railDist, s.y + 1.02, s.z + rz * railDist));
  }

  const asphaltTex = createAsphaltTexture(scene);
  const roadMat = new PBRMaterial('asphaltPbrMat', scene);
  roadMat.albedoTexture = asphaltTex;
  roadMat.roughness = 0.68;
  roadMat.metallic = 0.08;

  const roadRibbon = MeshBuilder.CreateRibbon(
    'roadRibbon',
    { pathArray: [leftEdge, rightEdge], sideOrientation: Mesh.DOUBLESIDE },
    scene
  );
  roadRibbon.parent = root;
  roadRibbon.material = roadMat;
  roadRibbon.receiveShadows = true;

  const curbTex = createCurbTexture(scene, theme.curbPrimary, theme.curbSecondary);
  const curbMat = new PBRMaterial('curbPbrMat', scene);
  curbMat.albedoTexture = curbTex;
  curbMat.roughness = 0.45;
  curbMat.metallic = 0.15;

  for (const [idx, pair] of [
    [leftCurbInner, leftCurbOuter],
    [rightCurbOuter, rightCurbInner],
  ].entries()) {
    const curb = MeshBuilder.CreateRibbon(
      `curbRibbon-${idx}`,
      { pathArray: pair, sideOrientation: Mesh.DOUBLESIDE },
      scene
    );
    curb.parent = root;
    curb.material = curbMat;
    curb.receiveShadows = true;
  }

  // Continuous Metallic Safety Guardrails
  const railMat = new PBRMaterial('guardrailSteelMat', scene);
  railMat.albedoColor = new Color3(0.55, 0.62, 0.72);
  railMat.metallic = 0.78;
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

  // Instanced Guardrail Support Posts, Light Poles & Trackside Trees/Rocks
  const postMaster = MeshBuilder.CreateBox('railPostMaster', { width: 0.35, height: 1.0, depth: 0.35 }, scene);
  postMaster.isVisible = false;
  postMaster.parent = root;
  postMaster.material = railMat;

  const poleMaster = MeshBuilder.CreateCylinder('lampPoleMaster', { diameter: 0.34, height: 9.2, tessellation: 8 }, scene);
  poleMaster.isVisible = false;
  poleMaster.parent = root;
  poleMaster.material = railMat;

  const lampGlowMat = new StandardMaterial('lampGlowMat', scene);
  lampGlowMat.emissiveColor = new Color3(0.65, 0.92, 1.0);
  lampGlowMat.diffuseColor = new Color3(0.85, 0.96, 1.0);

  const lampHeadMaster = MeshBuilder.CreateBox('lampHeadMaster', { width: 1.6, height: 0.28, depth: 0.65 }, scene);
  lampHeadMaster.isVisible = false;
  lampHeadMaster.parent = root;
  lampHeadMaster.material = lampGlowMat;

  const treeTrunkMaster = MeshBuilder.CreateCylinder('treeTrunk', { diameter: 0.7, height: 3.0, tessellation: 6 }, scene);
  treeTrunkMaster.isVisible = false;
  treeTrunkMaster.parent = root;
  const trunkMat = new StandardMaterial('trunkMat', scene);
  trunkMat.diffuseColor = new Color3(0.22, 0.16, 0.12);
  trunkMat.specularColor = Color3.Black();
  treeTrunkMaster.material = trunkMat;

  const treeCrownMaster = MeshBuilder.CreateCylinder('treeCrown', { diameterTop: 0.4, diameterBottom: 4.8, height: 8.5, tessellation: 7 }, scene);
  treeCrownMaster.isVisible = false;
  treeCrownMaster.parent = root;
  const crownMat = new StandardMaterial('crownMat', scene);
  crownMat.diffuseColor =
    level.environment === 'night'
      ? new Color3(0.06, 0.14, 0.16)
      : new Color3(0.08, 0.24, 0.18);
  crownMat.specularColor = Color3.Black();
  treeCrownMaster.material = crownMat;

  const railOffset = railDist + 0.15;
  for (let i = 0; i < samples.length; i += 3) {
    const s = samples[i];
    const rx = s.tz;
    const rz = -s.tx;
    const ang = Math.atan2(s.tx, s.tz);

    for (const side of [-1, 1]) {
      const post = postMaster.createInstance(`rp-${i}-${side}`);
      post.parent = root;
      post.position.set(s.x + side * rx * railOffset, s.y + 0.45, s.z + side * rz * railOffset);
      post.rotation.y = ang;
      post.freezeWorldMatrix();
    }

    if (i % 12 === 0) {
      const side = (i / 12) % 2 === 0 ? 1 : -1;
      const px = s.x + side * rx * (railOffset + 1.4);
      const pz = s.z + side * rz * (railOffset + 1.4);
      const pole = poleMaster.createInstance(`lp-${i}`);
      pole.parent = root;
      pole.position.set(px, s.y + 4.5, pz);
      pole.freezeWorldMatrix();

      const head = lampHeadMaster.createInstance(`lh-${i}`);
      head.parent = root;
      head.position.set(px - side * rx * 0.55, s.y + 9.0, pz - side * rz * 0.55);
      head.rotation.y = ang;
      head.freezeWorldMatrix();
    }

    if (i % 9 === 0) {
      const side = i % 18 === 0 ? -1 : 1;
      const tx = s.x + side * rx * (railOffset + 12 + (i % 5) * 2.5);
      const tz = s.z + side * rz * (railOffset + 12 + (i % 5) * 2.5);
      const trunk = treeTrunkMaster.createInstance(`tr-${i}`);
      trunk.parent = root;
      trunk.position.set(tx, s.y + 1.2, tz);
      trunk.freezeWorldMatrix();

      const crown = treeCrownMaster.createInstance(`tc-${i}`);
      crown.parent = root;
      crown.position.set(tx, s.y + 6.2, tz);
      crown.freezeWorldMatrix();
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
  finishStrip.position.set(startSample.x, startSample.y + 0.06, startSample.z);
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
      startSample.x + side * startRx * (halfW + 1.9),
      startSample.y + 4.4,
      startSample.z + side * startRz * (halfW + 1.9)
    );
    leg.rotation.y = startAngle;
    leg.material = gantryMat;
  }

  const bridge = MeshBuilder.CreateBox(
    'gantryBridge',
    { width: level.roadWidth + 5.0, height: 2.0, depth: 1.4 },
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
    const board = MeshBuilder.CreateBox(`adBoard-${b}`, { width: 1.2, height: 3.4, depth: 14 }, scene);
    board.parent = root;
    board.position.set(
      bs.x + sign * bRx * (railOffset + 4.5),
      bs.y + 2.2,
      bs.z + sign * bRz * (railOffset + 4.5)
    );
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
        lPts.push(new Vector3(s.x - rx * (halfW - 0.5), s.y + 0.055, s.z - rz * (halfW - 0.5)));
        rPts.push(new Vector3(s.x + rx * (halfW - 0.5), s.y + 0.055, s.z + rz * (halfW - 0.5)));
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

  // Peripheral Mountain Peaks / Stadium Skyline (instanced far outside track loop)
  const peakMaster = MeshBuilder.CreateCylinder(
    'scenicPeakMaster',
    { diameterTop: 4.0, diameterBottom: 56, height: 75, tessellation: 6 },
    scene
  );
  peakMaster.isVisible = false;
  peakMaster.parent = root;
  const peakMat = new StandardMaterial('scenicPeakMat', scene);
  peakMat.diffuseColor = new Color3(
    theme.groundColor[0] * 1.6,
    theme.groundColor[1] * 1.65,
    theme.groundColor[2] * 1.8
  );
  peakMat.specularColor = Color3.Black();
  peakMaster.material = peakMat;

  for (let i = 0; i < 22; i++) {
    const ang = (i / 22) * Math.PI * 2;
    const dist = 460 + (i % 3) * 45;
    const inst = peakMaster.createInstance(`peak-${i}`);
    inst.parent = root;
    inst.position.set(140 + Math.cos(ang) * dist, 28 + (i % 4) * 8, 20 + Math.sin(ang) * dist);
    inst.scaling.set(1.2 + (i % 3) * 0.3, 0.8 + (i % 4) * 0.35, 1.2 + (i % 2) * 0.3);
    inst.freezeWorldMatrix();
  }

  return {
    root,
    samples,
    totalLength,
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
    dispose() {
      scene.environmentTexture = null;
      envTex.dispose();
      asphaltTex.dispose();
      curbTex.dispose();
      checkeredTex.dispose();
      bannerTex.dispose();
      sponsorTex.dispose();
      shadowGen?.dispose();
      root.dispose(false, true);
    },
  };
}
