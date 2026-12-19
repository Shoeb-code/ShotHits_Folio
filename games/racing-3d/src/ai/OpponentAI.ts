import { projectOntoTrackSpline } from '../levels/levelConfig.js';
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
  prevX: number;
  prevY: number;
  prevZ: number;
  prevHeading: number;
  prevRollRad: number;
  prevWheelSpinRad: number;
  laneOffset: number;
  splineIndex: number;
  continuousProgress: number;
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

    const diffBase = difficulty === 'easy' ? 0.65 : difficulty === 'normal' ? 0.79 : 0.91;

    for (let i = 0; i < count; i++) {
      const profile = OPPONENT_PROFILES[i % OPPONENT_PROFILES.length];
      const gridStep = (i + 1) * 2;
      const startSampleIdx = (gridStep + 1) % samples.length;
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
        heading,
        speed: 0,
        prevX: sx,
        prevY: sy,
        prevZ: sz,
        prevHeading: heading,
        prevRollRad: 0,
        prevWheelSpinRad: 0,
        laneOffset,
        splineIndex: startSampleIdx,
        continuousProgress: startSampleIdx,
        lap: 1,
        finished: false,
        basePaceFactor: diffBase - i * 0.024,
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
    maxSpeed = 48
  ): void {
    const n = samples.length;
    if (n === 0) return;

    for (const r of this.racers) {
      r.prevX = r.x;
      r.prevY = r.y;
      r.prevZ = r.z;
      r.prevHeading = r.heading;
      r.prevRollRad = r.rollRad;
      r.prevWheelSpinRad = r.wheelSpinRad;

      if (r.finished) {
        r.speed *= Math.exp(-1.2 * dt);
        continue;
      }

      const lookAheadIdx = (r.splineIndex + 6) % n;
      const farAheadIdx = (r.splineIndex + 15) % n;
      const targetSample = samples[lookAheadIdx];
      const farSample = samples[farAheadIdx];

      const dot =
        samples[r.splineIndex].tx * farSample.tx + samples[r.splineIndex].tz * farSample.tz;
      const cornerFactor = Math.max(0.56, Math.min(1, (dot + 0.45) / 1.45));

      let dynamicLane = r.laneOffset;
      const distPlayer = Math.hypot(playerX - r.x, playerZ - r.z);
      if (distPlayer < 10) {
        const pProj = projectOntoTrackSpline(samples, playerX, playerZ);
        dynamicLane = pProj.lateralOffset > 0 ? -4.2 : 4.2;
      }

      const rx = targetSample.tz;
      const rz = -targetSample.tx;
      const aimX = targetSample.x + rx * dynamicLane;
      const aimZ = targetSample.z + rz * dynamicLane;

      const desiredHeading = Math.atan2(aimX - r.x, aimZ - r.z);
      const diff = Math.atan2(
        Math.sin(desiredHeading - r.heading),
        Math.cos(desiredHeading - r.heading)
      );
      r.heading += Math.max(-2.6 * dt, Math.min(2.6 * dt, diff * 4.6 * dt));

      const targetSpeed = maxSpeed * r.basePaceFactor * cornerFactor;
      const accel = targetSpeed > r.speed ? 21 : 30;
      r.speed += Math.sign(targetSpeed - r.speed) * Math.min(Math.abs(targetSpeed - r.speed), accel * dt);

      r.x += Math.sin(r.heading) * r.speed * dt;
      r.z += Math.cos(r.heading) * r.speed * dt;
      r.wheelSpinRad += r.speed * dt * 2.2;
      r.rollRad += (-diff * 0.14 - r.rollRad) * (1 - Math.exp(-8 * dt));

      const proj = projectOntoTrackSpline(samples, r.x, r.z);
      r.y = proj.y + 0.08;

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
