import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  StandardMaterial,
  TransformNode,
} from '@babylonjs/core';
import type { RobotAnimState, RobotSkinSpec } from '../types.js';

export class RobotCharacter {
  public readonly root: TransformNode;
  private bodyPivot: TransformNode;
  private headPivot: TransformNode;
  private leftArmPivot: TransformNode;
  private rightArmPivot: TransformNode;
  private leftLegPivot: TransformNode;
  private rightLegPivot: TransformNode;
  private shieldSphere: Mesh;
  private boostRing: Mesh;

  private bodyMat: PBRMaterial;
  private armorMat: PBRMaterial;
  private accentMat: PBRMaterial;
  private jointMat: PBRMaterial;
  private visorMat: PBRMaterial;
  private eyeMat: StandardMaterial;
  private coreMat: StandardMaterial;
  private shieldMat: StandardMaterial;
  private boostMat: StandardMaterial;

  private eyeNodes: Mesh[] = [];
  private animTime = 0;
  private landSquash = 0;
  private currentSkin: RobotSkinSpec;

  constructor(scene: Scene, skin: RobotSkinSpec) {
    this.currentSkin = skin;
    this.root = new TransformNode('robotRunnerRoot', scene);

    this.bodyPivot = new TransformNode('robotBodyPivot', scene);
    this.bodyPivot.parent = this.root;
    this.bodyPivot.position.set(0, 1.0, 0);

    // Metallic sci-fi PBR materials
    this.bodyMat = new PBRMaterial('botBodyMat', scene);
    this.bodyMat.albedoColor = Color3.FromHexString(skin.bodyHex);
    this.bodyMat.metallic = skin.metalness * 0.85;
    this.bodyMat.roughness = Math.min(0.46, skin.roughness + 0.1);

    this.armorMat = new PBRMaterial('botArmorMat', scene);
    this.armorMat.albedoColor = Color3.FromHexString(skin.armorHex);
    this.armorMat.metallic = skin.metalness;
    this.armorMat.roughness = skin.roughness;
    this.armorMat.clearCoat.isEnabled = true;
    this.armorMat.clearCoat.intensity = 0.72;

    this.accentMat = new PBRMaterial('botAccentMat', scene);
    this.accentMat.albedoColor = Color3.FromHexString(skin.accentHex);
    this.accentMat.emissiveColor = Color3.FromHexString(skin.accentHex).scale(0.32);
    this.accentMat.metallic = 0.82;
    this.accentMat.roughness = 0.2;

    this.jointMat = new PBRMaterial('botJointMat', scene);
    this.jointMat.albedoColor = new Color3(0.36, 0.42, 0.5);
    this.jointMat.metallic = 0.9;
    this.jointMat.roughness = 0.28;

    this.visorMat = new PBRMaterial('botVisorMat', scene);
    this.visorMat.albedoColor = new Color3(0.03, 0.05, 0.09);
    this.visorMat.metallic = 0.35;
    this.visorMat.roughness = 0.08;
    this.visorMat.clearCoat.isEnabled = true;

    this.eyeMat = new StandardMaterial('botEyeMat', scene);
    const eyeCol = Color3.FromHexString(skin.eyeHex);
    this.eyeMat.diffuseColor = eyeCol;
    this.eyeMat.emissiveColor = eyeCol;

    this.coreMat = new StandardMaterial('botCoreMat', scene);
    const coreCol = Color3.FromHexString(skin.accentHex);
    this.coreMat.diffuseColor = coreCol;
    this.coreMat.emissiveColor = coreCol;

    // Armored Torso Core + Mechanical Spine + Glowing Chest Reactor
    const torso = MeshBuilder.CreateCapsule(
      'botTorso',
      { height: 0.9, radius: 0.34, tessellation: 14 },
      scene
    );
    torso.parent = this.bodyPivot;
    torso.position.set(0, 0.28, 0);
    torso.scaling.set(1.08, 0.98, 0.86);
    torso.material = this.bodyMat;

    const chestPlate = MeshBuilder.CreateBox(
      'botChestPlate',
      { width: 0.68, height: 0.44, depth: 0.34 },
      scene
    );
    chestPlate.parent = this.bodyPivot;
    chestPlate.position.set(0, 0.38, 0.08);
    chestPlate.material = this.armorMat;

    // Glowing Chest Reactor Core Ring
    const coreFrame = MeshBuilder.CreateTorus(
      'botCoreFrame',
      { diameter: 0.24, thickness: 0.045, tessellation: 18 },
      scene
    );
    coreFrame.parent = this.bodyPivot;
    coreFrame.position.set(0, 0.38, 0.255);
    coreFrame.rotation.x = Math.PI / 2;
    coreFrame.material = this.jointMat;

    const coreOrb = MeshBuilder.CreateCylinder(
      'botCoreOrb',
      { diameter: 0.19, height: 0.06, tessellation: 16 },
      scene
    );
    coreOrb.parent = this.bodyPivot;
    coreOrb.position.set(0, 0.38, 0.26);
    coreOrb.rotation.x = Math.PI / 2;
    coreOrb.material = this.coreMat;

    // Pelvis Joint Block
    const pelvis = MeshBuilder.CreateBox(
      'botPelvis',
      { width: 0.56, height: 0.18, depth: 0.36 },
      scene
    );
    pelvis.parent = this.bodyPivot;
    pelvis.position.set(0, -0.05, 0);
    pelvis.material = this.jointMat;

    // Twin Thruster Jetpack Backpack
    const pack = MeshBuilder.CreateBox(
      'botPack',
      { width: 0.48, height: 0.46, depth: 0.22 },
      scene
    );
    pack.parent = this.bodyPivot;
    pack.position.set(0, 0.34, -0.32);
    pack.material = this.armorMat;

    for (const sx of [-0.14, 0.14]) {
      const nozzle = MeshBuilder.CreateCylinder(
        `botNozzle-${sx}`,
        { diameterTop: 0.1, diameterBottom: 0.14, height: 0.2, tessellation: 10 },
        scene
      );
      nozzle.parent = pack;
      nozzle.position.set(sx, -0.22, -0.02);
      nozzle.material = this.jointMat;

      const glow = MeshBuilder.CreateSphere(`botThruster-${sx}`, { diameter: 0.1, segments: 8 }, scene);
      glow.parent = nozzle;
      glow.position.y = -0.1;
      glow.material = this.coreMat;
    }

    // Rounded Futuristic Robot Head + Glass Visor + Expressive LED Eyes
    this.headPivot = new TransformNode('botHeadPivot', scene);
    this.headPivot.parent = this.bodyPivot;
    this.headPivot.position.set(0, 0.96, 0.02);

    const head = MeshBuilder.CreateSphere('botHead', { diameter: 0.72, segments: 18 }, scene);
    head.parent = this.headPivot;
    head.scaling.set(1.1, 0.94, 1.0);
    head.material = this.armorMat;

    const visor = MeshBuilder.CreateSphere('botVisor', { diameter: 0.62, segments: 16 }, scene);
    visor.parent = this.headPivot;
    visor.position.set(0, 0.0, 0.14);
    visor.scaling.set(1.04, 0.7, 0.72);
    visor.material = this.visorMat;

    // Ear Sensor Pods + Bobble Antenna
    for (const side of [-1, 1]) {
      const pod = MeshBuilder.CreateCylinder(
        `botEar-${side}`,
        { diameter: 0.24, height: 0.12, tessellation: 12 },
        scene
      );
      pod.rotation.z = Math.PI / 2;
      pod.parent = this.headPivot;
      pod.position.set(side * 0.4, 0.02, 0);
      pod.material = this.accentMat;
    }

    const antStem = MeshBuilder.CreateCylinder('botAntStem', { diameter: 0.04, height: 0.28, tessellation: 8 }, scene);
    antStem.parent = this.headPivot;
    antStem.position.set(0, 0.44, -0.02);
    antStem.material = this.jointMat;

    const antOrb = MeshBuilder.CreateSphere('botAntOrb', { diameter: 0.12, segments: 10 }, scene);
    antOrb.parent = this.headPivot;
    antOrb.position.set(0, 0.59, -0.02);
    antOrb.material = this.coreMat;

    // Expressive LED Eyes
    this.eyeNodes = [];
    for (const side of [-1, 1]) {
      const eye = MeshBuilder.CreateBox(
        `botLedEye-${side}`,
        { width: 0.15, height: 0.12, depth: 0.05 },
        scene
      );
      eye.parent = this.headPivot;
      eye.position.set(side * 0.14, 0.02, 0.35);
      eye.material = this.eyeMat;
      this.eyeNodes.push(eye);
    }

    // Mechanical Articulated Arms with Shoulder Joints & Hands
    const buildArm = (side: -1 | 1) => {
      const p = new TransformNode(`botArmPivot-${side}`, scene);
      p.parent = this.bodyPivot;
      p.position.set(side * 0.46, 0.5, 0);

      const shoulder = MeshBuilder.CreateSphere(`botShoulder-${side}`, { diameter: 0.22, segments: 10 }, scene);
      shoulder.parent = p;
      shoulder.material = this.jointMat;

      const upper = MeshBuilder.CreateCylinder(`botUpperArm-${side}`, { diameter: 0.13, height: 0.34, tessellation: 10 }, scene);
      upper.parent = p;
      upper.position.set(0, -0.18, 0);
      upper.material = this.bodyMat;

      const forearm = MeshBuilder.CreateBox(`botForearm-${side}`, { width: 0.17, height: 0.28, depth: 0.18 }, scene);
      forearm.parent = p;
      forearm.position.set(0, -0.42, 0.05);
      forearm.rotation.x = -0.25;
      forearm.material = this.armorMat;

      const hand = MeshBuilder.CreateSphere(`botHand-${side}`, { diameter: 0.18, segments: 8 }, scene);
      hand.parent = p;
      hand.position.set(0, -0.58, 0.09);
      hand.material = this.accentMat;
      return p;
    };

    // Mechanical Articulated Legs with Hip Joints & Thruster Boots
    const buildLeg = (side: -1 | 1) => {
      const p = new TransformNode(`botLegPivot-${side}`, scene);
      p.parent = this.bodyPivot;
      p.position.set(side * 0.19, -0.12, 0);

      const hip = MeshBuilder.CreateSphere(`botHip-${side}`, { diameter: 0.2, segments: 10 }, scene);
      hip.parent = p;
      hip.material = this.jointMat;

      const thigh = MeshBuilder.CreateCylinder(`botThigh-${side}`, { diameter: 0.17, height: 0.38, tessellation: 10 }, scene);
      thigh.parent = p;
      thigh.position.set(0, -0.2, 0);
      thigh.material = this.bodyMat;

      const knee = MeshBuilder.CreateSphere(`botKnee-${side}`, { diameter: 0.18, segments: 8 }, scene);
      knee.parent = p;
      knee.position.set(0, -0.42, 0.03);
      knee.material = this.accentMat;

      const shin = MeshBuilder.CreateBox(`botShin-${side}`, { width: 0.2, height: 0.34, depth: 0.22 }, scene);
      shin.parent = p;
      shin.position.set(0, -0.6, 0.0);
      shin.material = this.armorMat;

      const foot = MeshBuilder.CreateBox(`botFoot-${side}`, { width: 0.24, height: 0.14, depth: 0.4 }, scene);
      foot.parent = p;
      foot.position.set(0, -0.78, 0.09);
      foot.material = this.jointMat;

      const sole = MeshBuilder.CreateBox(`botSole-${side}`, { width: 0.25, height: 0.04, depth: 0.41 }, scene);
      sole.parent = p;
      sole.position.set(0, -0.84, 0.09);
      sole.material = this.coreMat;
      return p;
    };

    this.leftArmPivot = buildArm(-1);
    this.rightArmPivot = buildArm(1);
    this.leftLegPivot = buildLeg(-1);
    this.rightLegPivot = buildLeg(1);

    // Energy Shield Aura Dome
    this.shieldMat = new StandardMaterial('botShieldMat', scene);
    this.shieldMat.diffuseColor = new Color3(0.22, 0.85, 1.0);
    this.shieldMat.emissiveColor = new Color3(0.14, 0.6, 0.96);
    this.shieldMat.alpha = 0.26;
    this.shieldSphere = MeshBuilder.CreateSphere('botShieldDome', { diameter: 2.45, segments: 16 }, scene);
    this.shieldSphere.parent = this.bodyPivot;
    this.shieldSphere.position.set(0, 0.32, 0);
    this.shieldSphere.material = this.shieldMat;
    this.shieldSphere.isVisible = false;

    // Speed Boost Ring Aura
    this.boostMat = new StandardMaterial('botBoostMat', scene);
    this.boostMat.diffuseColor = new Color3(1.0, 0.78, 0.18);
    this.boostMat.emissiveColor = new Color3(0.95, 0.52, 0.1);
    this.boostMat.alpha = 0.55;
    this.boostRing = MeshBuilder.CreateTorus('botBoostRing', { diameter: 1.75, thickness: 0.09, tessellation: 18 }, scene);
    this.boostRing.parent = this.root;
    this.boostRing.position.set(0, 0.92, -0.45);
    this.boostRing.rotation.x = Math.PI / 2;
    this.boostRing.material = this.boostMat;
    this.boostRing.isVisible = false;
  }

  public applySkin(skin: RobotSkinSpec): void {
    if (skin.id === this.currentSkin.id) return;
    this.currentSkin = skin;
    this.bodyMat.albedoColor = Color3.FromHexString(skin.bodyHex);
    this.bodyMat.metallic = skin.metalness * 0.85;
    this.bodyMat.roughness = Math.min(0.46, skin.roughness + 0.1);

    this.armorMat.albedoColor = Color3.FromHexString(skin.armorHex);
    this.armorMat.metallic = skin.metalness;
    this.armorMat.roughness = skin.roughness;

    const ac = Color3.FromHexString(skin.accentHex);
    this.accentMat.albedoColor = ac;
    this.accentMat.emissiveColor = ac.scale(0.32);
    this.coreMat.diffuseColor = ac;
    this.coreMat.emissiveColor = ac;

    const ec = Color3.FromHexString(skin.eyeHex);
    this.eyeMat.diffuseColor = ec;
    this.eyeMat.emissiveColor = ec;
  }

  public triggerLandSquash(): void {
    this.landSquash = 1;
  }

  public setPowerUpAura(hasShield: boolean, hasBoost: boolean): void {
    this.shieldSphere.isVisible = hasShield;
    this.boostRing.isVisible = hasBoost;
  }

  public updateAnimation(dt: number, state: RobotAnimState, speed: number): void {
    if (this.landSquash > 0) this.landSquash = Math.max(0, this.landSquash - dt * 6);
    const squash = 1 - this.landSquash * 0.14;
    const stretch = 1 + this.landSquash * 0.12;
    this.bodyPivot.scaling.set(stretch, squash, stretch);

    // Expressive LED eye states
    if (state === 'crash') {
      const failCol = new Color3(1.0, 0.25, 0.28);
      this.eyeMat.emissiveColor = failCol;
      this.eyeNodes.forEach((e, idx) => {
        e.scaling.set(1.25, 0.42, 1);
        e.rotation.z = idx === 0 ? -0.35 : 0.35;
      });
    } else if (state === 'celebrate') {
      this.eyeMat.emissiveColor = Color3.FromHexString(this.currentSkin.eyeHex);
      this.eyeNodes.forEach((e) => {
        e.scaling.set(1.15, 1.25, 1);
        e.rotation.z = 0;
      });
    } else {
      this.eyeMat.emissiveColor = Color3.FromHexString(this.currentSkin.eyeHex);
      this.eyeNodes.forEach((e) => {
        e.scaling.set(1.0, 1.0, 1);
        e.rotation.z = 0;
      });
    }

    if (state === 'idle') {
      this.animTime += dt * 3.0;
      this.bodyPivot.position.y += (0.98 + Math.sin(this.animTime) * 0.04 - this.bodyPivot.position.y) * Math.min(1, dt * 10);
      this.bodyPivot.rotation.set(0.05, Math.sin(this.animTime * 0.45) * 0.08, 0);
      this.headPivot.rotation.set(-0.04, Math.sin(this.animTime * 0.65) * 0.14, 0);
      this.leftArmPivot.rotation.set(0.1, 0, -0.18);
      this.rightArmPivot.rotation.set(0.1, 0, 0.18);
      this.leftLegPivot.rotation.x = 0;
      this.rightLegPivot.rotation.x = 0;
      return;
    }

    if (state === 'celebrate') {
      this.animTime += dt * 6.4;
      const hop = Math.abs(Math.sin(this.animTime)) * 0.42;
      this.bodyPivot.position.y = 0.98 + hop;
      this.bodyPivot.rotation.set(-0.06, Math.sin(this.animTime * 0.5) * 0.25, 0);
      this.headPivot.rotation.set(-0.06, 0, Math.sin(this.animTime) * 0.1);
      this.leftArmPivot.rotation.set(-2.5 + Math.sin(this.animTime * 2) * 0.28, 0, -0.35);
      this.rightArmPivot.rotation.set(-2.5 - Math.sin(this.animTime * 2) * 0.28, 0, 0.35);
      this.leftLegPivot.rotation.x = Math.sin(this.animTime) * 0.3;
      this.rightLegPivot.rotation.x = -Math.sin(this.animTime) * 0.3;
      return;
    }

    if (state === 'crash') {
      this.animTime += dt * 4.5;
      this.bodyPivot.position.y += (0.72 - this.bodyPivot.position.y) * Math.min(1, dt * 10);
      this.bodyPivot.rotation.x += (-0.52 - this.bodyPivot.rotation.x) * Math.min(1, dt * 10);
      this.headPivot.rotation.z = Math.sin(this.animTime * 2) * 0.2;
      this.leftArmPivot.rotation.set(-0.55, 0, -0.75);
      this.rightArmPivot.rotation.set(-0.55, 0, 0.75);
      this.leftLegPivot.rotation.x = 0.5;
      this.rightLegPivot.rotation.x = -0.35;
      return;
    }

    if (state === 'slide') {
      this.bodyPivot.position.y += (0.44 - this.bodyPivot.position.y) * Math.min(1, dt * 18);
      this.bodyPivot.rotation.x += (-1.08 - this.bodyPivot.rotation.x) * Math.min(1, dt * 18);
      this.headPivot.rotation.x = 0.54;
      this.leftArmPivot.rotation.set(-0.55, 0, -0.45);
      this.rightArmPivot.rotation.set(-0.55, 0, 0.45);
      this.leftLegPivot.rotation.x = 0.15;
      this.rightLegPivot.rotation.x = -0.25;
      return;
    }

    if (state === 'jump') {
      this.bodyPivot.position.y += (1.06 - this.bodyPivot.position.y) * Math.min(1, dt * 14);
      this.bodyPivot.rotation.x += (0.26 - this.bodyPivot.rotation.x) * Math.min(1, dt * 12);
      this.headPivot.rotation.x = -0.18;
      this.leftArmPivot.rotation.set(-1.3, 0, -0.26);
      this.rightArmPivot.rotation.set(0.55, 0, 0.26);
      this.leftLegPivot.rotation.x = -0.72;
      this.rightLegPivot.rotation.x = 0.52;
      return;
    }

    // Crisp Mechanical Sprint Gait scaled to real speed
    this.animTime += dt * Math.max(8, speed * 0.42);
    const swing = Math.sin(this.animTime) * 0.85;
    const bounce = Math.abs(Math.sin(this.animTime)) * 0.12;
    this.bodyPivot.position.y += (0.98 + bounce - this.bodyPivot.position.y) * Math.min(1, dt * 18);
    this.bodyPivot.rotation.set(0.22, Math.sin(this.animTime) * 0.09, 0);
    this.headPivot.rotation.set(-0.15, -Math.sin(this.animTime) * 0.05, 0);
    this.leftArmPivot.rotation.set(-swing * 0.88, 0, -0.16);
    this.rightArmPivot.rotation.set(swing * 0.88, 0, 0.16);
    this.leftLegPivot.rotation.x = swing;
    this.rightLegPivot.rotation.x = -swing;

    if (this.boostRing.isVisible) this.boostRing.rotation.z += dt * 7;
    if (this.shieldSphere.isVisible) {
      const s = 1 + Math.sin(this.animTime * 0.5) * 0.04;
      this.shieldSphere.scaling.setAll(s);
    }
  }

  public dispose(): void {
    this.root.dispose(false, true);
  }
}
