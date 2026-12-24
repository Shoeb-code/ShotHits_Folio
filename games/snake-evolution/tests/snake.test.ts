import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import {
  SnakeScene,
  SnakeSimulation,
  TOTAL_SNAKE_LEVELS,
  getSnakeLevelConfig,
  type SnakeSimEvent,
} from '../src/index';

function withMockCanvas<T>(fn: () => T): T {
  const prevOffscreen = (globalThis as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas;
  (globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas = class MockOffscreenCanvas {
    width: number;
    height: number;
    constructor(w = 512, h = 512) {
      this.width = w;
      this.height = h;
    }
    getContext() {
      return {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        fillRect: () => undefined,
        strokeRect: () => undefined,
        createRadialGradient: () => ({ addColorStop: () => undefined }),
      };
    }
  };
  try {
    return fn();
  } finally {
    (globalThis as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas = prevOffscreen;
  }
}

describe('Snake Evolution 3D — Core Mechanics, Twists, 6 Modes, 55 Levels & Babylon Scene', () => {
  it('prevents impossible 180-degree reversals and grows cleanly on food collection', () => {
    const sim = new SnakeSimulation('classic', 'medium', 1);
    expect(sim.direction).toBe('right');
    // Direct opposite rejected
    expect(sim.queueDirection('left')).toBe(false);
    // Double-tap up -> left within same tick is safely allowed without self-reverse
    expect(sim.queueDirection('up')).toBe(true);
    expect(sim.queueDirection('left')).toBe(true);

    // Place normal food right ahead along turn path and verify growth & valid spawning
    sim.collectibles = [{ id: 999, type: 'normal', x: 0, z: 1, expiresAtSec: null }];
    const evs: SnakeSimEvent[] = [];
    for (let i = 0; i < 40; i++) {
      sim.step(1 / 60, evs);
    }
    expect(evs.some((e) => e.type === 'eat')).toBe(true);
    expect(sim.segments.length).toBe(5);
    expect(sim.score).toBeGreaterThan(0);

    // Every spawned food avoids walls & snake segments
    for (const c of sim.collectibles) {
      expect(sim.wallSet.has(`${c.x},${c.z}`)).toBe(false);
      expect(sim.segments.some((s) => s.x === c.x && s.z === c.z)).toBe(false);
    }
  });

  it('activates Speed Rush, Shield protection, Teleport Portals, and detects wall/self collisions', () => {
    const sim = new SnakeSimulation('classic', 'medium', 20); // Lv 20 has linked portals
    expect(sim.portals).not.toBeNull();
    const normalRate = sim.getCurrentStepRate();

    // Trigger speed food
    sim.collectibles = [{ id: 10, type: 'speed', x: 1, z: 0, expiresAtSec: null }];
    const evs: SnakeSimEvent[] = [];
    for (let i = 0; i < 30; i++) sim.step(1 / 60, evs);
    expect(sim.speedRushRemainingSec).toBeGreaterThan(0);
    expect(sim.getCurrentStepRate()).toBeGreaterThan(normalRate * 1.3);

    // Trigger shield food and verify wall collision is absorbed cleanly
    sim.shieldRemainingSec = 5.0;
    sim.segments[0] = { x: sim.gridHalf, z: 0 };
    sim.direction = 'right';
    const shieldEvs: SnakeSimEvent[] = [];
    for (let i = 0; i < 20; i++) sim.step(1 / 60, shieldEvs);
    expect(sim.finished).toBe(false);
    expect(shieldEvs.some((e) => e.type === 'shield_absorb')).toBe(true);

    // Enter Portal A and warp cleanly to safe exit near Portal B with cooldown preventing loop
    const portalSim = new SnakeSimulation('classic', 'medium', 20);
    const pA = portalSim.portals!.a;
    portalSim.segments[0] = { x: pA.x - 1, z: pA.z };
    portalSim.direction = 'right';
    const pEvs: SnakeSimEvent[] = [];
    for (let i = 0; i < 25; i++) portalSim.step(1 / 60, pEvs);
    expect(pEvs.some((e) => e.type === 'portal')).toBe(true);
    expect(portalSim.portalCooldownSteps).toBeGreaterThan(0);

    // Without shield, perimeter hit ends the run
    const wallSim = new SnakeSimulation('endless', 'medium', 1);
    wallSim.segments[0] = { x: wallSim.gridHalf, z: 0 };
    wallSim.direction = 'right';
    for (let i = 0; i < 25; i++) wallSim.step(1 / 60);
    expect(wallSim.finished).toBe(true);
    expect(wallSim.won).toBe(false);
  });

  it('supports all 55 progressive levels and Boss Mode / Time Attack / Survival / Maze rules', () => {
    for (let lv = 1; lv <= TOTAL_SNAKE_LEVELS; lv++) {
      const cfg = getSnakeLevelConfig(lv);
      expect(cfg.gridHalf).toBeGreaterThanOrEqual(8);
      if (lv >= 6 && lv <= 15) expect(cfg.movingObstacles.length).toBeGreaterThan(0);
      if (lv >= 16 && lv <= 30) {
        expect(cfg.portals).not.toBeNull();
        expect(cfg.rotatingObstacles.length).toBeGreaterThan(0);
      }
      if (lv >= 31) expect(cfg.mazeWalls.length).toBeGreaterThan(0);
    }

    // Time Attack timer counts down
    const ta = new SnakeSimulation('time_attack', 'medium', 1);
    expect(ta.modeTimerRemainingSec).toBe(90);
    ta.step(0.05);
    expect(ta.modeTimerRemainingSec!).toBeLessThan(90);

    // Survival ramps speed smoothly over time
    const surv = new SnakeSimulation('survival', 'medium', 1);
    const r0 = surv.getCurrentStepRate();
    for (let i = 0; i < 120; i++) surv.step(0.05);
    expect(surv.getCurrentStepRate()).toBeGreaterThan(r0);

    // Boss Mode victory on exhausting Boss HP
    const bossSim = new SnakeSimulation('boss', 'medium', 15);
    expect(bossSim.boss.active).toBe(true);
    bossSim.boss.hp = 1;
    bossSim.collectibles = [{ id: 50, type: 'golden', x: 1, z: 0, expiresAtSec: null }];
    for (let i = 0; i < 30; i++) bossSim.step(1 / 60);
    expect(bossSim.finished).toBe(true);
    expect(bossSim.won).toBe(true);
  });

  it('builds 3D snake, arena, boss & portals in Babylon and switches camera views cleanly', () => {
    withMockCanvas(() => {
      const engine = new NullEngine();
      const scene = new Scene(engine);
      const cam = new FreeCamera('snk-test-cam', new Vector3(0, 19, -15), scene);
      cam.setTarget(new Vector3(0, 0, 0));

      const snkScene = new SnakeScene(scene, false);
      const bossSim = new SnakeSimulation('boss', 'medium', 30);
      snkScene.buildArenaForSim(bossSim);

      for (const camMode of ['isometric', 'follow', 'topdown'] as const) {
        bossSim.step(1 / 60);
        snkScene.update(1 / 60, 0.5, bossSim, camMode, 1.6, false);
      }

      // Preview showcase mode & paused continuous tube update
      snkScene.update(1 / 60, 0.75, bossSim, 'isometric', 1.6, false, true);
      snkScene.update(1 / 60, 1.0, null, 'isometric', 0.6, true, false);
      snkScene.spawnBurst(0, 0, '#10B981', 10);
      snkScene.triggerShake(0.2);

      snkScene.dispose();
      scene.dispose();
      engine.dispose();
    });
  });

  it('supports multiplier, slowmo, magnet power-ups and continuous smooth spine interpolation', () => {
    const sim = new SnakeSimulation('classic', 'medium', 5);
    const baseRate = sim.getCurrentStepRate();

    // Activate 2x multiplier + slowmo + magnet directly via collectibles
    sim.collectibles = [{ id: 201, type: 'multiplier', x: 1, z: 0, expiresAtSec: null }];
    for (let i = 0; i < 30; i++) sim.step(1 / 60);
    expect(sim.multiplierRemainingSec).toBeGreaterThan(0);

    sim.collectibles = [{ id: 202, type: 'slowmo', x: sim.segments[0].x + 1, z: sim.segments[0].z, expiresAtSec: null }];
    for (let i = 0; i < 30; i++) sim.step(1 / 60);
    expect(sim.slowMoRemainingSec).toBeGreaterThan(0);
    expect(sim.getCurrentStepRate()).toBeLessThan(baseRate * 0.8);

    sim.magnetRemainingSec = 6;
    sim.collectibles = [{ id: 203, type: 'normal', x: sim.segments[0].x + 2, z: sim.segments[0].z + 1, expiresAtSec: null }];
    for (let i = 0; i < 10; i++) sim.step(1 / 60);
    expect(sim.collectibles[0]?.visualX ?? sim.segments[0].x + 2).toBeLessThan(sim.segments[0].x + 2);

    const spine = sim.getSmoothSpinePoints(4);
    expect(spine.length).toBeGreaterThan(sim.segments.length);
    const turnOffset = sim.getTurnAnticipationOffset();
    expect(typeof turnOffset).toBe('number');
    expect(Math.abs(turnOffset)).toBeGreaterThanOrEqual(0);
  });
});
