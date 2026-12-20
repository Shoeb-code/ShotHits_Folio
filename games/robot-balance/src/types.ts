export type BalanceWorldSlug =
  | 'training-grounds'
  | 'mechanical-factory'
  | 'sky-islands'
  | 'lava-fortress'
  | 'frozen-laboratory'
  | 'gravity-dimension';

export type BalanceDifficulty =
  | 'beginner'
  | 'easy-normal'
  | 'normal-hard'
  | 'hard'
  | 'very-hard'
  | 'extreme';

export type PlatformKind =
  | 'stable'
  | 'beam'
  | 'tilting'
  | 'rotating'
  | 'moving'
  | 'swinging'
  | 'ice'
  | 'collapsing'
  | 'floating'
  | 'spring';

export type RobotBalanceAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'lean_left'
  | 'lean_right'
  | 'arm_balance'
  | 'jump_prep'
  | 'jump'
  | 'land'
  | 'slip'
  | 'fall'
  | 'recover'
  | 'celebrate';

export type CameraTier = 'low' | 'medium' | 'high';
export type CameraDistanceTier = 'near' | 'normal' | 'far';
export type CameraHeightTier = 'low' | 'normal' | 'high';

export interface BalanceSettings {
  sfxEnabled: boolean;
  musicEnabled: boolean;
  sfxVolume: number;
  graphicsQuality: 'low' | 'medium' | 'high';
  cameraSensitivity: number; // numeric multiplier derived from tier
  cameraSensitivityTier: CameraTier;
  cameraFollowStrength: CameraTier;
  cameraDistance: CameraDistanceTier;
  cameraHeight: CameraHeightTier;
  cameraAutoFollow: boolean;
  controlSensitivity: number; // 0.5..1.6
}

export type PhysicalBalanceState =
  | 'GROUNDED_STABLE'
  | 'GROUNDED_UNSTABLE'
  | 'RECOVERING'
  | 'AIRBORNE'
  | 'FALLING'
  | 'LANDED'
  | 'RESPAWNING';

export type BalanceStatus = 'stable' | 'warning' | 'critical';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export type HazardKind =
  | 'spinning_rod'
  | 'spinning_hammer'
  | 'double_rods'
  | 'vertical_bar'
  | 'moving_wall'
  | 'pendulum'
  | 'laser_gate';

export type CreatureKind =
  | 'rock_beast'
  | 'mech_spider'
  | 'flying_drone'
  | 'jumping_blob'
  | 'guardian_bot';

export interface ObstacleSpec {
  id: string;
  kind: HazardKind;
  position: Vec3Tuple;
  radius: number;
  height: number;
  speed: number;
  phase?: number;
  yawDeg?: number;
  moveOffset?: Vec3Tuple;
}

export interface CreatureSpec {
  id: string;
  kind: CreatureKind;
  patrolStart: Vec3Tuple;
  patrolEnd: Vec3Tuple;
  speed: number;
  radius: number;
  phase?: number;
  jumpHeight?: number;
}

export interface PlatformSpec {
  id: string;
  kind: PlatformKind;
  position: Vec3Tuple;
  size: Vec3Tuple; // width (x), thickness (y), length (z)
  yawDeg?: number; // static course heading
  sectionName?: string;
  hintText?: string;
  friction?: number; // 0.14 (ice) .. 0.92 (grip)
  slopePitchDeg?: number; // static incline along Z
  tiltAmplitudeDeg?: number; // dynamic tilting / rocking amplitude
  tiltSpeed?: number; // rad/s
  tiltAxis?: 'x' | 'z';
  rotateSpeed?: number; // rad/s around Y
  moveOffset?: Vec3Tuple; // oscillation displacement
  moveSpeed?: number; // rad/s
  swingAmplitudeDeg?: number; // swinging bridge roll
  swingSpeed?: number;
  collapseDelaySec?: number; // collapsing platform trigger delay
  springImpulse?: number; // upward launch velocity
  isCheckpoint?: boolean;
  isFinish?: boolean;
}

export interface CrystalSpec {
  id: string;
  position: Vec3Tuple;
  value?: number;
}

export interface BalanceWorldDefinition {
  id: number; // 1..6
  slug: BalanceWorldSlug;
  name: string;
  subtitle: string;
  difficultyLabel: string;
  accentHex: string;
  secondaryHex: string;
  skyTop: [number, number, number];
  skyHorizon: [number, number, number];
  fogColor: [number, number, number];
  platformBaseColor: [number, number, number];
  platformTrimColor: [number, number, number];
}

export interface BalanceLevelDefinition {
  id: number; // 1..30
  worldId: number; // 1..6
  worldSlug: BalanceWorldSlug;
  orderInWorld: number; // 1..5
  name: string;
  description: string;
  difficulty: BalanceDifficulty;
  gravity: number; // default -24, lower in Zero-G
  windForceX: number; // lateral environmental force
  instabilityFactor: number; // multiplier on balance torque
  parTimeSec: number;
  spawn: Vec3Tuple;
  fallLimitY: number;
  platforms: PlatformSpec[];
  obstacles: ObstacleSpec[];
  creatures: CreatureSpec[];
  crystals: CrystalSpec[];
  rewards: {
    xp: number;
    coins: number;
  };
}

export interface RobotPhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  mass: number;
  rollAngle: number; // radians (+ right, - left)
  rollVelocity: number;
  pitchAngle: number;
  pitchVelocity: number;
  facingYaw: number; // world-space facing yaw (radians)
  surfaceSlopePitch: number; // aligned slope pitch (radians)
  grounded: boolean;
  leftFootContact: boolean;
  rightFootContact: boolean;
  physicalState: PhysicalBalanceState;
  standingPlatformId: string | null;
  surfaceFriction: number;
  coyoteTimer: number;
}

export interface BalanceTelemetry {
  stabilityPct: number; // 0..100
  status: BalanceStatus;
  rollAngle: number;
  balanceError: number;
  appliedTorque: number;
  centerOfMassOffset: number;
  tippingOver: boolean;
}

export interface LevelProgressRecord {
  completed: boolean;
  stars: number; // 0..3
  bestTimeSec: number | null;
  bestStabilityPct: number;
  bestCrystals: number;
}

export interface BalanceProgressState {
  xp: number;
  playerLevel: number;
  walletCoins: number;
  highestUnlockedLevel: number; // 1..30
  tutorialSeen: boolean;
  levels: Record<number, LevelProgressRecord>;
}

export interface LevelCompletionResult {
  starsEarned: number;
  xpAwarded: number;
  coinsAwarded: number;
  stabilityScore: number;
  isNewBestTime: boolean;
  unlockedNextLevel?: BalanceLevelDefinition;
}
