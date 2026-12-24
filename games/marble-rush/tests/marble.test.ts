import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import {
  FIXED_DT,
  MARBLE_LEVELS,
  MARBLE_RADIUS,
  MARBLE_SKINS,
  MARBLE_WORLDS,
  MarbleCameraController,
  MarblePhysicsEngine,
  MarbleVisual,
  ProgressManager,
  WorldBuilder,
  getLevelsByWorld,
  getWorldById,
} from '../src/index.js';

function withMockCanvas<T>(fn: () => T): T {
  const prevOffscreen = (globalThis as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas;
  (globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas = class MockOffscreenCanvas {
    width: number;
    height: number;
    constructor(w = 256, h = 256) {
      this.width = w;
      this.height = h;
    }
    getContext() {
      return {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        globalAlpha: 1,
        fillRect() {},
        strokeRect() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        stroke() {},
        fill() {},
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
      };
    }
  };
  try {
    return fn();
  } finally {
    (globalThis as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas = prevOffscreen;
  }
}

describe('Marble Rush 3D — Realistic Physics, Power-ups, Longer Tracks & 6 3D Worlds', () => {
  it('defines 6 worlds, 30 longer multi-section levels with shortcuts & powerups, and 9 PBR skins', () => {
    expect(MARBLE_WORLDS).toHaveLength(6);
    expect(MARBLE_LEVELS).toHaveLength(30);
    expect(MARBLE_SKINS).toHaveLength(9);
    expect(MARBLE_SKINS.map((s) => s.name)).toEqual([
      'Ocean Blue',
      'Lava Core',
      'Golden Chrome',
      'Crystal Glass',
      'Emerald Energy',
      'Galaxy Marble',
      'Carbon Black',
      'Liquid Chrome',
      'Rainbow Prism',
    ]);

    for (let w = 1; w <= 6; w++) {
      expect(getLevelsByWorld(w)).toHaveLength(5);
    }

    for (const lvl of MARBLE_LEVELS) {
      expect(lvl.segments.every((s) => s.hasWalls === false)).toBe(true);
      expect(lvl.segments[lvl.segments.length - 1].isFinish).toBe(true);
      expect(lvl.totalCourseLength).toBeGreaterThanOrEqual(450);
      expect(lvl.powerups.length).toBeGreaterThanOrEqual(3);
      expect(lvl.gems.some((g) => g.isSecret)).toBe(true);
      expect(lvl.segments.some((s) => s.isShortcut)).toBe(true);
      expect(lvl.segments.some((s) => s.isTunnel)).toBe(true);
    }
  });

  it('allows marble to fall off open edges, stops rotating when stationary, and differs by surface friction', () => {
    const lvl1 = MARBLE_LEVELS[0];
    const phys = new MarblePhysicsEngine(lvl1.segments, lvl1.obstacles, lvl1.gems, lvl1.fallFloorY, 'sky', lvl1.powerups);

    expect(phys.state.groundShadowY).not.toBeNull();
    // Stationary marble must not rotate when speed is 0
    phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false, cameraYawRad: 0 });
    expect(phys.state.angVelX).toBe(0);
    expect(phys.state.angVelZ).toBe(0);

    // Steering right off open start platform makes marble fall off edge
    let fellOffEdge = false;
    for (let i = 0; i < 360; i++) {
      const ev = phys.stepFixed(FIXED_DT, { moveX: 1, moveZ: 0, jumpRequested: false, cameraYawRad: 0 });
      if (ev.fell) {
        fellOffEdge = true;
        break;
      }
    }
    expect(fellOffEdge).toBe(true);

    // Compare deceleration on stone (Sky) vs low-friction ice (Arctic)
    const skyPhys = new MarblePhysicsEngine(MARBLE_LEVELS[0].segments, [], [], -50, 'sky', []);
    const icePhys = new MarblePhysicsEngine(MARBLE_LEVELS[25].segments, [], [], -50, 'arctic', []);
    skyPhys.state.vz = 12;
    icePhys.state.vz = 12;
    for (let i = 0; i < 120; i++) {
      skyPhys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false });
      icePhys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false });
    }
    expect(icePhys.state.vz).toBeGreaterThan(skyPhys.state.vz);
  });

  it('verifies rolling rotation, Speed/Magnet/Shield power-ups, rotating disc, boulder & magnet deflection', () => {
    const lvl1 = MARBLE_LEVELS[0];
    const phys1 = new MarblePhysicsEngine(lvl1.segments, lvl1.obstacles, lvl1.gems, lvl1.fallFloorY, 'sky', lvl1.powerups);
    const q0 = phys1.state.qw;
    for (let i = 0; i < 120; i++) {
      phys1.stepFixed(FIXED_DT, { moveX: 0, moveZ: 1, jumpRequested: false, cameraYawRad: 0 });
    }
    expect(phys1.state.grounded).toBe(true);
    expect(phys1.state.qw).not.toBe(q0);

    // Power-ups: Speed Boost, Magnet pulling nearby gems, Shield absorbing an obstacle collision
    const sz = lvl1.segments[0].z;
    const sy = lvl1.segments[0].y + lvl1.segments[0].thickness * 0.5 + MARBLE_RADIUS;
    const customPhys = new MarblePhysicsEngine(
      lvl1.segments.slice(0, 2),
      [{ id: 'obs-w', kind: 'rotating_bar', x: 0, y: sy + 0.1, z: sz + 4.2, yawRad: 0, radius: 0.5, length: 5, speed: 0, phase: 0 }],
      [{ id: 'gem-near', x: 0, y: sy + 0.2, z: sz + 7.5, value: 1 }],
      -40,
      'sky',
      [
        { id: 'p-spd', kind: 'speed', x: 0, y: sy + 0.2, z: sz + 1.2 },
        { id: 'p-mag', kind: 'magnet', x: 0, y: sy + 0.2, z: sz + 2.0 },
        { id: 'p-shd', kind: 'shield', x: 0, y: sy + 0.2, z: sz + 2.8 },
      ]
    );
    let absorbed = false;
    let gemPulled = false;
    for (let i = 0; i < 240; i++) {
      const ev = customPhys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 1, jumpRequested: false, cameraYawRad: 0 });
      if (ev.shieldAbsorbed) absorbed = true;
      if (ev.collectedGems > 0) gemPulled = true;
    }
    expect(customPhys.state.speedBoostRemaining).toBeGreaterThan(0);
    expect(customPhys.state.magnetRemaining).toBeGreaterThan(0);
    expect(absorbed).toBe(true);
    expect(gemPulled).toBe(true);

    // Level 3: Rotating circular turntable imparts tangential carry
    const lvl3 = MARBLE_LEVELS[2];
    const phys3 = new MarblePhysicsEngine(lvl3.segments, lvl3.obstacles, lvl3.gems, lvl3.fallFloorY, 'sky', lvl3.powerups);
    const discIdx = phys3.segments.findIndex((s) => s.spec.isRotatingDisc);
    expect(discIdx).toBeGreaterThan(-1);
    const disc = phys3.segments[discIdx];
    phys3.state.x = disc.x + 2.0;
    phys3.state.y = disc.y + disc.spec.thickness * 0.5 + MARBLE_RADIUS + 0.02;
    phys3.state.z = disc.z;
    phys3.state.grounded = true;
    phys3.state.standingSegIdx = discIdx;
    const zBefore = phys3.state.z;
    for (let i = 0; i < 60; i++) phys3.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false });
    expect(Math.abs(phys3.state.z - zBefore)).toBeGreaterThan(0.3);

    // Level 4: Magnet deflection node & rolling boulder
    const lvl4 = MARBLE_LEVELS[3];
    const phys4 = new MarblePhysicsEngine(lvl4.segments, lvl4.obstacles, lvl4.gems, lvl4.fallFloorY, 'sky', lvl4.powerups);
    const magnet = phys4.obstacles.find((o) => o.spec.kind === 'magnet_node')!;
    const boulder = phys4.obstacles.find((o) => o.spec.kind === 'rolling_boulder')!;
    expect(magnet).toBeDefined();
    expect(boulder).toBeDefined();

    phys4.state.x = magnet.x + 3.0;
    phys4.state.y = magnet.y;
    phys4.state.z = magnet.z;
    phys4.state.vx = 0;
    phys4.state.vz = 0;
    for (let i = 0; i < 60; i++) phys4.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false });
    expect(phys4.state.x).toBeLessThan(magnet.x + 2.9);

    phys4.state.x = boulder.x;
    phys4.state.y = boulder.y;
    phys4.state.z = boulder.z;
    let boulderHit = false;
    for (let i = 0; i < 200; i++) {
      if (phys4.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false }).collidedIntensity > 0) {
        boulderHit = true;
      }
    }
    expect(boulderHit).toBe(true);
  });

  it('builds all 6 distinct 3D worlds with powerups & obstacles, applies all 9 skins, and disposes cleanly', () => {
    withMockCanvas(() => {
      const engine = new NullEngine();
      const scene = new Scene(engine);
      const cam = new FreeCamera('tcam', new Vector3(0, 4, -8), scene);
      const camCtrl = new MarbleCameraController(cam);
      const builder = new WorldBuilder(scene, false);
      const vis = new MarbleVisual(scene, builder.shadowGen);

      for (let w = 1; w <= 6; w++) {
        const lvl = MARBLE_LEVELS[(w - 1) * 5];
        const world = getWorldById(w);
        const phys = new MarblePhysicsEngine(lvl.segments, lvl.obstacles, lvl.gems, lvl.fallFloorY, world.style, lvl.powerups);
        builder.build(world, lvl, phys.segments, phys.obstacles, phys.gems, phys.powerups);

        expect(scene.meshes.some((m) => m.name.startsWith('mr-wall-'))).toBe(false);
        expect(builder.worldRoot.position.length()).toBe(0);
        expect(builder.trackRoot.rotation.length()).toBe(0);

        camCtrl.reset(phys.state.courseYawRad, phys.state.x, phys.state.y, phys.state.z);
        camCtrl.triggerFeedback('boost');
        camCtrl.update(FIXED_DT, phys.state, phys.segments);
        camCtrl.updateVictoryOrbit(FIXED_DT, phys.state.x, phys.state.y, phys.state.z, 0.4);
        vis.sync(FIXED_DT, phys.state, 1);
      }

      for (const skin of MARBLE_SKINS) {
        vis.applySkin(skin);
      }

      vis.dispose();
      builder.dispose();
      scene.dispose();
      engine.dispose();
    });
  });

  it('unlocks all 30 levels & skins cleanly via ProgressManager', () => {
    const pm = new ProgressManager();
    for (const lvl of MARBLE_LEVELS) {
      const world = getWorldById(lvl.worldId);
      const res = pm.recordCompletion({
        level: lvl,
        world,
        elapsedSec: lvl.starTimeThresholds[2] - 1,
        gemsCollected: lvl.gems.length,
        secretsCollected: 1,
        falls: 0,
      });
      expect(res.starsEarned).toBe(3);
      expect(res.score).toBeGreaterThan(0);
    }
    expect(pm.getProgress().unlockedLevelId).toBe(30);
    expect(pm.unlockAndSelectSkin('carbon_black').ok).toBe(true);
  });
});
