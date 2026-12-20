import { FreeCamera, Vector3 } from '@babylonjs/core';
import type { RobotPhysicsState } from '../types.js';

export class CameraController {
  private camera: FreeCamera;
  private lookTarget = new Vector3(0, 1.2, 4);

  constructor(camera: FreeCamera) {
    this.camera = camera;
  }

  public updateIdle(timeSec: number): void {
    this.camera.position.set(Math.sin(timeSec * 0.4) * 3.2, 4.3, -7.2);
    this.camera.setTarget(new Vector3(0, 1.2, 4));
  }

  public updateFollow(dt: number, state: RobotPhysicsState, sensitivity = 1.0, falling = false): void {
    const damp = Math.min(1, dt * (6.8 * sensitivity));
    const targetX = state.x * 0.65;
    const targetY = Math.max(-3.5, state.y) + (falling ? 5.2 : 4.25);
    const targetZ = state.z - (falling ? 9.2 : 7.8);

    this.camera.position.x += (targetX - this.camera.position.x) * damp;
    this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, dt * 5.8);
    this.camera.position.z += (targetZ - this.camera.position.z) * damp;

    const desiredLookX = state.x * 0.78;
    const desiredLookY = state.y + 1.05;
    const desiredLookZ = state.z + 3.2;

    this.lookTarget.x += (desiredLookX - this.lookTarget.x) * damp;
    this.lookTarget.y += (desiredLookY - this.lookTarget.y) * damp;
    this.lookTarget.z += (desiredLookZ - this.lookTarget.z) * damp;
    this.camera.setTarget(this.lookTarget);
  }
}
