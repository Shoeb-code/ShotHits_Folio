import { FreeCamera, Vector3 } from '@babylonjs/core';
import type { RobotPhysicsState } from '../types.js';

export class CameraController {
  private camera: FreeCamera;
  private lookTarget = new Vector3(0, 1.2, 4);
  private smoothYaw = 0;

  constructor(camera: FreeCamera) {
    this.camera = camera;
    this.camera.parent = null;
    this.camera.upVector = Vector3.Up();
  }

  public resetHeading(yawRad = 0): void {
    // Clamp camera baseline yaw gently so horizon never spins wildly on zigzags
    this.smoothYaw = Math.max(-0.68, Math.min(0.68, yawRad * 0.45));
  }

  public updateIdle(timeSec: number): void {
    this.camera.position.set(Math.sin(timeSec * 0.35) * 3.0, 4.5, -7.6);
    this.camera.setTarget(new Vector3(0, 1.2, 4));
  }

  public updateFollow(
    dt: number,
    state: RobotPhysicsState,
    courseYawRad = 0,
    sensitivity = 1.0,
    falling = false
  ): void {
    // Gentle horizon framing toward robot/path heading (up to ±39° at calm rate)
    // so world objects remain rock-solid while turns remain well-framed ahead.
    const desiredCamYaw = Math.max(-0.68, Math.min(0.68, courseYawRad * 0.45));
    this.smoothYaw += (desiredCamYaw - this.smoothYaw) * Math.min(1, dt * (1.6 * sensitivity));

    const damp = Math.min(1, dt * (7.5 * sensitivity));
    const backDist = falling ? 9.8 : 8.6;
    const fx = Math.sin(this.smoothYaw);
    const fz = Math.cos(this.smoothYaw);

    const targetCamX = state.x - fx * backDist;
    const targetCamY = Math.max(-4, state.y) + (falling ? 5.6 : 4.7);
    const targetCamZ = state.z - fz * backDist;

    this.camera.position.x += (targetCamX - this.camera.position.x) * damp;
    this.camera.position.y += (targetCamY - this.camera.position.y) * Math.min(1, dt * 6.0);
    this.camera.position.z += (targetCamZ - this.camera.position.z) * damp;

    const desiredLookX = state.x + Math.sin(courseYawRad) * 1.8;
    const desiredLookY = state.y + 1.05;
    const desiredLookZ = state.z + Math.cos(courseYawRad) * 2.4;

    this.lookTarget.x += (desiredLookX - this.lookTarget.x) * damp;
    this.lookTarget.y += (desiredLookY - this.lookTarget.y) * damp;
    this.lookTarget.z += (desiredLookZ - this.lookTarget.z) * damp;
    this.camera.setTarget(this.lookTarget);
  }

  public getSmoothedYaw(): number {
    return this.smoothYaw;
  }
}
