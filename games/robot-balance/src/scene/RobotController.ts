import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Quaternion,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
} from '@babylonjs/core';
import type { BalanceTelemetry, RobotBalanceAnimState, RobotPhysicsState } from '../types.js';

export class RobotController {
  public readonly root: TransformNode;
  private tiltPivot: TransformNode;
  private waistPivot: TransformNode;
  private bodyPivot: TransformNode;
  private neckPivot: TransformNode;
  private headPivot: TransformNode;
  private leftArmPivot: TransformNode;
  private rightArmPivot: TransformNode;
  private leftForearmPivot: TransformNode;
  private rightForearmPivot: TransformNode;
  private leftLegPivot: TransformNode;
  private rightLegPivot: TransformNode;
  private leftKneePivot: TransformNode;
  private rightKneePivot: TransformNode;
  private contactShadow: Mesh;

  private eyeMat: StandardMaterial;
  private coreMat: StandardMaterial;
  private eyeNodes: Mesh[] = [];
  private animTime = 0;
  private landSquash = 0;
  private recoverTimer = 0;
  private targetQuat = Quaternion.Identity();

  constructor(scene: Scene, shadowGen?: ShadowGenerator) {
    this.root = new TransformNode('balanceBotRoot', scene);
    this.root.rotationQuaternion = Quaternion.Identity();

    // Soft grounded contact shadow disc beneath robot
    this.contactShadow = MeshBuilder.CreateDisc('rbContactShadow', { radius: 0.46, tessellation: 18 }, scene);
    this.contactShadow.parent = this.root;
    this.contactShadow.rotation.x = Math.PI / 2;
    this.contactShadow.position.y = 0.018;
    const shadowMat = new StandardMaterial('rbContactShadowMat', scene);
    shadowMat.diffuseColor = Color3.Black();
    shadowMat.specularColor = Color3.Black();
    shadowMat.alpha = 0.42;
    this.contactShadow.material = shadowMat;
    this.contactShadow.isPickable = false;

    this.tiltPivot = new TransformNode('balanceBotTiltPivot', scene);
    this.tiltPivot.parent = this.root;

    this.waistPivot = new TransformNode('balanceBotWaistPivot', scene);
    this.waistPivot.parent = this.tiltPivot;
    this.waistPivot.position.set(0, 0.86, 0);

    this.bodyPivot = new TransformNode('balanceBotBodyPivot', scene);
    this.bodyPivot.parent = this.waistPivot;

    // Premium Metallic PBR Palette (Silver, Graphite, Electric Cyan)
    const silverMat = new PBRMaterial('rbSilverMat', scene);
    silverMat.albedoColor = new Color3(0.74, 0.8, 0.88);
    silverMat.metallic = 0.88;
    silverMat.roughness = 0.22;
    silverMat.clearCoat.isEnabled = true;
    silverMat.clearCoat.intensity = 0.6;

    const graphiteMat = new PBRMaterial('rbGraphiteMat', scene);
    graphiteMat.albedoColor = new Color3(0.11, 0.14, 0.2);
    graphiteMat.metallic = 0.72;
    graphiteMat.roughness = 0.34;

    const cyanArmorMat = new PBRMaterial('rbCyanArmorMat', scene);
    cyanArmorMat.albedoColor = new Color3(0.04, 0.56, 0.84);
    cyanArmorMat.metallic = 0.82;
    cyanArmorMat.roughness = 0.2;
    cyanArmorMat.clearCoat.isEnabled = true;

    const jointMat = new PBRMaterial('rbJointMat', scene);
    jointMat.albedoColor = new Color3(0.35, 0.4, 0.48);
    jointMat.metallic = 0.92;
    jointMat.roughness = 0.24;

    const visorMat = new PBRMaterial('rbVisorMat', scene);
    visorMat.albedoColor = new Color3(0.02, 0.04, 0.08);
    visorMat.metallic = 0.35;
    visorMat.roughness = 0.06;
    visorMat.clearCoat.isEnabled = true;

    this.eyeMat = new StandardMaterial('rbEyeMat', scene);
    this.eyeMat.diffuseColor = new Color3(0.28, 0.95, 1.0);
    this.eyeMat.emissiveColor = new Color3(0.22, 0.9, 1.0);

    this.coreMat = new StandardMaterial('rbCoreMat', scene);
    this.coreMat.diffuseColor = new Color3(0.12, 0.88, 1.0);
    this.coreMat.emissiveColor = new Color3(0.1, 0.82, 0.98);

    const regShadow = (m: Mesh) => {
      shadowGen?.addShadowCaster(m, false);
    };

    // Mechanical Waist & Pelvis Assembly
    const waist = MeshBuilder.CreateCylinder('rbWaist', { diameterTop: 0.38, diameterBottom: 0.44, height: 0.16, tessellation: 14 }, scene);
    waist.parent = this.waistPivot;
    waist.material = jointMat;
    regShadow(waist);

    const pelvis = MeshBuilder.CreateBox('rbPelvis', { width: 0.52, height: 0.15, depth: 0.34 }, scene);
    pelvis.parent = this.waistPivot;
    pelvis.position.y = -0.09;
    pelvis.material = graphiteMat;
    regShadow(pelvis);

    // Sculpted Armored Torso + Side Vents + Screws + Glowing Reactor Core
    const torsoCore = MeshBuilder.CreateCylinder('rbTorsoCore', { diameterTop: 0.64, diameterBottom: 0.46, height: 0.54, tessellation: 16 }, scene);
    torsoCore.parent = this.bodyPivot;
    torsoCore.position.y = 0.3;
    torsoCore.scaling.set(1.1, 1.0, 0.8);
    torsoCore.material = graphiteMat;
    regShadow(torsoCore);

    const chestPlate = MeshBuilder.CreateBox('rbChestPlate', { width: 0.62, height: 0.38, depth: 0.36 }, scene);
    chestPlate.parent = this.bodyPivot;
    chestPlate.position.set(0, 0.34, 0.05);
    chestPlate.material = silverMat;
    regShadow(chestPlate);

    const collarGuard = MeshBuilder.CreateTorus('rbCollar', { diameter: 0.44, thickness: 0.07, tessellation: 18 }, scene);
    collarGuard.parent = this.bodyPivot;
    collarGuard.position.set(0, 0.55, 0);
    collarGuard.material = cyanArmorMat;

    // Glowing Multi-Ring Chest Energy Core
    const coreHousing = MeshBuilder.CreateTorus('rbCoreHousing', { diameter: 0.24, thickness: 0.045, tessellation: 18 }, scene);
    coreHousing.parent = this.bodyPivot;
    coreHousing.position.set(0, 0.35, 0.235);
    coreHousing.rotation.x = Math.PI / 2;
    coreHousing.material = jointMat;

    const coreOrb = MeshBuilder.CreateCylinder('rbCoreOrb', { diameter: 0.17, height: 0.05, tessellation: 16 }, scene);
    coreOrb.parent = this.bodyPivot;
    coreOrb.position.set(0, 0.35, 0.24);
    coreOrb.rotation.x = Math.PI / 2;
    coreOrb.material = this.coreMat;

    // Shoulder Bolts / Screws
    for (const sx of [-0.24, 0.24]) {
      const bolt = MeshBuilder.CreateCylinder(`rbBolt-${sx}`, { diameter: 0.055, height: 0.04, tessellation: 8 }, scene);
      bolt.rotation.x = Math.PI / 2;
      bolt.parent = this.bodyPivot;
      bolt.position.set(sx, 0.46, 0.235);
      bolt.material = jointMat;
    }

    // Gyro Stabilizer Backpack
    const pack = MeshBuilder.CreateBox('rbPack', { width: 0.42, height: 0.4, depth: 0.18 }, scene);
    pack.parent = this.bodyPivot;
    pack.position.set(0, 0.34, -0.25);
    pack.material = cyanArmorMat;
    regShadow(pack);

    const gyroRing = MeshBuilder.CreateTorus('rbGyroRing', { diameter: 0.28, thickness: 0.04, tessellation: 16 }, scene);
    gyroRing.parent = pack;
    gyroRing.rotation.x = Math.PI / 2;
    gyroRing.position.z = -0.1;
    gyroRing.material = this.coreMat;

    // Mechanical Neck & Friendly Rounded Metallic Head Shell + Faceplate
    this.neckPivot = new TransformNode('rbNeckPivot', scene);
    this.neckPivot.parent = this.bodyPivot;
    this.neckPivot.position.set(0, 0.62, 0.01);

    const neck = MeshBuilder.CreateCylinder('rbNeck', { diameter: 0.16, height: 0.16, tessellation: 12 }, scene);
    neck.parent = this.neckPivot;
    neck.position.y = 0.04;
    neck.material = jointMat;

    this.headPivot = new TransformNode('rbHeadPivot', scene);
    this.headPivot.parent = this.neckPivot;
    this.headPivot.position.set(0, 0.26, 0.02);

    const headShell = MeshBuilder.CreateSphere('rbHeadShell', { diameter: 0.62, segments: 20 }, scene);
    headShell.parent = this.headPivot;
    headShell.scaling.set(1.16, 0.9, 1.0);
    headShell.material = silverMat;
    regShadow(headShell);

    const headCrest = MeshBuilder.CreateBox('rbHeadCrest', { width: 0.18, height: 0.1, depth: 0.46 }, scene);
    headCrest.parent = this.headPivot;
    headCrest.position.set(0, 0.26, -0.02);
    headCrest.material = cyanArmorMat;

    // Recessed Dark Glass Faceplate
    const faceplate = MeshBuilder.CreateSphere('rbFaceplate', { diameter: 0.54, segments: 18 }, scene);
    faceplate.parent = this.headPivot;
    faceplate.position.set(0, -0.01, 0.12);
    faceplate.scaling.set(1.06, 0.68, 0.72);
    faceplate.material = visorMat;

    // Ear Sensor Pods + Dual Antenna
    for (const side of [-1, 1]) {
      const ear = MeshBuilder.CreateCylinder(`rbEar-${side}`, { diameter: 0.2, height: 0.1, tessellation: 12 }, scene);
      ear.rotation.z = Math.PI / 2;
      ear.parent = this.headPivot;
      ear.position.set(side * 0.36, 0.0, 0);
      ear.material = cyanArmorMat;
    }

    const ant = MeshBuilder.CreateCylinder('rbAnt', { diameter: 0.03, height: 0.2, tessellation: 8 }, scene);
    ant.parent = this.headPivot;
    ant.position.set(0, 0.36, -0.02);
    ant.material = jointMat;

    const antTip = MeshBuilder.CreateSphere('rbAntTip', { diameter: 0.09, segments: 10 }, scene);
    antTip.parent = this.headPivot;
    antTip.position.set(0, 0.47, -0.02);
    antTip.material = this.coreMat;

    // Expressive Curved LED Eyes
    this.eyeNodes = [];
    for (const side of [-1, 1]) {
      const eye = MeshBuilder.CreateBox(`rbEye-${side}`, { width: 0.12, height: 0.095, depth: 0.04 }, scene);
      eye.parent = this.headPivot;
      eye.position.set(side * 0.12, 0.0, 0.305);
      eye.material = this.eyeMat;
      this.eyeNodes.push(eye);
    }

    // Articulated Arms (Shoulder Pauldron -> Upper Arm -> Elbow -> Forearm -> Mechanical Hand)
    const buildArm = (side: -1 | 1) => {
      const shoulderP = new TransformNode(`rbShoulderP-${side}`, scene);
      shoulderP.parent = this.bodyPivot;
      shoulderP.position.set(side * 0.42, 0.44, 0);

      const pauldron = MeshBuilder.CreateSphere(`rbPauldron-${side}`, { diameter: 0.22, segments: 12 }, scene);
      pauldron.parent = shoulderP;
      pauldron.material = cyanArmorMat;
      regShadow(pauldron);

      const upper = MeshBuilder.CreateCylinder(`rbUpperArm-${side}`, { diameter: 0.11, height: 0.28, tessellation: 10 }, scene);
      upper.parent = shoulderP;
      upper.position.y = -0.15;
      upper.material = graphiteMat;
      regShadow(upper);

      const forearmP = new TransformNode(`rbForearmP-${side}`, scene);
      forearmP.parent = shoulderP;
      forearmP.position.set(0, -0.3, 0);

      const elbow = MeshBuilder.CreateSphere(`rbElbow-${side}`, { diameter: 0.14, segments: 10 }, scene);
      elbow.parent = forearmP;
      elbow.material = jointMat;

      const forearm = MeshBuilder.CreateBox(`rbForearm-${side}`, { width: 0.13, height: 0.24, depth: 0.14 }, scene);
      forearm.parent = forearmP;
      forearm.position.set(0, -0.14, 0.02);
      forearm.material = silverMat;
      regShadow(forearm);

      const palm = MeshBuilder.CreateBox(`rbPalm-${side}`, { width: 0.14, height: 0.11, depth: 0.12 }, scene);
      palm.parent = forearmP;
      palm.position.set(0, -0.3, 0.03);
      palm.material = jointMat;

      const thumb = MeshBuilder.CreateBox(`rbThumb-${side}`, { width: 0.04, height: 0.08, depth: 0.05 }, scene);
      thumb.parent = palm;
      thumb.position.set(-side * 0.07, -0.02, 0.04);
      thumb.material = this.coreMat;

      return { shoulderP, forearmP };
    };

    // Articulated Legs (Hip Joint -> Thigh -> Knee Joint -> Shin -> Wide Treaded Boot)
    const buildLeg = (side: -1 | 1) => {
      const hipP = new TransformNode(`rbHipP-${side}`, scene);
      hipP.parent = this.waistPivot;
      hipP.position.set(side * 0.17, -0.14, 0);

      const hipBall = MeshBuilder.CreateSphere(`rbHipBall-${side}`, { diameter: 0.16, segments: 10 }, scene);
      hipBall.parent = hipP;
      hipBall.material = jointMat;

      const thigh = MeshBuilder.CreateCylinder(`rbThigh-${side}`, { diameter: 0.15, height: 0.28, tessellation: 10 }, scene);
      thigh.parent = hipP;
      thigh.position.y = -0.16;
      thigh.material = graphiteMat;
      regShadow(thigh);

      const kneeP = new TransformNode(`rbKneeP-${side}`, scene);
      kneeP.parent = hipP;
      kneeP.position.set(0, -0.32, 0);

      const kneeRing = MeshBuilder.CreateCylinder(`rbKneeRing-${side}`, { diameter: 0.16, height: 0.12, tessellation: 12 }, scene);
      kneeRing.rotation.z = Math.PI / 2;
      kneeRing.parent = kneeP;
      kneeRing.material = cyanArmorMat;

      const shin = MeshBuilder.CreateBox(`rbShin-${side}`, { width: 0.17, height: 0.26, depth: 0.19 }, scene);
      shin.parent = kneeP;
      shin.position.set(0, -0.16, 0);
      shin.material = silverMat;
      regShadow(shin);

      // Wide Flat-Bottomed Robotic Boot for Believable Surface Contact
      const boot = MeshBuilder.CreateBox(`rbBoot-${side}`, { width: 0.24, height: 0.11, depth: 0.36 }, scene);
      boot.parent = kneeP;
      boot.position.set(0, -0.34, 0.06);
      boot.material = graphiteMat;
      regShadow(boot);

      const sole = MeshBuilder.CreateBox(`rbSole-${side}`, { width: 0.25, height: 0.035, depth: 0.37 }, scene);
      sole.parent = kneeP;
      sole.position.set(0, -0.39, 0.06);
      sole.material = this.coreMat;

      return { hipP, kneeP };
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);
    this.leftArmPivot = leftArm.shoulderP;
    this.leftForearmPivot = leftArm.forearmP;
    this.rightArmPivot = rightArm.shoulderP;
    this.rightForearmPivot = rightArm.forearmP;

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);
    this.leftLegPivot = leftLeg.hipP;
    this.leftKneePivot = leftLeg.kneeP;
    this.rightLegPivot = rightLeg.hipP;
    this.rightKneePivot = rightLeg.kneeP;
  }

  public triggerLand(): void {
    this.landSquash = 1;
  }

  public resolveAnimState(
    phys: RobotPhysicsState,
    telemetry: BalanceTelemetry,
    outcome: 'playing' | 'victory' | 'falling'
  ): RobotBalanceAnimState {
    if (outcome === 'victory') return 'celebrate';
    if (outcome === 'falling' || phys.physicalState === 'FALLING') return 'fall';
    if (phys.physicalState === 'AIRBORNE') return phys.vy > 7.5 ? 'jump_prep' : 'jump';
    if (phys.physicalState === 'LANDED' || this.landSquash > 0.35) return 'land';
    if (phys.physicalState === 'RECOVERING') return 'recover';
    if (phys.physicalState === 'GROUNDED_UNSTABLE' && telemetry.status === 'critical') {
      return 'arm_balance';
    }
    if (phys.surfaceFriction < 0.25 && Math.hypot(phys.vx, phys.vz) > 1.7) return 'slip';
    if (telemetry.rollAngle < -0.18) return 'lean_left';
    if (telemetry.rollAngle > 0.18) return 'lean_right';

    const spd = Math.hypot(phys.vx, phys.vz);
    if (spd > 5.0) return 'run';
    if (spd > 0.45) return 'walk';
    return 'idle';
  }

  public updateVisual(
    dt: number,
    phys: RobotPhysicsState,
    telemetry: BalanceTelemetry,
    animState: RobotBalanceAnimState
  ): void {
    this.root.position.set(phys.x, phys.y, phys.z);
    Quaternion.RotationYawPitchRollToRef(phys.facingYaw, 0, 0, this.targetQuat);
    if (this.root.rotationQuaternion && dt > 0) {
      Quaternion.SlerpToRef(
        this.root.rotationQuaternion,
        this.targetQuat,
        Math.min(1, dt * 12),
        this.root.rotationQuaternion
      );
    } else {
      this.root.rotationQuaternion = this.targetQuat.clone();
    }
    this.tiltPivot.rotation.set(phys.pitchAngle, 0, -phys.rollAngle);

    if (this.landSquash > 0) this.landSquash = Math.max(0, this.landSquash - dt * 5.8);
    if (this.recoverTimer > 0) this.recoverTimer = Math.max(0, this.recoverTimer - dt);

    const sq = 1 - this.landSquash * 0.16;
    const st = 1 + this.landSquash * 0.12;
    this.waistPivot.scaling.set(st, sq, st);

    // Contact shadow visibility & scale when airborne
    this.contactShadow.isVisible = phys.grounded || phys.vy > -6;
    const shadowScale = phys.grounded ? 1.0 : Math.max(0.45, 1 - Math.max(0, phys.y) * 0.08);
    this.contactShadow.scaling.setAll(shadowScale);

    // Expressive LED Eyes
    if (telemetry.status === 'critical' || animState === 'fall') {
      this.eyeMat.emissiveColor = new Color3(1.0, 0.24, 0.28);
      this.coreMat.emissiveColor = new Color3(1.0, 0.3, 0.2);
      this.eyeNodes.forEach((e, i) => {
        e.scaling.set(1.2, 0.45, 1);
        e.rotation.z = i === 0 ? -0.3 : 0.3;
      });
    } else if (telemetry.status === 'warning') {
      this.eyeMat.emissiveColor = new Color3(1.0, 0.8, 0.18);
      this.coreMat.emissiveColor = new Color3(1.0, 0.72, 0.12);
      this.eyeNodes.forEach((e) => {
        e.scaling.set(1.05, 0.78, 1);
        e.rotation.z = 0;
      });
    } else {
      this.eyeMat.emissiveColor = new Color3(0.26, 0.95, 1.0);
      this.coreMat.emissiveColor = new Color3(0.12, 0.86, 1.0);
      this.eyeNodes.forEach((e) => {
        e.scaling.set(1, 1, 1);
        e.rotation.z = 0;
      });
    }

    const spd = Math.hypot(phys.vx, phys.vz);
    const armComp = phys.rollAngle * 1.45;

    if (animState === 'celebrate') {
      this.animTime += dt * 6.5;
      this.waistPivot.position.y = 0.86 + Math.abs(Math.sin(this.animTime)) * 0.35;
      this.leftArmPivot.rotation.set(-2.35 + Math.sin(this.animTime * 2) * 0.28, 0, -0.35);
      this.rightArmPivot.rotation.set(-2.35 - Math.sin(this.animTime * 2) * 0.28, 0, 0.35);
      this.leftForearmPivot.rotation.x = -0.35;
      this.rightForearmPivot.rotation.x = -0.35;
      this.leftLegPivot.rotation.x = Math.sin(this.animTime) * 0.22;
      this.rightLegPivot.rotation.x = -Math.sin(this.animTime) * 0.22;
      this.leftKneePivot.rotation.x = 0.1;
      this.rightKneePivot.rotation.x = 0.1;
      return;
    }

    if (animState === 'fall') {
      this.animTime += dt * 11;
      this.leftArmPivot.rotation.set(-2.0, 0, -0.85 + Math.sin(this.animTime) * 0.35);
      this.rightArmPivot.rotation.set(-2.0, 0, 0.85 - Math.sin(this.animTime) * 0.35);
      this.leftForearmPivot.rotation.x = -0.45;
      this.rightForearmPivot.rotation.x = -0.45;
      this.leftLegPivot.rotation.x = Math.sin(this.animTime * 0.8) * 0.45;
      this.rightLegPivot.rotation.x = -Math.sin(this.animTime * 0.8) * 0.45;
      return;
    }

    if (animState === 'arm_balance') {
      this.animTime += dt * 10;
      const flail = Math.sin(this.animTime) * 0.4;
      this.leftArmPivot.rotation.set(-0.35, 0, -1.05 - armComp + flail);
      this.rightArmPivot.rotation.set(-0.35, 0, 1.05 - armComp - flail);
      this.leftForearmPivot.rotation.x = -0.5;
      this.rightForearmPivot.rotation.x = -0.5;
      this.headPivot.rotation.z = -phys.rollAngle * 0.5;
      return;
    }

    if (animState === 'jump' || animState === 'jump_prep') {
      this.leftArmPivot.rotation.set(-1.15, 0, -0.35 - armComp);
      this.rightArmPivot.rotation.set(-1.15, 0, 0.35 - armComp);
      this.leftForearmPivot.rotation.x = -0.45;
      this.rightForearmPivot.rotation.x = -0.45;
      this.leftLegPivot.rotation.x = -0.58;
      this.rightLegPivot.rotation.x = 0.32;
      this.leftKneePivot.rotation.x = 0.55;
      this.rightKneePivot.rotation.x = 0.25;
      return;
    }

    if (animState === 'walk' || animState === 'run' || animState === 'slip') {
      this.animTime += dt * Math.max(5.5, spd * 1.9);
      const stride = Math.sin(this.animTime) * (animState === 'run' ? 0.68 : 0.46);
      this.waistPivot.position.y = 0.86 + Math.abs(Math.sin(this.animTime)) * 0.055;
      this.leftLegPivot.rotation.x = stride;
      this.rightLegPivot.rotation.x = -stride;
      this.leftKneePivot.rotation.x = Math.max(0, -stride * 0.65);
      this.rightKneePivot.rotation.x = Math.max(0, stride * 0.65);
      this.leftArmPivot.rotation.set(-stride * 0.6, 0, -0.24 - armComp);
      this.rightArmPivot.rotation.set(stride * 0.6, 0, 0.24 - armComp);
      this.leftForearmPivot.rotation.x = -0.35;
      this.rightForearmPivot.rotation.x = -0.35;
      this.headPivot.rotation.z = -phys.rollAngle * 0.35;
      return;
    }

    // Idle breathing / Lean Left / Lean Right / Recover
    this.animTime += dt * 2.6;
    this.waistPivot.position.y = 0.86 + Math.sin(this.animTime) * 0.022;
    this.leftLegPivot.rotation.x = 0;
    this.rightLegPivot.rotation.x = 0;
    this.leftKneePivot.rotation.x = 0;
    this.rightKneePivot.rotation.x = 0;
    this.leftArmPivot.rotation.set(0.08, 0, -0.24 - armComp);
    this.rightArmPivot.rotation.set(0.08, 0, 0.24 - armComp);
    this.leftForearmPivot.rotation.x = -0.22;
    this.rightForearmPivot.rotation.x = -0.22;
    this.headPivot.rotation.set(0, Math.sin(this.animTime * 0.5) * 0.08, -phys.rollAngle * 0.42);
  }

  public dispose(): void {
    this.root.dispose(false, true);
  }
}
