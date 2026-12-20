import {
  Color3,
  Color4,
  DirectionalLight,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { ActiveCrystal } from '../managers/CollectibleManager.js';
import type { PlatformRuntime } from '../physics/PhysicsManager.js';
import type { BalanceLevelDefinition, BalanceWorldDefinition } from '../types.js';

export class PlatformManager {
  private root: TransformNode;
  private platformMeshes = new Map<string, TransformNode>();
  private checkpointRings = new Map<string, StandardMaterial>();
  private crystalMeshes = new Map<string, Mesh>();
  private scenerySpinNodes: TransformNode[] = [];

  constructor(
    scene: Scene,
    world: BalanceWorldDefinition,
    level: BalanceLevelDefinition,
    platforms: PlatformRuntime[],
    crystals: ActiveCrystal[]
  ) {
    this.root = new TransformNode(`balanceWorld-${world.slug}`, scene);

    scene.clearColor = new Color4(world.skyHorizon[0], world.skyHorizon[1], world.skyHorizon[2], 1);
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogColor = new Color3(...world.fogColor);
    scene.fogDensity = 0.011;

    const hemi = new HemisphericLight('rbHemi', new Vector3(0, 1, 0), scene);
    hemi.intensity = 0.92;
    hemi.diffuse = new Color3(0.88, 0.94, 1.0);
    hemi.groundColor = new Color3(
      world.platformTrimColor[0] * 0.28,
      world.platformTrimColor[1] * 0.28,
      world.platformTrimColor[2] * 0.28
    );

    const sun = new DirectionalLight('rbSun', new Vector3(-0.45, -1, 0.55), scene);
    sun.intensity = 1.45;
    sun.diffuse = new Color3(0.98, 0.99, 1.0);

    const baseMat = new PBRMaterial('rbPlatBase', scene);
    baseMat.albedoColor = new Color3(...world.platformBaseColor);
    baseMat.metallic = 0.68;
    baseMat.roughness = 0.32;

    const trimMat = new StandardMaterial('rbPlatTrim', scene);
    trimMat.diffuseColor = new Color3(...world.platformTrimColor);
    trimMat.emissiveColor = new Color3(
      world.platformTrimColor[0] * 0.72,
      world.platformTrimColor[1] * 0.72,
      world.platformTrimColor[2] * 0.72
    );

    const iceMat = new PBRMaterial('rbIceMat', scene);
    iceMat.albedoColor = new Color3(0.45, 0.82, 0.98);
    iceMat.metallic = 0.22;
    iceMat.roughness = 0.09;
    iceMat.alpha = 0.92;

    const springMat = new StandardMaterial('rbSpringMat', scene);
    springMat.diffuseColor = new Color3(0.16, 0.95, 0.56);
    springMat.emissiveColor = new Color3(0.1, 0.65, 0.35);

    const collapseMat = new PBRMaterial('rbCollapseMat', scene);
    collapseMat.albedoColor = new Color3(0.75, 0.34, 0.16);
    collapseMat.metallic = 0.45;
    collapseMat.roughness = 0.45;

    const finishMat = new StandardMaterial('rbFinishMat', scene);
    finishMat.diffuseColor = new Color3(0.15, 0.96, 0.62);
    finishMat.emissiveColor = new Color3(0.12, 0.75, 0.48);

    // Molten lava sea for Lava Fortress
    if (world.slug === 'lava-fortress') {
      const sea = MeshBuilder.CreateGround('rbLavaSea', { width: 220, height: 220 }, scene);
      sea.parent = this.root;
      sea.position.set(0, -10.5, 24);
      const lavaMat = new StandardMaterial('rbLavaMat', scene);
      lavaMat.diffuseColor = new Color3(0.95, 0.28, 0.05);
      lavaMat.emissiveColor = new Color3(0.72, 0.2, 0.03);
      sea.material = lavaMat;
    }

    // Build Background Scenery Pillars / Rotating Rings
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = i * 5.2 - 4;
      const deco = new TransformNode(`rbDeco-${i}`, scene);
      deco.parent = this.root;
      deco.position.set(side * (9.5 + (i % 3) * 3.5), -2 + (i % 3) * 1.4, z);

      if (world.slug === 'mechanical-factory' || world.slug === 'gravity-dimension') {
        const ring = MeshBuilder.CreateTorus(`rbDecoRing-${i}`, { diameter: 4.5, thickness: 0.35, tessellation: 14 }, scene);
        ring.parent = deco;
        ring.material = i % 2 === 0 ? baseMat : trimMat;
        this.scenerySpinNodes.push(deco);
      } else {
        const col = MeshBuilder.CreateBox(`rbDecoCol-${i}`, { width: 2.2, height: 14 + (i % 4) * 3, depth: 2.2 }, scene);
        col.parent = deco;
        col.position.y = -3;
        col.material = baseMat;

        const cap = MeshBuilder.CreateBox(`rbDecoCap-${i}`, { width: 2.4, height: 0.3, depth: 2.4 }, scene);
        cap.parent = deco;
        cap.position.y = 4 + (i % 4) * 1.5;
        cap.material = trimMat;
      }
    }

    // Build all playable platforms
    for (const p of platforms) {
      const node = new TransformNode(`plat-${p.spec.id}`, scene);
      node.parent = this.root;
      node.position.set(p.x, p.y, p.z);

      const box = MeshBuilder.CreateBox(
        `platBox-${p.spec.id}`,
        { width: p.spec.size.x, height: p.spec.size.y, depth: p.spec.size.z },
        scene
      );
      box.parent = node;
      box.material =
        p.spec.kind === 'ice'
          ? iceMat
          : p.spec.kind === 'collapsing'
            ? collapseMat
            : baseMat;

      // Glowing edge trim
      const edge = MeshBuilder.CreateBox(
        `platEdge-${p.spec.id}`,
        { width: p.spec.size.x + 0.08, height: 0.1, depth: p.spec.size.z + 0.08 },
        scene
      );
      edge.parent = node;
      edge.position.y = p.spec.size.y * 0.5 - 0.06;
      edge.material =
        p.spec.isFinish ? finishMat : p.spec.kind === 'spring' ? springMat : trimMat;

      if (p.spec.kind === 'spring') {
        const pad = MeshBuilder.CreateCylinder(
          `springPad-${p.spec.id}`,
          { diameter: Math.min(p.spec.size.x, p.spec.size.z) * 0.72, height: 0.22, tessellation: 16 },
          scene
        );
        pad.parent = node;
        pad.position.y = p.spec.size.y * 0.5 + 0.1;
        pad.material = springMat;
      }

      if (p.spec.isCheckpoint) {
        const cpMat = new StandardMaterial(`cpMat-${p.spec.id}`, scene);
        cpMat.diffuseColor = new Color3(0.45, 0.55, 0.7);
        cpMat.emissiveColor = new Color3(0.18, 0.25, 0.4);
        const beacon = MeshBuilder.CreateTorus(
          `cpRing-${p.spec.id}`,
          { diameter: 2.0, thickness: 0.12, tessellation: 20 },
          scene
        );
        beacon.parent = node;
        beacon.position.y = p.spec.size.y * 0.5 + 0.08;
        beacon.rotation.x = Math.PI / 2;
        beacon.material = cpMat;
        this.checkpointRings.set(p.spec.id, cpMat);
      }

      if (p.spec.isFinish) {
        const arch = MeshBuilder.CreateTorus(
          'finishArch',
          { diameter: 4.2, thickness: 0.26, tessellation: 24 },
          scene
        );
        arch.parent = node;
        arch.position.y = 2.0;
        arch.material = finishMat;
      }

      this.platformMeshes.set(p.spec.id, node);
    }

    // Build Collectible Energy Crystals
    const crystalMat = new PBRMaterial('rbCrystalMat', scene);
    crystalMat.albedoColor = new Color3(0.25, 0.92, 1.0);
    crystalMat.emissiveColor = new Color3(0.12, 0.65, 0.85);
    crystalMat.metallic = 0.45;
    crystalMat.roughness = 0.12;

    for (const c of crystals) {
      const m = MeshBuilder.CreatePolyhedron(`crys-${c.spec.id}`, { type: 1, size: 0.42 }, scene);
      m.parent = this.root;
      m.position.set(c.spec.position.x, c.spec.position.y, c.spec.position.z);
      m.material = crystalMat;
      this.crystalMeshes.set(c.spec.id, m);
    }

    // Keep unused parameter warning away if needed
    void level;
  }

  public activateCheckpointVisual(platformId: string): void {
    const mat = this.checkpointRings.get(platformId);
    if (!mat) return;
    mat.diffuseColor = new Color3(0.2, 0.98, 0.64);
    mat.emissiveColor = new Color3(0.12, 0.85, 0.45);
  }

  public sync(dt: number, elapsed: number, platforms: PlatformRuntime[], crystals: ActiveCrystal[]): void {
    for (const p of platforms) {
      const node = this.platformMeshes.get(p.spec.id);
      if (!node) continue;
      node.position.set(p.x, p.y, p.z);
      node.rotation.set(p.pitchRad, p.yawRad, -p.rollRad);
      node.setEnabled(!p.collapsed);
    }

    for (const c of crystals) {
      const m = this.crystalMeshes.get(c.spec.id);
      if (!m) continue;
      if (c.collected) {
        m.isVisible = false;
      } else {
        m.isVisible = true;
        m.rotation.y += dt * 3.0;
        m.position.y = c.spec.position.y + Math.sin(elapsed * 3.4 + c.spec.position.z) * 0.14;
      }
    }

    for (const deco of this.scenerySpinNodes) {
      deco.rotation.z += dt * 0.5;
    }
  }

  public dispose(): void {
    this.platformMeshes.clear();
    this.checkpointRings.clear();
    this.crystalMeshes.clear();
    this.scenerySpinNodes = [];
    this.root.dispose(false, true);
  }
}
