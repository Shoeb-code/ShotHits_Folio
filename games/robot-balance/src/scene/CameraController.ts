import { FreeCamera, Vector3 } from '@babylonjs/core';
import type { ObstacleRuntime, PlatformRuntime } from '../physics/PhysicsManager.js';
import type { BalanceSettings, RobotPhysicsState } from '../types.js';

function wrapAngle(a: number): number {
  let res = a;
  while (res > Math.PI) res -= Math.PI * 2;
  while (res < -Math.PI) res += Math.PI * 2;
  return res;
}

export class CameraController {
  private camera: FreeCamera;
  private lookTarget = new Vector3(0, 1.2, 4);

  // Automatic camera heading (gently follows robot major turns)
  private autoYaw = 0;
  private filteredTargetYaw = 0;

  // Manual mouse / trackpad orbit offsets (never steer the robot!)
  private manualYawOffset = 0;
  private manualElevOffset = 0;
  private manualIdleTimer = 0;
  private isDraggingManual = false;
  private currentBackDist = 9.0;

  constructor(camera: FreeCamera) {
    this.camera = camera;
    this.camera.parent = null;
    this.camera.upVector = Vector3.Up();
  }

  public resetHeading(yawRad = 0): void {
    this.autoYaw = wrapAngle(yawRad);
    this.filteredTargetYaw = this.autoYaw;
    this.manualYawOffset = 0;
    this.manualElevOffset = 0;
    this.manualIdleTimer = 0;
    this.isDraggingManual = false;
  }

  public resetManualCamera(): void {
    this.manualYawOffset = 0;
    this.manualElevOffset = 0;
    this.manualIdleTimer = 0;
    this.isDraggingManual = false;
  }

  public setManualDragging(dragging: boolean): void {
    this.isDraggingManual = dragging;
    if (dragging) this.manualIdleTimer = 2.4;
  }

  public applyManualDelta(deltaYaw: number, deltaElev: number, sensitivityTier: BalanceSettings['cameraSensitivityTier'] = 'low'): void {
    const mult = sensitivityTier === 'high' ? 1.45 : sensitivityTier === 'medium' ? 1.0 : 0.65;
    this.manualYawOffset = Math.max(-2.65, Math.min(2.65, this.manualYawOffset + deltaYaw * mult));
    this.manualElevOffset = Math.max(-1.6, Math.min(3.6, this.manualElevOffset + deltaElev * mult));
    this.manualIdleTimer = 2.4;
  }

  public updateIdle(timeSec: number): void {
    this.camera.position.set(Math.sin(timeSec * 0.35) * 3.0, 4.5, -7.6);
    this.camera.setTarget(new Vector3(0, 1.2, 4));
  }

  public updateFollow(
    dt: number,
    state: RobotPhysicsState,
    settings: Pick<
      BalanceSettings,
      'cameraSensitivityTier' | 'cameraFollowStrength' | 'cameraDistance' | 'cameraHeight' | 'cameraAutoFollow'
    >,
    falling = false,
    platforms: PlatformRuntime[] = [],
    obstacles: ObstacleRuntime[] = []
  ): void {
    const horizSpeed = Math.hypot(state.vx, state.vz);

    if (this.manualIdleTimer > 0 && !this.isDraggingManual) {
      this.manualIdleTimer = Math.max(0, this.manualIdleTimer - dt);
    }

    // 1. Automatic camera follow (only when enabled, idle manual timer expired, & robot moving past heading threshold)
    const followRate =
      settings.cameraFollowStrength === 'high'
        ? 2.2
        : settings.cameraFollowStrength === 'medium'
          ? 1.3
          : 0.72;

    if (settings.cameraAutoFollow && !this.isDraggingManual && this.manualIdleTimer <= 0) {
      // Gradually relax manual orbit offsets back behind the robot
      this.manualYawOffset += (0 - this.manualYawOffset) * Math.min(1, dt * 1.65);
      this.manualElevOffset += (0 - this.manualElevOffset) * Math.min(1, dt * 1.65);

      // Keep camera steady while standing still unless a large heading difference exists
      const headingDelta = wrapAngle(state.facingYaw - this.filteredTargetYaw);
      const threshold = horizSpeed < 0.35 ? 0.35 : 0.14; // ignore minor micro-adjustments (~8°)
      if (Math.abs(headingDelta) > threshold) {
        this.filteredTargetYaw = wrapAngle(
          this.filteredTargetYaw + headingDelta * Math.min(1, dt * followRate * 1.5)
        );
      }

      const yawDiff = wrapAngle(this.filteredTargetYaw - this.autoYaw);
      this.autoYaw = wrapAngle(this.autoYaw + yawDiff * Math.min(1, dt * followRate));
    }

    // 2. Final rendered camera angle combines calm autoYaw + manual mouse/trackpad orbit
    const renderYaw = wrapAngle(this.autoYaw + this.manualYawOffset);
    const fx = Math.sin(renderYaw);
    const fz = Math.cos(renderYaw);

    const presetDist =
      settings.cameraDistance === 'near' ? 7.2 : settings.cameraDistance === 'far' ? 11.2 : 9.0;
    const baseDist = falling ? presetDist + 1.6 : presetDist;
    const presetHeight =
      settings.cameraHeight === 'low' ? 3.4 : settings.cameraHeight === 'high' ? 5.9 : 4.6;

    let safeDist = baseDist;
    let extraHeight = 0;

    // 3. Camera visibility & anti-clipping rays
    for (let probe = 1; probe <= 3; probe++) {
      const checkDist = (baseDist * probe) / 3;
      const px = state.x - fx * checkDist;
      const pz = state.z - fz * checkDist;
      const py = state.y + presetHeight + this.manualElevOffset;

      for (const p of platforms) {
        if (p.collapsed) continue;
        const hw = p.spec.size.x * 0.5 + 0.3;
        const hl = p.spec.size.z * 0.5 + 0.3;
        const topY = p.y + p.spec.size.y * 0.5;
        const botY = p.y - p.spec.size.y * 0.5 - 2.0;
        if (py <= topY + 0.6 && py >= botY && Math.abs(px - p.x) <= hw && Math.abs(pz - p.z) <= hl) {
          extraHeight = Math.max(extraHeight, topY - state.y + 2.0);
          safeDist = Math.min(safeDist, Math.max(5.2, checkDist - 0.6));
        }
      }
      for (const o of obstacles) {
        if (Math.hypot(px - o.x, pz - o.z) < o.spec.radius + 0.6 && py < o.y + o.spec.height + 0.8) {
          extraHeight = Math.max(extraHeight, 1.6);
        }
      }
    }

    this.currentBackDist += (safeDist - this.currentBackDist) * Math.min(1, dt * 8);

    const camPosDamp = Math.min(1, dt * 7.2);
    const targetCamX = state.x - fx * this.currentBackDist;
    const targetCamY = Math.max(-4, state.y) + (falling ? presetHeight + 1.1 : presetHeight) + this.manualElevOffset + extraHeight;
    const targetCamZ = state.z - fz * this.currentBackDist;

    this.camera.position.x += (targetCamX - this.camera.position.x) * camPosDamp;
    this.camera.position.y += (targetCamY - this.camera.position.y) * Math.min(1, dt * 6.0);
    this.camera.position.z += (targetCamZ - this.camera.position.z) * camPosDamp;

    // 4. Subtle look-ahead along rendered view direction
    const lookAhead = 2.0 + Math.min(1.8, horizSpeed * 0.24);
    const desiredLookX = state.x + fx * lookAhead;
    const desiredLookY = state.y + 1.05;
    const desiredLookZ = state.z + fz * lookAhead;

    this.lookTarget.x += (desiredLookX - this.lookTarget.x) * camPosDamp;
    this.lookTarget.y += (desiredLookY - this.lookTarget.y) * camPosDamp;
    this.lookTarget.z += (desiredLookZ - this.lookTarget.z) * camPosDamp;
    this.camera.upVector = Vector3.Up();
    this.camera.setTarget(this.lookTarget);
  }

  // Movement controller reads ONLY autoYaw so manual mouse/trackpad orbit never alters robot steering!
  public getMovementYaw(): number {
    return this.autoYaw;
  }

  public getSmoothedYaw(): number {
    return wrapAngle(this.autoYaw + this.manualYawOffset);
  }

  public getManualOffsets(): { yaw: number; elev: number; idleTimer: number } {
    return { yaw: this.manualYawOffset, elev: this.manualElevOffset, idleTimer: this.manualIdleTimer };
  }
}
