import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  ShadowGenerator,
  SpotLight,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { CarSkin } from '../types.js';

export interface BuiltVehicleMesh {
  root: TransformNode;
  chassisPivot: TransformNode;
  wheelSpins: TransformNode[];
  frontSteerPivots: TransformNode[];
  paintMaterial: PBRMaterial;
  accentMaterial: PBRMaterial;
  tailLightMaterial: StandardMaterial;
  headLightSpots: SpotLight[];
  setSkin(skin: CarSkin): void;
  setLights(headlightsOn: boolean, braking: boolean): void;
  dispose(): void;
}

function hexToColor3(hex: string): Color3 {
  return Color3.FromHexString(hex);
}

export function createSportsCarMesh(
  scene: Scene,
  namePrefix: string,
  skin: CarSkin,
  shadowGen: ShadowGenerator | null,
  enableHeadlightSpots: boolean
): BuiltVehicleMesh {
  const root = new TransformNode(`${namePrefix}-root`, scene);
  const chassisPivot = new TransformNode(`${namePrefix}-chassisPivot`, scene);
  chassisPivot.parent = root;

  const paintMat = new PBRMaterial(`${namePrefix}-paint`, scene);
  paintMat.albedoColor = hexToColor3(skin.bodyHex);
  paintMat.metallic = skin.metalness;
  paintMat.roughness = skin.roughness;
  paintMat.clearCoat.isEnabled = true;
  paintMat.clearCoat.intensity = 0.85;
  paintMat.clearCoat.roughness = 0.12;

  const accentMat = new PBRMaterial(`${namePrefix}-accent`, scene);
  accentMat.albedoColor = hexToColor3(skin.accentHex);
  accentMat.metallic = 0.65;
  accentMat.roughness = 0.25;

  const carbonMat = new PBRMaterial(`${namePrefix}-carbon`, scene);
  carbonMat.albedoColor = new Color3(0.06, 0.07, 0.09);
  carbonMat.metallic = 0.2;
  carbonMat.roughness = 0.55;

  const glassMat = new PBRMaterial(`${namePrefix}-glass`, scene);
  glassMat.albedoColor = new Color3(0.03, 0.05, 0.09);
  glassMat.metallic = 0.1;
  glassMat.roughness = 0.06;
  glassMat.alpha = 0.86;
  glassMat.clearCoat.isEnabled = true;

  const tireMat = new PBRMaterial(`${namePrefix}-tire`, scene);
  tireMat.albedoColor = new Color3(0.05, 0.05, 0.06);
  tireMat.metallic = 0.05;
  tireMat.roughness = 0.82;

  const alloyMat = new PBRMaterial(`${namePrefix}-alloy`, scene);
  alloyMat.albedoColor = new Color3(0.76, 0.82, 0.88);
  alloyMat.metallic = 0.88;
  alloyMat.roughness = 0.2;

  const headlightMat = new StandardMaterial(`${namePrefix}-headlightMat`, scene);
  headlightMat.diffuseColor = new Color3(0.8, 0.95, 1.0);
  headlightMat.emissiveColor = new Color3(0.55, 0.85, 1.0);

  const tailLightMat = new StandardMaterial(`${namePrefix}-taillightMat`, scene);
  tailLightMat.diffuseColor = new Color3(0.65, 0.08, 0.12);
  tailLightMat.emissiveColor = new Color3(0.38, 0.04, 0.06);

  const shadowCasters: Mesh[] = [];

  // 1. Carbon Underbody Floor + Front Aerodynamic Splitter + Rear Diffuser
  const underbody = MeshBuilder.CreateBox(
    `${namePrefix}-underbody`,
    { width: 2.04, height: 0.12, depth: 4.55 },
    scene
  );
  underbody.parent = chassisPivot;
  underbody.position.set(0, 0.22, 0.02);
  underbody.material = carbonMat;

  const splitter = MeshBuilder.CreateBox(
    `${namePrefix}-splitter`,
    { width: 2.08, height: 0.07, depth: 0.48 },
    scene
  );
  splitter.parent = chassisPivot;
  splitter.position.set(0, 0.2, 2.26);
  splitter.material = carbonMat;

  // 2. Main Sculpted Lower Body Shell & Tapered Nose Hood
  const mainBody = MeshBuilder.CreateBox(
    `${namePrefix}-mainBody`,
    { width: 1.98, height: 0.44, depth: 3.3 },
    scene
  );
  mainBody.parent = chassisPivot;
  mainBody.position.set(0, 0.46, -0.2);
  mainBody.material = paintMat;
  shadowCasters.push(mainBody);

  const slopedNose = MeshBuilder.CreateBox(
    `${namePrefix}-nose`,
    { width: 1.84, height: 0.34, depth: 1.35 },
    scene
  );
  slopedNose.parent = chassisPivot;
  slopedNose.position.set(0, 0.42, 1.65);
  slopedNose.rotation.x = 0.16;
  slopedNose.material = paintMat;
  shadowCasters.push(slopedNose);

  // Flared Wheel Arch Fenders (4 sculpted pods)
  const archOffsets: Array<[number, number]> = [
    [-0.9, 1.4],
    [0.9, 1.4],
    [-0.92, -1.35],
    [0.92, -1.35],
  ];
  archOffsets.forEach(([ax, az], idx) => {
    const arch = MeshBuilder.CreateBox(
      `${namePrefix}-arch-${idx}`,
      { width: 0.34, height: 0.36, depth: 1.04 },
      scene
    );
    arch.parent = chassisPivot;
    arch.position.set(ax, 0.5, az);
    arch.material = paintMat;
  });

  // Side Trim Accent Blades
  for (const side of [-1, 1]) {
    const blade = MeshBuilder.CreateBox(
      `${namePrefix}-blade-${side}`,
      { width: 0.06, height: 0.1, depth: 2.25 },
      scene
    );
    blade.parent = chassisPivot;
    blade.position.set(side * 1.01, 0.36, 0.05);
    blade.material = accentMat;

    // Side Mirrors
    const mirror = MeshBuilder.CreateBox(
      `${namePrefix}-mirror-${side}`,
      { width: 0.2, height: 0.1, depth: 0.16 },
      scene
    );
    mirror.parent = chassisPivot;
    mirror.position.set(side * 0.96, 0.78, 0.58);
    mirror.material = carbonMat;
  }

  // 3. Curved Cockpit Canopy & Panoramic Glass
  const roof = MeshBuilder.CreateBox(
    `${namePrefix}-roof`,
    { width: 1.38, height: 0.34, depth: 1.55 },
    scene
  );
  roof.parent = chassisPivot;
  roof.position.set(0, 0.86, -0.18);
  roof.material = paintMat;
  shadowCasters.push(roof);

  const windshield = MeshBuilder.CreateBox(
    `${namePrefix}-windshield`,
    { width: 1.34, height: 0.38, depth: 0.88 },
    scene
  );
  windshield.parent = chassisPivot;
  windshield.position.set(0, 0.78, 0.65);
  windshield.rotation.x = 0.52;
  windshield.material = glassMat;

  const rearGlass = MeshBuilder.CreateBox(
    `${namePrefix}-rearGlass`,
    { width: 1.3, height: 0.32, depth: 0.92 },
    scene
  );
  rearGlass.parent = chassisPivot;
  rearGlass.position.set(0, 0.78, -1.02);
  rearGlass.rotation.x = -0.38;
  rearGlass.material = glassMat;

  const sideWindows = MeshBuilder.CreateBox(
    `${namePrefix}-sideWindows`,
    { width: 1.42, height: 0.24, depth: 1.38 },
    scene
  );
  sideWindows.parent = chassisPivot;
  sideWindows.position.set(0, 0.82, -0.16);
  sideWindows.material = glassMat;

  // 4. Sculpted GT Rear Spoiler + Stays
  const wing = MeshBuilder.CreateBox(
    `${namePrefix}-wing`,
    { width: 1.98, height: 0.08, depth: 0.42 },
    scene
  );
  wing.parent = chassisPivot;
  wing.position.set(0, 1.02, -1.88);
  wing.rotation.x = 0.1;
  wing.material = carbonMat;
  shadowCasters.push(wing);

  const wingTip = MeshBuilder.CreateBox(
    `${namePrefix}-wingStripe`,
    { width: 1.96, height: 0.03, depth: 0.12 },
    scene
  );
  wingTip.parent = chassisPivot;
  wingTip.position.set(0, 1.06, -1.96);
  wingTip.material = accentMat;

  for (const sx of [-0.48, 0.48]) {
    const strut = MeshBuilder.CreateBox(
      `${namePrefix}-wingStrut-${sx}`,
      { width: 0.07, height: 0.36, depth: 0.16 },
      scene
    );
    strut.parent = chassisPivot;
    strut.position.set(sx, 0.82, -1.82);
    strut.material = carbonMat;
  }

  // 5. Recessed Front Grille, Dual LED Headlights & Rear Taillight Bar
  const grille = MeshBuilder.CreateBox(
    `${namePrefix}-grille`,
    { width: 1.15, height: 0.18, depth: 0.08 },
    scene
  );
  grille.parent = chassisPivot;
  grille.position.set(0, 0.33, 2.28);
  grille.material = carbonMat;

  for (const hx of [-0.68, 0.68]) {
    const hl = MeshBuilder.CreateBox(
      `${namePrefix}-hl-${hx}`,
      { width: 0.34, height: 0.1, depth: 0.09 },
      scene
    );
    hl.parent = chassisPivot;
    hl.position.set(hx, 0.46, 2.26);
    hl.material = headlightMat;
  }

  const tailBar = MeshBuilder.CreateBox(
    `${namePrefix}-tailbar`,
    { width: 1.72, height: 0.11, depth: 0.08 },
    scene
  );
  tailBar.parent = chassisPivot;
  tailBar.position.set(0, 0.56, -1.88);
  tailBar.material = tailLightMat;

  // Dynamic Real SpotLights for Night/Sunset Headlights
  const headLightSpots: SpotLight[] = [];
  if (enableHeadlightSpots) {
    for (const hx of [-0.65, 0.65]) {
      const spot = new SpotLight(
        `${namePrefix}-spot-${hx}`,
        new Vector3(hx, 0.55, 2.3),
        new Vector3(0, -0.14, 1),
        0.75,
        8,
        scene
      );
      spot.parent = root;
      spot.intensity = 0;
      spot.range = 65;
      spot.diffuse = new Color3(0.82, 0.94, 1.0);
      headLightSpots.push(spot);
    }
  }

  // 6. Four Detailed Wheels + Tires + Alloy Spokes
  const wheelSpins: TransformNode[] = [];
  const frontSteerPivots: TransformNode[] = [];
  const wheelCoords: Array<{ x: number; y: number; z: number; isFront: boolean }> = [
    { x: -0.96, y: 0.35, z: 1.4, isFront: true },
    { x: 0.96, y: 0.35, z: 1.4, isFront: true },
    { x: -0.98, y: 0.35, z: -1.35, isFront: false },
    { x: 0.98, y: 0.35, z: -1.35, isFront: false },
  ];

  wheelCoords.forEach((wc, idx) => {
    const steerPivot = new TransformNode(`${namePrefix}-steer-${idx}`, scene);
    steerPivot.parent = root;
    steerPivot.position.set(wc.x, wc.y, wc.z);
    if (wc.isFront) frontSteerPivots.push(steerPivot);

    const spinNode = new TransformNode(`${namePrefix}-spin-${idx}`, scene);
    spinNode.parent = steerPivot;
    wheelSpins.push(spinNode);

    const tire = MeshBuilder.CreateCylinder(
      `${namePrefix}-tire-${idx}`,
      { diameter: 0.7, height: 0.34, tessellation: 24 },
      scene
    );
    tire.rotation.z = Math.PI / 2;
    tire.parent = spinNode;
    tire.material = tireMat;
    shadowCasters.push(tire);

    const rim = MeshBuilder.CreateCylinder(
      `${namePrefix}-rim-${idx}`,
      { diameter: 0.46, height: 0.35, tessellation: 18 },
      scene
    );
    rim.rotation.z = Math.PI / 2;
    rim.parent = spinNode;
    rim.material = alloyMat;

    const hub = MeshBuilder.CreateCylinder(
      `${namePrefix}-hub-${idx}`,
      { diameter: 0.16, height: 0.37, tessellation: 12 },
      scene
    );
    hub.rotation.z = Math.PI / 2;
    hub.parent = spinNode;
    hub.material = accentMat;
  });

  if (shadowGen) {
    for (const m of shadowCasters) {
      shadowGen.addShadowCaster(m);
    }
  }

  return {
    root,
    chassisPivot,
    wheelSpins,
    frontSteerPivots,
    paintMaterial: paintMat,
    accentMaterial: accentMat,
    tailLightMaterial: tailLightMat,
    headLightSpots,
    setSkin(nextSkin: CarSkin) {
      paintMat.albedoColor = hexToColor3(nextSkin.bodyHex);
      paintMat.metallic = nextSkin.metalness;
      paintMat.roughness = nextSkin.roughness;
      accentMat.albedoColor = hexToColor3(nextSkin.accentHex);
    },
    setLights(headlightsOn: boolean, braking: boolean) {
      headlightMat.emissiveColor = headlightsOn
        ? new Color3(0.85, 0.96, 1.0)
        : new Color3(0.45, 0.72, 0.9);
      for (const s of headLightSpots) {
        s.intensity = headlightsOn ? 2.4 : 0;
      }
      tailLightMat.emissiveColor = braking
        ? new Color3(1.0, 0.14, 0.16)
        : new Color3(0.38, 0.04, 0.06);
    },
    dispose() {
      root.dispose(false, true);
    },
  };
}

export class DriftEffectsPool {
  private puffs: Array<{ mesh: Mesh; age: number; maxAge: number; vx: number; vy: number; vz: number }> = [];
  private skids: Array<{ mesh: Mesh; active: boolean }> = [];
  private nextPuff = 0;
  private nextSkid = 0;
  private emitAccumulator = 0;
  private puffMat: StandardMaterial;
  private skidMat: StandardMaterial;

  constructor(scene: Scene, particleDensity = 1) {
    this.puffMat = new StandardMaterial('driftSmokeMat', scene);
    this.puffMat.diffuseColor = new Color3(0.82, 0.88, 0.95);
    this.puffMat.emissiveColor = new Color3(0.2, 0.25, 0.32);
    this.puffMat.alpha = 0.42;
    this.puffMat.specularColor = Color3.Black();

    this.skidMat = new StandardMaterial('skidMarkMat', scene);
    this.skidMat.diffuseColor = new Color3(0.03, 0.04, 0.05);
    this.skidMat.alpha = 0.55;
    this.skidMat.specularColor = Color3.Black();

    const puffCount = Math.max(6, Math.round(18 * particleDensity));
    for (let i = 0; i < puffCount; i++) {
      const m = MeshBuilder.CreateSphere(`smoke-${i}`, { diameter: 0.55, segments: 6 }, scene);
      m.material = this.puffMat;
      m.isVisible = false;
      m.isPickable = false;
      this.puffs.push({ mesh: m, age: 1, maxAge: 1, vx: 0, vy: 0, vz: 0 });
    }

    const skidCount = Math.max(8, Math.round(28 * particleDensity));
    for (let i = 0; i < skidCount; i++) {
      const s = MeshBuilder.CreateBox(`skid-${i}`, { width: 0.26, height: 0.02, depth: 1.3 }, scene);
      s.material = this.skidMat;
      s.isVisible = false;
      s.isPickable = false;
      this.skids.push({ mesh: s, active: false });
    }
  }

  public update(
    dt: number,
    carX: number,
    carY: number,
    carZ: number,
    heading: number,
    isDrifting: boolean
  ): void {
    // Advance active smoke puffs
    for (const p of this.puffs) {
      if (p.age < p.maxAge) {
        p.age += dt;
        if (p.age >= p.maxAge) {
          p.mesh.isVisible = false;
        } else {
          const progress = p.age / p.maxAge;
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.position.z += p.vz * dt;
          const sc = 0.65 + progress * 1.45;
          p.mesh.scaling.setAll(sc);
        }
      }
    }

    if (!isDrifting) return;
    this.emitAccumulator += dt;
    if (this.emitAccumulator < 0.045) return;
    this.emitAccumulator = 0;

    const rearX = -Math.sin(heading) * 1.35;
    const rearZ = -Math.cos(heading) * 1.35;
    const rx = Math.cos(heading) * 0.92;
    const rz = -Math.sin(heading) * 0.92;

    for (const side of [-1, 1]) {
      const wx = carX + rearX + side * rx;
      const wz = carZ + rearZ + side * rz;

      // Smoke puff
      const puff = this.puffs[this.nextPuff % this.puffs.length];
      this.nextPuff += 1;
      puff.mesh.position.set(wx, carY + 0.16, wz);
      puff.mesh.scaling.setAll(0.6);
      puff.mesh.isVisible = true;
      puff.age = 0;
      puff.maxAge = 0.48;
      puff.vx = (Math.random() - 0.5) * 0.8;
      puff.vy = 1.1 + Math.random() * 0.5;
      puff.vz = (Math.random() - 0.5) * 0.8;

      // Ground skid strip
      const skid = this.skids[this.nextSkid % this.skids.length];
      this.nextSkid += 1;
      skid.mesh.position.set(wx, carY + 0.04, wz);
      skid.mesh.rotation.y = heading;
      skid.mesh.isVisible = true;
      skid.active = true;
    }
  }

  public clear(): void {
    for (const p of this.puffs) {
      p.age = p.maxAge;
      p.mesh.isVisible = false;
    }
    for (const s of this.skids) {
      s.active = false;
      s.mesh.isVisible = false;
    }
  }

  public dispose(): void {
    for (const p of this.puffs) p.mesh.dispose();
    for (const s of this.skids) s.mesh.dispose();
    this.puffMat.dispose();
    this.skidMat.dispose();
  }
}
