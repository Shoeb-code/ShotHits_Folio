import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { RunnerAnimState, RunnerSkinSpec } from '../types.js';

export class CartoonRunnerCharacter {
  public readonly root: TransformNode;
  private bodyPivot: TransformNode;
  private headPivot: TransformNode;
  private leftArmPivot: TransformNode;
  private rightArmPivot: TransformNode;
  private leftLegPivot: TransformNode;
  private rightLegPivot: TransformNode;
  private accessoryGroup: TransformNode;
  private shieldSphere: Mesh;
  private boostAura: Mesh;

  private outfitMat: PBRMaterial;
  private accentMat: PBRMaterial;
  private shoeMat: PBRMaterial;
  private skinMat: PBRMaterial;
  private gloveMat: PBRMaterial;
  private eyeWhiteMat: StandardMaterial;
  private pupilMat: StandardMaterial;
  private cheekMat: StandardMaterial;
  private shieldMat: StandardMaterial;
  private boostMat: StandardMaterial;

  private animTime = 0;
  private landSquash = 0;
  private currentSkin: RunnerSkinSpec;

  constructor(scene: Scene, skin: RunnerSkinSpec) {
    this.currentSkin = skin;
    this.root = new TransformNode('cartoonRunnerRoot', scene);

    this.bodyPivot = new TransformNode('bodyPivot', scene);
    this.bodyPivot.parent = this.root;
    this.bodyPivot.position.set(0, 0.96, 0);

    // Smooth clay-like stylized cartoon PBR materials
    this.outfitMat = new PBRMaterial('runnerOutfit', scene);
    this.outfitMat.albedoColor = Color3.FromHexString(skin.outfitHex);
    this.outfitMat.roughness = 0.42;
    this.outfitMat.metallic = 0.08;

    this.accentMat = new PBRMaterial('runnerAccent', scene);
    this.accentMat.albedoColor = Color3.FromHexString(skin.accentHex);
    this.accentMat.roughness = 0.34;
    this.accentMat.metallic = 0.16;

    this.shoeMat = new PBRMaterial('runnerShoe', scene);
    this.shoeMat.albedoColor = Color3.FromHexString(skin.shoeHex);
    this.shoeMat.roughness = 0.38;
    this.shoeMat.metallic = 0.1;

    this.skinMat = new PBRMaterial('runnerSkin', scene);
    this.skinMat.albedoColor = Color3.FromHexString(skin.skinToneHex);
    this.skinMat.roughness = 0.56;
    this.skinMat.metallic = 0.02;

    this.gloveMat = new PBRMaterial('runnerGlove', scene);
    this.gloveMat.albedoColor = new Color3(0.96, 0.97, 0.99);
    this.gloveMat.roughness = 0.44;
    this.gloveMat.metallic = 0.04;

    this.eyeWhiteMat = new StandardMaterial('runnerEyeWhite', scene);
    this.eyeWhiteMat.diffuseColor = Color3.White();
    this.eyeWhiteMat.emissiveColor = new Color3(0.28, 0.28, 0.28);

    this.pupilMat = new StandardMaterial('runnerPupil', scene);
    this.pupilMat.diffuseColor = new Color3(0.08, 0.1, 0.18);

    this.cheekMat = new StandardMaterial('runnerCheek', scene);
    this.cheekMat.diffuseColor = new Color3(1.0, 0.55, 0.58);
    this.cheekMat.emissiveColor = new Color3(0.25, 0.08, 0.1);

    // Rounded Torso / Hoodie Jacket
    const torso = MeshBuilder.CreateCapsule(
      'runnerTorso',
      { height: 0.92, radius: 0.34, tessellation: 14 },
      scene
    );
    torso.parent = this.bodyPivot;
    torso.position.set(0, 0.28, 0);
    torso.scaling.set(1.06, 1, 0.88);
    torso.material = this.outfitMat;

    // Sporty Waist Belt / Trim
    const belt = MeshBuilder.CreateCylinder(
      'runnerBelt',
      { diameter: 0.68, height: 0.12, tessellation: 16 },
      scene
    );
    belt.parent = this.bodyPivot;
    belt.position.set(0, -0.02, 0);
    belt.scaling.z = 0.86;
    belt.material = this.accentMat;

    // Cute Rounded Backpack
    const pack = MeshBuilder.CreateBox(
      'runnerPack',
      { width: 0.48, height: 0.48, depth: 0.22 },
      scene
    );
    pack.parent = this.bodyPivot;
    pack.position.set(0, 0.32, -0.34);
    pack.material = this.accentMat;

    // Head Pivot (big expressive cartoon head!)
    this.headPivot = new TransformNode('headPivot', scene);
    this.headPivot.parent = this.bodyPivot;
    this.headPivot.position.set(0, 0.98, 0.02);

    const head = MeshBuilder.CreateSphere(
      'runnerHead',
      { diameter: 0.72, segments: 18 },
      scene
    );
    head.parent = this.headPivot;
    head.scaling.set(1.04, 0.98, 1.0);
    head.material = this.skinMat;

    // Expressive Glossy Cartoon Eyes + Rosy Cheeks + Happy Smile
    for (const side of [-1, 1]) {
      const eye = MeshBuilder.CreateSphere(`eye-${side}`, { diameter: 0.16, segments: 10 }, scene);
      eye.parent = this.headPivot;
      eye.position.set(side * 0.14, 0.04, 0.31);
      eye.scaling.set(0.95, 1.15, 0.5);
      eye.material = this.eyeWhiteMat;

      const pupil = MeshBuilder.CreateSphere(`pupil-${side}`, { diameter: 0.095, segments: 8 }, scene);
      pupil.parent = eye;
      pupil.position.set(0, 0, 0.05);
      pupil.material = this.pupilMat;

      const cheek = MeshBuilder.CreateSphere(`cheek-${side}`, { diameter: 0.11, segments: 8 }, scene);
      cheek.parent = this.headPivot;
      cheek.position.set(side * 0.23, -0.07, 0.28);
      cheek.scaling.set(1.2, 0.65, 0.4);
      cheek.material = this.cheekMat;

      const ear = MeshBuilder.CreateSphere(`ear-${side}`, { diameter: 0.15, segments: 8 }, scene);
      ear.parent = this.headPivot;
      ear.position.set(side * 0.36, 0.0, 0);
      ear.material = this.skinMat;
    }

    const smile = MeshBuilder.CreateTorus(
      'runnerSmile',
      { diameter: 0.16, thickness: 0.032, tessellation: 14 },
      scene
    );
    smile.parent = this.headPivot;
    smile.position.set(0, -0.07, 0.33);
    smile.scaling.set(1.0, 0.55, 0.5);
    smile.rotation.z = Math.PI;
    smile.material = this.pupilMat;

    // Skin-Specific Head Accessory Group
    this.accessoryGroup = new TransformNode('accessoryGroup', scene);
    this.accessoryGroup.parent = this.headPivot;
    this.rebuildAccessory(scene, skin);

    // Arms with Big Friendly Gloves
    const makeArm = (side: -1 | 1) => {
      const p = new TransformNode(`armPivot-${side}`, scene);
      p.parent = this.bodyPivot;
      p.position.set(side * 0.42, 0.5, 0);

      const arm = MeshBuilder.CreateCapsule(
        `arm-${side}`,
        { height: 0.56, radius: 0.1, tessellation: 10 },
        scene
      );
      arm.parent = p;
      arm.position.set(0, -0.22, 0);
      arm.material = this.outfitMat;

      const glove = MeshBuilder.CreateSphere(`glove-${side}`, { diameter: 0.24, segments: 10 }, scene);
      glove.parent = p;
      glove.position.set(0, -0.49, 0.02);
      glove.material = this.gloveMat;
      return p;
    };

    // Legs with Chunky Cartoon Sneakers
    const makeLeg = (side: -1 | 1) => {
      const p = new TransformNode(`legPivot-${side}`, scene);
      p.parent = this.bodyPivot;
      p.position.set(side * 0.17, -0.1, 0);

      const leg = MeshBuilder.CreateCapsule(
        `leg-${side}`,
        { height: 0.58, radius: 0.12, tessellation: 10 },
        scene
      );
      leg.parent = p;
      leg.position.set(0, -0.28, 0);
      leg.material = this.outfitMat;

      const shoe = MeshBuilder.CreateSphere(`shoe-${side}`, { diameter: 0.34, segments: 12 }, scene);
      shoe.parent = p;
      shoe.position.set(0, -0.66, 0.1);
      shoe.scaling.set(0.84, 0.58, 1.32);
      shoe.material = this.shoeMat;

      const sole = MeshBuilder.CreateBox(`sole-${side}`, { width: 0.28, height: 0.06, depth: 0.42 }, scene);
      sole.parent = p;
      sole.position.set(0, -0.76, 0.1);
      sole.material = this.gloveMat;
      return p;
    };

    this.leftArmPivot = makeArm(-1);
    this.rightArmPivot = makeArm(1);
    this.leftLegPivot = makeLeg(-1);
    this.rightLegPivot = makeLeg(1);

    // Shield Power-Up Aura Bubble
    this.shieldMat = new StandardMaterial('shieldBubbleMat', scene);
    this.shieldMat.diffuseColor = new Color3(0.28, 0.85, 1.0);
    this.shieldMat.emissiveColor = new Color3(0.16, 0.55, 0.9);
    this.shieldMat.alpha = 0.28;

    this.shieldSphere = MeshBuilder.CreateSphere('shieldBubble', { diameter: 2.35, segments: 16 }, scene);
    this.shieldSphere.parent = this.bodyPivot;
    this.shieldSphere.position.set(0, 0.35, 0);
    this.shieldSphere.material = this.shieldMat;
    this.shieldSphere.isVisible = false;

    // Speed Boost Ring Aura
    this.boostMat = new StandardMaterial('boostAuraMat', scene);
    this.boostMat.diffuseColor = new Color3(1.0, 0.82, 0.2);
    this.boostMat.emissiveColor = new Color3(0.95, 0.55, 0.1);
    this.boostMat.alpha = 0.55;

    this.boostAura = MeshBuilder.CreateTorus('boostRing', { diameter: 1.7, thickness: 0.09, tessellation: 18 }, scene);
    this.boostAura.parent = this.root;
    this.boostAura.position.set(0, 0.9, -0.4);
    this.boostAura.rotation.x = Math.PI / 2;
    this.boostAura.material = this.boostMat;
    this.boostAura.isVisible = false;
  }

  private rebuildAccessory(scene: Scene, skin: RunnerSkinSpec): void {
    for (const child of this.accessoryGroup.getChildren()) {
      child.dispose(false, true);
    }
    if (skin.accessory === 'cap') {
      const dome = MeshBuilder.CreateSphere('capDome', { diameter: 0.74, segments: 14 }, scene);
      dome.parent = this.accessoryGroup;
      dome.position.set(0, 0.12, -0.02);
      dome.scaling.set(1.04, 0.7, 1.02);
      dome.material = this.outfitMat;

      const brim = MeshBuilder.CreateBox('capBrim', { width: 0.52, height: 0.07, depth: 0.38 }, scene);
      brim.parent = this.accessoryGroup;
      brim.position.set(0, 0.18, 0.34);
      brim.rotation.x = -0.1;
      brim.material = this.accentMat;
    } else if (skin.accessory === 'visor') {
      const band = MeshBuilder.CreateCylinder('visorBand', { diameter: 0.76, height: 0.14, tessellation: 16 }, scene);
      band.parent = this.accessoryGroup;
      band.position.set(0, 0.18, 0);
      band.material = this.outfitMat;

      const lens = MeshBuilder.CreateBox('visorLens', { width: 0.56, height: 0.14, depth: 0.18 }, scene);
      lens.parent = this.accessoryGroup;
      lens.position.set(0, 0.06, 0.31);
      lens.material = this.accentMat;
    } else if (skin.accessory === 'explorer') {
      const brim = MeshBuilder.CreateCylinder('expBrim', { diameter: 1.06, height: 0.08, tessellation: 18 }, scene);
      brim.parent = this.accessoryGroup;
      brim.position.set(0, 0.28, 0);
      brim.material = this.accentMat;

      const crown = MeshBuilder.CreateCylinder('expCrown', { diameterTop: 0.48, diameterBottom: 0.66, height: 0.26, tessellation: 14 }, scene);
      crown.parent = this.accessoryGroup;
      crown.position.set(0, 0.42, 0);
      crown.material = this.outfitMat;
    } else {
      const stem = MeshBuilder.CreateCylinder('antStem', { diameter: 0.05, height: 0.36, tessellation: 8 }, scene);
      stem.parent = this.accessoryGroup;
      stem.position.set(0, 0.48, 0);
      stem.material = this.gloveMat;

      const ball = MeshBuilder.CreateSphere('antBall', { diameter: 0.18, segments: 10 }, scene);
      ball.parent = this.accessoryGroup;
      ball.position.set(0, 0.68, 0);
      ball.material = this.accentMat;
    }
  }

  public applySkin(scene: Scene, skin: RunnerSkinSpec): void {
    if (skin.id === this.currentSkin.id) return;
    this.currentSkin = skin;
    this.outfitMat.albedoColor = Color3.FromHexString(skin.outfitHex);
    this.accentMat.albedoColor = Color3.FromHexString(skin.accentHex);
    this.shoeMat.albedoColor = Color3.FromHexString(skin.shoeHex);
    this.skinMat.albedoColor = Color3.FromHexString(skin.skinToneHex);
    this.rebuildAccessory(scene, skin);
  }

  public triggerLandSquash(): void {
    this.landSquash = 1;
  }

  public setPowerUpAura(hasShield: boolean, hasBoost: boolean): void {
    this.shieldSphere.isVisible = hasShield;
    this.boostAura.isVisible = hasBoost;
  }

  public updateAnimation(dt: number, state: RunnerAnimState, speed: number): void {
    if (this.landSquash > 0) {
      this.landSquash = Math.max(0, this.landSquash - dt * 6);
    }

    const squash = 1 - this.landSquash * 0.14;
    const stretch = 1 + this.landSquash * 0.12;
    this.bodyPivot.scaling.set(stretch, squash, stretch);

    if (state === 'idle') {
      this.animTime += dt * 3.2;
      this.bodyPivot.position.y += (0.94 + Math.sin(this.animTime) * 0.04 - this.bodyPivot.position.y) * Math.min(1, dt * 10);
      this.bodyPivot.rotation.set(0.04, Math.sin(this.animTime * 0.5) * 0.08, 0);
      this.headPivot.rotation.set(-0.04, Math.sin(this.animTime * 0.7) * 0.12, 0);
      this.leftArmPivot.rotation.set(0.12, 0, -0.18);
      this.rightArmPivot.rotation.set(0.12, 0, 0.18);
      this.leftLegPivot.rotation.x = 0;
      this.rightLegPivot.rotation.x = 0;
      return;
    }

    if (state === 'celebrate') {
      // Joyous waving victory hop visible right behind the Run Complete popup!
      this.animTime += dt * 6.5;
      const hop = Math.abs(Math.sin(this.animTime)) * 0.42;
      this.bodyPivot.position.y = 0.96 + hop;
      this.bodyPivot.rotation.set(-0.06, Math.sin(this.animTime * 0.5) * 0.25, 0);
      this.headPivot.rotation.set(-0.08, 0, Math.sin(this.animTime) * 0.12);
      this.leftArmPivot.rotation.set(-2.5 + Math.sin(this.animTime * 2) * 0.28, 0, -0.35);
      this.rightArmPivot.rotation.set(-2.5 - Math.sin(this.animTime * 2) * 0.28, 0, 0.35);
      this.leftLegPivot.rotation.x = Math.sin(this.animTime) * 0.35;
      this.rightLegPivot.rotation.x = -Math.sin(this.animTime) * 0.35;
      return;
    }

    if (state === 'crash') {
      this.animTime += dt * 5;
      this.bodyPivot.position.y += (0.72 - this.bodyPivot.position.y) * Math.min(1, dt * 10);
      this.bodyPivot.rotation.x += (-0.55 - this.bodyPivot.rotation.x) * Math.min(1, dt * 10);
      this.headPivot.rotation.z = Math.sin(this.animTime * 2) * 0.22;
      this.leftArmPivot.rotation.set(-0.6, 0, -0.8);
      this.rightArmPivot.rotation.set(-0.6, 0, 0.8);
      this.leftLegPivot.rotation.x = 0.55;
      this.rightLegPivot.rotation.x = -0.35;
      return;
    }

    if (state === 'slide') {
      this.bodyPivot.position.y += (0.44 - this.bodyPivot.position.y) * Math.min(1, dt * 18);
      this.bodyPivot.rotation.x += (-1.08 - this.bodyPivot.rotation.x) * Math.min(1, dt * 18);
      this.headPivot.rotation.x = 0.52;
      this.leftArmPivot.rotation.set(-0.55, 0, -0.45);
      this.rightArmPivot.rotation.set(-0.55, 0, 0.45);
      this.leftLegPivot.rotation.x = 0.15;
      this.rightLegPivot.rotation.x = -0.22;
      return;
    }

    if (state === 'jump') {
      this.bodyPivot.position.y += (1.02 - this.bodyPivot.position.y) * Math.min(1, dt * 14);
      this.bodyPivot.rotation.x += (0.24 - this.bodyPivot.rotation.x) * Math.min(1, dt * 12);
      this.headPivot.rotation.x = -0.18;
      this.leftArmPivot.rotation.set(-1.35, 0, -0.28);
      this.rightArmPivot.rotation.set(0.55, 0, 0.28);
      this.leftLegPivot.rotation.x = -0.78;
      this.rightLegPivot.rotation.x = 0.55;
      return;
    }

    // Energetic Cartoon Running Gait scaled to real velocity
    this.animTime += dt * Math.max(8, speed * 0.44);
    const swing = Math.sin(this.animTime) * 0.82;
    const bounce = Math.abs(Math.sin(this.animTime)) * 0.14;
    this.bodyPivot.position.y += (0.96 + bounce - this.bodyPivot.position.y) * Math.min(1, dt * 18);
    this.bodyPivot.rotation.set(0.22, Math.sin(this.animTime) * 0.09, 0);
    this.headPivot.rotation.set(-0.16, -Math.sin(this.animTime) * 0.05, 0);
    this.leftArmPivot.rotation.set(-swing * 0.88, 0, -0.15);
    this.rightArmPivot.rotation.set(swing * 0.88, 0, 0.15);
    this.leftLegPivot.rotation.x = swing;
    this.rightLegPivot.rotation.x = -swing;

    if (this.boostAura.isVisible) {
      this.boostAura.rotation.z += dt * 7;
    }
    if (this.shieldSphere.isVisible) {
      const s = 1 + Math.sin(this.animTime * 0.5) * 0.04;
      this.shieldSphere.scaling.setAll(s);
    }
  }

  public dispose(): void {
    this.root.dispose(false, true);
  }
}
