import { projectOntoTrackSpline } from '../levels/levelConfig.js';
import type { ObstacleKind, RaceLevel, SplineSample } from '../types.js';

export type ImpactZone = 'none' | 'front' | 'rear' | 'side';

export interface DynamicObstacleBody {
  id: string;
  kind: ObstacleKind;
  sampleIndex: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  rightX: number;
  rightZ: number;
  heading: number;
  baseLateral: number;
  patrolAmplitude: number;
  patrolSpeed: number;
  phaseOffset: number;
  warningAheadSamples: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  phase: number;
}

export interface CarBodyState {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  mass: number;
  radius: number;
  isPlayer?: boolean;
}

export interface CollisionResolution {
  type: 'none' | 'barrier' | 'obstacle' | 'opponent';
  zone: ImpactZone;
  obstacleKind?: ObstacleKind;
  intensity: number;
  damageAmount: number;
  instabilityAdd: number;
  opponentId?: string;
}

export interface BoundaryClampResult {
  collided: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  intensity: number;
}

/**
 * Unified 5-zone track boundary & surface geometry synced strictly to TrackManager visuals:
 *   A. Asphalt:  [0 .. halfRoad]
 *   B. Curb:     (halfRoad .. curbOuterOffset]          (drivable, mild rumble)
 *   C. Shoulder: (curbOuterOffset .. shoulderOuterOffset] (gravel runoff, reduced grip)
 *   D. Grass:    (shoulderOuterOffset .. grassOuterOffset] (drivable verge, steerable recovery)
 *   E. Barrier:  guardrailVisualOffset (hard clamp at halfRoad + 4.65 keeps chassis off steel)
 * Never locks, traps, or applies per-frame speed-killing drag on curbs or shoulders.
 */
export class TrackBoundaryManager {
  public readonly roadWidth: number;
  public readonly halfRoad: number;
  public readonly curbOuterOffset: number;
  public readonly shoulderOuterOffset: number;
  public readonly guardrailVisualOffset: number;
  public readonly hardClampOffset: number;

  constructor(roadWidth: number) {
    this.roadWidth = roadWidth;
    this.halfRoad = roadWidth * 0.5;
    this.curbOuterOffset = this.halfRoad + 1.35;
    this.shoulderOuterOffset = this.halfRoad + 3.25;
    this.guardrailVisualOffset = this.halfRoad + 5.65;
    // Allow full curb, gravel shoulder, and grass verge driving before touching steel barrier
    this.hardClampOffset = this.halfRoad + 4.65;
  }

  public resolveBoundary(
    x: number,
    z: number,
    vx: number,
    vz: number,
    heading: number,
    samples: SplineSample[]
  ): BoundaryClampResult {
    const proj = projectOntoTrackSpline(samples, x, z);
    const absLat = Math.abs(proj.lateralOffset);
    if (absLat <= this.hardClampOffset) {
      return { collided: false, x, z, vx, vz, heading, intensity: 0 };
    }

    const sign = Math.sign(proj.lateralOffset);
    const rx = proj.tz;
    const rz = -proj.tx;
    const pen = absLat - this.hardClampOffset;

    // Clean positional separation strictly off the steel guardrail
    const clampedX = x - sign * rx * pen;
    const clampedZ = z - sign * rz * pen;

    // Decompose velocity into tangential (along wall) and outward normal components
    const normalVel = (vx * rx + vz * rz) * sign;
    const tangentVel = vx * proj.tx + vz * proj.tz;

    // Only bounce/cancel velocity pointing INTO the wall; preserve tangential glide (0.96)!
    const nextNormal = normalVel > 0 ? -Math.min(normalVel * 0.25, 4.5) : normalVel;
    const friction = normalVel > 1.0 ? 0.94 : 0.985;
    const nextTangent = tangentVel * friction;

    const outVx = proj.tx * nextTangent + rx * (nextNormal * sign);
    const outVz = proj.tz * nextTangent + rz * (nextNormal * sign);

    // Gentle heading nudge ONLY on genuine angled wall strikes (never traps steering!)
    let alignedHeading = heading;
    if (normalVel > 4.2) {
      const tangentHeading = Math.atan2(proj.tx, proj.tz);
      const angleDiff = Math.atan2(
        Math.sin(tangentHeading - heading),
        Math.cos(tangentHeading - heading)
      );
      alignedHeading = heading + angleDiff * Math.min(0.18, (normalVel - 4.2) * 0.015);
    }

    const intensity = normalVel > 2.2 ? Math.max(0.12, Math.min(1, normalVel / 22)) : 0;

    return {
      collided: normalVel > 1.6,
      x: clampedX,
      z: clampedZ,
      vx: outVx,
      vz: outVz,
      heading: alignedHeading,
      intensity,
    };
  }
}

/**
 * Manages static & moving circuit hazards (boulders, barricades, crossing bots)
 * using one shared spline coordinate space with safe clearance verification.
 */
export class ObstacleManager {
  public readonly bodies: DynamicObstacleBody[] = [];

  constructor(level: RaceLevel, samples: SplineSample[]) {
    const n = samples.length;
    if (n === 0) return;

    const maxSafeLat = Math.max(2.5, level.roadWidth * 0.5 - 2.4);

    for (const spec of level.obstacles) {
      const idx = ((spec.sampleIndex % n) + n) % n;
      const s = samples[idx];
      const rx = s.tz;
      const rz = -s.tx;
      const clampedLat = Math.max(-maxSafeLat, Math.min(maxSafeLat, spec.lateralOffset));
      const amp = Math.min(spec.patrolAmplitude ?? 0, maxSafeLat - Math.abs(clampedLat) + maxSafeLat * 0.15);
      const safeAmp = spec.kind === 'bot' || spec.kind === 'moving_barrier'
        ? Math.min(spec.patrolAmplitude ?? 4.2, maxSafeLat * 0.85)
        : 0;
      const phase = spec.phaseOffset ?? 0;
      const initLat = clampedLat + Math.sin(phase) * amp * 0;

      const x = s.x + rx * initLat;
      const z = s.z + rz * initLat;

      this.bodies.push({
        id: spec.id,
        kind: spec.kind,
        sampleIndex: idx,
        baseX: s.x,
        baseY: s.y,
        baseZ: s.z,
        rightX: rx,
        rightZ: rz,
        heading: Math.atan2(s.tx, s.tz),
        baseLateral: clampedLat,
        patrolAmplitude: safeAmp,
        patrolSpeed: spec.patrolSpeed ?? 1.6,
        phaseOffset: phase,
        warningAheadSamples: spec.warningAheadSamples ?? 9,
        x: x + rx * Math.sin(phase) * safeAmp,
        y: s.y,
        z: z + rz * Math.sin(phase) * safeAmp,
        vx: 0,
        vz: 0,
        radius: spec.radius,
        phase,
      });
    }
  }

  public update(elapsedSec: number): void {
    for (const ob of this.bodies) {
      if (ob.patrolAmplitude <= 0) continue;
      const phase = elapsedSec * ob.patrolSpeed + ob.phaseOffset;
      const lat = ob.baseLateral + Math.sin(phase) * ob.patrolAmplitude;
      const latVel = Math.cos(phase) * ob.patrolAmplitude * ob.patrolSpeed;
      ob.phase = phase;
      ob.x = ob.baseX + ob.rightX * lat;
      ob.z = ob.baseZ + ob.rightZ * lat;
      ob.vx = ob.rightX * latVel;
      ob.vz = ob.rightZ * latVel;
    }
  }

  public getUpcomingWarning(playerSegment: number, totalSamples: number): DynamicObstacleBody | null {
    if (totalSamples <= 0) return null;
    for (const ob of this.bodies) {
      const delta = (ob.sampleIndex - playerSegment + totalSamples) % totalSamples;
      if (delta > 0 && delta <= ob.warningAheadSamples) {
        return ob;
      }
    }
    return null;
  }
}

/**
 * Computes physically believable car-to-car & car-to-obstacle impulse exchange
 * using dual-circle bumper colliders to classify front/rear/side collisions
 * and apply per-pair cooldowns so vehicles never stick or oscillate.
 */
export class CollisionResponseSystem {
  private pairCooldowns = new Map<string, number>();

  public tickCooldowns(dt: number): void {
    for (const [key, rem] of this.pairCooldowns.entries()) {
      const next = rem - dt;
      if (next <= 0) this.pairCooldowns.delete(key);
      else this.pairCooldowns.set(key, next);
    }
  }

  public reset(): void {
    this.pairCooldowns.clear();
  }

  private getPairKey(a: string, b: string): string {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  }

  private classifyImpactZone(heading: number, nxFromOther: number, nzFromOther: number): ImpactZone {
    // nxFromOther points from other -> self; inward impact dir toward other is (-nx, -nz)
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const hitDirX = -nxFromOther;
    const hitDirZ = -nzFromOther;
    const dot = fx * hitDirX + fz * hitDirZ;
    if (dot >= 0.55) return 'front';
    if (dot <= -0.55) return 'rear';
    return 'side';
  }

  public resolveCarPair(
    carA: CarBodyState,
    carB: CarBodyState
  ): {
    collided: boolean;
    impulseAx: number;
    impulseAz: number;
    impulseBx: number;
    impulseBz: number;
    yawKickA: number;
    yawKickB: number;
    sepAx: number;
    sepAz: number;
    sepBx: number;
    sepBz: number;
    zoneA: ImpactZone;
    zoneB: ImpactZone;
    intensity: number;
  } {
    // Test dual bumper spheres (front & rear) to accurately model rectangular sports car footprint
    const offsetA = 1.08;
    const offsetB = 1.08;
    const subRadius = 1.05;
    const fxA = Math.sin(carA.heading);
    const fzA = Math.cos(carA.heading);
    const fxB = Math.sin(carB.heading);
    const fzB = Math.cos(carB.heading);

    const ptsA = [
      { x: carA.x + fxA * offsetA, z: carA.z + fzA * offsetA },
      { x: carA.x - fxA * offsetA, z: carA.z - fzA * offsetA },
    ];
    const ptsB = [
      { x: carB.x + fxB * offsetB, z: carB.z + fzB * offsetB },
      { x: carB.x - fxB * offsetB, z: carB.z - fzB * offsetB },
    ];

    let minDist = Infinity;
    let bestNx = 0;
    let bestNz = 1;
    let bestAx = carA.x;
    let bestAz = carA.z;

    const minAllowed = subRadius * 2;
    for (const pa of ptsA) {
      for (const pb of ptsB) {
        const dx = pa.x - pb.x;
        const dz = pa.z - pb.z;
        const d = Math.hypot(dx, dz);
        if (d < minDist) {
          minDist = d;
          bestAx = pa.x;
          bestAz = pa.z;
          if (d > 0.001) {
            bestNx = dx / d;
            bestNz = dz / d;
          } else {
            bestNx = Math.cos(carA.heading);
            bestNz = -Math.sin(carA.heading);
          }
        }
      }
    }

    if (minDist >= minAllowed) {
      return {
        collided: false,
        impulseAx: 0,
        impulseAz: 0,
        impulseBx: 0,
        impulseBz: 0,
        yawKickA: 0,
        yawKickB: 0,
        sepAx: 0,
        sepAz: 0,
        sepBx: 0,
        sepBz: 0,
        zoneA: 'none',
        zoneB: 'none',
        intensity: 0,
      };
    }

    const pen = minAllowed - minDist;
    const invMassA = 1 / Math.max(0.5, carA.mass);
    const invMassB = 1 / Math.max(0.5, carB.mass);
    const invMassSum = invMassA + invMassB;

    // Positional separation (slop-free so cars never clip or stick)
    const sepFactor = 0.85;
    const sepAx = bestNx * pen * (invMassA / invMassSum) * sepFactor;
    const sepAz = bestNz * pen * (invMassA / invMassSum) * sepFactor;
    const sepBx = -bestNx * pen * (invMassB / invMassSum) * sepFactor;
    const sepBz = -bestNz * pen * (invMassB / invMassSum) * sepFactor;

    const key = this.getPairKey(carA.id, carB.id);
    if ((this.pairCooldowns.get(key) ?? 0) > 0) {
      return {
        collided: true,
        impulseAx: 0,
        impulseAz: 0,
        impulseBx: 0,
        impulseBz: 0,
        yawKickA: 0,
        yawKickB: 0,
        sepAx,
        sepAz,
        sepBx,
        sepBz,
        zoneA: 'side',
        zoneB: 'side',
        intensity: 0.08,
      };
    }

    const rvx = carA.vx - carB.vx;
    const rvz = carA.vz - carB.vz;
    const velAlongNormal = rvx * bestNx + rvz * bestNz;

    if (velAlongNormal > 0) {
      return {
        collided: true,
        impulseAx: 0,
        impulseAz: 0,
        impulseBx: 0,
        impulseBz: 0,
        yawKickA: 0,
        yawKickB: 0,
        sepAx,
        sepAz,
        sepBx,
        sepBz,
        zoneA: 'side',
        zoneB: 'side',
        intensity: 0.06,
      };
    }

    this.pairCooldowns.set(key, 0.14);

    const restitution = 0.42;
    const j = (-(1 + restitution) * velAlongNormal) / invMassSum;
    const impulseAx = j * invMassA * bestNx;
    const impulseAz = j * invMassA * bestNz;
    const impulseBx = -j * invMassB * bestNx;
    const impulseBz = -j * invMassB * bestNz;

    const intensity = Math.min(1, Math.max(0.12, Math.abs(velAlongNormal) / 26));
    const zoneA = this.classifyImpactZone(carA.heading, bestNx, bestNz);
    const zoneB = this.classifyImpactZone(carB.heading, -bestNx, -bestNz);

    // Off-center lever arm yaw kick for natural side-swipes & corner bumps
    const rxA = bestAx - carA.x;
    const rzA = bestAz - carA.z;
    const crossA = rxA * bestNz - rzA * bestNx;
    const yawKickA = Math.max(-0.18, Math.min(0.18, crossA * intensity * 0.12));

    const rxB = bestAx - carB.x;
    const rzB = bestAz - carB.z;
    const crossB = rxB * -bestNz - rzB * -bestNx;
    const yawKickB = Math.max(-0.18, Math.min(0.18, crossB * intensity * 0.12));

    return {
      collided: true,
      impulseAx,
      impulseAz,
      impulseBx,
      impulseBz,
      yawKickA,
      yawKickB,
      sepAx,
      sepAz,
      sepBx,
      sepBz,
      zoneA,
      zoneB,
      intensity,
    };
  }

  public resolveCarVsObstacle(
    car: CarBodyState,
    ob: DynamicObstacleBody
  ): {
    collided: boolean;
    sepX: number;
    sepZ: number;
    impulseX: number;
    impulseZ: number;
    yawKick: number;
    zone: ImpactZone;
    intensity: number;
  } {
    const dx = car.x - ob.x;
    const dz = car.z - ob.z;
    const dist = Math.hypot(dx, dz);
    const minAllowed = car.radius + ob.radius;

    if (dist >= minAllowed) {
      return {
        collided: false,
        sepX: 0,
        sepZ: 0,
        impulseX: 0,
        impulseZ: 0,
        yawKick: 0,
        zone: 'none',
        intensity: 0,
      };
    }

    const nx = dist > 0.001 ? dx / dist : Math.cos(car.heading);
    const nz = dist > 0.001 ? dz / dist : -Math.sin(car.heading);
    const pen = minAllowed - dist;

    const rvx = car.vx - ob.vx;
    const rvz = car.vz - ob.vz;
    const vn = rvx * nx + rvz * nz;

    const key = this.getPairKey(car.id, ob.id);
    if ((this.pairCooldowns.get(key) ?? 0) > 0 || vn > 0) {
      return {
        collided: true,
        sepX: nx * pen,
        sepZ: nz * pen,
        impulseX: 0,
        impulseZ: 0,
        yawKick: 0,
        zone: 'side',
        intensity: 0.08,
      };
    }

    this.pairCooldowns.set(key, 0.22);

    // Rocks & concrete barriers stop harder; lightweight bots absorb slightly more momentum
    const restitution = ob.kind === 'rock' || ob.kind === 'barrier' ? 0.32 : 0.48;
    const speedDamp = ob.kind === 'rock' ? 0.52 : ob.kind === 'barrier' ? 0.58 : 0.68;

    const j = -(1 + restitution) * vn;
    const impulseX = nx * j - car.vx * (1 - speedDamp) * 0.45;
    const impulseZ = nz * j - car.vz * (1 - speedDamp) * 0.45;
    const intensity = Math.min(1, Math.max(0.18, Math.abs(vn) / 24));
    const zone = this.classifyImpactZone(car.heading, nx, nz);

    const rightDot = Math.cos(car.heading) * -nx + -Math.sin(car.heading) * -nz;
    const yawKick = Math.max(-0.22, Math.min(0.22, rightDot * intensity * 0.2));

    return {
      collided: true,
      sepX: nx * (pen + 0.05),
      sepZ: nz * (pen + 0.05),
      impulseX,
      impulseZ,
      yawKick,
      zone,
      intensity,
    };
  }
}
