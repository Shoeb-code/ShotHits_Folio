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

const exporter = new GLTFExporter();

async function writeGlb(scene, filename) {
  const buffer = await exporter.parseAsync(scene, { binary: true });
  writeFileSync(resolve(outDir, filename), Buffer.from(buffer));
  console.log(`Generated ${filename} (${buffer.byteLength} bytes)`);
}

await writeGlb(buildMascotScene(), 'playful-mascot.glb');
await writeGlb(buildToyPropsScene(), 'toy-props.glb');
