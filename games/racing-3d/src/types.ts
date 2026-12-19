export type EnvironmentThemeId = 'daylight' | 'sunset' | 'forest' | 'night' | 'mountain';

export type GameModeId = 'career' | 'quick_race' | 'time_trial' | 'drift';

export type AIDifficulty = 'easy' | 'normal' | 'hard';

export type CameraMode = 'chase' | 'close' | 'hood';

export type CarModelId = 'street-racer' | 'supercar' | 'track-racer';

export interface CarModelSpec {
  id: CarModelId;
  name: string;
  tagline: string;
  unlockXp: number;
  speedBonus: number;
  accelBonus: number;
  handlingBonus: number;
  brakingBonus: number;
}

export interface TrackWaypoint {
  x: number;
  y: number;
  z: number;
}

export interface SplineSample {
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  distanceFromStart: number;
}

export interface SplineProjection {
  segmentIndex: number;
  t: number;
  continuousProgress: number; // segmentIndex + t in [0, N)
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  lateralOffset: number;
  distanceToCenter: number;
}

export interface RaceObjective {
  type: 'finish' | 'time' | 'drift' | 'clean' | 'position';
  label: string;
  targetValue: number;
}

export interface LevelRewards {
  xp: number;
  unlocksSkinId?: string;
  unlocksCarId?: CarModelId;
  unlocksEnvironment?: EnvironmentThemeId;
  achievementId?: string;
}

export type ObstacleKind = 'rock' | 'barrier' | 'bot' | 'moving_barrier';

export type TrackSurfaceType = 'asphalt' | 'curb' | 'shoulder' | 'grass' | 'drift_pad';

export interface LevelObstacleSpec {
  id: string;
  kind: ObstacleKind;
  sampleIndex: number;
  lateralOffset: number;
  radius: number;
  /** Amplitude in meters along lateral road axis for moving obstacles / bots */
  patrolAmplitude?: number;
  /** Oscillation speed in rad/s */
  patrolSpeed?: number;
  phaseOffset?: number;
  warningAheadSamples?: number;
}

export interface DriftZoneSpec {
  startSampleFrac: number;
  endSampleFrac: number;
  gripMultiplier: number;
}

export interface RaceLevel {
  id: string;
  order: number;
  name: string;
  subtitle: string;
  trackId: string;
  environment: EnvironmentThemeId;
  difficulty: AIDifficulty;
  laps: number;
  roadWidth: number;
  targetTimeMs: number;
  proTimeMs: number;
  requiredDriftScore?: number;
  maxCollisions?: number;
  requiredPosition?: number;
  opponentCount: number;
  waypoints: TrackWaypoint[];
  obstacles: LevelObstacleSpec[];
  driftZones?: DriftZoneSpec[];
  objectives: RaceObjective[];
  rewards: LevelRewards;
  unlockRequirement?: string;
}

export interface CarSkin {
  id: string;
  name: string;
  bodyHex: string;
  accentHex: string;
  roughness: number;
  metalness: number;
  unlockXp: number;
}

export interface UpgradeState {
  engine: number; // 0..3
  handling: number; // 0..3
  brakes: number; // 0..3
}

export interface LevelProgressRecord {
  completed: boolean;
  stars: number; // 0..3
  bestTimeMs?: number;
  bestDriftScore?: number;
  bestScore?: number;
}

export interface AchievementRecord {
  id: string;
  title: string;
  description: string;
  unlockedAt: string;
}

export interface PlayerProgressState {
  xp: number;
  playerLevel: number;
  selectedCarId: CarModelId;
  unlockedCarIds: CarModelId[];
  selectedSkinId: string;
  unlockedSkinIds: string[];
  upgrades: UpgradeState;
  levels: Record<string, LevelProgressRecord>;
  achievements: AchievementRecord[];
}

export interface VehicleStats {
  maxForwardSpeed: number;
  maxReverseSpeed: number;
  acceleration: number;
  brakingForce: number;
  handlingSensitivity: number;
  tireGrip: number;
  driftControl: number;
}

export interface VehicleControlInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1..1
  handbrake: boolean;
}

export interface VehiclePhysicsSnapshot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number;
  steerAngle: number;
  forwardSpeed: number;
  lateralSpeed: number;
  speedKmh: number;
  gear: number;
  rpm: number;
  isDrifting: boolean;
  driftAngleDeg: number;
  isBraking: boolean;
  isOffTrack: boolean;
  surface: TrackSurfaceType;
  integrity: number; // 0..100 chassis integrity
  instability: number; // 0..1 temporary handling knock from heavy impacts
  grounded: boolean;
  pitchRad: number;
  rollRad: number;
  wheelSpinRad: number;
}
