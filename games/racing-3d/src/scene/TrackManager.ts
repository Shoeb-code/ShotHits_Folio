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
import { ENVIRONMENT_THEMES, buildClosedSplineSamples } from '../levels/levelConfig.js';
import type { RaceLevel, SplineSample } from '../types.js';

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

function createAsphaltTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('asphaltTex', { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext();

  ctx.fillStyle = '#19202B';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle realistic mineral aggregate grain
  for (let i = 0; i < 4200; i++) {
    const x = (i * 73) % 512;
    const y = (i * 197) % 512;
    const shade = 24 + ((i * 31) % 24);
    ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp track edge shoulders
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(14, 0, 10, 512);
  ctx.fillRect(488, 0, 10, 512);

  // Subtle racing centerline dashes
  ctx.fillStyle = '#38BDF8';
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(252, y, 8, 36);
  }

  tex.update();
  tex.wrapU = 1;
  tex.wrapV = 1;
  tex.uScale = 1;
  tex.vScale = 18;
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
  ctx.font = 'bold 46px sans-serif';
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

  const root = new TransformNode(`trackRoot-${level.id}`, scene);

  const hemiLight = new HemisphericLight('trackHemi', new Vector3(0, 1, 0), scene);
  hemiLight.intensity = theme.hemiIntensity;
  hemiLight.diffuse = new Color3(0.82, 0.9, 1);
  hemiLight.groundColor = new Color3(0.1, 0.14, 0.2);

  const sunLight = new DirectionalLight(
    'trackSun',
    new Vector3(theme.sunDirection[0], theme.sunDirection[1], theme.sunDirection[2]),
    scene
  );
  sunLight.position = new Vector3(95, 145, 85);
  sunLight.diffuse = new Color3(theme.sunColor[0], theme.sunColor[1], theme.sunColor[2]);
  sunLight.intensity = theme.sunIntensity;

  let shadowGen: ShadowGenerator | null = null;
  if (shadowsEnabled) {
    const sg = new ShadowGenerator(quality === 'high' ? 1024 : 512, sunLight);
    sg.useBlurExponentialShadowMap = true;
    sg.blurKernel = 16;
    shadowGen = sg;
  }

  // Terrain floor
  const ground = MeshBuilder.CreateGround('circuitGround', { width: 620, height: 620 }, scene);
  ground.parent = root;
  ground.position.y = -0.08;
  const groundMat = new StandardMaterial('circuitGroundMat', scene);
  groundMat.diffuseColor = new Color3(theme.groundColor[0], theme.groundColor[1], theme.groundColor[2]);
  groundMat.specularColor = Color3.Black();
  ground.material = groundMat;
  ground.receiveShadows = true;

  // Build spline samples & smooth ribbon road
  const { samples, totalLength } = buildClosedSplineSamples(level.waypoints, 14);
  const halfW = level.roadWidth * 0.5;
  const leftEdge: Vector3[] = [];
  const rightEdge: Vector3[] = [];
  const leftCurbInner: Vector3[] = [];
  const leftCurbOuter: Vector3[] = [];
  const rightCurbInner: Vector3[] = [];
  const rightCurbOuter: Vector3[] = [];

  for (let i = 0; i <= samples.length; i++) {
    const s = samples[i % samples.length];
    const rx = s.tz;
    const rz = -s.tx;
    leftEdge.push(new Vector3(s.x - rx * halfW, s.y + 0.04, s.z - rz * halfW));
    rightEdge.push(new Vector3(s.x + rx * halfW, s.y + 0.04, s.z + rz * halfW));

    leftCurbInner.push(new Vector3(s.x - rx * (halfW + 0.05), s.y + 0.06, s.z - rz * (halfW + 0.05)));
    leftCurbOuter.push(new Vector3(s.x - rx * (halfW + 1.3), s.y + 0.2, s.z - rz * (halfW + 1.3)));

    rightCurbInner.push(new Vector3(s.x + rx * (halfW + 0.05), s.y + 0.06, s.z + rz * (halfW + 0.05)));
    rightCurbOuter.push(new Vector3(s.x + rx * (halfW + 1.3), s.y + 0.2, s.z + rz * (halfW + 1.3)));
  }

  const asphaltTex = createAsphaltTexture(scene);
  const roadMat = new PBRMaterial('asphaltPbrMat', scene);
  roadMat.albedoTexture = asphaltTex;
  roadMat.roughness = 0.72;
  roadMat.metallic = 0.08;

  const roadRibbon = MeshBuilder.CreateRibbon(
    'roadRibbon',
    { pathArray: [leftEdge, rightEdge], sideOrientation: Mesh.DOUBLESIDE },
    scene
  );
  roadRibbon.parent = root;
  roadRibbon.material = roadMat;
  roadRibbon.receiveShadows = true;

  const curbMat = new PBRMaterial('curbPbrMat', scene);
  curbMat.albedoColor = new Color3(theme.curbColor[0], theme.curbColor[1], theme.curbColor[2]);
  curbMat.emissiveColor = new Color3(theme.curbColor[0] * 0.22, theme.curbColor[1] * 0.22, theme.curbColor[2] * 0.25);
  curbMat.roughness = 0.45;
  curbMat.metallic = 0.25;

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

  // Instanced Guardrail Posts & Lighting Poles along outer perimeter
  const postMaster = MeshBuilder.CreateBox('railPostMaster', { width: 0.45, height: 1.05, depth: 0.45 }, scene);
  postMaster.isVisible = false;
  const postMat = new PBRMaterial('railPostMat', scene);
  postMat.albedoColor = new Color3(0.32, 0.38, 0.46);
  postMat.metallic = 0.65;
  postMat.roughness = 0.38;
  postMaster.material = postMat;
  postMaster.parent = root;

  const poleMaster = MeshBuilder.CreateCylinder('lampPoleMaster', { diameter: 0.35, height: 8.5, tessellation: 8 }, scene);
  poleMaster.isVisible = false;
  poleMaster.material = postMat;
  poleMaster.parent = root;

  const lampGlowMat = new StandardMaterial('lampGlowMat', scene);
  lampGlowMat.emissiveColor = new Color3(0.55, 0.88, 1.0);
  lampGlowMat.diffuseColor = new Color3(0.8, 0.95, 1.0);

  const lampHeadMaster = MeshBuilder.CreateBox('lampHeadMaster', { width: 1.4, height: 0.3, depth: 0.6 }, scene);
  lampHeadMaster.isVisible = false;
  lampHeadMaster.material = lampGlowMat;
  lampHeadMaster.parent = root;

  const railOffset = halfW + 3.4;
  for (let i = 0; i < samples.length; i += 2) {
    const s = samples[i];
    const rx = s.tz;
    const rz = -s.tx;
    const ang = Math.atan2(s.tx, s.tz);

    for (const side of [-1, 1]) {
      const post = postMaster.createInstance(`rp-${i}-${side}`);
      post.parent = root;
      post.position.set(s.x + side * rx * railOffset, s.y + 0.5, s.z + side * rz * railOffset);
      post.rotation.y = ang;
      post.freezeWorldMatrix();
    }

    if (i % 10 === 0) {
      const side = (i / 10) % 2 === 0 ? 1 : -1;
      const px = s.x + side * rx * (railOffset + 1.2);
      const pz = s.z + side * rz * (railOffset + 1.2);
      const pole = poleMaster.createInstance(`lp-${i}`);
      pole.parent = root;
      pole.position.set(px, s.y + 4.2, pz);
      pole.freezeWorldMatrix();

      const head = lampHeadMaster.createInstance(`lh-${i}`);
      head.parent = root;
      head.position.set(px - side * rx * 0.5, s.y + 8.3, pz - side * rz * 0.5);
      head.rotation.y = ang;
      head.freezeWorldMatrix();
    }
  }

  // Start / Finish Gantry + Checkpoints (evenly spaced along spline)
  const gantryMat = new PBRMaterial('gantryMat', scene);
  gantryMat.albedoColor = new Color3(0.12, 0.16, 0.22);
  gantryMat.metallic = 0.7;
  gantryMat.roughness = 0.3;

  const bannerTex = createBannerTexture(scene, 'APEX CIRCUIT');
  const bannerMat = new StandardMaterial('gantryBannerMat', scene);
  bannerMat.diffuseTexture = bannerTex;
  bannerMat.emissiveTexture = bannerTex;

  const startSample = samples[0];
  const startAngle = Math.atan2(startSample.tx, startSample.tz);
  const startRx = startSample.tz;
  const startRz = -startSample.tx;

  for (const side of [-1, 1]) {
    const leg = MeshBuilder.CreateBox(`gantryLeg-${side}`, { width: 1.1, height: 8.2, depth: 1.1 }, scene);
    leg.parent = root;
    leg.position.set(
      startSample.x + side * startRx * (halfW + 1.8),
      startSample.y + 4.1,
      startSample.z + side * startRz * (halfW + 1.8)
    );
    leg.rotation.y = startAngle;
    leg.material = gantryMat;
  }

  const bridge = MeshBuilder.CreateBox(
    'gantryBridge',
    { width: level.roadWidth + 4.8, height: 1.9, depth: 1.3 },
    scene
  );
  bridge.parent = root;
  bridge.position.set(startSample.x, startSample.y + 7.6, startSample.z);
  bridge.rotation.y = startAngle;
  bridge.material = bannerMat;

  // Grandstands flanking Start/Finish straight
  const standMat = new PBRMaterial('standMat', scene);
  standMat.albedoColor = new Color3(0.15, 0.2, 0.28);
  standMat.roughness = 0.6;
  const grandstand = MeshBuilder.CreateBox('grandstand', { width: 8, height: 7, depth: 42 }, scene);
  grandstand.parent = root;
  grandstand.position.set(
    startSample.x - startRx * (halfW + 11.5),
    startSample.y + 3.5,
    startSample.z - startRz * (halfW + 11.5)
  );
  grandstand.rotation.y = startAngle;
  grandstand.material = standMat;
  grandstand.freezeWorldMatrix();

  // Checkpoints (8 checkpoints around track starting at index 0)
  const checkpointGates: ActiveTrackObjects['checkpointGates'] = [];
  const cpCount = 8;
  for (let c = 0; c < cpCount; c++) {
    const sIdx = Math.floor((c / cpCount) * samples.length);
    const s = samples[sIdx];
    const ang = Math.atan2(s.tx, s.tz);
    const gateMat = new StandardMaterial(`cpGateMat-${c}`, scene);
    gateMat.diffuseColor = new Color3(0.1, 0.65, 0.98);
    gateMat.emissiveColor = new Color3(0.06, 0.3, 0.5);
    gateMat.alpha = 0.35;

    const gate = MeshBuilder.CreateBox(
      `cpGate-${c}`,
      { width: level.roadWidth - 0.8, height: 4.4, depth: 0.45 },
      scene
    );
    gate.parent = root;
    gate.position.set(s.x, s.y + 2.25, s.z);
    gate.rotation.y = ang;
    gate.material = gateMat;
    gate.isPickable = false;
    checkpointGates.push({ sampleIndex: sIdx, mesh: gate, material: gateMat });
  }

  // Track Obstacles (chicane cones/barriers defined per level)
  const obstacles: ActiveTrackObjects['obstacles'] = [];
  const obsMat = new PBRMaterial('obsMat', scene);
  obsMat.albedoColor = new Color3(0.95, 0.55, 0.08);
  obsMat.roughness = 0.35;

  level.obstacles.forEach((ob, idx) => {
    const s = samples[ob.sampleIndex % samples.length];
    const rx = s.tz;
    const rz = -s.tx;
    const ox = s.x + rx * ob.lateralOffset;
    const oz = s.z + rz * ob.lateralOffset;
    const cone = MeshBuilder.CreateCylinder(
      `obs-${idx}`,
      { diameterTop: 0.7, diameterBottom: 1.5, height: 1.35, tessellation: 12 },
      scene
    );
    cone.parent = root;
    cone.position.set(ox, s.y + 0.68, oz);
    cone.material = obsMat;
    obstacles.push({ x: ox, y: s.y, z: oz, radius: 1.1 });
  });

  // Scenic Peripheral Environment (Mountains / Skyline Towers / Trees via instancing)
  const peakMaster = MeshBuilder.CreateCylinder(
    'scenicPeakMaster',
    { diameterTop: 2.2, diameterBottom: 24, height: 34, tessellation: 6 },
    scene
  );
  peakMaster.isVisible = false;
  peakMaster.parent = root;
  const peakMat = new StandardMaterial('scenicPeakMat', scene);
  peakMat.diffuseColor = new Color3(
    theme.groundColor[0] * 1.45,
    theme.groundColor[1] * 1.5,
    theme.groundColor[2] * 1.65
  );
  peakMat.specularColor = Color3.Black();
  peakMaster.material = peakMat;

  for (let i = 0; i < 20; i++) {
    const ang = (i / 20) * Math.PI * 2;
    const dist = 215 + (i % 3) * 28;
    const inst = peakMaster.createInstance(`peak-${i}`);
    inst.parent = root;
    inst.position.set(70 + Math.cos(ang) * dist, 12 + (i % 4) * 4, Math.sin(ang) * dist);
    inst.scaling.set(1 + (i % 3) * 0.25, 0.8 + (i % 4) * 0.35, 1 + (i % 2) * 0.3);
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
          g.material.alpha = 0.62;
        } else {
          g.material.diffuseColor = new Color3(0.2, 0.34, 0.55);
          g.material.emissiveColor = new Color3(0.04, 0.08, 0.16);
          g.material.alpha = 0.16;
        }
      });
    },
    dispose() {
      asphaltTex.dispose();
      bannerTex.dispose();
      shadowGen?.dispose();
      root.dispose(false, true);
    },
  };
}
