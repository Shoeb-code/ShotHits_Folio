import type {
  BalanceLevelDefinition,
  BalanceTelemetry,
  PlatformSpec,
  RobotPhysicsState,
} from '../types.js';
import { BalanceController } from './BalanceController.js';

export interface PlatformRuntime {
  spec: PlatformSpec;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  pitchRad: number;
  rollRad: number;
  yawRad: number;
  prevYawRad: number;
  weightRollRad: number;
  weightRollVel: number;
  collapseTriggered: boolean;
  collapseTimer: number;
  collapsed: boolean;
  collapseFallOffset: number;
}

export interface PhysicsStepInput {
  moveX: number; // -1..1
  moveZ: number; // -1..1
  balanceInput: number; // -1..1 (Q/E)
  jumpRequested: boolean;
  controlSensitivity?: number;
}

export interface PhysicsStepEvents {
  landed: boolean;
  jumped: boolean;
  sprung: boolean;
  standingPlatform: PlatformRuntime | null;
  telemetry: BalanceTelemetry;
  fellOutOfBounds: boolean;
}

export const FIXED_DT = 1 / 120;
const ROBOT_HALF_RADIUS = 0.28;
const FOOT_OFFSET_X = 0.17;
const JUMP_SPEED = 10.6;
const MAX_WALK_SPEED = 7.4;

export interface PhysicsDiagnostics {
  pitch: number;
  roll: number;
  angularVelocity: number;
  linearVelocity: { x: number; y: number; z: number };
  grounded: boolean;
  leftFootContact: boolean;
  rightFootContact: boolean;
  physicalState: RobotPhysicsState['physicalState'];
  currentPlatform: string | null;
  balanceError: number;
  appliedTorque: number;
}

export class PhysicsManager {
  public readonly balance = new BalanceController();
  public platforms: PlatformRuntime[] = [];
  public state: RobotPhysicsState;
  private level!: BalanceLevelDefinition;
  private simTime = 0;
  private accumulator = 0;
  private landedTimer = 0;
  private respawnTimer = 0;
  private lastTelemetry: BalanceTelemetry = {
    stabilityPct: 100,
    status: 'stable',
    rollAngle: 0,
    balanceError: 0,
    appliedTorque: 0,
    centerOfMassOffset: 0,
    tippingOver: false,
  };

  constructor(level: BalanceLevelDefinition) {
    this.state = this.makeInitialState(level);
    this.loadLevel(level);
  }

  private makeInitialState(level: BalanceLevelDefinition): RobotPhysicsState {
    return {
      x: level.spawn.x,
      y: level.spawn.y,
      z: level.spawn.z,
      vx: 0,
      vy: 0,
      vz: 0,
      mass: 1.0,
      rollAngle: 0,
      rollVelocity: 0,
      pitchAngle: 0,
      pitchVelocity: 0,
      grounded: false,
      leftFootContact: false,
      rightFootContact: false,
      physicalState: 'GROUNDED_STABLE',
      standingPlatformId: null,
      surfaceFriction: 0.85,
      coyoteTimer: 0,
    };
  }

  public loadLevel(level: BalanceLevelDefinition): void {
    this.level = level;
    this.simTime = 0;
    this.accumulator = 0;
    this.balance.reset();
    this.state = this.makeInitialState(level);
    this.platforms = level.platforms.map((spec) => ({
      spec,
      x: spec.position.x,
      y: spec.position.y,
      z: spec.position.z,
      prevX: spec.position.x,
      prevY: spec.position.y,
      prevZ: spec.position.z,
      pitchRad: ((spec.slopePitchDeg ?? 0) * Math.PI) / 180,
      rollRad: 0,
      yawRad: 0,
      prevYawRad: 0,
      weightRollRad: 0,
      weightRollVel: 0,
      collapseTriggered: false,
      collapseTimer: 0,
      collapsed: false,
      collapseFallOffset: 0,
    }));
  }

  public respawnAt(x: number, y: number, z: number): void {
    this.balance.reset();
    this.respawnTimer = 0.2;
    this.landedTimer = 0;
    this.state = {
      ...this.makeInitialState(this.level),
      x,
      y,
      z,
      physicalState: 'RESPAWNING',
    };
    // Restore any collapsed platforms so checkpoint recovery is always fair
    for (const p of this.platforms) {
      p.collapseTriggered = false;
      p.collapseTimer = 0;
      p.collapsed = false;
      p.collapseFallOffset = 0;
      p.weightRollRad = 0;
      p.weightRollVel = 0;
    }
  }

  public stepFrame(frameDt: number, input: PhysicsStepInput): PhysicsStepEvents {
    const clampedDt = Math.min(Math.max(frameDt, 0), 0.05);
    this.accumulator += clampedDt;

    let latestEvents: PhysicsStepEvents = {
      landed: false,
      jumped: false,
      sprung: false,
      standingPlatform: null,
      telemetry: {
        stabilityPct: 100,
        status: 'stable',
        rollAngle: this.state.rollAngle,
        balanceError: 0,
        appliedTorque: 0,
        centerOfMassOffset: 0,
        tippingOver: false,
      },
      fellOutOfBounds: false,
    };

    let jumpConsumed = false;
    while (this.accumulator >= FIXED_DT) {
      const sub = this.stepFixed(FIXED_DT, {
        ...input,
        jumpRequested: input.jumpRequested && !jumpConsumed,
      });
      if (sub.jumped) jumpConsumed = true;
      latestEvents = {
        ...sub,
        landed: latestEvents.landed || sub.landed,
        jumped: latestEvents.jumped || sub.jumped,
        sprung: latestEvents.sprung || sub.sprung,
      };
      this.accumulator -= FIXED_DT;
    }

    return latestEvents;
  }

  public stepFixed(dt: number, input: PhysicsStepInput): PhysicsStepEvents {
    this.simTime += dt;
    const s = this.state;
    const prevY = s.y;

    // 1. Update all kinematic / dynamic platform transforms
    for (const p of this.platforms) {
      p.prevX = p.x;
      p.prevY = p.y;
      p.prevZ = p.z;
      p.prevYawRad = p.yawRad;

      const sp = p.spec;
      if (sp.moveOffset && sp.moveSpeed) {
        const sVal = Math.sin(this.simTime * sp.moveSpeed);
        p.x = sp.position.x + sp.moveOffset.x * sVal;
        p.y = sp.position.y + sp.moveOffset.y * sVal;
        p.z = sp.position.z + sp.moveOffset.z * sVal;
      }
      if (sp.rotateSpeed) {
        p.yawRad = this.simTime * sp.rotateSpeed;
      }
      if (sp.tiltAmplitudeDeg && sp.tiltSpeed) {
        const rad = (sp.tiltAmplitudeDeg * Math.PI) / 180;
        const osc = Math.sin(this.simTime * sp.tiltSpeed) * rad;
        if (sp.tiltAxis === 'x') p.pitchRad = ((sp.slopePitchDeg ?? 0) * Math.PI) / 180 + osc;
        else p.rollRad = osc + p.weightRollRad;
      } else if (sp.kind === 'tilting') {
        p.rollRad = p.weightRollRad;
      }
      if (sp.swingAmplitudeDeg && sp.swingSpeed) {
        const rad = (sp.swingAmplitudeDeg * Math.PI) / 180;
        p.rollRad = Math.sin(this.simTime * sp.swingSpeed) * rad;
      }
      if (sp.kind === 'floating' && !sp.moveOffset) {
        p.y = sp.position.y + Math.sin(this.simTime * 1.4 + sp.position.x * 0.3) * 0.14;
      }
      if (sp.kind === 'collapsing' && p.collapseTriggered && !p.collapsed) {
        p.collapseTimer += dt;
        const limit = sp.collapseDelaySec ?? 1.05;
        if (p.collapseTimer >= limit) {
          p.collapsed = true;
        }
      }
      if (p.collapsed && p.collapseFallOffset < 16) {
        p.collapseFallOffset += 18 * dt;
      }
    }

    // 2. Carry robot with currently standing moving/rotating platform
    if (s.grounded && s.standingPlatformId) {
      const host = this.platforms.find((p) => p.spec.id === s.standingPlatformId);
      if (host && !host.collapsed) {
        s.x += host.x - host.prevX;
        s.y += host.y - host.prevY;
        s.z += host.z - host.prevZ;
        const dYaw = host.yawRad - host.prevYawRad;
        if (Math.abs(dYaw) > 1e-7) {
          const rx = s.x - host.x;
          const rz = s.z - host.z;
          const cos = Math.cos(dYaw);
          const sin = Math.sin(dYaw);
          s.x = host.x + rx * cos + rz * sin;
          s.z = host.z - rx * sin + rz * cos;
        }
      }
    }

    // 3. Horizontal acceleration, friction & momentum
    const sens = input.controlSensitivity ?? 1.0;
    const friction = s.grounded ? s.surfaceFriction : 0.32;
    const targetVx = input.moveX * MAX_WALK_SPEED * sens;
    const targetVz = input.moveZ * MAX_WALK_SPEED * sens;
    const accelRate = (s.grounded ? 26 : 11) * (0.35 + friction * 0.65);

    const dvx = targetVx - s.vx;
    const dvz = targetVz - s.vz;
    const maxStepV = accelRate * dt;
    s.vx += Math.abs(dvx) <= maxStepV ? dvx : Math.sign(dvx) * maxStepV;
    s.vz += Math.abs(dvz) <= maxStepV ? dvz : Math.sign(dvz) * maxStepV;

    // Wind force (e.g. Sky Islands Wind Challenge)
    if (this.level.windForceX !== 0) {
      s.vx += (this.level.windForceX / s.mass) * dt;
    }

    // Slope downhill pull
    const currentHost = s.standingPlatformId
      ? this.platforms.find((p) => p.spec.id === s.standingPlatformId) ?? null
      : null;
    if (s.grounded && currentHost) {
      if (Math.abs(currentHost.pitchRad) > 0.01) {
        s.vz -= Math.sin(currentHost.pitchRad) * 9.5 * dt;
      }
      if (Math.abs(currentHost.rollRad) > 0.01) {
        s.vx += Math.sin(currentHost.rollRad) * 7.2 * dt;
      }
    }

    // Linear damping when no input
    if (Math.abs(input.moveX) < 0.05 && s.grounded) {
      s.vx *= Math.max(0, 1 - friction * 7.5 * dt);
    }
    if (Math.abs(input.moveZ) < 0.05 && s.grounded) {
      s.vz *= Math.max(0, 1 - friction * 7.5 * dt);
    }

    // 4. Jump with brief coyote-time forgiveness
    let jumped = false;
    if (s.grounded) s.coyoteTimer = 0.1;
    else s.coyoteTimer = Math.max(0, s.coyoteTimer - dt);

    if (input.jumpRequested && s.coyoteTimer > 0) {
      s.vy = JUMP_SPEED;
      s.grounded = false;
      s.standingPlatformId = null;
      s.coyoteTimer = 0;
      jumped = true;
    }

    // 5. Gravity integration
    s.vy += this.level.gravity * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;

    // 6. Ground contact & swept platform collision
    let landed = false;
    let sprung = false;
    let standingPlatform: PlatformRuntime | null = null;
    let edgeOverhangRatio = 0;
    const wasGrounded = s.grounded;

    s.grounded = false;
    s.leftFootContact = false;
    s.rightFootContact = false;
    s.standingPlatformId = null;

    for (const p of this.platforms) {
      if (p.collapsed) continue;

      // Map robot XZ into platform's local rotated frame
      const dx = s.x - p.x;
      const dz = s.z - p.z;
      const cos = Math.cos(-p.yawRad);
      const sin = Math.sin(-p.yawRad);
      const localX = dx * cos + dz * sin;
      const localZ = -dx * sin + dz * cos;

      const platHalfW = p.spec.size.x * 0.5;
      const platHalfL = p.spec.size.z * 0.5;
      const halfW = platHalfW + ROBOT_HALF_RADIUS * 0.55;
      const halfL = platHalfL + ROBOT_HALF_RADIUS * 0.55;

      if (Math.abs(localX) <= halfW && Math.abs(localZ) <= halfL) {
        // Compute exact top surface Y accounting for slope/tilt
        const topY =
          p.y +
          p.spec.size.y * 0.5 +
          Math.tan(p.pitchRad) * localZ -
          Math.tan(p.rollRad) * localX;

        if (s.vy <= 0.6 && prevY >= topY - 0.24 && s.y <= topY + 0.06) {
          s.y = topY;
          if (!wasGrounded && s.vy < -2.2) {
            landed = true;
            this.landedTimer = 0.14;
          }

          if (p.spec.kind === 'spring') {
            s.vy = p.spec.springImpulse ?? 15.2;
            s.grounded = false;
            sprung = true;
          } else {
            s.vy = 0;
            s.grounded = true;
            s.leftFootContact = Math.abs(localX - FOOT_OFFSET_X) <= platHalfW + 0.08;
            s.rightFootContact = Math.abs(localX + FOOT_OFFSET_X) <= platHalfW + 0.08;
            s.standingPlatformId = p.spec.id;
            s.surfaceFriction = p.spec.friction ?? (p.spec.kind === 'ice' ? 0.16 : 0.85);
            standingPlatform = p;

            if (p.spec.kind === 'collapsing' && !p.collapseTriggered) {
              p.collapseTriggered = true;
            }
            // Weight-reactive tilting when standing off-center on tilting platforms
            if (p.spec.kind === 'tilting') {
              const weightOffset = Math.max(-1, Math.min(1, localX / Math.max(0.3, platHalfW)));
              p.weightRollVel += (weightOffset * 1.9 - p.weightRollRad * 4.5 - p.weightRollVel * 3.2) * dt;
              p.weightRollRad = Math.max(-0.28, Math.min(0.28, p.weightRollRad + p.weightRollVel * dt));
            }
            // Edge overhang only applies when a foot actually overhangs the platform edge
            if (!s.leftFootContact || !s.rightFootContact) {
              edgeOverhangRatio = Math.max(-1, Math.min(1, localX / Math.max(0.25, platHalfW)));
            }
          }
          break;
        }
      }
    }

    // Spring unloaded tilting platforms gently back to level
    for (const p of this.platforms) {
      if (p.spec.kind === 'tilting' && p.spec.id !== s.standingPlatformId) {
        p.weightRollVel += (-p.weightRollRad * 4.5 - p.weightRollVel * 3.2) * dt;
        p.weightRollRad += p.weightRollVel * dt;
      }
    }

    // 7. Smooth visual pitch response to forward/backward movement
    const targetPitch = input.moveZ * 0.12;
    s.pitchAngle += (targetPitch - s.pitchAngle) * Math.min(1, dt * 10);

    // 8. Balance physics step & explicit PhysicalBalanceState classification
    const telemetry = this.balance.step(s, {
      dt,
      moveInputX: input.moveX,
      balanceInput: input.balanceInput,
      platformRollRad: standingPlatform?.rollRad ?? 0,
      edgeOverhangRatio,
      windForceX: this.level.windForceX,
      instabilityFactor: this.level.instabilityFactor,
    });
    this.lastTelemetry = telemetry;

    if (this.respawnTimer > 0) this.respawnTimer = Math.max(0, this.respawnTimer - dt);
    if (this.landedTimer > 0) this.landedTimer = Math.max(0, this.landedTimer - dt);

    if (this.respawnTimer > 0) {
      s.physicalState = 'RESPAWNING';
    } else if (!s.grounded) {
      s.physicalState = s.vy < -5.2 || s.y < -1.5 ? 'FALLING' : 'AIRBORNE';
    } else if (telemetry.tippingOver) {
      s.physicalState = 'FALLING';
    } else if (this.landedTimer > 0) {
      s.physicalState = 'LANDED';
    } else if (telemetry.status === 'critical' || telemetry.status === 'warning') {
      const recovering = Math.sign(s.rollAngle) !== 0 && Math.sign(s.rollVelocity) === -Math.sign(s.rollAngle);
      s.physicalState = recovering ? 'RECOVERING' : 'GROUNDED_UNSTABLE';
    } else {
      s.physicalState = 'GROUNDED_STABLE';
    }

    return {
      landed,
      jumped,
      sprung,
      standingPlatform,
      telemetry,
      fellOutOfBounds: s.y < this.level.fallLimitY,
    };
  }

  public getDiagnostics(): PhysicsDiagnostics {
    const s = this.state;
    return {
      pitch: s.pitchAngle,
      roll: s.rollAngle,
      angularVelocity: s.rollVelocity,
      linearVelocity: { x: s.vx, y: s.vy, z: s.vz },
      grounded: s.grounded,
      leftFootContact: s.leftFootContact,
      rightFootContact: s.rightFootContact,
      physicalState: s.physicalState,
      currentPlatform: s.standingPlatformId,
      balanceError: this.lastTelemetry.balanceError,
      appliedTorque: this.lastTelemetry.appliedTorque,
    };
  }
}
