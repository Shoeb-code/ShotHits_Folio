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
  VertexData,
} from '@babylonjs/core';
import type { CarModelId, CarSkin } from '../types.js';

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

interface BodyStation {
  z: number;
  yBot: number;
  yShoulder: number;
  yTop: number;
  wBot: number;
  wMid: number;
  wTop: number;
}

function createCrossSectionPath(st: BodyStation): Vector3[] {
  // Closed curved 9-point cross section (bottom-center -> right -> crown -> left -> close)
  return [
    new Vector3(0, st.yBot, st.z),
    new Vector3(st.wBot * 0.72, st.yBot, st.z),
    new Vector3(st.wMid, st.yShoulder * 0.72 + st.yBot * 0.28, st.z),
    new Vector3(st.wMid * 0.94, st.yShoulder, st.z),
    new Vector3(st.wTop, st.yTop, st.z),
    new Vector3(0, st.yTop + 0.03, st.z),
    new Vector3(-st.wTop, st.yTop, st.z),
    new Vector3(-st.wMid * 0.94, st.yShoulder, st.z),
    new Vector3(-st.wMid, st.yShoulder * 0.72 + st.yBot * 0.28, st.z),
    new Vector3(-st.wBot * 0.72, st.yBot, st.z),
    new Vector3(0, st.yBot, st.z),
  ];
}

function buildLoftedMesh(
  name: string,
  stations: BodyStation[],
  scene: Scene,
  material: PBRMaterial
): Mesh {
  const paths = stations.map(createCrossSectionPath);
  const mesh = MeshBuilder.CreateRibbon(
    name,
    { pathArray: paths, closeArray: false, closePath: false, sideOrientation: Mesh.DOUBLESIDE },
    scene
  );
  // Smooth vertex normals across automotive curvature
  const positions = mesh.getVerticesData('position');
  const indices = mesh.getIndices();
  if (positions && indices) {
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    mesh.setVerticesData('normal', normals);
  }
  mesh.material = material;
  return mesh;
}

function getCarBodyStations(modelId: CarModelId): {
  body: BodyStation[];
  canopy: BodyStation[];
  wingStyle: 'coupe' | 'hyper' | 'gt';
} {
  if (modelId === 'supercar') {
    return {
      wingStyle: 'hyper',
      body: [
        { z: 2.38, yBot: 0.14, yShoulder: 0.24, yTop: 0.26, wBot: 0.62, wMid: 0.78, wTop: 0.56 },
        { z: 2.15, yBot: 0.14, yShoulder: 0.36, yTop: 0.41, wBot: 0.88, wMid: 0.98, wTop: 0.78 },
        { z: 1.5, yBot: 0.14, yShoulder: 0.56, yTop: 0.62, wBot: 0.96, wMid: 1.06, wTop: 0.82 },
        { z: 0.75, yBot: 0.15, yShoulder: 0.54, yTop: 0.61, wBot: 0.92, wMid: 1.0, wTop: 0.78 },
        { z: -0.1, yBot: 0.15, yShoulder: 0.56, yTop: 0.62, wBot: 0.94, wMid: 1.02, wTop: 0.8 },
        { z: -0.95, yBot: 0.15, yShoulder: 0.68, yTop: 0.73, wBot: 0.98, wMid: 1.1, wTop: 0.84 },
        { z: -1.75, yBot: 0.18, yShoulder: 0.66, yTop: 0.72, wBot: 0.95, wMid: 1.06, wTop: 0.82 },
        { z: -2.28, yBot: 0.26, yShoulder: 0.58, yTop: 0.64, wBot: 0.84, wMid: 0.94, wTop: 0.72 },
      ],
      canopy: [
        { z: 0.95, yBot: 0.56, yShoulder: 0.64, yTop: 0.66, wBot: 0.68, wMid: 0.66, wTop: 0.54 },
        { z: 0.2, yBot: 0.58, yShoulder: 0.92, yTop: 1.01, wBot: 0.72, wMid: 0.68, wTop: 0.54 },
        { z: -0.6, yBot: 0.62, yShoulder: 0.9, yTop: 0.98, wBot: 0.7, wMid: 0.64, wTop: 0.5 },
        { z: -1.45, yBot: 0.66, yShoulder: 0.72, yTop: 0.75, wBot: 0.62, wMid: 0.56, wTop: 0.42 },
      ],
    };
  }

  if (modelId === 'track-racer') {
    return {
      wingStyle: 'gt',
      body: [
        { z: 2.36, yBot: 0.12, yShoulder: 0.28, yTop: 0.32, wBot: 0.86, wMid: 0.98, wTop: 0.76 },
        { z: 2.05, yBot: 0.12, yShoulder: 0.44, yTop: 0.5, wBot: 0.98, wMid: 1.08, wTop: 0.88 },
        { z: 1.38, yBot: 0.13, yShoulder: 0.62, yTop: 0.68, wBot: 1.02, wMid: 1.12, wTop: 0.9 },
        { z: 0.62, yBot: 0.14, yShoulder: 0.58, yTop: 0.66, wBot: 0.98, wMid: 1.06, wTop: 0.86 },
        { z: -0.22, yBot: 0.14, yShoulder: 0.6, yTop: 0.67, wBot: 0.98, wMid: 1.07, wTop: 0.86 },
        { z: -1.15, yBot: 0.15, yShoulder: 0.69, yTop: 0.75, wBot: 1.02, wMid: 1.13, wTop: 0.9 },
        { z: -1.85, yBot: 0.18, yShoulder: 0.68, yTop: 0.74, wBot: 0.98, wMid: 1.08, wTop: 0.86 },
        { z: -2.26, yBot: 0.24, yShoulder: 0.62, yTop: 0.67, wBot: 0.9, wMid: 0.98, wTop: 0.8 },
      ],
      canopy: [
        { z: 0.82, yBot: 0.62, yShoulder: 0.7, yTop: 0.72, wBot: 0.72, wMid: 0.68, wTop: 0.56 },
        { z: 0.12, yBot: 0.64, yShoulder: 0.98, yTop: 1.08, wBot: 0.75, wMid: 0.7, wTop: 0.58 },
        { z: -0.75, yBot: 0.65, yShoulder: 0.96, yTop: 1.05, wBot: 0.72, wMid: 0.66, wTop: 0.52 },
        { z: -1.52, yBot: 0.68, yShoulder: 0.75, yTop: 0.78, wBot: 0.64, wMid: 0.58, wTop: 0.45 },
      ],
    };
  }

  // Default: Street Racer (sleek modern sports coupe)
  return {
    wingStyle: 'coupe',
    body: [
      { z: 2.3, yBot: 0.15, yShoulder: 0.3, yTop: 0.34, wBot: 0.78, wMid: 0.9, wTop: 0.68 },
      { z: 1.98, yBot: 0.15, yShoulder: 0.45, yTop: 0.52, wBot: 0.9, wMid: 1.0, wTop: 0.82 },
      { z: 1.32, yBot: 0.16, yShoulder: 0.62, yTop: 0.68, wBot: 0.94, wMid: 1.02, wTop: 0.84 },
      { z: 0.55, yBot: 0.16, yShoulder: 0.6, yTop: 0.66, wBot: 0.92, wMid: 0.99, wTop: 0.8 },
      { z: -0.3, yBot: 0.16, yShoulder: 0.61, yTop: 0.67, wBot: 0.93, wMid: 1.01, wTop: 0.82 },
      { z: -1.18, yBot: 0.17, yShoulder: 0.68, yTop: 0.74, wBot: 0.95, wMid: 1.04, wTop: 0.85 },
      { z: -1.85, yBot: 0.2, yShoulder: 0.66, yTop: 0.72, wBot: 0.9, wMid: 0.98, wTop: 0.8 },
      { z: -2.2, yBot: 0.26, yShoulder: 0.58, yTop: 0.64, wBot: 0.82, wMid: 0.9, wTop: 0.74 },
    ],
    canopy: [
      { z: 0.78, yBot: 0.62, yShoulder: 0.72, yTop: 0.74, wBot: 0.7, wMid: 0.68, wTop: 0.56 },
      { z: 0.05, yBot: 0.64, yShoulder: 1.0, yTop: 1.1, wBot: 0.74, wMid: 0.7, wTop: 0.58 },
      { z: -0.78, yBot: 0.65, yShoulder: 0.98, yTop: 1.06, wBot: 0.7, wMid: 0.66, wTop: 0.54 },
      { z: -1.48, yBot: 0.68, yShoulder: 0.76, yTop: 0.78, wBot: 0.62, wMid: 0.58, wTop: 0.46 },
    ],
  };
}

export function createSportsCarMesh(
  scene: Scene,
  namePrefix: string,
  skin: CarSkin,
  shadowGen: ShadowGenerator | null,
  enableHeadlightSpots: boolean,
  modelId: CarModelId = 'street-racer'
): BuiltVehicleMesh {
  const root = new TransformNode(`${namePrefix}-root`, scene);
  const chassisPivot = new TransformNode(`${namePrefix}-chassisPivot`, scene);
  chassisPivot.parent = root;

  const paintMat = new PBRMaterial(`${namePrefix}-paint`, scene);
  paintMat.albedoColor = Color3.FromHexString(skin.bodyHex);
  paintMat.metallic = skin.metalness;
  paintMat.roughness = skin.roughness;
  paintMat.clearCoat.isEnabled = true;
  paintMat.clearCoat.intensity = 0.9;
  paintMat.clearCoat.roughness = 0.1;

  const accentMat = new PBRMaterial(`${namePrefix}-accent`, scene);
  accentMat.albedoColor = Color3.FromHexString(skin.accentHex);
  accentMat.metallic = 0.75;
  accentMat.roughness = 0.22;

  const carbonMat = new PBRMaterial(`${namePrefix}-carbon`, scene);
  carbonMat.albedoColor = new Color3(0.05, 0.06, 0.08);
  carbonMat.metallic = 0.25;
  carbonMat.roughness = 0.48;

  const glassMat = new PBRMaterial(`${namePrefix}-glass`, scene);
  glassMat.albedoColor = new Color3(0.02, 0.04, 0.08);
  glassMat.metallic = 0.2;
  glassMat.roughness = 0.05;
  glassMat.alpha = 0.88;
  glassMat.clearCoat.isEnabled = true;

  const tireMat = new PBRMaterial(`${namePrefix}-tire`, scene);
  tireMat.albedoColor = new Color3(0.04, 0.045, 0.05);
  tireMat.metallic = 0.04;
  tireMat.roughness = 0.85;

  const alloyMat = new PBRMaterial(`${namePrefix}-alloy`, scene);
  alloyMat.albedoColor = new Color3(0.82, 0.87, 0.92);
  alloyMat.metallic = 0.92;
  alloyMat.roughness = 0.16;

  const rotorMat = new PBRMaterial(`${namePrefix}-rotor`, scene);
  rotorMat.albedoColor = new Color3(0.45, 0.5, 0.56);
  rotorMat.metallic = 0.85;
  rotorMat.roughness = 0.35;

  const headlightMat = new StandardMaterial(`${namePrefix}-headlightMat`, scene);
  headlightMat.diffuseColor = new Color3(0.85, 0.96, 1.0);
  headlightMat.emissiveColor = new Color3(0.6, 0.88, 1.0);

  const tailLightMat = new StandardMaterial(`${namePrefix}-taillightMat`, scene);
  tailLightMat.diffuseColor = new Color3(0.75, 0.08, 0.12);
  tailLightMat.emissiveColor = new Color3(0.42, 0.04, 0.06);

  const spec = getCarBodyStations(modelId);
  const shadowCasters: Mesh[] = [];

  // 1. Sculpted Curvy Automotive Fuselage + Curved Glass Canopy
  const fuselage = buildLoftedMesh(`${namePrefix}-fuselage`, spec.body, scene, paintMat);
  fuselage.parent = chassisPivot;
  shadowCasters.push(fuselage);

  const canopy = buildLoftedMesh(`${namePrefix}-canopy`, spec.canopy, scene, glassMat);
  canopy.parent = chassisPivot;
  shadowCasters.push(canopy);

  // Subtle metallic roof cap + hood aero dome + front intake grille
  const roofSpine = MeshBuilder.CreateBox(
    `${namePrefix}-roofSpine`,
    { width: 0.98, height: 0.05, depth: 0.96 },
    scene
  );
  roofSpine.parent = chassisPivot;
  roofSpine.position.set(0, modelId === 'supercar' ? 0.99 : 1.07, -0.32);
  roofSpine.material = paintMat;

  const hoodScoop = MeshBuilder.CreateBox(
    `${namePrefix}-hoodScoop`,
    { width: modelId === 'supercar' ? 0.62 : 0.72, height: 0.045, depth: 0.92 },
    scene
  );
  hoodScoop.parent = chassisPivot;
  hoodScoop.position.set(0, modelId === 'supercar' ? 0.61 : 0.67, 1.42);
  hoodScoop.rotation.x = 0.14;
  hoodScoop.material = carbonMat;

  const frontGrille = MeshBuilder.CreateBox(
    `${namePrefix}-grille`,
    { width: 1.24, height: 0.18, depth: 0.08 },
    scene
  );
  frontGrille.parent = chassisPivot;
  frontGrille.position.set(0, 0.28, 2.33);
  frontGrille.material = carbonMat;

  const grilleBar = MeshBuilder.CreateBox(
    `${namePrefix}-grilleBar`,
    { width: 1.18, height: 0.03, depth: 0.09 },
    scene
  );
  grilleBar.parent = chassisPivot;
  grilleBar.position.set(0, 0.28, 2.34);
  grilleBar.material = accentMat;

  // Front Carbon Aero Splitter & Side Skirts
  const frontLip = MeshBuilder.CreateBox(
    `${namePrefix}-splitter`,
    { width: modelId === 'track-racer' ? 2.12 : 1.9, height: 0.05, depth: 0.44 },
    scene
  );
  frontLip.parent = chassisPivot;
  frontLip.position.set(0, 0.14, 2.26);
  frontLip.material = carbonMat;

  const rearDiffuser = MeshBuilder.CreateBox(
    `${namePrefix}-diffuser`,
    { width: 1.68, height: 0.16, depth: 0.22 },
    scene
  );
  rearDiffuser.parent = chassisPivot;
  rearDiffuser.position.set(0, 0.24, -2.18);
  rearDiffuser.material = carbonMat;

  // Sculpted Wheel Arch Fenders over all 4 tires
  const archHalf = modelId === 'track-racer' ? 1.03 : 0.96;
  for (const [axIdx, ax] of [
    [-archHalf, 1.4],
    [archHalf, 1.4],
    [-archHalf - 0.02, -1.35],
    [archHalf + 0.02, -1.35],
  ].entries()) {
    const arch = MeshBuilder.CreateBox(
      `${namePrefix}-arch-${axIdx}`,
      { width: 0.18, height: 0.1, depth: 0.86 },
      scene
    );
    arch.parent = chassisPivot;
    arch.position.set(ax[0], 0.67, ax[1]);
    arch.material = modelId === 'track-racer' ? carbonMat : paintMat;
  }

  // Dual Chrome Exhaust Tips + Side Accent Blades + Aero Mirrors
  for (const side of [-1, 1]) {
    const blade = MeshBuilder.CreateBox(
      `${namePrefix}-skirt-${side}`,
      { width: 0.06, height: 0.07, depth: 2.0 },
      scene
    );
    blade.parent = chassisPivot;
    blade.position.set(side * (modelId === 'track-racer' ? 1.06 : 0.96), 0.2, 0.02);
    blade.material = accentMat;

    const mirrorArm = MeshBuilder.CreateBox(
      `${namePrefix}-mirror-${side}`,
      { width: 0.2, height: 0.09, depth: 0.15 },
      scene
    );
    mirrorArm.parent = chassisPivot;
    mirrorArm.position.set(side * 0.92, 0.74, 0.6);
    mirrorArm.rotation.y = side * -0.18;
    mirrorArm.material = carbonMat;

    const exhaust = MeshBuilder.CreateCylinder(
      `${namePrefix}-exhaust-${side}`,
      { diameter: 0.12, height: 0.22, tessellation: 14 },
      scene
    );
    exhaust.rotation.x = Math.PI / 2;
    exhaust.parent = chassisPivot;
    exhaust.position.set(side * 0.42, 0.24, -2.26);
    exhaust.material = alloyMat;
  }

  // Model-Distinct Spoiler Architecture
  if (spec.wingStyle === 'gt') {
    const gtWing = MeshBuilder.CreateBox(
      `${namePrefix}-gtWing`,
      { width: 2.1, height: 0.06, depth: 0.42 },
      scene
    );
    gtWing.parent = chassisPivot;
    gtWing.position.set(0, 1.08, -2.02);
    gtWing.rotation.x = 0.12;
    gtWing.material = carbonMat;
    shadowCasters.push(gtWing);

    const wingEdge = MeshBuilder.CreateBox(
      `${namePrefix}-gtWingEdge`,
      { width: 2.08, height: 0.03, depth: 0.08 },
      scene
    );
    wingEdge.parent = chassisPivot;
    wingEdge.position.set(0, 1.12, -2.18);
    wingEdge.material = accentMat;

    for (const sx of [-0.52, 0.52]) {
      const pylon = MeshBuilder.CreateBox(
        `${namePrefix}-pylon-${sx}`,
        { width: 0.06, height: 0.36, depth: 0.18 },
        scene
      );
      pylon.parent = chassisPivot;
      pylon.position.set(sx, 0.88, -1.96);
      pylon.material = carbonMat;
    }
  } else if (spec.wingStyle === 'hyper') {
    const activeWing = MeshBuilder.CreateBox(
      `${namePrefix}-hyperWing`,
      { width: 1.88, height: 0.05, depth: 0.34 },
      scene
    );
    activeWing.parent = chassisPivot;
    activeWing.position.set(0, 0.88, -2.06);
    activeWing.rotation.x = 0.14;
    activeWing.material = paintMat;
    for (const sx of [-0.46, 0.46]) {
      const stay = MeshBuilder.CreateBox(
        `${namePrefix}-stay-${sx}`,
        { width: 0.06, height: 0.2, depth: 0.14 },
        scene
      );
      stay.parent = chassisPivot;
      stay.position.set(sx, 0.77, -2.02);
      stay.material = carbonMat;
    }
  } else {
    // Street Racer sculpted decklid ducktail lip
    const lip = MeshBuilder.CreateBox(
      `${namePrefix}-lipSpoiler`,
      { width: 1.66, height: 0.08, depth: 0.22 },
      scene
    );
    lip.parent = chassisPivot;
    lip.position.set(0, 0.73, -2.05);
    lip.rotation.x = 0.22;
    lip.material = carbonMat;
  }

  // Headlight Blades & Full-Width Rear Tail Bar
  for (const hx of [-0.62, 0.62]) {
    const hl = MeshBuilder.CreateBox(
      `${namePrefix}-hl-${hx}`,
      { width: 0.34, height: 0.08, depth: 0.08 },
      scene
    );
    hl.parent = chassisPivot;
    hl.position.set(hx, 0.42, 2.24);
    hl.rotation.y = hx > 0 ? -0.22 : 0.22;
    hl.material = headlightMat;
  }

  const tailBar = MeshBuilder.CreateBox(
    `${namePrefix}-tailbar`,
    { width: 1.64, height: 0.08, depth: 0.08 },
    scene
  );
  tailBar.parent = chassisPivot;
  tailBar.position.set(0, 0.56, -2.21);
  tailBar.material = tailLightMat;

  const headLightSpots: SpotLight[] = [];
  if (enableHeadlightSpots) {
    for (const hx of [-0.62, 0.62]) {
      const spot = new SpotLight(
        `${namePrefix}-spot-${hx}`,
        new Vector3(hx, 0.5, 2.3),
        new Vector3(0, -0.14, 1),
        0.78,
        7,
        scene
      );
      spot.parent = root;
      spot.intensity = 0;
      spot.range = 75;
      spot.diffuse = new Color3(0.85, 0.96, 1.0);
      headLightSpots.push(spot);
    }
  }

  // 4 Detailed Multi-Spoke Wheels, Tires & Brake Rotors
  const wheelSpins: TransformNode[] = [];
  const frontSteerPivots: TransformNode[] = [];
  const tireWidth = modelId === 'track-racer' ? 0.38 : 0.33;
  const trackHalf = modelId === 'track-racer' ? 0.98 : 0.92;
  const wheelCoords: Array<{ x: number; y: number; z: number; isFront: boolean }> = [
    { x: -trackHalf, y: 0.34, z: 1.4, isFront: true },
    { x: trackHalf, y: 0.34, z: 1.4, isFront: true },
    { x: -trackHalf - 0.02, y: 0.34, z: -1.35, isFront: false },
    { x: trackHalf + 0.02, y: 0.34, z: -1.35, isFront: false },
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
      { diameter: 0.68, height: tireWidth, tessellation: 28 },
      scene
    );
    tire.rotation.z = Math.PI / 2;
    tire.parent = spinNode;
    tire.material = tireMat;
    shadowCasters.push(tire);

    const rotor = MeshBuilder.CreateCylinder(
      `${namePrefix}-rotor-${idx}`,
      { diameter: 0.44, height: tireWidth + 0.01, tessellation: 18 },
      scene
    );
    rotor.rotation.z = Math.PI / 2;
    rotor.parent = spinNode;
    rotor.material = rotorMat;

    // Outer Alloy Rim Barrel + Brake Caliper + 5-Spoke Racing Wheel
    const outerSign = wc.x < 0 ? -1 : 1;
    const caliper = MeshBuilder.CreateBox(
      `${namePrefix}-caliper-${idx}`,
      { width: tireWidth + 0.03, height: 0.16, depth: 0.12 },
      scene
    );
    caliper.parent = steerPivot;
    caliper.position.set(outerSign * 0.02, 0.06, -0.15);
    caliper.material = accentMat;
    const rimRing = MeshBuilder.CreateTorus(
      `${namePrefix}-rimRing-${idx}`,
      { diameter: 0.46, thickness: 0.045, tessellation: 22 },
      scene
    );
    rimRing.rotation.z = Math.PI / 2;
    rimRing.position.x = outerSign * (tireWidth * 0.48);
    rimRing.parent = spinNode;
    rimRing.material = alloyMat;

    for (let s = 0; s < 5; s++) {
      const spoke = MeshBuilder.CreateBox(
        `${namePrefix}-spoke-${idx}-${s}`,
        { width: 0.026, height: 0.44, depth: 0.036 },
        scene
      );
      spoke.parent = spinNode;
      spoke.position.x = outerSign * (tireWidth * 0.48);
      spoke.rotation.x = (s / 5) * Math.PI;
      spoke.material = alloyMat;
    }

    const centerLock = MeshBuilder.CreateCylinder(
      `${namePrefix}-centerLock-${idx}`,
      { diameter: 0.12, height: tireWidth + 0.04, tessellation: 12 },
      scene
    );
    centerLock.rotation.z = Math.PI / 2;
    centerLock.parent = spinNode;
    centerLock.material = accentMat;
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
      paintMat.albedoColor = Color3.FromHexString(nextSkin.bodyHex);
      paintMat.metallic = nextSkin.metalness;
      paintMat.roughness = nextSkin.roughness;
      accentMat.albedoColor = Color3.FromHexString(nextSkin.accentHex);
    },
    setLights(headlightsOn: boolean, braking: boolean) {
      headlightMat.emissiveColor = headlightsOn
        ? new Color3(0.9, 0.98, 1.0)
        : new Color3(0.48, 0.76, 0.95);
      for (const s of headLightSpots) {
        s.intensity = headlightsOn ? 2.6 : 0;
      }
      tailLightMat.emissiveColor = braking
        ? new Color3(1.0, 0.12, 0.14)
        : new Color3(0.4, 0.04, 0.06);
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
    this.puffMat.diffuseColor = new Color3(0.84, 0.9, 0.96);
    this.puffMat.emissiveColor = new Color3(0.18, 0.24, 0.3);
    this.puffMat.alpha = 0.38;
    this.puffMat.specularColor = Color3.Black();

    this.skidMat = new StandardMaterial('skidMarkMat', scene);
    this.skidMat.diffuseColor = new Color3(0.02, 0.025, 0.035);
    this.skidMat.alpha = 0.52;
    this.skidMat.specularColor = Color3.Black();

    const puffCount = Math.max(6, Math.round(18 * particleDensity));
    for (let i = 0; i < puffCount; i++) {
      const m = MeshBuilder.CreateSphere(`smoke-${i}`, { diameter: 0.52, segments: 6 }, scene);
      m.material = this.puffMat;
      m.isVisible = false;
      m.isPickable = false;
      this.puffs.push({ mesh: m, age: 1, maxAge: 1, vx: 0, vy: 0, vz: 0 });
    }

    const skidCount = Math.max(10, Math.round(32 * particleDensity));
    for (let i = 0; i < skidCount; i++) {
      const s = MeshBuilder.CreateBox(`skid-${i}`, { width: 0.28, height: 0.02, depth: 1.4 }, scene);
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
          p.mesh.scaling.setAll(0.6 + progress * 1.45);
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

      const puff = this.puffs[this.nextPuff % this.puffs.length];
      this.nextPuff += 1;
      puff.mesh.position.set(wx, carY + 0.14, wz);
      puff.mesh.scaling.setAll(0.6);
      puff.mesh.isVisible = true;
      puff.age = 0;
      puff.maxAge = 0.48;
      puff.vx = (Math.random() - 0.5) * 0.7;
      puff.vy = 1.0 + Math.random() * 0.45;
      puff.vz = (Math.random() - 0.5) * 0.7;

      const skid = this.skids[this.nextSkid % this.skids.length];
      this.nextSkid += 1;
      skid.mesh.position.set(wx, carY + 0.05, wz);
      skid.mesh.rotation.y = heading;
      skid.mesh.isVisible = true;
      skid.active = true;
    }
  }

  public emitImpactBurst(x: number, y: number, z: number, count = 4): void {
    for (let i = 0; i < count; i++) {
      const puff = this.puffs[this.nextPuff % this.puffs.length];
      this.nextPuff += 1;
      puff.mesh.position.set(
        x + (Math.random() - 0.5) * 1.1,
        y + 0.45,
        z + (Math.random() - 0.5) * 1.1
      );
      puff.mesh.scaling.setAll(0.75);
      puff.mesh.isVisible = true;
      puff.age = 0;
      puff.maxAge = 0.42;
      puff.vx = (Math.random() - 0.5) * 5.2;
      puff.vy = 2.0 + Math.random() * 1.6;
      puff.vz = (Math.random() - 0.5) * 5.2;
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
