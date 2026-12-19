import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        this.onloadend?.();
        this.onload?.({ target: this });
      });
    }
  };
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(__dirname, '../public/models');
mkdirSync(outDir, { recursive: true });

function siliconeMat(color, roughness = 0.42, metalness = 0.04) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    clearcoat: 0.22,
    clearcoatRoughness: 0.45,
    sheen: 0.25,
    sheenRoughness: 0.65,
  });
}

function satinMetalMat(color, roughness = 0.24, metalness = 0.45) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    clearcoat: 0.5,
    clearcoatRoughness: 0.22,
  });
}

function glossyGlassMat(color = '#0B172A') {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
}

function buildMascotScene() {
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  root.name = 'MascotRoot';

  // Monochromatic Cerulean / Sky / Pure White PBR Palette
  const primaryMat = siliconeMat('#0EA5E9', 0.38, 0.04); // Core brand cerulean
  const deepCyanMat = siliconeMat('#0369A1', 0.36, 0.08); // Darker monochromatic accents
  const softIceMat = siliconeMat('#E0F2FE', 0.46, 0.02); // Soft ice-cyan trim
  const whiteMat = siliconeMat('#F8FAFC', 0.4, 0.02); // Satin white shell
  const visorMat = glossyGlassMat('#0A192F'); // Glossy deep navy-cyan visor
  const eyeGlowMat = satinMetalMat('#38BDF8', 0.18, 0.15); // Luminous cyan iris
  const pupilMat = glossyGlassMat('#020617');
  const soleMat = siliconeMat('#CBD5E1', 0.55, 0.05);

  // 1. Sculpted Organic Torso using smooth LatheGeometry
  const torsoPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.32, 0.04),
    new THREE.Vector2(0.54, 0.22),
    new THREE.Vector2(0.59, 0.48),
    new THREE.Vector2(0.54, 0.78),
    new THREE.Vector2(0.42, 0.98),
    new THREE.Vector2(0.24, 1.06),
    new THREE.Vector2(0.01, 1.08),
  ];
  const bodyGeo = new THREE.LatheGeometry(torsoPts, 48);
  const body = new THREE.Mesh(bodyGeo, primaryMat);
  body.name = 'Body';
  body.position.set(0, 0.28, 0);
  body.scale.set(1.04, 1.0, 0.92);
  root.add(body);

  // Recessed satin white chest plate + cyan core emblem
  const chestPlate = new THREE.Mesh(new THREE.SphereGeometry(0.41, 36, 28), whiteMat);
  chestPlate.name = 'Belly';
  chestPlate.scale.set(0.95, 1.06, 0.42);
  chestPlate.position.set(0, 0.76, 0.36);
  root.add(chestPlate);

  const chestBadgeRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 16, 36), deepCyanMat);
  chestBadgeRing.position.set(0, 0.8, 0.52);
  root.add(chestBadgeRing);

  const chestCore = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 24), eyeGlowMat);
  chestCore.rotation.x = Math.PI / 2;
  chestCore.position.set(0, 0.8, 0.52);
  root.add(chestCore);

  // Sculpted neck collar ring
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.048, 18, 40), softIceMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.32, 0.01);
  root.add(collar);

  // 2. Sculpted Head Group
  const headGroup = new THREE.Group();
  headGroup.name = 'HeadGroup';
  headGroup.position.set(0, 1.72, 0.02);

  const headShell = new THREE.Mesh(new THREE.SphereGeometry(0.56, 48, 36), whiteMat);
  headShell.name = 'Head';
  headShell.scale.set(1.08, 0.95, 1.0);
  headGroup.add(headShell);

  // Top cyan helmet cap
  const helmetCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.575, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.48),
    primaryMat
  );
  helmetCap.name = 'HelmetCap';
  helmetCap.scale.set(1.08, 0.96, 1.01);
  helmetCap.rotation.x = -0.18;
  headGroup.add(helmetCap);

  // Glossy curved face visor screen
  const visor = new THREE.Mesh(new RoundedBoxGeometry(0.78, 0.42, 0.28, 6, 0.16), visorMat);
  visor.name = 'Visor';
  visor.position.set(0, -0.02, 0.42);
  headGroup.add(visor);

  // Expressive multi-layered eyes inside visor
  for (const [name, x] of [['LeftEye', -0.17], ['RightEye', 0.17]]) {
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.088, 24, 24), eyeGlowMat);
    iris.name = name;
    iris.scale.set(1.0, 1.22, 0.55);
    iris.position.set(x, 0.01, 0.545);
    headGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.044, 16, 16), pupilMat);
    pupil.scale.set(1.0, 1.15, 0.6);
    pupil.position.set(x, 0.01, 0.575);
    headGroup.add(pupil);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), whiteMat);
    glint.position.set(x + 0.03, 0.055, 0.59);
    headGroup.add(glint);
  }

  // Friendly sculpted smile curve inside visor
  const smileGeo = new THREE.TorusGeometry(0.085, 0.018, 12, 24, Math.PI);
  const smile = new THREE.Mesh(smileGeo, eyeGlowMat);
  smile.name = 'Smile';
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.1, 0.56);
  headGroup.add(smile);

  // Side sculpted ear pods (smooth studio headphone-like pods)
  for (const side of [-1, 1]) {
    const podOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.09, 28), deepCyanMat);
    podOuter.rotation.z = Math.PI / 2;
    podOuter.position.set(side * 0.6, 0.02, 0);
    headGroup.add(podOuter);

    const podRing = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.022, 12, 28), softIceMat);
    podRing.rotation.y = Math.PI / 2;
    podRing.position.set(side * 0.64, 0.02, 0);
    headGroup.add(podRing);
  }

  // Sleek top antenna fin / bobble
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 0.24, 16), deepCyanMat);
  stem.position.set(0, 0.6, -0.02);
  headGroup.add(stem);

  const antennaBall = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 24), eyeGlowMat);
  antennaBall.name = 'AntennaBall';
  antennaBall.position.set(0, 0.74, -0.02);
  headGroup.add(antennaBall);

  root.add(headGroup);

  // 3. Articulated Arms with Shoulder Joints, Forearm Cuffs & Sculpted Hands
  function buildArm(name, side) {
    const armGroup = new THREE.Group();
    armGroup.name = name;
    armGroup.position.set(side * 0.6, 1.06, 0.02);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 20), deepCyanMat);
    armGroup.add(shoulder);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.28, 12, 20), primaryMat);
    upperArm.position.set(side * 0.14, -0.18, 0.03);
    upperArm.rotation.z = side * 0.42;
    armGroup.add(upperArm);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.026, 12, 24), softIceMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.rotation.y = side * 0.42;
    cuff.position.set(side * 0.24, -0.32, 0.05);
    armGroup.add(cuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.135, 24, 20), whiteMat);
    hand.scale.set(1.0, 1.12, 0.92);
    hand.position.set(side * 0.29, -0.4, 0.06);
    armGroup.add(hand);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.08, 8, 12), whiteMat);
    thumb.position.set(side * 0.21, -0.36, 0.14);
    thumb.rotation.z = side * -0.5;
    armGroup.add(thumb);

    return armGroup;
  }

  root.add(buildArm('LeftArm', -1));
  root.add(buildArm('RightArm', 1));

  // 4. Articulated Legs + Sculpted Sneaker Feet
  for (const [name, side] of [['LeftLeg', -1], ['RightLeg', 1]]) {
    const leg = new THREE.Group();
    leg.name = name;
    leg.position.set(side * 0.24, 0.34, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.22, 12, 20), deepCyanMat);
    thigh.position.set(0, -0.12, 0);
    leg.add(thigh);

    const shoeUpper = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.18, 0.42, 5, 0.08), whiteMat);
    shoeUpper.position.set(0, -0.32, 0.08);
    leg.add(shoeUpper);

    const shoeSole = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.07, 0.44, 4, 0.03), soleMat);
    shoeSole.position.set(0, -0.4, 0.08);
    leg.add(shoeSole);

    const toeCap = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.08, 0.16, 4, 0.04), primaryMat);
    toeCap.position.set(0, -0.34, 0.23);
    leg.add(toeCap);

    root.add(leg);
  }

  scene.add(root);
  return scene;
}

function buildToyPropsScene() {
  const scene = new THREE.Scene();

  const cyanBody = siliconeMat('#0EA5E9', 0.35, 0.06);
  const deepCyan = satinMetalMat('#0369A1', 0.25, 0.35);
  const iceCyan = siliconeMat('#BAE6FD', 0.4, 0.05);
  const pureWhite = siliconeMat('#F8FAFC', 0.36, 0.04);
  const satinSilver = satinMetalMat('#E2E8F0', 0.22, 0.55);

  // 1. Sculpted 3D Gaming Controller (Extruded rounded gamepad silhouette)
  const controller = new THREE.Group();
  controller.name = 'Controller';
  const padShape = new THREE.Shape();
  padShape.moveTo(-0.55, 0.26);
  padShape.quadraticCurveTo(0, 0.34, 0.55, 0.26);
  padShape.quadraticCurveTo(0.84, 0.2, 0.78, -0.28);
  padShape.quadraticCurveTo(0.68, -0.48, 0.46, -0.32);
  padShape.quadraticCurveTo(0.22, -0.14, 0, -0.16);
  padShape.quadraticCurveTo(-0.22, -0.14, -0.46, -0.32);
  padShape.quadraticCurveTo(-0.68, -0.48, -0.78, -0.28);
  padShape.quadraticCurveTo(-0.84, 0.2, -0.55, 0.26);

  const padGeo = new THREE.ExtrudeGeometry(padShape, {
    depth: 0.2,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 6,
    curveSegments: 24,
  });
  padGeo.center();
  const padMesh = new THREE.Mesh(padGeo, pureWhite);
  controller.add(padMesh);

  // Monochromatic thumbsticks & D-pad & action buttons
  for (const [sx, sy] of [[-0.28, 0.03], [0.16, -0.05]]) {
    const stickBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.08, 24), deepCyan);
    stickBase.rotation.x = Math.PI / 2;
    stickBase.position.set(sx, sy, 0.16);
    const stickCap = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.04, 24), cyanBody);
    stickCap.rotation.x = Math.PI / 2;
    stickCap.position.set(sx, sy, 0.2);
    controller.add(stickBase, stickCap);
  }

  const dpadH = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.075, 0.07, 3, 0.02), deepCyan);
  dpadH.position.set(-0.46, -0.04, 0.17);
  const dpadV = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.22, 0.07, 3, 0.02), deepCyan);
  dpadV.position.set(-0.46, -0.04, 0.17);
  controller.add(dpadH, dpadV);

  const btnOffsets = [[0.42, 0.11], [0.52, 0.02], [0.42, -0.07], [0.32, 0.02]];
  btnOffsets.forEach(([bx, by], i) => {
    const btn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.06, 20),
      i % 2 === 0 ? cyanBody : iceCyan
    );
    btn.rotation.x = Math.PI / 2;
    btn.position.set(bx, by, 0.17);
    controller.add(btn);
  });
  scene.add(controller);

  // 2. Realistic Beveled 3D Star
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.52 : 0.24;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) starShape.moveTo(x, y);
    else starShape.lineTo(x, y);
  }
  starShape.closePath();
  const starGeo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelSize: 0.065,
    bevelThickness: 0.065,
    bevelSegments: 5,
  });
  starGeo.center();
  const star = new THREE.Mesh(starGeo, satinMetalMat('#38BDF8', 0.2, 0.42));
  star.name = 'Star';
  scene.add(star);

  // 3. Rounded 3D Gaming Dice (RoundedBoxGeometry + Recessed Pips)
  const dice = new THREE.Group();
  dice.name = 'Dice';
  const cube = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.68, 0.68, 6, 0.12), pureWhite);
  dice.add(cube);
  const pipCoords = [
    [0, 0, 0.335], // front center
    [-0.16, 0.16, 0.335],
    [0.16, -0.16, 0.335],
    [-0.16, -0.16, 0.335],
    [0.16, 0.16, 0.335],
  ];
  for (const [px, py, pz] of pipCoords) {
    const pip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 18), cyanBody);
    pip.rotation.x = Math.PI / 2;
    pip.position.set(px, py, pz);
    dice.add(pip);
  }
  // Top face pips
  for (const [px, pz] of [[-0.14, -0.14], [0, 0], [0.14, 0.14]]) {
    const pip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 18), deepCyan);
    pip.position.set(px, 0.335, pz);
    dice.add(pip);
  }
  scene.add(dice);

  // 4. Sleek 3D Rocket (Lathe fuselage + fins + porthole)
  const rocket = new THREE.Group();
  rocket.name = 'Rocket';
  const rocketPts = [
    new THREE.Vector2(0.01, -0.45),
    new THREE.Vector2(0.18, -0.42),
    new THREE.Vector2(0.28, -0.15),
    new THREE.Vector2(0.27, 0.18),
    new THREE.Vector2(0.16, 0.44),
    new THREE.Vector2(0.01, 0.62),
  ];
  const fuselage = new THREE.Mesh(new THREE.LatheGeometry(rocketPts, 32), pureWhite);
  const noseCap = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.32, 32), cyanBody);
  noseCap.position.set(0, 0.45, 0);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.14, 24), deepCyan);
  nozzle.position.set(0, -0.47, 0);
  const winFrame = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 14, 28), satinSilver);
  winFrame.position.set(0, 0.08, 0.26);
  const winGlass = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 20), cyanBody);
  winGlass.scale.set(1, 1, 0.4);
  winGlass.position.set(0, 0.08, 0.26);
  rocket.add(fuselage, noseCap, nozzle, winFrame, winGlass);
  for (let f = 0; f < 3; f++) {
    const fin = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.28, 0.22, 3, 0.02), deepCyan);
    const a = (f / 3) * Math.PI * 2;
    fin.position.set(Math.sin(a) * 0.27, -0.28, Math.cos(a) * 0.27);
    fin.rotation.y = a;
    rocket.add(fin);
  }
  scene.add(rocket);

  // 5. Realistic Beveled 3D Coin / Token
  const coin = new THREE.Group();
  coin.name = 'Coin';
  const coinDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 36), satinMetalMat('#7DD3FC', 0.22, 0.45));
  coinDisc.rotation.x = Math.PI / 2;
  const coinRim = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.045, 16, 40), satinSilver);
  const coinEmblem = new THREE.Mesh(starGeo, pureWhite);
  coinEmblem.scale.setScalar(0.48);
  coinEmblem.position.z = 0.05;
  coin.add(coinDisc, coinRim, coinEmblem);
  scene.add(coin);

  return scene;
}

function fabricMat(color, roughness = 0.78) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0.02,
    sheen: 0.75,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color('#E0F2FE'),
  });
}

function buildCozyLoungeScene() {
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  root.name = 'LoungeRoot';

  const chairFabric = fabricMat('#0EA5E9', 0.8);
  const cushionFabric = fabricMat('#E0F2FE', 0.72);
  const whiteCeramic = siliconeMat('#FFFFFF', 0.22, 0.04);
  const softGray = siliconeMat('#E2E8F0', 0.52, 0.05);
  const deepCyan = siliconeMat('#0369A1', 0.42, 0.08);
  const screenGlass = glossyGlassMat('#0F172A');
  const screenGlow = satinMetalMat('#38BDF8', 0.16, 0.25);

  // 1. Circular Studio Rug Platform
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.22, 0.08, 64), whiteCeramic);
  rug.position.set(0, -1.04, 0);
  const rugRing = new THREE.Mesh(new THREE.TorusGeometry(2.12, 0.03, 14, 64), cushionFabric);
  rugRing.rotation.x = Math.PI / 2;
  rugRing.position.set(0, -0.99, 0);
  root.add(rug, rugRing);

  // 2. Cozy Sculpted Bean Bag Lounge Chair (Lathe seat + curved backrest)
  const chairGroup = new THREE.Group();
  chairGroup.name = 'LoungeChair';
  chairGroup.position.set(-0.52, -0.98, 0.08);
  chairGroup.rotation.y = 0.42;

  const beanPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.68, 0.03),
    new THREE.Vector2(0.84, 0.24),
    new THREE.Vector2(0.8, 0.46),
    new THREE.Vector2(0.64, 0.54),
    new THREE.Vector2(0.32, 0.46),
    new THREE.Vector2(0.01, 0.44),
  ];
  const seatBase = new THREE.Mesh(new THREE.LatheGeometry(beanPts, 48), chairFabric);
  chairGroup.add(seatBase);

  const backrest = new THREE.Mesh(new THREE.SphereGeometry(0.62, 36, 28), chairFabric);
  backrest.scale.set(1.05, 1.15, 0.62);
  backrest.position.set(0, 0.68, -0.34);
  backrest.rotation.x = -0.22;
  chairGroup.add(backrest);

  // Soft Pillow resting on bean bag
  const pillow = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.36, 0.18, 6, 0.08), cushionFabric);
  pillow.name = 'Pillow';
  pillow.position.set(0.05, 0.62, -0.06);
  pillow.rotation.set(-0.38, 0.14, -0.08);
  chairGroup.add(pillow);

  root.add(chairGroup);

  // 3. Minimalist Side Table (Round bevel top + 3 tripod legs)
  const tableGroup = new THREE.Group();
  tableGroup.name = 'SideTable';
  tableGroup.position.set(0.92, -0.98, 0.25);

  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.48, 0.07, 40), whiteCeramic);
  tableTop.position.set(0, 0.56, 0);
  const tableRim = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.02, 12, 40), cushionFabric);
  tableRim.rotation.x = Math.PI / 2;
  tableRim.position.set(0, 0.59, 0);
  tableGroup.add(tableTop, tableRim);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.58, 14), softGray);
    leg.position.set(Math.cos(a) * 0.28, 0.28, Math.sin(a) * 0.28);
    leg.rotation.z = -Math.cos(a) * 0.14;
    leg.rotation.x = Math.sin(a) * 0.14;
    tableGroup.add(leg);
  }

  // 4. Ceramic Coffee Cup on Side Table
  const cupGroup = new THREE.Group();
  cupGroup.name = 'CoffeeCup';
  cupGroup.position.set(-0.12, 0.6, 0.06);

  const cupPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.11, 0.01),
    new THREE.Vector2(0.135, 0.12),
    new THREE.Vector2(0.14, 0.22),
    new THREE.Vector2(0.12, 0.22),
    new THREE.Vector2(0.105, 0.04),
    new THREE.Vector2(0.01, 0.04),
  ];
  const mug = new THREE.Mesh(new THREE.LatheGeometry(cupPts, 28), whiteCeramic);
  const coffeeSurface = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.015, 24), deepCyan);
  coffeeSurface.position.set(0, 0.18, 0);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.018, 12, 20, Math.PI), whiteCeramic);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.13, 0.12, 0);
  cupGroup.add(mug, coffeeSurface, handle);

  // Subtle Steam Puffs
  for (let s = 0; s < 3; s++) {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(0.032 - s * 0.004, 14, 14),
      new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.65, roughness: 0.9 })
    );
    puff.name = `SteamPuff-${s}`;
    puff.position.set(Math.sin(s) * 0.02, 0.28 + s * 0.08, 0);
    cupGroup.add(puff);
  }
  tableGroup.add(cupGroup);

  root.add(tableGroup);

  // 5. Miniature Cozy Game Portal / Tablet Display
  const portalGroup = new THREE.Group();
  portalGroup.name = 'GamePortal';
  portalGroup.position.set(0.55, -0.98, -0.68);
  portalGroup.rotation.y = -0.35;

  const stand = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.14, 0.42, 4, 0.05), softGray);
  stand.position.set(0, 0.07, 0);
  const bezel = new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.82, 0.1, 6, 0.05), whiteCeramic);
  bezel.position.set(0, 0.56, 0);
  bezel.rotation.x = -0.12;
  const screen = new THREE.Mesh(new RoundedBoxGeometry(1.04, 0.68, 0.03, 4, 0.02), screenGlass);
  screen.position.set(0, 0.56, 0.045);
  screen.rotation.x = -0.12;
  const screenOrb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 24), screenGlow);
  screenOrb.position.set(0, 0.56, 0.08);
  const screenRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.02, 12, 32), cushionFabric);
  screenRing.position.set(0, 0.56, 0.08);
  screenRing.rotation.x = -0.12;

  portalGroup.add(stand, bezel, screen, screenOrb, screenRing);
  root.add(portalGroup);

  scene.add(root);
  return scene;
}

function buildDiscoveryIslandScene() {
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  root.name = 'DiscoveryIslandRoot';

  const islandTopMat = siliconeMat('#F8FAFC', 0.34, 0.03);
  const deckInlayMat = siliconeMat('#E0F2FE', 0.38, 0.06);
  const cliffUpperMat = siliconeMat('#0284C7', 0.48, 0.08);
  const cliffMidMat = siliconeMat('#0369A1', 0.52, 0.1);
  const cliffDeepMat = siliconeMat('#0C4A6E', 0.58, 0.12);
  const chromeCyanMat = satinMetalMat('#7DD3FC', 0.2, 0.55);
  const glowBeaconMat = new THREE.MeshPhysicalMaterial({
    color: '#38BDF8',
    emissive: '#0284C7',
    emissiveIntensity: 0.45,
    roughness: 0.14,
    metalness: 0.2,
    clearcoat: 0.9,
  });

  // 1. Sculpted Multi-Tiered Floating Island Strata (Lathe + Underside Facets)
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.05, 0.28, 64), islandTopMat);
  deck.name = 'IslandDeck';
  deck.position.set(0, -0.14, 0);
  root.add(deck);

  const deckRim = new THREE.Mesh(new THREE.TorusGeometry(3.22, 0.055, 16, 72), chromeCyanMat);
  deckRim.name = 'IslandDeckRim';
  deckRim.rotation.x = Math.PI / 2;
  deckRim.position.set(0, -0.02, 0);
  root.add(deckRim);

  // Recessed central plaza terrace
  const centralPlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, 0.14, 48), deckInlayMat);
  centralPlinth.name = 'CentralPlinth';
  centralPlinth.position.set(0, 0.05, -0.35);
  root.add(centralPlinth);

  const innerCircuitRing = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.025, 12, 64), glowBeaconMat);
  innerCircuitRing.name = 'InnerCircuitRing';
  innerCircuitRing.rotation.x = Math.PI / 2;
  innerCircuitRing.position.set(0, 0.015, -0.05);
  root.add(innerCircuitRing);

  // Tapered sculptural floating island underside
  const upperHull = new THREE.Mesh(new THREE.CylinderGeometry(2.96, 2.15, 0.65, 24), cliffUpperMat);
  upperHull.name = 'IslandHullUpper';
  upperHull.position.set(0, -0.6, 0);
  root.add(upperHull);

  const midHull = new THREE.Mesh(new THREE.CylinderGeometry(2.08, 1.12, 0.72, 16), cliffMidMat);
  midHull.name = 'IslandHullMid';
  midHull.position.set(0, -1.26, 0);
  root.add(midHull);

  const lowerTip = new THREE.Mesh(new THREE.ConeGeometry(1.06, 0.95, 12), cliffDeepMat);
  lowerTip.name = 'IslandHullTip';
  lowerTip.rotation.x = Math.PI;
  lowerTip.position.set(0, -2.06, 0);
  root.add(lowerTip);

  // Architectural Terrace Clusters & Perimeter Pylons
  const terraceOffsets = [
    [-2.1, -0.15, -1.2, 0.62, 0.35],
    [2.2, -0.22, -1.0, 0.56, 0.3],
    [-2.4, -0.38, 0.8, 0.42, 0.28],
    [2.35, -0.36, 0.9, 0.44, 0.28],
  ];
  terraceOffsets.forEach(([x, y, z, r, h], idx) => {
    const cluster = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.72, h, 8), cliffUpperMat);
    cluster.name = `IslandTerrace-${idx}`;
    cluster.position.set(x, y, z);
    root.add(cluster);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 0.92, 0.06, 16), deckInlayMat);
    cap.position.set(x, y + h / 2 + 0.02, z);
    root.add(cap);
  });

  // 2. Central Crystalline Compass Spire & Orbiting Gimbal Rings
  const beaconGroup = new THREE.Group();
  beaconGroup.name = 'CentralCompassBeacon';
  beaconGroup.position.set(0, 0.12, -0.35);

  const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.52, 0.24, 8), cliffMidMat);
  spireBase.position.set(0, 0.12, 0);
  beaconGroup.add(spireBase);

  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), glowBeaconMat);
  crystal.name = 'CompassCrystal';
  crystal.scale.set(0.82, 1.55, 0.82);
  crystal.position.set(0, 0.88, 0);
  beaconGroup.add(crystal);

  const gimbalOuter = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.028, 12, 48), chromeCyanMat);
  gimbalOuter.name = 'BeaconGimbalOuter';
  gimbalOuter.position.set(0, 0.88, 0);
  gimbalOuter.rotation.set(0.45, 0.2, 0.35);
  beaconGroup.add(gimbalOuter);

  const gimbalInner = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.02, 10, 40), islandTopMat);
  gimbalInner.name = 'BeaconGimbalInner';
  gimbalInner.position.set(0, 0.88, 0);
  gimbalInner.rotation.set(-0.55, 0.5, 0);
  beaconGroup.add(gimbalInner);

  root.add(beaconGroup);

  // 3. Orbiting Satellite Floating Rocks (3 shared low-draw-call rocks)
  const rockCoords = [
    [-3.65, -0.35, -0.45, 0.32],
    [3.7, -0.25, -0.6, 0.28],
    [0.2, -1.35, 2.9, 0.24],
  ];
  rockCoords.forEach(([x, y, z, s], idx) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), cliffMidMat);
    rock.name = `FloatingRock-${idx}`;
    rock.position.set(x, y, z);
    rock.scale.set(1.2, 0.72, 1.0);
    root.add(rock);
  });

  // 4. Reusable Themed Portal Templates (cloned per portal in R3F scene)
  const themes = new THREE.Group();
  themes.name = 'PortalThemes';

  // Racing micro-sculpture
  const racingGrp = new THREE.Group();
  racingGrp.name = 'Theme-racing';
  const rBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.16), glowBeaconMat);
  const rCabin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.13), islandTopMat);
  rCabin.position.set(-0.02, 0.06, 0);
  const rSpoiler = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.17), cliffMidMat);
  rSpoiler.position.set(-0.14, 0.07, 0);
  racingGrp.add(rBody, rCabin, rSpoiler);
  themes.add(racingGrp);

  // Puzzle micro-sculpture (floating interlocking cubes)
  const puzzleGrp = new THREE.Group();
  puzzleGrp.name = 'Theme-puzzle';
  const pBox1 = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.18, 0.18, 3, 0.03), glowBeaconMat);
  const pBox2 = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.14, 0.14, 3, 0.025), islandTopMat);
  pBox2.position.set(0.1, 0.1, 0.06);
  pBox2.rotation.set(0.4, 0.5, 0.2);
  puzzleGrp.add(pBox1, pBox2);
  themes.add(puzzleGrp);

  // Adventure micro-sculpture (crystalline peak + ring)
  const advGrp = new THREE.Group();
  advGrp.name = 'Theme-adventure';
  const peak = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 6), glowBeaconMat);
  const miniHalo = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.018, 10, 32), chromeCyanMat);
  miniHalo.rotation.x = 1.1;
  advGrp.add(peak, miniHalo);
  themes.add(advGrp);

  // Arcade / Casual micro-sculpture (orbiter core + dual ring)
  const arcGrp = new THREE.Group();
  arcGrp.name = 'Theme-arcade';
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 20), glowBeaconMat);
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.02, 10, 32), islandTopMat);
  ringA.rotation.set(0.65, 0.2, 0);
  const sat = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 14), chromeCyanMat);
  sat.position.set(0.21, 0, 0);
  arcGrp.add(orb, ringA, sat);
  themes.add(arcGrp);

  // Action / Shooting / Strategy micro-sculpture (tactical crystal prism)
  const actGrp = new THREE.Group();
  actGrp.name = 'Theme-shooting';
  const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), glowBeaconMat);
  const guardRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.022, 6, 6), cliffMidMat);
  guardRing.rotation.x = Math.PI / 2;
  actGrp.add(prism, guardRing);
  themes.add(actGrp);

  root.add(themes);
  scene.add(root);
  return scene;
}

const exporter = new GLTFExporter();

async function writeGlb(scene, filename) {
  const buffer = await exporter.parseAsync(scene, { binary: true });
  writeFileSync(resolve(outDir, filename), Buffer.from(buffer));
  console.log(`Generated ${filename} (${buffer.byteLength} bytes)`);
}

await writeGlb(buildMascotScene(), 'playful-mascot.glb');
await writeGlb(buildToyPropsScene(), 'toy-props.glb');
await writeGlb(buildCozyLoungeScene(), 'cozy-lounge.glb');
await writeGlb(buildDiscoveryIslandScene(), 'discovery-island.glb');
