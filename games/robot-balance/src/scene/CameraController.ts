import { FreeCamera, Vector3 } from '@babylonjs/core';
import type { ObstacleRuntime, PlatformRuntime } from '../physics/PhysicsManager.js';
import type { RobotPhysicsState } from '../types.js';

function wrapAngle(a: number): number {
  let res = a;
  while (res > Math.PI) res -= Math.PI * 2;
  while (res < -Math.PI) res += Math.PI * 2;
  return res;
}

export class CameraController {
  private camera: FreeCamera;
  private lookTarget = new Vector3(0, 1.2, 4);
  private smoothYaw = 0;
  private filteredTargetYaw = 0;
  private currentBackDist = 8.4;

  constructor(camera: FreeCamera) {
    this.camera = camera;
    this.camera.parent = null;
    this.camera.upVector = Vector3.Up();
  }

  public resetHeading(yawRad = 0): void {
    this.smoothYaw = wrapAngle(yawRad);
    this.filteredTargetYaw = this.smoothYaw;
    this.currentBackDist = 8.4;
  }

  public updateIdle(timeSec: number): void {
    this.camera.position.set(Math.sin(timeSec * 0.35) * 3.0, 4.5, -7.6);
    this.camera.setTarget(new Vector3(0, 1.2, 4));
  }

  public updateFollow(
    dt: number,
    state: RobotPhysicsState,
    targetHeadingYawRad: number,
    sensitivity = 1.0,
    falling = false,
    platforms: PlatformRuntime[] = [],
    obstacles: ObstacleRuntime[] = []
  ): void {
    // 1. Deadzone filter avoids twitching camera on tiny balance wobbles
    const headingDelta = wrapAngle(targetHeadingYawRad - this.filteredTargetYaw);
    if (Math.abs(headingDelta) > 0.04) {
      this.filteredTargetYaw = wrapAngle(
        this.filteredTargetYaw + headingDelta * Math.min(1, dt * (5.2 * sensitivity))
      );
    }

    // 2. Smooth shortest-angle yaw orbit 100% behind the robot's new heading (never 360° flip!)
    const yawDiff = wrapAngle(this.filteredTargetYaw - this.smoothYaw);
    this.smoothYaw = wrapAngle(
      this.smoothYaw + yawDiff * Math.min(1, dt * (3.1 * sensitivity))
    );

    const fx = Math.sin(this.smoothYaw);
    const fz = Math.cos(this.smoothYaw);

    const baseDist = falling ? 10.2 : 8.6;
    let safeDist = baseDist;
    let extraHeight = 0;

    // 3. Camera visibility & anti-clipping check against tall pillars/obstacles behind robot
    for (let probe = 1; probe <= 3; probe++) {
      const checkDist = (baseDist * probe) / 3;
      const px = state.x - fx * checkDist;
      const pz = state.z - fz * checkDist;
      const py = state.y + 4.4;

      for (const p of platforms) {
        if (p.collapsed) continue;
        const hw = p.spec.size.x * 0.5 + 0.3;
        const hl = p.spec.size.z * 0.5 + 0.3;
        const topY = p.y + p.spec.size.y * 0.5;
        const botY = p.y - p.spec.size.y * 0.5 - 2.0;
        if (
          py <= topY + 0.6 &&
          py >= botY &&
          Math.abs(px - p.x) <= hw &&
          Math.abs(pz - p.z) <= hl
        ) {
          extraHeight = Math.max(extraHeight, topY - state.y + 2.2);
          safeDist = Math.min(safeDist, Math.max(5.2, checkDist - 0.6));
        }
      }

      for (const o of obstacles) {
        if (Math.hypot(px - o.x, pz - o.z) < o.spec.radius + 0.6 && py < o.y + o.spec.height + 0.8) {
          extraHeight = Math.max(extraHeight, 1.8);
        }
      }
    }

    this.currentBackDist += (safeDist - this.currentBackDist) * Math.min(1, dt * 8);

    const damp = Math.min(1, dt * (7.5 * sensitivity));
    const targetCamX = state.x - fx * this.currentBackDist;
    const targetCamY = Math.max(-4, state.y) + (falling ? 5.6 : 4.55) + extraHeight;
    const targetCamZ = state.z - fz * this.currentBackDist;

    this.camera.position.x += (targetCamX - this.camera.position.x) * damp;
    this.camera.position.y += (targetCamY - this.camera.position.y) * Math.min(1, dt * 6.0);
    this.camera.position.z += (targetCamZ - this.camera.position.z) * damp;

    // 4. Speed-scaled look-ahead along robot's current forward vector so upcoming gaps/hazards stay clearly framed
    const horizSpeed = Math.hypot(state.vx, state.vz);
    const lookAhead = 2.4 + Math.min(2.2, horizSpeed * 0.28);
    const rFwdX = Math.sin(state.facingYaw);
    const rFwdZ = Math.cos(state.facingYaw);

    const desiredLookX = state.x + (fx * 0.55 + rFwdX * 0.45) * lookAhead;
    const desiredLookY = state.y + 1.05;
    const desiredLookZ = state.z + (fz * 0.55 + rFwdZ * 0.45) * lookAhead;

    this.lookTarget.x += (desiredLookX - this.lookTarget.x) * damp;
    this.lookTarget.y += (desiredLookY - this.lookTarget.y) * damp;
    this.lookTarget.z += (desiredLookZ - this.lookTarget.z) * damp;
    this.camera.upVector = Vector3.Up();
    this.camera.setTarget(this.lookTarget);
  }

  public getSmoothedYaw(): number {
    return this.smoothYaw;
  }
}
