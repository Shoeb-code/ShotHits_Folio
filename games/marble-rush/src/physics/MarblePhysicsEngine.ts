import type {
  CollectibleGemSpec,
  MarbleObstacleSpec,
  MarblePowerupKind,
  MarblePowerupSpec,
  MarbleWorldTheme,
  SegmentKind,
  TrackSegmentSpec,
  TrackSurfaceMaterial,
} from '../types.js';

export const FIXED_DT = 1 / 120;
export const MARBLE_RADIUS = 0.68;
const GRAVITY = -24.0;

export interface SegmentRuntime {
  spec: TrackSegmentSpec;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  dx: number;
  dy: number;
  dz: number;
  discAngle: number;
  breakTriggered: boolean;
  breakTimer: number;
  broken: boolean;
  fallOffset: number;
  disappearState: 'solid' | 'warning' | 'gone';
}

export interface ObstacleRuntime {
  spec: MarbleObstacleSpec;
  x: number;
  y: number;
  z: number;
  angle: number;
  pendulumAngle: number;
  slideOffset: number;
  bobX: number;
  bobY: number;
  bobZ: number;
}

export interface GemRuntime {
  spec: CollectibleGemSpec;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

export interface PowerupRuntime {
  spec: MarblePowerupSpec;
  collected: boolean;
}

export interface MarbleState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  angVelX: number;
  angVelY: number;
  angVelZ: number;
  speed: number;
  grounded: boolean;
  surfaceKind: SegmentKind | null;
  surfaceMaterial: TrackSurfaceMaterial | null;
  surfaceNormal: { x: number; y: number; z: number };
  courseYawRad: number;
  checkpointIdx: number;
  checkpointX: number;
  checkpointY: number;
  checkpointZ: number;
  checkpointYaw: number;
  coyoteTimer: number;
  standingSegIdx: number;
  groundShadowY: number | null;
  speedBoostRemaining: number;
  magnetRemaining: number;
  hasShield: boolean;
  furthestSegIdx: number;
}

export interface PhysicsInput {
  moveX: number;
  moveZ: number;
  jumpRequested: boolean;
  cameraYawRad?: number;
}

export interface PhysicsStepEvents {
  landed: boolean;
  landingSpeed: number;
  jumped: boolean;
  bounced: boolean;
  boosted: boolean;
  collidedIntensity: number;
  collectedGems: number;
  collectedSecret: boolean;
  activatedPowerup: MarblePowerupKind | null;
  shieldAbsorbed: boolean;
  activatedCheckpoint: number | null;
  reachedFinish: boolean;
  fell: boolean;
  impactPos: { x: number; y: number; z: number } | null;
}

function mulQuat(
  ax: number,
  ay: number,
  az: number,
  aw: number,
  bx: number,
  by: number,
  bz: number,
  bw: number
): [number, number, number, number] {
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

function normQuat(x: number, y: number, z: number, w: number): [number, number, number, number] {
  const len = Math.hypot(x, y, z, w) || 1;
  return [x / len, y / len, z / len, w / len];
}

function localToWorldVec(
  lx: number,
  ly: number,
  lz: number,
  yaw: number,
  pitch: number,
  roll: number
): [number, number, number] {
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const x1 = lx * cr - ly * sr;
  const y1 = lx * sr + ly * cr;
  const z1 = lz;

  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const x2 = x1;
  const y2 = y1 * cp + z1 * sp;
  const z2 = -y1 * sp + z1 * cp;

  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  return [x2 * cy + z2 * sy, y2, -x2 * sy + z2 * cy];
}

function worldToLocalVec(
  wx: number,
  wy: number,
  wz: number,
  yaw: number,
  pitch: number,
  roll: number
): [number, number, number] {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = wx * cy - wz * sy;
  const y1 = wy;
  const z1 = wx * sy + wz * cy;

  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const x2 = x1;
  const y2 = y1 * cp - z1 * sp;
  const z2 = y1 * sp + z1 * cp;

  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  return [x2 * cr + y2 * sr, -x2 * sr + y2 * cr, z2];
}

function getSurfaceProfile(
  spec: TrackSegmentSpec,
  worldStyle: MarbleWorldTheme['style']
): { mat: TrackSurfaceMaterial; accel: number; drag: number } {
  const mat: TrackSurfaceMaterial =
    spec.surfaceMaterial ??
    (spec.isIce || worldStyle === 'arctic'
      ? 'ice'
      : worldStyle === 'neon'
        ? 'metal'
        : worldStyle === 'crystal'
          ? 'crystal'
          : worldStyle === 'lava' && spec.kind === 'boost_pad'
            ? 'lava'
            : 'stone');

  switch (mat) {
    case 'ice':
      return { mat, accel: 17.5, drag: 0.16 };
    case 'metal':
      return { mat, accel: 31.5, drag: 0.36 };
    case 'wood':
      return { mat, accel: 28.5, drag: 0.72 };
    case 'crystal':
      return { mat, accel: 25.0, drag: 0.32 };
    case 'lava':
      return { mat, accel: 32.0, drag: 0.44 };
    case 'stone':
    default:
      return { mat, accel: 29.0, drag: 0.58 };
  }
}

export class MarblePhysicsEngine {
  public segments: SegmentRuntime[] = [];
  public obstacles: ObstacleRuntime[] = [];
  public gems: GemRuntime[] = [];
  public powerups: PowerupRuntime[] = [];
  public state: MarbleState;

  private simTime = 0;
  private hitFinish = false;

  constructor(
    segments: TrackSegmentSpec[],
    obstacles: MarbleObstacleSpec[],
    gems: CollectibleGemSpec[],
    private fallFloorY: number,
    private worldStyle: MarbleWorldTheme['style'] = 'sky',
    powerups: MarblePowerupSpec[] = []
  ) {
    this.segments = segments.map((s) => ({
      spec: s,
      x: s.x,
      y: s.y,
      z: s.z,
      prevX: s.x,
      prevY: s.y,
      prevZ: s.z,
      dx: 0,
      dy: 0,
      dz: 0,
      discAngle: 0,
      breakTriggered: false,
      breakTimer: 0,
      broken: false,
      fallOffset: 0,
      disappearState: 'solid',
    }));
    this.obstacles = obstacles.map((o) => ({
      spec: o,
      x: o.x,
      y: o.y,
      z: o.z,
      angle: o.phase,
      pendulumAngle: 0,
      slideOffset: 0,
      bobX: o.x,
      bobY: o.y,
      bobZ: o.z,
    }));
    this.gems = gems.map((g) => ({ spec: g, x: g.x, y: g.y, z: g.z, collected: false }));
    this.powerups = powerups.map((p) => ({ spec: p, collected: false }));

    const s0 = segments[0];
    const startY = s0.y + s0.thickness * 0.5 + MARBLE_RADIUS + 0.04;
    this.state = {
      x: s0.x,
      y: startY,
      z: s0.z,
      vx: 0,
      vy: 0,
      vz: 0,
      qx: 0,
      qy: 0,
      qz: 0,
      qw: 1,
      angVelX: 0,
      angVelY: 0,
      angVelZ: 0,
      speed: 0,
      grounded: true,
      surfaceKind: s0.kind,
      surfaceMaterial: getSurfaceProfile(s0, worldStyle).mat,
      surfaceNormal: { x: 0, y: 1, z: 0 },
      courseYawRad: s0.yawRad,
      checkpointIdx: 0,
      checkpointX: s0.x,
      checkpointY: startY,
      checkpointZ: s0.z,
      checkpointYaw: s0.yawRad,
      coyoteTimer: 0,
      standingSegIdx: 0,
      groundShadowY: s0.y + s0.thickness * 0.5,
      speedBoostRemaining: 0,
      magnetRemaining: 0,
      hasShield: false,
      furthestSegIdx: 0,
    };
  }

  public respawnAtCheckpoint(): void {
    this.state.x = this.state.checkpointX;
    this.state.y = this.state.checkpointY;
    this.state.z = this.state.checkpointZ;
    this.state.vx = 0;
    this.state.vy = 0;
    this.state.vz = 0;
    this.state.angVelX = 0;
    this.state.angVelY = 0;
    this.state.angVelZ = 0;
    this.state.speed = 0;
    this.state.grounded = false;
    this.state.courseYawRad = this.state.checkpointYaw;
    this.state.coyoteTimer = 0.08;
    this.state.speedBoostRemaining = 0;
    this.state.magnetRemaining = 0;

    for (const seg of this.segments) {
      seg.breakTriggered = false;
      seg.breakTimer = 0;
      seg.broken = false;
      seg.fallOffset = 0;
      seg.disappearState = 'solid';
    }
  }

  public resetLevel(): void {
    const s0 = this.segments[0].spec;
    const startY = s0.y + s0.thickness * 0.5 + MARBLE_RADIUS + 0.04;
    this.simTime = 0;
    this.hitFinish = false;
    this.state.checkpointIdx = 0;
    this.state.furthestSegIdx = 0;
    this.state.checkpointX = s0.x;
    this.state.checkpointY = startY;
    this.state.checkpointZ = s0.z;
    this.state.checkpointYaw = s0.yawRad;
    this.state.hasShield = false;
    this.state.qx = 0;
    this.state.qy = 0;
    this.state.qz = 0;
    this.state.qw = 1;
    for (const g of this.gems) {
      g.collected = false;
      g.x = g.spec.x;
      g.y = g.spec.y;
      g.z = g.spec.z;
    }
    for (const p of this.powerups) p.collected = false;
    this.respawnAtCheckpoint();
  }

  private resolveObstacleDamage(
    nx: number,
    ny: number,
    nz: number,
    vn: number,
    impulse: number,
    events: PhysicsStepEvents
  ): void {
    const st = this.state;
    if (st.hasShield) {
      st.hasShield = false;
      events.shieldAbsorbed = true;
      events.collidedIntensity = 0.35;
      // Clean soft rebound without throwing marble off track
      if (vn < 0) {
        st.vx -= vn * nx;
        st.vy -= vn * ny;
        st.vz -= vn * nz;
      }
      st.vx += nx * 2.1;
      st.vz += nz * 2.1;
      events.impactPos = { x: st.x, y: st.y, z: st.z };
      return;
    }

    if (vn < 0) {
      st.vx -= 1.62 * vn * nx;
      st.vy -= 1.62 * vn * ny;
      st.vz -= 1.62 * vn * nz;
    }
    st.vx += nx * impulse;
    st.vz += nz * impulse;
    events.collidedIntensity = 0.85;
    events.impactPos = { x: st.x, y: st.y, z: st.z };
  }

  public stepFixed(dt: number, input: PhysicsInput): PhysicsStepEvents {
    const events: PhysicsStepEvents = {
      landed: false,
      landingSpeed: 0,
      jumped: false,
      bounced: false,
      boosted: false,
      collidedIntensity: 0,
      collectedGems: 0,
      collectedSecret: false,
      activatedPowerup: null,
      shieldAbsorbed: false,
      activatedCheckpoint: null,
      reachedFinish: false,
      fell: false,
      impactPos: null,
    };

    this.simTime += dt;
    const st = this.state;
    const wasGrounded = st.grounded;
    const preLandingVy = st.vy;

    if (st.speedBoostRemaining > 0) st.speedBoostRemaining = Math.max(0, st.speedBoostRemaining - dt);
    if (st.magnetRemaining > 0) st.magnetRemaining = Math.max(0, st.magnetRemaining - dt);

    // 1. Update kinematic moving bridges, elevators, discs, breakables & disappearing slabs
    for (const seg of this.segments) {
      seg.prevX = seg.x;
      seg.prevY = seg.y;
      seg.prevZ = seg.z;

      if (seg.spec.moveAmp && seg.spec.moveFreq) {
        const off = Math.sin(this.simTime * seg.spec.moveFreq + (seg.spec.movePhase ?? 0)) * seg.spec.moveAmp;
        if (seg.spec.moveAxis === 'x') seg.x = seg.spec.x + off;
        else if (seg.spec.moveAxis === 'y') seg.y = seg.spec.y + off;
        else seg.z = seg.spec.z + off;
      }

      if (seg.spec.isRotatingDisc) {
        seg.discAngle = (seg.discAngle + (seg.spec.discSpinSpeed ?? 1.2) * dt) % (Math.PI * 2);
      }

      if (seg.spec.isDisappearing) {
        const period = seg.spec.disappearPeriod ?? 4.6;
        const tNorm = ((this.simTime + (seg.spec.disappearPhase ?? 0)) % period) / period;
        seg.disappearState = tNorm < 0.52 ? 'solid' : tNorm < 0.68 ? 'warning' : 'gone';
      }

      if (seg.breakTriggered && !seg.broken) {
        seg.breakTimer += dt;
        if (seg.breakTimer >= 0.65) {
          seg.broken = true;
        }
      }
      if (seg.broken && seg.fallOffset > -20) {
        seg.fallOffset -= 14 * dt;
      }

      seg.dx = seg.x - seg.prevX;
      seg.dy = seg.y - seg.prevY;
      seg.dz = seg.z - seg.prevZ;
    }

    // 2. Carry marble cleanly on moving bridges, vertical elevators & rotating turntable discs
    if (st.grounded && st.standingSegIdx >= 0) {
      const standing = this.segments[st.standingSegIdx];
      if (standing && !standing.broken && standing.disappearState !== 'gone') {
        st.x += standing.dx;
        st.y += standing.dy;
        st.z += standing.dz;
        if (standing.dy < 0 && st.vy <= 0.1) {
          st.vy = Math.min(st.vy, standing.dy / dt);
        }
        if (standing.spec.isRotatingDisc) {
          const w = standing.spec.discSpinSpeed ?? 1.2;
          const rx = st.x - standing.x;
          const rz = st.z - standing.z;
          st.x += -w * rz * dt;
          st.z += w * rx * dt;
        }
      }
    }

    // 3. Update animated 3D obstacles
    for (const ob of this.obstacles) {
      const k = ob.spec.kind;
      if (k === 'rotating_bar' || k === 'spinning_hammer' || k === 'spinning_wheel' || k === 'rotating_gate') {
        ob.angle = (ob.spec.phase + this.simTime * ob.spec.speed) % (Math.PI * 2);
      } else if (k === 'pendulum') {
        ob.pendulumAngle = Math.sin(this.simTime * ob.spec.speed + ob.spec.phase) * 1.05;
        const rodLen = ob.spec.length;
        const rX = Math.cos(ob.spec.yawRad);
        const rZ = -Math.sin(ob.spec.yawRad);
        const lateral = Math.sin(ob.pendulumAngle) * rodLen;
        const drop = Math.cos(ob.pendulumAngle) * rodLen;
        ob.bobX = ob.spec.x + rX * lateral;
        ob.bobY = ob.spec.y - drop;
        ob.bobZ = ob.spec.z + rZ * lateral;
      } else if (k === 'sliding_block' || k === 'rolling_boulder' || k === 'moving_wall') {
        const amp = ob.spec.amp ?? 2.4;
        ob.slideOffset = Math.sin(this.simTime * ob.spec.speed + ob.spec.phase) * amp;
        const rX = Math.cos(ob.spec.yawRad);
        const rZ = -Math.sin(ob.spec.yawRad);
        ob.bobX = ob.spec.x + rX * ob.slideOffset;
        ob.bobY = ob.spec.y;
        ob.bobZ = ob.spec.z + rZ * ob.slideOffset;
        if (k === 'rolling_boulder') {
          ob.angle = (ob.slideOffset / Math.max(0.5, ob.spec.radius)) * 1.2;
        }
      } else if (k === 'falling_rock') {
        const cycle = ((this.simTime * ob.spec.speed + ob.spec.phase) % 3.2) / 3.2;
        const dropHeight = cycle < 0.65 ? (1 - cycle / 0.65) * 12 : 0;
        ob.bobX = ob.spec.x;
        ob.bobY = ob.spec.y + dropHeight;
        ob.bobZ = ob.spec.z;
      }
    }

    // 4. Camera-relative drive acceleration & continuous gravity
    const camYaw = input.cameraYawRad ?? st.courseYawRad;
    const fwdX = Math.sin(camYaw);
    const fwdZ = Math.cos(camYaw);
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);

    let driveX = fwdX * input.moveZ + rightX * input.moveX;
    let driveZ = fwdZ * input.moveZ + rightZ * input.moveX;
    const driveMag = Math.hypot(driveX, driveZ);
    if (driveMag > 1e-4) {
      const clampMag = Math.min(1, driveMag);
      driveX = (driveX / driveMag) * clampMag;
      driveZ = (driveZ / driveMag) * clampMag;
    }

    st.vy += GRAVITY * dt;

    for (const ob of this.obstacles) {
      if (ob.spec.kind !== 'magnet_node') continue;
      const dx = ob.x - st.x;
      const dz = ob.z - st.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.3 && dist < 7.5 && Math.abs(ob.y - st.y) < 3.5) {
        const pull = ((7.5 - dist) / 7.5) * 12.5 * dt;
        st.vx += (dx / dist) * pull;
        st.vz += (dz / dist) * pull;
      }
    }

    const activeSegSpec =
      st.standingSegIdx >= 0 ? this.segments[st.standingSegIdx]?.spec : this.segments[0].spec;
    const surfProfile = getSurfaceProfile(activeSegSpec, this.worldStyle);
    const boostMult = st.speedBoostRemaining > 0 ? 1.42 : 1.0;
    const accel = (st.grounded ? surfProfile.accel : 11.8) * boostMult;

    if (st.grounded) {
      const n = st.surfaceNormal;
      const dotN = driveX * n.x + driveZ * n.z;
      const tx = driveX - dotN * n.x;
      const ty = -dotN * n.y;
      const tz = driveZ - dotN * n.z;
      const tLen = Math.hypot(tx, ty, tz);
      if (tLen > 1e-4 && driveMag > 1e-4) {
        const s = (accel * driveMag * dt) / tLen;
        st.vx += tx * s;
        st.vy += ty * s;
        st.vz += tz * s;
      }
    } else {
      st.vx += driveX * accel * dt;
      st.vz += driveZ * accel * dt;
    }

    if (st.grounded) st.coyoteTimer = 0.1;
    else st.coyoteTimer = Math.max(0, st.coyoteTimer - dt);

    if (input.jumpRequested && (st.grounded || st.coyoteTimer > 0)) {
      st.vy = 11.8;
      st.grounded = false;
      st.coyoteTimer = 0;
      events.jumped = true;
    }

    const drag = st.grounded ? surfProfile.drag : 0.12;
    const dampFactor = Math.max(0, 1 - drag * dt);
    st.vx *= dampFactor;
    st.vz *= dampFactor;

    if (st.grounded && driveMag < 0.05 && Math.hypot(st.vx, st.vz) < 0.08 && Math.abs(st.surfaceNormal.y) > 0.996) {
      st.vx = 0;
      st.vz = 0;
    }

    st.x += st.vx * dt;
    st.y += st.vy * dt;
    st.z += st.vz * dt;

    // 5. Open-Edge Sphere-vs-Track-Segments Collision Resolution
    st.grounded = false;
    st.standingSegIdx = -1;
    st.surfaceKind = null;
    st.surfaceMaterial = null;
    st.groundShadowY = null;
    let bestGroundPen = -1;
    let bestShadowBelow = -Infinity;

    for (let idx = 0; idx < this.segments.length; idx++) {
      const seg = this.segments[idx];
      if (seg.broken || seg.disappearState === 'gone') continue;

      const s = seg.spec;
      const boundR = Math.max(s.length, s.width) * 0.7 + 2.5;
      if (Math.abs(st.x - seg.x) > boundR || Math.abs(st.z - seg.z) > boundR) continue;

      const [lx, ly, lz] = worldToLocalVec(st.x - seg.x, st.y - seg.y, st.z - seg.z, s.yawRad, s.pitchRad, s.rollRad);
      const halfW = s.width * 0.5;
      const halfT = s.thickness * 0.5;
      const halfL = s.length * 0.5;

      // Narrow tunnel interior side-wall & ceiling containment (open at entry & exit)
      if (s.isTunnel && Math.abs(lz) <= halfL && ly > -halfT && ly < halfT + 3.4) {
        const innerW = Math.max(0.9, halfW - 0.35);
        if (Math.abs(lx) > innerW - MARBLE_RADIUS && Math.abs(lx) < halfW + 0.5) {
          const wallSign = lx >= 0 ? 1 : -1;
          const penWall = Math.abs(lx) - (innerW - MARBLE_RADIUS);
          if (penWall > 0) {
            const [wnx, wny, wnz] = localToWorldVec(-wallSign, 0, 0, s.yawRad, s.pitchRad, s.rollRad);
            st.x += wnx * penWall;
            st.y += wny * penWall;
            st.z += wnz * penWall;
            const vn = st.vx * wnx + st.vy * wny + st.vz * wnz;
            if (vn < 0) {
              st.vx -= 1.25 * vn * wnx;
              st.vy -= 1.25 * vn * wny;
              st.vz -= 1.25 * vn * wnz;
            }
          }
        }
        const ceilY = halfT + 3.1 - MARBLE_RADIUS;
        if (ly > ceilY && ly < halfT + 3.5) {
          const penCeil = ly - ceilY;
          const [wnx, wny, wnz] = localToWorldVec(0, -1, 0, s.yawRad, s.pitchRad, s.rollRad);
          st.x += wnx * penCeil;
          st.y += wny * penCeil;
          st.z += wnz * penCeil;
          if (st.vy > 0) st.vy *= -0.3;
        }
      }

      const withinPlanar = s.isRotatingDisc
        ? Math.hypot(lx, lz) <= halfW + 0.04
        : Math.abs(lx) <= halfW + 0.04 && Math.abs(lz) <= halfL + 0.12;

      if (withinPlanar) {
        let surfaceTopY = halfT;
        let lnX = 0;
        let lnY = 1;
        let lnZ = 0;

        if (s.isHalfPipe) {
          const u = Math.max(-1, Math.min(1, lx / halfW));
          surfaceTopY = halfT + u * u * 1.5;
          const slope = (3.0 * u) / Math.max(0.5, halfW);
          const nLen = Math.hypot(slope, 1);
          lnX = -slope / nLen;
          lnY = 1 / nLen;
        }

        const worldDeckY = seg.y + surfaceTopY + Math.sin(s.pitchRad) * lz;
        if (st.y >= worldDeckY - 0.5 && worldDeckY > bestShadowBelow) {
          bestShadowBelow = worldDeckY;
          st.groundShadowY = worldDeckY + 0.03;
        }

        const dySurface = ly - surfaceTopY;
        if (ly >= -halfT * 0.4 && dySurface < MARBLE_RADIUS) {
          const pen = MARBLE_RADIUS - dySurface;
          if (pen > 0 && pen < MARBLE_RADIUS * 1.85) {
            const [wnx, wny, wnz] = localToWorldVec(lnX, lnY, lnZ, s.yawRad, s.pitchRad, s.rollRad);
            st.x += wnx * pen;
            st.y += wny * pen;
            st.z += wnz * pen;

            const vn = st.vx * wnx + st.vy * wny + st.vz * wnz;
            if (vn < 0) {
              const restitution = s.kind === 'bounce_pad' ? 1.2 : Math.abs(vn) > 6.5 ? 0.28 : 0;
              const impact = Math.abs(vn);
              st.vx -= (1 + restitution) * vn * wnx;
              st.vy -= (1 + restitution) * vn * wny;
              st.vz -= (1 + restitution) * vn * wnz;
              if (s.kind === 'bounce_pad') {
                st.vy = Math.max(st.vy, 14.8);
                events.bounced = true;
              } else if (impact > 4.2) {
                events.collidedIntensity = Math.max(events.collidedIntensity, Math.min(1, impact / 15));
                events.impactPos = { x: st.x, y: st.y - MARBLE_RADIUS, z: st.z };
              }
            }

            if (pen > bestGroundPen && s.kind !== 'bounce_pad') {
              bestGroundPen = pen;
              st.grounded = true;
              st.standingSegIdx = idx;
              st.furthestSegIdx = Math.max(st.furthestSegIdx, idx);
              st.surfaceKind = s.kind;
              st.surfaceMaterial = getSurfaceProfile(s, this.worldStyle).mat;
              st.surfaceNormal = { x: wnx, y: wny, z: wnz };
              st.courseYawRad = s.yawRad;
              st.groundShadowY = st.y - MARBLE_RADIUS + 0.03;

              if (s.isBreakable) seg.breakTriggered = true;
              if (s.surfaceMaterial === 'lava' && s.kind !== 'boost_pad') {
                // Molten hazard scorch push unless shield absorbs
                if (!st.hasShield) {
                  st.vy = Math.max(st.vy, 7.2);
                  events.bounced = true;
                }
              }
              if (s.kind === 'boost_pad') {
                const [bx, by, bz] = localToWorldVec(0, 0, 1, s.yawRad, s.pitchRad, s.rollRad);
                const speedFwd = st.vx * bx + st.vy * by + st.vz * bz;
                if (speedFwd < 24) {
                  st.vx += bx * 40 * dt;
                  st.vy += by * 40 * dt;
                  st.vz += bz * 40 * dt;
                  events.boosted = true;
                }
              }
              if (s.isCheckpoint && st.checkpointIdx < idx) {
                st.checkpointIdx = idx;
                st.checkpointX = seg.x;
                st.checkpointY = seg.y + s.thickness * 0.5 + MARBLE_RADIUS + 0.08;
                st.checkpointZ = seg.z;
                st.checkpointYaw = s.yawRad;
                events.activatedCheckpoint = idx;
              }
              if (s.isFinish && !this.hitFinish) {
                this.hitFinish = true;
                events.reachedFinish = true;
              }
            }
          }
        }
      } else if (!s.isRotatingDisc && Math.abs(lz) <= halfL && Math.abs(lx) <= halfW + MARBLE_RADIUS && ly < halfT && ly > halfT - MARBLE_RADIUS * 0.85) {
        const sign = lx > 0 ? 1 : -1;
        const clampedX = sign * halfW;
        const edgeDx = lx - clampedX;
        const edgeDy = ly - halfT;
        const edgeDist = Math.hypot(edgeDx, edgeDy);
        if (edgeDist > 1e-4 && edgeDist < MARBLE_RADIUS) {
          const pen = MARBLE_RADIUS - edgeDist;
          const [wnx, wny, wnz] = localToWorldVec(edgeDx / edgeDist, edgeDy / edgeDist, 0, s.yawRad, s.pitchRad, s.rollRad);
          st.x += wnx * pen;
          st.y += wny * pen;
          st.z += wnz * pen;
          const vn = st.vx * wnx + st.vy * wny + st.vz * wnz;
          if (vn < 0) {
            st.vx -= vn * wnx;
            st.vy -= vn * wny;
            st.vz -= vn * wnz;
          }
        }
      }
    }

    if (st.grounded && !wasGrounded) {
      events.landed = true;
      events.landingSpeed = Math.abs(preLandingVy);
      events.impactPos = { x: st.x, y: st.y - MARBLE_RADIUS, z: st.z };
    }

    // 6. Dynamic Obstacle Collisions
    for (const ob of this.obstacles) {
      const sp = ob.spec;
      if (sp.kind === 'magnet_node') continue;

      if (sp.kind === 'bouncer') {
        const dx = st.x - ob.x;
        const dy = st.y - ob.y;
        const dz = st.z - ob.z;
        const minR = MARBLE_RADIUS + sp.radius;
        const d = Math.hypot(dx, dy, dz);
        if (d > 1e-4 && d < minR) {
          const nx = dx / d;
          const ny = dy / d;
          const nz = dz / d;
          const pen = minR - d;
          st.x += nx * pen;
          st.y += ny * pen;
          st.z += nz * pen;
          st.vx = nx * 13.5;
          st.vy = Math.max(st.vy, ny * 8 + 4.5);
          st.vz = nz * 13.5;
          events.bounced = true;
          events.collidedIntensity = 0.9;
          events.impactPos = { x: st.x, y: st.y, z: st.z };
        }
      } else if (sp.kind === 'moving_wall') {
        // Sweeping barrier oriented across track
        const [lx, ly, lz] = worldToLocalVec(
          st.x - ob.bobX,
          st.y - ob.bobY,
          st.z - ob.bobZ,
          sp.yawRad,
          0,
          0
        );
        const halfWallW = sp.length * 0.5;
        const halfWallH = 1.25;
        const halfWallD = sp.radius;
        const cx = Math.max(-halfWallW, Math.min(halfWallW, lx));
        const cy = Math.max(-halfWallH, Math.min(halfWallH, ly));
        const cz = Math.max(-halfWallD, Math.min(halfWallD, lz));
        const dx = lx - cx;
        const dy = ly - cy;
        const dz = lz - cz;
        const d = Math.hypot(dx, dy, dz);
        if (d > 1e-4 && d < MARBLE_RADIUS) {
          const pen = MARBLE_RADIUS - d;
          const [wnx, wny, wnz] = localToWorldVec(dx / d, dy / d, dz / d, sp.yawRad, 0, 0);
          st.x += wnx * pen;
          st.y += wny * pen;
          st.z += wnz * pen;
          const vn = st.vx * wnx + st.vy * wny + st.vz * wnz;
          this.resolveObstacleDamage(wnx, wny, wnz, vn, 4.5, events);
        }
      } else if (sp.kind === 'spinning_wheel') {
        // Vertical 4-spoke wheel rotating around track forward Z-axis
        const [lx, ly, lz] = worldToLocalVec(st.x - ob.x, st.y - ob.y, st.z - ob.z, sp.yawRad, 0, 0);
        if (Math.abs(lz) < MARBLE_RADIUS + sp.radius) {
          const halfLen = sp.length * 0.5;
          for (let spoke = 0; spoke < 2; spoke++) {
            const ang = ob.angle + spoke * (Math.PI * 0.5);
            const sx = Math.cos(ang);
            const sy = Math.sin(ang);
            const proj = Math.max(-halfLen, Math.min(halfLen, lx * sx + ly * sy));
            const dx = lx - sx * proj;
            const dy = ly - sy * proj;
            const dz = lz;
            const d = Math.hypot(dx, dy, dz);
            const minR = MARBLE_RADIUS + sp.radius;
            if (d > 1e-4 && d < minR) {
              const pen = minR - d;
              const [wnx, wny, wnz] = localToWorldVec(dx / d, dy / d, dz / d, sp.yawRad, 0, 0);
              st.x += wnx * pen;
              st.y += wny * pen;
              st.z += wnz * pen;
              const vn = st.vx * wnx + st.vy * wny + st.vz * wnz;
              this.resolveObstacleDamage(wnx, wny, wnz, vn, 5.2, events);
            }
          }
        }
      } else if (
        sp.kind === 'pendulum' ||
        sp.kind === 'sliding_block' ||
        sp.kind === 'rolling_boulder' ||
        sp.kind === 'falling_rock'
      ) {
        const dx = st.x - ob.bobX;
        const dy = st.y - ob.bobY;
        const dz = st.z - ob.bobZ;
        const minR = MARBLE_RADIUS + sp.radius;
        const d = Math.hypot(dx, dy, dz);
        if (d > 1e-4 && d < minR) {
          const nx = dx / d;
          const ny = dy / d;
          const nz = dz / d;
          const pen = minR - d;
          st.x += nx * pen;
          st.y += ny * pen;
          st.z += nz * pen;
          const vn = st.vx * nx + st.vy * ny + st.vz * nz;
          this.resolveObstacleDamage(nx, ny, nz, vn, 5.4, events);
        }
      } else if (sp.kind === 'rotating_bar' || sp.kind === 'spinning_hammer' || sp.kind === 'rotating_gate') {
        const barCount = sp.kind === 'rotating_gate' ? 2 : 1;
        for (let b = 0; b < barCount; b++) {
          const ang = ob.angle + b * (Math.PI * 0.5);
          const dirX = Math.cos(ang);
          const dirZ = Math.sin(ang);
          const relX = st.x - ob.x;
          const relY = st.y - ob.y;
          const relZ = st.z - ob.z;
          const halfBar = sp.length * 0.5;
          const proj = Math.max(-halfBar, Math.min(halfBar, relX * dirX + relZ * dirZ));
          const cx = ob.x + dirX * proj;
          const cz = ob.z + dirZ * proj;
          const dx = st.x - cx;
          const dy = relY;
          const dz = st.z - cz;
          const d = Math.hypot(dx, dy, dz);
          const minR = MARBLE_RADIUS + sp.radius;
          if (d > 1e-4 && d < minR) {
            const nx = dx / d;
            const ny = dy / d;
            const nz = dz / d;
            const pen = minR - d;
            st.x += nx * pen;
            st.y += ny * pen;
            st.z += nz * pen;
            const tanX = -dirZ * proj * sp.speed;
            const tanZ = dirX * proj * sp.speed;
            const relVx = st.vx - tanX;
            const relVz = st.vz - tanZ;
            const vn = relVx * nx + st.vy * ny + relVz * nz;
            this.resolveObstacleDamage(nx, ny, nz, vn, 4.0, events);
          }
        }
      }
    }

    // 7. Collectible Gem Pickups & Magnetic Attraction
    for (const g of this.gems) {
      if (g.collected) continue;
      const dx = st.x - g.x;
      const dy = st.y - g.y;
      const dz = st.z - g.z;
      const d = Math.hypot(dx, dy, dz);
      if (st.magnetRemaining > 0 && d > 0.1 && d < 9.5) {
        const pullStep = Math.min(d, (16.5 - d * 0.8) * dt);
        g.x += (dx / d) * pullStep;
        g.y += (dy / d) * pullStep;
        g.z += (dz / d) * pullStep;
      }
      if (Math.hypot(st.x - g.x, st.y - g.y, st.z - g.z) < MARBLE_RADIUS + 0.72) {
        g.collected = true;
        events.collectedGems += g.spec.value;
        if (g.spec.isSecret) events.collectedSecret = true;
      }
    }

    // 7b. Power-Up Orbs (Speed Boost, Magnet, Shield)
    for (const p of this.powerups) {
      if (p.collected) continue;
      if (Math.hypot(st.x - p.spec.x, st.y - p.spec.y, st.z - p.spec.z) < MARBLE_RADIUS + 0.8) {
        p.collected = true;
        events.activatedPowerup = p.spec.kind;
        if (p.spec.kind === 'speed') {
          st.speedBoostRemaining = 6.5;
        } else if (p.spec.kind === 'magnet') {
          st.magnetRemaining = 9.0;
        } else if (p.spec.kind === 'shield') {
          st.hasShield = true;
        }
      }
    }

    // 8. Angular Rolling Rotation Without Slipping (omega = n x v / R; angle = dist / R)
    st.speed = Math.hypot(st.vx, st.vy, st.vz);
    if (st.grounded) {
      if (st.speed < 0.001) {
        st.angVelX = 0;
        st.angVelY = 0;
        st.angVelZ = 0;
      } else {
        const n = st.surfaceNormal;
        st.angVelX = (n.y * st.vz - n.z * st.vy) / MARBLE_RADIUS;
        st.angVelY = (n.z * st.vx - n.x * st.vz) / MARBLE_RADIUS;
        st.angVelZ = (n.x * st.vy - n.y * st.vx) / MARBLE_RADIUS;
      }
    } else {
      st.angVelX *= 0.994;
      st.angVelY *= 0.994;
      st.angVelZ *= 0.994;
    }

    const angSpeed = Math.hypot(st.angVelX, st.angVelY, st.angVelZ);
    if (angSpeed > 1e-4) {
      const theta = angSpeed * dt;
      const half = theta * 0.5;
      const s = Math.sin(half) / angSpeed;
      const dqX = st.angVelX * s;
      const dqY = st.angVelY * s;
      const dqZ = st.angVelZ * s;
      const dqW = Math.cos(half);
      const [nx, ny, nz, nw] = normQuat(...mulQuat(dqX, dqY, dqZ, dqW, st.qx, st.qy, st.qz, st.qw));
      st.qx = nx;
      st.qy = ny;
      st.qz = nz;
      st.qw = nw;
    }

    if (st.y < this.fallFloorY) {
      events.fell = true;
    }

    return events;
  }

  public getProgressPct(): number {
    if (this.segments.length <= 1) return 100;
    return Math.max(0, Math.min(100, Math.round((this.state.furthestSegIdx / (this.segments.length - 1)) * 100)));
  }

  public getDistanceRemaining(): number {
    const fin = this.segments[this.segments.length - 1];
    if (!fin) return 0;
    return Math.max(0, Math.round(Math.hypot(fin.x - this.state.x, fin.z - this.state.z)));
  }
}
