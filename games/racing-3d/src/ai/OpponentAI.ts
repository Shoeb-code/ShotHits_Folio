import { findNearestSplineSample } from '../levels/levelConfig.js';
import type { AIDifficulty, SplineSample } from '../types.js';

export interface OpponentRacer {
  id: string;
  name: string;
  colorHex: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  laneOffset: number;
  splineIndex: number;
  lap: number;
  finished: boolean;
  finishTimeMs?: number;
  basePaceFactor: number;
  rollRad: number;
  wheelSpinRad: number;
}

const OPPONENT_PROFILES = [
  { name: 'V. Sato', colorHex: '#38BDF8' },
  { name: 'E. Mercer', colorHex: '#E2E8F0' },
  { name: 'K. Thorne', colorHex: '#0369A1' },
  { name: 'M. Lindqvist', colorHex: '#94A3B8' },
  { name: 'R. Alvarez', colorHex: '#7DD3FC' },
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

    const diffBase = difficulty === 'easy' ? 0.66 : difficulty === 'normal' ? 0.8 : 0.93;

    for (let i = 0; i < count; i++) {
      const profile = OPPONENT_PROFILES[i % OPPONENT_PROFILES.length];
      // Stagger grid slots slightly ahead/beside start line
      const gridStep = (i + 1) * 2;
      const startSampleIdx = (gridStep + 2) % samples.length;
      const s = samples[startSampleIdx];
      const laneOffset = i % 2 === 0 ? -3.4 : 3.4;
      const rx = s.tz;
      const rz = -s.tx;
      const heading = Math.atan2(s.tx, s.tz);

      this.racers.push({
        id: `ai-${i}`,
        name: profile.name,
        colorHex: profile.colorHex,
        x: s.x + rx * laneOffset,
        y: s.y + 0.12,
        z: s.z + rz * laneOffset,
        heading,
        speed: 0,
        laneOffset,
        splineIndex: startSampleIdx,
        lap: 1,
        finished: false,
        basePaceFactor: diffBase - i * 0.025,
        rollRad: 0,
        wheelSpinRad: 0,
      });
    }
    return this.racers;
  }

  public step(
    dt: number,
    samples: SplineSample[],
    totalLaps: number,
    elapsedMs: number,
    playerX: number,
    playerZ: number,
    maxSpeed = 46
  ): void {
    const n = samples.length;
    if (n === 0) return;

    for (const r of this.racers) {
      if (r.finished) {
        r.speed *= Math.pow(0.4, dt);
        continue;
      }

      const lookAheadIdx = (r.splineIndex + 5) % n;
      const farAheadIdx = (r.splineIndex + 12) % n;
      const targetSample = samples[lookAheadIdx];
      const farSample = samples[farAheadIdx];

      // Estimate corner sharpness via dot product of tangents
      const dot =
        samples[r.splineIndex].tx * farSample.tx + samples[r.splineIndex].tz * farSample.tz;
      const cornerFactor = Math.max(0.55, Math.min(1, (dot + 0.4) / 1.4));

      // Simple obstacle avoidance around player car if close
      let dynamicLane = r.laneOffset;
      const dpX = playerX - r.x;
      const dpZ = playerZ - r.z;
      const distPlayer = Math.hypot(dpX, dpZ);
      if (distPlayer < 9) {
        const nearest = findNearestSplineSample(samples, playerX, playerZ);
        dynamicLane = nearest.lateralOffset > 0 ? -4.2 : 4.2;
      }

      const rx = targetSample.tz;
      const rz = -targetSample.tx;
      const aimX = targetSample.x + rx * dynamicLane;
      const aimZ = targetSample.z + rz * dynamicLane;

      const desiredHeading = Math.atan2(aimX - r.x, aimZ - r.z);
      const diff = Math.atan2(Math.sin(desiredHeading - r.heading), Math.cos(desiredHeading - r.heading));
      r.heading += Math.max(-2.6 * dt, Math.min(2.6 * dt, diff * 4.5 * dt));

      const targetSpeed = maxSpeed * r.basePaceFactor * cornerFactor;
      const accel = targetSpeed > r.speed ? 22 : 30;
      r.speed += Math.sign(targetSpeed - r.speed) * Math.min(Math.abs(targetSpeed - r.speed), accel * dt);

      r.x += Math.sin(r.heading) * r.speed * dt;
      r.z += Math.cos(r.heading) * r.speed * dt;
      r.wheelSpinRad += r.speed * dt * 2.2;
      r.rollRad += (-diff * 0.14 - r.rollRad) * Math.min(1, dt * 8);

      const currentSample = findNearestSplineSample(samples, r.x, r.z);
      r.y = currentSample.sample.y + 0.12;

      // Lap wrap detection
      if (r.splineIndex > n * 0.8 && currentSample.index < n * 0.2) {
        r.lap += 1;
        if (r.lap > totalLaps) {
          r.finished = true;
          r.finishTimeMs = Math.round(elapsedMs);
        }
      }
      r.splineIndex = currentSample.index;
    }
  }

  public computePlayerRank(playerLap: number, playerSplineIdx: number, totalSamples: number): number {
    const playerProgress = (playerLap - 1) * totalSamples + playerSplineIdx;
    let ahead = 0;
    for (const r of this.racers) {
      const rProgress = r.finished
        ? Number.MAX_SAFE_INTEGER - (r.finishTimeMs ?? 0)
        : (r.lap - 1) * totalSamples + r.splineIndex;
      if (rProgress > playerProgress) ahead += 1;
    }
    return ahead + 1;
  }
}
