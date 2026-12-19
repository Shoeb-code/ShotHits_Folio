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
import { ENVIRONMENT_THEMES, buildClosedSplineSamples } from '../levels/levelConfig.js';
import type { EnvironmentThemeId, RaceLevel, SplineSample } from '../types.js';

export interface ActiveTrackObjects {
  root: TransformNode;
  samples: SplineSample[];
  totalLength: number;
  checkpointGates: Array<{ sampleIndex: number; mesh: Mesh; material: StandardMaterial }>;
  obstacles: Array<{ x: number; y: number; z: number; radius: number }>;
  sunLight: DirectionalLight;
  hemiLight: HemisphericLight;
  shadowGen: ShadowGenerator | null;
  highlightCheckpoint(activeCheckpointIdx: number): void;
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

  // Build spline samples & smooth ribbon road + striped curbs + continuous guardrails
  const { samples, totalLength } = buildClosedSplineSamples(level.waypoints, 18);
  const halfW = level.roadWidth * 0.5;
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

    leftCurbInner.push(new Vector3(s.x - rx * (halfW + 0.04), s.y + 0.05, s.z - rz * (halfW + 0.04)));
    leftCurbOuter.push(new Vector3(s.x - rx * (halfW + 1.45), s.y + 0.18, s.z - rz * (halfW + 1.45)));

    rightCurbInner.push(new Vector3(s.x + rx * (halfW + 0.04), s.y + 0.05, s.z + rz * (halfW + 0.04)));
    rightCurbOuter.push(new Vector3(s.x + rx * (halfW + 1.45), s.y + 0.18, s.z + rz * (halfW + 1.45)));

    const railDist = halfW + 3.15;
    leftRailBot.push(new Vector3(s.x - rx * railDist, s.y + 0.42, s.z - rz * railDist));
    leftRailTop.push(new Vector3(s.x - rx * railDist, s.y + 0.96, s.z - rz * railDist));
    rightRailBot.push(new Vector3(s.x + rx * railDist, s.y + 0.42, s.z + rz * railDist));
    rightRailTop.push(new Vector3(s.x + rx * railDist, s.y + 0.96, s.z + rz * railDist));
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

  const railOffset = halfW + 3.25;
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

  // Track Obstacles (chicane cones/pylons)
  const obstacles: ActiveTrackObjects['obstacles'] = [];
  const obsMat = new PBRMaterial('obsMat', scene);
  obsMat.albedoColor = new Color3(0.95, 0.52, 0.08);
  obsMat.roughness = 0.32;

  level.obstacles.forEach((ob, idx) => {
    const s = samples[ob.sampleIndex % samples.length];
    const rx = s.tz;
    const rz = -s.tx;
    const ox = s.x + rx * ob.lateralOffset;
    const oz = s.z + rz * ob.lateralOffset;
    const cone = MeshBuilder.CreateCylinder(
      `obs-${idx}`,
      { diameterTop: 0.7, diameterBottom: 1.55, height: 1.4, tessellation: 12 },
      scene
    );
    cone.parent = root;
    cone.position.set(ox, s.y + 0.7, oz);
    cone.material = obsMat;
    obstacles.push({ x: ox, y: s.y, z: oz, radius: 1.15 });
  });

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
    obstacles,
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
