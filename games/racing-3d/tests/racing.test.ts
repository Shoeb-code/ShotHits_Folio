import { describe, expect, it } from 'vitest';
import { OpponentAIController } from '../src/ai/OpponentAI.js';
import {
  CollisionResponseSystem,
  ObstacleManager,
} from '../src/collision/CollisionSystem.js';
import {
  computeTrackBounds,
  validateRaceTrack,
} from '../src/validation/TrackValidator.js';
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
    physics.reset(samples[0].x + level1.roadWidth * 0.5 + 2.0, samples[0].y, samples[0].z, Math.PI / 2);

    let sawBarrierHit = false;
    for (let i = 0; i < 25; i++) {
      const stepRes = physics.step(
        1 / 60,
        { throttle: 1, brake: 0, steer: 0, handbrake: false },
        samples,
        level1.roadWidth
      );
      if (stepRes.collision.type === 'barrier') sawBarrierHit = true;
    }
    expect(sawBarrierHit).toBe(true);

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

  it('spawns player centered along collinear start straights and prevents driving onto grass', () => {
    for (const lvl of RACE_LEVELS) {
      const { samples: lvlSamples } = buildClosedSplineSamples(lvl.waypoints, 18);
      // Spawn point must face dead-straight down +Z along centerline
      expect(Math.abs(lvlSamples[0].tx)).toBeLessThan(0.01);
      expect(lvlSamples[0].tz).toBeGreaterThan(0.99);
    }

    const { samples: r1Samples } = buildClosedSplineSamples(level1.waypoints, 18);
    const physics = new VehiclePhysics(computeVehicleStats({ engine: 0, handling: 0, brakes: 0 }));
    physics.reset(r1Samples[0].x, r1Samples[0].y, r1Samples[0].z, Math.atan2(r1Samples[0].tx, r1Samples[0].tz));

    // Accelerate straight without any steering for 2 seconds -> must remain dead-center on asphalt
    for (let i = 0; i < 120; i++) {
      physics.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false }, r1Samples, level1);
    }
    const straightSnap = physics.getSnapshot();
    const straightProj = projectOntoTrackSpline(r1Samples, straightSnap.x, straightSnap.z);
    expect(Math.abs(straightProj.lateralOffset)).toBeLessThan(0.25);
    expect(straightSnap.isOffTrack).toBe(false);

    // Hard steer right continuously into the outer zone -> outer steel barrier clamps cleanly at halfRoad + 4.65
    for (let i = 0; i < 120; i++) {
      physics.step(1 / 60, { throttle: 1, brake: 0, steer: 1, handbrake: false }, r1Samples, level1);
    }
    const clampedSnap = physics.getSnapshot();
    const edgeProj = projectOntoTrackSpline(r1Samples, clampedSnap.x, clampedSnap.z);
    expect(Math.abs(edgeProj.lateralOffset)).toBeLessThanOrEqual(level1.roadWidth * 0.5 + 4.75);
  });

  it('supports smooth 5-zone curb/shoulder/grass driving without trapping and calibrates true 200+ km/h SI speed', () => {
    const { samples: r1Samples } = buildClosedSplineSamples(level1.waypoints, 18);
    const halfRoad = level1.roadWidth * 0.5;
    const stats = computeVehicleStats({ engine: 0, handling: 0, brakes: 0 }, 'street-racer');
    const physics = new VehiclePhysics(stats);

    // Drive straight along the curb (halfRoad + 0.65m) -> must glide smoothly without stopping!
    physics.reset(r1Samples[0].x + halfRoad + 0.65, r1Samples[0].y, r1Samples[0].z, 0);
    for (let i = 0; i < 60; i++) {
      physics.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false }, r1Samples, level1);
    }
    const curbSnap = physics.getSnapshot();
    expect(curbSnap.surface).toBe('curb');
    expect(curbSnap.speedKmh).toBeGreaterThan(85);
    expect(curbSnap.isOffTrack).toBe(false);

    // Steer back left from grass verge (halfRoad + 3.8m) onto asphalt smoothly
    physics.reset(r1Samples[0].x + halfRoad + 3.8, r1Samples[0].y, r1Samples[0].z, 0);
    for (let i = 0; i < 65; i++) {
      physics.step(1 / 60, { throttle: 1, brake: 0, steer: -0.7, handbrake: false }, r1Samples, level1);
    }
    const recoveredSnap = physics.getSnapshot();
    const recProj = projectOntoTrackSpline(r1Samples, recoveredSnap.x, recoveredSnap.z);
    expect(Math.abs(recProj.lateralOffset)).toBeLessThan(halfRoad);
    expect(recoveredSnap.surface).toBe('asphalt');

    // Exact SI speedometer calibration: 1 world unit = 1 meter -> m/s * 3.6 = km/h
    physics.reset(r1Samples[0].x, r1Samples[0].y, r1Samples[0].z, 0);
    for (let i = 0; i < 200; i++) {
      physics.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false }, r1Samples, level1);
    }
    const fastSnap = physics.getSnapshot();
    expect(fastSnap.speedKmh).toBe(Math.round(Math.abs(fastSnap.forwardSpeed) * 3.6));
    expect(fastSnap.speedKmh).toBeGreaterThanOrEqual(195);

    // All 5 career stages use distinct themed environments
    const themes = new Set(RACE_LEVELS.map((l) => l.environment));
    expect(themes.size).toBe(5);
  });

  it('passes full pre-race TrackValidator checks on all 5 circuits with zero terrain/hill overlap', () => {
    for (const lvl of RACE_LEVELS) {
      const { samples: s } = buildClosedSplineSamples(lvl.waypoints, 18);
      const bounds = computeTrackBounds(s);
      expect(bounds.minY).toBeGreaterThanOrEqual(0);

      // Simulate exact hill & mountain peak placement formula used by TrackManager
      const placedProps = [];
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2;
        const scaleXZ = 1.6 + (i % 3) * 0.3;
        const radiusXZ = 48 * scaleXZ;
        const dist = bounds.maxR + radiusXZ + 115 + (i % 3) * 45;
        placedProps.push({
          name: `hill-${i}`,
          kind: 'hill' as const,
          x: bounds.cx + Math.cos(ang) * dist,
          y: 0,
          z: bounds.cz + Math.sin(ang) * dist,
          radiusXZ,
        });
      }
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2 + 0.14;
        const scaleXZ = 1.5 + (i % 3) * 0.35;
        const radiusXZ = 64 * scaleXZ;
        const dist = bounds.maxR + radiusXZ + 280 + (i % 3) * 65;
        placedProps.push({
          name: `peak-${i}`,
          kind: 'peak' as const,
          x: bounds.cx + Math.cos(ang) * dist,
          y: 0,
          z: bounds.cz + Math.sin(ang) * dist,
          radiusXZ,
        });
      }

      const result = validateRaceTrack(lvl, s, placedProps, -0.6);
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    }
  });

  it('exchanges physical momentum in car-to-car collisions and updates dynamic obstacles', () => {
    const colSys = new CollisionResponseSystem();
    const ai = new OpponentAIController();
    const { samples: lvl5Samples } = buildClosedSplineSamples(level5.waypoints, 18);
    const obsMgr = new ObstacleManager(level5, lvl5Samples);

    expect(obsMgr.bodies.some((b) => b.kind === 'rock')).toBe(true);
    expect(obsMgr.bodies.some((b) => b.kind === 'bot')).toBe(true);
    expect(obsMgr.bodies.some((b) => b.kind === 'moving_barrier')).toBe(true);

    const bot = obsMgr.bodies.find((b) => b.kind === 'bot')!;
    const botInitX = bot.x;
    obsMgr.update(1.2);
    expect(bot.x).not.toBeCloseTo(botInitX, 2);

    // Rear-end collision between fast player and slower AI car ahead
    const racers = ai.spawnOpponents(2, 'hard', lvl5Samples);
    const leadAi = racers[0];
    const physics = new VehiclePhysics(computeVehicleStats({ engine: 2, handling: 2, brakes: 2 }, 'supercar'));
    physics.reset(leadAi.x, leadAi.y, leadAi.z - 2.3, leadAi.heading);

    // Build high player forward speed into rear bumper of lead AI car
    let sawCarCollision = false;
    for (let i = 0; i < 40; i++) {
      const res = physics.step(
        1 / 60,
        { throttle: 1, brake: 0, steer: 0, handbrake: false },
        lvl5Samples,
        level5,
        obsMgr.bodies,
        ai.getCarBodies(),
        colSys
      );
      if (res.collision.type === 'opponent' && res.opponentImpulses.length > 0) {
        sawCarCollision = true;
        for (const imp of res.opponentImpulses) {
          ai.applyImpulseToRacer(imp.id, imp.sepX, imp.sepZ, imp.impulseX, imp.impulseZ, imp.yawKick);
        }
      }
      ai.step(1 / 60, lvl5Samples, level5.laps, i * 16.6, res.snapshot.x, res.snapshot.z, 52, level5.roadWidth, obsMgr.bodies, colSys);
    }

    expect(sawCarCollision).toBe(true);
    expect(leadAi.speed).toBeGreaterThan(2);

    // Hard AI reaches strong competitive pace smoothly
    for (let i = 0; i < 180; i++) {
      ai.step(1 / 60, lvl5Samples, level5.laps, (40 + i) * 16.6, 0, 0, 52, level5.roadWidth, obsMgr.bodies, colSys);
    }
    expect(racers[0].speed).toBeGreaterThan(34);
  });
});
