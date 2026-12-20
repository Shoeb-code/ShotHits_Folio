import { FreeCamera, Vector3 } from '@babylonjs/core';
import type { MarbleState, SegmentRuntime } from '../physics/MarblePhysicsEngine.js';

function wrapAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

export class MarbleCameraController {
  private followYaw = 0;
  private manualYawOffset = 0;
  private manualPitchOffset = 0;
  private manualIdleTimer = 0;
  private isDragging = false;

  private camPos = new Vector3(0, 4.5, -8.5);
  private camLook = new Vector3(0, 1.2, 4);

  constructor(private camera: FreeCamera) {}

  public reset(yawRad: number, x = 0, y = 1, z = 0): void {
    this.followYaw = yawRad;
    this.manualYawOffset = 0;
    this.manualPitchOffset = 0;
    this.manualIdleTimer = 0;
    this.camPos.set(x - Math.sin(yawRad) * 8.2, y + 4.0, z - Math.cos(yawRad) * 8.2);
    this.camLook.set(x + Math.sin(yawRad) * 4.5, y + 0.8, z + Math.cos(yawRad) * 4.5);
    this.camera.position.copyFrom(this.camPos);
    this.camera.setTarget(this.camLook);
  }

  public resetManualOrbit(): void {
    this.manualYawOffset = 0;
    this.manualPitchOffset = 0;
    this.manualIdleTimer = 0;
  }

  public setDragging(dragging: boolean): void {
    this.isDragging = dragging;
    if (dragging) this.manualIdleTimer = 2.6;
  }

  public applyManualDelta(deltaYaw: number, deltaElev: number, sensitivity: 'low' | 'medium' | 'high'): void {
    const mult = sensitivity === 'high' ? 1.5 : sensitivity === 'low' ? 0.65 : 1.0;
    this.manualYawOffset = Math.max(-2.6, Math.min(2.6, this.manualYawOffset + deltaYaw * mult));
    this.manualPitchOffset = Math.max(-1.8, Math.min(3.5, this.manualPitchOffset + deltaElev * mult));
    this.manualIdleTimer = 2.6;
  }

  /**
   * Always returns ONLY the automatic follow heading so manual camera orbiting never breaks steering!
   */
  public getMovementYaw(): number {
    return this.followYaw;
  }

  public update(dt: number, state: MarbleState, segments: SegmentRuntime[]): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    // Blend smoothly toward track heading or horizontal velocity heading when rolling fast
    const horizSpeed = Math.hypot(state.vx, state.vz);
    const desiredYaw =
      horizSpeed > 3.2
        ? wrapAngle(Math.atan2(state.vx, state.vz) * 0.45 + state.courseYawRad * 0.55)
        : state.courseYawRad;

    const diff = wrapAngle(desiredYaw - this.followYaw);
    if (Math.abs(diff) > 0.06) {
      const rate = horizSpeed > 2 ? 2.4 : 1.2;
      this.followYaw = wrapAngle(this.followYaw + diff * Math.min(1, safeDt * rate));
    }

    if (!this.isDragging) {
      if (this.manualIdleTimer > 0) {
        this.manualIdleTimer = Math.max(0, this.manualIdleTimer - safeDt);
      } else {
        this.manualYawOffset *= Math.max(0, 1 - safeDt * 2.2);
        this.manualPitchOffset *= Math.max(0, 1 - safeDt * 2.2);
      }
    }

    const viewYaw = this.followYaw + this.manualYawOffset;
    // Dynamically widen distance slightly at high downhill speeds so upcoming gaps/obstacles are clear
    const speedStretch = Math.min(2.2, horizSpeed * 0.11);
    const dist = 8.6 + speedStretch;
    const slopeTiltLift = state.grounded ? Math.max(-1.0, Math.min(2.2, -state.vy * 0.12)) : 0.4;
    const height = 4.2 + slopeTiltLift + this.manualPitchOffset;

    let desiredPosX = state.x - Math.sin(viewYaw) * dist;
    let desiredPosY = state.y + height;
    let desiredPosZ = state.z - Math.cos(viewYaw) * dist;

    // Terrain/track clearance guard so camera never dips underneath any deck
    for (const seg of segments) {
      if (Math.abs(desiredPosX - seg.x) < seg.spec.width && Math.abs(desiredPosZ - seg.z) < seg.spec.length * 0.6) {
        const minCamY = seg.y + seg.spec.thickness * 0.5 + 1.5;
        if (desiredPosY < minCamY) desiredPosY = minCamY;
      }
    }

    const lookAheadX = state.x + Math.sin(this.followYaw) * 5.2 + state.vx * 0.15;
    const lookAheadY = state.y + 0.8 + Math.max(-1.5, Math.min(1.5, state.vy * 0.08));
    const lookAheadZ = state.z + Math.cos(this.followYaw) * 5.2 + state.vz * 0.15;

    const posBlend = Math.min(1, safeDt * 7.5);
    const lookBlend = Math.min(1, safeDt * 9.0);
    Vector3.LerpToRef(this.camPos, new Vector3(desiredPosX, desiredPosY, desiredPosZ), posBlend, this.camPos);
    Vector3.LerpToRef(this.camLook, new Vector3(lookAheadX, lookAheadY, lookAheadZ), lookBlend, this.camLook);

    this.camera.position.copyFrom(this.camPos);
    this.camera.setTarget(this.camLook);
  }
}
