import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  PointLight,
  Quaternion,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { RobotAnimationState, RobotSkinSpec } from '../types.js';
import { ROBOT_SKINS } from '../config/levels.js';

export class RobotCharacter {
  public readonly root: TransformNode;
  private bodyPivot: TransformNode;
  private headPivot: TransformNode;
  private leftShoulder: TransformNode;
  private rightShoulder: TransformNode;
  private leftElbow: TransformNode;
  private rightElbow: TransformNode;
  private leftHip: TransformNode;
  private rightHip: TransformNode;
  private leftKnee: TransformNode;
  private rightKnee: TransformNode;
  private antennaPivot: TransformNode;

  private primaryMat: PBRMaterial;
  private secondaryMat: PBRMaterial;
  private accentMat: PBRMaterial;
  private visorFaceMat: StandardMaterial;
  private visorTex: DynamicTexture;
  private chestCoreMat: StandardMaterial;
  private thrusterLeft: Mesh;
  private thrusterRight: Mesh;
  private auraLight: PointLight;

  private meshes: Mesh[] = [];
  private shadowMat: StandardMaterial;
  private contactShadow: Mesh;
  private animTime = 0;
  private runPhase = 0;
  private lastFootstepHalf = 0;
  private collectPulseTimer = 0;
  private state: RobotAnimationState = 'idle';
  private stateTimer = 0;
  private lastVisorMode = '';
  private currentSkin: RobotSkinSpec = ROBOT_SKINS[0];

  constructor(private scene: Scene, shadowGen?: ShadowGenerator | null) {
    this.root = new TransformNode('mathbot-root', scene);
    this.bodyPivot = new TransformNode('mathbot-body-pivot', scene);
    this.bodyPivot.parent = this.root;
    this.bodyPivot.position.y = 0.92;

    this.primaryMat = new PBRMaterial('mb-primary', scene);
    this.primaryMat.metallic = 0.72;
    this.primaryMat.roughness = 0.18;
    this.primaryMat.clearCoat.isEnabled = true;
    this.primaryMat.clearCoat.intensity = 0.85;
    this.primaryMat.clearCoat.roughness = 0.08;

    this.secondaryMat = new PBRMaterial('mb-secondary', scene);
    this.secondaryMat.metallic = 0.84;
    this.secondaryMat.roughness = 0.28;

    this.accentMat = new PBRMaterial('mb-accent', scene);
    this.accentMat.metallic = 0.45;
    this.accentMat.roughness = 0.14;

    this.shadowMat = new StandardMaterial('mb-contact-shadow-mat', scene);
    this.shadowMat.diffuseColor = new Color3(0.01, 0.02, 0.05);
    this.shadowMat.emissiveColor = new Color3(0, 0, 0);
    this.shadowMat.alpha = 0.46;
    this.shadowMat.disableLighting = true;

    this.contactShadow = MeshBuilder.CreateDisc('mb-contact-shadow', { radius: 0.72, tessellation: 24 }, scene);
    this.contactShadow.parent = this.root;
    this.contactShadow.rotation.x = Math.PI / 2;
    this.contactShadow.position.set(0, 0.025, 0);
    this.contactShadow.material = this.shadowMat;
    this.meshes.push(this.contactShadow);

    this.chestCoreMat = new StandardMaterial('mb-chest-core', scene);
    this.visorFaceMat = new StandardMaterial('mb-visor-face', scene);
    this.visorTex = new DynamicTexture('mb-visor-tex', { width: 256, height: 128 }, scene, true);
    this.visorFaceMat.diffuseTexture = this.visorTex;
    this.visorFaceMat.emissiveTexture = this.visorTex;
    this.visorFaceMat.specularColor = new Color3(0.15, 0.2, 0.25);

    this.auraLight = new PointLight('mb-aura', new Vector3(0, 1.4, -0.4), scene);
    this.auraLight.parent = this.root;
    this.auraLight.intensity = 0.85;
    this.auraLight.range = 9;

    const addMesh = (mesh: Mesh, parent: TransformNode, mat: PBRMaterial | StandardMaterial, castShadow = true): Mesh => {
      mesh.parent = parent;
      mesh.material = mat;
      if (castShadow && shadowGen) shadowGen.addShadowCaster(mesh);
      this.meshes.push(mesh);
      return mesh;
    };

    // Torso (rounded athletic chest + waist collar)
    const torso = addMesh(
      MeshBuilder.CreateCylinder('mb-torso', { height: 0.76, diameterTop: 0.74, diameterBottom: 0.54, tessellation: 20 }, scene),
      this.bodyPivot,
      this.primaryMat
    );
    torso.position.y = 0.14;
    torso.scaling = new Vector3(1.12, 1, 0.82);

    const chestArmor = addMesh(
      MeshBuilder.CreateBox('mb-chest-plate', { width: 0.7, height: 0.46, depth: 0.48 }, scene),
      this.bodyPivot,
      this.secondaryMat
    );
    chestArmor.position.set(0, 0.22, 0.03);

    // Chest Holographic Math Core + Glowing Outer Reactor Halo
    const chestCore = addMesh(
      MeshBuilder.CreateCylinder('mb-core', { height: 0.08, diameter: 0.3, tessellation: 20 }, scene),
      this.bodyPivot,
      this.chestCoreMat,
      false
    );
    chestCore.rotation.x = Math.PI / 2;
    chestCore.position.set(0, 0.24, 0.28);

    const coreHalo = addMesh(
      MeshBuilder.CreateTorus('mb-core-halo', { diameter: 0.38, thickness: 0.045, tessellation: 24 }, scene),
      this.bodyPivot,
      this.accentMat,
      false
    );
    coreHalo.rotation.x = Math.PI / 2;
    coreHalo.position.set(0, 0.24, 0.27);

    // Aerodynamic Back Spine Fin
    const spineFin = addMesh(
      MeshBuilder.CreateBox('mb-spine-fin', { width: 0.08, height: 0.48, depth: 0.28 }, scene),
      this.bodyPivot,
      this.accentMat
    );
    spineFin.position.set(0, 0.34, -0.34);
    spineFin.rotation.x = -0.24;

    const belt = addMesh(
      MeshBuilder.CreateCylinder('mb-belt', { height: 0.16, diameter: 0.56, tessellation: 18 }, scene),
      this.bodyPivot,
      this.secondaryMat
    );
    belt.position.y = -0.26;

    // Twin Jetpack Thrusters
    const pack = addMesh(
      MeshBuilder.CreateBox('mb-jetpack', { width: 0.48, height: 0.44, depth: 0.22 }, scene),
      this.bodyPivot,
      this.secondaryMat
    );
    pack.position.set(0, 0.18, -0.32);

    this.thrusterLeft = addMesh(
      MeshBuilder.CreateCylinder('mb-thruster-l', { height: 0.26, diameterTop: 0.14, diameterBottom: 0.05, tessellation: 12 }, scene),
      this.bodyPivot,
      this.accentMat,
      false
    );
    this.thrusterLeft.position.set(-0.14, -0.1, -0.34);

    this.thrusterRight = addMesh(
      MeshBuilder.CreateCylinder('mb-thruster-r', { height: 0.26, diameterTop: 0.14, diameterBottom: 0.05, tessellation: 12 }, scene),
      this.bodyPivot,
      this.accentMat,
      false
    );
    this.thrusterRight.position.set(0.14, -0.1, -0.34);

    // Neck + Rounded Helmet Head
    const neck = addMesh(
      MeshBuilder.CreateCylinder('mb-neck', { height: 0.16, diameter: 0.24, tessellation: 14 }, scene),
      this.bodyPivot,
      this.secondaryMat
    );
    neck.position.y = 0.54;

    this.headPivot = new TransformNode('mb-head-pivot', scene);
    this.headPivot.parent = this.bodyPivot;
    this.headPivot.position.y = 0.78;

    const headShell = addMesh(
      MeshBuilder.CreateSphere('mb-head', { diameterX: 0.86, diameterY: 0.68, diameterZ: 0.72, segments: 18 }, scene),
      this.headPivot,
      this.primaryMat
    );
    headShell.position.y = 0.08;

    // Ear audio pods
    for (const side of [-1, 1]) {
      const ear = addMesh(
        MeshBuilder.CreateCylinder(`mb-ear-${side}`, { height: 0.12, diameter: 0.24, tessellation: 14 }, scene),
        this.headPivot,
        this.accentMat
      );
      ear.rotation.z = Math.PI / 2;
      ear.position.set(side * 0.44, 0.08, 0);
    }

    // Rounded Expressive Face Screen (faces +Z forward)
    const visor = addMesh(
      MeshBuilder.CreatePlane('mb-visor', { width: 0.62, height: 0.34 }, scene),
      this.headPivot,
      this.visorFaceMat,
      false
    );
    visor.position.set(0, 0.08, 0.355);
    visor.rotation.y = Math.PI;

    // Spring Antenna
    this.antennaPivot = new TransformNode('mb-antenna-pivot', scene);
    this.antennaPivot.parent = this.headPivot;
    this.antennaPivot.position.set(0, 0.42, 0);

    const stem = addMesh(
      MeshBuilder.CreateCylinder('mb-antenna-stem', { height: 0.24, diameter: 0.045, tessellation: 10 }, scene),
      this.antennaPivot,
      this.secondaryMat
    );
    stem.position.y = 0.12;

    const bulb = addMesh(
      MeshBuilder.CreateSphere('mb-antenna-bulb', { diameter: 0.13, segments: 12 }, scene),
      this.antennaPivot,
      this.accentMat,
      false
    );
    bulb.position.y = 0.26;

    // Articulated Arms
    this.leftShoulder = new TransformNode('mb-l-shoulder', scene);
    this.leftShoulder.parent = this.bodyPivot;
    this.leftShoulder.position.set(-0.48, 0.34, 0);

    this.rightShoulder = new TransformNode('mb-r-shoulder', scene);
    this.rightShoulder.parent = this.bodyPivot;
    this.rightShoulder.position.set(0.48, 0.34, 0);

    this.leftElbow = new TransformNode('mb-l-elbow', scene);
    this.leftElbow.parent = this.leftShoulder;
    this.leftElbow.position.y = -0.32;

    this.rightElbow = new TransformNode('mb-r-elbow', scene);
    this.rightElbow.parent = this.rightShoulder;
    this.rightElbow.position.y = -0.32;

    for (const [sh, el, side] of [
      [this.leftShoulder, this.leftElbow, 'l'],
      [this.rightShoulder, this.rightElbow, 'r'],
    ] as const) {
      addMesh(MeshBuilder.CreateSphere(`mb-sh-joint-${side}`, { diameter: 0.22, segments: 12 }, scene), sh, this.accentMat);
      const pauldron = addMesh(
        MeshBuilder.CreateBox(`mb-pauldron-${side}`, { width: 0.24, height: 0.14, depth: 0.28 }, scene),
        sh,
        this.primaryMat
      );
      pauldron.position.set(side === 'l' ? -0.04 : 0.04, 0.06, 0);
      pauldron.rotation.z = side === 'l' ? 0.22 : -0.22;

      const upperArm = addMesh(
        MeshBuilder.CreateCylinder(`mb-uarm-${side}`, { height: 0.3, diameter: 0.15, tessellation: 12 }, scene),
        sh,
        this.secondaryMat
      );
      upperArm.position.y = -0.16;

      addMesh(MeshBuilder.CreateSphere(`mb-el-joint-${side}`, { diameter: 0.16, segments: 10 }, scene), el, this.accentMat);
      const foreArm = addMesh(
        MeshBuilder.CreateCylinder(`mb-farm-${side}`, { height: 0.28, diameter: 0.17, tessellation: 12 }, scene),
        el,
        this.primaryMat
      );
      foreArm.position.y = -0.14;
      const cuff = addMesh(
        MeshBuilder.CreateCylinder(`mb-cuff-${side}`, { height: 0.06, diameter: 0.21, tessellation: 12 }, scene),
        el,
        this.accentMat,
        false
      );
      cuff.position.y = -0.24;
      const hand = addMesh(
        MeshBuilder.CreateSphere(`mb-hand-${side}`, { diameter: 0.19, segments: 12 }, scene),
        el,
        this.accentMat
      );
      hand.position.y = -0.3;
    }

    // Articulated Legs & Boots
    this.leftHip = new TransformNode('mb-l-hip', scene);
    this.leftHip.parent = this.bodyPivot;
    this.leftHip.position.set(-0.2, -0.34, 0);

    this.rightHip = new TransformNode('mb-r-hip', scene);
    this.rightHip.parent = this.bodyPivot;
    this.rightHip.position.set(0.2, -0.34, 0);

    this.leftKnee = new TransformNode('mb-l-knee', scene);
    this.leftKnee.parent = this.leftHip;
    this.leftKnee.position.y = -0.28;

    this.rightKnee = new TransformNode('mb-r-knee', scene);
    this.rightKnee.parent = this.rightHip;
    this.rightKnee.position.y = -0.28;

    for (const [hip, knee, side] of [
      [this.leftHip, this.leftKnee, 'l'],
      [this.rightHip, this.rightKnee, 'r'],
    ] as const) {
      const thigh = addMesh(
        MeshBuilder.CreateCylinder(`mb-thigh-${side}`, { height: 0.28, diameter: 0.18, tessellation: 12 }, scene),
        hip,
        this.secondaryMat
      );
      thigh.position.y = -0.13;

      addMesh(MeshBuilder.CreateSphere(`mb-knee-${side}`, { diameter: 0.17, segments: 10 }, scene), knee, this.accentMat);
      const shin = addMesh(
        MeshBuilder.CreateCylinder(`mb-shin-${side}`, { height: 0.26, diameter: 0.18, tessellation: 12 }, scene),
        knee,
        this.primaryMat
      );
      shin.position.y = -0.13;

      const boot = addMesh(
        MeshBuilder.CreateBox(`mb-boot-${side}`, { width: 0.24, height: 0.13, depth: 0.36 }, scene),
        knee,
        this.secondaryMat
      );
      boot.position.set(0, -0.28, 0.05);
    }

    this.applySkin(ROBOT_SKINS[0]);
    this.drawVisor('running');
  }

  public applySkin(skin: RobotSkinSpec): void {
    this.currentSkin = skin;
    this.primaryMat.albedoColor = new Color3(...skin.primaryRgb);
    this.secondaryMat.albedoColor = new Color3(...skin.secondaryRgb);
    this.accentMat.albedoColor = new Color3(...skin.accentRgb);
    this.accentMat.emissiveColor = new Color3(skin.accentRgb[0] * 0.45, skin.accentRgb[1] * 0.45, skin.accentRgb[2] * 0.45);
    this.chestCoreMat.diffuseColor = new Color3(...skin.accentRgb);
    this.chestCoreMat.emissiveColor = new Color3(...skin.accentRgb);
    this.auraLight.diffuse = new Color3(...skin.accentRgb);
    this.lastVisorMode = '';
    this.drawVisor(this.state);
  }

  public triggerCollectPulse(): void {
    this.collectPulseTimer = 0.28;
  }

  public setAnimationState(next: RobotAnimationState, duration = 0.6): void {
    if (this.state !== next) {
      this.state = next;
      this.stateTimer = duration;
      this.drawVisor(next);
    } else if (duration > this.stateTimer) {
      this.stateTimer = duration;
    }
  }

  public getAnimationState(): RobotAnimationState {
    return this.state;
  }

  private drawVisor(mode: RobotAnimationState): void {
    if (this.lastVisorMode === mode) return;
    this.lastVisorMode = mode;
    const ctx = this.visorTex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = '#06101F';
    ctx.fillRect(0, 0, 256, 128);

    const accent =
      mode === 'wrong' || mode === 'losing'
        ? '#FB923C'
        : mode === 'celebrating' || mode === 'correct' || mode === 'winning'
          ? '#34D399'
          : this.currentSkin.visorHex;

    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';

    if (mode === 'celebrating' || mode === 'correct' || mode === 'winning') {
      // Happy ^ ^ eyes + smile
      for (const cx of [78, 178]) {
        ctx.beginPath();
        ctx.moveTo(cx - 24, 62);
        ctx.lineTo(cx, 38);
        ctx.lineTo(cx + 24, 62);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(128, 76, 26, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
    } else if (mode === 'wrong' || mode === 'losing') {
      // Dizzy X X eyes + wavy mouth
      for (const cx of [78, 178]) {
        ctx.beginPath();
        ctx.moveTo(cx - 18, 36);
        ctx.lineTo(cx + 18, 68);
        ctx.moveTo(cx + 18, 36);
        ctx.lineTo(cx - 18, 68);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(96, 94);
      ctx.quadraticCurveTo(128, 78, 160, 94);
      ctx.stroke();
    } else if (mode === 'thinking') {
      // Focused scan eyes + math dot
      ctx.fillRect(54, 46, 46, 14);
      ctx.fillRect(156, 40, 46, 24);
      ctx.beginPath();
      ctx.arc(128, 92, 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Friendly bright glowing oval eyes + cheerful smile
      for (const cx of [78, 178]) {
        ctx.beginPath();
        ctx.ellipse(cx, 52, 19, 23, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(cx + 5, 43, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = accent;
      }
      ctx.beginPath();
      ctx.arc(128, 78, 20, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }

    this.visorTex.update();
  }

  public updateVisual(
    dt: number,
    worldPos: Vector3,
    lateralVel: number,
    forwardSpeed: number,
    grounded: boolean,
    vy: number,
    onFootstep?: () => void
  ): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.animTime += safeDt;

    if (this.stateTimer > 0) {
      this.stateTimer = Math.max(0, this.stateTimer - safeDt);
      if (this.stateTimer === 0 && (this.state === 'correct' || this.state === 'wrong' || this.state === 'landing' || this.state === 'celebrating')) {
        this.state = forwardSpeed > 0.5 ? 'running' : 'idle';
        this.drawVisor(this.state);
      }
    }

    // Continuous running state transitions — NEVER revert to walking during gameplay movement
    if (this.stateTimer <= 0 && this.state !== 'winning' && this.state !== 'losing') {
      const targetAuto: RobotAnimationState = !grounded
        ? 'jumping'
        : forwardSpeed > 0.5
          ? 'running'
          : 'idle';
      if (this.state !== targetAuto) {
        this.state = targetAuto;
        this.drawVisor(targetAuto);
      }
    }

    this.root.position.copyFrom(worldPos);
    const heightScale = Math.max(0.35, 1 - worldPos.y * 0.18);
    this.contactShadow.position.y = -worldPos.y + 0.025;
    this.contactShadow.scaling.setAll(heightScale);
    this.shadowMat.alpha = Math.max(0.12, 0.46 * heightScale);

    if (this.collectPulseTimer > 0) {
      this.collectPulseTimer = Math.max(0, this.collectPulseTimer - safeDt);
      const pulse = 1 + Math.sin((this.collectPulseTimer / 0.28) * Math.PI) * 0.14;
      this.bodyPivot.scaling.setAll(pulse);
      this.auraLight.intensity = 1.6;
    } else {
      this.bodyPivot.scaling.setAll(1);
      this.auraLight.intensity = this.state === 'correct' || this.state === 'celebrating' ? 1.55 : 0.85;
    }

    const bankRoll = Math.max(-0.34, Math.min(0.34, -lateralVel * 0.036));
    const speedPitch =
      this.state === 'running' || this.state === 'correct'
        ? Math.min(0.28, 0.14 + forwardSpeed * 0.0055)
        : 0;

    if (!this.root.rotationQuaternion) {
      this.root.rotationQuaternion = Quaternion.Identity();
    }
    const targetRot = Quaternion.FromEulerAngles(speedPitch, 0, bankRoll);
    Quaternion.SlerpToRef(this.root.rotationQuaternion, targetRot, Math.min(1, safeDt * 14), this.root.rotationQuaternion);

    const t = this.animTime;
    // High-cadence athletic sprint cycle locked closely to running speed (~1.9m stride length)
    if (forwardSpeed > 0.4) {
      this.runPhase = (this.runPhase + (Math.PI * Math.max(4, forwardSpeed) / 1.9) * safeDt) % (Math.PI * 2);
      const halfIdx = this.runPhase < Math.PI ? 0 : 1;
      if (grounded && forwardSpeed > 2.5 && halfIdx !== this.lastFootstepHalf) {
        this.lastFootstepHalf = halfIdx;
        onFootstep?.();
      }
    }

    // Thruster flame scaling
    const boostScale = this.state === 'correct' || this.state === 'jumping' || this.state === 'winning' ? 1.85 : 1.25;
    const flicker = 0.88 + Math.sin(t * 32) * 0.16;
    this.thrusterLeft.scaling.set(1, boostScale * flicker, 1);
    this.thrusterRight.scaling.set(1, boostScale * flicker, 1);

    if (this.state === 'running' || this.state === 'thinking' || this.state === 'correct') {
      const phase = this.runPhase;
      const swing = Math.sin(phase) * 1.04;
      const bounce = Math.abs(Math.sin(phase)) * 0.16;
      this.bodyPivot.position.y = 0.88 + bounce;

      this.leftHip.rotation.x = swing;
      this.rightHip.rotation.x = -swing;
      this.leftKnee.rotation.x = Math.max(0.1, -swing * 0.94 + 0.24);
      this.rightKnee.rotation.x = Math.max(0.1, swing * 0.94 + 0.24);

      if (this.state === 'correct') {
        this.leftShoulder.rotation.set(-2.35, 0, -0.32);
        this.rightShoulder.rotation.set(-2.35, 0, 0.32);
        this.bodyPivot.rotation.y = Math.sin(t * 16) * 0.2;
        this.leftElbow.rotation.x = -0.65;
        this.rightElbow.rotation.x = -0.65;
      } else {
        this.leftShoulder.rotation.set(-swing * 1.06, 0, -0.18);
        this.rightShoulder.rotation.set(swing * 1.06, 0, 0.18);
        this.bodyPivot.rotation.y = Math.sin(phase) * 0.12;
        this.leftElbow.rotation.x = -1.18 - Math.sin(phase) * 0.26;
        this.rightElbow.rotation.x = -1.18 + Math.sin(phase) * 0.26;
      }
      this.headPivot.rotation.set(-0.14, Math.sin(phase) * 0.04, -Math.sin(phase) * 0.03);
    } else if (this.state === 'walking') {
      const walkFreq = Math.max(4.5, forwardSpeed * 0.72);
      const swing = Math.sin(t * walkFreq) * 0.48;
      this.bodyPivot.position.y = 0.92 + Math.abs(Math.cos(t * walkFreq)) * 0.05;
      this.leftHip.rotation.x = swing;
      this.rightHip.rotation.x = -swing;
      this.leftKnee.rotation.x = Math.max(0, -swing * 0.55);
      this.rightKnee.rotation.x = Math.max(0, swing * 0.55);
      this.leftShoulder.rotation.set(-swing * 0.65, 0, -0.15);
      this.rightShoulder.rotation.set(swing * 0.65, 0, 0.15);
      this.leftElbow.rotation.x = -0.35;
      this.rightElbow.rotation.x = -0.35;
      this.headPivot.rotation.set(0, Math.sin(t * walkFreq) * 0.06, 0);
    } else if (this.state === 'jumping') {
      this.bodyPivot.position.y = 0.96;
      this.leftHip.rotation.x = -0.58;
      this.rightHip.rotation.x = -0.25;
      this.leftKnee.rotation.x = 0.78;
      this.rightKnee.rotation.x = 0.55;
      this.leftShoulder.rotation.set(-2.1, 0, -0.45);
      this.rightShoulder.rotation.set(-2.1, 0, 0.45);
      this.headPivot.rotation.set(-0.16, 0, 0);
    } else if (this.state === 'landing') {
      this.bodyPivot.position.y = 0.8;
      this.leftHip.rotation.x = -0.35;
      this.rightHip.rotation.x = -0.35;
      this.leftKnee.rotation.x = 0.65;
      this.rightKnee.rotation.x = 0.65;
      this.leftShoulder.rotation.set(0.3, 0, -0.4);
      this.rightShoulder.rotation.set(0.3, 0, 0.4);
    } else if (this.state === 'wrong') {
      const phase = this.runPhase;
      this.bodyPivot.position.y = 0.87 + Math.abs(Math.sin(phase)) * 0.06;
      this.bodyPivot.rotation.y = Math.sin(t * 20) * 0.28;
      this.leftHip.rotation.x = Math.sin(phase) * 0.65;
      this.rightHip.rotation.x = -Math.sin(phase) * 0.65;
      this.leftShoulder.rotation.set(-0.5, 0, -0.65);
      this.rightShoulder.rotation.set(-0.5, 0, 0.65);
      this.headPivot.rotation.z = Math.sin(t * 18) * 0.24;
    } else if (this.state === 'celebrating' || this.state === 'winning') {
      this.bodyPivot.position.y = 0.96 + Math.abs(Math.sin(t * 7)) * 0.28;
      this.bodyPivot.rotation.y = (t * 3.8) % (Math.PI * 2);
      this.leftShoulder.rotation.set(-2.6, 0, -0.35);
      this.rightShoulder.rotation.set(-2.6, 0, 0.35);
      this.leftHip.rotation.x = Math.sin(t * 10) * 0.25;
      this.rightHip.rotation.x = -Math.sin(t * 10) * 0.25;
      this.headPivot.rotation.set(-0.1, 0, Math.sin(t * 8) * 0.14);
    } else if (this.state === 'losing') {
      this.bodyPivot.position.y = 0.72;
      this.leftShoulder.rotation.set(0.45, 0, -0.15);
      this.rightShoulder.rotation.set(0.45, 0, 0.15);
      this.headPivot.rotation.set(0.32, 0, 0);
    } else {
      // Idle
      this.bodyPivot.position.y = 0.92 + Math.sin(t * 3) * 0.04;
      this.bodyPivot.rotation.y = Math.sin(t * 1.3) * 0.08;
      this.leftHip.rotation.x = 0;
      this.rightHip.rotation.x = 0;
      this.leftKnee.rotation.x = 0.06;
      this.rightKnee.rotation.x = 0.06;
      this.leftShoulder.rotation.set(Math.sin(t * 2.2) * 0.12, 0, -0.18);
      this.rightShoulder.rotation.set(-Math.sin(t * 2.2) * 0.12, 0, 0.18);
      this.leftElbow.rotation.x = -0.25;
      this.rightElbow.rotation.x = -0.25;
      this.headPivot.rotation.set(0, Math.sin(t * 1.6) * 0.12, 0);
    }

    this.antennaPivot.rotation.z = Math.sin(t * 6) * 0.16;
    this.antennaPivot.rotation.x = Math.cos(t * 4.5) * 0.12;
  }

  public dispose(): void {
    this.meshes.forEach((m) => m.dispose());
    this.meshes = [];
    this.primaryMat.dispose();
    this.secondaryMat.dispose();
    this.accentMat.dispose();
    this.chestCoreMat.dispose();
    this.shadowMat.dispose();
    this.visorFaceMat.dispose();
    this.visorTex.dispose();
    this.auraLight.dispose();
    this.bodyPivot.dispose();
    this.root.dispose();
  }
}
