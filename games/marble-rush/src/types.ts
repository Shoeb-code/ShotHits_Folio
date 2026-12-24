export type MarbleSkinId =
  | 'electric_blue'
  | 'liquid_chrome'
  | 'galaxy_core'
  | 'golden_pearl'
  | 'molten_lava'
  | 'crystal_glass'
  | 'rainbow_prism'
  | 'emerald_glow'
  | 'carbon_black';

export interface MarbleSkinSpec {
  id: MarbleSkinId;
  name: string;
  costGems: number;
  baseHex: string;
  accentHex: string;
  metallic: number;
  roughness: number;
  alpha: number;
  emissiveScale: number;
  hasTrail: boolean;
  pattern: 'wave' | 'plasma' | 'chrome' | 'crystal' | 'lava' | 'gem' | 'galaxy' | 'rainbow' | 'carbon';
}

export type MarbleWorldStyle = 'sky' | 'neon' | 'lava' | 'crystal' | 'jungle' | 'arctic';

export type TrackSurfaceMaterial = 'stone' | 'metal' | 'wood' | 'ice' | 'crystal' | 'lava';

export interface MarbleWorldTheme {
  id: number;
  slug: string;
  name: string;
  subtitle: string;
  difficultyLabel: string;
  style: MarbleWorldStyle;
  accentHex: string;
  secondaryHex: string;
  skyTop: [number, number, number];
  skyHorizon: [number, number, number];
  fogColor: [number, number, number];
  trackColor: [number, number, number];
  railColor: [number, number, number];
  sunDirection: [number, number, number];
  sunIntensity: number;
}

export type SegmentKind =
  | 'start'
  | 'flat'
  | 'slope_up'
  | 'slope_down'
  | 'narrow'
  | 'wide'
  | 'half_pipe'
  | 'moving_bridge'
  | 'elevator'
  | 'rotating_disc'
  | 'breakable'
  | 'disappearing'
  | 'tunnel'
  | 'ice'
  | 'jump_ramp'
  | 'bounce_pad'
  | 'boost_pad'
  | 'checkpoint'
  | 'finish';

export interface TrackSegmentSpec {
  id: string;
  kind: SegmentKind;
  surfaceMaterial?: TrackSurfaceMaterial;
  length: number;
  width: number;
  thickness: number;
  x: number;
  y: number;
  z: number;
  yawRad: number;
  pitchRad: number; // positive = tilts upward along forward direction
  rollRad: number;
  hasWalls: boolean;
  isCheckpoint?: boolean;
  isFinish?: boolean;
  isBreakable?: boolean;
  isDisappearing?: boolean;
  disappearPeriod?: number;
  disappearPhase?: number;
  isTunnel?: boolean;
  isIce?: boolean;
  isHalfPipe?: boolean;
  isRotatingDisc?: boolean;
  isShortcut?: boolean;
  discSpinSpeed?: number;
  moveAxis?: 'x' | 'y' | 'z';
  moveAmp?: number;
  moveFreq?: number;
  movePhase?: number;
}

export type MarbleObstacleKind =
  | 'rotating_bar'
  | 'spinning_hammer'
  | 'spinning_wheel'
  | 'rotating_gate'
  | 'pendulum'
  | 'bouncer'
  | 'sliding_block'
  | 'moving_wall'
  | 'rolling_boulder'
  | 'falling_rock'
  | 'magnet_node';

export interface MarbleObstacleSpec {
  id: string;
  kind: MarbleObstacleKind;
  x: number;
  y: number;
  z: number;
  yawRad: number;
  radius: number;
  length: number;
  speed: number;
  phase: number;
  amp?: number;
}

export type MarblePowerupKind = 'speed' | 'magnet' | 'shield';

export interface MarblePowerupSpec {
  id: string;
  kind: MarblePowerupKind;
  x: number;
  y: number;
  z: number;
}

export interface CollectibleGemSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  value: number;
  isStarGem?: boolean;
  isSecret?: boolean;
}

export interface MarbleLevelConfig {
  id: number;
  worldId: number;
  worldLevel: number;
  title: string;
  description: string;
  targetTimeSec: number;
  starTimeThresholds: [number, number, number]; // [1-star max time, 2-star, 3-star]
  rewardXp: number;
  segments: TrackSegmentSpec[];
  obstacles: MarbleObstacleSpec[];
  gems: CollectibleGemSpec[];
  powerups: MarblePowerupSpec[];
  fallFloorY: number;
  totalCourseLength: number;
}

export interface MarbleSettings {
  sfxEnabled: boolean;
  musicEnabled: boolean;
  sfxVolume: number;
  cameraSensitivity: 'low' | 'medium' | 'high';
  graphicsQuality: 'low' | 'medium' | 'high';
}

export interface MarbleLevelRecord {
  levelId: number;
  completed: boolean;
  stars: 0 | 1 | 2 | 3;
  bestTimeSec: number;
  bestGems: number;
}

export interface MarbleProgressState {
  unlockedLevelId: number;
  xp: number;
  gems: number;
  unlockedSkins: MarbleSkinId[];
  selectedSkin: MarbleSkinId;
  levels: Record<number, MarbleLevelRecord>;
}

export interface MarbleRunResult {
  level: MarbleLevelConfig;
  world: MarbleWorldTheme;
  score: number;
  elapsedSec: number;
  gemsCollected: number;
  totalGems: number;
  secretsCollected: number;
  falls: number;
  starsEarned: 0 | 1 | 2 | 3;
  xpEarned: number;
  nextLevelUnlocked: number | null;
}

export interface MarbleHudData {
  worldName: string;
  worldAccent: string;
  levelId: number;
  levelTitle: string;
  score: number;
  elapsedSec: number;
  speedKmh: number;
  gemsCollected: number;
  totalGems: number;
  progressPct: number;
  checkpointIdx: number;
  totalCheckpoints: number;
  distanceRemainingM: number;
  canJump: boolean;
  speedBoostSec: number;
  magnetSec: number;
  hasShield: boolean;
}
