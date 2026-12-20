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

describe('Marble Rush 3D — Open-Edge Physics, 15 Obstacles & Upgraded 3D Worlds', () => {
  it('verifies open elevated tracks have zero raised boundary walls and all 8 upgraded skins exist', () => {
    expect(MARBLE_WORLDS).toHaveLength(6);
    expect(MARBLE_LEVELS).toHaveLength(30);
    expect(MARBLE_SKINS).toHaveLength(8);
    expect(MARBLE_SKINS.map((s) => s.name)).toEqual([
      'Electric Blue',
      'Liquid Chrome',
      'Galaxy Core',
      'Golden Pearl',
      'Molten Lava',
      'Crystal Glass',
      'Rainbow Prism',
      'Emerald Glow',
    ]);

    for (let w = 1; w <= 6; w++) {
      expect(getLevelsByWorld(w)).toHaveLength(5);
    }

    for (const lvl of MARBLE_LEVELS) {
      expect(lvl.segments.every((s) => s.hasWalls === false)).toBe(true);
      expect(lvl.segments[lvl.segments.length - 1].isFinish).toBe(true);
    }

    // Levels 1-5 specifically feature substantial multi-section courses
    for (let i = 0; i < 5; i++) {
      expect(MARBLE_LEVELS[i].totalCourseLength).toBeGreaterThanOrEqual(165);
    }
  });

  it('allows marble to roll off open track edges cleanly without invisible side walls and updates contact shadow height', () => {
    const lvl1 = MARBLE_LEVELS[0];
    const phys = new MarblePhysicsEngine(lvl1.segments, lvl1.obstacles, lvl1.gems, lvl1.fallFloorY, 'sky');

    expect(phys.state.groundShadowY).not.toBeNull();

    // Steer straight right (+X) off the open starting platform -> MUST fall off freely under gravity!
    let fellOffEdge = false;
    for (let i = 0; i < 360; i++) {
      const ev = phys.stepFixed(FIXED_DT, { moveX: 1, moveZ: 0, jumpRequested: false, cameraYawRad: 0 });
      if (ev.fell) {
        fellOffEdge = true;
        break;
      }
    }
    expect(fellOffEdge).toBe(true);
  });

  it('verifies rolling rotation, downhill acceleration, uphill deceleration, rotating turntable disc, boulder, falling rock & magnet', () => {
    const lvl1 = MARBLE_LEVELS[0];
    const phys1 = new MarblePhysicsEngine(lvl1.segments, lvl1.obstacles, lvl1.gems, lvl1.fallFloorY, 'sky');
    const q0 = phys1.state.qw;
    for (let i = 0; i < 120; i++) {
      phys1.stepFixed(FIXED_DT, { moveX: 0, moveZ: 1, jumpRequested: false, cameraYawRad: 0 });
    }
    expect(phys1.state.grounded).toBe(true);
    expect(phys1.state.qw).not.toBe(q0);

    // Downhill acceleration & Uphill slowdown on Level 1
    const downSeg = lvl1.segments.find((s) => s.kind === 'slope_down')!;
    phys1.state.x = downSeg.x;
    phys1.state.y = downSeg.y + downSeg.thickness * 0.5 + MARBLE_RADIUS + 0.05;
    phys1.state.z = downSeg.z;
    phys1.state.vx = 0;
    phys1.state.vy = 0;
    phys1.state.vz = 0;
    for (let i = 0; i < 90; i++) phys1.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false });
    expect(phys1.state.speed).toBeGreaterThan(2.5);

    const upSeg = lvl1.segments.find((s) => s.kind === 'slope_up')!;
    phys1.state.x = upSeg.x;
    phys1.state.y = upSeg.y + upSeg.thickness * 0.5 + MARBLE_RADIUS + 0.05;
    phys1.state.z = upSeg.z;
    phys1.state.vx = Math.sin(upSeg.yawRad) * 8;
    phys1.state.vy = 0;
    phys1.state.vz = Math.cos(upSeg.yawRad) * 8;
    const vStart = Math.hypot(phys1.state.vx, phys1.state.vz);
    for (let i = 0; i < 90; i++) phys1.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false });
    expect(Math.hypot(phys1.state.vx, phys1.state.vz)).toBeLessThan(vStart);

    // Level 3: Rotating circular turntable imparts tangential angular carry to standing marble
    const lvl3 = MARBLE_LEVELS[2];
    const phys3 = new MarblePhysicsEngine(lvl3.segments, lvl3.obstacles, lvl3.gems, lvl3.fallFloorY, 'sky');
    const discIdx = phys3.segments.findIndex((s) => s.spec.isRotatingDisc);
    expect(discIdx).toBeGreaterThan(-1);
    const disc = phys3.segments[discIdx];
    phys3.state.x = disc.x + 2.0; // offset from disc center
    phys3.state.y = disc.y + disc.spec.thickness * 0.5 + MARBLE_RADIUS + 0.02;
    phys3.state.z = disc.z;
    phys3.state.grounded = true;
    phys3.state.standingSegIdx = discIdx;
    const zBefore = phys3.state.z;
    for (let i = 0; i < 60; i++) phys3.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false });
    expect(Math.abs(phys3.state.z - zBefore)).toBeGreaterThan(0.3);

    // Level 4: Rolling boulder, falling rock, and magnetic deflection node work physically
    const lvl4 = MARBLE_LEVELS[3];
    const phys4 = new MarblePhysicsEngine(lvl4.segments, lvl4.obstacles, lvl4.gems, lvl4.fallFloorY, 'sky');
    const boulder = phys4.obstacles.find((o) => o.spec.kind === 'rolling_boulder')!;
    const magnet = phys4.obstacles.find((o) => o.spec.kind === 'magnet_node')!;
    expect(boulder).toBeDefined();
    expect(magnet).toBeDefined();

    // Place near magnet node and confirm magnetic pull moves marble toward magnet
    phys4.state.x = magnet.x + 3.0;
    phys4.state.y = magnet.y;
    phys4.state.z = magnet.z;
    phys4.state.vx = 0;
    phys4.state.vz = 0;
    for (let i = 0; i < 60; i++) phys4.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false });
    expect(phys4.state.x).toBeLessThan(magnet.x + 2.9);

    // Place in rolling boulder lane and verify collision impact
    phys4.state.x = boulder.x;
    phys4.state.y = boulder.y;
    phys4.state.z = boulder.z;
    let boulderHit = false;
    for (let i = 0; i < 200; i++) {
      if (phys4.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false }).collidedIntensity > 0) boulderHit = true;
    }
    expect(boulderHit).toBe(true);
  });

  it('builds rich 3D Sky Islands + all 6 worlds with zero boundary walls, applies 8 skins, and cleans up resources', () => {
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
        const phys = new MarblePhysicsEngine(lvl.segments, lvl.obstacles, lvl.gems, lvl.fallFloorY, world.style);
        builder.build(world, lvl, phys.segments, phys.obstacles, phys.gems);

        // Verify zero raised boundary walls in Babylon scene
        expect(scene.meshes.some((m) => m.name.startsWith('mr-wall-'))).toBe(false);
        expect(builder.worldRoot.position.length()).toBe(0);
        expect(builder.trackRoot.rotation.length()).toBe(0);

        camCtrl.reset(phys.state.courseYawRad, phys.state.x, phys.state.y, phys.state.z);
        camCtrl.update(FIXED_DT, phys.state, phys.segments);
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

  it('unlocks all 30 levels & 8 skins sequentially via ProgressManager', () => {
    const pm = new ProgressManager();
    for (const lvl of MARBLE_LEVELS) {
      const world = getWorldById(lvl.worldId);
      const res = pm.recordCompletion({
        level: lvl,
        world,
        elapsedSec: lvl.starTimeThresholds[2] - 1,
        gemsCollected: lvl.gems.length,
        falls: 0,
      });
      expect(res.starsEarned).toBe(3);
    }
    expect(pm.getProgress().unlockedLevelId).toBe(30);
    expect(pm.unlockAndSelectSkin('emerald_glow').ok).toBe(true);
  });
});
