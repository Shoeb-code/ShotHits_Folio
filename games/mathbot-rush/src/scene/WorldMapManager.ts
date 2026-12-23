import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { MATH_WORLDS, getLevelsByWorld } from '../config/levels.js';
import type { PlayerProgressState } from '../types.js';

interface IslandNode {
  worldId: number;
  root: TransformNode;
  basePos: Vector3;
  ringMesh: Mesh;
  ringMat: StandardMaterial;
  lockGroup: TransformNode;
  animNodes: Array<{ node: TransformNode | Mesh; speed: number; axis: 'y' | 'z' }>;
}

interface LevelMonument {
  levelIndex: number;
  levelId: number;
  root: TransformNode;
  basePos: Vector3;
  ringMesh: Mesh;
  ringMat: StandardMaterial;
  platformMat: PBRMaterial;
  labelTex: DynamicTexture;
  starMeshes: Mesh[];
  lockGroup: TransformNode;
}

export class WorldMapManager {
  public readonly root: TransformNode;
  private showcaseGroup: TransformNode;
  private islandsGroup: TransformNode;
  private pathwayGroup: TransformNode;

  private islands: IslandNode[] = [];
  private levelMonuments: LevelMonument[] = [];
  private pathBridgeSegments: Mesh[] = [];
  private pathBridgeMat: StandardMaterial | null = null;
  private pathAccentMat: StandardMaterial | null = null;

  private disposables: Array<{ dispose: () => void }> = [];
  private selectedWorldId = 1;
  private selectedLevelIdx = 0;
  private hoveredWorldId: number | null = null;
  private hoveredLevelIdx: number | null = null;
  private lastPathwayWorldId = -1;

  constructor(private scene: Scene) {
    this.root = new TransformNode('mb-3d-hub-root', scene);
    this.showcaseGroup = new TransformNode('mb-showcase-pedestal', scene);
    this.showcaseGroup.parent = this.root;
    this.islandsGroup = new TransformNode('mb-islands-group', scene);
    this.islandsGroup.parent = this.root;
    this.pathwayGroup = new TransformNode('mb-pathway-group', scene);
    this.pathwayGroup.parent = this.root;

    this.buildMenuPedestal();
    this.buildWorldIslands();
    this.buildLevelPathwaySlots();
  }

  private track<T extends { dispose: () => void }>(res: T): T {
    this.disposables.push(res);
    return res;
  }

  private makePbr(name: string, albedo: Color3, metallic: number, roughness: number): PBRMaterial {
    const m = this.track(new PBRMaterial(name, this.scene));
    m.albedoColor = albedo;
    m.metallic = metallic;
    m.roughness = roughness;
    return m;
  }

  private makeEmissive(name: string, color: Color3, scale = 0.85): StandardMaterial {
    const m = this.track(new StandardMaterial(name, this.scene));
    m.diffuseColor = color;
    m.emissiveColor = color.scale(scale);
    return m;
  }

  private createLockGeometry(name: string, parent: TransformNode, lockMat: PBRMaterial, shackleMat: PBRMaterial): TransformNode {
    const g = new TransformNode(`${name}-lock`, this.scene);
    g.parent = parent;
    const body = this.track(MeshBuilder.CreateBox(`${name}-lbody`, { width: 0.72, height: 0.62, depth: 0.34 }, this.scene));
    body.parent = g;
    body.material = lockMat;
    body.isPickable = false;

    const shackle = this.track(MeshBuilder.CreateTorus(`${name}-lshackle`, { diameter: 0.48, thickness: 0.1, tessellation: 18 }, this.scene));
    shackle.parent = g;
    shackle.position.y = 0.36;
    shackle.rotation.x = Math.PI / 2;
    shackle.material = shackleMat;
    shackle.isPickable = false;
    return g;
  }

  private buildMenuPedestal(): void {
    const steelMat = this.makePbr('mb-ped-steel', new Color3(0.14, 0.18, 0.28), 0.84, 0.28);
    const darkMat = this.makePbr('mb-ped-dark', new Color3(0.06, 0.08, 0.14), 0.8, 0.42);
    const glowMat = this.makeEmissive('mb-ped-glow', Color3.FromHexString('#22D3EE'), 0.75);

    const base = this.track(MeshBuilder.CreateCylinder('mb-menu-base', { height: 0.45, diameterTop: 3.4, diameterBottom: 4.1, tessellation: 8 }, this.scene));
    base.parent = this.showcaseGroup;
    base.position.set(0, -0.22, 2);
    base.material = darkMat;
    base.receiveShadows = true;

    const topPlate = this.track(MeshBuilder.CreateCylinder('mb-menu-top', { height: 0.14, diameter: 2.9, tessellation: 8 }, this.scene));
    topPlate.parent = this.showcaseGroup;
    topPlate.position.set(0, 0.04, 2);
    topPlate.material = steelMat;
    topPlate.receiveShadows = true;

    const holoRing = this.track(MeshBuilder.CreateTorus('mb-menu-ring', { diameter: 3.15, thickness: 0.08, tessellation: 32 }, this.scene));
    holoRing.parent = this.showcaseGroup;
    holoRing.position.set(0, 0.08, 2);
    holoRing.material = glowMat;
  }

  private buildWorldIslands(): void {
    const stoneMat = this.makePbr('mb-isl-stone', new Color3(0.14, 0.17, 0.26), 0.55, 0.48);
    const metalMat = this.makePbr('mb-isl-metal', new Color3(0.22, 0.26, 0.36), 0.85, 0.26);
    const darkLockMat = this.makePbr('mb-isl-lock', new Color3(0.18, 0.2, 0.26), 0.82, 0.38);
    const shackleMat = this.makePbr('mb-isl-shackle', new Color3(0.55, 0.6, 0.7), 0.9, 0.22);

    const arcOffsets: Array<[number, number, number]> = [
      [-34, 7.5, 48],
      [-21, 9.2, 58],
      [-7, 10.6, 65],
      [7, 10.6, 65],
      [21, 9.2, 58],
      [34, 7.5, 48],
    ];

    // Connect islands with curved energy conduits
    const bridgeMat = this.makeEmissive('mb-isl-bridge', new Color3(0.18, 0.65, 0.95), 0.42);
    for (let i = 0; i < arcOffsets.length - 1; i++) {
      const a = new Vector3(...arcOffsets[i]);
      const b = new Vector3(...arcOffsets[i + 1]);
      const mid = Vector3.Center(a, b);
      const dist = Vector3.Distance(a, b);
      const beam = this.track(MeshBuilder.CreateBox(`mb-isl-link-${i}`, { width: 0.45, height: 0.18, depth: dist }, this.scene));
      beam.parent = this.islandsGroup;
      beam.position.copyFrom(mid);
      beam.lookAt(b);
      beam.material = bridgeMat;
      beam.isPickable = false;
    }

    MATH_WORLDS.forEach((world, idx) => {
      const pos = new Vector3(...arcOffsets[idx]);
      const islRoot = new TransformNode(`mb-island-${world.id}`, this.scene);
      islRoot.parent = this.islandsGroup;
      islRoot.position.copyFrom(pos);

      const accent = Color3.FromHexString(world.accentHex);
      const sec = Color3.FromHexString(world.secondaryHex);
      const accentGlow = this.makeEmissive(`mb-isl-acc-${world.id}`, accent, 0.8);
      const secGlow = this.makeEmissive(`mb-isl-sec-${world.id}`, sec, 0.65);

      // Sculpted island rock/chassis base
      const rock = this.track(MeshBuilder.CreateCylinder(`mb-isl-rock-${world.id}`, { height: 2.8, diameterTop: 8.6, diameterBottom: 2.4, tessellation: 8 }, this.scene));
      rock.parent = islRoot;
      rock.position.y = -1.45;
      rock.material = stoneMat;
      rock.isPickable = true;
      rock.metadata = { worldId: world.id };

      const deck = this.track(MeshBuilder.CreateCylinder(`mb-isl-deck-${world.id}`, { height: 0.45, diameter: 8.8, tessellation: 16 }, this.scene));
      deck.parent = islRoot;
      deck.position.y = 0.05;
      deck.material = metalMat;
      deck.isPickable = true;
      deck.metadata = { worldId: world.id };

      const ringMat = this.makeEmissive(`mb-isl-ring-mat-${world.id}`, accent, 0.85);
      const ringMesh = this.track(MeshBuilder.CreateTorus(`mb-isl-ring-${world.id}`, { diameter: 9.4, thickness: 0.22, tessellation: 32 }, this.scene));
      ringMesh.parent = islRoot;
      ringMesh.position.y = 0.2;
      ringMesh.material = ringMat;
      ringMesh.isPickable = true;
      ringMesh.metadata = { worldId: world.id };

      const animNodes: Array<{ node: TransformNode | Mesh; speed: number; axis: 'y' | 'z' }> = [];

      // World-specific signature 3D diorama structures!
      if (world.propStyle === 'academy') {
        for (const sx of [-2.1, 2.1]) {
          const spire = this.track(MeshBuilder.CreateBox(`mb-w1-sp-${sx}`, { width: 1.4, height: 4.8, depth: 1.4 }, this.scene));
          spire.parent = islRoot;
          spire.position.set(sx, 2.5, 0.8);
          spire.material = metalMat;
          spire.metadata = { worldId: world.id };
          const cap = this.track(MeshBuilder.CreateBox(`mb-w1-cap-${sx}`, { width: 1.5, height: 0.25, depth: 1.5 }, this.scene));
          cap.parent = islRoot;
          cap.position.set(sx, 4.4, 0.8);
          cap.material = accentGlow;
        }
        const arch = this.track(MeshBuilder.CreateTorus('mb-w1-arch', { diameter: 4.8, thickness: 0.34, tessellation: 28 }, this.scene));
        arch.parent = islRoot;
        arch.position.set(0, 2.6, 0.6);
        arch.rotation.x = Math.PI / 2;
        arch.material = accentGlow;
        arch.metadata = { worldId: world.id };
      } else if (world.propStyle === 'city') {
        const heights = [5.6, 3.8, 6.4, 4.4];
        const coords: Array<[number, number]> = [[-2.0, 1.0], [-0.4, 1.8], [1.4, 0.8], [2.4, -0.6]];
        heights.forEach((h, bi) => {
          const bld = this.track(MeshBuilder.CreateBox(`mb-w2-b-${bi}`, { width: 1.25, height: h, depth: 1.25 }, this.scene));
          bld.parent = islRoot;
          bld.position.set(coords[bi][0], h * 0.5 + 0.1, coords[bi][1]);
          bld.material = stoneMat;
          bld.metadata = { worldId: world.id };
          const strip = this.track(MeshBuilder.CreateBox(`mb-w2-bs-${bi}`, { width: 1.3, height: 0.22, depth: 1.3 }, this.scene));
          strip.parent = islRoot;
          strip.position.set(coords[bi][0], h * 0.78, coords[bi][1]);
          strip.material = bi % 2 === 0 ? accentGlow : secGlow;
        });
        const shuttlePivot = new TransformNode('mb-w2-shuttle-p', this.scene);
        shuttlePivot.parent = islRoot;
        shuttlePivot.position.y = 4.5;
        const shuttle = this.track(MeshBuilder.CreateBox('mb-w2-shuttle', { width: 0.45, height: 0.2, depth: 1.1 }, this.scene));
        shuttle.parent = shuttlePivot;
        shuttle.position.set(3.6, 0, 0);
        shuttle.material = secGlow;
        animNodes.push({ node: shuttlePivot, speed: 0.9, axis: 'y' });
      } else if (world.propStyle === 'crystal') {
        const crystalPos: Array<[number, number, number]> = [
          [0, 2.2, 0.4],
          [-2.0, 1.5, 0.8],
          [2.1, 1.7, 0.5],
          [-0.9, 1.2, -1.5],
        ];
        crystalPos.forEach(([cx, cy, cz], ci) => {
          const crys = this.track(MeshBuilder.CreatePolyhedron(`mb-w3-c-${ci}`, { type: 1, size: ci === 0 ? 1.45 : 0.9 }, this.scene));
          crys.parent = islRoot;
          crys.position.set(cx, cy, cz);
          crys.scaling.set(0.75, 1.75, 0.75);
          crys.material = ci % 2 === 0 ? accentGlow : secGlow;
          crys.metadata = { worldId: world.id };
        });
        const vat = this.track(MeshBuilder.CreateCylinder('mb-w3-vat', { height: 1.6, diameter: 2.8, tessellation: 14 }, this.scene));
        vat.parent = islRoot;
        vat.position.set(0, 0.9, 0.4);
        vat.material = metalMat;
      } else if (world.propStyle === 'jungle') {
        const treeCoords: Array<[number, number, number]> = [[-1.9, 1.2, 0.9], [1.8, 1.4, 0.7], [0, 1.8, -0.8]];
        treeCoords.forEach(([tx, th, tz], ti) => {
          const trunk = this.track(MeshBuilder.CreateCylinder(`mb-w4-tr-${ti}`, { height: th * 2, diameterTop: 0.25, diameterBottom: 0.5, tessellation: 8 }, this.scene));
          trunk.parent = islRoot;
          trunk.position.set(tx, th + 0.1, tz);
          trunk.material = stoneMat;
          const canopy = this.track(MeshBuilder.CreateSphere(`mb-w4-can-${ti}`, { diameter: ti === 2 ? 3.0 : 2.2, segments: 10 }, this.scene));
          canopy.parent = islRoot;
          canopy.position.set(tx, th * 2 + 0.4, tz);
          canopy.scaling.set(1.2, 0.65, 1.2);
          canopy.material = ti === 1 ? secGlow : accentGlow;
          canopy.metadata = { worldId: world.id };
        });
      } else if (world.propStyle === 'station') {
        const hub = this.track(MeshBuilder.CreateCylinder('mb-w5-hub', { height: 3.6, diameter: 1.8, tessellation: 14 }, this.scene));
        hub.parent = islRoot;
        hub.position.set(0, 2.2, 0);
        hub.material = metalMat;
        hub.metadata = { worldId: world.id };

        const orbRing = this.track(MeshBuilder.CreateTorus('mb-w5-orb', { diameter: 5.4, thickness: 0.36, tessellation: 28 }, this.scene));
        orbRing.parent = islRoot;
        orbRing.position.set(0, 2.6, 0);
        orbRing.rotation.x = 0.32;
        orbRing.material = secGlow;
        animNodes.push({ node: orbRing, speed: 0.6, axis: 'y' });

        for (const sx of [-3.1, 3.1]) {
          const wing = this.track(MeshBuilder.CreateBox(`mb-w5-w-${sx}`, { width: 2.2, height: 0.12, depth: 1.4 }, this.scene));
          wing.parent = islRoot;
          wing.position.set(sx, 2.6, 0);
          wing.material = accentGlow;
        }
      } else {
        const core = this.track(MeshBuilder.CreatePolyhedron('mb-w6-core', { type: 1, size: 1.6 }, this.scene));
        core.parent = islRoot;
        core.position.set(0, 3.2, 0);
        core.material = accentGlow;
        core.metadata = { worldId: world.id };
        animNodes.push({ node: core, speed: 0.75, axis: 'y' });

        for (let r = 0; r < 2; r++) {
          const ring = this.track(MeshBuilder.CreateTorus(`mb-w6-r-${r}`, { diameter: 4.4 + r * 1.4, thickness: 0.2, tessellation: 28 }, this.scene));
          ring.parent = islRoot;
          ring.position.set(0, 3.2, 0);
          ring.rotation.set(r === 0 ? 0.9 : -0.7, 0.3, 0);
          ring.material = r === 0 ? secGlow : accentGlow;
          animNodes.push({ node: ring, speed: r === 0 ? 0.8 : -0.6, axis: 'z' });
        }
      }

      const lockGroup = this.createLockGeometry(`mb-isl-lock-${world.id}`, islRoot, darkLockMat, shackleMat);
      lockGroup.position.set(0, 3.2, -3.5);
      lockGroup.scaling.setAll(1.65);

      this.islands.push({
        worldId: world.id,
        root: islRoot,
        basePos: pos,
        ringMesh,
        ringMat,
        lockGroup,
        animNodes,
      });
    });
  }

  private buildLevelPathwaySlots(): void {
    const pathwayOrigin = new Vector3(0, 4, 132);
    this.pathwayGroup.position.copyFrom(pathwayOrigin);

    const slotCoords: Array<[number, number, number]> = [
      [-10.5, 0, 0],
      [-5.2, 0.6, 5.5],
      [0, 1.1, 10.5],
      [5.2, 1.6, 15.5],
      [10.5, 2.2, 21.0],
    ];

    this.pathBridgeMat = this.makeEmissive('mb-path-bridge-mat', new Color3(0.15, 0.72, 0.95), 0.55);
    this.pathAccentMat = this.makeEmissive('mb-path-acc-mat', new Color3(0.15, 0.72, 0.95), 0.85);
    const goldMat = this.makeEmissive('mb-path-gold-mat', new Color3(0.98, 0.75, 0.14), 0.9);
    const monumentMat = this.makePbr('mb-path-monument-mat', new Color3(0.18, 0.22, 0.32), 0.82, 0.28);
    const darkLockMat = this.makePbr('mb-path-lock', new Color3(0.16, 0.18, 0.24), 0.82, 0.38);
    const shackleMat = this.makePbr('mb-path-shackle', new Color3(0.6, 0.66, 0.75), 0.9, 0.22);

    for (let i = 0; i < slotCoords.length - 1; i++) {
      const a = new Vector3(...slotCoords[i]);
      const b = new Vector3(...slotCoords[i + 1]);
      const mid = Vector3.Center(a, b);
      const dist = Vector3.Distance(a, b);
      const beam = this.track(MeshBuilder.CreateBox(`mb-lvl-beam-${i}`, { width: 0.7, height: 0.16, depth: dist }, this.scene));
      beam.parent = this.pathwayGroup;
      beam.position.copyFrom(mid);
      beam.position.y -= 0.15;
      beam.lookAt(b.add(pathwayOrigin));
      beam.material = this.pathBridgeMat;
      beam.isPickable = false;
      this.pathBridgeSegments.push(beam);
    }

    slotCoords.forEach((coord, idx) => {
      const basePos = new Vector3(...coord);
      const mRoot = new TransformNode(`mb-lvl-monument-${idx}`, this.scene);
      mRoot.parent = this.pathwayGroup;
      mRoot.position.copyFrom(basePos);

      const platformMat = this.makePbr(`mb-lvl-pmat-${idx}`, new Color3(0.16, 0.21, 0.32), 0.78, 0.28);
      const disc = this.track(MeshBuilder.CreateCylinder(`mb-lvl-disc-${idx}`, { height: 0.55, diameterTop: 3.4, diameterBottom: 3.8, tessellation: 24 }, this.scene));
      disc.parent = mRoot;
      disc.position.y = -0.25;
      disc.material = platformMat;
      disc.isPickable = true;
      disc.metadata = { levelIdx: idx };

      const ringMat = this.makeEmissive(`mb-lvl-rmat-${idx}`, new Color3(0.15, 0.8, 0.95), 0.85);
      const ringMesh = this.track(MeshBuilder.CreateTorus(`mb-lvl-ring-${idx}`, { diameter: 3.65, thickness: 0.18, tessellation: 28 }, this.scene));
      ringMesh.parent = mRoot;
      ringMesh.position.y = 0.08;
      ringMesh.material = ringMat;
      ringMesh.isPickable = true;
      ringMesh.metadata = { levelIdx: idx };

      // Monument Arch Pillar + Upright Number Plate (rotY = 0, unmirrored!)
      const pillar = this.track(MeshBuilder.CreateBox(`mb-lvl-pil-${idx}`, { width: 0.5, height: 2.3, depth: 0.5 }, this.scene));
      pillar.parent = mRoot;
      pillar.position.set(0, 1.15, 0.7);
      pillar.material = monumentMat;
      pillar.isPickable = true;
      pillar.metadata = { levelIdx: idx };

      const tex = this.track(new DynamicTexture(`mb-lvl-tex-${idx}`, { width: 256, height: 256 }, this.scene, true));
      tex.hasAlpha = true;
      const lMat = this.track(new StandardMaterial(`mb-lvl-lmat-${idx}`, this.scene));
      lMat.diffuseTexture = tex;
      lMat.emissiveTexture = tex;
      lMat.useAlphaFromDiffuseTexture = true;
      lMat.disableLighting = true;
      lMat.backFaceCulling = true;

      const plane = this.track(MeshBuilder.CreatePlane(`mb-lvl-plane-${idx}`, { width: 1.9, height: 1.9 }, this.scene));
      plane.parent = mRoot;
      plane.position.set(0, 1.6, 0.35);
      plane.rotation.set(0, 0, 0);
      plane.material = lMat;
      plane.isPickable = true;
      plane.metadata = { levelIdx: idx };

      // 3 physical 3D star crystals hovering above completed level monuments
      const starMeshes: Mesh[] = [];
      for (let s = 0; s < 3; s++) {
        const star = this.track(MeshBuilder.CreatePolyhedron(`mb-lvl-star-${idx}-${s}`, { type: 1, size: 0.24 }, this.scene));
        star.parent = mRoot;
        star.position.set((s - 1) * 0.7, 3.05 + (s === 1 ? 0.2 : 0), 0.35);
        star.material = goldMat;
        star.isVisible = false;
        star.isPickable = false;
        starMeshes.push(star);
      }

      const lockGroup = this.createLockGeometry(`mb-lvl-lock-${idx}`, mRoot, darkLockMat, shackleMat);
      lockGroup.position.set(0, 1.4, -0.45);
      lockGroup.scaling.setAll(1.1);

      this.levelMonuments.push({
        levelIndex: idx,
        levelId: idx + 1,
        root: mRoot,
        basePos,
        ringMesh,
        ringMat,
        platformMat,
        labelTex: tex,
        starMeshes,
        lockGroup,
      });
    });
  }

  public syncState(
    screen: 'menu' | 'world_map' | 'level_select' | 'skins',
    progress: PlayerProgressState,
    selectedWorldId: number,
    selectedLevelId: number
  ): void {
    this.selectedWorldId = selectedWorldId;
    const worldLevels = getLevelsByWorld(selectedWorldId);
    const foundIdx = worldLevels.findIndex((l) => l.id === selectedLevelId);
    this.selectedLevelIdx = foundIdx >= 0 ? foundIdx : 0;

    const showShowcase = screen === 'menu' || screen === 'skins';
    this.showcaseGroup.setEnabled(showShowcase);
    this.islandsGroup.setEnabled(screen === 'world_map' || screen === 'menu');
    this.pathwayGroup.setEnabled(screen === 'level_select');

    // Sync world islands
    for (const isl of this.islands) {
      const worldTheme = MATH_WORLDS[isl.worldId - 1];
      const firstLevelId = (isl.worldId - 1) * 5 + 1;
      const unlocked = firstLevelId <= progress.unlockedLevelId;
      const selected = isl.worldId === selectedWorldId;
      const accent = Color3.FromHexString(worldTheme.accentHex);

      isl.lockGroup.setEnabled(!unlocked);
      isl.ringMat.emissiveColor = unlocked
        ? selected
          ? accent.scale(1.15)
          : accent.scale(0.55)
        : new Color3(0.18, 0.2, 0.26);
    }

    // Sync 5 level monuments inside selected world
    if (screen === 'level_select') {
      const worldTheme = MATH_WORLDS[selectedWorldId - 1] ?? MATH_WORLDS[0];
      const accent = Color3.FromHexString(worldTheme.accentHex);
      if (this.pathBridgeMat) this.pathBridgeMat.emissiveColor = accent.scale(0.55);
      if (this.pathAccentMat) this.pathAccentMat.emissiveColor = accent.scale(0.85);

      const forceRedraw = this.lastPathwayWorldId !== selectedWorldId;
      this.lastPathwayWorldId = selectedWorldId;

      worldLevels.forEach((lvl, idx) => {
        const m = this.levelMonuments[idx];
        if (!m) return;
        m.levelId = lvl.id;
        const unlocked = lvl.id <= progress.unlockedLevelId;
        const rec = progress.levels[lvl.id];
        const completed = Boolean(rec?.completed);
        const stars = rec?.stars ?? 0;
        const selected = idx === this.selectedLevelIdx;

        m.lockGroup.setEnabled(!unlocked);
        m.platformMat.albedoColor = unlocked
          ? new Color3(0.16, 0.22, 0.34)
          : new Color3(0.06, 0.08, 0.12);
        m.ringMat.emissiveColor = completed
          ? new Color3(0.98, 0.78, 0.18)
          : unlocked
            ? selected
              ? accent.scale(1.2)
              : accent.scale(0.6)
            : new Color3(0.15, 0.17, 0.22);

        m.starMeshes.forEach((sm, si) => {
          sm.isVisible = unlocked && stars > si;
        });

        // Update 3D level badge number
        const ctx = m.labelTex.getContext() as unknown as CanvasRenderingContext2D;
        if (forceRedraw || true) {
          ctx.clearRect(0, 0, 256, 256);
          ctx.fillStyle = unlocked ? 'rgba(8, 16, 36, 0.92)' : 'rgba(12, 16, 24, 0.85)';
          ctx.beginPath();
          ctx.arc(128, 128, 92, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = selected ? 10 : 6;
          ctx.strokeStyle = completed ? '#FBBF24' : unlocked ? worldTheme.accentHex : '#475569';
          ctx.stroke();

          ctx.fillStyle = unlocked ? '#FFFFFF' : '#64748B';
          ctx.font = '900 84px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(lvl.id).padStart(2, '0'), 128, 130);
          m.labelTex.update();
        }
      });
    }
  }

  public setHover(worldId: number | null, levelIdx: number | null): void {
    this.hoveredWorldId = worldId;
    this.hoveredLevelIdx = levelIdx;
  }

  public getSelectedWorldFocus(): { pos: Vector3; look: Vector3 } {
    const isl = this.islands.find((i) => i.worldId === this.selectedWorldId) ?? this.islands[0];
    const p = isl.basePos;
    return {
      pos: new Vector3(p.x * 0.75, p.y + 7.2, p.z - 18.5),
      look: new Vector3(p.x, p.y + 2.2, p.z),
    };
  }

  public getLevelPathwayCamera(): { pos: Vector3; look: Vector3 } {
    const m = this.levelMonuments[this.selectedLevelIdx] ?? this.levelMonuments[0];
    const origin = this.pathwayGroup.position;
    const worldM = m.basePos.add(origin);
    return {
      pos: new Vector3(worldM.x * 0.55, worldM.y + 7.4, worldM.z - 15.5),
      look: new Vector3(worldM.x * 0.75, worldM.y + 1.5, worldM.z + 3.5),
    };
  }

  public getLevelIdAtIndex(idx: number): number {
    return this.levelMonuments[idx]?.levelId ?? 1;
  }

  public update(dt: number, t: number): void {
    for (const isl of this.islands) {
      const selected = isl.worldId === this.selectedWorldId;
      const hovered = isl.worldId === this.hoveredWorldId;
      const bob = Math.sin(t * 1.4 + isl.worldId) * 0.35 + (selected ? 0.85 : 0);
      isl.root.position.y = isl.basePos.y + bob;
      const targetScale = selected ? 1.12 : hovered ? 1.06 : 0.96;
      const cur = isl.root.scaling.x;
      const next = cur + (targetScale - cur) * Math.min(1, dt * 8);
      isl.root.scaling.setAll(next);

      for (const a of isl.animNodes) {
        if (a.axis === 'y') a.node.rotation.y += a.speed * dt;
        else a.node.rotation.z += a.speed * dt;
      }
    }

    for (const m of this.levelMonuments) {
      const selected = m.levelIndex === this.selectedLevelIdx;
      const hovered = m.levelIndex === this.hoveredLevelIdx;
      const targetY = m.basePos.y + (selected ? 0.45 : hovered ? 0.25 : 0);
      m.root.position.y += (targetY - m.root.position.y) * Math.min(1, dt * 10);
      const s = selected ? 1.14 : hovered ? 1.07 : 1.0;
      const curS = m.root.scaling.x;
      const nextS = curS + (s - curS) * Math.min(1, dt * 10);
      m.root.scaling.setAll(nextS);

      m.starMeshes.forEach((sm, si) => {
        if (sm.isVisible) {
          sm.rotation.y += dt * 1.8;
          sm.position.y = 3.05 + (si === 1 ? 0.2 : 0) + Math.sin(t * 2.5 + si) * 0.1;
        }
      });
    }
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.islands = [];
    this.levelMonuments = [];
    this.root.dispose();
  }
}
