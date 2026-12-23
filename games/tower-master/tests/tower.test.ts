import { describe, expect, it } from 'vitest';
import {
  BLOCKS_PER_LEVEL,
  BLOCK_HEIGHT,
  INITIAL_BLOCK_SIZE,
  TowerSimulation,
  getLevelConfig,
  loadPersistedStats,
} from '../src/engine/TowerSimulation';

function stepMs(sim: TowerSimulation, ms: number): void {
  const frames = Math.ceil((ms / 1000) * 60);
  for (let i = 0; i < frames; i++) sim.step(1 / 60);
}

describe('Tower Master 3D Simulation', () => {
  it('initializes showcase start state and alternates X/Z movement cleanly with smooth reversal', () => {
    const sim = new TowerSimulation({ bestScore: 0 });
    expect(sim.status).toBe('start');
    expect(sim.blocks).toHaveLength(1);
    expect(sim.blocks[0].w).toBe(INITIAL_BLOCK_SIZE);

    sim.startNewGame();
    expect(sim.status).toBe('playing');
    expect(sim.activeBlock).not.toBeNull();
    expect(sim.activeBlock!.axis).toBe('x');
    expect(sim.activeBlock!.floor).toBe(1);

    const startX = sim.activeBlock!.x;
    for (let i = 0; i < 45; i++) sim.step(1 / 60);
    expect(sim.activeBlock!.x).not.toBe(startX);

    // Track sweep reversal cleanly without teleporting
    let prevX = sim.activeBlock!.x;
    let maxStep = 0;
    for (let i = 0; i < 180; i++) {
      sim.step(1 / 60);
      maxStep = Math.max(maxStep, Math.abs(sim.activeBlock!.x - prevX));
      prevX = sim.activeBlock!.x;
    }
    expect(maxStep).toBeLessThan(0.25);
  });

  it('detects perfect alignment, scales combo bonus, and recovers block width on 5x streak', () => {
    const sim = new TowerSimulation({ bestScore: 0 });
    sim.startNewGame();

    // Force slight trim on Floor 1 so block is narrower than 3.2
    sim.activeBlock!.x = 0.6; // overlap 2.6, center 0.3
    const cutRes = sim.dropActiveBlock();
    expect(cutRes).not.toBeNull();
    expect(cutRes!.grade).toBe('good');
    expect(cutRes!.placedBlock!.w).toBeCloseTo(2.6, 4);
    expect(cutRes!.placedBlock!.x).toBeCloseTo(0.3, 4);
    expect(cutRes!.debris).not.toBeNull();
    expect(cutRes!.debris!.w).toBeCloseTo(0.6, 4);
    expect(sim.debris).toHaveLength(1);

    // Advance past anti-double-drop cooldown and chain 5 perfect drops
    for (let p = 0; p < 5; p++) {
      stepMs(sim, 120);
      const top = sim.blocks[sim.blocks.length - 1];
      const ab = sim.activeBlock!;
      if (ab.axis === 'x') ab.x = top.x + 0.02;
      else ab.z = top.z - 0.02;

      const res = sim.dropActiveBlock();
      expect(res).not.toBeNull();
      expect(res!.grade).toBe('perfect');
      expect(res!.combo).toBe(p + 1);
      if (p === 4) {
        expect(res!.expandedWidth).toBe(true);
        expect(res!.placedBlock!.w).toBeGreaterThan(2.6);
      }
    }
    expect(sim.bestCombo).toBe(5);
  });

  it('computes accurate partial overlap slicing, falling overhang debris, and complete miss gameover', () => {
    const sim = new TowerSimulation({ bestScore: 0 });
    sim.startNewGame();

    // Floor 1 moves along X: place slightly left -> overhang sticks out left (-X)
    sim.activeBlock!.x = -0.8; // cur [-2.4, 0.8], prev [-1.6, 1.6] -> overlap [-1.6, 0.8] width 2.4 center -0.4
    const r1 = sim.dropActiveBlock()!;
    expect(r1.placedBlock!.w).toBeCloseTo(2.4, 4);
    expect(r1.placedBlock!.x).toBeCloseTo(-0.4, 4);
    expect(r1.debris!.w).toBeCloseTo(0.8, 4);
    expect(r1.debris!.x).toBeCloseTo(-2.0, 4);
    expect(r1.debris!.vx).toBeLessThan(0);

    // Floor 2 moves along Z: place far away -> complete miss
    stepMs(sim, 120);
    sim.activeBlock!.z = 4.2;
    const miss = sim.dropActiveBlock()!;
    expect(miss.grade).toBe('miss');
    expect(sim.status).toBe('gameover');
    expect(sim.activeBlock).toBeNull();
    expect(sim.bestScore).toBeGreaterThan(0);

    // Verify debris tumbles under gravity after miss
    const y0 = miss.debris!.y;
    stepMs(sim, 250);
    expect(sim.debris[0].y).toBeLessThan(y0);
  });

  it('freezes movement and debris on pause, prevents double drops, and preserves bestScore on restart', () => {
    const sim = new TowerSimulation({ bestScore: 0 });
    sim.startNewGame();

    // Anti-double-drop check on same frame
    sim.activeBlock!.x = 0.01;
    expect(sim.dropActiveBlock()).not.toBeNull();
    expect(sim.dropActiveBlock()).toBeNull();

    // Cut floor 2 to spawn debris, then pause immediately
    stepMs(sim, 120);
    sim.activeBlock!.z = 0.7;
    sim.dropActiveBlock();
    const activePosBeforePause = sim.activeBlock!.x;
    const debrisYBeforePause = sim.debris[0].y;
    const scoreBeforePause = sim.score;

    expect(sim.pause()).toBe(true);
    for (let i = 0; i < 30; i++) sim.step(1 / 60);
    expect(sim.activeBlock!.x).toBe(activePosBeforePause);
    expect(sim.debris[0].y).toBe(debrisYBeforePause);
    expect(sim.dropActiveBlock()).toBeNull();
    expect(sim.score).toBe(scoreBeforePause);

    expect(sim.resume()).toBe(true);
    sim.step(0.1);
    expect(sim.activeBlock!.x).not.toBe(activePosBeforePause);

    const best = sim.bestScore;
    sim.startNewGame();
    expect(sim.score).toBe(0);
    expect(sim.bestScore).toBe(best);
  });

  it('advances difficulty levels every 5 floors and doubles bonus floor perfect points', () => {
    expect(getLevelConfig(2).baseSpeed).toBeGreaterThan(getLevelConfig(1).baseSpeed);
    expect(getLevelConfig(5).baseSpeed).toBeGreaterThan(getLevelConfig(3).baseSpeed);

    const sim = new TowerSimulation({ bestScore: 0 });
    sim.startNewGame();

    let sawLevel2 = false;
    let sawBonusDouble = false;
    for (let i = 0; i < BLOCKS_PER_LEVEL * 2; i++) {
      stepMs(sim, 120);
      const top = sim.blocks[sim.blocks.length - 1];
      const ab = sim.activeBlock!;
      if (ab.axis === 'x') ab.x = top.x;
      else ab.z = top.z;
      const res = sim.dropActiveBlock()!;
      if (res.levelUpTo === 2) sawLevel2 = true;
      if (ab.isBonusFloor) {
        sawBonusDouble = res.pointsAwarded > 100;
      }
      expect(res.placedBlock!.y).toBeCloseTo((i + 1) * BLOCK_HEIGHT + BLOCK_HEIGHT * 0.5, 4);
    }
    expect(sawLevel2).toBe(true);
    expect(sawBonusDouble).toBe(true);
    expect(sim.level).toBe(3);

    // Safe stats loader when window/localStorage unavailable
    expect(loadPersistedStats().bestScore).toBe(0);
  });
});
