import { FreeCamera, Scene, Vector3 } from '@babylonjs/core';
import type { CameraMode } from '../types.js';

export class CameraController {
  public readonly camera: FreeCamera;
  private mode: CameraMode = 'chase';
  private showroomAngle = 0.78;
  private showroomDistance = 6.2;
  private smoothedTarget = new Vector3(0, 0.9, 8);
  private impactPulse = 0;

  constructor(scene: Scene) {
    this.camera = new FreeCamera('apexCamera', new Vector3(0, 4, -10), scene);
    this.camera.fov = 0.82;
    this.camera.minZ = 0.25;
    this.camera.maxZ = 1400;
    scene.activeCamera = this.camera;
  }

  public getMode(): CameraMode {
    return this.mode;
  }

  public cycleMode(): CameraMode {
    const order: CameraMode[] = ['chase', 'close', 'hood'];
    this.mode = order[(order.indexOf(this.mode) + 1) % order.length];
    return this.mode;
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
  }

  public snapToCar(carX: number, carY: number, carZ: number, heading: number): void {
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    this.camera.position.set(carX - fx * 9.0, carY + 3.4, carZ - fz * 9.0);
    this.smoothedTarget.set(carX + fx * 10, carY + 0.95, carZ + fz * 10);
    this.camera.setTarget(this.smoothedTarget);
  }

  public setShowroomOrbit(deltaRadians: number): void {
    this.showroomAngle += deltaRadians;
  }

  public setShowroomPreset(preset: 'quarter' | 'side' | 'rear'): void {
    if (preset === 'quarter') {
      this.showroomAngle = 0.78;
      this.showroomDistance = 6.1;
    } else if (preset === 'side') {
      this.showroomAngle = Math.PI / 2;
      this.showroomDistance = 5.6;
    } else {
      this.showroomAngle = Math.PI + 0.35;
      this.showroomDistance = 5.4;
    }
  }

  public triggerImpactImpulse(intensity: number): void {
    // Subtle restrained longitudinal shock impulse (zero erratic screen shake!)
    if (intensity > 0.35) {
      this.impactPulse = Math.min(0.24, intensity * 0.2);
    }
  }

  public updateShowroom(dt: number, targetX: number, targetY: number, targetZ: number, autoRotate: boolean): void {
    if (autoRotate) {
      this.showroomAngle += dt * 0.26;
    }
    const alpha = 1 - Math.exp(-7 * dt);
    const desired = new Vector3(
      targetX + Math.sin(this.showroomAngle) * this.showroomDistance,
      targetY + 2.05,
      targetZ + Math.cos(this.showroomAngle) * this.showroomDistance
    );
    this.camera.position = Vector3.Lerp(this.camera.position, desired, alpha);
    this.camera.fov += (0.76 - this.camera.fov) * alpha;
    this.smoothedTarget = Vector3.Lerp(
      this.smoothedTarget,
      new Vector3(targetX, targetY + 0.6, targetZ),
      alpha
    );
    this.camera.setTarget(this.smoothedTarget);
  }

  public updateRaceFollow(
    dt: number,
    carX: number,
    carY: number,
    carZ: number,
    heading: number,
    steerAngle: number,
    forwardSpeed: number
  ): void {
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const rx = Math.cos(heading);
    const rz = -Math.sin(heading);

    let distBack = 9.0;
    let heightUp = 3.35;
    let lookAhead = 11;
    let targetFov = 0.8 + Math.min(0.16, Math.max(0, forwardSpeed / 52) * 0.16);

    if (this.mode === 'close') {
      distBack = 6.2;
      heightUp = 2.35;
      lookAhead = 13;
      targetFov += 0.04;
    } else if (this.mode === 'hood') {
      distBack = -0.58;
      heightUp = 1.42;
      lookAhead = 24;
      targetFov += 0.05;
    }

    // Gentle damped impact pullback (clean, never random jitter)
    if (this.impactPulse > 0.001) {
      distBack += this.impactPulse * 1.4;
      this.impactPulse *= Math.exp(-8 * dt);
    }

    const sideSwing = this.mode === 'hood' ? 0 : -steerAngle * 0.45;
    const desiredPos = new Vector3(
      carX - fx * distBack + rx * sideSwing,
      carY + heightUp,
      carZ - fz * distBack + rz * sideSwing
    );
    const desiredTarget = new Vector3(
      carX + fx * lookAhead,
      carY + 0.9,
      carZ + fz * lookAhead
    );

    if (this.mode === 'hood') {
      this.camera.position.copyFrom(desiredPos);
      this.smoothedTarget.copyFrom(desiredTarget);
    } else {
      const posAlpha = 1 - Math.exp(-11.5 * dt);
      const tgtAlpha = 1 - Math.exp(-15 * dt);
      this.camera.position = Vector3.Lerp(this.camera.position, desiredPos, posAlpha);
      this.smoothedTarget = Vector3.Lerp(this.smoothedTarget, desiredTarget, tgtAlpha);
    }

    const fovAlpha = 1 - Math.exp(-5 * dt);
    this.camera.fov += (targetFov - this.camera.fov) * fovAlpha;
    this.camera.setTarget(this.smoothedTarget);
  }
}
