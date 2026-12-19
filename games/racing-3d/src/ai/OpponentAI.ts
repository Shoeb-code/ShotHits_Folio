import {
  CollisionResponseSystem,
  TrackBoundaryManager,
  type CarBodyState,
  type DynamicObstacleBody,
} from '../collision/CollisionSystem.js';
import { projectOntoTrackSpline } from '../levels/levelConfig.js';
import type { AIDifficulty, SplineSample } from '../types.js';

export interface OpponentRacer {
  id: string;
  name: string;
  colorHex: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  speed: number;
  mass: number;
  steerAngle: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  prevHeading: number;
  prevRollRad: number;
  prevWheelSpinRad: number;
  laneOffset: number;
  targetLaneOffset: number;
  splineIndex: number;
  continuousProgress: number;
  lap: number;
  finished: boolean;
  finishTimeMs?: number;
  basePaceFactor: number;
  accelPower: number;
  brakingPower: number;
  cornerConfidence: number;
  overtakeAggression: number;
  rollRad: number;
  wheelSpinRad: number;
  recoveryCooldown: number;
}

const OPPONENT_PROFILES = [
  { name: 'V. Sato', colorHex: '#38BDF8', mass: 1.12 },
  { name: 'E. Mercer', colorHex: '#E2E8F0', mass: 1.16 },
  { name: 'K. Thorne', colorHex: '#0369A1', mass: 1.2 },
  { name: 'M. Lindqvist', colorHex: '#94A3B8', mass: 1.1 },
  { name: 'R. Alvarez', colorHex: '#7DD3FC', mass: 1.14 },
];

export class OpponentAIController {
  public racers: OpponentRacer[] = [];

  public spawnOpponents(
    count: number,
    difficulty: AIDifficulty,
    samples: SplineSample[]
  ): OpponentRacer[] {
    this.racers = [];
    if (samples.length === 0 || count <= 0) return this.racers;

    const diffConfig =
      difficulty === 'easy'
        ? { base: 0.93, step: 0.015, accel: 33, brake: 46, corner: 0.72, aggro: 0.6 }
        : difficulty === 'normal'
          ? { base: 0.995, step: 0.013, accel: 38, brake: 52, corner: 0.82, aggro: 0.85 }
          : { base: 1.045, step: 0.012, accel: 42, brake: 58, corner: 0.9, aggro: 1.0 };

    for (let i = 0; i < count; i++) {
      const profile = OPPONENT_PROFILES[i % OPPONENT_PROFILES.length];
      // Spawn staggered right ahead on the clean straight grid
      const startSampleIdx = (2 + i * 2) % samples.length;
      const s = samples[startSampleIdx];
      const laneOffset = i % 2 === 0 ? -3.4 : 3.4;
      const rx = s.tz;
      const rz = -s.tx;
      const heading = Math.atan2(s.tx, s.tz);
      const sx = s.x + rx * laneOffset;
      const sy = s.y + 0.08;
      const sz = s.z + rz * laneOffset;

      this.racers.push({
        id: `ai-${i}`,
        name: profile.name,
        colorHex: profile.colorHex,
        x: sx,
        y: sy,
        z: sz,
        vx: 0,
        vz: 0,
        heading,
        speed: 0,
        mass: profile.mass,
        steerAngle: 0,
        prevX: sx,
        prevY: sy,
        prevZ: sz,
        prevHeading: heading,
        prevRollRad: 0,
        prevWheelSpinRad: 0,
        laneOffset,
        targetLaneOffset: laneOffset,
        splineIndex: startSampleIdx,
        continuousProgress: startSampleIdx,
        lap: 1,
        finished: false,
        basePaceFactor: Math.max(0.84, diffConfig.base - i * diffConfig.step),
        accelPower: diffConfig.accel - i * 0.6,
        brakingPower: diffConfig.brake,
        cornerConfidence: diffConfig.corner,
        overtakeAggression: diffConfig.aggro,
        rollRad: 0,
        wheelSpinRad: 0,
        recoveryCooldown: 0,
      });
    }
    return this.racers;
  }

  public getCarBodies(): CarBodyState[] {
    return this.racers.map((r) => ({
      id: r.id,
      x: r.x,
      z: r.z,
      vx: r.vx,
      vz: r.vz,
      heading: r.heading,
      mass: r.mass,
      radius: 1.35,
      isPlayer: false,
    }));
  }

  public applyImpulseToRacer(
    racerId: string,
    sepX: number,
    sepZ: number,
    impulseX: number,
    impulseZ: number,
    yawKick: number
  ): void {
    const r = this.racers.find((item) => item.id === racerId);
    if (!r) return;
    r.x += sepX;
    r.z += sepZ;
    r.vx += impulseX;
    r.vz += impulseZ;
    r.heading += yawKick;
    const fx = Math.sin(r.heading);
    const fz = Math.cos(r.heading);
    r.speed = Math.max(0, r.vx * fx + r.vz * fz);
  }

  public step(
    dt: number,
    samples: SplineSample[],
    totalLaps: number,
    elapsedMs: number,
    playerX: number,
    playerZ: number,
    maxSpeed = 48,
    roadWidth = 19,
    obstacles: DynamicObstacleBody[] = [],
    collisionSystem?: CollisionResponseSystem
  ): void {
    const n = samples.length;
    if (n === 0) return;

    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    const safeHalfLane = Math.max(3.0, roadWidth * 0.5 - 2.3);
    const boundaryMgr = new TrackBoundaryManager(roadWidth);
    const colSys = collisionSystem ?? new CollisionResponseSystem();
    const pProj = projectOntoTrackSpline(samples, playerX, playerZ);

    for (const r of this.racers) {
      r.prevX = r.x;
      r.prevY = r.y;
      r.prevZ = r.z;
      r.prevHeading = r.heading;
      r.prevRollRad = r.rollRad;
      r.prevWheelSpinRad = r.wheelSpinRad;

      if (r.recoveryCooldown > 0) r.recoveryCooldown -= clampedDt;

      if (r.finished) {
        r.vx *= Math.exp(-1.5 * clampedDt);
        r.vz *= Math.exp(-1.5 * clampedDt);
        r.speed = Math.hypot(r.vx, r.vz);
        r.x += r.vx * clampedDt;
        r.z += r.vz * clampedDt;
        continue;
      }

      const lookAheadIdx = (r.splineIndex + 7) % n;
      const midAheadIdx = (r.splineIndex + 12) % n;
      const farAheadIdx = (r.splineIndex + 20) % n;
      const targetSample = samples[lookAheadIdx];
      const midSample = samples[midAheadIdx];
      const farSample = samples[farAheadIdx];

      // Measure upcoming curvature for realistic braking before hairpins & flat-out speed on straights
      const cornerDot =
        samples[r.splineIndex].tx * farSample.tx + samples[r.splineIndex].tz * farSample.tz;
      const nearDot =
        samples[r.splineIndex].tx * midSample.tx + samples[r.splineIndex].tz * midSample.tz;
      const minDot = Math.min(cornerDot, nearDot);
      const cornerFactor = Math.max(
        r.cornerConfidence * 0.72,
        Math.min(1, (minDot + 0.58) / 1.52)
      );

      // Desired racing lane: overtake slower cars & evade upcoming obstacles
      let desiredLane = r.laneOffset;
      let draftingBonus = 1.0;

      // 1. Check slipstream / overtake opportunity against player
      const distPlayer = Math.hypot(playerX - r.x, playerZ - r.z);
      const deltaPlayer = (pProj.segmentIndex - r.splineIndex + n) % n;
      if (deltaPlayer > 0 && deltaPlayer <= 5 && distPlayer < 22) {
        draftingBonus = 1.045;
        if (Math.abs(pProj.lateralOffset - desiredLane) < 3.6) {
          desiredLane =
            pProj.lateralOffset >= 0
              ? -Math.min(safeHalfLane, 4.2 * r.overtakeAggression)
              : Math.min(safeHalfLane, 4.2 * r.overtakeAggression);
        }
      } else if (deltaPlayer > n - 3 && distPlayer < 12) {
        // Defend inside line smoothly without slamming into player
        desiredLane = Math.max(-safeHalfLane, Math.min(safeHalfLane, desiredLane));
      }

      // 2. Check other AI cars ahead for drafting & clean passing
      for (const other of this.racers) {
        if (other.id === r.id) continue;
        const distOther = Math.hypot(other.x - r.x, other.z - r.z);
        const segDelta = (other.splineIndex - r.splineIndex + n) % n;
        if (segDelta > 0 && segDelta <= 4 && distOther < 16) {
          draftingBonus = Math.max(draftingBonus, 1.035);
          if (Math.abs(other.targetLaneOffset - desiredLane) < 3.2) {
            desiredLane = other.targetLaneOffset >= 0 ? -safeHalfLane * 0.65 : safeHalfLane * 0.65;
          }
        }
      }

      // 3. Proactively dodge obstacles within lookahead horizon
      for (const ob of obstacles) {
        const segDelta = (ob.sampleIndex - r.splineIndex + n) % n;
        if (segDelta > 0 && segDelta <= 10) {
          const obProj = projectOntoTrackSpline(samples, ob.x, ob.z);
          if (Math.abs(obProj.lateralOffset - desiredLane) < ob.radius + 2.6) {
            desiredLane =
              obProj.lateralOffset >= 0
                ? Math.max(-safeHalfLane, obProj.lateralOffset - (ob.radius + 3.4))
                : Math.min(safeHalfLane, obProj.lateralOffset + (ob.radius + 3.4));
          }
        }
      }

      r.targetLaneOffset +=
        (Math.max(-safeHalfLane, Math.min(safeHalfLane, desiredLane)) - r.targetLaneOffset) *
        (1 - Math.exp(-3.8 * clampedDt));

      const rx = targetSample.tz;
      const rz = -targetSample.tx;
      const aimX = targetSample.x + rx * r.targetLaneOffset;
      const aimZ = targetSample.z + rz * r.targetLaneOffset;

      const desiredHeading = Math.atan2(aimX - r.x, aimZ - r.z);
      const diff = Math.atan2(
        Math.sin(desiredHeading - r.heading),
        Math.cos(desiredHeading - r.heading)
      );
      const maxTurn = 2.95 * clampedDt;
      const steerStep = Math.max(-maxTurn, Math.min(maxTurn, diff * 5.2 * clampedDt));
      r.heading += steerStep;
      r.steerAngle = Math.max(-0.85, Math.min(0.85, diff * 0.7));

      const fx = Math.sin(r.heading);
      const fz = Math.cos(r.heading);
      const crx = Math.cos(r.heading);
      const crz = -Math.sin(r.heading);

      let fwd = r.vx * fx + r.vz * fz;
      let lat = r.vx * crx + r.vz * crz;

      const targetSpeed = maxSpeed * r.basePaceFactor * cornerFactor * draftingBonus;
      const rate = targetSpeed > fwd ? r.accelPower : r.brakingPower;
      fwd += Math.sign(targetSpeed - fwd) * Math.min(Math.abs(targetSpeed - fwd), rate * clampedDt);
      lat *= Math.exp(-6.8 * clampedDt);

      r.vx = fx * fwd + crx * lat;
      r.vz = fz * fwd + crz * lat;
      r.speed = fwd;

      r.x += r.vx * clampedDt;
      r.z += r.vz * clampedDt;

      // Boundary & obstacle collisions for AI parity (uses sliding wall physics)
      const boundRes = boundaryMgr.resolveBoundary(r.x, r.z, r.vx, r.vz, r.heading, samples);
      if (boundRes.x !== r.x || boundRes.z !== r.z) {
        r.x = boundRes.x;
        r.z = boundRes.z;
        r.vx = boundRes.vx;
        r.vz = boundRes.vz;
        r.heading = boundRes.heading;
      }

      for (const ob of obstacles) {
        const res = colSys.resolveCarVsObstacle(
          { id: r.id, x: r.x, z: r.z, vx: r.vx, vz: r.vz, heading: r.heading, mass: r.mass, radius: 1.35 },
          ob
        );
        if (res.collided) {
          r.x += res.sepX;
          r.z += res.sepZ;
          r.vx += res.impulseX;
          r.vz += res.impulseZ;
          r.heading += res.yawKick * 0.6;
        }
      }

      r.speed = Math.hypot(r.vx, r.vz);
      // True SI tire rolling angular velocity: omega = v / 0.34m
      r.wheelSpinRad += (r.speed / 0.34) * clampedDt;
      r.rollRad += (-diff * 0.14 - r.rollRad) * (1 - Math.exp(-8 * clampedDt));

      const proj = projectOntoTrackSpline(samples, r.x, r.z);
      r.y = proj.y + 0.08;

      // Recover cleanly if spun severely or way off line
      if (Math.abs(proj.lateralOffset) > roadWidth * 0.5 + 1.2 && r.recoveryCooldown <= 0) {
        r.x = proj.x + proj.tz * Math.max(-safeHalfLane, Math.min(safeHalfLane, r.laneOffset));
        r.z = proj.z - proj.tx * Math.max(-safeHalfLane, Math.min(safeHalfLane, r.laneOffset));
        r.heading = Math.atan2(proj.tx, proj.tz);
        r.recoveryCooldown = 2.0;
      }

      if (r.splineIndex > n * 0.8 && proj.segmentIndex < n * 0.2) {
        r.lap += 1;
        if (r.lap > totalLaps) {
          r.finished = true;
          r.finishTimeMs = Math.round(elapsedMs);
        }
      }
      r.splineIndex = proj.segmentIndex;
      r.continuousProgress = proj.continuousProgress;
    }

    // AI-vs-AI symmetric collisions so packs jostle & avoid stacking
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i];
        const b = this.racers[j];
        const res = colSys.resolveCarPair(
          { id: a.id, x: a.x, z: a.z, vx: a.vx, vz: a.vz, heading: a.heading, mass: a.mass, radius: 1.35 },
          { id: b.id, x: b.x, z: b.z, vx: b.vx, vz: b.vz, heading: b.heading, mass: b.mass, radius: 1.35 }
        );
        if (res.collided) {
          a.x += res.sepAx;
          a.z += res.sepAz;
          a.vx += res.impulseAx;
          a.vz += res.impulseAz;
          a.heading += res.yawKickA * 0.5;
          b.x += res.sepBx;
          b.z += res.sepBz;
          b.vx += res.impulseBx;
          b.vz += res.impulseBz;
          b.heading += res.yawKickB * 0.5;
        }
      }
    }
  }

  public computePlayerRank(playerLap: number, playerProgress: number, totalSamples: number): number {
    const playerTotal = (playerLap - 1) * totalSamples + playerProgress;
    let ahead = 0;
    for (const r of this.racers) {
      const rTotal = r.finished
        ? Number.MAX_SAFE_INTEGER - (r.finishTimeMs ?? 0)
        : (r.lap - 1) * totalSamples + r.continuousProgress;
      if (rTotal > playerTotal) ahead += 1;
    }
    return ahead + 1;
  }
}
