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
import { MARBLE_SKINS } from '../config/skins.js';
import { MARBLE_RADIUS, type MarbleState } from '../physics/MarblePhysicsEngine.js';
import type { MarbleSkinSpec } from '../types.js';

interface ParticleOrb {
  mesh: Mesh;
  vel: Vector3;
  life: number;
  maxLife: number;
  mat: StandardMaterial;
}

export class MarbleVisual {
  public readonly root: TransformNode;
  public readonly sphere: Mesh;

  private pbrMat: PBRMaterial;
  private tex: DynamicTexture;
  private contactShadow: Mesh;
  private shadowMat: StandardMaterial;
  private shadowTex: DynamicTexture;
  private glowLight: PointLight;

  private shieldMesh: Mesh;
  private shieldMat: StandardMaterial;
  private magnetRing: Mesh;
  private magnetRingMat: StandardMaterial;

  private particlePool: ParticleOrb[] = [];
  private activeSkin: MarbleSkinSpec = MARBLE_SKINS[0];
  private trailTimer = 0;
  private rainbowPhase = 0;
  private fxTime = 0;

  constructor(private scene: Scene, shadowGen?: ShadowGenerator | null) {
    this.root = new TransformNode('marble-root', scene);

    this.pbrMat = new PBRMaterial('marble-pbr', scene);
    this.pbrMat.usePhysicalLightFalloff = false;
    this.pbrMat.clearCoat.isEnabled = true;
    this.pbrMat.clearCoat.intensity = 0.92;
    this.pbrMat.clearCoat.roughness = 0.06;

    this.tex = new DynamicTexture('marble-skin-tex', { width: 512, height: 256 }, scene, true);
    this.pbrMat.albedoTexture = this.tex;

    this.sphere = MeshBuilder.CreateSphere('marble-sphere', { diameter: MARBLE_RADIUS * 2, segments: 48 }, scene);
    this.sphere.parent = this.root;
    this.sphere.rotationQuaternion = Quaternion.Identity();
    this.sphere.material = this.pbrMat;
    if (shadowGen) shadowGen.addShadowCaster(this.sphere);

    // Translucent energy shield bubble shown while shield protection is active
    this.shieldMat = new StandardMaterial('mr-shield-mat', scene);
    this.shieldMat.diffuseColor = new Color3(0.2, 0.88, 1.0);
    this.shieldMat.emissiveColor = new Color3(0.14, 0.65, 0.95);
    this.shieldMat.alpha = 0.28;
    this.shieldMesh = MeshBuilder.CreateSphere(
      'mr-shield-bubble',
      { diameter: MARBLE_RADIUS * 2.55, segments: 24 },
      scene
    );
    this.shieldMesh.parent = this.root;
    this.shieldMesh.material = this.shieldMat;
    this.shieldMesh.isVisible = false;
    this.shieldMesh.isPickable = false;

    // Magnetic aura ring shown while magnet powerup is active
    this.magnetRingMat = new StandardMaterial('mr-mag-aura-mat', scene);
    this.magnetRingMat.diffuseColor = new Color3(0.72, 0.42, 1.0);
    this.magnetRingMat.emissiveColor = new Color3(0.65, 0.35, 1.0);
    this.magnetRingMat.alpha = 0.6;
    this.magnetRing = MeshBuilder.CreateTorus(
      'mr-mag-aura',
      { diameter: MARBLE_RADIUS * 3.1, thickness: 0.08, tessellation: 28 },
      scene
    );
    this.magnetRing.parent = this.root;
    this.magnetRing.material = this.magnetRingMat;
    this.magnetRing.isVisible = false;
    this.magnetRing.isPickable = false;

    // Crisp radial contact shadow projected directly onto track deck below marble
    this.shadowTex = new DynamicTexture('mr-cshadow-tex', { width: 128, height: 128 }, scene, true);
    const sCtx = this.shadowTex.getContext() as unknown as CanvasRenderingContext2D;
    const sGrad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
    sGrad.addColorStop(0, 'rgba(2, 6, 18, 0.74)');
    sGrad.addColorStop(0.55, 'rgba(2, 6, 18, 0.34)');
    sGrad.addColorStop(1, 'rgba(2, 6, 18, 0)');
    sCtx.fillStyle = sGrad;
    sCtx.fillRect(0, 0, 128, 128);
    this.shadowTex.update();

    this.shadowMat = new StandardMaterial('mr-cshadow-mat', scene);
    this.shadowMat.diffuseTexture = this.shadowTex;
    this.shadowMat.useAlphaFromDiffuseTexture = true;
    this.shadowMat.disableLighting = true;
    this.shadowTex.hasAlpha = true;

    this.contactShadow = MeshBuilder.CreatePlane('mr-contact-shadow', { size: MARBLE_RADIUS * 2.55 }, scene);
    this.contactShadow.rotation.x = Math.PI / 2;
    this.contactShadow.material = this.shadowMat;
    this.contactShadow.isPickable = false;

    this.glowLight = new PointLight('marble-light', new Vector3(0, 1.0, 0), scene);
    this.glowLight.parent = this.root;
    this.glowLight.range = 11;

    this.initParticles();
    this.applySkin(MARBLE_SKINS[0]);
  }

  private initParticles(): void {
    for (let i = 0; i < 64; i++) {
      const mat = new StandardMaterial(`mr-part-mat-${i}`, this.scene);
      mat.emissiveColor = new Color3(0.2, 0.85, 1);
      mat.disableLighting = true;
      const mesh = MeshBuilder.CreatePolyhedron(`mr-part-${i}`, { type: 1, size: 0.16 }, this.scene);
      mesh.material = mat;
      mesh.isVisible = false;
      this.particlePool.push({ mesh, vel: Vector3.Zero(), life: 0, maxLife: 0.55, mat });
    }
  }

  public spawnBurst(pos: Vector3, color: Color3, count = 16, spread = 6.5): void {
    let spawned = 0;
    for (const p of this.particlePool) {
      if (p.life > 0) continue;
      p.mesh.position.copyFrom(pos);
      p.vel.set((Math.random() - 0.5) * spread, 1.8 + Math.random() * (spread * 0.75), (Math.random() - 0.5) * spread);
      p.mat.emissiveColor.copyFrom(color);
      p.maxLife = 0.42 + Math.random() * 0.35;
      p.life = p.maxLife;
      p.mesh.isVisible = true;
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  public applySkin(skin: MarbleSkinSpec): void {
    this.activeSkin = skin;
    const acc = Color3.FromHexString(skin.accentHex);

    this.pbrMat.metallic = skin.metallic;
    this.pbrMat.roughness = skin.roughness;
    this.pbrMat.alpha = skin.alpha;
    this.pbrMat.emissiveColor = acc.scale(skin.emissiveScale * 0.42);
    this.pbrMat.clearCoat.intensity = skin.pattern === 'crystal' ? 1.0 : 0.88;
    this.pbrMat.subSurface.isRefractionEnabled = false;
    this.glowLight.diffuse = acc;
    this.glowLight.intensity = skin.emissiveScale > 0.25 ? 0.78 : 0.28;

    const ctx = this.tex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = skin.baseHex;
    ctx.fillRect(0, 0, 512, 256);

    if (skin.pattern === 'carbon') {
      ctx.fillStyle = '#1E293B';
      for (let y = 0; y < 256; y += 16) {
        for (let x = 0; x < 512; x += 16) {
          if (((x + y) / 16) % 2 === 0) ctx.fillRect(x, y, 14, 14);
        }
      }
      ctx.strokeStyle = skin.accentHex;
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 120, 512, 16);
    } else if (skin.pattern === 'wave' || skin.pattern === 'chrome') {
      const grad = ctx.createLinearGradient(0, 0, 512, 256);
      grad.addColorStop(0, skin.baseHex);
      grad.addColorStop(0.5, skin.accentHex);
      grad.addColorStop(1, skin.baseHex);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);

      ctx.strokeStyle = skin.accentHex;
      ctx.lineWidth = 9;
      for (let y = 28; y < 256; y += 52) {
        ctx.beginPath();
        for (let x = 0; x <= 512; x += 32) {
          const yy = y + Math.sin((x / 512) * Math.PI * 6) * 12;
          if (x === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
    } else if (skin.pattern === 'plasma' || skin.pattern === 'lava') {
      ctx.strokeStyle = skin.accentHex;
      ctx.lineWidth = 9;
      for (let i = -2; i < 10; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 64, 0);
        ctx.lineTo((i + 2) * 64, 256);
        ctx.stroke();
      }
      ctx.fillStyle = skin.accentHex;
      ctx.fillRect(0, 114, 512, 24);
    } else if (skin.pattern === 'crystal' || skin.pattern === 'gem') {
      ctx.fillStyle = skin.accentHex;
      for (let x = 0; x < 512; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 128);
        ctx.lineTo(x + 32, 24);
        ctx.lineTo(x + 64, 128);
        ctx.lineTo(x + 32, 232);
        ctx.closePath();
        ctx.fill();
      }
    } else if (skin.pattern === 'galaxy') {
      const grad = ctx.createLinearGradient(0, 0, 512, 256);
      grad.addColorStop(0, '#0F172A');
      grad.addColorStop(0.5, '#5B21B6');
      grad.addColorStop(1, '#0284C7');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#FFFFFF';
      for (let s = 0; s < 96; s++) {
        ctx.fillRect((s * 73) % 512, (s * 41) % 256, (s % 3) + 2, (s % 3) + 2);
      }
    } else if (skin.pattern === 'rainbow') {
      const grad = ctx.createLinearGradient(0, 0, 512, 0);
      grad.addColorStop(0, '#EF4444');
      grad.addColorStop(0.2, '#F59E0B');
      grad.addColorStop(0.4, '#10B981');
      grad.addColorStop(0.6, '#06B6D4');
      grad.addColorStop(0.8, '#8B5CF6');
      grad.addColorStop(1, '#EC4899');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);
    }

    // Crisp specular bands & meridian markers so rolling rotation is unmistakably readable
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    for (let k = 0; k < 40; k++) {
      ctx.fillRect((k * 97) % 512, (k * 53) % 256, 4, 4);
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.44)';
    ctx.fillRect(0, 122, 512, 10);
    ctx.fillRect(250, 0, 12, 256);
    this.tex.update();
  }

  public sync(dt: number, state: MarbleState, particleDensity = 1): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.fxTime += safeDt;
    this.root.position.set(state.x, state.y, state.z);
    if (!this.sphere.rotationQuaternion) {
      this.sphere.rotationQuaternion = new Quaternion();
    }
    this.sphere.rotationQuaternion.set(state.qx, state.qy, state.qz, state.qw);

    this.shieldMesh.isVisible = state.hasShield;
    if (state.hasShield) {
      this.shieldMesh.rotation.y = this.fxTime * 1.4;
      const pulse = 1 + Math.sin(this.fxTime * 5) * 0.03;
      this.shieldMesh.scaling.setAll(pulse);
    }

    this.magnetRing.isVisible = state.magnetRemaining > 0;
    if (state.magnetRemaining > 0) {
      this.magnetRing.rotation.y = this.fxTime * 3.2;
      this.magnetRing.rotation.x = Math.sin(this.fxTime * 2.4) * 0.35;
    }

    if (state.groundShadowY !== null) {
      const airGap = Math.max(0, state.y - MARBLE_RADIUS - state.groundShadowY);
      const scale = Math.max(0.35, 1.05 - airGap * 0.14);
      this.contactShadow.isVisible = true;
      this.contactShadow.position.set(state.x, state.groundShadowY, state.z);
      this.contactShadow.scaling.setAll(scale);
    } else {
      this.contactShadow.isVisible = false;
    }

    const boostActive = state.speedBoostRemaining > 0;
    if (this.activeSkin.hasTrail && (state.speed > 4.2 || boostActive) && particleDensity > 0.2) {
      this.trailTimer += safeDt;
      const baseInterval = boostActive ? 0.028 : 0.085;
      const interval = Math.max(0.022, baseInterval / Math.max(0.4, particleDensity));
      if (this.trailTimer >= interval) {
        this.trailTimer = 0;
        let col = boostActive
          ? new Color3(0.25, 0.96, 1.0)
          : Color3.FromHexString(this.activeSkin.accentHex);
        if (!boostActive && this.activeSkin.pattern === 'rainbow') {
          this.rainbowPhase = (this.rainbowPhase + 0.6) % (Math.PI * 2);
          col = new Color3(
            0.5 + 0.5 * Math.sin(this.rainbowPhase),
            0.5 + 0.5 * Math.sin(this.rainbowPhase + 2.1),
            0.5 + 0.5 * Math.sin(this.rainbowPhase + 4.2)
          );
        }
        this.spawnBurst(new Vector3(state.x, state.y - 0.18, state.z), col, boostActive ? 2 : 1, 2.2);
      }
    }

    for (const p of this.particlePool) {
      if (p.life <= 0) continue;
      p.life -= safeDt;
      if (p.life <= 0) {
        p.mesh.isVisible = false;
        continue;
      }
      p.vel.y -= 6.5 * safeDt;
      p.mesh.position.addInPlaceFromFloats(p.vel.x * safeDt, p.vel.y * safeDt, p.vel.z * safeDt);
      const s = Math.max(0.05, p.life / p.maxLife);
      p.mesh.scaling.setAll(s);
    }
  }

  public dispose(): void {
    this.particlePool.forEach((p) => {
      p.mesh.dispose();
      p.mat.dispose();
    });
    this.particlePool = [];
    this.shieldMesh.dispose();
    this.shieldMat.dispose();
    this.magnetRing.dispose();
    this.magnetRingMat.dispose();
    this.contactShadow.dispose();
    this.shadowMat.dispose();
    this.shadowTex.dispose();
    this.tex.dispose();
    this.pbrMat.dispose();
    this.sphere.dispose();
    this.glowLight.dispose();
    this.root.dispose();
  }
}
