import { FreeCamera, Scene, Vector3 } from '@babylonjs/core';
import type { CameraMode } from '../types.js';

export class CameraController {
  public readonly camera: FreeCamera;
  private mode: CameraMode = 'chase';
  private showroomAngle = 0.75;
  private showroomDistance = 6.2;
  private shakeTimer = 0;
  private shakeIntensity = 0;

  constructor(scene: Scene) {
    this.camera = new FreeCamera('apexCamera', new Vector3(0, 4, -10), scene);
    this.camera.fov = 0.82;
    this.camera.minZ = 0.25;
    this.camera.maxZ = 900;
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

  public triggerImpactShake(intensity: number): void {
    this.shakeIntensity = Math.min(0.28, intensity * 0.24);
    this.shakeTimer = 0.22;
  }

  public updateShowroom(dt: number, targetX: number, targetY: number, targetZ: number, autoRotate: boolean): void {
    if (autoRotate) {
      this.showroomAngle += dt * 0.28;
    }
    const desired = new Vector3(
      targetX + Math.sin(this.showroomAngle) * this.showroomDistance,
      targetY + 2.15,
      targetZ + Math.cos(this.showroomAngle) * this.showroomDistance
    );
    this.camera.position = Vector3.Lerp(this.camera.position, desired, Math.min(1, dt * 6));
    this.camera.fov += (0.76 - this.camera.fov) * Math.min(1, dt * 6);
    this.camera.setTarget(new Vector3(targetX, targetY + 0.55, targetZ));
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

    let distBack = 9.2;
    let heightUp = 3.55;
    let lookAhead = 10;
    let targetFov = 0.82 + Math.min(0.16, Math.max(0, forwardSpeed / 48) * 0.16);

    if (this.mode === 'close') {
      distBack = 6.4;
      heightUp = 2.45;
      lookAhead = 12;
      targetFov += 0.04;
    } else if (this.mode === 'hood') {
      distBack = -0.55;
      heightUp = 1.48;
      lookAhead = 22;
      targetFov += 0.06;
    }

    const sideSwing = this.mode === 'hood' ? 0 : -steerAngle * 0.85;
    const desiredPos = new Vector3(
      carX - fx * distBack + rx * sideSwing,
      carY + heightUp,
      carZ - fz * distBack + rz * sideSwing
    );

    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      desiredPos.x += (Math.random() - 0.5) * this.shakeIntensity;
      desiredPos.y += (Math.random() - 0.5) * this.shakeIntensity * 0.6;
    }

    const followLerp = this.mode === 'hood' ? 1 : Math.min(1, dt * 10);
    this.camera.position = Vector3.Lerp(this.camera.position, desiredPos, followLerp);
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 5);

    this.camera.setTarget(
      new Vector3(carX + fx * lookAhead, carY + 0.95, carZ + fz * lookAhead)
    );
  }
}
