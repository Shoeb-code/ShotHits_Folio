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
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { ObstacleKind, PowerUpKind, WorldDefinition } from '../types.js';

export interface BuiltWorldEnv {
  root: TransformNode;
  trackStrips: TransformNode[];
  sceneryNodes: Array<{ node: TransformNode; z: number; span: number; speedMult: number }>;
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

function createCartoonSkyTex(
  scene: Scene,
  top: [number, number, number],
  horizon: [number, number, number]
): DynamicTexture {
  const tex = new DynamicTexture('runnerSkyTex', { width: 256, height: 256 }, scene, false);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  const tc = `rgb(${Math.round(top[0] * 255)},${Math.round(top[1] * 255)},${Math.round(top[2] * 255)})`;
  const hc = `rgb(${Math.round(horizon[0] * 255)},${Math.round(horizon[1] * 255)},${Math.round(horizon[2] * 255)})`;
  g.addColorStop(0, tc);
  g.addColorStop(0.56, hc);
  g.addColorStop(1, hc);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  tex.update();
  return tex;
}

export function buildCartoonWorld(scene: Scene, world: WorldDefinition): BuiltWorldEnv {
  scene.clearColor = new Color4(world.skyHorizon[0], world.skyHorizon[1], world.skyHorizon[2], 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = new Color3(world.fogColor[0], world.fogColor[1], world.fogColor[2]);
  scene.fogDensity = world.id === 'lava-rush' ? 0.0068 : 0.0052;

  const root = new TransformNode(`worldRoot-${world.id}`, scene);

  // Gradient Cartoon Sky Dome
  const skyTex = createCartoonSkyTex(scene, world.skyTop, world.skyHorizon);
  const skyDome = MeshBuilder.CreateSphere(
    'cartoonSkyDome',
    { diameter: 420, segments: 18, sideOrientation: Mesh.BACKSIDE },
    scene
  );
  skyDome.parent = root;
  const skyMat = new StandardMaterial('cartoonSkyMat', scene);
  skyMat.emissiveTexture = skyTex;
  skyMat.diffuseColor = Color3.Black();
  skyMat.specularColor = Color3.Black();
  skyMat.disableLighting = true;
  skyDome.material = skyMat;
  skyDome.isPickable = false;

  // Bright Balanced Toy/Cartoon Lighting
  const hemi = new HemisphericLight('worldHemi', new Vector3(0, 1, 0), scene);
  hemi.intensity = world.id === 'lava-rush' ? 0.92 : 1.15;
  hemi.diffuse = new Color3(1, 0.99, 0.97);
  hemi.groundColor = new Color3(
    world.skyHorizon[0] * 0.55,
    world.skyHorizon[1] * 0.55,
    world.skyHorizon[2] * 0.55
  );

  const sun = new DirectionalLight('worldSun', new Vector3(-0.45, -1, 0.5), scene);
  sun.intensity = world.id === 'lava-rush' ? 1.35 : 1.5;
  sun.diffuse = new Color3(1.0, 0.97, 0.9);

  // Shared Theme Materials
  const deckMat = new PBRMaterial('deckMat', scene);
  deckMat.albedoColor = new Color3(...world.deckColor);
  deckMat.roughness = world.id === 'jungle-adventure' ? 0.72 : 0.38;
  deckMat.metallic = world.id === 'sky-city' || world.id === 'cloud-kingdom' ? 0.16 : 0.05;

  const laneMat = new StandardMaterial('laneMat', scene);
  laneMat.diffuseColor = new Color3(...world.laneColor);
  laneMat.emissiveColor = new Color3(
    world.laneColor[0] * 0.3,
    world.laneColor[1] * 0.3,
    world.laneColor[2] * 0.3
  );

  const railMat = new PBRMaterial('railMat', scene);
  railMat.albedoColor = new Color3(...world.railColor);
  railMat.roughness = 0.32;
  railMat.metallic = 0.25;

  const propMatA = new PBRMaterial('propMatA', scene);
  propMatA.albedoColor = new Color3(...world.propPrimary);
  propMatA.roughness = 0.48;
  propMatA.metallic = 0.08;

  const propMatB = new PBRMaterial('propMatB', scene);
  propMatB.albedoColor = new Color3(...world.propSecondary);
  propMatB.roughness = 0.42;
  propMatB.metallic = 0.12;
  if (world.id === 'lava-rush') {
    propMatB.emissiveColor = new Color3(0.85, 0.32, 0.04);
  }

  const cloudMat = new StandardMaterial('cloudMat', scene);
  cloudMat.diffuseColor = new Color3(...world.cloudColor);
  cloudMat.emissiveColor = new Color3(
    world.cloudColor[0] * 0.35,
    world.cloudColor[1] * 0.35,
    world.cloudColor[2] * 0.35
  );
  cloudMat.specularColor = Color3.Black();

  // Lava floor specifically for Lava Rush
  if (world.id === 'lava-rush') {
    const lavaFloor = MeshBuilder.CreateGround('lavaSea', { width: 280, height: 320 }, scene);
    lavaFloor.parent = root;
    lavaFloor.position.set(0, -10.5, 70);
    const lavaMat = new StandardMaterial('lavaSeaMat', scene);
    lavaMat.diffuseColor = new Color3(0.95, 0.3, 0.06);
    lavaMat.emissiveColor = new Color3(0.82, 0.24, 0.04);
    lavaFloor.material = lavaMat;
  }

  // 10 Looping Elevated Running Deck Modules
  const trackStrips: TransformNode[] = [];
  for (let i = 0; i < 10; i++) {
    const stripRoot = new TransformNode(`strip-${i}`, scene);
    stripRoot.parent = root;
    stripRoot.position.set(0, 0, i * 18);

    const deck = MeshBuilder.CreateBox(`deck-${i}`, { width: 11.2, height: 0.72, depth: 18 }, scene);
    deck.parent = stripRoot;
    deck.position.y = -0.36;
    deck.material = deckMat;

    // Bright center-lane dash markings
    for (const lx of [-1.6, 1.6]) {
      const dash = MeshBuilder.CreateBox(`dash-${i}-${lx}`, { width: 0.16, height: 0.04, depth: 12 }, scene);
      dash.parent = stripRoot;
      dash.position.set(lx, 0.02, 0);
      dash.material = laneMat;
    }

    // Playful rounded side rails + theme-colored trim posts
    for (const sx of [-5.5, 5.5]) {
      const rail = MeshBuilder.CreateCylinder(`rail-${i}-${sx}`, { diameter: 0.42, height: 18, tessellation: 10 }, scene);
      rail.rotation.x = Math.PI / 2;
      rail.parent = stripRoot;
      rail.position.set(sx, 0.3, 0);
      rail.material = railMat;

      const bollard = MeshBuilder.CreateSphere(`post-${i}-${sx}`, { diameter: 0.72, segments: 10 }, scene);
      bollard.parent = stripRoot;
      bollard.position.set(sx, 0.62, 0);
      bollard.material = i % 2 === 0 ? propMatB : laneMat;
    }

    // Decorative overhead theme arch portal every 3rd strip
    if (i % 3 === 0) {
      const archMat = world.id === 'candy-valley' || world.id === 'cloud-kingdom' ? propMatA : railMat;
      for (const sx of [-5.5, 5.5]) {
        const leg = MeshBuilder.CreateCylinder(`archLeg-${i}-${sx}`, { diameter: 0.62, height: 6.2, tessellation: 10 }, scene);
        leg.parent = stripRoot;
        leg.position.set(sx, 3.1, 0);
        leg.material = archMat;
      }
      const cross = MeshBuilder.CreateCapsule(`archTop-${i}`, { height: 11.6, radius: 0.34, tessellation: 10 }, scene);
      cross.rotation.z = Math.PI / 2;
      cross.parent = stripRoot;
      cross.position.set(0, 6.2, 0);
      cross.material = archMat;
    }

    trackStrips.push(stripRoot);
  }

  // Distinct Theme-Specific Scenery Props Flanking the Skyway
  const sceneryNodes: BuiltWorldEnv['sceneryNodes'] = [];
  const spawnThemedProp = (side: -1 | 1, z: number, idx: number) => {
    const node = new TransformNode(`prop-${world.id}-${idx}`, scene);
    node.parent = root;
    const distX = 11.5 + (idx % 4) * 5.2;
    node.position.set(side * distX, -1.5, z);

    if (world.id === 'sky-city') {
      const h = 14 + (idx % 5) * 7;
      const b = MeshBuilder.CreateBox('scBldg', { width: 5.5, height: h, depth: 5.5 }, scene);
      b.parent = node;
      b.position.y = h * 0.5 - 6;
      b.material = idx % 2 === 0 ? propMatA : deckMat;

      const cap = MeshBuilder.CreateCylinder('scCap', { diameterTop: 0.8, diameterBottom: 6.2, height: 2.5, tessellation: 8 }, scene);
      cap.parent = node;
      cap.position.y = h - 5;
      cap.material = propMatB;
    } else if (world.id === 'candy-valley') {
      // Giant Cartoon Lollipop Trees & Gumdrop Hills
      const stick = MeshBuilder.CreateCylinder('candyStick', { diameter: 0.65, height: 8.5, tessellation: 10 }, scene);
      stick.parent = node;
      stick.position.y = 4.0;
      stick.material = deckMat;

      const swirl = MeshBuilder.CreateSphere('candyHead', { diameter: 4.4, segments: 14 }, scene);
      swirl.parent = node;
      swirl.position.y = 8.6;
      swirl.scaling.z = 0.5;
      swirl.material = idx % 2 === 0 ? propMatA : propMatB;

      const gumdrop = MeshBuilder.CreateSphere('gumdrop', { diameter: 3.4, segments: 12 }, scene);
      gumdrop.parent = node;
      gumdrop.position.set(side * 2.4, 0.2, 1.5);
      gumdrop.scaling.y = 0.82;
      gumdrop.material = idx % 2 === 0 ? propMatB : laneMat;
    } else if (world.id === 'jungle-adventure') {
      // Cartoon Rounded Canopy Trees + Ancient Stone Totem
      const trunk = MeshBuilder.CreateCylinder('jTrunk', { diameterTop: 0.9, diameterBottom: 1.4, height: 7.2, tessellation: 8 }, scene);
      trunk.parent = node;
      trunk.position.y = 3.2;
      trunk.material = propMatB;

      for (const [ox, oy, oz, d] of [
        [0, 7.6, 0, 5.2],
        [1.8, 6.4, 0.8, 3.6],
        [-1.6, 6.6, -0.7, 3.8],
      ]) {
        const leaf = MeshBuilder.CreateIcoSphere('jLeaf', { radius: d * 0.5, subdivisions: 1, flat: false }, scene);
        leaf.parent = node;
        leaf.position.set(ox, oy, oz);
        leaf.material = propMatA;
      }
    } else if (world.id === 'lava-rush') {
      // Jagged Basalt Spires with Glowing Molten Veins
      const spire = MeshBuilder.CreateCylinder('lSpire', { diameterTop: 0.9, diameterBottom: 5.8, height: 15 + (idx % 4) * 5, tessellation: 6 }, scene);
      spire.parent = node;
      spire.position.y = 3.5;
      spire.material = propMatA;

      const crystal = MeshBuilder.CreatePolyhedron('lVein', { type: 1, size: 1.45 }, scene);
      crystal.parent = node;
      crystal.position.set(-side * 1.4, 4.5 + (idx % 3), 0);
      crystal.material = propMatB;
    } else {
      // Cloud Kingdom: Floating Pastel Islands + Marble Pillars
      const base = MeshBuilder.CreateCylinder('ckIsland', { diameterTop: 7.2, diameterBottom: 1.6, height: 4.5, tessellation: 10 }, scene);
      base.parent = node;
      base.position.y = 2.5 + (idx % 3) * 1.8;
      base.material = propMatA;

      const pillar = MeshBuilder.CreateCylinder('ckPillar', { diameter: 1.15, height: 6.5, tessellation: 12 }, scene);
      pillar.parent = node;
      pillar.position.y = 7.2 + (idx % 3) * 1.8;
      pillar.material = deckMat;

      const orb = MeshBuilder.CreateSphere('ckOrb', { diameter: 1.65, segments: 12 }, scene);
      orb.parent = node;
      orb.position.y = 11.1 + (idx % 3) * 1.8;
      orb.material = propMatB;
    }

    sceneryNodes.push({ node, z, span: 180, speedMult: 0.85 });
  };

  for (let i = 0; i < 22; i++) {
    spawnThemedProp(i % 2 === 0 ? -1 : 1, (Math.floor(i / 2) * 16.5) % 180, i);
  }

  // Puffy Layered Cartoon Clouds floating overhead & beside track
  for (let c = 0; c < 12; c++) {
    const cloudNode = new TransformNode(`cloud-${c}`, scene);
    cloudNode.parent = root;
    const side = c % 2 === 0 ? -1 : 1;
    const z = (c * 15.5) % 186;
    cloudNode.position.set(side * (16 + (c % 4) * 11), 8.5 + (c % 3) * 3.8, z);

    for (const [ox, oy, d] of [
      [0, 0, 4.4],
      [-2.2, -0.4, 3.2],
      [2.2, -0.3, 3.4],
    ]) {
      const puff = MeshBuilder.CreateSphere('puff', { diameter: d, segments: 10 }, scene);
      puff.parent = cloudNode;
      puff.position.set(ox, oy, 0);
      puff.scaling.y = 0.68;
      puff.material = cloudMat;
    }
    sceneryNodes.push({ node: cloudNode, z, span: 186, speedMult: 0.35 });
  }

  // Shared Obstacle & Collectible Materials
  const obstacleMat = new PBRMaterial('obsMat', scene);
  obstacleMat.albedoColor = new Color3(...world.obstaclePrimary);
  obstacleMat.roughness = 0.35;
  obstacleMat.metallic = 0.14;

  const frameMat = new PBRMaterial('frameMat', scene);
  frameMat.albedoColor = new Color3(0.28, 0.34, 0.44);
  frameMat.roughness = 0.4;
  frameMat.metallic = 0.6;

  const hazardMat = new StandardMaterial('hazardMat', scene);
  hazardMat.diffuseColor = new Color3(1.0, 0.86, 0.2);
  hazardMat.emissiveColor = new Color3(0.55, 0.38, 0.04);

  const overheadMat = new PBRMaterial('overheadMat', scene);
  overheadMat.albedoColor = new Color3(...world.overheadColor);
  overheadMat.roughness = 0.32;
  overheadMat.metallic = 0.2;

  const coinMat = new PBRMaterial('coinMat', scene);
  coinMat.albedoColor = new Color3(...world.coinColor);
  coinMat.emissiveColor = new Color3(
    world.coinColor[0] * 0.45,
    world.coinColor[1] * 0.4,
    world.coinColor[2] * 0.2
  );
  coinMat.metallic = 0.72;
  coinMat.roughness = 0.18;

  const powerUpMats: Record<PowerUpKind, StandardMaterial> = {
    magnet: new StandardMaterial('puMagnet', scene),
    shield: new StandardMaterial('puShield', scene),
    boost: new StandardMaterial('puBoost', scene),
    double_coins: new StandardMaterial('puDouble', scene),
  };
  powerUpMats.magnet.diffuseColor = new Color3(0.95, 0.26, 0.46);
  powerUpMats.magnet.emissiveColor = new Color3(0.55, 0.1, 0.22);
  powerUpMats.shield.diffuseColor = new Color3(0.2, 0.8, 1.0);
  powerUpMats.shield.emissiveColor = new Color3(0.1, 0.48, 0.72);
  powerUpMats.boost.diffuseColor = new Color3(1.0, 0.72, 0.12);
  powerUpMats.boost.emissiveColor = new Color3(0.68, 0.4, 0.05);
  powerUpMats.double_coins.diffuseColor = new Color3(0.22, 0.9, 0.56);
  powerUpMats.double_coins.emissiveColor = new Color3(0.1, 0.52, 0.28);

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
        const body = MeshBuilder.CreateBox('lowBody', { width: 2.55, height: 0.78, depth: 0.9 }, scene);
        body.parent = obsRoot;
        body.position.y = 0.39;
        body.material = obstacleMat;

        const stripe = MeshBuilder.CreateBox('lowStripe', { width: 2.68, height: 0.26, depth: 0.98 }, scene);
        stripe.parent = obsRoot;
        stripe.position.y = 0.94;
        stripe.material = hazardMat;
      } else if (kind === 'tall') {
        const block = MeshBuilder.CreateBox('tallCrate', { width: 2.35, height: 2.95, depth: 1.4 }, scene);
        block.parent = obsRoot;
        block.position.y = 1.48;
        block.material = obstacleMat;

        const trim = MeshBuilder.CreateBox('tallTrim', { width: 2.45, height: 0.3, depth: 1.48 }, scene);
        trim.parent = obsRoot;
        trim.position.y = 2.1;
        trim.material = hazardMat;
      } else if (kind === 'boulder') {
        const rock = MeshBuilder.CreateIcoSphere('boulder', { radius: 1.12, subdivisions: 1, flat: true }, scene);
        rock.parent = obsRoot;
        rock.position.y = 1.05;
        rock.material = world.id === 'lava-rush' ? propMatB : frameMat;
      } else if (kind === 'moving_gate') {
        const gate = MeshBuilder.CreateBox('movGate', { width: 2.3, height: 2.35, depth: 0.85 }, scene);
        gate.parent = obsRoot;
        gate.position.y = 1.18;
        gate.material = overheadMat;

        const warn = MeshBuilder.CreateBox('movWarn', { width: 2.4, height: 0.26, depth: 0.92 }, scene);
        warn.parent = obsRoot;
        warn.position.y = 1.95;
        warn.material = hazardMat;
      } else {
        // Overhead slide gate with tall grounded stanchions
        for (const sx of [-1.25, 1.25]) {
          const post = MeshBuilder.CreateCylinder(`ohPost-${sx}`, { diameter: 0.34, height: 3.1, tessellation: 10 }, scene);
          post.parent = obsRoot;
          post.position.set(sx, 1.55, 0);
          post.material = frameMat;
        }
        const beam = MeshBuilder.CreateBox('ohBeam', { width: 2.8, height: 1.12, depth: 0.82 }, scene);
        beam.parent = obsRoot;
        beam.position.y = 2.15;
        beam.material = overheadMat;

        const strip = MeshBuilder.CreateBox('ohStrip', { width: 2.86, height: 0.18, depth: 0.88 }, scene);
        strip.parent = obsRoot;
        strip.position.y = 1.65;
        strip.material = hazardMat;
      }

      return obsRoot;
    },
    buildCoinMesh(laneX: number, zPos: number): Mesh {
      let mesh: Mesh;
      if (world.id === 'candy-valley' || world.id === 'cloud-kingdom') {
        mesh = MeshBuilder.CreatePolyhedron(`star-${Date.now()}`, { type: 1, size: 0.44 }, scene);
      } else if (world.id === 'jungle-adventure' || world.id === 'lava-rush') {
        mesh = MeshBuilder.CreatePolyhedron(`gem-${Date.now()}`, { type: 3, size: 0.4 }, scene);
      } else {
        mesh = MeshBuilder.CreateCylinder(`coin-${Date.now()}`, { diameter: 0.92, height: 0.2, tessellation: 16 }, scene);
        mesh.rotation.x = Math.PI / 2;
      }
      mesh.position.set(laneX, 1.15, zPos);
      mesh.material = coinMat;
      return mesh;
    },
    buildPowerUpMesh(kind: PowerUpKind, laneX: number, zPos: number): TransformNode {
      const puRoot = new TransformNode(`pu-${kind}-${Date.now()}`, scene);
      puRoot.position.set(laneX, 1.25, zPos);
      const orb = MeshBuilder.CreateSphere('puOrb', { diameter: 0.95, segments: 12 }, scene);
      orb.parent = puRoot;
      orb.material = powerUpMats[kind];

      const ring = MeshBuilder.CreateTorus('puRing', { diameter: 1.38, thickness: 0.1, tessellation: 18 }, scene);
      ring.parent = puRoot;
      ring.rotation.x = Math.PI / 3;
      ring.material = hazardMat;
      return puRoot;
    },
    dispose() {
      skyTex.dispose();
      root.dispose(false, true);
    },
  };
}
