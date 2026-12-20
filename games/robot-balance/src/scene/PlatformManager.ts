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
import type { ActiveCrystal } from '../managers/CollectibleManager.js';
import type {
  CreatureRuntime,
  ObstacleRuntime,
  PlatformRuntime,
} from '../physics/PhysicsManager.js';
import type { BalanceLevelDefinition, BalanceWorldDefinition } from '../types.js';

function createEnvCube(scene: Scene, world: BalanceWorldDefinition): RawCubeTexture {
  const size = 8;
  const makeFace = (top: [number, number, number], bot: [number, number, number]) => {
    const buf = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const v = y / (size - 1);
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        buf[i] = Math.round(Math.min(255, (top[0] * (1 - v) + bot[0] * v) * 255 * 1.35));
        buf[i + 1] = Math.round(Math.min(255, (top[1] * (1 - v) + bot[1] * v) * 255 * 1.35));
        buf[i + 2] = Math.round(Math.min(255, (top[2] * (1 - v) + bot[2] * v) * 255 * 1.35));
        buf[i + 3] = 255;
      }
    }
    return buf;
  };
  const side = makeFace(world.skyTop, world.platformTrimColor);
  const top = makeFace(world.skyTop, world.skyHorizon);
  const bot = makeFace([0.04, 0.06, 0.1], [0.04, 0.06, 0.1]);
  return new RawCubeTexture(scene, [side, side, top, bot, side, side], size, undefined, undefined, false, false, undefined, null);
}

function createSkyDomeTex(scene: Scene, world: BalanceWorldDefinition): DynamicTexture {
  const tex = new DynamicTexture(`rbSky-${world.slug}`, { width: 512, height: 256 }, scene, false);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  const tc = `rgb(${Math.round(world.skyTop[0] * 255)},${Math.round(world.skyTop[1] * 255)},${Math.round(world.skyTop[2] * 255)})`;
  const hc = `rgb(${Math.round(world.skyHorizon[0] * 255)},${Math.round(world.skyHorizon[1] * 255)},${Math.round(world.skyHorizon[2] * 255)})`;
  g.addColorStop(0, tc);
  g.addColorStop(0.55, hc);
  g.addColorStop(1, hc);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = 'rgba(220,240,255,0.55)';
  for (let i = 0; i < 120; i++) {
    ctx.fillRect((i * 89) % 512, (i * 37) % 128, i % 9 === 0 ? 2 : 1, i % 9 === 0 ? 2 : 1);
  }
  tex.update();
  return tex;
}

export class PlatformManager {
  public readonly shadowGen?: ShadowGenerator;
  public readonly worldRoot: TransformNode;
  public readonly levelRoot: TransformNode;
  private envTex?: RawCubeTexture;
  private skyTex?: DynamicTexture;
  private platformMeshes = new Map<string, TransformNode>();
  private obstacleMeshes = new Map<
    string,
    { root: TransformNode; arm1: TransformNode; arm2?: TransformNode; swingPivot?: TransformNode }
  >();
  private creatureMeshes = new Map<
    string,
    { root: TransformNode; body: TransformNode; rotorOrLegs?: TransformNode[] }
  >();
  private checkpointRings = new Map<string, StandardMaterial>();
  private crystalMeshes = new Map<string, Mesh>();
  private scenerySpinNodes: TransformNode[] = [];
  private particleNodes: Array<{ mesh: Mesh; baseY: number; phase: number }> = [];
  private floorTex?: DynamicTexture;

  constructor(
    scene: Scene,
    world: BalanceWorldDefinition,
    level: BalanceLevelDefinition,
    platforms: PlatformRuntime[],
    crystals: ActiveCrystal[],
    shadowsEnabled = true,
    obstacles: ObstacleRuntime[] = [],
    creatures: CreatureRuntime[] = []
  ) {
    this.worldRoot = new TransformNode(`balanceWorldRoot-${world.slug}`, scene);
    this.levelRoot = new TransformNode(`balanceLevelRoot-${world.slug}`, scene);

    scene.clearColor = new Color4(world.skyHorizon[0], world.skyHorizon[1], world.skyHorizon[2], 1);
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogColor = new Color3(...world.fogColor);
    scene.fogDensity = 0.0092;

    const hasGl = Boolean((scene.getEngine() as unknown as { _gl?: unknown })._gl);

    if (hasGl) {
      this.envTex = createEnvCube(scene, world);
      scene.environmentTexture = this.envTex;
    }

    // Compute true course bounding box so sky dome, abyss grid, and scenery anchor cleanly around ALL turns
    let minX = 0;
    let maxX = 0;
    let minZ = 0;
    let maxZ = 0;
    for (const p of platforms) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    const midX = (minX + maxX) * 0.5;
    const midZ = (minZ + maxZ) * 0.5;
    const worldSpan = Math.max(360, maxX - minX + 260, maxZ - minZ + 260);

    if (hasGl) {
      this.skyTex = createSkyDomeTex(scene, world);
      const skyDome = MeshBuilder.CreateSphere('rbSkyDome', { diameter: worldSpan * 1.9, segments: 16, sideOrientation: Mesh.BACKSIDE }, scene);
      skyDome.parent = this.worldRoot;
      skyDome.position.set(midX, 0, midZ);
      const skyMat = new StandardMaterial('rbSkyMat', scene);
      skyMat.emissiveTexture = this.skyTex;
      skyMat.diffuseColor = Color3.Black();
      skyMat.specularColor = Color3.Black();
      skyMat.disableLighting = true;
      skyDome.material = skyMat;
      skyDome.isPickable = false;
    }

    const hemi = new HemisphericLight('rbHemi', new Vector3(0, 1, 0), scene);
    hemi.intensity = 0.88;
    hemi.diffuse = new Color3(0.88, 0.94, 1.0);
    hemi.groundColor = new Color3(
      world.platformTrimColor[0] * 0.25,
      world.platformTrimColor[1] * 0.25,
      world.platformTrimColor[2] * 0.25
    );

    const sun = new DirectionalLight('rbSun', new Vector3(-0.42, -1, 0.5), scene);
    sun.position = new Vector3(14, 28, -10);
    sun.intensity = 1.55;
    sun.diffuse = new Color3(0.98, 0.99, 1.0);

    if (hasGl) {
      this.shadowGen = new ShadowGenerator(shadowsEnabled ? 1024 : 512, sun);
      this.shadowGen.usePercentageCloserFiltering = shadowsEnabled;
      this.shadowGen.filteringQuality = ShadowGenerator.QUALITY_LOW;
    }

    // Architectural PBR Materials
    const deckMat = new PBRMaterial('rbDeckMat', scene);
    deckMat.albedoColor = new Color3(...world.platformBaseColor);
    deckMat.metallic = 0.72;
    deckMat.roughness = 0.28;

    const pillarMat = new PBRMaterial('rbPillarMat', scene);
    pillarMat.albedoColor = new Color3(0.08, 0.1, 0.15);
    pillarMat.metallic = 0.78;
    pillarMat.roughness = 0.38;

    const trimMat = new StandardMaterial('rbTrimMat', scene);
    trimMat.diffuseColor = new Color3(...world.platformTrimColor);
    trimMat.emissiveColor = new Color3(
      world.platformTrimColor[0] * 0.76,
      world.platformTrimColor[1] * 0.76,
      world.platformTrimColor[2] * 0.76
    );

    const iceMat = new PBRMaterial('rbIceMat', scene);
    iceMat.albedoColor = new Color3(0.48, 0.86, 1.0);
    iceMat.metallic = 0.22;
    iceMat.roughness = 0.08;
    iceMat.alpha = 0.88;

    const springMat = new StandardMaterial('rbSpringMat', scene);
    springMat.diffuseColor = new Color3(0.16, 0.95, 0.56);
    springMat.emissiveColor = new Color3(0.1, 0.65, 0.35);

    const collapseMat = new PBRMaterial('rbCollapseMat', scene);
    collapseMat.albedoColor = new Color3(0.68, 0.28, 0.14);
    collapseMat.metallic = 0.55;
    collapseMat.roughness = 0.42;

    const finishMat = new StandardMaterial('rbFinishMat', scene);
    finishMat.diffuseColor = new Color3(0.16, 0.96, 0.64);
    finishMat.emissiveColor = new Color3(0.12, 0.75, 0.48);

    // World-anchored reference floor grid below the entire 3D course (eliminates illusion of floor sliding)
    if (hasGl) {
      this.floorTex = new DynamicTexture(`rbWorldGrid-${world.slug}`, { width: 512, height: 512 }, scene, true);
      const fCtx = this.floorTex.getContext() as unknown as CanvasRenderingContext2D;
      fCtx.fillStyle =
        world.slug === 'lava-fortress'
          ? '#2B0B06'
          : `rgb(${Math.round(world.skyTop[0] * 255)},${Math.round(world.skyTop[1] * 255)},${Math.round(world.skyTop[2] * 255)})`;
      fCtx.fillRect(0, 0, 512, 512);
      fCtx.strokeStyle = world.accentHex + '38';
      fCtx.lineWidth = 4;
      for (let g = 0; g <= 512; g += 64) {
        fCtx.beginPath();
        fCtx.moveTo(g, 0);
        fCtx.lineTo(g, 512);
        fCtx.stroke();
        fCtx.beginPath();
        fCtx.moveTo(0, g);
        fCtx.lineTo(512, g);
        fCtx.stroke();
      }
      this.floorTex.update();
      this.floorTex.uScale = Math.round(worldSpan / 18);
      this.floorTex.vScale = Math.round(worldSpan / 18);

      const baseFloor = MeshBuilder.CreateGround('rbWorldFloor', { width: worldSpan, height: worldSpan }, scene);
      baseFloor.parent = this.worldRoot;
      baseFloor.position.set(midX, level.fallLimitY - 1.5, midZ);
      const floorMat = new StandardMaterial('rbWorldFloorMat', scene);
      floorMat.diffuseTexture = this.floorTex;
      floorMat.emissiveTexture = this.floorTex;
      floorMat.emissiveColor = new Color3(0.45, 0.45, 0.45);
      floorMat.specularColor = Color3.Black();
      baseFloor.material = floorMat;
    }

    // Futuristic Towers, Suspended Machinery & Energy Conduits flanking the real 3D path waypoints
    for (let i = 0; i < platforms.length; i += 2) {
      const p = platforms[i];
      const side = i % 4 === 0 ? -1 : 1;
      const lateralDist = p.spec.size.x * 0.5 + 11.5 + (i % 3) * 3.5;
      const rightX = Math.cos(p.yawRad);
      const rightZ = -Math.sin(p.yawRad);
      const deco = new TransformNode(`rbEnv-${i}`, scene);
      deco.parent = this.worldRoot;
      deco.position.set(p.x + side * rightX * lateralDist, p.y - 3 + (i % 3) * 1.4, p.z + side * rightZ * lateralDist);

      const tower = MeshBuilder.CreateBox(`rbTower-${i}`, { width: 2.8, height: 28 + (i % 4) * 5, depth: 2.8 }, scene);
      tower.parent = deco;
      tower.position.y = -6;
      tower.material = pillarMat;

      const band = MeshBuilder.CreateBox(`rbTowerBand-${i}`, { width: 2.95, height: 0.38, depth: 2.95 }, scene);
      band.parent = deco;
      band.position.y = 3 + (i % 3) * 2;
      band.material = trimMat;

      if (i % 4 === 0) {
        const ringPivot = new TransformNode(`rbEnvRingP-${i}`, scene);
        ringPivot.parent = deco;
        ringPivot.position.set(-side * rightX * 1.8, 4.5, -side * rightZ * 1.8);
        const gear = MeshBuilder.CreateTorus(`rbEnvRing-${i}`, { diameter: 5.0, thickness: 0.32, tessellation: 14 }, scene);
        gear.parent = ringPivot;
        gear.material = i % 8 === 0 ? deckMat : trimMat;
        this.scenerySpinNodes.push(ringPivot);
      }

      // Flanking subtle floating dust particle near each waypoint
      const pt = MeshBuilder.CreatePolyhedron(`rbDust-${i}`, { type: 1, size: 0.14 }, scene);
      pt.parent = this.worldRoot;
      const baseY = p.y + 1.8 + (i % 3) * 0.7;
      pt.position.set(p.x - side * rightX * 4.5, baseY, p.z - side * rightZ * 4.5);
      pt.material = trimMat;
      this.particleNodes.push({ mesh: pt, baseY, phase: i * 0.7 });
    }

    // Build Architectural 3D Platforms & Pillars
    for (const p of platforms) {
      const node = new TransformNode(`plat-${p.spec.id}`, scene);
      node.parent = this.levelRoot;
      node.position.set(p.x, p.y, p.z);

      const { x: w, y: h, z: l } = p.spec.size;

      if (p.spec.kind === 'beam') {
        // Structural I-Beam with side flanges & glowing center guide rail
        const topFlange = MeshBuilder.CreateBox(`beamTop-${p.spec.id}`, { width: w, height: h * 0.42, depth: l }, scene);
        topFlange.parent = node;
        topFlange.position.y = h * 0.28;
        topFlange.material = deckMat;
        topFlange.receiveShadows = true;

        const web = MeshBuilder.CreateBox(`beamWeb-${p.spec.id}`, { width: w * 0.44, height: h * 0.65, depth: l * 0.98 }, scene);
        web.parent = node;
        web.position.y = -h * 0.18;
        web.material = pillarMat;

        const botFlange = MeshBuilder.CreateBox(`beamBot-${p.spec.id}`, { width: w * 0.9, height: h * 0.28, depth: l }, scene);
        botFlange.parent = node;
        botFlange.position.y = -h * 0.55;
        botFlange.material = pillarMat;

        const guide = MeshBuilder.CreateBox(`beamGuide-${p.spec.id}`, { width: 0.1, height: 0.04, depth: l * 0.96 }, scene);
        guide.parent = node;
        guide.position.y = h * 0.5 + 0.01;
        guide.material = trimMat;
      } else if (p.spec.kind === 'rotating') {
        // Circular Gear Disc with Perimeter Teeth
        const disc = MeshBuilder.CreateCylinder(`rotDisc-${p.spec.id}`, { diameter: w, height: h, tessellation: 20 }, scene);
        disc.parent = node;
        disc.material = deckMat;
        disc.receiveShadows = true;

        const rim = MeshBuilder.CreateTorus(`rotRim-${p.spec.id}`, { diameter: w * 0.96, thickness: 0.1, tessellation: 24 }, scene);
        rim.parent = node;
        rim.position.y = h * 0.46;
        rim.material = trimMat;

        for (let t = 0; t < 6; t++) {
          const ang = (t / 6) * Math.PI * 2;
          const tooth = MeshBuilder.CreateBox(`tooth-${p.spec.id}-${t}`, { width: 0.5, height: h * 0.7, depth: 0.45 }, scene);
          tooth.parent = node;
          tooth.position.set(Math.cos(ang) * (w * 0.5), 0, Math.sin(ang) * (w * 0.5));
          tooth.rotation.y = -ang;
          tooth.material = pillarMat;
        }
      } else {
        // Main Architectural Deck + Bevelled Trim + Support Truss/Pillar
        const deck = MeshBuilder.CreateBox(`deck-${p.spec.id}`, { width: w, height: h, depth: l }, scene);
        deck.parent = node;
        deck.material =
          p.spec.kind === 'ice'
            ? iceMat
            : p.spec.kind === 'collapsing'
              ? collapseMat
              : deckMat;
        deck.receiveShadows = true;

        const trim = MeshBuilder.CreateBox(`trim-${p.spec.id}`, { width: w + 0.1, height: 0.11, depth: l + 0.1 }, scene);
        trim.parent = node;
        trim.position.y = h * 0.5 - 0.06;
        trim.material = p.spec.isFinish ? finishMat : p.spec.kind === 'spring' ? springMat : trimMat;

        const lowerChassis = MeshBuilder.CreateBox(`lower-${p.spec.id}`, { width: w * 0.92, height: h * 0.45, depth: l * 0.92 }, scene);
        lowerChassis.parent = node;
        lowerChassis.position.y = -h * 0.45;
        lowerChassis.material = pillarMat;

        // Grounded architectural support column for static/tilting/spring platforms
        if (
          p.spec.kind === 'stable' ||
          p.spec.kind === 'tilting' ||
          p.spec.kind === 'spring' ||
          p.spec.kind === 'ice'
        ) {
          const collar = MeshBuilder.CreateBox(`col-${p.spec.id}`, { width: w * 0.76, height: 0.45, depth: l * 0.76 }, scene);
          collar.parent = node;
          collar.position.y = -h * 0.5 - 0.22;
          collar.material = pillarMat;

          const shaft = MeshBuilder.CreateCylinder(
            `shaft-${p.spec.id}`,
            { diameterTop: Math.min(w, l) * 0.56, diameterBottom: Math.min(w, l) * 0.44, height: 14, tessellation: 10 },
            scene
          );
          shaft.parent = node;
          shaft.position.y = -h * 0.5 - 7.3;
          shaft.material = pillarMat;
        }

        // Moving / Floating Repulsor Thrusters
        if (p.spec.kind === 'moving' || p.spec.kind === 'floating') {
          const pod = MeshBuilder.CreateCylinder(
            `thruster-${p.spec.id}`,
            { diameterTop: Math.min(w, l) * 0.5, diameterBottom: 0.3, height: 0.45, tessellation: 12 },
            scene
          );
          pod.parent = node;
          pod.position.y = -h * 0.5 - 0.22;
          pod.material = trimMat;
        }

        // Swinging Bridge Cables
        if (p.spec.kind === 'swinging') {
          for (const sx of [-w * 0.46, w * 0.46]) {
            for (const sz of [-l * 0.4, l * 0.4]) {
              const cable = MeshBuilder.CreateCylinder(`cable-${p.spec.id}-${sx}-${sz}`, { diameter: 0.06, height: 5.5, tessellation: 6 }, scene);
              cable.parent = node;
              cable.position.set(sx, 2.75, sz);
              cable.material = pillarMat;
            }
          }
        }

        // Tilting Fulcrum Axle
        if (p.spec.kind === 'tilting') {
          const axle = MeshBuilder.CreateCylinder(`axle-${p.spec.id}`, { diameter: 0.34, height: l * 1.06, tessellation: 12 }, scene);
          axle.rotation.x = Math.PI / 2;
          axle.parent = node;
          axle.position.y = -h * 0.5 - 0.14;
          axle.material = trimMat;
        }

        // Spring Piston Coil
        if (p.spec.kind === 'spring') {
          const pad = MeshBuilder.CreateCylinder(
            `springPad-${p.spec.id}`,
            { diameter: Math.min(w, l) * 0.72, height: 0.24, tessellation: 16 },
            scene
          );
          pad.parent = node;
          pad.position.y = h * 0.5 + 0.12;
          pad.material = springMat;
        }
      }

      if (p.spec.isCheckpoint) {
        const cpMat = new StandardMaterial(`cpMat-${p.spec.id}`, scene);
        cpMat.diffuseColor = new Color3(0.45, 0.55, 0.7);
        cpMat.emissiveColor = new Color3(0.18, 0.25, 0.4);
        const beacon = MeshBuilder.CreateTorus(`cpRing-${p.spec.id}`, { diameter: 2.1, thickness: 0.13, tessellation: 20 }, scene);
        beacon.parent = node;
        beacon.position.y = h * 0.5 + 0.09;
        beacon.rotation.x = Math.PI / 2;
        beacon.material = cpMat;
        this.checkpointRings.set(p.spec.id, cpMat);
      }

      if (p.spec.isFinish) {
        const arch = MeshBuilder.CreateTorus('finishArch', { diameter: 4.3, thickness: 0.28, tessellation: 24 }, scene);
        arch.parent = node;
        arch.position.y = 2.05;
        arch.material = finishMat;
      }

      this.platformMeshes.set(p.spec.id, node);
    }

    // Collectible Energy Crystals
    const crystalMat = new PBRMaterial('rbCrystalMat', scene);
    crystalMat.albedoColor = new Color3(0.25, 0.94, 1.0);
    crystalMat.emissiveColor = new Color3(0.14, 0.7, 0.9);
    crystalMat.metallic = 0.45;
    crystalMat.roughness = 0.1;

    for (const c of crystals) {
      const m = MeshBuilder.CreatePolyhedron(`crys-${c.spec.id}`, { type: 1, size: 0.44 }, scene);
      m.parent = this.levelRoot;
      m.position.set(c.spec.position.x, c.spec.position.y, c.spec.position.z);
      m.material = crystalMat;
      this.crystalMeshes.set(c.spec.id, m);
    }

    // Hazard Materials & 3D Mechanical Obstacles
    const dangerMat = new StandardMaterial('rbDangerMat', scene);
    dangerMat.diffuseColor = new Color3(1.0, 0.28, 0.24);
    dangerMat.emissiveColor = new Color3(0.82, 0.16, 0.14);

    const metalHazMat = new PBRMaterial('rbMetalHazMat', scene);
    metalHazMat.albedoColor = new Color3(0.32, 0.36, 0.44);
    metalHazMat.metallic = 0.9;
    metalHazMat.roughness = 0.22;

    for (const o of obstacles) {
      const sp = o.spec;
      const root = new TransformNode(`hzRoot-${sp.id}`, scene);
      root.parent = this.levelRoot;
      root.position.set(o.x, o.y, o.z);
      const arm1 = new TransformNode(`hzArm1-${sp.id}`, scene);
      arm1.parent = root;

      if (sp.kind === 'spinning_rod' || sp.kind === 'double_rods') {
        const post = MeshBuilder.CreateCylinder(`hzPost-${sp.id}`, { diameter: 0.42, height: sp.height + 0.75, tessellation: 12 }, scene);
        post.parent = root;
        post.position.y = (sp.height + 0.75) * 0.5;
        post.material = metalHazMat;

        const rod = MeshBuilder.CreateCylinder(`hzRod1-${sp.id}`, { diameter: 0.26, height: sp.radius * 2, tessellation: 12 }, scene);
        rod.rotation.z = Math.PI / 2;
        rod.parent = arm1;
        arm1.position.y = sp.height;
        rod.material = dangerMat;

        let arm2: TransformNode | undefined;
        if (sp.kind === 'double_rods') {
          arm2 = new TransformNode(`hzArm2-${sp.id}`, scene);
          arm2.parent = root;
          arm2.position.y = sp.height + 0.52;
          const rod2 = MeshBuilder.CreateCylinder(`hzRod2-${sp.id}`, { diameter: 0.24, height: sp.radius * 1.8, tessellation: 12 }, scene);
          rod2.rotation.z = Math.PI / 2;
          rod2.parent = arm2;
          rod2.material = trimMat;
        }
        this.obstacleMeshes.set(sp.id, { root, arm1, arm2 });
      } else if (sp.kind === 'spinning_hammer') {
        const hub = MeshBuilder.CreateCylinder(`hmHub-${sp.id}`, { diameter: 0.55, height: 1.2, tessellation: 12 }, scene);
        hub.parent = root;
        hub.position.y = 0.6;
        hub.material = metalHazMat;

        arm1.position.y = sp.height;
        const shaft = MeshBuilder.CreateBox(`hmShaft-${sp.id}`, { width: sp.radius, height: 0.18, depth: 0.18 }, scene);
        shaft.parent = arm1;
        shaft.position.x = sp.radius * 0.5;
        shaft.material = metalHazMat;

        const head = MeshBuilder.CreateBox(`hmHead-${sp.id}`, { width: 0.55, height: 0.65, depth: 0.72 }, scene);
        head.parent = arm1;
        head.position.x = sp.radius;
        head.material = dangerMat;
        this.obstacleMeshes.set(sp.id, { root, arm1 });
      } else if (sp.kind === 'pendulum') {
        const crossbar = MeshBuilder.CreateBox(`penFrame-${sp.id}`, { width: sp.radius * 2.2, height: 0.24, depth: 0.24 }, scene);
        crossbar.parent = root;
        crossbar.position.y = sp.height + 0.8;
        crossbar.material = metalHazMat;
        crossbar.rotation.y = ((sp.yawDeg ?? 0) * Math.PI) / 180;

        const swingPivot = new TransformNode(`penSw-${sp.id}`, scene);
        swingPivot.parent = crossbar;
        const cable = MeshBuilder.CreateCylinder(`penCab-${sp.id}`, { diameter: 0.09, height: sp.radius * 0.85, tessellation: 8 }, scene);
        cable.parent = swingPivot;
        cable.position.y = -sp.radius * 0.42;
        cable.material = metalHazMat;

        const ball = MeshBuilder.CreateSphere(`penBall-${sp.id}`, { diameter: 0.92, segments: 14 }, scene);
        ball.parent = swingPivot;
        ball.position.y = -sp.radius * 0.85;
        ball.material = dangerMat;
        this.obstacleMeshes.set(sp.id, { root, arm1, swingPivot });
      } else {
        const wall = MeshBuilder.CreateBox(`barWall-${sp.id}`, { width: 0.55, height: sp.height, depth: 1.2 }, scene);
        wall.parent = arm1;
        wall.position.y = sp.height * 0.5;
        wall.material = sp.kind === 'laser_gate' ? dangerMat : metalHazMat;
        root.rotation.y = ((sp.yawDeg ?? 0) * Math.PI) / 180;
        this.obstacleMeshes.set(sp.id, { root, arm1 });
      }
    }

    // 3D Stylized Animated Creatures
    const stoneMat = new PBRMaterial('rbStoneMat', scene);
    stoneMat.albedoColor = new Color3(0.32, 0.24, 0.22);
    stoneMat.metallic = 0.25;
    stoneMat.roughness = 0.72;

    const blobMat = new PBRMaterial('rbBlobMat', scene);
    blobMat.albedoColor = new Color3(0.18, 0.92, 0.65);
    blobMat.emissiveColor = new Color3(0.08, 0.45, 0.3);
    blobMat.metallic = 0.2;
    blobMat.roughness = 0.14;

    for (const c of creatures) {
      const sp = c.spec;
      const root = new TransformNode(`crRoot-${sp.id}`, scene);
      root.parent = this.levelRoot;
      const body = new TransformNode(`crBody-${sp.id}`, scene);
      body.parent = root;
      const parts: TransformNode[] = [];

      if (sp.kind === 'rock_beast') {
        const boulder = MeshBuilder.CreateIcoSphere(`crRock-${sp.id}`, { radius: 0.58, subdivisions: 1, flat: true }, scene);
        boulder.parent = body;
        boulder.position.y = 0.58;
        boulder.material = stoneMat;
        const eye = MeshBuilder.CreateBox(`crRockEye-${sp.id}`, { width: 0.48, height: 0.14, depth: 0.2 }, scene);
        eye.parent = body;
        eye.position.set(0, 0.66, 0.46);
        eye.material = dangerMat;
      } else if (sp.kind === 'mech_spider') {
        const dome = MeshBuilder.CreateSphere(`crSpider-${sp.id}`, { diameter: 0.68, segments: 12 }, scene);
        dome.parent = body;
        dome.position.y = 0.45;
        dome.scaling.set(1.2, 0.75, 1.35);
        dome.material = metalHazMat;
        const visor = MeshBuilder.CreateBox(`crSpVis-${sp.id}`, { width: 0.4, height: 0.14, depth: 0.18 }, scene);
        visor.parent = body;
        visor.position.set(0, 0.5, 0.38);
        visor.material = dangerMat;
        for (let l = 0; l < 6; l++) {
          const legP = new TransformNode(`crLegP-${sp.id}-${l}`, scene);
          legP.parent = body;
          const side = l < 3 ? -1 : 1;
          const row = (l % 3) - 1;
          legP.position.set(side * 0.3, 0.4, row * 0.26);
          const leg = MeshBuilder.CreateBox(`crLeg-${l}`, { width: 0.48, height: 0.1, depth: 0.1 }, scene);
          leg.parent = legP;
          leg.position.set(side * 0.22, -0.14, 0);
          leg.rotation.z = side * -0.45;
          leg.material = dangerMat;
          parts.push(legP);
        }
      } else if (sp.kind === 'flying_drone') {
        const pod = MeshBuilder.CreateSphere(`crDrone-${sp.id}`, { diameter: 0.65, segments: 12 }, scene);
        pod.parent = body;
        pod.position.y = 0.3;
        pod.scaling.set(1.3, 0.7, 1.1);
        pod.material = metalHazMat;
        const eye = MeshBuilder.CreateSphere(`crDrEye-${sp.id}`, { diameter: 0.24, segments: 8 }, scene);
        eye.parent = body;
        eye.position.set(0, 0.3, 0.34);
        eye.material = dangerMat;
        for (const sx of [-0.52, 0.52]) {
          const rot = new TransformNode(`crRot-${sp.id}-${sx}`, scene);
          rot.parent = body;
          rot.position.set(sx, 0.52, 0);
          const blade = MeshBuilder.CreateBox(`blade-${sx}`, { width: 0.56, height: 0.04, depth: 0.1 }, scene);
          blade.parent = rot;
          blade.material = trimMat;
          parts.push(rot);
        }
      } else if (sp.kind === 'jumping_blob') {
        const sl = MeshBuilder.CreateSphere(`crBlob-${sp.id}`, { diameter: 0.85, segments: 14 }, scene);
        sl.parent = body;
        sl.position.y = 0.42;
        sl.material = blobMat;
      } else {
        // guardian_bot
        const torso = MeshBuilder.CreateBox(`crGuard-${sp.id}`, { width: 0.72, height: 0.92, depth: 0.54 }, scene);
        torso.parent = body;
        torso.position.y = 0.68;
        torso.material = metalHazMat;
        const visor = MeshBuilder.CreateBox(`crGdVis-${sp.id}`, { width: 0.52, height: 0.16, depth: 0.14 }, scene);
        visor.parent = body;
        visor.position.set(0, 0.92, 0.25);
        visor.material = dangerMat;
      }

      this.creatureMeshes.set(sp.id, { root, body, rotorOrLegs: parts });
    }

    void level;
  }

  public activateCheckpointVisual(platformId: string): void {
    const mat = this.checkpointRings.get(platformId);
    if (!mat) return;
    mat.diffuseColor = new Color3(0.2, 0.98, 0.64);
    mat.emissiveColor = new Color3(0.12, 0.85, 0.45);
  }

  public sync(
    dt: number,
    elapsed: number,
    platforms: PlatformRuntime[],
    crystals: ActiveCrystal[],
    obstacles: ObstacleRuntime[] = [],
    creatures: CreatureRuntime[] = []
  ): void {
    for (const p of platforms) {
      const node = this.platformMeshes.get(p.spec.id);
      if (!node) continue;

      const shakeX =
        p.spec.kind === 'collapsing' && p.collapseTriggered && !p.collapsed
          ? Math.sin(elapsed * 44) * 0.06
          : 0;
      node.position.set(p.x + shakeX, p.y - p.collapseFallOffset, p.z);
      node.rotation.set(p.pitchRad, p.yawRad, -p.rollRad);
      node.setEnabled(p.collapseFallOffset < 14);
    }

    for (const o of obstacles) {
      const entry = this.obstacleMeshes.get(o.spec.id);
      if (!entry) continue;
      entry.root.position.set(o.x, o.y, o.z);
      entry.arm1.rotation.y = -o.angle;
      if (entry.arm2) entry.arm2.rotation.y = -o.angle2;
      if (entry.swingPivot) entry.swingPivot.rotation.z = o.pendulumAngle;
    }

    for (const c of creatures) {
      const entry = this.creatureMeshes.get(c.spec.id);
      if (!entry) continue;
      const warnShake = c.isWarning ? Math.sin(elapsed * 40) * 0.05 : 0;
      entry.root.position.set(c.x + warnShake, c.y, c.z);
      entry.root.rotation.y = c.facingYaw;
      if (c.spec.kind === 'rock_beast') {
        entry.body.rotation.x = c.rollAngle;
      } else if (c.spec.kind === 'jumping_blob') {
        entry.body.scaling.set(1 + (1 - c.squashY) * 0.4, c.squashY, 1 + (1 - c.squashY) * 0.4);
      } else if (entry.rotorOrLegs) {
        if (c.spec.kind === 'flying_drone') {
          entry.rotorOrLegs.forEach((r) => {
            r.rotation.y += dt * 16;
          });
        } else if (c.spec.kind === 'mech_spider') {
          entry.rotorOrLegs.forEach((leg, i) => {
            leg.rotation.y = Math.sin(elapsed * 11 + i * 1.4) * 0.35;
          });
        }
      }
    }

    for (const c of crystals) {
      const m = this.crystalMeshes.get(c.spec.id);
      if (!m) continue;
      if (c.collected) {
        m.isVisible = false;
      } else {
        m.isVisible = true;
        m.rotation.y += dt * 3.0;
        m.position.y = c.spec.position.y + Math.sin(elapsed * 3.4 + c.spec.position.z) * 0.14;
      }
    }

    for (const deco of this.scenerySpinNodes) {
      deco.rotation.z += dt * 0.48;
    }
    for (const pt of this.particleNodes) {
      pt.mesh.position.y = pt.baseY + Math.sin(elapsed * 1.4 + pt.phase) * 0.4;
      pt.mesh.rotation.y += dt * 1.2;
    }
  }

  public dispose(): void {
    sceneCleanup: {
      this.platformMeshes.clear();
      this.obstacleMeshes.clear();
      this.creatureMeshes.clear();
      this.checkpointRings.clear();
      this.crystalMeshes.clear();
      this.scenerySpinNodes = [];
      this.particleNodes = [];
      this.shadowGen?.dispose();
      this.envTex?.dispose();
      this.skyTex?.dispose();
      this.floorTex?.dispose();
      this.levelRoot.dispose(false, true);
      this.worldRoot.dispose(false, true);
      break sceneCleanup;
    }
  }
}
