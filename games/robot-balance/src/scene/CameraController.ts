import { FreeCamera, Vector3 } from '@babylonjs/core';
import type { RobotPhysicsState } from '../types.js';

export class CameraController {
  private camera: FreeCamera;
  private lookTarget = new Vector3(0, 1.2, 4);
  private smoothYaw = 0;

  constructor(camera: FreeCamera) {
    this.camera = camera;
  }

  public resetHeading(yawRad = 0): void {
    this.smoothYaw = yawRad;
  }

  public updateIdle(timeSec: number): void {
    this.camera.position.set(Math.sin(timeSec * 0.4) * 3.4, 4.4, -7.4);
    this.camera.setTarget(new Vector3(0, 1.2, 4));
  }

  public updateFollow(
    dt: number,
    state: RobotPhysicsState,
    courseYawRad = 0,
    sensitivity = 1.0,
    falling = false
  ): void {
    // Shortest-angle smooth interpolation along course heading for multi-directional turns
    let diff = courseYawRad - this.smoothYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.smoothYaw += diff * Math.min(1, dt * (2.6 * sensitivity));

    const damp = Math.min(1, dt * (7.2 * sensitivity));
    const backDist = falling ? 9.6 : 8.2;
    const fx = Math.sin(this.smoothYaw);
    const fz = Math.cos(this.smoothYaw);

    const targetCamX = state.x - fx * backDist;
    const targetCamY = Math.max(-4, state.y) + (falling ? 5.6 : 4.5);
    const targetCamZ = state.z - fz * backDist;

    this.camera.position.x += (targetCamX - this.camera.position.x) * damp;
    this.camera.position.y += (targetCamY - this.camera.position.y) * Math.min(1, dt * 5.8);
    this.camera.position.z += (targetCamZ - this.camera.position.z) * damp;

    const desiredLookX = state.x + fx * 3.4;
    const desiredLookY = state.y + 1.05;
    const desiredLookZ = state.z + fz * 3.4;

    this.lookTarget.x += (desiredLookX - this.lookTarget.x) * damp;
    this.lookTarget.y += (desiredLookY - this.lookTarget.y) * damp;
    this.lookTarget.z += (desiredLookZ - this.lookTarget.z) * damp;
    this.camera.setTarget(this.lookTarget);
  }

  public getSmoothedYaw(): number {
    return this.smoothYaw;
  }
}
