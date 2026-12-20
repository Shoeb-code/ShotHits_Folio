import { describe, expect, it } from 'vitest';
import {
  BALANCE_LEVELS,
  BALANCE_WORLDS,
  getBalanceLevelsByWorld,
} from '../src/config/levels.js';
import { CheckpointManager } from '../src/managers/CheckpointManager.js';
import { CollectibleManager } from '../src/managers/CollectibleManager.js';
import { ProgressManager } from '../src/managers/ProgressManager.js';
import { FIXED_DT, PhysicsManager } from '../src/physics/PhysicsManager.js';

describe('Robot Balance 3D — Physics, Balance, 30 Levels & Progression', () => {
  it('defines 6 worlds and 30 unique playable levels (5 per world) with checkpoints and finishes', () => {
    expect(BALANCE_WORLDS.length).toBe(6);
    expect(BALANCE_LEVELS.length).toBe(30);
    expect(new Set(BALANCE_LEVELS.map((l) => l.name)).size).toBe(30);

    for (const w of BALANCE_WORLDS) {
      const lvls = getBalanceLevelsByWorld(w.id);
      expect(lvls.length).toBe(5);
      for (const lvl of lvls) {
        expect(lvl.platforms.length).toBeGreaterThanOrEqual(4);
        expect(lvl.platforms.some((p) => p.isFinish)).toBe(true);
        expect(lvl.platforms.some((p) => p.isCheckpoint)).toBe(true);
      }
    }
    expect(BALANCE_LEVELS[29].name).toBe('Ultimate Balance');
  });

  it('simulates gravity, walking, jumping, landing, and falling stably without jitter', () => {
    const lvl1 = BALANCE_LEVELS[0];
    const phys = new PhysicsManager(lvl1);

    // Drop onto start pad and verify stable ground contact with zero vertical drift
    for (let i = 0; i < 60; i++) {
      phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
    }
    expect(phys.state.grounded).toBe(true);
    expect(phys.state.y).toBeCloseTo(0.4, 2);

    // Walk forward (+Z) and left/right (X)
    for (let i = 0; i < 45; i++) {
      phys.stepFixed(FIXED_DT, { moveX: 0.5, moveZ: 1, balanceInput: 0, jumpRequested: false });
    }
    expect(phys.state.z).toBeGreaterThan(1.0);
    expect(phys.state.x).toBeGreaterThan(0.2);

    // Jump & verify airborne -> land back down cleanly
    const jumpEv = phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: true });
    expect(jumpEv.jumped).toBe(true);
    expect(phys.state.grounded).toBe(false);

    let landedBack = false;
    for (let i = 0; i < 140; i++) {
      const ev = phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
      if (ev.landed) landedBack = true;
    }
    expect(landedBack).toBe(true);
    expect(phys.state.grounded).toBe(true);

    // Walk off the side into empty space and verify falling detection
    for (let i = 0; i < 240; i++) {
      const ev = phys.stepFixed(FIXED_DT, { moveX: 1, moveZ: 0, balanceInput: 0, jumpRequested: false });
      if (ev.fellOutOfBounds) {
        expect(ev.fellOutOfBounds).toBe(true);
        return;
      }
    }
    throw new Error('Expected robot to fall out of bounds when walking off platform');
  });

  it('transfers moving & rotating platform motion and applies ice low friction', () => {
    // Level 4 has Moving Bridge
    const lvl4 = BALANCE_LEVELS[3];
    const physMov = new PhysicsManager(lvl4);
    const bridge = physMov.platforms.find((p) => p.spec.id === 'm1')!;
    physMov.respawnAt(bridge.x, bridge.y + bridge.spec.size.y * 0.5 + 0.05, bridge.z);
    for (let i = 0; i < 40; i++) {
      physMov.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
    }
    expect(physMov.state.grounded).toBe(true);
    // Robot moves with the moving bridge along X
    expect(Math.abs(physMov.state.x - bridge.x)).toBeLessThan(0.2);

    // Level 21 has low-friction ice
    const lvl21 = BALANCE_LEVELS[20];
    const physIce = new PhysicsManager(lvl21);
    const icePlat = physIce.platforms.find((p) => p.spec.kind === 'ice')!;
    physIce.respawnAt(icePlat.x, icePlat.y + icePlat.spec.size.y * 0.5 + 0.05, icePlat.z);
    for (let i = 0; i < 30; i++) {
      physIce.stepFixed(FIXED_DT, { moveX: 0, moveZ: 1, balanceInput: 0, jumpRequested: false });
    }
    expect(physIce.state.surfaceFriction).toBeLessThan(0.25);
  });

  it('applies Q/E balance correction, saves checkpoints & crystals, and unlocks levels sequentially', () => {
    const lvl1 = BALANCE_LEVELS[0];
    const phys = new PhysicsManager(lvl1);
    const resRight = phys.stepFixed(FIXED_DT * 10, { moveX: 0, moveZ: 0, balanceInput: 1, jumpRequested: false });
    expect(resRight.telemetry.rollAngle).toBeGreaterThan(0);

    const cp = new CheckpointManager(lvl1);
    expect(cp.tryActivate('cp-1', { x: 0, y: 0, z: 15.5 })).toBe(true);
    expect(cp.getActiveIndex()).toBe(1);
    expect(cp.getRespawnPosition().z).toBe(15.5);

    const col = new CollectibleManager();
    col.load(lvl1.crystals);
    const first = lvl1.crystals[0];
    expect(col.checkPickup(first.position.x, first.position.y - 0.85, first.position.z)).not.toBeNull();
    expect(col.getCollectedCount()).toBe(1);

    const prog = new ProgressManager();
    expect(prog.isLevelUnlocked(1)).toBe(true);
    expect(prog.isLevelUnlocked(2)).toBe(false);
    const comp = prog.recordLevelCompletion({
      level: lvl1,
      elapsedSec: 18,
      avgStabilityPct: 92,
      falls: 0,
      crystalsCollected: lvl1.crystals.length,
      totalCrystals: lvl1.crystals.length,
    });
    expect(comp.starsEarned).toBe(3);
    expect(comp.unlockedNextLevel?.id).toBe(2);
    expect(prog.isLevelUnlocked(2)).toBe(true);
  });

  it('reacts to off-center robot weight on tilting platforms and triggers collapsing platform drop + recovery', () => {
    // Level 7 has tilting platform t1
    const lvl7 = BALANCE_LEVELS[6];
    const physTilt = new PhysicsManager(lvl7);
    const tiltPlat = physTilt.platforms.find((p) => p.spec.kind === 'tilting')!;
    physTilt.respawnAt(tiltPlat.x + 0.85, tiltPlat.y + tiltPlat.spec.size.y * 0.5 + 0.05, tiltPlat.z);
    for (let i = 0; i < 45; i++) {
      physTilt.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
    }
    expect(tiltPlat.weightRollRad).toBeGreaterThan(0.02);

    // Level 18 has collapsing platform fp1
    const lvl18 = BALANCE_LEVELS[17];
    const physCol = new PhysicsManager(lvl18);
    const colPlat = physCol.platforms.find((p) => p.spec.kind === 'collapsing')!;
    physCol.respawnAt(colPlat.x, colPlat.y + colPlat.spec.size.y * 0.5 + 0.05, colPlat.z);
    for (let i = 0; i < 180; i++) {
      physCol.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
    }
    expect(colPlat.collapsed).toBe(true);
    expect(colPlat.collapseFallOffset).toBeGreaterThan(0);

    // Respawn restores collapsing platform
    physCol.respawnAt(0, 0.5, 0);
    expect(colPlat.collapsed).toBe(false);
    expect(colPlat.collapseFallOffset).toBe(0);
  });

  it('keeps robot upright for 30s idle, during turns/sudden stops, and on narrow extreme beams', () => {
    // Even on Level 30 (instabilityFactor = 1.68), robot must remain upright at 0 rad!
    const lvl30 = BALANCE_LEVELS[29];
    const phys = new PhysicsManager(lvl30);

    // 1-2: Spawn and remain idle for 30 full seconds (3600 fixed 120Hz steps)
    for (let i = 0; i < 3600; i++) {
      phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
    }
    const diagIdle = phys.getDiagnostics();
    expect(diagIdle.grounded).toBe(true);
    expect(diagIdle.leftFootContact).toBe(true);
    expect(diagIdle.rightFootContact).toBe(true);
    expect(diagIdle.physicalState).toBe('GROUNDED_STABLE');
    expect(Math.abs(diagIdle.roll)).toBeLessThan(0.02);

    // Zero-wind Level 1 has exact 0 rad idle roll over 30s
    const phys1 = new PhysicsManager(BALANCE_LEVELS[0]);
    for (let i = 0; i < 3600; i++) {
      phys1.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
    }
    expect(Math.abs(phys1.getDiagnostics().roll)).toBeLessThan(0.001);

    // 3-7: Walk forward, backward, left/right, then stop suddenly
    for (let i = 0; i < 30; i++) {
      phys.stepFixed(FIXED_DT, { moveX: 0.6, moveZ: 1, balanceInput: 0, jumpRequested: false });
    }
    for (let i = 0; i < 30; i++) {
      phys.stepFixed(FIXED_DT, { moveX: -0.6, moveZ: -0.8, balanceInput: 0, jumpRequested: false });
    }
    // Sudden stop -> settle
    for (let i = 0; i < 180; i++) {
      phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
    }
    const diagSettled = phys.getDiagnostics();
    expect(diagSettled.physicalState).toBe('GROUNDED_STABLE');
    expect(Math.abs(diagSettled.roll)).toBeLessThan(0.02);

    // 8: Stand centered on narrow 1.05m beam (ub1) on Level 30 without falling sideways
    const narrowBeam = phys.platforms.find((p) => p.spec.id === 'ub1')!;
    phys.respawnAt(narrowBeam.x, narrowBeam.y + narrowBeam.spec.size.y * 0.5 + 0.05, narrowBeam.z);
    for (let i = 0; i < 240; i++) {
      phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
    }
    const diagBeam = phys.getDiagnostics();
    expect(diagBeam.grounded).toBe(true);
    expect(diagBeam.physicalState).not.toBe('FALLING');
    expect(Math.abs(diagBeam.roll)).toBeLessThan(0.15);
  });
});
