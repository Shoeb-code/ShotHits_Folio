import type {
  CollectibleGemSpec,
  MarbleObstacleSpec,
  MarbleWorldTheme,
  SegmentKind,
  TrackSegmentSpec,
} from '../types.js';

export const FIXED_DT = 1 / 120;
export const MARBLE_RADIUS = 0.52;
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
  breakTriggered: boolean;
  breakTimer: number;
  broken: boolean;
  fallOffset: number;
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
  surfaceNormal: { x: number; y: number; z: number };
  courseYawRad: number;
  checkpointIdx: number;
  checkpointX: number;
  checkpointY: number;
  checkpointZ: number;
  checkpointYaw: number;
  coyoteTimer: number;
  standingSegIdx: number;
}

export interface PhysicsInput {
  moveX: number; // -1..1
  moveZ: number; // -1..1 (forward/brake)
  jumpRequested: boolean;
  cameraYawRad?: number;
}

export interface PhysicsStepEvents {
  landed: boolean;
  jumped: boolean;
  bounced: boolean;
  boosted: boolean;
  collidedIntensity: number;
  collectedGems: number;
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
  // Apply Roll (Z), then Pitch (X where positive pitch tilts +Z forward UPWARD -> -pitch rotation around +X in LH), then Yaw (Y)
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const x1 = lx * cr - ly * sr;
  const y1 = lx * sr + ly * cr;
  const z1 = lz;

  // Positive pitchRad means forward (+Z) goes UP (+Y), so around +X in Babylon left-handed coords:
  // y' = y*cos(p) + z*sin(p), z' = -y*sin(p) + z*cos(p)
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
  // Inverse Yaw -> Inverse Pitch -> Inverse Roll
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

export class MarblePhysicsEngine {
  public segments: SegmentRuntime[] = [];
  public obstacles: ObstacleRuntime[] = [];
  public gems: GemRuntime[] = [];
  public state: MarbleState;

  private simTime = 0;
  private hitFinish = false;

  constructor(
    segments: TrackSegmentSpec[],
    obstacles: MarbleObstacleSpec[],
    gems: CollectibleGemSpec[],
    private fallFloorY: number,
    private worldStyle: MarbleWorldTheme['style'] = 'sky'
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
      breakTriggered: false,
      breakTimer: 0,
      broken: false,
      fallOffset: 0,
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
    this.gems = gems.map((g) => ({ spec: g, collected: false }));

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
      surfaceNormal: { x: 0, y: 1, z: 0 },
      courseYawRad: s0.yawRad,
      checkpointIdx: 0,
      checkpointX: s0.x,
      checkpointY: startY,
      checkpointZ: s0.z,
      checkpointYaw: s0.yawRad,
      coyoteTimer: 0,
      standingSegIdx: 0,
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

    // Restore breakable tiles so player is never soft-locked on retry!
    for (const seg of this.segments) {
      seg.breakTriggered = false;
      seg.breakTimer = 0;
      seg.broken = false;
      seg.fallOffset = 0;
    }
  }

  public resetLevel(): void {
    const s0 = this.segments[0].spec;
    const startY = s0.y + s0.thickness * 0.5 + MARBLE_RADIUS + 0.04;
    this.simTime = 0;
    this.hitFinish = false;
    this.state.checkpointIdx = 0;
    this.state.checkpointX = s0.x;
    this.state.checkpointY = startY;
    this.state.checkpointZ = s0.z;
    this.state.checkpointYaw = s0.yawRad;
    this.state.qx = 0;
    this.state.qy = 0;
    this.state.qz = 0;
    this.state.qw = 1;
    for (const g of this.gems) g.collected = false;
    this.respawnAtCheckpoint();
  }

  public stepFixed(dt: number, input: PhysicsInput): PhysicsStepEvents {
    const events: PhysicsStepEvents = {
      landed: false,
      jumped: false,
      bounced: false,
      boosted: false,
      collidedIntensity: 0,
      collectedGems: 0,
      activatedCheckpoint: null,
      reachedFinish: false,
      fell: false,
      impactPos: null,
    };

    this.simTime += dt;
    const st = this.state;
    const wasGrounded = st.grounded;

    // 1. Update kinematic moving platforms & falling breakable tiles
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

      if (seg.breakTriggered && !seg.broken) {
        seg.breakTimer += dt;
        if (seg.breakTimer >= 0.65) {
          seg.broken = true;
        }
      }
      if (seg.broken && seg.fallOffset > -18) {
        seg.fallOffset -= 14 * dt;
      }

      seg.dx = seg.x - seg.prevX;
      seg.dy = seg.y - seg.prevY;
      seg.dz = seg.z - seg.prevZ;
    }

    // 2. Carry marble cleanly if standing on a moving platform
    if (st.grounded && st.standingSegIdx >= 0) {
      const standing = this.segments[st.standingSegIdx];
      if (standing && !standing.broken) {
        st.x += standing.dx;
        st.y += standing.dy;
        st.z += standing.dz;
      }
    }

    // 3. Update animated 3D obstacles (rotating bars, hammers, pendulums, bouncers, sliders)
    for (const ob of this.obstacles) {
      if (ob.spec.kind === 'rotating_bar' || ob.spec.kind === 'spinning_hammer') {
        ob.angle = (ob.spec.phase + this.simTime * ob.spec.speed) % (Math.PI * 2);
      } else if (ob.spec.kind === 'pendulum') {
        ob.pendulumAngle = Math.sin(this.simTime * ob.spec.speed + ob.spec.phase) * 1.05;
        const rodLen = ob.spec.length;
        const rightX = Math.cos(ob.spec.yawRad);
        const rightZ = -Math.sin(ob.spec.yawRad);
        const lateral = Math.sin(ob.pendulumAngle) * rodLen;
        const drop = Math.cos(ob.pendulumAngle) * rodLen;
        ob.bobX = ob.spec.x + rightX * lateral;
        ob.bobY = ob.spec.y - drop;
        ob.bobZ = ob.spec.z + rightZ * lateral;
      } else if (ob.spec.kind === 'sliding_block') {
        const amp = ob.spec.amp ?? 2.2;
        ob.slideOffset = Math.sin(this.simTime * ob.spec.speed + ob.spec.phase) * amp;
        const rightX = Math.cos(ob.spec.yawRad);
        const rightZ = -Math.sin(ob.spec.yawRad);
        ob.bobX = ob.spec.x + rightX * ob.slideOffset;
        ob.bobY = ob.spec.y;
        ob.bobZ = ob.spec.z + rightZ * ob.slideOffset;
      }
    }

    // 4. Compute camera-relative driving force + gravity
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

    // Apply gravity always
    st.vy += GRAVITY * dt;

    // Apply player rolling torque acceleration (full control on ground, reduced steering in mid-air)
    const isIceSurface = st.grounded && (st.surfaceKind === 'ice' || this.worldStyle === 'arctic');
    const accel = st.grounded ? (isIceSurface ? 17.5 : 28.5) : 11.0;

    if (st.grounded) {
      // Project horizontal drive onto surface slope normal plane so uphill/downhill feel authentic!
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

    // Jump impulse with short coyote window
    if (st.grounded) st.coyoteTimer = 0.1;
    else st.coyoteTimer = Math.max(0, st.coyoteTimer - dt);

    if (input.jumpRequested && (st.grounded || st.coyoteTimer > 0)) {
      st.vy = 11.4;
      st.grounded = false;
      st.coyoteTimer = 0;
      events.jumped = true;
    }

    // Rolling damping & braking
    const drag = st.grounded ? (isIceSurface ? 0.22 : 0.65) : 0.12;
    const dampFactor = Math.max(0, 1 - drag * dt);
    st.vx *= dampFactor;
    st.vz *= dampFactor;

    // Integrate marble center position
    st.x += st.vx * dt;
    st.y += st.vy * dt;
    st.z += st.vz * dt;

    // 5. Continuous Sphere-vs-Track-Segments Collision Resolution
    st.grounded = false;
    st.standingSegIdx = -1;
    st.surfaceKind = null;
    let bestGroundPen = -1;

    for (let idx = 0; idx < this.segments.length; idx++) {
      const seg = this.segments[idx];
      if (seg.broken) continue;

      const s = seg.spec;
      // Fast coarse AABB cull
      const boundR = Math.max(s.length, s.width) * 0.65 + 2.5;
      if (Math.abs(st.x - seg.x) > boundR || Math.abs(st.z - seg.z) > boundR) continue;

      const [lx, ly, lz] = worldToLocalVec(st.x - seg.x, st.y - seg.y, st.z - seg.z, s.yawRad, s.pitchRad, s.rollRad);
      const halfW = s.width * 0.5;
      const halfT = s.thickness * 0.5;
      const halfL = s.length * 0.5;

      // Top floor deck / curved half-pipe profile
      if (Math.abs(lz) <= halfL + 0.18 && Math.abs(lx) <= halfW + MARBLE_RADIUS * 0.85) {
        let surfaceTopY = halfT;
        let lnX = 0;
        let lnY = 1;
        let lnZ = 0;

        if (s.isHalfPipe) {
          const u = Math.max(-1, Math.min(1, lx / halfW));
          const lift = u * u * 1.45;
          surfaceTopY = halfT + lift;
          // Analytic tangent slope dy/dx = 2 * 1.45 * u / halfW
          const slope = (2.9 * u) / Math.max(0.5, halfW);
          const nLen = Math.hypot(slope, 1);
          lnX = -slope / nLen;
          lnY = 1 / nLen;
        }

        const clampedX = Math.max(-halfW, Math.min(halfW, lx));
        const clampedZ = Math.max(-halfL, Math.min(halfL, lz));
        const dxEdge = lx - clampedX;
        const dzEdge = lz - clampedZ;
        const dySurface = ly - surfaceTopY;

        // Only collide top deck when sphere is above slab bottom and near top deck
        if (ly >= -halfT * 0.6 && dySurface < MARBLE_RADIUS && Math.abs(dxEdge) <= MARBLE_RADIUS && Math.abs(dzEdge) <= MARBLE_RADIUS) {
          // If inside segment footprint along X/Z -> direct floor contact along surface normal
          const onFootprint = Math.abs(lx) <= halfW + 0.08 && Math.abs(lz) <= halfL + 0.12;
          if (onFootprint) {
            const pen = MARBLE_RADIUS - dySurface;
            if (pen > 0 && pen < MARBLE_RADIUS * 1.9) {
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
                  st.vy = Math.max(st.vy, 14.5);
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
                st.surfaceKind = s.kind;
                st.surfaceNormal = { x: wnx, y: wny, z: wnz };
                st.courseYawRad = s.yawRad;

                if (s.isBreakable) seg.breakTriggered = true;
                if (s.kind === 'boost_pad') {
                  const [bx, by, bz] = localToWorldVec(0, 0, 1, s.yawRad, s.pitchRad, s.rollRad);
                  const speedForward = st.vx * bx + st.vy * by + st.vz * bz;
                  if (speedForward < 22) {
                    st.vx += bx * 36 * dt;
                    st.vy += by * 36 * dt;
                    st.vz += bz * 36 * dt;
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
        }
      }

      // Guardrail Side Walls (actual physical wall collision & rebound!)
      if (s.hasWalls && Math.abs(lz) <= halfL && ly >= -0.2 && ly <= halfT + 1.15) {
        const wallInner = halfW - 0.14;
        if (Math.abs(lx) > wallInner - MARBLE_RADIUS) {
          const sign = lx > 0 ? 1 : -1;
          const penWall = Math.abs(lx) - (wallInner - MARBLE_RADIUS);
          if (penWall > 0 && penWall < 1.2) {
            const [wnx, wny, wnz] = localToWorldVec(-sign, 0, 0, s.yawRad, s.pitchRad, s.rollRad);
            st.x += wnx * penWall;
            st.y += wny * penWall;
            st.z += wnz * penWall;
            const vn = st.vx * wnx + st.vy * wny + st.vz * wnz;
            if (vn < 0) {
              const impact = Math.abs(vn);
              st.vx -= 1.52 * vn * wnx;
              st.vy -= 1.52 * vn * wny;
              st.vz -= 1.52 * vn * wnz;
              if (impact > 2.2) {
                events.collidedIntensity = Math.max(events.collidedIntensity, Math.min(1, impact / 12));
                events.impactPos = { x: st.x, y: st.y, z: st.z };
              }
            }
          }
        }
      }
    }

    if (st.grounded && !wasGrounded) {
      events.landed = true;
      events.impactPos = { x: st.x, y: st.y - MARBLE_RADIUS, z: st.z };
    }

    // 6. Dynamic Obstacle Collisions (sweeping bars, hammers, pendulums, bouncers, sliding blocks)
    for (const ob of this.obstacles) {
      const sp = ob.spec;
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
      } else if (sp.kind === 'pendulum' || sp.kind === 'sliding_block') {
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
          if (vn < 0) {
            st.vx -= 1.65 * vn * nx;
            st.vy -= 1.65 * vn * ny;
            st.vz -= 1.65 * vn * nz;
          }
          // Add obstacle swing/slide kick
          st.vx += nx * 5.2;
          st.vz += nz * 5.2;
          events.collidedIntensity = 0.85;
          events.impactPos = { x: st.x, y: st.y, z: st.z };
        }
      } else if (sp.kind === 'rotating_bar' || sp.kind === 'spinning_hammer') {
        // Horizontal capsule centered at (ob.x, ob.y, ob.z) aligned with ob.angle
        const dirX = Math.cos(ob.angle);
        const dirZ = Math.sin(ob.angle);
        const relX = st.x - ob.x;
        const relY = st.y - ob.y;
        const relZ = st.z - ob.z;
        const halfBar = sp.length * 0.5;
        const proj = Math.max(-halfBar, Math.min(halfBar, relX * dirX + relZ * dirZ));
        const cx = ob.x + dirX * proj;
        const cy = ob.y;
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
          // Rotational tangential velocity of bar at contact point: v_bar = omega x r
          const tanX = -dirZ * proj * sp.speed;
          const tanZ = dirX * proj * sp.speed;
          const relVx = st.vx - tanX;
          const relVz = st.vz - tanZ;
          const vn = relVx * nx + st.vy * ny + relVz * nz;
          if (vn < 0) {
            st.vx -= 1.55 * vn * nx;
            st.vy -= 1.55 * vn * ny;
            st.vz -= 1.55 * vn * nz;
          }
          events.collidedIntensity = 0.8;
          events.impactPos = { x: st.x, y: st.y, z: st.z };
        }
      }
    }

    // 7. Collectible Gem Pickups
    for (const g of this.gems) {
      if (g.collected) continue;
      const d = Math.hypot(st.x - g.spec.x, st.y - g.spec.y, st.z - g.spec.z);
      if (d < MARBLE_RADIUS + 0.65) {
        g.collected = true;
        events.collectedGems += g.spec.value;
      }
    }

    // 8. True Angular Rolling Conversion (omega = n x v / R) -> Quaternion integration
    st.speed = Math.hypot(st.vx, st.vy, st.vz);
    if (st.grounded) {
      const n = st.surfaceNormal;
      const rvx = st.vx;
      const rvy = st.vy;
      const rvz = st.vz;
      // cross(n, v) / R
      st.angVelX = (n.y * rvz - n.z * rvy) / MARBLE_RADIUS;
      st.angVelY = (n.z * rvx - n.x * rvz) / MARBLE_RADIUS;
      st.angVelZ = (n.x * rvy - n.y * rvx) / MARBLE_RADIUS;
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

    // 9. Out-of-bounds fall check
    if (st.y < this.fallFloorY) {
      events.fell = true;
    }

    return events;
  }

  public getDistanceRemaining(): number {
    const fin = this.segments[this.segments.length - 1];
    if (!fin) return 0;
    return Math.max(0, Math.round(Math.hypot(fin.x - this.state.x, fin.z - this.state.z)));
  }
}
