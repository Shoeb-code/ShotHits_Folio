import { findNearestSplineSample } from '../levels/levelConfig.js';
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

export class VehiclePhysics {
  public readonly stats: VehicleStats;
  private x = 0;
  private y = 0.14;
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
  private prevForwardSpeed = 0;
  private currentForwardSpeed = 0;
  private currentLateralSpeed = 0;
  private isDrifting = false;
  private driftAngleDeg = 0;
  private isOffTrack = false;
  private isBraking = false;

  constructor(stats: VehicleStats) {
    this.stats = { ...stats };
  }

  public reset(x: number, y: number, z: number, heading: number): void {
    this.x = x;
    this.y = y + 0.12;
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
    this.prevForwardSpeed = 0;
    this.currentForwardSpeed = 0;
    this.currentLateralSpeed = 0;
    this.isDrifting = false;
    this.driftAngleDeg = 0;
    this.isOffTrack = false;
    this.isBraking = false;
  }

  public step(
    dt: number,
    input: VehicleControlInput,
    samples: SplineSample[],
    roadWidth: number,
    obstacles: Array<{ x: number; z: number; radius: number }> = [],
    opponents: Array<{ x: number; z: number; radius: number }> = []
  ): { snapshot: VehiclePhysicsSnapshot; collision: CollisionFeedback; driftScoreDelta: number } {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    const forwardX = Math.sin(this.heading);
    const forwardZ = Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);

    // Project velocity onto vehicle local axes
    let forwardSpeed = this.vx * forwardX + this.vz * forwardZ;
    let lateralSpeed = this.vx * rightX + this.vz * rightZ;
    this.prevForwardSpeed = forwardSpeed;

    const throttle = Math.max(0, Math.min(1, input.throttle));
    const brake = Math.max(0, Math.min(1, input.brake));
    const targetSteer = Math.max(-1, Math.min(1, input.steer));

    // Speed-dependent steering response + return to center
    const steerLerpSpeed = targetSteer === 0 ? 10 : 7.5;
    const speedSteerFactor = 1 - 0.38 * Math.min(1, Math.abs(forwardSpeed) / this.stats.maxForwardSpeed);
    const scaledTargetSteer = targetSteer * speedSteerFactor;
    this.steerAngle += (scaledTargetSteer - this.steerAngle) * Math.min(1, clampedDt * steerLerpSpeed);

    // Track surface query
    const nearest = findNearestSplineSample(samples, this.x, this.z);
    const halfRoad = roadWidth * 0.5;
    this.isOffTrack = Math.abs(nearest.lateralOffset) > halfRoad + 0.5;

    // Speed-dependent torque curve (strong low-end launch, smooth taper at top speed)
    const speedRatio = Math.max(0, forwardSpeed / this.stats.maxForwardSpeed);
    const torqueCurve = 1.15 - 0.58 * speedRatio * speedRatio;
    const surfaceAccelScale = this.isOffTrack ? 0.65 : 1.0;

    this.isBraking = brake > 0.05 || input.handbrake;

    if (throttle > 0) {
      forwardSpeed += this.stats.acceleration * torqueCurve * throttle * surfaceAccelScale * clampedDt;
    }
    if (brake > 0) {
      if (forwardSpeed > 1.5) {
        forwardSpeed -= this.stats.brakingForce * brake * clampedDt;
      } else {
        // Reverse gear
        forwardSpeed -= this.stats.brakingForce * 0.55 * brake * clampedDt;
      }
    }
    if (input.handbrake && Math.abs(forwardSpeed) > 3) {
      forwardSpeed *= Math.pow(0.68, clampedDt);
    }

    // Natural aerodynamic + rolling resistance
    if (throttle === 0 && brake === 0) {
      const drag = this.isOffTrack ? 0.25 : 0.62;
      forwardSpeed *= Math.pow(drag, clampedDt);
    } else if (this.isOffTrack) {
      forwardSpeed *= Math.pow(0.45, clampedDt);
    }

    const effectiveMaxForward = this.isOffTrack
      ? this.stats.maxForwardSpeed * 0.64
      : this.stats.maxForwardSpeed;
    forwardSpeed = Math.max(this.stats.maxReverseSpeed, Math.min(effectiveMaxForward, forwardSpeed));

    // Yaw rate based on forward velocity & handbrake drift slip
    const minTurnSpeedScale = Math.min(1, Math.abs(forwardSpeed) / 7.5);
    const dirSign = forwardSpeed >= -0.4 ? 1 : -1;
    const yawAuthority = input.handbrake ? this.stats.driftControl : this.stats.handlingSensitivity;
    this.heading += this.steerAngle * yawAuthority * minTurnSpeedScale * dirSign * clampedDt;

    // Update lateral slip: handbrake or hard high-speed turns allow controlled slide
    const updatedFx = Math.sin(this.heading);
    const updatedFz = Math.cos(this.heading);
    const updatedRx = Math.cos(this.heading);
    const updatedRz = -Math.sin(this.heading);

    // Preserve momentum across heading rotation (creates authentic drift slip!)
    const prevWorldVx = forwardX * forwardSpeed + rightX * lateralSpeed;
    const prevWorldVz = forwardZ * forwardSpeed + rightZ * lateralSpeed;
    forwardSpeed = prevWorldVx * updatedFx + prevWorldVz * updatedFz;
    lateralSpeed = prevWorldVx * updatedRx + prevWorldVz * updatedRz;

    const lateralGrip = input.handbrake
      ? 1.9
      : this.isOffTrack
        ? this.stats.tireGrip * 0.52
        : this.stats.tireGrip;
    lateralSpeed *= Math.exp(-lateralGrip * clampedDt);

    // Reconstruct world velocity
    this.vx = updatedFx * forwardSpeed + updatedRx * lateralSpeed;
    this.vz = updatedFz * forwardSpeed + updatedRz * lateralSpeed;

    // Integrate horizontal displacement
    this.x += this.vx * clampedDt;
    this.z += this.vz * clampedDt;

    // Gravity & terrain suspension grounding
    const groundQuery = findNearestSplineSample(samples, this.x, this.z);
    const targetGroundY = groundQuery.sample.y + 0.12;
    this.vy -= 26 * clampedDt; // gravity
    this.y += this.vy * clampedDt;
    if (this.y <= targetGroundY) {
      this.y = targetGroundY;
      if (this.vy < 0) this.vy = 0;
      this.grounded = true;
    } else {
      this.grounded = this.y - targetGroundY < 0.25;
    }

    // Collisions: guardrails, track obstacles, AI opponents
    let collision: CollisionFeedback = { type: 'none', intensity: 0 };
    const barrierLimit = halfRoad + 3.2;

    if (Math.abs(groundQuery.lateralOffset) > barrierLimit) {
      const sign = Math.sign(groundQuery.lateralOffset);
      const rx = groundQuery.sample.tz;
      const rz = -groundQuery.sample.tx;
      const penetration = Math.abs(groundQuery.lateralOffset) - barrierLimit;
      this.x -= sign * rx * penetration;
      this.z -= sign * rz * penetration;

      const impactSpeed = Math.abs(forwardSpeed);
      this.vx *= 0.58;
      this.vz *= 0.58;
      forwardSpeed *= 0.58;
      // Nudge heading gently parallel to track to avoid getting stuck nose-in
      const tangentHeading = Math.atan2(groundQuery.sample.tx, groundQuery.sample.tz);
      const angleDiff = Math.atan2(Math.sin(tangentHeading - this.heading), Math.cos(tangentHeading - this.heading));
      this.heading += angleDiff * 0.28;
      collision = { type: 'barrier', intensity: Math.min(1, impactSpeed / 30) };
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
        this.vx *= 0.48;
        this.vz *= 0.48;
        forwardSpeed *= 0.48;
        collision = { type: 'obstacle', intensity: Math.min(1, speedBefore / 25) };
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
        this.vx = this.vx * 0.72 + nx * 6;
        this.vz = this.vz * 0.72 + nz * 6;
        collision = { type: 'opponent', intensity: Math.min(1, speedBefore / 32) };
      }
    }

    // Drift detection & controlled drift scoring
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

    // Suspension weight transfer (pitch under accel/brake + lateral roll + terrain slope)
    const accelG = (forwardSpeed - this.prevForwardSpeed) / clampedDt;
    const targetPitch = Math.max(-0.08, Math.min(0.08, -accelG * 0.0022)) - groundQuery.sample.ty * 0.9;
    const targetRoll = Math.max(-0.09, Math.min(0.09, -lateralSpeed * 0.008 - this.steerAngle * 0.035));
    this.pitchRad += (targetPitch - this.pitchRad) * Math.min(1, clampedDt * 9);
    this.rollRad += (targetRoll - this.rollRad) * Math.min(1, clampedDt * 9);
    this.wheelSpinRad += forwardSpeed * clampedDt * 2.2;

    this.currentForwardSpeed = forwardSpeed;
    this.currentLateralSpeed = lateralSpeed;

    return {
      snapshot: this.getSnapshot(),
      collision,
      driftScoreDelta,
    };
  }

  public recoverToTrack(samples: SplineSample[]): void {
    const nearest = findNearestSplineSample(samples, this.x, this.z);
    const heading = Math.atan2(nearest.sample.tx, nearest.sample.tz);
    this.reset(nearest.sample.x, nearest.sample.y, nearest.sample.z, heading);
  }

  public getSnapshot(): VehiclePhysicsSnapshot {
    const speedKmh = Math.round(Math.abs(this.currentForwardSpeed) * 4.2);
    const ratio = Math.min(1, Math.abs(this.currentForwardSpeed) / this.stats.maxForwardSpeed);
    const gear = this.currentForwardSpeed < -0.5 ? 0 : Math.min(6, Math.max(1, Math.floor(ratio * 5.99) + 1));
    const gearSpan = 1 / 6;
    const gearProgress = gear === 0 ? ratio : (ratio % gearSpan) / gearSpan;
    const rpm = Math.round(1150 + gearProgress * 6200 + (this.isDrifting ? 650 : 0));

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
