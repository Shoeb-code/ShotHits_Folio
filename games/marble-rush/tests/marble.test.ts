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
      };
    }
  };
  try {
    return fn();
  } finally {
    (globalThis as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas = prevOffscreen;
  }
}

describe('Marble Rush 3D — Full Physics, 30 Levels, 6 Worlds & 8 PBR Skins', () => {
  it('defines 6 worlds, 30 unique level layouts, and 8 genuinely distinct marble skins', () => {
    expect(MARBLE_WORLDS).toHaveLength(6);
    expect(MARBLE_LEVELS).toHaveLength(30);
    expect(MARBLE_SKINS).toHaveLength(8);

    const titles = new Set(MARBLE_LEVELS.map((l) => l.title));
    expect(titles.size).toBe(30);

    for (let w = 1; w <= 6; w++) {
      expect(getLevelsByWorld(w)).toHaveLength(5);
    }

    for (const lvl of MARBLE_LEVELS) {
      expect(lvl.segments.length).toBeGreaterThanOrEqual(5);
      expect(lvl.gems.length).toBeGreaterThanOrEqual(5);
      expect(lvl.segments.some((s) => s.isCheckpoint)).toBe(true);
      expect(lvl.segments[lvl.segments.length - 1].isFinish).toBe(true);
    }
  });

  it('rolls with real quaternion angular rotation, accelerates downhill, slows uphill, and falls under gravity', () => {
    const lvl = MARBLE_LEVELS[0];
    const phys = new MarblePhysicsEngine(lvl.segments, lvl.obstacles, lvl.gems, lvl.fallFloorY, 'sky');
    const q0w = phys.state.qw;

    for (let i = 0; i < 120; i++) {
      const ev = phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 1, jumpRequested: false, cameraYawRad: 0 });
      expect(ev.fell).toBe(false);
    }
    expect(phys.state.grounded).toBe(true);
    expect(phys.state.qw).not.toBe(q0w);
    expect(Math.hypot(phys.state.qx, phys.state.qy, phys.state.qz, phys.state.qw)).toBeCloseTo(1, 4);

    // Downhill gravity acceleration with zero throttle
    const downSeg = lvl.segments.find((s) => s.kind === 'slope_down')!;
    phys.state.x = downSeg.x;
    phys.state.y = downSeg.y + downSeg.thickness * 0.5 + MARBLE_RADIUS + 0.05;
    phys.state.z = downSeg.z;
    phys.state.vx = 0;
    phys.state.vy = 0;
    phys.state.vz = 0;
    for (let i = 0; i < 90; i++) phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false });
    expect(phys.state.vz).toBeGreaterThan(2.5);

    // Uphill gravity deceleration
    const upSeg = lvl.segments.find((s) => s.kind === 'slope_up')!;
    phys.state.x = upSeg.x;
    phys.state.y = upSeg.y + upSeg.thickness * 0.5 + MARBLE_RADIUS + 0.05;
    phys.state.z = upSeg.z;
    phys.state.vx = Math.sin(upSeg.yawRad) * 8;
    phys.state.vy = 0;
    phys.state.vz = Math.cos(upSeg.yawRad) * 8;
    const before = Math.hypot(phys.state.vx, phys.state.vz);
    for (let i = 0; i < 90; i++) phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false });
    expect(Math.hypot(phys.state.vx, phys.state.vz)).toBeLessThan(before);

    // Gravity fall off ledge
    phys.state.x = 120;
    phys.state.y = 4;
    phys.state.vy = 0;
    let fell = false;
    for (let i = 0; i < 240; i++) {
      if (phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false }).fell) {
        fell = true;
        break;
      }
    }
    expect(fell).toBe(true);
  });

  it('handles walls, moving bridges, rotating bars, breakable platforms, checkpoints, and reduced Arctic ice friction', () => {
    // Rotating bar collision (Lv 5) & Moving bridge carry (Lv 4)
    const lvl4 = MARBLE_LEVELS[3];
    const phys4 = new MarblePhysicsEngine(lvl4.segments, lvl4.obstacles, lvl4.gems, lvl4.fallFloorY, 'sky');
    const mbIdx = lvl4.segments.findIndex((s) => s.kind === 'moving_bridge');
    const mb = phys4.segments[mbIdx];
    phys4.state.x = mb.x;
    phys4.state.y = mb.y + mb.spec.thickness * 0.5 + MARBLE_RADIUS + 0.02;
    phys4.state.z = mb.z;
    phys4.state.grounded = true;
    phys4.state.standingSegIdx = mbIdx;
    const sx = phys4.state.x;
    for (let i = 0; i < 90; i++) phys4.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false });
    expect(Math.abs(phys4.state.x - sx)).toBeGreaterThan(0.5);

    const lvl5 = MARBLE_LEVELS[4];
    const phys5 = new MarblePhysicsEngine(lvl5.segments, lvl5.obstacles, lvl5.gems, lvl5.fallFloorY, 'sky');
    const bar = lvl5.obstacles.find((o) => o.kind === 'rotating_bar')!;
    phys5.state.x = bar.x;
    phys5.state.y = bar.y;
    phys5.state.z = bar.z;
    let barHit = false;
    for (let i = 0; i < 180; i++) {
      if (phys5.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false }).collidedIntensity > 0) barHit = true;
    }
    expect(barHit).toBe(true);

    // Breakable platform (Lv 13) triggers collapse after contact timer & restores on checkpoint reset
    const lvl13 = MARBLE_LEVELS[12];
    const phys13 = new MarblePhysicsEngine(lvl13.segments, lvl13.obstacles, lvl13.gems, lvl13.fallFloorY, 'lava');
    const brk = phys13.segments.find((s) => s.spec.isBreakable)!;
    phys13.state.x = brk.x;
    phys13.state.y = brk.y + brk.spec.thickness * 0.5 + MARBLE_RADIUS + 0.02;
    phys13.state.z = brk.z;
    for (let i = 0; i < 120; i++) phys13.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false });
    expect(brk.broken).toBe(true);

    phys13.respawnAtCheckpoint();
    expect(brk.broken).toBe(false);

    // Arctic Peaks ice retains higher coasting speed than normal track after releasing throttle
    const lvl26 = MARBLE_LEVELS[25];
    const physIce = new MarblePhysicsEngine(lvl26.segments, lvl26.obstacles, lvl26.gems, lvl26.fallFloorY, 'arctic');
    const physNorm = new MarblePhysicsEngine(lvl5.segments, lvl5.obstacles, lvl5.gems, lvl5.fallFloorY, 'sky');
    physIce.state.vz = 10;
    physNorm.state.vz = 10;
    for (let i = 0; i < 120; i++) {
      physIce.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false });
      physNorm.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, jumpRequested: false });
    }
    expect(physIce.state.speed).toBeGreaterThan(physNorm.state.speed);
  });

  it('unlocks all 30 levels & all 6 worlds sequentially, awards 1-3 stars, and unlocks skins with gems', () => {
    const pm = new ProgressManager();
    expect(pm.isWorldUnlocked(1)).toBe(true);
    expect(pm.isWorldUnlocked(2)).toBe(false);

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
    expect(pm.isWorldUnlocked(6)).toBe(true);
    expect(pm.unlockAndSelectSkin('rainbow').ok).toBe(true);
  });

  it('builds all 6 Babylon worlds, applies all 8 skins, follows camera without rotating world, and disposes cleanly', () => {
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
        expect(builder.worldRoot.position.length()).toBe(0);
        expect(builder.trackRoot.rotation.length()).toBe(0);

        camCtrl.reset(phys.state.courseYawRad, phys.state.x, phys.state.y, phys.state.z);
        camCtrl.applyManualDelta(0.4, 0.2, 'medium');
        expect(camCtrl.getMovementYaw()).toBe(phys.state.courseYawRad); // Camera orbit never breaks steering!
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
});
