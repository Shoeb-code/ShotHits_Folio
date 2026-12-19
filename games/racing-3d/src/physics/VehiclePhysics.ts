import {
  CollisionResponseSystem,
  TrackBoundaryManager,
  type CarBodyState,
  type CollisionResolution,
  type DynamicObstacleBody,
} from '../collision/CollisionSystem.js';
import {
  projectOntoTrackSpline,
  resolveTrackSurface,
} from '../levels/levelConfig.js';
import type {
  RaceLevel,
  SplineSample,
  TrackSurfaceType,
  VehicleControlInput,
  VehiclePhysicsSnapshot,
  VehicleStats,
} from '../types.js';

export type CollisionFeedback = CollisionResolution;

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
  private surface: TrackSurfaceType = 'asphalt';
  private isBraking = false;
  private integrity = 100;
  private instability = 0;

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
    this.surface = 'asphalt';
    this.isBraking = false;
    this.integrity = 100;
    this.instability = 0;
    this.currSnapshot = this.buildSnapshot();
    this.prevSnapshot = this.currSnapshot;
  }

  public getBodyState(): CarBodyState {
    return {
      id: 'player',
      x: this.x,
      z: this.z,
      vx: this.vx,
      vz: this.vz,
      heading: this.heading,
      mass: 1.15,
      radius: 1.35,
      isPlayer: true,
    };
  }

  public applyExternalImpulse(
    sepX: number,
    sepZ: number,
    impulseX: number,
    impulseZ: number,
    yawKick: number,
    damageAmount: number,
    instabilityAdd: number
  ): void {
    this.x += sepX;
    this.z += sepZ;
    this.vx += impulseX;
    this.vz += impulseZ;
    this.heading += yawKick;
    this.integrity = Math.max(25, this.integrity - damageAmount);
    this.instability = Math.min(1, this.instability + instabilityAdd);

    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const rx = Math.cos(this.heading);
    const rz = -Math.sin(this.heading);
    this.currentForwardSpeed = this.vx * fx + this.vz * fz;
    this.currentLateralSpeed = this.vx * rx + this.vz * rz;
    this.currSnapshot = this.buildSnapshot();
  }

  public step(
    dt: number,
    input: VehicleControlInput,
    samples: SplineSample[],
    roadWidthOrLevel: number | RaceLevel,
    obstacles: Array<DynamicObstacleBody | { id?: string; x: number; z: number; radius: number }> = [],
    opponents: CarBodyState[] = [],
    collisionSystem?: CollisionResponseSystem
  ): {
    snapshot: VehiclePhysicsSnapshot;
    collision: CollisionFeedback;
    driftScoreDelta: number;
    opponentImpulses: Array<{
      id: string;
      sepX: number;
      sepZ: number;
      impulseX: number;
      impulseZ: number;
      yawKick: number;
      intensity: number;
    }>;
  } {
    this.prevSnapshot = this.currSnapshot;

    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    const roadWidth = typeof roadWidthOrLevel === 'number' ? roadWidthOrLevel : roadWidthOrLevel.roadWidth;
    const levelObj = typeof roadWidthOrLevel === 'number' ? null : roadWidthOrLevel;

    // Slowly recover chassis stability after heavy impacts
    if (this.instability > 0) {
      this.instability = Math.max(0, this.instability - clampedDt * 1.45);
    }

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

    // Smooth steering angle with high-speed stability
    const steerRate = targetSteer === 0 ? 11.5 : 8.2;
    const speedSteerLimit = 1 - 0.38 * Math.min(1, Math.abs(forwardSpeed) / this.stats.maxForwardSpeed);
    const scaledTarget = targetSteer * speedSteerLimit;
    this.steerAngle += (scaledTarget - this.steerAngle) * (1 - Math.exp(-steerRate * clampedDt));

    const roadProj = projectOntoTrackSpline(samples, this.x, this.z);
    const surfaceInfo = levelObj
      ? resolveTrackSurface(levelObj, roadProj.segmentIndex, samples.length, roadProj.lateralOffset)
      : (() => {
          const halfRoad = roadWidth * 0.5;
          const absLat = Math.abs(roadProj.lateralOffset);
          if (absLat > halfRoad + 3.25) {
            return { surface: 'grass' as TrackSurfaceType, gripMultiplier: 0.58, dragRate: 0.72, accelEfficiency: 0.74 };
          }
          if (absLat > halfRoad + 1.35) {
            return { surface: 'shoulder' as TrackSurfaceType, gripMultiplier: 0.74, dragRate: 0.38, accelEfficiency: 0.86 };
          }
          if (absLat > halfRoad) {
            return { surface: 'curb' as TrackSurfaceType, gripMultiplier: 0.9, dragRate: 0.1, accelEfficiency: 0.97 };
          }
          return { surface: 'asphalt' as TrackSurfaceType, gripMultiplier: 1.0, dragRate: 0, accelEfficiency: 1.0 };
        })();

    this.surface = surfaceInfo.surface;
    this.isOffTrack = surfaceInfo.surface === 'grass';

    // Progressive sports-car torque curve (crisp 0-100 km/h punch + clean pull past 200 km/h)
    const speedRatio = Math.max(0, forwardSpeed / this.stats.maxForwardSpeed);
    const torqueCurve = 1.24 - 0.5 * speedRatio * speedRatio;
    const integrityFactor = 0.88 + 0.12 * (this.integrity / 100);
    const surfaceAccelScale = surfaceInfo.accelEfficiency * integrityFactor;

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
      forwardSpeed *= Math.exp(-0.62 * clampedDt);
    }

    if (throttle === 0 && brake === 0) {
      forwardSpeed *= Math.exp(-(0.4 + surfaceInfo.dragRate * 0.95) * clampedDt);
    } else if (surfaceInfo.dragRate > 0) {
      forwardSpeed *= Math.exp(-surfaceInfo.dragRate * 0.42 * clampedDt);
    }

    const effectiveMax = (this.surface === 'grass'
      ? this.stats.maxForwardSpeed * 0.78
      : this.surface === 'shoulder'
        ? this.stats.maxForwardSpeed * 0.9
        : this.stats.maxForwardSpeed) * integrityFactor;
    forwardSpeed = Math.max(this.stats.maxReverseSpeed, Math.min(effectiveMax, forwardSpeed));

    // Yaw rate scaled by forward velocity & stability
    const turnScale = Math.min(1, Math.abs(forwardSpeed) / 6.5);
    const dirSign = forwardSpeed >= -0.4 ? 1 : -1;
    const yawAuth = input.handbrake ? this.stats.driftControl : this.stats.handlingSensitivity;
    this.heading += this.steerAngle * yawAuth * turnScale * dirSign * clampedDt;

    const uFx = Math.sin(this.heading);
    const uFz = Math.cos(this.heading);
    const uRx = Math.cos(this.heading);
    const uRz = -Math.sin(this.heading);

    // Project world velocity into updated car frame -> authentic lateral tire slip
    const worldVx = forwardX * forwardSpeed + rightX * lateralSpeed;
    const worldVz = forwardZ * forwardSpeed + rightZ * lateralSpeed;
    forwardSpeed = worldVx * uFx + worldVz * uFz;
    lateralSpeed = worldVx * uRx + worldVz * uRz;

    const brakeGripPenalty = brake > 0.45 && Math.abs(this.steerAngle) > 0.35 ? 0.78 : 1.0;
    const instabilityPenalty = 1 - this.instability * 0.42;
    const baseLatGrip = input.handbrake
      ? 1.95
      : this.stats.tireGrip * surfaceInfo.gripMultiplier * brakeGripPenalty * instabilityPenalty;
    lateralSpeed *= Math.exp(-baseLatGrip * clampedDt);

    this.vx = uFx * forwardSpeed + uRx * lateralSpeed;
    this.vz = uFz * forwardSpeed + uRz * lateralSpeed;

    this.x += this.vx * clampedDt;
    this.z += this.vz * clampedDt;

    // Continuous track surface height + critically-damped vertical contact
    const groundProj = projectOntoTrackSpline(samples, this.x, this.z);
    const targetGroundY = groundProj.y + 0.08;
    const heightError = targetGroundY - this.y;

    if (this.y > targetGroundY + 0.14) {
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
      const verticalAlpha = 1 - Math.exp(-22 * clampedDt);
      this.y += heightError * verticalAlpha;
      this.vy = 0;
      this.grounded = true;
    }

    // 1. Unified TrackBoundaryManager (prevents driving onto grass outside curbs!)
    let bestCollision: CollisionFeedback = {
      type: 'none',
      zone: 'none',
      intensity: 0,
      damageAmount: 0,
      instabilityAdd: 0,
    };

    const boundaryMgr = new TrackBoundaryManager(roadWidth);
    const clampRes = boundaryMgr.resolveBoundary(this.x, this.z, this.vx, this.vz, this.heading, samples);
    if (clampRes.x !== this.x || clampRes.z !== this.z) {
      this.x = clampRes.x;
      this.z = clampRes.z;
      this.vx = clampRes.vx;
      this.vz = clampRes.vz;
      this.heading = clampRes.heading;
      forwardSpeed = this.vx * Math.sin(this.heading) + this.vz * Math.cos(this.heading);
      lateralSpeed = this.vx * Math.cos(this.heading) + this.vz * -Math.sin(this.heading);
      if (clampRes.collided) {
        bestCollision = {
          type: 'barrier',
          zone: 'side',
          intensity: clampRes.intensity,
          damageAmount: clampRes.intensity * 4.5,
          instabilityAdd: clampRes.intensity * 0.2,
        };
      }
    }

    // 2. CollisionResponseSystem: Obstacles (rocks, barriers, crossing bots) + Opponents
    const colSys = collisionSystem ?? new CollisionResponseSystem();
    const opponentImpulses: Array<{
      id: string;
      sepX: number;
      sepZ: number;
      impulseX: number;
      impulseZ: number;
      yawKick: number;
      intensity: number;
    }> = [];

    for (let i = 0; i < obstacles.length; i++) {
      const raw = obstacles[i];
      const obBody: DynamicObstacleBody =
        'kind' in raw
          ? raw
          : {
              id: raw.id ?? `obs-${i}`,
              kind: 'barrier',
              sampleIndex: 0,
              baseX: raw.x,
              baseY: 0,
              baseZ: raw.z,
              rightX: 1,
              rightZ: 0,
              heading: 0,
              baseLateral: 0,
              patrolAmplitude: 0,
              patrolSpeed: 0,
              phaseOffset: 0,
              warningAheadSamples: 8,
              x: raw.x,
              y: 0,
              z: raw.z,
              vx: 0,
              vz: 0,
              radius: raw.radius,
              phase: 0,
            };

      const obRes = colSys.resolveCarVsObstacle(this.getBodyState(), obBody);
      if (obRes.collided) {
        this.x += obRes.sepX;
        this.z += obRes.sepZ;
        this.vx += obRes.impulseX;
        this.vz += obRes.impulseZ;
        this.heading += obRes.yawKick;
        forwardSpeed = this.vx * Math.sin(this.heading) + this.vz * Math.cos(this.heading);
        lateralSpeed = this.vx * Math.cos(this.heading) + this.vz * -Math.sin(this.heading);
        if (obRes.intensity > bestCollision.intensity) {
          const dmg = obRes.intensity * (obBody.kind === 'rock' ? 9 : 6);
          const instab = obRes.intensity * 0.45;
          this.integrity = Math.max(25, this.integrity - dmg);
          this.instability = Math.min(1, this.instability + instab);
          bestCollision = {
            type: 'obstacle',
            zone: obRes.zone,
            obstacleKind: obBody.kind,
            intensity: obRes.intensity,
            damageAmount: dmg,
            instabilityAdd: instab,
          };
        }
      }
    }

    for (const opp of opponents) {
      const pairRes = colSys.resolveCarPair(this.getBodyState(), opp);
      if (pairRes.collided) {
        this.x += pairRes.sepAx;
        this.z += pairRes.sepAz;
        this.vx += pairRes.impulseAx;
        this.vz += pairRes.impulseAz;
        this.heading += pairRes.yawKickA;
        forwardSpeed = this.vx * Math.sin(this.heading) + this.vz * Math.cos(this.heading);
        lateralSpeed = this.vx * Math.cos(this.heading) + this.vz * -Math.sin(this.heading);

        opponentImpulses.push({
          id: opp.id,
          sepX: pairRes.sepBx,
          sepZ: pairRes.sepBz,
          impulseX: pairRes.impulseBx,
          impulseZ: pairRes.impulseBz,
          yawKick: pairRes.yawKickB,
          intensity: pairRes.intensity,
        });

        if (pairRes.intensity > bestCollision.intensity) {
          const dmg = pairRes.intensity * (pairRes.zoneA === 'front' ? 6.5 : 3.5);
          const instab = pairRes.intensity * (pairRes.zoneA === 'side' ? 0.52 : 0.32);
          this.integrity = Math.max(25, this.integrity - dmg);
          this.instability = Math.min(1, this.instability + instab);
          bestCollision = {
            type: 'opponent',
            zone: pairRes.zoneA,
            intensity: pairRes.intensity,
            damageAmount: dmg,
            instabilityAdd: instab,
            opponentId: opp.id,
          };
        }
      }
    }

    // Re-clamp against outer steel guardrail AFTER collisions (keeps car inside barrier without stopping on curbs!)
    const postClamp = boundaryMgr.resolveBoundary(this.x, this.z, this.vx, this.vz, this.heading, samples);
    if (postClamp.x !== this.x || postClamp.z !== this.z) {
      this.x = postClamp.x;
      this.z = postClamp.z;
      this.vx = postClamp.vx;
      this.vz = postClamp.vz;
      forwardSpeed = this.vx * Math.sin(this.heading) + this.vz * Math.cos(this.heading);
      lateralSpeed = this.vx * Math.cos(this.heading) + this.vz * -Math.sin(this.heading);
    }

    // Controlled drift state
    const slipRad = Math.atan2(Math.abs(lateralSpeed), Math.max(4, Math.abs(forwardSpeed)));
    this.driftAngleDeg = Math.round((slipRad * 180) / Math.PI);
    this.isDrifting =
      this.grounded &&
      Math.abs(forwardSpeed) > 13 &&
      this.driftAngleDeg >= 11 &&
      this.driftAngleDeg <= 62 &&
      this.surface !== 'grass';

    const driftScoreDelta = this.isDrifting
      ? Math.round(Math.abs(forwardSpeed) * (this.driftAngleDeg / 18) * clampedDt * 18)
      : 0;

    const instantAccel = bestCollision.type === 'none' ? (forwardSpeed - prevSpeed) / clampedDt : 0;
    this.smoothedAccelG +=
      (Math.max(-34, Math.min(34, instantAccel)) - this.smoothedAccelG) *
      (1 - Math.exp(-8.5 * clampedDt));

    // Gentle suspension rumble ONLY on physical curbs & light high-speed road texture
    const curbRumble =
      this.surface === 'curb' && Math.abs(forwardSpeed) > 6
        ? Math.sin(this.wheelSpinRad * 2.2) * 0.012
        : 0;

    const targetPitch =
      Math.max(-0.065, Math.min(0.065, -this.smoothedAccelG * 0.0017)) -
      groundProj.ty * 0.92 +
      curbRumble;
    const targetRoll =
      Math.max(-0.08, Math.min(0.08, -lateralSpeed * 0.0065 - this.steerAngle * 0.03)) +
      curbRumble * 0.7;
    const suspAlpha = 1 - Math.exp(-10 * clampedDt);
    this.pitchRad += (targetPitch - this.pitchRad) * suspAlpha;
    this.rollRad += (targetRoll - this.rollRad) * suspAlpha;
    // Exact SI rolling angular velocity: omega = v / wheelRadius (0.34m tire radius)
    this.wheelSpinRad += (forwardSpeed / 0.34) * clampedDt;

    this.currentForwardSpeed = forwardSpeed;
    this.currentLateralSpeed = lateralSpeed;
    this.currSnapshot = this.buildSnapshot();

    return {
      snapshot: this.currSnapshot,
      collision: bestCollision,
      driftScoreDelta,
      opponentImpulses,
    };
  }

  public recoverToTrack(samples: SplineSample[]): void {
    const proj = projectOntoTrackSpline(samples, this.x, this.z);
    const heading = Math.atan2(proj.tx, proj.tz);
    const savedIntegrity = this.integrity;
    this.reset(proj.x, proj.y, proj.z, heading);
    this.integrity = savedIntegrity;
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
    // True SI conversion: 1 world unit = 1 meter -> m/s * 3.6 = km/h (200 km/h = 55.56 m/s)
    const speedKmh = Math.round(Math.abs(this.currentForwardSpeed) * 3.6);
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
      surface: this.surface,
      integrity: Math.round(this.integrity),
      instability: this.instability,
      grounded: this.grounded,
      pitchRad: this.pitchRad,
      rollRad: this.rollRad,
      wheelSpinRad: this.wheelSpinRad,
    };
  }
}
