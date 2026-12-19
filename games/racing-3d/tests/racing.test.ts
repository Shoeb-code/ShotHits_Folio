import { describe, expect, it } from 'vitest';
import { OpponentAIController } from '../src/ai/OpponentAI.js';
import {
  CAR_MODELS,
  RACE_LEVELS,
  buildClosedSplineSamples,
  computeVehicleStats,
  projectOntoTrackSpline,
} from '../src/levels/levelConfig.js';
import { VehiclePhysics } from '../src/physics/VehiclePhysics.js';
import { ProgressionManager } from '../src/progression/ProgressionManager.js';

describe('Apex Circuit 3D Core Simulation & Progression', () => {
  const level1 = RACE_LEVELS[0];
  const level5 = RACE_LEVELS[4];
  const { samples } = buildClosedSplineSamples(level1.waypoints, 14);
  const { samples: mountainSamples } = buildClosedSplineSamples(level5.waypoints, 14);

  it('accelerates progressively, climbs gears/RPM, and brakes smoothly', () => {
    const stats = computeVehicleStats({ engine: 0, handling: 0, brakes: 0 });
    const physics = new VehiclePhysics(stats);
    physics.reset(samples[0].x, samples[0].y, samples[0].z, 0);

    for (let i = 0; i < 180; i++) {
      physics.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false }, samples, level1.roadWidth);
    }
    const fastSnap = physics.getSnapshot();
    expect(fastSnap.speedKmh).toBeGreaterThan(100);
    expect(fastSnap.gear).toBeGreaterThan(2);
    expect(fastSnap.rpm).toBeGreaterThan(2000);

    for (let i = 0; i < 90; i++) {
      physics.step(1 / 60, { throttle: 0, brake: 1, steer: 0, handbrake: false }, samples, level1.roadWidth);
    }
    const slowedSnap = physics.getSnapshot();
    expect(slowedSnap.speedKmh).toBeLessThan(fastSnap.speedKmh * 0.65);
  });

  it('applies speed-dependent steering and returns steering cleanly to center', () => {
    const stats = computeVehicleStats({ engine: 1, handling: 1, brakes: 1 });
    const physics = new VehiclePhysics(stats);
    physics.reset(samples[0].x, samples[0].y, samples[0].z, 0);

    for (let i = 0; i < 60; i++) {
      physics.step(1 / 60, { throttle: 1, brake: 0, steer: 1, handbrake: false }, samples, level1.roadWidth);
    }
    const turned = physics.getSnapshot();
    expect(turned.steerAngle).toBeGreaterThan(0.3);
    expect(turned.heading).toBeGreaterThan(0.2);

    for (let i = 0; i < 30; i++) {
      physics.step(1 / 60, { throttle: 0.5, brake: 0, steer: 0, handbrake: false }, samples, level1.roadWidth);
    }
    const centered = physics.getSnapshot();
    expect(Math.abs(centered.steerAngle)).toBeLessThan(0.08);
  });

  it('supports controlled drifting with rear-wheel slip and drift score', () => {
    const stats = computeVehicleStats({ engine: 2, handling: 2, brakes: 2 });
    const physics = new VehiclePhysics(stats);
    physics.reset(samples[0].x, samples[0].y, samples[0].z, 0);

    for (let i = 0; i < 120; i++) {
      physics.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false }, samples, level1.roadWidth);
    }

    let driftPoints = 0;
    let sawDrifting = false;
    for (let i = 0; i < 45; i++) {
      const res = physics.step(
        1 / 60,
        { throttle: 0.7, brake: 0, steer: 1, handbrake: true },
        samples,
        level1.roadWidth
      );
      if (res.snapshot.isDrifting) sawDrifting = true;
      driftPoints += res.driftScoreDelta;
    }

    expect(sawDrifting).toBe(true);
    expect(driftPoints).toBeGreaterThan(0);
  });

  it('tracks elevated terrain height smoothly via gravity and suspension without floating', () => {
    const stats = computeVehicleStats({ engine: 1, handling: 1, brakes: 1 });
    const physics = new VehiclePhysics(stats);
    const elevated = mountainSamples[Math.floor(mountainSamples.length * 0.25)];
    physics.reset(elevated.x, elevated.y + 1.5, elevated.z, Math.atan2(elevated.tx, elevated.tz));

    for (let i = 0; i < 60; i++) {
      physics.step(1 / 60, { throttle: 0.6, brake: 0, steer: 0, handbrake: false }, mountainSamples, level5.roadWidth);
    }
    const snap = physics.getSnapshot();
    expect(snap.grounded).toBe(true);
    expect(snap.y).toBeGreaterThan(2);
  });

  it('clamps barrier/obstacle collisions and recovers cleanly onto the track spline', () => {
    const stats = computeVehicleStats({ engine: 0, handling: 0, brakes: 0 });
    const physics = new VehiclePhysics(stats);
    physics.reset(samples[0].x + 25, samples[0].y, samples[0].z, Math.PI / 2);

    const stepRes = physics.step(
      1 / 60,
      { throttle: 1, brake: 0, steer: 0, handbrake: false },
      samples,
      level1.roadWidth
    );
    expect(stepRes.collision.type).toBe('barrier');

    physics.recoverToTrack(samples);
    const recovered = physics.getSnapshot();
    const proj = projectOntoTrackSpline(samples, recovered.x, recovered.z);
    expect(Math.abs(proj.lateralOffset)).toBeLessThan(0.25);
  });

  it('navigates AI opponents smoothly around spline corners and computes race position', () => {
    const ai = new OpponentAIController();
    const racers = ai.spawnOpponents(3, 'normal', samples);
    expect(racers.length).toBe(3);

    for (let i = 0; i < 180; i++) {
      ai.step(1 / 60, samples, 2, i * 16.6, samples[0].x, samples[0].z, 46);
    }
    expect(racers[0].speed).toBeGreaterThan(15);
    expect(racers[0].splineIndex).toBeGreaterThan(0);

    const rank = ai.computePlayerRank(1, 0, samples.length);
    expect(rank).toBe(4);
  });

  it('unlocks levels, awards 1-3 stars from objectives, and scales vehicle stats with upgrades', () => {
    const prog = new ProgressionManager();
    expect(prog.isLevelUnlocked('level-1-rookie')).toBe(true);
    expect(prog.isLevelUnlocked('level-2-speed')).toBe(false);

    const summary = prog.evaluateAndRecordRace({
      level: level1,
      mode: 'career',
      elapsedMs: 51000,
      driftScore: 300,
      collisions: 0,
      position: 1,
    });

    expect(summary.starsEarned).toBe(3);
    expect(summary.xpAwarded).toBeGreaterThan(150);
    expect(prog.isLevelUnlocked('level-2-speed')).toBe(true);
    expect(prog.getState().unlockedSkinIds).toContain('glacier-silver');

    // Level 1 upgrade unlocked at XP >= 250 (simulate second race)
    prog.evaluateAndRecordRace({
      level: RACE_LEVELS[1],
      mode: 'career',
      elapsedMs: 85000,
      driftScore: 400,
      collisions: 0,
      position: 1,
    });
    expect(prog.getMaxUpgradeTier()).toBeGreaterThanOrEqual(1);
    expect(prog.setUpgradeLevel('engine', 1)).toBe(true);
    const boosted = computeVehicleStats(prog.getState().upgrades);
    const base = computeVehicleStats({ engine: 0, handling: 0, brakes: 0 });
    expect(boosted.maxForwardSpeed).toBeGreaterThan(base.maxForwardSpeed);
  });

  it('interpolates vehicle physics snapshots cleanly between fixed ticks and projects continuous spline heights', () => {
    const stats = computeVehicleStats({ engine: 0, handling: 0, brakes: 0 }, 'street-racer');
    const physics = new VehiclePhysics(stats);
    physics.reset(samples[0].x, samples[0].y, samples[0].z, 0);

    for (let i = 0; i < 60; i++) {
      physics.step(1 / 60, { throttle: 1, brake: 0, steer: 0.15, handbrake: false }, samples, level1.roadWidth);
    }
    const prev = physics.getInterpolatedSnapshot(0);
    const mid = physics.getInterpolatedSnapshot(0.5);
    const curr = physics.getInterpolatedSnapshot(1);

    expect(mid.z).toBeCloseTo((prev.z + curr.z) * 0.5, 4);
    expect(mid.x).toBeCloseTo((prev.x + curr.x) * 0.5, 4);

    // Verify continuous spline projection between consecutive mountain samples has zero step discontinuity
    const idx = Math.floor(mountainSamples.length * 0.25);
    const sA = mountainSamples[idx];
    const sB = mountainSamples[(idx + 1) % mountainSamples.length];
    const projMid = projectOntoTrackSpline(mountainSamples, (sA.x + sB.x) * 0.5, (sA.z + sB.z) * 0.5);
    expect(projMid.y).toBeCloseTo((sA.y + sB.y) * 0.5, 1);
  });

  it('calibrates every career stage for 4+ minute Grand Prix duration and refuses unlock when failing race objective', () => {
    for (const lvl of RACE_LEVELS) {
      expect(lvl.targetTimeMs).toBeGreaterThanOrEqual(240000);
      expect(lvl.laps).toBeGreaterThanOrEqual(4);
    }

    const prog = new ProgressionManager();
    const failSummary = prog.evaluateAndRecordRace({
      level: level1,
      mode: 'career',
      elapsedMs: 320000,
      driftScore: 100,
      collisions: 2,
      position: 4, // fails requiredPosition (3)
    });

    expect(failSummary.won).toBe(false);
    expect(failSummary.starsEarned).toBe(0);
    expect(failSummary.xpAwarded).toBe(0);
    expect(prog.isLevelUnlocked('level-2-speed')).toBe(false);
  });

  it('supports distinct 3D car classes with unique speed profiles and unlocks', () => {
    expect(CAR_MODELS.length).toBe(3);
    const prog = new ProgressionManager();
    expect(prog.setSelectedCar('supercar')).toBe(false); // locked initially

    prog.evaluateAndRecordRace({
      level: level1,
      mode: 'career',
      elapsedMs: 250000,
      driftScore: 300,
      collisions: 0,
      position: 1,
    });

    expect(prog.setSelectedCar('supercar')).toBe(true);
    const streetStats = computeVehicleStats({ engine: 0, handling: 0, brakes: 0 }, 'street-racer');
    const superStats = computeVehicleStats({ engine: 0, handling: 0, brakes: 0 }, 'supercar');
    expect(superStats.maxForwardSpeed).toBeGreaterThan(streetStats.maxForwardSpeed);
  });
});
