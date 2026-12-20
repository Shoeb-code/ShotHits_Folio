import type {
  BalanceLevelDefinition,
  BalanceTelemetry,
  CreatureSpec,
  ObstacleSpec,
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

export interface ObstacleRuntime {
  spec: ObstacleSpec;
  x: number;
  y: number;
  z: number;
  angle: number;
  angle2: number;
  pendulumAngle: number;
}

export interface CreatureRuntime {
  spec: CreatureSpec;
  x: number;
  y: number;
  z: number;
  facingYaw: number;
  rollAngle: number;
  squashY: number;
  isWarning: boolean;
  tNorm: number;
}

export interface PhysicsStepInput {
  moveX: number; // -1 (left) .. +1 (right)
  moveZ: number; // -1 (backward) .. +1 (forward)
  balanceInput: number; // -1..1 (Q/E)
  jumpRequested: boolean;
  controlSensitivity?: number;
  courseYawRad?: number; // path tangent direction
  cameraYawRad?: number; // camera viewing yaw for screen-relative left/right
}

export interface MovementVectorResult {
  worldDirX: number;
  worldDirZ: number;
  desiredYawRad: number | null;
  backingStraight: boolean;
}

export interface PhysicsStepEvents {
  landed: boolean;
  jumped: boolean;
  sprung: boolean;
  hitHazard: boolean;
  hitLabel?: string;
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
  facingYaw: number;
  worldMoveDir: { x: number; z: number };
  courseYaw: number;
  grounded: boolean;
  leftFootContact: boolean;
  rightFootContact: boolean;
  physicalState: RobotPhysicsState['physicalState'];
  currentPlatform: string | null;
  balanceError: number;
  appliedTorque: number;
}

function pointToSegmentDistXZ(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): { dist: number; nx: number; nz: number } {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq)) : 0;
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  const dist = Math.hypot(dx, dz);
  return {
    dist,
    nx: dist > 1e-4 ? dx / dist : 0,
    nz: dist > 1e-4 ? dz / dist : 1,
  };
}

function wrapAngle(a: number): number {
  let res = a;
  while (res > Math.PI) res -= Math.PI * 2;
  while (res < -Math.PI) res += Math.PI * 2;
  return res;
}

export class PhysicsManager {
  public readonly balance = new BalanceController();
  public platforms: PlatformRuntime[] = [];
  public obstacles: ObstacleRuntime[] = [];
  public creatures: CreatureRuntime[] = [];
  public state: RobotPhysicsState;
  private level!: BalanceLevelDefinition;
  private simTime = 0;
  private accumulator = 0;
  private landedTimer = 0;
  private respawnTimer = 0;
  private hitCooldown = 0;
  private lastTelemetry: BalanceTelemetry = {
    stabilityPct: 100,
    status: 'stable',
    rollAngle: 0,
    balanceError: 0,
    appliedTorque: 0,
    centerOfMassOffset: 0,
    tippingOver: false,
  };
  private lastWorldDirX = 0;
  private lastWorldDirZ = 0;
  private lastCourseYaw = 0;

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
      facingYaw: 0,
      surfaceSlopePitch: 0,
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
    this.hitCooldown = 0;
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
      yawRad: ((spec.yawDeg ?? 0) * Math.PI) / 180,
      prevYawRad: ((spec.yawDeg ?? 0) * Math.PI) / 180,
      weightRollRad: 0,
      weightRollVel: 0,
      collapseTriggered: false,
      collapseTimer: 0,
      collapsed: false,
      collapseFallOffset: 0,
    }));
    this.obstacles = level.obstacles.map((spec) => ({
      spec,
      x: spec.position.x,
      y: spec.position.y,
      z: spec.position.z,
      angle: spec.phase ?? 0,
      angle2: -(spec.phase ?? 0),
      pendulumAngle: 0,
    }));
    this.creatures = level.creatures.map((spec) => ({
      spec,
      x: spec.patrolStart.x,
      y: spec.patrolStart.y,
      z: spec.patrolStart.z,
      facingYaw: Math.atan2(spec.patrolEnd.x - spec.patrolStart.x, spec.patrolEnd.z - spec.patrolStart.z),
      rollAngle: 0,
      squashY: 1,
      isWarning: false,
      tNorm: 0,
    }));
  }

  public respawnAt(x: number, y: number, z: number): void {
    this.balance.reset();
    this.respawnTimer = 0.25;
    this.hitCooldown = 1.0;
    this.landedTimer = 0;
    // Reset dynamic phase cleanly so player never respawns inside a sweeping hazard
    this.simTime = 0;
    const routeInfo = this.getRouteProgress();
    this.state = {
      ...this.makeInitialState(this.level),
      x,
      y,
      z,
      facingYaw: routeInfo.courseYawRad,
      physicalState: 'RESPAWNING',
    };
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
      hitHazard: false,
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
        hitHazard: latestEvents.hitHazard || sub.hitHazard,
        hitLabel: sub.hitLabel ?? latestEvents.hitLabel,
      };
      this.accumulator -= FIXED_DT;
    }

    return latestEvents;
  }

  /**
   * Single shared camera-relative movement-direction controller used by keyboard, joystick & touch:
   * - After camera orbits behind robot's new heading, W (Forward) ALWAYS moves straight ahead in the view
   *   and smoothly curves along connected platform turns when walking forward!
   * - Left/Right (A/D) always moves perpendicular to camera view and turns the robot left/right cleanly.
   */
  public computeMovementDirection(
    moveX: number,
    moveZ: number,
    courseYawRad: number,
    cameraYawRad: number
  ): MovementVectorResult {
    const inputMag = Math.hypot(moveX, moveZ);
    if (inputMag <= 0.05) {
      return { worldDirX: 0, worldDirZ: 0, desiredYawRad: null, backingStraight: false };
    }

    // Use camera forward as primary frame; when pressing pure forward (W) near a path curve,
    // gently assist forward direction toward the upcoming platform tangent (within ±35°).
    const pathDelta = wrapAngle(courseYawRad - cameraYawRad);
    const forwardYaw =
      moveZ > 0.1 && Math.abs(moveX) < 0.2 && Math.abs(pathDelta) < 0.65
        ? wrapAngle(cameraYawRad + pathDelta * 0.45)
        : cameraYawRad;

    const fwdX = Math.sin(forwardYaw);
    const fwdZ = Math.cos(forwardYaw);
    const rightX = Math.cos(cameraYawRad);
    const rightZ = -Math.sin(cameraYawRad);

    const rawX = fwdX * moveZ + rightX * moveX;
    const rawZ = fwdZ * moveZ + rightZ * moveX;
    const rawLen = Math.hypot(rawX, rawZ);
    const worldDirX = rawLen > 1e-4 ? rawX / rawLen : 0;
    const worldDirZ = rawLen > 1e-4 ? rawZ / rawLen : 0;

    const backingStraight = moveZ < -0.15 && Math.abs(moveX) < 0.2;
    const desiredYawRad =
      !backingStraight && rawLen > 1e-4 ? Math.atan2(worldDirX, worldDirZ) : null;

    return { worldDirX, worldDirZ, desiredYawRad, backingStraight };
  }

  public stepFixed(dt: number, input: PhysicsStepInput): PhysicsStepEvents {
    this.simTime += dt;
    if (this.hitCooldown > 0) this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    const s = this.state;
    const prevY = s.y;

    // 1. Update platforms
    for (const p of this.platforms) {
      p.prevX = p.x;
      p.prevY = p.y;
      p.prevZ = p.z;
      p.prevYawRad = p.yawRad;

      const sp = p.spec;
      const baseYaw = ((sp.yawDeg ?? 0) * Math.PI) / 180;
      if (sp.moveOffset && sp.moveSpeed) {
        const sVal = Math.sin(this.simTime * sp.moveSpeed);
        p.x = sp.position.x + sp.moveOffset.x * sVal;
        p.y = sp.position.y + sp.moveOffset.y * sVal;
        p.z = sp.position.z + sp.moveOffset.z * sVal;
      }
      if (sp.rotateSpeed) {
        p.yawRad = baseYaw + this.simTime * sp.rotateSpeed;
      } else {
        p.yawRad = baseYaw;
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

    // 1b. Update rotating rods, hammers, pendulums, moving walls
    for (const o of this.obstacles) {
      const sp = o.spec;
      const ph = sp.phase ?? 0;
      o.angle = ph + this.simTime * sp.speed;
      o.angle2 = -ph - this.simTime * (sp.speed * 1.28);
      o.pendulumAngle = Math.sin(this.simTime * sp.speed + ph) * 1.05;
      if (sp.moveOffset) {
        const osc = Math.sin(this.simTime * sp.speed + ph);
        o.x = sp.position.x + sp.moveOffset.x * osc;
        o.y = sp.position.y + sp.moveOffset.y * osc;
        o.z = sp.position.z + sp.moveOffset.z * osc;
      } else {
        o.x = sp.position.x;
        o.y = sp.position.y;
        o.z = sp.position.z;
      }
    }

    // 1c. Update 3D creature patrols
    for (const c of this.creatures) {
      const sp = c.spec;
      const phase = sp.phase ?? 0;
      const rawCos = Math.cos(this.simTime * sp.speed + phase);
      const t = (1 - rawCos) * 0.5;
      c.tNorm = t;
      c.isWarning = sp.kind === 'rock_beast' && (t < 0.08 || t > 0.92);
      const nx = sp.patrolStart.x + (sp.patrolEnd.x - sp.patrolStart.x) * t;
      const nz = sp.patrolStart.z + (sp.patrolEnd.z - sp.patrolStart.z) * t;
      const baseY = sp.patrolStart.y + (sp.patrolEnd.y - sp.patrolStart.y) * t;
      const jumpArc =
        sp.kind === 'jumping_blob'
          ? Math.abs(Math.sin(this.simTime * sp.speed * 2 + phase)) * (sp.jumpHeight ?? 1.9)
          : sp.kind === 'flying_drone'
            ? Math.sin(this.simTime * 2.4 + phase) * 0.35
            : 0;
      const dx = nx - c.x;
      const dz = nz - c.z;
      if (Math.hypot(dx, dz) > 1e-4) {
        c.facingYaw = Math.atan2(dx, dz);
      }
      c.x = nx;
      c.y = baseY + jumpArc;
      c.z = nz;
      if (sp.kind === 'rock_beast') {
        c.rollAngle += Math.sin(this.simTime * sp.speed + phase) >= 0 ? dt * 4.8 : -dt * 4.8;
      }
      if (sp.kind === 'jumping_blob') {
        c.squashY = jumpArc < 0.25 ? 0.72 : 1.14;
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

    // 3. Unified Movement-Direction calculation (shared for keyboard, joystick & touch)
    const sens = input.controlSensitivity ?? 1.0;
    const courseYaw = input.courseYawRad ?? 0;
    const cameraYaw = input.cameraYawRad ?? courseYaw * 0.45;
    this.lastCourseYaw = courseYaw;

    const moveVec = this.computeMovementDirection(input.moveX, input.moveZ, courseYaw, cameraYaw);
    const mag = Math.min(1, Math.hypot(input.moveX, input.moveZ));
    const worldMoveX = moveVec.worldDirX * mag;
    const worldMoveZ = moveVec.worldDirZ * mag;
    this.lastWorldDirX = worldMoveX;
    this.lastWorldDirZ = worldMoveZ;

    const friction = s.grounded ? s.surfaceFriction : 0.34;
    const targetVx = worldMoveX * MAX_WALK_SPEED * sens;
    const targetVz = worldMoveZ * MAX_WALK_SPEED * sens;
    const accelRate = (s.grounded ? 26 : 12) * (0.35 + friction * 0.65);

    const dvx = targetVx - s.vx;
    const dvz = targetVz - s.vz;
    const maxStepV = accelRate * dt;
    s.vx += Math.abs(dvx) <= maxStepV ? dvx : Math.sign(dvx) * maxStepV;
    s.vz += Math.abs(dvz) <= maxStepV ? dvz : Math.sign(dvz) * maxStepV;

    if (this.level.windForceX !== 0) {
      s.vx += (this.level.windForceX / s.mass) * dt;
    }

    const currentHost = s.standingPlatformId
      ? this.platforms.find((p) => p.spec.id === s.standingPlatformId) ?? null
      : null;
    if (s.grounded && currentHost) {
      if (Math.abs(currentHost.pitchRad) > 0.01) {
        const slopeDirX = Math.sin(currentHost.yawRad);
        const slopeDirZ = Math.cos(currentHost.yawRad);
        const pull = Math.sin(currentHost.pitchRad) * 9.5 * dt;
        s.vx -= slopeDirX * pull;
        s.vz -= slopeDirZ * pull;
      }
      if (Math.abs(currentHost.rollRad) > 0.01) {
        const rollDirX = Math.cos(currentHost.yawRad);
        const rollDirZ = -Math.sin(currentHost.yawRad);
        const pull = Math.sin(currentHost.rollRad) * 7.2 * dt;
        s.vx += rollDirX * pull;
        s.vz += rollDirZ * pull;
      }
    }

    if (Math.hypot(input.moveX, input.moveZ) < 0.05 && s.grounded) {
      const damp = Math.max(0, 1 - friction * 7.5 * dt);
      s.vx *= damp;
      s.vz *= damp;
    }

    // 4. Jump with coyote-time forgiveness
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
        const topY =
          p.y +
          p.spec.size.y * 0.5 +
          Math.tan(p.pitchRad) * localZ -
          Math.tan(p.rollRad) * localX;

        if (s.vy <= 0.6 && prevY >= topY - 0.26 && s.y <= topY + 0.08) {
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
            if (p.spec.kind === 'tilting') {
              const weightOffset = Math.max(-1, Math.min(1, localX / Math.max(0.3, platHalfW)));
              p.weightRollVel += (weightOffset * 1.9 - p.weightRollRad * 4.5 - p.weightRollVel * 3.2) * dt;
              p.weightRollRad = Math.max(-0.28, Math.min(0.28, p.weightRollRad + p.weightRollVel * dt));
            }
            if (!s.leftFootContact || !s.rightFootContact) {
              edgeOverhangRatio = Math.max(-1, Math.min(1, localX / Math.max(0.25, platHalfW)));
            }
          }
          break;
        }
      }
    }

    for (const p of this.platforms) {
      if (p.spec.kind === 'tilting' && p.spec.id !== s.standingPlatformId) {
        p.weightRollVel += (-p.weightRollRad * 4.5 - p.weightRollVel * 3.2) * dt;
        p.weightRollRad += p.weightRollVel * dt;
      }
    }

    // 7. Obstacle & Creature Collisions (physical knockback + balance disturbance)
    let hitHazard = false;
    let hitLabel: string | undefined;

    if (this.hitCooldown <= 0) {
      for (const o of this.obstacles) {
        const sp = o.spec;
        const botMinY = s.y;
        const botMaxY = s.y + 1.55;
        const hazY = o.y + sp.height;

        if (sp.kind === 'spinning_rod' || sp.kind === 'double_rods' || sp.kind === 'spinning_hammer') {
          const checkArm = (ang: number, yCenter: number, rad: number, armThickness: number) => {
            if (botMaxY < yCenter - 0.35 || botMinY > yCenter + 0.42) return false;
            const cx = Math.cos(ang) * rad;
            const cz = Math.sin(ang) * rad;
            const ax = sp.kind === 'spinning_hammer' ? o.x : o.x - cx;
            const az = sp.kind === 'spinning_hammer' ? o.z : o.z - cz;
            const hit = pointToSegmentDistXZ(s.x, s.z, ax, az, o.x + cx, o.z + cz);
            if (hit.dist < armThickness + ROBOT_HALF_RADIUS) {
              s.vx += hit.nx * 5.8;
              s.vz += hit.nz * 5.8;
              s.vy = Math.max(s.vy, 3.2);
              s.rollVelocity += (hit.nx >= 0 ? 1 : -1) * 2.8;
              return true;
            }
            return false;
          };
          if (checkArm(o.angle, hazY, sp.radius, 0.24)) {
            hitHazard = true;
            hitLabel = sp.kind === 'spinning_hammer' ? 'Struck by Rotating Hammer!' : 'Struck by Spinning Rod!';
          } else if (sp.kind === 'double_rods' && checkArm(o.angle2, hazY + 0.52, sp.radius * 0.9, 0.22)) {
            hitHazard = true;
            hitLabel = 'Struck by Double Spinning Rods!';
          }
        } else if (sp.kind === 'pendulum') {
          const yaw = ((sp.yawDeg ?? 0) * Math.PI) / 180;
          const swingX = Math.sin(o.pendulumAngle) * sp.radius;
          const ballX = o.x + Math.cos(yaw) * swingX;
          const ballZ = o.z - Math.sin(yaw) * swingX;
          const ballY = o.y + sp.height - Math.cos(o.pendulumAngle) * sp.radius * 0.35;
          if (Math.abs(ballY - (s.y + 0.8)) < 0.85) {
            const dx = s.x - ballX;
            const dz = s.z - ballZ;
            const d = Math.hypot(dx, dz);
            if (d < 0.72) {
              const nx = d > 1e-4 ? dx / d : 1;
              const nz = d > 1e-4 ? dz / d : 0;
              s.vx += nx * 6.5;
              s.vz += nz * 6.5;
              s.vy = Math.max(s.vy, 3.5);
              s.rollVelocity += (nx >= 0 ? 1 : -1) * 3.1;
              hitHazard = true;
              hitLabel = 'Knocked by Swinging Pendulum!';
            }
          }
        } else {
          // vertical_bar / moving_wall / laser_gate
          if (Math.abs(o.y + sp.height * 0.5 - (s.y + 0.8)) < sp.height * 0.55 + 0.5) {
            const dx = s.x - o.x;
            const dz = s.z - o.z;
            const d = Math.hypot(dx, dz);
            if (d < sp.radius + ROBOT_HALF_RADIUS) {
              const nx = d > 1e-4 ? dx / d : 0;
              const nz = d > 1e-4 ? dz / d : -1;
              s.vx += nx * 5.2;
              s.vz += nz * 5.2;
              s.vy = Math.max(s.vy, 2.6);
              s.rollVelocity += (nx >= 0 ? 1 : -1) * 2.4;
              hitHazard = true;
              hitLabel = 'Hit Moving Barrier!';
            }
          }
        }
        if (hitHazard) break;
      }

      if (!hitHazard) {
        for (const c of this.creatures) {
          const dy = Math.abs(c.y + 0.45 - (s.y + 0.75));
          const dx = s.x - c.x;
          const dz = s.z - c.z;
          const dist = Math.hypot(dx, dz);
          if (dy < 0.95 && dist < c.spec.radius + ROBOT_HALF_RADIUS) {
            const nx = dist > 1e-4 ? dx / dist : 1;
            const nz = dist > 1e-4 ? dz / dist : 0;
            s.vx += nx * 5.4;
            s.vz += nz * 5.4;
            s.vy = Math.max(s.vy, 3.0);
            s.rollVelocity += (nx >= 0 ? 1 : -1) * 2.6;
            hitHazard = true;
            hitLabel = `Bumped by ${c.spec.kind.replace('_', ' ')}!`;
            break;
          }
        }
      }

      if (hitHazard) {
        this.hitCooldown = 0.75;
      }
    }

    // Update world-space facingYaw smoothly directly toward intended world travel vector
    // Does NOT snap back when input is released — robot retains its facing direction naturally!
    if (moveVec.desiredYawRad !== null) {
      const diff = wrapAngle(moveVec.desiredYawRad - s.facingYaw);
      s.facingYaw = wrapAngle(s.facingYaw + diff * Math.min(1, dt * 14));
    }

    // Slope-aware forward pitch + natural lean while moving
    const platSlope = standingPlatform ? standingPlatform.pitchRad * Math.cos(wrapAngle(s.facingYaw - standingPlatform.yawRad)) : 0;
    s.surfaceSlopePitch += (platSlope - s.surfaceSlopePitch) * Math.min(1, dt * 10);
    const targetPitch = input.moveZ * 0.1 + s.surfaceSlopePitch;
    s.pitchAngle += (targetPitch - s.pitchAngle) * Math.min(1, dt * 10);

    // 8. Balance physics step & explicit PhysicalBalanceState classification
    const projectedPlatRoll = standingPlatform
      ? standingPlatform.rollRad * Math.cos(wrapAngle(s.facingYaw - standingPlatform.yawRad))
      : 0;
    const telemetry = this.balance.step(s, {
      dt,
      moveInputX: input.moveX,
      balanceInput: input.balanceInput,
      platformRollRad: projectedPlatRoll,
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
      hitHazard,
      hitLabel,
      standingPlatform,
      telemetry,
      fellOutOfBounds: s.y < this.level.fallLimitY,
    };
  }

  public getRouteProgress(): {
    progressPct: number;
    distanceRemaining: number;
    sectionName: string;
    hintText?: string;
    courseYawRad: number;
  } {
    const s = this.state;
    const plats = this.platforms;
    if (plats.length === 0) {
      return { progressPct: 0, distanceRemaining: 0, sectionName: 'Start', courseYawRad: 0 };
    }

    // Prefer the standing platform itself to prevent discrete boundary yaw jitter
    let bestIdx = 0;
    if (s.standingPlatformId) {
      const idx = plats.findIndex((p) => p.spec.id === s.standingPlatformId);
      if (idx >= 0) bestIdx = idx;
    } else {
      let bestDistSq = Infinity;
      for (let i = 0; i < plats.length; i++) {
        const p = plats[i];
        const dx = p.x - s.x;
        const dy = p.y - s.y;
        const dz = p.z - s.z;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    }

    // Compute cumulative route arc length remaining from bestIdx to finish
    let totalLen = 0;
    const cumLen: number[] = [0];
    for (let i = 1; i < plats.length; i++) {
      const a = plats[i - 1];
      const b = plats[i];
      totalLen += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      cumLen.push(totalLen);
    }
    const rem = Math.max(0, totalLen - cumLen[bestIdx]);
    const pct = totalLen > 0 ? Math.max(0, Math.min(100, Math.round((cumLen[bestIdx] / totalLen) * 100))) : 0;

    // Compute smooth path tangent blending from standing platform toward the next connected platform
    // as the robot moves across the platform toward its forward edge.
    const curr = plats[bestIdx];
    const currYaw = ((curr.spec.yawDeg ?? 0) * Math.PI) / 180;
    let courseYawRad = currYaw;
    if (bestIdx + 1 < plats.length) {
      const next = plats[bestIdx + 1];
      const toNextX = next.x - curr.x;
      const toNextZ = next.z - curr.z;
      const toNextYaw = Math.hypot(toNextX, toNextZ) > 0.3 ? Math.atan2(toNextX, toNextZ) : currYaw;
      // How far along curr's forward axis the robot has progressed (0 = back edge, 1 = front edge)
      const fwdDot = (s.x - curr.x) * Math.sin(currYaw) + (s.z - curr.z) * Math.cos(currYaw);
      const halfL = Math.max(0.5, curr.spec.size.z * 0.5);
      const blend = Math.max(0, Math.min(1, (fwdDot + halfL * 0.2) / (halfL * 1.1)));
      const diff = wrapAngle(toNextYaw - currYaw);
      courseYawRad = wrapAngle(currYaw + diff * blend * 0.85);
    }

    return {
      progressPct: pct,
      distanceRemaining: rem,
      sectionName: curr.spec.sectionName ?? `Section ${bestIdx + 1}`,
      hintText: curr.spec.hintText,
      courseYawRad,
    };
  }

  public getDiagnostics(): PhysicsDiagnostics {
    const s = this.state;
    return {
      pitch: s.pitchAngle,
      roll: s.rollAngle,
      angularVelocity: s.rollVelocity,
      linearVelocity: { x: s.vx, y: s.vy, z: s.vz },
      facingYaw: s.facingYaw,
      worldMoveDir: { x: this.lastWorldDirX, z: this.lastWorldDirZ },
      courseYaw: this.lastCourseYaw,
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
