import { projectOntoTrackSpline } from '../levels/levelConfig.js';
import type {
  SplineSample,
  VehicleControlInput,
  VehiclePhysicsSnapshot,
  VehicleStats,
} from '../types.js';

export interface CollisionFeedback {
  type: 'none' | 'barrier' | 'obstacle' | 'opponent';
  intensity: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + diff * t;
}

export class VehiclePhysics {
  public readonly stats: VehicleStats;
  private x = 0;
  private y = 0.08;
  private z = 0;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private heading = 0;
  private steerAngle = 0;
  private pitchRad = 0;
  private rollRad = 0;
  private wheelSpinRad = 0;
  private grounded = true;
  private smoothedAccelG = 0;
  private currentForwardSpeed = 0;
  private currentLateralSpeed = 0;
  private isDrifting = false;
  private driftAngleDeg = 0;
  private isOffTrack = false;
  private isBraking = false;

  // Snapshot pair for smooth frame-rate-independent render interpolation
  private prevSnapshot: VehiclePhysicsSnapshot;
  private currSnapshot: VehiclePhysicsSnapshot;

  constructor(stats: VehicleStats) {
    this.stats = { ...stats };
    this.prevSnapshot = this.buildSnapshot();
    this.currSnapshot = this.prevSnapshot;
  }

  public reset(x: number, y: number, z: number, heading: number): void {
    this.x = x;
    this.y = y + 0.08;
    this.z = z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.heading = heading;
    this.steerAngle = 0;
    this.pitchRad = 0;
    this.rollRad = 0;
    this.wheelSpinRad = 0;
    this.grounded = true;
    this.smoothedAccelG = 0;
    this.currentForwardSpeed = 0;
    this.currentLateralSpeed = 0;
    this.isDrifting = false;
    this.driftAngleDeg = 0;
    this.isOffTrack = false;
    this.isBraking = false;
    this.currSnapshot = this.buildSnapshot();
    this.prevSnapshot = this.currSnapshot;
  }

  public step(
    dt: number,
    input: VehicleControlInput,
    samples: SplineSample[],
    roadWidth: number,
    obstacles: Array<{ x: number; z: number; radius: number }> = [],
    opponents: Array<{ x: number; z: number; radius: number }> = []
  ): { snapshot: VehiclePhysicsSnapshot; collision: CollisionFeedback; driftScoreDelta: number } {
    // Store previous physics tick snapshot BEFORE advancing simulation
    this.prevSnapshot = this.currSnapshot;

    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    const forwardX = Math.sin(this.heading);
    const forwardZ = Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);

    let forwardSpeed = this.vx * forwardX + this.vz * forwardZ;
    let lateralSpeed = this.vx * rightX + this.vz * rightZ;
    const prevSpeed = forwardSpeed;

    const throttle = Math.max(0, Math.min(1, input.throttle));
    const brake = Math.max(0, Math.min(1, input.brake));
    const targetSteer = Math.max(-1, Math.min(1, input.steer));

    // Exponential speed-dependent steering response with crisp return-to-center
    const steerRate = targetSteer === 0 ? 11 : 7.8;
    const speedSteerLimit = 1 - 0.36 * Math.min(1, Math.abs(forwardSpeed) / this.stats.maxForwardSpeed);
    const scaledTarget = targetSteer * speedSteerLimit;
    this.steerAngle += (scaledTarget - this.steerAngle) * (1 - Math.exp(-steerRate * clampedDt));

    const roadProj = projectOntoTrackSpline(samples, this.x, this.z);
    const halfRoad = roadWidth * 0.5;
    this.isOffTrack = Math.abs(roadProj.lateralOffset) > halfRoad + 0.6;

    // Torque curve & braking
    const speedRatio = Math.max(0, forwardSpeed / this.stats.maxForwardSpeed);
    const torqueCurve = 1.15 - 0.56 * speedRatio * speedRatio;
    const surfaceAccelScale = this.isOffTrack ? 0.68 : 1.0;

    this.isBraking = brake > 0.05 || input.handbrake;

    if (throttle > 0) {
      forwardSpeed += this.stats.acceleration * torqueCurve * throttle * surfaceAccelScale * clampedDt;
    }
    if (brake > 0) {
      if (forwardSpeed > 1.5) {
        forwardSpeed -= this.stats.brakingForce * brake * clampedDt;
      } else {
        forwardSpeed -= this.stats.brakingForce * 0.55 * brake * clampedDt;
      }
    }
    if (input.handbrake && Math.abs(forwardSpeed) > 3) {
      forwardSpeed *= Math.exp(-0.55 * clampedDt);
    }

    if (throttle === 0 && brake === 0) {
      forwardSpeed *= Math.exp(-(this.isOffTrack ? 1.35 : 0.45) * clampedDt);
    } else if (this.isOffTrack) {
      forwardSpeed *= Math.exp(-0.7 * clampedDt);
    }

    const effectiveMax = this.isOffTrack
      ? this.stats.maxForwardSpeed * 0.66
      : this.stats.maxForwardSpeed;
    forwardSpeed = Math.max(this.stats.maxReverseSpeed, Math.min(effectiveMax, forwardSpeed));

    // Yaw rate scaled by ground speed
    const turnScale = Math.min(1, Math.abs(forwardSpeed) / 7.0);
    const dirSign = forwardSpeed >= -0.4 ? 1 : -1;
    const yawAuth = input.handbrake ? this.stats.driftControl : this.stats.handlingSensitivity;
    this.heading += this.steerAngle * yawAuth * turnScale * dirSign * clampedDt;

    const uFx = Math.sin(this.heading);
    const uFz = Math.cos(this.heading);
    const uRx = Math.cos(this.heading);
    const uRz = -Math.sin(this.heading);

    // Re-project world velocity into rotated heading frame -> real slip angle
    const worldVx = forwardX * forwardSpeed + rightX * lateralSpeed;
    const worldVz = forwardZ * forwardSpeed + rightZ * lateralSpeed;
    forwardSpeed = worldVx * uFx + worldVz * uFz;
    lateralSpeed = worldVx * uRx + worldVz * uRz;

    const lateralGrip = input.handbrake
      ? 2.0
      : this.isOffTrack
        ? this.stats.tireGrip * 0.55
        : this.stats.tireGrip;
    lateralSpeed *= Math.exp(-lateralGrip * clampedDt);

    this.vx = uFx * forwardSpeed + uRx * lateralSpeed;
    this.vz = uFz * forwardSpeed + uRz * lateralSpeed;

    this.x += this.vx * clampedDt;
    this.z += this.vz * clampedDt;

    // Continuous track surface height + critically-damped vertical contact (ZERO quantized jitter!)
    const groundProj = projectOntoTrackSpline(samples, this.x, this.z);
    const targetGroundY = groundProj.y + 0.08;
    const heightError = targetGroundY - this.y;

    if (this.y > targetGroundY + 0.14) {
      // Airborne gravity fall
      this.vy -= 26 * clampedDt;
      this.y += this.vy * clampedDt;
      if (this.y <= targetGroundY) {
        this.y = targetGroundY;
        this.vy = 0;
        this.grounded = true;
      } else {
        this.grounded = false;
      }
    } else {
      // Smooth spring-damper ground contact along spline slopes
      const verticalAlpha = 1 - Math.exp(-22 * clampedDt);
      this.y += heightError * verticalAlpha;
      this.vy = 0;
      this.grounded = true;
    }

    // Proportional Collision Handling (guardrails, obstacles, opponents)
    let collision: CollisionFeedback = { type: 'none', intensity: 0 };
    const barrierLimit = halfRoad + 3.0;

    if (Math.abs(groundProj.lateralOffset) > barrierLimit) {
      const sign = Math.sign(groundProj.lateralOffset);
      const rx = groundProj.tz;
      const rz = -groundProj.tx;
      const pen = Math.abs(groundProj.lateralOffset) - barrierLimit;
      this.x -= sign * rx * pen;
      this.z -= sign * rz * pen;

      const impactSpeed = Math.abs(forwardSpeed);
      this.vx *= 0.65;
      this.vz *= 0.65;
      forwardSpeed *= 0.65;
      const tangentHeading = Math.atan2(groundProj.tx, groundProj.tz);
      const angleDiff = Math.atan2(
        Math.sin(tangentHeading - this.heading),
        Math.cos(tangentHeading - this.heading)
      );
      this.heading += angleDiff * 0.3;
      collision = { type: 'barrier', intensity: Math.min(1, impactSpeed / 32) };
    }

    for (const obs of obstacles) {
      const dx = this.x - obs.x;
      const dz = this.z - obs.z;
      const dist = Math.hypot(dx, dz);
      const minDist = obs.radius + 1.45;
      if (dist < minDist && dist > 0.001) {
        const nx = dx / dist;
        const nz = dz / dist;
        this.x += nx * (minDist - dist);
        this.z += nz * (minDist - dist);
        const speedBefore = Math.hypot(this.vx, this.vz);
        this.vx *= 0.55;
        this.vz *= 0.55;
        forwardSpeed *= 0.55;
        collision = { type: 'obstacle', intensity: Math.min(1, speedBefore / 26) };
      }
    }

    for (const opp of opponents) {
      const dx = this.x - opp.x;
      const dz = this.z - opp.z;
      const dist = Math.hypot(dx, dz);
      const minDist = opp.radius + 1.65;
      if (dist < minDist && dist > 0.001) {
        const nx = dx / dist;
        const nz = dz / dist;
        this.x += nx * (minDist - dist);
        this.z += nz * (minDist - dist);
        const speedBefore = Math.hypot(this.vx, this.vz);
        this.vx = this.vx * 0.78 + nx * 4.5;
        this.vz = this.vz * 0.78 + nz * 4.5;
        collision = { type: 'opponent', intensity: Math.min(1, speedBefore / 34) };
      }
    }

    // Controlled drift state
    const slipRad = Math.atan2(Math.abs(lateralSpeed), Math.max(4, Math.abs(forwardSpeed)));
    this.driftAngleDeg = Math.round((slipRad * 180) / Math.PI);
    this.isDrifting =
      this.grounded &&
      Math.abs(forwardSpeed) > 13 &&
      this.driftAngleDeg >= 11 &&
      this.driftAngleDeg <= 62 &&
      !this.isOffTrack;

    const driftScoreDelta = this.isDrifting
      ? Math.round(Math.abs(forwardSpeed) * (this.driftAngleDeg / 18) * clampedDt * 18)
      : 0;

    // Heavily damped weight-transfer pitch & roll (zero jitter spikes!)
    const instantAccel = collision.type === 'none' ? (forwardSpeed - prevSpeed) / clampedDt : 0;
    this.smoothedAccelG +=
      (Math.max(-30, Math.min(30, instantAccel)) - this.smoothedAccelG) *
      (1 - Math.exp(-8 * clampedDt));

    const targetPitch = Math.max(-0.06, Math.min(0.06, -this.smoothedAccelG * 0.0016)) - groundProj.ty * 0.92;
    const targetRoll = Math.max(-0.075, Math.min(0.075, -lateralSpeed * 0.0065 - this.steerAngle * 0.028));
    const suspAlpha = 1 - Math.exp(-9 * clampedDt);
    this.pitchRad += (targetPitch - this.pitchRad) * suspAlpha;
    this.rollRad += (targetRoll - this.rollRad) * suspAlpha;
    this.wheelSpinRad += forwardSpeed * clampedDt * 2.2;

    this.currentForwardSpeed = forwardSpeed;
    this.currentLateralSpeed = lateralSpeed;
    this.currSnapshot = this.buildSnapshot();

    return {
      snapshot: this.currSnapshot,
      collision,
      driftScoreDelta,
    };
  }

  public recoverToTrack(samples: SplineSample[]): void {
    const proj = projectOntoTrackSpline(samples, this.x, this.z);
    const heading = Math.atan2(proj.tx, proj.tz);
    this.reset(proj.x, proj.y, proj.z, heading);
  }

  public getInterpolatedSnapshot(alpha: number): VehiclePhysicsSnapshot {
    const t = Math.max(0, Math.min(1, alpha));
    const a = this.prevSnapshot;
    const b = this.currSnapshot;
    return {
      ...b,
      x: lerp(a.x, b.x, t),
      y: lerp(a.y, b.y, t),
      z: lerp(a.z, b.z, t),
      heading: lerpAngle(a.heading, b.heading, t),
      steerAngle: lerp(a.steerAngle, b.steerAngle, t),
      pitchRad: lerp(a.pitchRad, b.pitchRad, t),
      rollRad: lerp(a.rollRad, b.rollRad, t),
      wheelSpinRad: lerp(a.wheelSpinRad, b.wheelSpinRad, t),
    };
  }

  public getSnapshot(): VehiclePhysicsSnapshot {
    return this.currSnapshot;
  }

  private buildSnapshot(): VehiclePhysicsSnapshot {
    const speedKmh = Math.round(Math.abs(this.currentForwardSpeed) * 4.2);
    const ratio = Math.min(1, Math.abs(this.currentForwardSpeed) / this.stats.maxForwardSpeed);
    const gear =
      this.currentForwardSpeed < -0.5 ? 0 : Math.min(6, Math.max(1, Math.floor(ratio * 5.999) + 1));
    const gearSpan = 1 / 6;
    const gearProgress =
      gear === 0
        ? Math.min(1, ratio * 3)
        : Math.max(0, Math.min(1, (ratio - (gear - 1) * gearSpan) / gearSpan));
    const minRpm = gear <= 1 ? 1150 : 2800;
    const rpm = Math.round(minRpm + gearProgress * (7500 - minRpm) + (this.isDrifting ? 450 : 0));

    return {
      x: this.x,
      y: this.y,
      z: this.z,
      vx: this.vx,
      vy: this.vy,
      vz: this.vz,
      heading: this.heading,
      steerAngle: this.steerAngle,
      forwardSpeed: this.currentForwardSpeed,
      lateralSpeed: this.currentLateralSpeed,
      speedKmh,
      gear,
      rpm: Math.min(7900, rpm),
      isDrifting: this.isDrifting,
      driftAngleDeg: this.driftAngleDeg,
      isBraking: this.isBraking,
      isOffTrack: this.isOffTrack,
      grounded: this.grounded,
      pitchRad: this.pitchRad,
      rollRad: this.rollRad,
      wheelSpinRad: this.wheelSpinRad,
    };
  }
}
