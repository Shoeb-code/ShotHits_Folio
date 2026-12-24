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

  private shakeAmp = 0;
  private shakeTimer = 0;
  private bounceDip = 0;
  private fovTarget = 0.8;

  private camPos = new Vector3(0, 4.5, -8.5);
  private camLook = new Vector3(0, 1.2, 4);

  constructor(private camera: FreeCamera) {
    this.camera.fov = 0.8;
  }

  public reset(yawRad: number, x = 0, y = 1, z = 0): void {
    this.followYaw = yawRad;
    this.manualYawOffset = 0;
    this.manualPitchOffset = 0;
    this.manualIdleTimer = 0;
    this.shakeAmp = 0;
    this.bounceDip = 0;
    this.fovTarget = 0.8;
    this.camera.fov = 0.8;
    this.camPos.set(x - Math.sin(yawRad) * 8.4, y + 4.1, z - Math.cos(yawRad) * 8.4);
    this.camLook.set(x + Math.sin(yawRad) * 4.5, y + 0.85, z + Math.cos(yawRad) * 4.5);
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

  public triggerFeedback(
    kind: 'jump' | 'land' | 'boost' | 'checkpoint' | 'collision',
    intensity = 0.6
  ): void {
    if (kind === 'jump') {
      this.bounceDip = -0.18;
    } else if (kind === 'land') {
      this.bounceDip = Math.min(0.45, 0.16 * intensity);
    } else if (kind === 'boost') {
      this.fovTarget = 0.92;
    } else if (kind === 'checkpoint') {
      this.shakeAmp = Math.max(this.shakeAmp, 0.08);
      this.fovTarget = 0.86;
    } else if (kind === 'collision') {
      this.shakeAmp = Math.max(this.shakeAmp, 0.28 * intensity);
    }
  }

  public getMovementYaw(): number {
    return this.followYaw;
  }

  public updateVictoryOrbit(dt: number, marbleX: number, marbleY: number, marbleZ: number, time: number): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const orbitAngle = this.followYaw + time * 0.55;
    const targetPos = new Vector3(
      marbleX - Math.sin(orbitAngle) * 7.8,
      marbleY + 3.6,
      marbleZ - Math.cos(orbitAngle) * 7.8
    );
    const targetLook = new Vector3(marbleX, marbleY + 0.7, marbleZ);
    Vector3.LerpToRef(this.camPos, targetPos, Math.min(1, safeDt * 3.5), this.camPos);
    Vector3.LerpToRef(this.camLook, targetLook, Math.min(1, safeDt * 5.0), this.camLook);
    this.camera.position.copyFrom(this.camPos);
    this.camera.setTarget(this.camLook);
  }

  public update(dt: number, state: MarbleState, segments: SegmentRuntime[]): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    const horizSpeed = Math.hypot(state.vx, state.vz);
    const desiredYaw =
      horizSpeed > 3.2
        ? wrapAngle(Math.atan2(state.vx, state.vz) * 0.45 + state.courseYawRad * 0.55)
        : state.courseYawRad;

    const diff = wrapAngle(desiredYaw - this.followYaw);
    if (Math.abs(diff) > 0.05) {
      const rate = horizSpeed > 2 ? 2.6 : 1.3;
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

    this.bounceDip *= Math.max(0, 1 - safeDt * 8.5);
    if (this.shakeAmp > 0.002) {
      this.shakeTimer += safeDt * 42;
      this.shakeAmp *= Math.max(0, 1 - safeDt * 7.5);
    } else {
      this.shakeAmp = 0;
    }

    const desiredFov = state.speedBoostRemaining > 0 ? 0.92 : 0.8 + Math.min(0.08, horizSpeed * 0.003);
    this.fovTarget += (desiredFov - this.fovTarget) * Math.min(1, safeDt * 4.0);
    this.camera.fov += (this.fovTarget - this.camera.fov) * Math.min(1, safeDt * 6.5);

    const viewYaw = this.followYaw + this.manualYawOffset;
    const speedStretch = Math.min(2.4, horizSpeed * 0.11);
    const dist = 8.6 + speedStretch;
    const slopeTiltLift = state.grounded ? Math.max(-1.0, Math.min(2.3, -state.vy * 0.12)) : 0.55;
    const height = 4.2 + slopeTiltLift + this.manualPitchOffset - this.bounceDip;

    const desiredPosX = state.x - Math.sin(viewYaw) * dist;
    let desiredPosY = state.y + height;
    const desiredPosZ = state.z - Math.cos(viewYaw) * dist;

    // Prevent camera from dipping below tracks or clipping tunnel roofs
    for (const seg of segments) {
      if (Math.abs(desiredPosX - seg.x) < seg.spec.width + 1.5 && Math.abs(desiredPosZ - seg.z) < seg.spec.length * 0.65) {
        const minCamY = seg.y + seg.spec.thickness * 0.5 + (seg.spec.isTunnel ? 4.4 : 1.5);
        if (desiredPosY < minCamY) desiredPosY = minCamY;
      }
    }

    const lookAheadX = state.x + Math.sin(this.followYaw) * 5.2 + state.vx * 0.15;
    const lookAheadY = state.y + 0.8 + Math.max(-1.5, Math.min(1.5, state.vy * 0.08));
    const lookAheadZ = state.z + Math.cos(this.followYaw) * 5.2 + state.vz * 0.15;

    const posBlend = Math.min(1, safeDt * 7.8);
    const lookBlend = Math.min(1, safeDt * 9.2);
    Vector3.LerpToRef(this.camPos, new Vector3(desiredPosX, desiredPosY, desiredPosZ), posBlend, this.camPos);
    Vector3.LerpToRef(this.camLook, new Vector3(lookAheadX, lookAheadY, lookAheadZ), lookBlend, this.camLook);

    const sx = Math.sin(this.shakeTimer) * this.shakeAmp;
    const sy = Math.cos(this.shakeTimer * 1.3) * this.shakeAmp * 0.7;
    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.setTarget(this.camLook);
  }
}
