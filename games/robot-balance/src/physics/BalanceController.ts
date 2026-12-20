import type { BalanceTelemetry, RobotPhysicsState } from '../types.js';

export interface BalanceStepInput {
  dt: number;
  moveInputX: number; // -1..1
  balanceInput: number; // -1 (Q lean left) .. +1 (E lean right)
  platformRollRad: number;
  edgeOverhangRatio: number; // -1..1
  windForceX: number;
  instabilityFactor: number;
}

const MAX_SAFE_ROLL_RAD = 0.56; // ~32 degrees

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

    const accelX = dt > 0 ? (state.vx - this.lastVx) / dt : 0;
    this.lastVx = state.vx;

    // Desired upright/counter-lean target angle:
    // Standing still on flat ground -> 0 rad; slight natural lean when moving/wind/Q-E
    const targetRoll =
      platformRollRad * 0.35 +
      moveInputX * 0.06 +
      balanceInput * 0.22;

    const balanceError = targetRoll - state.rollAngle;

    // Support factor: both feet planted = full restoring authority; one foot = partial
    const bothFeet = state.leftFootContact && state.rightFootContact;
    const oneFoot = state.leftFootContact || state.rightFootContact;
    const supportFactor = bothFeet ? 1.0 : oneFoot ? 0.52 : 0.25;

    // Stable PD Controller (restoring torque always beats gravity pull while upright!)
    const kp = state.grounded ? 22.0 * supportFactor : 7.5;
    const kd = state.grounded ? 7.8 * (0.65 + 0.35 * supportFactor) : 4.2;
    const pdTorque = kp * balanceError - kd * state.rollVelocity;

    // Physical disturbances (gravity lean, platform tilt, edge overhang, inertia, wind)
    const gravityLeanTorque = Math.sin(state.rollAngle) * 2.8 * instabilityFactor;
    const platformTiltTorque = Math.sin(platformRollRad) * 4.5 * instabilityFactor;
    const edgeTorque = bothFeet ? 0 : edgeOverhangRatio * 4.2 * instabilityFactor;
    const inertiaTorque = -accelX * 0.015;
    const windTorque = windForceX * 0.11;

    const appliedTorque = pdTorque;
    const totalTorque =
      appliedTorque +
      gravityLeanTorque +
      platformTiltTorque +
      edgeTorque +
      inertiaTorque +
      windTorque;

    const inertia = 1.15 * state.mass;
    state.rollVelocity += (totalTorque / inertia) * dt;
    state.rollVelocity *= Math.max(0, 1 - 2.6 * dt);
    state.rollAngle += state.rollVelocity * dt;

    // Clamp extreme tilt
    if (state.rollAngle > 1.05) {
      state.rollAngle = 1.05;
      state.rollVelocity = Math.min(0, state.rollVelocity);
    } else if (state.rollAngle < -1.05) {
      state.rollAngle = -1.05;
      state.rollVelocity = Math.max(0, state.rollVelocity);
    }

    const absRoll = Math.abs(state.rollAngle);
    const stabilityPct = Math.max(
      0,
      Math.min(100, Math.round((1 - absRoll / MAX_SAFE_ROLL_RAD) * 100))
    );

    const status: BalanceTelemetry['status'] =
      stabilityPct >= 70 ? 'stable' : stabilityPct >= 38 ? 'warning' : 'critical';

    // Only genuinely unrecoverable when tilt exceeds safe cone AND not firmly planted on both feet
    const tippingOver = absRoll >= MAX_SAFE_ROLL_RAD && !bothFeet;
    if (tippingOver && state.grounded) {
      state.vx += Math.sign(state.rollAngle) * 4.8 * dt;
    }

    return {
      stabilityPct,
      status,
      rollAngle: state.rollAngle,
      balanceError,
      appliedTorque,
      centerOfMassOffset: Math.sin(state.rollAngle) * 0.42,
      tippingOver,
    };
  }
}
