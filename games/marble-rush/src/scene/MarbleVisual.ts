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
import { MARBLE_RADIUS, type MarbleState } from '../physics/MarblePhysicsEngine.js';
import type { MarbleSkinSpec } from '../types.js';
import { MARBLE_SKINS } from '../config/skins.js';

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
  private glowLight: PointLight;
  private particlePool: ParticleOrb[] = [];
  private activeSkin: MarbleSkinSpec = MARBLE_SKINS[0];
  private trailTimer = 0;
  private rainbowPhase = 0;

  constructor(private scene: Scene, shadowGen?: ShadowGenerator | null) {
    this.root = new TransformNode('marble-root', scene);

    this.pbrMat = new PBRMaterial('marble-pbr', scene);
    this.tex = new DynamicTexture('marble-skin-tex', { width: 512, height: 256 }, scene, true);
    this.pbrMat.albedoTexture = this.tex;

    this.sphere = MeshBuilder.CreateSphere('marble-sphere', { diameter: MARBLE_RADIUS * 2, segments: 32 }, scene);
    this.sphere.parent = this.root;
    this.sphere.rotationQuaternion = Quaternion.Identity();
    this.sphere.material = this.pbrMat;
    if (shadowGen) shadowGen.addShadowCaster(this.sphere);

    this.glowLight = new PointLight('marble-light', new Vector3(0, 0.8, 0), scene);
    this.glowLight.parent = this.root;
    this.glowLight.range = 8;

    this.initParticles();
    this.applySkin(MARBLE_SKINS[0]);
  }

  private initParticles(): void {
    for (let i = 0; i < 48; i++) {
      const mat = new StandardMaterial(`mr-part-mat-${i}`, this.scene);
      mat.emissiveColor = new Color3(0.2, 0.8, 1);
      mat.disableLighting = true;
      const mesh = MeshBuilder.CreatePolyhedron(`mr-part-${i}`, { type: 1, size: 0.14 }, this.scene);
      mesh.material = mat;
      mesh.isVisible = false;
      this.particlePool.push({ mesh, vel: Vector3.Zero(), life: 0, maxLife: 0.5, mat });
    }
  }

  public spawnBurst(pos: Vector3, color: Color3, count = 14, spread = 6): void {
    let spawned = 0;
    for (const p of this.particlePool) {
      if (p.life > 0) continue;
      p.mesh.position.copyFrom(pos);
      p.vel.set((Math.random() - 0.5) * spread, 1.5 + Math.random() * (spread * 0.7), (Math.random() - 0.5) * spread);
      p.mat.emissiveColor.copyFrom(color);
      p.maxLife = 0.4 + Math.random() * 0.35;
      p.life = p.maxLife;
      p.mesh.isVisible = true;
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  public applySkin(skin: MarbleSkinSpec): void {
    this.activeSkin = skin;
    const base = Color3.FromHexString(skin.baseHex);
    const acc = Color3.FromHexString(skin.accentHex);

    this.pbrMat.metallic = skin.metallic;
    this.pbrMat.roughness = skin.roughness;
    this.pbrMat.alpha = skin.alpha;
    this.pbrMat.emissiveColor = acc.scale(skin.emissiveScale * 0.45);
    this.glowLight.diffuse = acc;
    this.glowLight.intensity = skin.emissiveScale > 0.25 ? 0.75 : 0.25;

    const ctx = this.tex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = skin.baseHex;
    ctx.fillRect(0, 0, 512, 256);

    if (skin.pattern === 'wave' || skin.pattern === 'chrome') {
      ctx.strokeStyle = skin.accentHex;
      ctx.lineWidth = 14;
      for (let y = 32; y < 256; y += 64) {
        ctx.beginPath();
        for (let x = 0; x <= 512; x += 32) {
          const yy = y + Math.sin((x / 512) * Math.PI * 4) * 16;
          if (x === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
    } else if (skin.pattern === 'plasma' || skin.pattern === 'lava') {
      ctx.strokeStyle = skin.accentHex;
      ctx.lineWidth = 10;
      for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 64, 0);
        ctx.lineTo((i + 2) * 64, 256);
        ctx.stroke();
      }
      ctx.fillStyle = skin.accentHex;
      ctx.fillRect(0, 118, 512, 20);
    } else if (skin.pattern === 'crystal' || skin.pattern === 'gem') {
      ctx.fillStyle = skin.accentHex;
      for (let x = 0; x < 512; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 128);
        ctx.lineTo(x + 32, 32);
        ctx.lineTo(x + 64, 128);
        ctx.lineTo(x + 32, 224);
        ctx.closePath();
        ctx.fill();
      }
    } else if (skin.pattern === 'galaxy') {
      const grad = ctx.createLinearGradient(0, 0, 512, 256);
      grad.addColorStop(0, '#0F172A');
      grad.addColorStop(0.5, '#4C1D95');
      grad.addColorStop(1, '#0284C7');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#FFFFFF';
      for (let s = 0; s < 75; s++) {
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

    // Crisp equatorial accent ring so physical rolling rotation is always clearly visible!
    ctx.fillStyle = '#FFFFFF';
    ctx.globalAlpha = 0.35;
    ctx.fillRect(0, 122, 512, 12);
    ctx.globalAlpha = 1;
    void base;
    this.tex.update();
  }

  public sync(dt: number, state: MarbleState, particleDensity = 1): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.root.position.set(state.x, state.y, state.z);
    if (!this.sphere.rotationQuaternion) {
      this.sphere.rotationQuaternion = new Quaternion();
    }
    this.sphere.rotationQuaternion.set(state.qx, state.qy, state.qz, state.qw);

    if (this.activeSkin.hasTrail && state.speed > 4.5 && particleDensity > 0.2) {
      this.trailTimer += safeDt;
      const interval = Math.max(0.035, 0.09 / Math.max(0.4, particleDensity));
      if (this.trailTimer >= interval) {
        this.trailTimer = 0;
        let col = Color3.FromHexString(this.activeSkin.accentHex);
        if (this.activeSkin.pattern === 'rainbow') {
          this.rainbowPhase = (this.rainbowPhase + 0.6) % (Math.PI * 2);
          col = new Color3(
            0.5 + 0.5 * Math.sin(this.rainbowPhase),
            0.5 + 0.5 * Math.sin(this.rainbowPhase + 2.1),
            0.5 + 0.5 * Math.sin(this.rainbowPhase + 4.2)
          );
        }
        this.spawnBurst(new Vector3(state.x, state.y - 0.15, state.z), col, 1, 2.2);
      }
    }

    for (const p of this.particlePool) {
      if (p.life <= 0) continue;
      p.life -= safeDt;
      if (p.life <= 0) {
        p.mesh.isVisible = false;
        continue;
      }
      p.vel.y -= 5.5 * safeDt;
      p.mesh.position.addInPlace(p.vel.scale(safeDt));
      p.mesh.scaling.setAll(Math.max(0.1, p.life / p.maxLife));
    }
  }

  public dispose(): void {
    for (const p of this.particlePool) {
      p.mesh.dispose();
      p.mat.dispose();
    }
    this.particlePool = [];
    this.glowLight.dispose();
    this.sphere.dispose();
    this.pbrMat.dispose();
    this.tex.dispose();
    this.root.dispose();
  }
}
