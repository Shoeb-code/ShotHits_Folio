import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  StandardMaterial,
  TransformNode,
} from '@babylonjs/core';
import type { BalanceTelemetry, RobotBalanceAnimState, RobotPhysicsState } from '../types.js';

export class RobotController {
  public readonly root: TransformNode;
  private tiltPivot: TransformNode;
  private bodyPivot: TransformNode;
  private headPivot: TransformNode;
  private leftArmPivot: TransformNode;
  private rightArmPivot: TransformNode;
  private leftLegPivot: TransformNode;
  private rightLegPivot: TransformNode;
  private eyeMat: StandardMaterial;
  private coreMat: StandardMaterial;
  private eyeNodes: Mesh[] = [];
  private animTime = 0;
  private landSquash = 0;

  constructor(scene: Scene) {
    this.root = new TransformNode('balanceBotRoot', scene);
    this.tiltPivot = new TransformNode('balanceBotTiltPivot', scene);
    this.tiltPivot.parent = this.root;

    this.bodyPivot = new TransformNode('balanceBotBodyPivot', scene);
    this.bodyPivot.parent = this.tiltPivot;
    this.bodyPivot.position.set(0, 0.94, 0);

    const chassisMat = new PBRMaterial('rbChassisMat', scene);
    chassisMat.albedoColor = new Color3(0.11, 0.16, 0.24);
    chassisMat.metallic = 0.78;
    chassisMat.roughness = 0.28;

    const armorMat = new PBRMaterial('rbArmorMat', scene);
    armorMat.albedoColor = new Color3(0.06, 0.56, 0.86);
    armorMat.metallic = 0.84;
    armorMat.roughness = 0.2;
    armorMat.clearCoat.isEnabled = true;

    const jointMat = new PBRMaterial('rbJointMat', scene);
    jointMat.albedoColor = new Color3(0.42, 0.48, 0.58);
    jointMat.metallic = 0.9;
    jointMat.roughness = 0.24;

    const visorMat = new PBRMaterial('rbVisorMat', scene);
    visorMat.albedoColor = new Color3(0.03, 0.05, 0.09);
    visorMat.metallic = 0.3;
    visorMat.roughness = 0.08;

    this.eyeMat = new StandardMaterial('rbEyeMat', scene);
    this.eyeMat.diffuseColor = new Color3(0.3, 0.92, 1.0);
    this.eyeMat.emissiveColor = new Color3(0.25, 0.88, 1.0);

    this.coreMat = new StandardMaterial('rbCoreMat', scene);
    this.coreMat.diffuseColor = new Color3(0.14, 0.86, 1.0);
    this.coreMat.emissiveColor = new Color3(0.12, 0.8, 0.98);

    // Compact Robotic Torso + Chest Core
    const torso = MeshBuilder.CreateCapsule('rbTorso', { height: 0.78, radius: 0.3, tessellation: 14 }, scene);
    torso.parent = this.bodyPivot;
    torso.position.y = 0.22;
    torso.material = chassisMat;

    const chest = MeshBuilder.CreateBox('rbChest', { width: 0.6, height: 0.38, depth: 0.3 }, scene);
    chest.parent = this.bodyPivot;
    chest.position.set(0, 0.3, 0.06);
    chest.material = armorMat;

    const coreRing = MeshBuilder.CreateTorus('rbCoreRing', { diameter: 0.22, thickness: 0.04, tessellation: 16 }, scene);
    coreRing.parent = this.bodyPivot;
    coreRing.position.set(0, 0.3, 0.22);
    coreRing.rotation.x = Math.PI / 2;
    coreRing.material = jointMat;

    const coreOrb = MeshBuilder.CreateCylinder('rbCoreOrb', { diameter: 0.16, height: 0.05, tessellation: 14 }, scene);
    coreOrb.parent = this.bodyPivot;
    coreOrb.position.set(0, 0.3, 0.225);
    coreOrb.rotation.x = Math.PI / 2;
    coreOrb.material = this.coreMat;

    // Gyro Backpack Stabilizer
    const gyroPack = MeshBuilder.CreateBox('rbGyroPack', { width: 0.42, height: 0.38, depth: 0.18 }, scene);
    gyroPack.parent = this.bodyPivot;
    gyroPack.position.set(0, 0.28, -0.26);
    gyroPack.material = armorMat;

    // Rounded Metallic Head + LED Eyes
    this.headPivot = new TransformNode('rbHeadPivot', scene);
    this.headPivot.parent = this.bodyPivot;
    this.headPivot.position.set(0, 0.82, 0.02);

    const head = MeshBuilder.CreateSphere('rbHead', { diameter: 0.64, segments: 18 }, scene);
    head.parent = this.headPivot;
    head.scaling.set(1.12, 0.92, 1.0);
    head.material = armorMat;

    const visor = MeshBuilder.CreateSphere('rbVisor', { diameter: 0.56, segments: 16 }, scene);
    visor.parent = this.headPivot;
    visor.position.set(0, 0, 0.12);
    visor.scaling.set(1.04, 0.68, 0.72);
    visor.material = visorMat;

    const ant = MeshBuilder.CreateCylinder('rbAnt', { diameter: 0.035, height: 0.22, tessellation: 8 }, scene);
    ant.parent = this.headPivot;
    ant.position.set(0, 0.38, -0.02);
    ant.material = jointMat;

    const antTip = MeshBuilder.CreateSphere('rbAntTip', { diameter: 0.1, segments: 8 }, scene);
    antTip.parent = this.headPivot;
    antTip.position.set(0, 0.5, -0.02);
    antTip.material = this.coreMat;

    this.eyeNodes = [];
    for (const side of [-1, 1]) {
      const eye = MeshBuilder.CreateBox(`rbEye-${side}`, { width: 0.13, height: 0.1, depth: 0.05 }, scene);
      eye.parent = this.headPivot;
      eye.position.set(side * 0.13, 0.01, 0.31);
      eye.material = this.eyeMat;
      this.eyeNodes.push(eye);
    }

    // Articulated Arms (react to balance tilt!)
    const makeArm = (side: -1 | 1) => {
      const p = new TransformNode(`rbArm-${side}`, scene);
      p.parent = this.bodyPivot;
      p.position.set(side * 0.41, 0.42, 0);

      const shoulder = MeshBuilder.CreateSphere(`rbShoulder-${side}`, { diameter: 0.19, segments: 10 }, scene);
      shoulder.parent = p;
      shoulder.material = jointMat;

      const upper = MeshBuilder.CreateCylinder(`rbUpper-${side}`, { diameter: 0.11, height: 0.32, tessellation: 10 }, scene);
      upper.parent = p;
      upper.position.y = -0.17;
      upper.material = chassisMat;

      const forearm = MeshBuilder.CreateBox(`rbFore-${side}`, { width: 0.14, height: 0.26, depth: 0.14 }, scene);
      forearm.parent = p;
      forearm.position.set(0, -0.4, 0.04);
      forearm.material = armorMat;

      const hand = MeshBuilder.CreateSphere(`rbHand-${side}`, { diameter: 0.16, segments: 8 }, scene);
      hand.parent = p;
      hand.position.set(0, -0.55, 0.06);
      hand.material = this.coreMat;
      return p;
    };

    // Articulated Legs + Grip Boots
    const makeLeg = (side: -1 | 1) => {
      const p = new TransformNode(`rbLeg-${side}`, scene);
      p.parent = this.bodyPivot;
      p.position.set(side * 0.17, -0.12, 0);

      const hip = MeshBuilder.CreateSphere(`rbHip-${side}`, { diameter: 0.17, segments: 10 }, scene);
      hip.parent = p;
      hip.material = jointMat;

      const thigh = MeshBuilder.CreateCylinder(`rbThigh-${side}`, { diameter: 0.15, height: 0.34, tessellation: 10 }, scene);
      thigh.parent = p;
      thigh.position.y = -0.18;
      thigh.material = chassisMat;

      const shin = MeshBuilder.CreateBox(`rbShin-${side}`, { width: 0.18, height: 0.32, depth: 0.19 }, scene);
      shin.parent = p;
      shin.position.y = -0.48;
      shin.material = armorMat;

      const foot = MeshBuilder.CreateBox(`rbFoot-${side}`, { width: 0.23, height: 0.12, depth: 0.36 }, scene);
      foot.parent = p;
      foot.position.set(0, -0.7, 0.06);
      foot.material = jointMat;
      return p;
    };

    this.leftArmPivot = makeArm(-1);
    this.rightArmPivot = makeArm(1);
    this.leftLegPivot = makeLeg(-1);
    this.rightLegPivot = makeLeg(1);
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
    if (outcome === 'falling' || !phys.grounded && phys.vy < -5) return 'fall';
    if (!phys.grounded) return 'jump';
    if (telemetry.status === 'critical') return 'losing_balance';
    if (phys.surfaceFriction < 0.25 && Math.hypot(phys.vx, phys.vz) > 1.8) return 'slip';
    if (telemetry.rollAngle < -0.16) return 'lean_left';
    if (telemetry.rollAngle > 0.16) return 'lean_right';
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
    // Physical roll & pitch tilt applied around feet pivot
    this.tiltPivot.rotation.set(phys.pitchAngle, 0, -phys.rollAngle);

    if (this.landSquash > 0) this.landSquash = Math.max(0, this.landSquash - dt * 6);
    const sq = 1 - this.landSquash * 0.16;
    const st = 1 + this.landSquash * 0.14;
    this.bodyPivot.scaling.set(st, sq, st);

    // Expressive LED eye colors & shape based on real balance state
    if (telemetry.status === 'critical' || animState === 'fall') {
      this.eyeMat.emissiveColor = new Color3(1.0, 0.25, 0.28);
      this.coreMat.emissiveColor = new Color3(1.0, 0.3, 0.2);
    } else if (telemetry.status === 'warning') {
      this.eyeMat.emissiveColor = new Color3(1.0, 0.8, 0.18);
      this.coreMat.emissiveColor = new Color3(1.0, 0.72, 0.12);
    } else {
      this.eyeMat.emissiveColor = new Color3(0.28, 0.92, 1.0);
      this.coreMat.emissiveColor = new Color3(0.14, 0.82, 1.0);
    }

    const spd = Math.hypot(phys.vx, phys.vz);
    const armComp = phys.rollAngle * 1.35; // arms swing outward to counter-balance!

    if (animState === 'celebrate') {
      this.animTime += dt * 6.5;
      this.bodyPivot.position.y = 0.94 + Math.abs(Math.sin(this.animTime)) * 0.36;
      this.leftArmPivot.rotation.set(-2.4 + Math.sin(this.animTime * 2) * 0.3, 0, -0.35);
      this.rightArmPivot.rotation.set(-2.4 - Math.sin(this.animTime * 2) * 0.3, 0, 0.35);
      this.leftLegPivot.rotation.x = Math.sin(this.animTime) * 0.25;
      this.rightLegPivot.rotation.x = -Math.sin(this.animTime) * 0.25;
      return;
    }

    if (animState === 'fall') {
      this.animTime += dt * 11;
      this.leftArmPivot.rotation.set(-2.1, 0, -0.85 + Math.sin(this.animTime) * 0.35);
      this.rightArmPivot.rotation.set(-2.1, 0, 0.85 - Math.sin(this.animTime) * 0.35);
      this.leftLegPivot.rotation.x = Math.sin(this.animTime * 0.8) * 0.45;
      this.rightLegPivot.rotation.x = -Math.sin(this.animTime * 0.8) * 0.45;
      return;
    }

    if (animState === 'losing_balance') {
      this.animTime += dt * 10;
      const flail = Math.sin(this.animTime) * 0.45;
      this.leftArmPivot.rotation.set(-0.4, 0, -0.95 - armComp + flail);
      this.rightArmPivot.rotation.set(-0.4, 0, 0.95 - armComp - flail);
      this.headPivot.rotation.z = -phys.rollAngle * 0.5;
      return;
    }

    if (animState === 'jump') {
      this.leftArmPivot.rotation.set(-1.15, 0, -0.35 - armComp);
      this.rightArmPivot.rotation.set(-1.15, 0, 0.35 - armComp);
      this.leftLegPivot.rotation.x = -0.55;
      this.rightLegPivot.rotation.x = 0.42;
      return;
    }

    if (animState === 'walk' || animState === 'run' || animState === 'slip') {
      this.animTime += dt * Math.max(5.5, spd * 1.9);
      const legSwing = Math.sin(this.animTime) * (animState === 'run' ? 0.72 : 0.48);
      this.bodyPivot.position.y = 0.94 + Math.abs(Math.sin(this.animTime)) * 0.06;
      this.leftLegPivot.rotation.x = legSwing;
      this.rightLegPivot.rotation.x = -legSwing;
      this.leftArmPivot.rotation.set(-legSwing * 0.6, 0, -0.25 - armComp);
      this.rightArmPivot.rotation.set(legSwing * 0.6, 0, 0.25 - armComp);
      this.headPivot.rotation.z = -phys.rollAngle * 0.35;
      return;
    }

    // Idle / Lean Left / Lean Right
    this.animTime += dt * 2.5;
    this.bodyPivot.position.y = 0.94 + Math.sin(this.animTime) * 0.025;
    this.leftLegPivot.rotation.x = 0;
    this.rightLegPivot.rotation.x = 0;
    this.leftArmPivot.rotation.set(0.08, 0, -0.24 - armComp);
    this.rightArmPivot.rotation.set(0.08, 0, 0.24 - armComp);
    this.headPivot.rotation.set(0, Math.sin(this.animTime * 0.5) * 0.1, -phys.rollAngle * 0.4);
  }

  public dispose(): void {
    this.root.dispose(false, true);
  }
}
