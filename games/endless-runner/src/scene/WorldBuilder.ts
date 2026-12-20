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
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { ObstacleKind, PowerUpKind, WorldDefinition } from '../types.js';

export interface BuiltWorldEnv {
  root: TransformNode;
  trackStrips: TransformNode[];
  sceneryNodes: Array<{
    node: TransformNode;
    z: number;
    span: number;
    speedMult: number;
    spinNode?: TransformNode;
  }>;
  obstacleMat: PBRMaterial;
  frameMat: PBRMaterial;
  hazardMat: StandardMaterial;
  overheadMat: PBRMaterial;
  coinMat: PBRMaterial;
  powerUpMats: Record<PowerUpKind, StandardMaterial>;
  buildObstacleMesh(kind: ObstacleKind, laneX: number, zPos: number): TransformNode;
  buildCoinMesh(laneX: number, zPos: number): Mesh;
  buildPowerUpMesh(kind: PowerUpKind, laneX: number, zPos: number): TransformNode;
  dispose(): void;
}

function createDarkSkyCube(scene: Scene, world: WorldDefinition): RawCubeTexture {
  const size = 8;
  const makeFace = (top: [number, number, number], bot: [number, number, number]) => {
    const buf = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const v = y / (size - 1);
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        buf[i] = Math.round(Math.min(255, (top[0] * (1 - v) + bot[0] * v) * 255 * 1.4));
        buf[i + 1] = Math.round(Math.min(255, (top[1] * (1 - v) + bot[1] * v) * 255 * 1.4));
        buf[i + 2] = Math.round(Math.min(255, (top[2] * (1 - v) + bot[2] * v) * 255 * 1.4));
        buf[i + 3] = 255;
      }
    }
    return buf;
  };
  const side = makeFace(world.skyTop, world.laneColor);
  const top = makeFace(world.skyTop, world.skyHorizon);
  const bot = makeFace([0.04, 0.06, 0.1], [0.04, 0.06, 0.1]);
  return new RawCubeTexture(scene, [side, side, top, bot, side, side], size, undefined, undefined, false, false, undefined, null);
}

function createSciFiSkyTex(scene: Scene, world: WorldDefinition): DynamicTexture {
  const tex = new DynamicTexture(`sciSky-${world.slug}`, { width: 512, height: 256 }, scene, false);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  const tc = `rgb(${Math.round(world.skyTop[0] * 255)},${Math.round(world.skyTop[1] * 255)},${Math.round(world.skyTop[2] * 255)})`;
  const hc = `rgb(${Math.round(world.skyHorizon[0] * 255)},${Math.round(world.skyHorizon[1] * 255)},${Math.round(world.skyHorizon[2] * 255)})`;
  g.addColorStop(0, tc);
  g.addColorStop(0.56, hc);
  g.addColorStop(1, hc);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = 'rgba(220,240,255,0.6)';
  for (let i = 0; i < 140; i++) {
    const sx = (i * 89) % 512;
    const sy = (i * 37) % 126;
    ctx.fillRect(sx, sy, i % 9 === 0 ? 2 : 1, i % 9 === 0 ? 2 : 1);
  }
  tex.update();
  return tex;
}

export function buildFuturisticWorld(scene: Scene, world: WorldDefinition): BuiltWorldEnv {
  scene.clearColor = new Color4(world.skyHorizon[0], world.skyHorizon[1], world.skyHorizon[2], 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = new Color3(...world.fogColor);
  scene.fogDensity = 0.0074;

  const envTex = createDarkSkyCube(scene, world);
  scene.environmentTexture = envTex;

  const root = new TransformNode(`worldRoot-${world.slug}`, scene);

  const skyTex = createSciFiSkyTex(scene, world);
  const skyDome = MeshBuilder.CreateSphere(
    'sciSkyDome',
    { diameter: 460, segments: 18, sideOrientation: Mesh.BACKSIDE },
    scene
  );
  skyDome.parent = root;
  const skyMat = new StandardMaterial('sciSkyMat', scene);
  skyMat.emissiveTexture = skyTex;
  skyMat.diffuseColor = Color3.Black();
  skyMat.specularColor = Color3.Black();
  skyMat.disableLighting = true;
  skyDome.material = skyMat;
  skyDome.isPickable = false;

  const hemi = new HemisphericLight('worldHemi', new Vector3(0, 1, 0), scene);
  hemi.intensity = 0.9;
  hemi.diffuse = new Color3(0.84, 0.92, 1.0);
  hemi.groundColor = new Color3(
    world.laneColor[0] * 0.25,
    world.laneColor[1] * 0.25,
    world.laneColor[2] * 0.25
  );

  const sun = new DirectionalLight('worldSun', new Vector3(-0.4, -1, 0.45), scene);
  sun.intensity = 1.5;
  sun.diffuse = new Color3(0.95, 0.98, 1.0);

  // Dark Metallic Track Materials
  const deckMat = new PBRMaterial('deckMat', scene);
  deckMat.albedoColor = new Color3(...world.deckColor);
  deckMat.metallic = world.slug === 'frozen-nexus' ? 0.35 : 0.68;
  deckMat.roughness = world.slug === 'frozen-nexus' ? 0.14 : 0.3;

  const laneMat = new StandardMaterial('laneMat', scene);
  laneMat.diffuseColor = new Color3(...world.laneColor);
  laneMat.emissiveColor = new Color3(
    world.laneColor[0] * 0.72,
    world.laneColor[1] * 0.72,
    world.laneColor[2] * 0.72
  );

  const railMat = new PBRMaterial('railMat', scene);
  railMat.albedoColor = new Color3(...world.railColor);
  railMat.metallic = 0.85;
  railMat.roughness = 0.24;

  const propMatA = new PBRMaterial('propMatA', scene);
  propMatA.albedoColor = new Color3(...world.propPrimary);
  propMatA.metallic = 0.72;
  propMatA.roughness = 0.32;

  const propMatB = new StandardMaterial('propMatB', scene);
  propMatB.diffuseColor = new Color3(...world.propSecondary);
  propMatB.emissiveColor = new Color3(
    world.propSecondary[0] * 0.68,
    world.propSecondary[1] * 0.68,
    world.propSecondary[2] * 0.68
  );

  // Molten lava sea below Lava Core
  if (world.slug === 'lava-core') {
    const lavaSea = MeshBuilder.CreateGround('lavaSea', { width: 320, height: 340 }, scene);
    lavaSea.parent = root;
    lavaSea.position.set(0, -10.5, 72);
    const lavaMat = new StandardMaterial('lavaSeaMat', scene);
    lavaMat.diffuseColor = new Color3(0.95, 0.28, 0.05);
    lavaMat.emissiveColor = new Color3(0.75, 0.22, 0.04);
    lavaSea.material = lavaMat;
  }

  // 10 Looping Metallic Elevated Running Track Modules
  const trackStrips: TransformNode[] = [];
  for (let i = 0; i < 10; i++) {
    const stripRoot = new TransformNode(`strip-${i}`, scene);
    stripRoot.parent = root;
    stripRoot.position.set(0, 0, i * 18);

    const deck = MeshBuilder.CreateBox(`deck-${i}`, { width: 11.2, height: 0.56, depth: 18 }, scene);
    deck.parent = stripRoot;
    deck.position.y = -0.28;
    deck.material = deckMat;

    // Glowing lane lines
    for (const lx of [-1.6, 1.6]) {
      const dash = MeshBuilder.CreateBox(`dash-${i}-${lx}`, { width: 0.12, height: 0.03, depth: 12.5 }, scene);
      dash.parent = stripRoot;
      dash.position.set(lx, 0.02, 0);
      dash.material = laneMat;
    }

    // Metallic safety rails + glowing accent strips
    for (const sx of [-5.45, 5.45]) {
      const rail = MeshBuilder.CreateBox(`rail-${i}-${sx}`, { width: 0.42, height: 0.6, depth: 18 }, scene);
      rail.parent = stripRoot;
      rail.position.set(sx, 0.26, 0);
      rail.material = railMat;

      const glowStrip = MeshBuilder.CreateBox(`gs-${i}-${sx}`, { width: 0.09, height: 0.12, depth: 16 }, scene);
      glowStrip.parent = stripRoot;
      glowStrip.position.set(sx * 0.95, 0.44, 0);
      glowStrip.material = laneMat;
    }

    // World-styled overhead portal arches every 2nd module
    if (i % 2 === 0) {
      for (const sx of [-5.5, 5.5]) {
        const leg = MeshBuilder.CreateBox(`leg-${i}-${sx}`, { width: 0.48, height: 7.4, depth: 0.62 }, scene);
        leg.parent = stripRoot;
        leg.position.set(sx, 3.6, 0);
        leg.material = propMatA;
      }
      const beam = MeshBuilder.CreateBox(`archBeam-${i}`, { width: 11.6, height: 0.46, depth: 0.68 }, scene);
      beam.parent = stripRoot;
      beam.position.set(0, 7.25, 0);
      beam.material = propMatA;

      const strip = MeshBuilder.CreateBox(`archGlow-${i}`, { width: 9.8, height: 0.12, depth: 0.22 }, scene);
      strip.parent = stripRoot;
      strip.position.set(0, 7.0, 0);
      strip.material = propMatB;
    }

    trackStrips.push(stripRoot);
  }

  // Unique 3D Architectural Scenery per Futuristic World
  const sceneryNodes: BuiltWorldEnv['sceneryNodes'] = [];
  for (let i = 0; i < 24; i++) {
    const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
    const z = (Math.floor(i / 2) * 16) % 192;
    const node = new TransformNode(`sc-${world.slug}-${i}`, scene);
    node.parent = root;
    node.position.set(side * (13.5 + (i % 4) * 6.5), -1.2, z);
    let spinNode: TransformNode | undefined;

    if (world.slug === 'cyber-city') {
      const h = 22 + (i % 5) * 12;
      const w = 6.5 + (i % 3) * 3;
      const b = MeshBuilder.CreateBox('ccTower', { width: w, height: h, depth: w }, scene);
      b.parent = node;
      b.position.y = h * 0.5 - 16;
      b.material = propMatA;

      const band = MeshBuilder.CreateBox('ccBand', { width: w + 0.2, height: 0.45, depth: w + 0.2 }, scene);
      band.parent = node;
      band.position.y = 4 + (i % 4) * 3;
      band.material = propMatB;
    } else if (world.slug === 'abyssal-factory') {
      // Giant Rotating Industrial Gears & Smokestacks
      const stack = MeshBuilder.CreateCylinder('facStack', { diameter: 3.4, height: 22, tessellation: 10 }, scene);
      stack.parent = node;
      stack.position.y = 2;
      stack.material = propMatA;

      const gearPivot = new TransformNode('facGearPivot', scene);
      gearPivot.parent = node;
      gearPivot.position.set(-side * 2.2, 5.5 + (i % 3) * 2.2, 0);
      const wheel = MeshBuilder.CreateTorus('facGearRing', { diameter: 6.2, thickness: 0.9, tessellation: 14 }, scene);
      wheel.parent = gearPivot;
      wheel.rotation.y = Math.PI / 2;
      wheel.material = railMat;
      for (let t = 0; t < 4; t++) {
        const spoke = MeshBuilder.CreateBox(`spoke-${t}`, { width: 0.6, height: 6.0, depth: 0.6 }, scene);
        spoke.parent = gearPivot;
        spoke.rotation.x = (t / 4) * Math.PI;
        spoke.material = propMatB;
      }
      spinNode = gearPivot;
    } else if (world.slug === 'quantum-frontier') {
      // Floating Diamond Monoliths with Orbiting Rings
      const monPivot = new TransformNode('qfPivot', scene);
      monPivot.parent = node;
      monPivot.position.y = 4.5 + (i % 3) * 3.5;
      const diamond = MeshBuilder.CreatePolyhedron('qfMono', { type: 1, size: 3.4 }, scene);
      diamond.parent = monPivot;
      diamond.scaling.y = 2.0;
      diamond.material = propMatA;

      const ring = MeshBuilder.CreateTorus('qfRing', { diameter: 8.2, thickness: 0.25, tessellation: 20 }, scene);
      ring.parent = monPivot;
      ring.rotation.x = Math.PI / 3;
      ring.material = propMatB;
      spinNode = monPivot;
    } else if (world.slug === 'lava-core') {
      // Jagged Basalt Spires & Glowing Magma Crystals
      const spire = MeshBuilder.CreateCylinder('lcSpire', { diameterTop: 1.0, diameterBottom: 7.4, height: 20 + (i % 4) * 6, tessellation: 6 }, scene);
      spire.parent = node;
      spire.position.y = 1.5;
      spire.material = propMatA;

      const vein = MeshBuilder.CreatePolyhedron('lcVein', { type: 1, size: 1.9 }, scene);
      vein.parent = node;
      vein.position.set(-side * 1.8, 3.8 + (i % 4), 0);
      vein.material = propMatB;
    } else if (world.slug === 'frozen-nexus') {
      // Tall Glacial Crystal Spires
      const crystal = MeshBuilder.CreateCylinder('fnCryo', { diameterTop: 0.3, diameterBottom: 4.8, height: 18 + (i % 5) * 4, tessellation: 6 }, scene);
      crystal.parent = node;
      crystal.position.y = 4;
      crystal.rotation.z = side * 0.14;
      crystal.material = propMatA;

      const shard = MeshBuilder.CreateCylinder('fnShard', { diameterTop: 0.2, diameterBottom: 2.2, height: 8.5, tessellation: 5 }, scene);
      shard.parent = node;
      shard.position.set(-side * 2.1, 2.5, 1);
      shard.rotation.z = -side * 0.25;
      shard.material = propMatB;
    } else {
      // Omega Dimension: Floating Reactor Rings & Magenta Pylons
      const pylon = MeshBuilder.CreateBox('omPylon', { width: 2.6, height: 24, depth: 2.6 }, scene);
      pylon.parent = node;
      pylon.position.y = 5;
      pylon.material = propMatA;

      const omPivot = new TransformNode('omRingPivot', scene);
      omPivot.parent = node;
      omPivot.position.y = 7.5;
      const ring = MeshBuilder.CreateTorus('omRing', { diameter: 7.4, thickness: 0.32, tessellation: 6 }, scene);
      ring.parent = omPivot;
      ring.material = propMatB;
      spinNode = omPivot;
    }

    sceneryNodes.push({ node, z, span: 192, speedMult: 0.85, spinNode });
  }

  // Obstacle, Collectible & Power-Up Materials
  const obstacleMat = new PBRMaterial('obsMat', scene);
  obstacleMat.albedoColor = new Color3(...world.obstaclePrimary);
  obstacleMat.metallic = 0.78;
  obstacleMat.roughness = 0.28;

  const frameMat = new PBRMaterial('frameMat', scene);
  frameMat.albedoColor = new Color3(0.32, 0.38, 0.48);
  frameMat.metallic = 0.88;
  frameMat.roughness = 0.22;

  const hazardMat = new StandardMaterial('hazardMat', scene);
  hazardMat.diffuseColor = new Color3(...world.laneColor);
  hazardMat.emissiveColor = new Color3(
    world.laneColor[0] * 0.82,
    world.laneColor[1] * 0.82,
    world.laneColor[2] * 0.82
  );

  const overheadMat = new PBRMaterial('overheadMat', scene);
  overheadMat.albedoColor = new Color3(...world.overheadColor);
  overheadMat.emissiveColor = new Color3(
    world.overheadColor[0] * 0.45,
    world.overheadColor[1] * 0.45,
    world.overheadColor[2] * 0.45
  );
  overheadMat.metallic = 0.5;
  overheadMat.roughness = 0.22;

  const coinMat = new PBRMaterial('coinMat', scene);
  coinMat.albedoColor = new Color3(...world.coinColor);
  coinMat.emissiveColor = new Color3(
    world.coinColor[0] * 0.45,
    world.coinColor[1] * 0.4,
    world.coinColor[2] * 0.2
  );
  coinMat.metallic = 0.78;
  coinMat.roughness = 0.16;

  const powerUpMats: Record<PowerUpKind, StandardMaterial> = {
    magnet: new StandardMaterial('puMagnet', scene),
    shield: new StandardMaterial('puShield', scene),
    boost: new StandardMaterial('puBoost', scene),
    double_coins: new StandardMaterial('puDouble', scene),
  };
  powerUpMats.magnet.diffuseColor = new Color3(0.95, 0.25, 0.52);
  powerUpMats.magnet.emissiveColor = new Color3(0.6, 0.12, 0.28);
  powerUpMats.shield.diffuseColor = new Color3(0.18, 0.84, 1.0);
  powerUpMats.shield.emissiveColor = new Color3(0.1, 0.55, 0.78);
  powerUpMats.boost.diffuseColor = new Color3(1.0, 0.72, 0.14);
  powerUpMats.boost.emissiveColor = new Color3(0.7, 0.42, 0.05);
  powerUpMats.double_coins.diffuseColor = new Color3(0.18, 0.92, 0.58);
  powerUpMats.double_coins.emissiveColor = new Color3(0.1, 0.56, 0.32);

  return {
    root,
    trackStrips,
    sceneryNodes,
    obstacleMat,
    frameMat,
    hazardMat,
    overheadMat,
    coinMat,
    powerUpMats,
    buildObstacleMesh(kind: ObstacleKind, laneX: number, zPos: number): TransformNode {
      const obsRoot = new TransformNode(`obs-${kind}-${Date.now()}`, scene);
      obsRoot.position.set(laneX, 0, zPos);

      if (kind === 'low') {
        const body = MeshBuilder.CreateBox('lowBody', { width: 2.55, height: 0.74, depth: 0.85 }, scene);
        body.parent = obsRoot;
        body.position.y = 0.37;
        body.material = obstacleMat;

        const bar = MeshBuilder.CreateBox('lowBar', { width: 2.66, height: 0.22, depth: 0.92 }, scene);
        bar.parent = obsRoot;
        bar.position.y = 0.92;
        bar.material = hazardMat;
      } else if (kind === 'tall') {
        const block = MeshBuilder.CreateBox('tallBlock', { width: 2.35, height: 3.1, depth: 1.25 }, scene);
        block.parent = obsRoot;
        block.position.y = 1.55;
        block.material = obstacleMat;

        const band = MeshBuilder.CreateBox('tallBand', { width: 2.42, height: 0.26, depth: 1.32 }, scene);
        band.parent = obsRoot;
        band.position.y = 1.8;
        band.material = hazardMat;
      } else if (kind === 'gear') {
        const ring = MeshBuilder.CreateTorus('gearHazard', { diameter: 2.1, thickness: 0.38, tessellation: 12 }, scene);
        ring.parent = obsRoot;
        ring.position.y = 1.05;
        ring.material = frameMat;

        const hub = MeshBuilder.CreateCylinder('gearHub', { diameter: 0.85, height: 0.6, tessellation: 8 }, scene);
        hub.rotation.x = Math.PI / 2;
        hub.parent = obsRoot;
        hub.position.y = 1.05;
        hub.material = hazardMat;
      } else if (kind === 'boulder') {
        const rock = MeshBuilder.CreateIcoSphere('rockHazard', { radius: 1.08, subdivisions: 1, flat: true }, scene);
        rock.parent = obsRoot;
        rock.position.y = 1.02;
        rock.material = world.slug === 'lava-core' ? propMatB : obstacleMat;
      } else if (kind === 'moving_gate') {
        const gate = MeshBuilder.CreateBox('movGate', { width: 2.35, height: 2.45, depth: 0.72 }, scene);
        gate.parent = obsRoot;
        gate.position.y = 1.22;
        gate.material = overheadMat;

        const trim = MeshBuilder.CreateBox('movTrim', { width: 2.45, height: 0.24, depth: 0.8 }, scene);
        trim.parent = obsRoot;
        trim.position.y = 1.9;
        trim.material = hazardMat;
      } else {
        for (const sx of [-1.25, 1.25]) {
          const post = MeshBuilder.CreateBox(`ohPost-${sx}`, { width: 0.28, height: 3.15, depth: 0.48 }, scene);
          post.parent = obsRoot;
          post.position.set(sx, 1.58, 0);
          post.material = frameMat;
        }
        const beam = MeshBuilder.CreateBox('ohBeam', { width: 2.8, height: 1.08, depth: 0.78 }, scene);
        beam.parent = obsRoot;
        beam.position.y = 2.15;
        beam.material = overheadMat;

        const strip = MeshBuilder.CreateBox('ohStrip', { width: 2.86, height: 0.16, depth: 0.84 }, scene);
        strip.parent = obsRoot;
        strip.position.y = 1.66;
        strip.material = hazardMat;
      }

      return obsRoot;
    },
    buildCoinMesh(laneX: number, zPos: number): Mesh {
      const m = MeshBuilder.CreatePolyhedron(`core-${Date.now()}`, { type: 1, size: 0.42 }, scene);
      m.position.set(laneX, 1.15, zPos);
      m.material = coinMat;
      return m;
    },
    buildPowerUpMesh(kind: PowerUpKind, laneX: number, zPos: number): TransformNode {
      const puRoot = new TransformNode(`pu-${kind}-${Date.now()}`, scene);
      puRoot.position.set(laneX, 1.25, zPos);
      const orb = MeshBuilder.CreateSphere('puOrb', { diameter: 0.92, segments: 12 }, scene);
      orb.parent = puRoot;
      orb.material = powerUpMats[kind];

      const ring = MeshBuilder.CreateTorus('puRing', { diameter: 1.38, thickness: 0.09, tessellation: 18 }, scene);
      ring.parent = puRoot;
      ring.rotation.x = Math.PI / 3;
      ring.material = hazardMat;
      return puRoot;
    },
    dispose() {
      scene.environmentTexture = null;
      envTex.dispose();
      skyTex.dispose();
      root.dispose(false, true);
    },
  };
}
