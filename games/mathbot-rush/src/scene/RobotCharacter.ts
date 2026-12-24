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

function damp(current: number, target: number, lambda: number, dt: number): number {
  const t = 1 - Math.exp(-lambda * dt);
  return current + (target - current) * t;
}

export class RobotCharacter {
  public readonly root: TransformNode;
  private bodyPivot: TransformNode;
  private waistPivot: TransformNode;
  private headPivot: TransformNode;
  private leftShoulder: TransformNode;
  private rightShoulder: TransformNode;
  private leftElbow: TransformNode;
  private rightElbow: TransformNode;
  private leftHip: TransformNode;
  private rightHip: TransformNode;
  private leftKnee: TransformNode;
  private rightKnee: TransformNode;
  private leftAnkle: TransformNode;
  private rightAnkle: TransformNode;
  private antennaPivot: TransformNode;

  private primaryMat: PBRMaterial;
  private secondaryMat: PBRMaterial;
  private trimMat: PBRMaterial;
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
    this.bodyPivot.position.y = 1.02;

    this.waistPivot = new TransformNode('mathbot-waist-pivot', scene);
    this.waistPivot.parent = this.bodyPivot;
    this.waistPivot.position.y = 0.06;

    // Satin-gloss painted armor plating
    this.primaryMat = new PBRMaterial('mb-primary', scene);
    this.primaryMat.metallic = 0.56;
    this.primaryMat.roughness = 0.24;
    this.primaryMat.clearCoat.isEnabled = true;
    this.primaryMat.clearCoat.intensity = 0.78;
    this.primaryMat.clearCoat.roughness = 0.12;

    // Dark gunmetal skeletal frame & mechanical joints
    this.secondaryMat = new PBRMaterial('mb-secondary', scene);
    this.secondaryMat.metallic = 0.88;
    this.secondaryMat.roughness = 0.4;

    // Brushed titanium trim & hydraulic rings
    this.trimMat = new PBRMaterial('mb-trim', scene);
    this.trimMat.albedoColor = new Color3(0.68, 0.74, 0.82);
    this.trimMat.metallic = 0.86;
    this.trimMat.roughness = 0.26;

    // Controlled emissive accent alloy
    this.accentMat = new PBRMaterial('mb-accent', scene);
    this.accentMat.metallic = 0.45;
    this.accentMat.roughness = 0.16;

    this.shadowMat = new StandardMaterial('mb-contact-shadow-mat', scene);
    this.shadowMat.diffuseColor = new Color3(0.01, 0.02, 0.04);
    this.shadowMat.emissiveColor = new Color3(0, 0, 0);
    this.shadowMat.alpha = 0.48;
    this.shadowMat.disableLighting = true;

    this.contactShadow = MeshBuilder.CreateDisc('mb-contact-shadow', { radius: 0.74, tessellation: 24 }, scene);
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
    this.visorFaceMat.specularColor = new Color3(0.2, 0.24, 0.3);

    this.auraLight = new PointLight('mb-aura', new Vector3(0, 1.4, -0.5), scene);
    this.auraLight.parent = this.root;
    this.auraLight.intensity = 0.65;
    this.auraLight.range = 8;

    const addMesh = (mesh: Mesh, parent: TransformNode, mat: PBRMaterial | StandardMaterial, castShadow = true): Mesh => {
      mesh.parent = parent;
      mesh.material = mat;
      if (castShadow && shadowGen) shadowGen.addShadowCaster(mesh);
      this.meshes.push(mesh);
      return mesh;
    };

    // --- PELVIS & ARTICULATED WAIST ---
    const pelvis = addMesh(
      MeshBuilder.CreateBox('mb-pelvis', { width: 0.54, height: 0.2, depth: 0.34 }, scene),
      this.bodyPivot,
      this.secondaryMat
    );
    pelvis.position.set(0, -0.06, 0);

    for (let r = 0; r < 2; r++) {
      const waistRing = addMesh(
        MeshBuilder.CreateCylinder(`mb-waist-ring-${r}`, { height: 0.08, diameter: 0.44 - r * 0.03, tessellation: 18 }, scene),
        this.waistPivot,
        r === 0 ? this.secondaryMat : this.trimMat
      );
      waistRing.position.y = r * 0.08;
    }

    // --- SCULPTED CHEST CHASSIS & REACTOR CORE ---
    const upperTorso = addMesh(
      MeshBuilder.CreateBox('mb-upper-torso', { width: 0.74, height: 0.48, depth: 0.44 }, scene),
      this.waistPivot,
      this.primaryMat
    );
    upperTorso.position.set(0, 0.34, 0.02);

    const chestBevel = addMesh(
      MeshBuilder.CreateBox('mb-chest-bevel', { width: 0.64, height: 0.36, depth: 0.49 }, scene),
      this.waistPivot,
      this.secondaryMat
    );
    chestBevel.position.set(0, 0.35, 0.03);

    const collarPlate = addMesh(
      MeshBuilder.CreateBox('mb-collar', { width: 0.56, height: 0.1, depth: 0.36 }, scene),
      this.waistPivot,
      this.trimMat
    );
    collarPlate.position.set(0, 0.58, 0.02);

    // Recessed Arc Reactor Core + Bezel
    const coreBezel = addMesh(
      MeshBuilder.CreateTorus('mb-core-bezel', { diameter: 0.32, thickness: 0.055, tessellation: 24 }, scene),
      this.waistPivot,
      this.trimMat,
      false
    );
    coreBezel.rotation.x = Math.PI / 2;
    coreBezel.position.set(0, 0.37, 0.28);

    const chestCore = addMesh(
      MeshBuilder.CreateCylinder('mb-core', { height: 0.05, diameter: 0.24, tessellation: 20 }, scene),
      this.waistPivot,
      this.chestCoreMat,
      false
    );
    chestCore.rotation.x = Math.PI / 2;
    chestCore.position.set(0, 0.37, 0.285);

    // Dorsal Jetpack & Aero Thruster Cones
    const pack = addMesh(
      MeshBuilder.CreateBox('mb-jetpack', { width: 0.5, height: 0.42, depth: 0.22 }, scene),
      this.waistPivot,
      this.secondaryMat
    );
    pack.position.set(0, 0.36, -0.28);

    const spineFin = addMesh(
      MeshBuilder.CreateBox('mb-spine-fin', { width: 0.07, height: 0.44, depth: 0.22 }, scene),
      this.waistPivot,
      this.trimMat
    );
    spineFin.position.set(0, 0.48, -0.35);
    spineFin.rotation.x = -0.26;

    for (const side of [-1, 1]) {
      const nozzle = addMesh(
        MeshBuilder.CreateCylinder(`mb-nozzle-${side}`, { height: 0.14, diameterTop: 0.16, diameterBottom: 0.19, tessellation: 14 }, scene),
        this.waistPivot,
        this.trimMat
      );
      nozzle.position.set(side * 0.15, 0.16, -0.3);
      nozzle.rotation.x = 0.14;
    }

    this.thrusterLeft = addMesh(
      MeshBuilder.CreateCylinder('mb-thruster-l', { height: 0.24, diameterTop: 0.12, diameterBottom: 0.03, tessellation: 12 }, scene),
      this.waistPivot,
      this.accentMat,
      false
    );
    this.thrusterLeft.position.set(-0.15, 0.02, -0.33);
    this.thrusterLeft.rotation.x = 0.14;

    this.thrusterRight = addMesh(
      MeshBuilder.CreateCylinder('mb-thruster-r', { height: 0.24, diameterTop: 0.12, diameterBottom: 0.03, tessellation: 12 }, scene),
      this.waistPivot,
      this.accentMat,
      false
    );
    this.thrusterRight.position.set(0.15, 0.02, -0.33);
    this.thrusterRight.rotation.x = 0.14;

    // --- NECK & SCULPTED HELMET HEAD ---
    const neck = addMesh(
      MeshBuilder.CreateCylinder('mb-neck', { height: 0.16, diameter: 0.22, tessellation: 14 }, scene),
      this.waistPivot,
      this.secondaryMat
    );
    neck.position.set(0, 0.65, 0);

    this.headPivot = new TransformNode('mb-head-pivot', scene);
    this.headPivot.parent = this.waistPivot;
    this.headPivot.position.set(0, 0.84, 0.02);

    const headShell = addMesh(
      MeshBuilder.CreateSphere('mb-head', { diameterX: 0.72, diameterY: 0.58, diameterZ: 0.68, segments: 20 }, scene),
      this.headPivot,
      this.primaryMat
    );
    headShell.position.y = 0.06;

    const browCowl = addMesh(
      MeshBuilder.CreateBox('mb-brow', { width: 0.64, height: 0.12, depth: 0.36 }, scene),
      this.headPivot,
      this.trimMat
    );
    browCowl.position.set(0, 0.22, 0.18);
    browCowl.rotation.x = 0.18;

    const chinGuard = addMesh(
      MeshBuilder.CreateBox('mb-chin', { width: 0.5, height: 0.12, depth: 0.28 }, scene),
      this.headPivot,
      this.secondaryMat
    );
    chinGuard.position.set(0, -0.1, 0.2);

    // Optical Glass Visor Screen (faces +Z forward, upright)
    const visor = addMesh(
      MeshBuilder.CreatePlane('mb-visor', { width: 0.54, height: 0.26 }, scene),
      this.headPivot,
      this.visorFaceMat,
      false
    );
    visor.position.set(0, 0.06, 0.335);
    visor.rotation.y = Math.PI;

    // Ear Comms Pods & Aero Cheek Fins
    for (const side of [-1, 1]) {
      const ear = addMesh(
        MeshBuilder.CreateCylinder(`mb-ear-${side}`, { height: 0.1, diameter: 0.22, tessellation: 16 }, scene),
        this.headPivot,
        this.secondaryMat
      );
      ear.rotation.z = Math.PI / 2;
      ear.position.set(side * 0.37, 0.06, 0);

      const earFin = addMesh(
        MeshBuilder.CreateBox(`mb-ear-fin-${side}`, { width: 0.05, height: 0.24, depth: 0.14 }, scene),
        this.headPivot,
        this.trimMat
      );
      earFin.position.set(side * 0.41, 0.14, -0.04);
      earFin.rotation.x = -0.35;
    }

    // Swept Telemetry Antenna
    this.antennaPivot = new TransformNode('mb-antenna-pivot', scene);
    this.antennaPivot.parent = this.headPivot;
    this.antennaPivot.position.set(0, 0.34, -0.06);

    const stem = addMesh(
      MeshBuilder.CreateCylinder('mb-antenna-stem', { height: 0.22, diameter: 0.04, tessellation: 10 }, scene),
      this.antennaPivot,
      this.trimMat
    );
    stem.position.y = 0.1;
    stem.rotation.x = -0.25;

    const bulb = addMesh(
      MeshBuilder.CreateSphere('mb-antenna-bulb', { diameter: 0.1, segments: 12 }, scene),
      this.antennaPivot,
      this.accentMat,
      false
    );
    bulb.position.set(0, 0.21, -0.05);

    // --- ARTICULATED ARMS & HANDS ---
    this.leftShoulder = new TransformNode('mb-l-shoulder', scene);
    this.leftShoulder.parent = this.waistPivot;
    this.leftShoulder.position.set(-0.48, 0.48, 0);

    this.rightShoulder = new TransformNode('mb-r-shoulder', scene);
    this.rightShoulder.parent = this.waistPivot;
    this.rightShoulder.position.set(0.48, 0.48, 0);

    this.leftElbow = new TransformNode('mb-l-elbow', scene);
    this.leftElbow.parent = this.leftShoulder;
    this.leftElbow.position.y = -0.34;

    this.rightElbow = new TransformNode('mb-r-elbow', scene);
    this.rightElbow.parent = this.rightShoulder;
    this.rightElbow.position.y = -0.34;

    for (const [sh, el, side] of [
      [this.leftShoulder, this.leftElbow, 'l'],
      [this.rightShoulder, this.rightElbow, 'r'],
    ] as const) {
      addMesh(MeshBuilder.CreateSphere(`mb-sh-joint-${side}`, { diameter: 0.2, segments: 12 }, scene), sh, this.secondaryMat);
      const pauldron = addMesh(
        MeshBuilder.CreateBox(`mb-pauldron-${side}`, { width: 0.26, height: 0.16, depth: 0.3 }, scene),
        sh,
        this.primaryMat
      );
      pauldron.position.set(side === 'l' ? -0.05 : 0.05, 0.06, 0);
      pauldron.rotation.z = side === 'l' ? 0.25 : -0.25;

      const upperArm = addMesh(
        MeshBuilder.CreateCylinder(`mb-uarm-${side}`, { height: 0.3, diameterTop: 0.16, diameterBottom: 0.13, tessellation: 14 }, scene),
        sh,
        this.secondaryMat
      );
      upperArm.position.y = -0.17;

      addMesh(MeshBuilder.CreateSphere(`mb-el-joint-${side}`, { diameter: 0.16, segments: 12 }, scene), el, this.trimMat);
      const foreArm = addMesh(
        MeshBuilder.CreateCylinder(`mb-farm-${side}`, { height: 0.28, diameterTop: 0.17, diameterBottom: 0.13, tessellation: 14 }, scene),
        el,
        this.primaryMat
      );
      foreArm.position.y = -0.15;

      const cuff = addMesh(
        MeshBuilder.CreateCylinder(`mb-cuff-${side}`, { height: 0.05, diameter: 0.18, tessellation: 14 }, scene),
        el,
        this.trimMat,
        false
      );
      cuff.position.y = -0.26;

      // Palm + Articulated Finger Block + Thumb
      const palm = addMesh(
        MeshBuilder.CreateBox(`mb-palm-${side}`, { width: 0.12, height: 0.12, depth: 0.15 }, scene),
        el,
        this.secondaryMat
      );
      palm.position.set(0, -0.34, 0.02);

      const fingers = addMesh(
        MeshBuilder.CreateBox(`mb-fingers-${side}`, { width: 0.11, height: 0.1, depth: 0.09 }, scene),
        el,
        this.trimMat
      );
      fingers.position.set(0, -0.42, 0.05);
      fingers.rotation.x = 0.28;

      const thumb = addMesh(
        MeshBuilder.CreateBox(`mb-thumb-${side}`, { width: 0.05, height: 0.09, depth: 0.06 }, scene),
        el,
        this.trimMat
      );
      thumb.position.set(side === 'l' ? 0.07 : -0.07, -0.35, 0.07);
    }

    // --- ARTICULATED LEGS, KNEES, ANKLES & ATHLETIC BOOTS ---
    this.leftHip = new TransformNode('mb-l-hip', scene);
    this.leftHip.parent = this.bodyPivot;
    this.leftHip.position.set(-0.2, -0.14, 0);

    this.rightHip = new TransformNode('mb-r-hip', scene);
    this.rightHip.parent = this.bodyPivot;
    this.rightHip.position.set(0.2, -0.14, 0);

    this.leftKnee = new TransformNode('mb-l-knee', scene);
    this.leftKnee.parent = this.leftHip;
    this.leftKnee.position.y = -0.4;

    this.rightKnee = new TransformNode('mb-r-knee', scene);
    this.rightKnee.parent = this.rightHip;
    this.rightKnee.position.y = -0.4;

    this.leftAnkle = new TransformNode('mb-l-ankle', scene);
    this.leftAnkle.parent = this.leftKnee;
    this.leftAnkle.position.y = -0.38;

    this.rightAnkle = new TransformNode('mb-r-ankle', scene);
    this.rightAnkle.parent = this.rightKnee;
    this.rightAnkle.position.y = -0.38;

    for (const [hip, knee, ankle, side] of [
      [this.leftHip, this.leftKnee, this.leftAnkle, 'l'],
      [this.rightHip, this.rightKnee, this.rightAnkle, 'r'],
    ] as const) {
      addMesh(MeshBuilder.CreateSphere(`mb-hip-joint-${side}`, { diameter: 0.2, segments: 12 }, scene), hip, this.secondaryMat);
      const thigh = addMesh(
        MeshBuilder.CreateCylinder(`mb-thigh-${side}`, { height: 0.36, diameterTop: 0.22, diameterBottom: 0.17, tessellation: 14 }, scene),
        hip,
        this.secondaryMat
      );
      thigh.position.y = -0.19;

      const thighGuard = addMesh(
        MeshBuilder.CreateBox(`mb-tguard-${side}`, { width: 0.18, height: 0.26, depth: 0.12 }, scene),
        hip,
        this.primaryMat
      );
      thighGuard.position.set(0, -0.19, 0.08);

      addMesh(MeshBuilder.CreateSphere(`mb-knee-joint-${side}`, { diameter: 0.18, segments: 12 }, scene), knee, this.trimMat);
      const kneeCap = addMesh(
        MeshBuilder.CreateBox(`mb-kcap-${side}`, { width: 0.17, height: 0.14, depth: 0.12 }, scene),
        knee,
        this.primaryMat
      );
      kneeCap.position.set(0, 0.02, 0.08);

      const shin = addMesh(
        MeshBuilder.CreateCylinder(`mb-shin-${side}`, { height: 0.36, diameterTop: 0.19, diameterBottom: 0.13, tessellation: 14 }, scene),
        knee,
        this.primaryMat
      );
      shin.position.y = -0.19;

      const calfStrut = addMesh(
        MeshBuilder.CreateBox(`mb-calf-${side}`, { width: 0.11, height: 0.26, depth: 0.12 }, scene),
        knee,
        this.secondaryMat
      );
      calfStrut.position.set(0, -0.18, -0.07);

      // Multi-part Runner Boot (Ankle Pivot)
      const bootUpper = addMesh(
        MeshBuilder.CreateBox(`mb-boot-up-${side}`, { width: 0.2, height: 0.11, depth: 0.32 }, scene),
        ankle,
        this.primaryMat
      );
      bootUpper.position.set(0, -0.04, 0.06);

      const bootSole = addMesh(
        MeshBuilder.CreateBox(`mb-boot-sole-${side}`, { width: 0.22, height: 0.06, depth: 0.38 }, scene),
        ankle,
        this.secondaryMat
      );
      bootSole.position.set(0, -0.09, 0.07);

      const toeCap = addMesh(
        MeshBuilder.CreateBox(`mb-boot-toe-${side}`, { width: 0.19, height: 0.07, depth: 0.12 }, scene),
        ankle,
        this.trimMat
      );
      toeCap.position.set(0, -0.06, 0.22);
    }

    this.applySkin(ROBOT_SKINS[0]);
    this.drawVisor('idle');
  }

  public applySkin(skin: RobotSkinSpec): void {
    this.currentSkin = skin;
    this.primaryMat.albedoColor = new Color3(...skin.primaryRgb);
    this.secondaryMat.albedoColor = new Color3(...skin.secondaryRgb);
    this.accentMat.albedoColor = new Color3(...skin.accentRgb);
    this.accentMat.emissiveColor = new Color3(skin.accentRgb[0] * 0.42, skin.accentRgb[1] * 0.42, skin.accentRgb[2] * 0.42);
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
    ctx.fillStyle = '#040914';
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
      for (const cx of [78, 178]) {
        ctx.beginPath();
        ctx.moveTo(cx - 22, 66);
        ctx.lineTo(cx, 40);
        ctx.lineTo(cx + 22, 66);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(128, 76, 24, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
    } else if (mode === 'wrong' || mode === 'losing') {
      for (const cx of [78, 178]) {
        ctx.beginPath();
        ctx.moveTo(cx - 16, 38);
        ctx.lineTo(cx + 16, 68);
        ctx.moveTo(cx + 16, 38);
        ctx.lineTo(cx - 16, 68);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(96, 94);
      ctx.quadraticCurveTo(128, 78, 160, 94);
      ctx.stroke();
    } else if (mode === 'thinking') {
      ctx.fillRect(54, 48, 46, 14);
      ctx.fillRect(156, 42, 46, 22);
      ctx.beginPath();
      ctx.arc(128, 92, 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Crisp glowing optical eyes + subtle athletic smile
      for (const cx of [78, 178]) {
        ctx.beginPath();
        ctx.ellipse(cx, 54, 18, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(cx + 5, 45, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = accent;
      }
      ctx.beginPath();
      ctx.arc(128, 78, 18, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    }

    this.visorTex.update();
  }

  /**
   * Coordinated stance + swing leg solver for natural athletic running without 2x jitter.
   */
  private applyRunnerLeg(
    hip: TransformNode,
    knee: TransformNode,
    ankle: TransformNode,
    phase: number,
    strideAmp: number,
    dt: number
  ): void {
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    // Forward swing drive & ground push-off asymmetry
    const hipTarget = s > 0 ? s * strideAmp * 0.92 : s * strideAmp * 0.78;
    // Knee bends sharply during swing recovery (c > 0), extends cleanly during ground stance
    const swingTuck = Math.max(0, c) * 1.05 + Math.max(0, s) * 0.36;
    const stanceAbsorb = Math.max(0, -c) * 0.24;
    const kneeTarget = 0.16 + swingTuck + stanceAbsorb;
    // Ankle dorsiflexes during swing & plantarflexes on push-off
    const ankleTarget = s < 0 ? -s * 0.34 : -s * 0.22;

    hip.rotation.x = damp(hip.rotation.x, hipTarget, 20, dt);
    knee.rotation.x = damp(knee.rotation.x, kneeTarget, 20, dt);
    ankle.rotation.x = damp(ankle.rotation.x, ankleTarget, 18, dt);
  }

  public updateVisual(
    dt: number,
    worldPos: Vector3,
    lateralVel: number,
    forwardSpeed: number,
    grounded: boolean,
    vy: number,
    onFootstep?: () => void,
    yawRad = 0
  ): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.animTime += safeDt;

    if (this.stateTimer > 0) {
      this.stateTimer = Math.max(0, this.stateTimer - safeDt);
      if (
        this.stateTimer === 0 &&
        (this.state === 'correct' ||
          this.state === 'wrong' ||
          this.state === 'landing' ||
          this.state === 'celebrating' ||
          this.state === 'collecting' ||
          this.state === 'lane_change')
      ) {
        this.state = forwardSpeed > 0.5 ? (forwardSpeed >= 22 ? 'sprinting' : 'running') : 'idle';
        this.drawVisor(this.state);
      }
    }

    if (this.stateTimer <= 0 && this.state !== 'winning' && this.state !== 'losing') {
      const targetAuto: RobotAnimationState = !grounded
        ? 'jumping'
        : forwardSpeed > 0.5
          ? forwardSpeed >= 22
            ? 'sprinting'
            : 'running'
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
    this.shadowMat.alpha = Math.max(0.14, 0.48 * heightScale);

    if (this.collectPulseTimer > 0) {
      this.collectPulseTimer = Math.max(0, this.collectPulseTimer - safeDt);
      const pulse = 1 + Math.sin((this.collectPulseTimer / 0.28) * Math.PI) * 0.09;
      this.bodyPivot.scaling.setAll(pulse);
      this.auraLight.intensity = 1.2;
    } else {
      this.bodyPivot.scaling.setAll(1);
      this.auraLight.intensity = this.state === 'correct' || this.state === 'celebrating' ? 1.15 : 0.65;
    }

    const bankRoll = Math.max(-0.28, Math.min(0.28, -lateralVel * 0.028));
    const speedPitch =
      this.state === 'running' || this.state === 'sprinting' || this.state === 'correct'
        ? Math.min(0.24, 0.14 + forwardSpeed * 0.004)
        : 0;

    if (!this.root.rotationQuaternion) {
      this.root.rotationQuaternion = Quaternion.Identity();
    }
    const targetRot = Quaternion.FromEulerAngles(speedPitch, yawRad, bankRoll);
    Quaternion.SlerpToRef(this.root.rotationQuaternion, targetRot, Math.min(1, safeDt * 12), this.root.rotationQuaternion);

    const t = this.animTime;
    // Decoupled athletic stride cadence: 1.45 Hz - 2.30 Hz (natural powerful sprint, NEVER 2x playback!)
    if (forwardSpeed > 0.4) {
      const cadenceHz = Math.min(2.3, Math.max(1.38, 1.38 + (forwardSpeed - 14) * 0.05));
      this.runPhase = (this.runPhase + Math.PI * 2 * cadenceHz * safeDt) % (Math.PI * 2);
      const halfIdx = this.runPhase < Math.PI ? 0 : 1;
      if (grounded && forwardSpeed > 2.5 && halfIdx !== this.lastFootstepHalf) {
        this.lastFootstepHalf = halfIdx;
        onFootstep?.();
      }
    }

    const boostScale = this.state === 'sprinting' || this.state === 'correct' || this.state === 'jumping' || this.state === 'winning' ? 1.75 : 1.15;
    const flicker = 0.9 + Math.sin(t * 28) * 0.12;
    this.thrusterLeft.scaling.set(1, boostScale * flicker, 1);
    this.thrusterRight.scaling.set(1, boostScale * flicker, 1);

    if (this.state === 'running' || this.state === 'sprinting' || this.state === 'thinking' || this.state === 'correct' || this.state === 'lane_change' || this.state === 'collecting') {
      const phase = this.runPhase;
      const strideAmp = this.state === 'sprinting' ? 0.92 : 0.82;
      // Double-frequency vertical pelvis bounce: lowest at mid-stance absorption, peak at flight phase
      const bounce = -Math.cos(phase * 2) * 0.075;
      this.bodyPivot.position.y = damp(this.bodyPivot.position.y, 1.0 + bounce, 18, dt);

      this.applyRunnerLeg(this.leftHip, this.leftKnee, this.leftAnkle, phase, strideAmp, safeDt);
      this.applyRunnerLeg(this.rightHip, this.rightKnee, this.rightAnkle, phase + Math.PI, strideAmp, safeDt);

      const s = Math.sin(phase);
      if (this.state === 'correct') {
        this.leftShoulder.rotation.x = damp(this.leftShoulder.rotation.x, -2.2, 14, safeDt);
        this.rightShoulder.rotation.x = damp(this.rightShoulder.rotation.x, -2.2, 14, safeDt);
        this.leftShoulder.rotation.z = damp(this.leftShoulder.rotation.z, -0.34, 14, safeDt);
        this.rightShoulder.rotation.z = damp(this.rightShoulder.rotation.z, 0.34, 14, safeDt);
        this.leftElbow.rotation.x = damp(this.leftElbow.rotation.x, -0.55, 14, safeDt);
        this.rightElbow.rotation.x = damp(this.rightElbow.rotation.x, -0.55, 14, safeDt);
        this.waistPivot.rotation.y = damp(this.waistPivot.rotation.y, Math.sin(t * 10) * 0.14, 12, safeDt);
      } else {
        // Coordinated opposite arm counter-swing + shoulder sway
        this.leftShoulder.rotation.x = damp(this.leftShoulder.rotation.x, -s * strideAmp * 1.02, 18, safeDt);
        this.rightShoulder.rotation.x = damp(this.rightShoulder.rotation.x, s * strideAmp * 1.02, 18, safeDt);
        this.leftShoulder.rotation.z = damp(this.leftShoulder.rotation.z, -0.18, 14, safeDt);
        this.rightShoulder.rotation.z = damp(this.rightShoulder.rotation.z, 0.18, 14, safeDt);
        this.leftElbow.rotation.x = damp(this.leftElbow.rotation.x, -1.28 - s * 0.28, 18, safeDt);
        this.rightElbow.rotation.x = damp(this.rightElbow.rotation.x, -1.28 + s * 0.28, 18, safeDt);
        this.waistPivot.rotation.y = damp(this.waistPivot.rotation.y, s * 0.1, 16, safeDt);
      }
      // Stabilized head stays level and focused downrange
      this.headPivot.rotation.x = damp(this.headPivot.rotation.x, -speedPitch * 0.72, 16, safeDt);
      this.headPivot.rotation.y = damp(this.headPivot.rotation.y, -s * 0.04, 16, safeDt);
      this.headPivot.rotation.z = damp(this.headPivot.rotation.z, -bankRoll * 0.45, 16, safeDt);
    } else if (this.state === 'jumping') {
      const riseFactor = Math.max(-0.4, Math.min(0.6, vy * 0.05));
      this.bodyPivot.position.y = damp(this.bodyPivot.position.y, 1.04, 14, safeDt);
      this.leftHip.rotation.x = damp(this.leftHip.rotation.x, -0.58 + riseFactor * 0.2, 14, safeDt);
      this.rightHip.rotation.x = damp(this.rightHip.rotation.x, 0.25, 14, safeDt);
      this.leftKnee.rotation.x = damp(this.leftKnee.rotation.x, 0.88, 14, safeDt);
      this.rightKnee.rotation.x = damp(this.rightKnee.rotation.x, 0.48, 14, safeDt);
      this.leftAnkle.rotation.x = damp(this.leftAnkle.rotation.x, 0.22, 14, safeDt);
      this.rightAnkle.rotation.x = damp(this.rightAnkle.rotation.x, 0.3, 14, safeDt);
      this.leftShoulder.rotation.set(damp(this.leftShoulder.rotation.x, -1.85, 12, safeDt), 0, -0.42);
      this.rightShoulder.rotation.set(damp(this.rightShoulder.rotation.x, -1.85, 12, safeDt), 0, 0.42);
      this.leftElbow.rotation.x = damp(this.leftElbow.rotation.x, -0.75, 12, safeDt);
      this.rightElbow.rotation.x = damp(this.rightElbow.rotation.x, -0.75, 12, safeDt);
      this.headPivot.rotation.set(damp(this.headPivot.rotation.x, -0.12, 12, safeDt), 0, 0);
    } else if (this.state === 'landing') {
      this.bodyPivot.position.y = damp(this.bodyPivot.position.y, 0.88, 22, safeDt);
      this.leftHip.rotation.x = damp(this.leftHip.rotation.x, -0.35, 22, safeDt);
      this.rightHip.rotation.x = damp(this.rightHip.rotation.x, -0.35, 22, safeDt);
      this.leftKnee.rotation.x = damp(this.leftKnee.rotation.x, 0.72, 22, safeDt);
      this.rightKnee.rotation.x = damp(this.rightKnee.rotation.x, 0.72, 22, safeDt);
      this.leftAnkle.rotation.x = damp(this.leftAnkle.rotation.x, -0.25, 22, safeDt);
      this.rightAnkle.rotation.x = damp(this.rightAnkle.rotation.x, -0.25, 22, safeDt);
      this.leftShoulder.rotation.set(0.25, 0, -0.35);
      this.rightShoulder.rotation.set(0.25, 0, 0.35);
    } else if (this.state === 'wrong') {
      const phase = this.runPhase;
      this.bodyPivot.position.y = damp(this.bodyPivot.position.y, 0.96 + Math.abs(Math.sin(phase)) * 0.04, 16, safeDt);
      this.waistPivot.rotation.y = Math.sin(t * 14) * 0.22;
      this.applyRunnerLeg(this.leftHip, this.leftKnee, this.leftAnkle, phase, 0.58, safeDt);
      this.applyRunnerLeg(this.rightHip, this.rightKnee, this.rightAnkle, phase + Math.PI, 0.58, safeDt);
      this.leftShoulder.rotation.set(-0.4, 0, -0.55);
      this.rightShoulder.rotation.set(-0.4, 0, 0.55);
      this.headPivot.rotation.z = Math.sin(t * 14) * 0.18;
    } else if (this.state === 'celebrating' || this.state === 'winning') {
      this.bodyPivot.position.y = 1.04 + Math.abs(Math.sin(t * 5.2)) * 0.22;
      this.waistPivot.rotation.y = Math.sin(t * 3.4) * 0.35;
      this.leftShoulder.rotation.set(-2.45, 0, -0.35);
      this.rightShoulder.rotation.set(-2.45, 0, 0.35);
      this.leftElbow.rotation.x = -0.35;
      this.rightElbow.rotation.x = -0.35;
      this.leftHip.rotation.x = Math.sin(t * 7) * 0.22;
      this.rightHip.rotation.x = -Math.sin(t * 7) * 0.22;
      this.leftKnee.rotation.x = 0.25;
      this.rightKnee.rotation.x = 0.25;
      this.headPivot.rotation.set(-0.08, 0, Math.sin(t * 6) * 0.1);
    } else if (this.state === 'losing') {
      this.bodyPivot.position.y = damp(this.bodyPivot.position.y, 0.84, 10, safeDt);
      this.leftShoulder.rotation.set(0.4, 0, -0.15);
      this.rightShoulder.rotation.set(0.4, 0, 0.15);
      this.headPivot.rotation.set(0.28, 0, 0);
    } else {
      // Heroic Idle Pose (Main Menu & Skin Showcase)
      this.bodyPivot.position.y = damp(this.bodyPivot.position.y, 1.02 + Math.sin(t * 2.2) * 0.025, 10, safeDt);
      this.waistPivot.rotation.y = damp(this.waistPivot.rotation.y, Math.sin(t * 1.1) * 0.06, 10, safeDt);
      this.leftHip.rotation.x = damp(this.leftHip.rotation.x, -0.06, 10, safeDt);
      this.rightHip.rotation.x = damp(this.rightHip.rotation.x, 0.08, 10, safeDt);
      this.leftKnee.rotation.x = damp(this.leftKnee.rotation.x, 0.1, 10, safeDt);
      this.rightKnee.rotation.x = damp(this.rightKnee.rotation.x, 0.08, 10, safeDt);
      this.leftAnkle.rotation.x = damp(this.leftAnkle.rotation.x, -0.04, 10, safeDt);
      this.rightAnkle.rotation.x = damp(this.rightAnkle.rotation.x, -0.04, 10, safeDt);
      this.leftShoulder.rotation.set(damp(this.leftShoulder.rotation.x, Math.sin(t * 1.8) * 0.06, 10, safeDt), 0, -0.18);
      this.rightShoulder.rotation.set(damp(this.rightShoulder.rotation.x, -Math.sin(t * 1.8) * 0.06, 10, safeDt), 0, 0.18);
      this.leftElbow.rotation.x = damp(this.leftElbow.rotation.x, -0.32, 10, safeDt);
      this.rightElbow.rotation.x = damp(this.rightElbow.rotation.x, -0.32, 10, safeDt);
      this.headPivot.rotation.set(damp(this.headPivot.rotation.x, 0.02, 10, safeDt), Math.sin(t * 1.3) * 0.12, 0);
    }

    this.antennaPivot.rotation.z = Math.sin(t * 4.5) * 0.1;
    this.antennaPivot.rotation.x = Math.cos(t * 3.5) * 0.08;
  }

  public dispose(): void {
    this.meshes.forEach((m) => m.dispose());
    this.meshes = [];
    this.primaryMat.dispose();
    this.secondaryMat.dispose();
    this.trimMat.dispose();
    this.accentMat.dispose();
    this.chestCoreMat.dispose();
    this.shadowMat.dispose();
    this.visorFaceMat.dispose();
    this.visorTex.dispose();
    this.auraLight.dispose();
    this.waistPivot.dispose();
    this.bodyPivot.dispose();
    this.root.dispose();
  }
}
