import type { BalanceTelemetry, RobotPhysicsState } from '../types.js';

export interface BalanceStepInput {
  dt: number;
  moveInputX: number; // -1..1
  balanceInput: number; // -1 (Q lean left) .. +1 (E lean right)
  platformRollRad: number;
  edgeOverhangRatio: number; // -1..1 (how close to left/right edge)
  windForceX: number;
  instabilityFactor: number;
}

const MAX_SAFE_ROLL_RAD = 0.58; // ~33 degrees before tipping

export class BalanceController {
  private lastVx = 0;

  public reset(): void {
    this.lastVx = 0;
  }

  public step(state: RobotPhysicsState, input: BalanceStepInput): BalanceTelemetry {
    const {
      dt,
      moveInputX,
      balanceInput,
      platformRollRad,
      edgeOverhangRatio,
      windForceX,
      instabilityFactor,
    } = input;

    // Inertia from lateral velocity change
    const accelX = dt > 0 ? (state.vx - this.lastVx) / dt : 0;
    this.lastVx = state.vx;

    // External destabilizing torques
    const gravityPullTorque = Math.sin(state.rollAngle) * 5.2 * instabilityFactor;
    const platformTiltTorque = Math.sin(platformRollRad) * 6.8 * instabilityFactor;
    const edgeTorque = edgeOverhangRatio * 2.4 * instabilityFactor;
    const turnInertiaTorque = -accelX * 0.022 + moveInputX * 0.45 * instabilityFactor;
    const windTorque = windForceX * 0.14;

    // Player Q/E balance correction + controlled gyro damping (prevents jitter)
    const playerCorrectionTorque = balanceInput * 7.8;
    const autoStabilizerTorque = state.grounded
      ? -state.rollAngle * 4.4 - state.rollVelocity * 4.8
      : -state.rollAngle * 2.4 - state.rollVelocity * 3.4;

    const totalTorque =
      gravityPullTorque +
      platformTiltTorque +
      edgeTorque +
      turnInertiaTorque +
      windTorque +
      playerCorrectionTorque +
      autoStabilizerTorque;

    const momentOfInertia = 1.05 * state.mass;
    const angularAccel = totalTorque / momentOfInertia;

    state.rollVelocity += angularAccel * dt;
    state.rollVelocity *= Math.max(0, 1 - 1.8 * dt); // angular damping
    state.rollAngle += state.rollVelocity * dt;

    // Clamp extreme angle so visual lean stays believable during a fall
    if (state.rollAngle > 1.15) {
      state.rollAngle = 1.15;
      state.rollVelocity = Math.min(0, state.rollVelocity);
    } else if (state.rollAngle < -1.15) {
      state.rollAngle = -1.15;
      state.rollVelocity = Math.max(0, state.rollVelocity);
    }

    // Center-of-mass stability readout
    const absRoll = Math.abs(state.rollAngle);
    const stabilityPct = Math.max(
      0,
      Math.min(100, Math.round((1 - absRoll / MAX_SAFE_ROLL_RAD) * 100))
    );

    const status: BalanceTelemetry['status'] =
      stabilityPct >= 60 ? 'stable' : stabilityPct >= 28 ? 'warning' : 'critical';

    const tippingOver = absRoll >= MAX_SAFE_ROLL_RAD;
    if (tippingOver && state.grounded) {
      // Tipping applies real lateral slip velocity off the edge
      state.vx += Math.sign(state.rollAngle) * 5.2 * dt;
    }

    return {
      stabilityPct,
      status,
      rollAngle: state.rollAngle,
      centerOfMassOffset: Math.sin(state.rollAngle) * 0.45,
      tippingOver,
    };
  }
}
