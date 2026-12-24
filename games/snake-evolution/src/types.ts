export type SnakeMode =
  | 'classic'
  | 'time_attack'
  | 'survival'
  | 'maze'
  | 'boss'
  | 'endless';

export type SnakeDifficulty = 'easy' | 'medium' | 'hard';

export type CameraStyle = 'isometric' | 'follow' | 'topdown';

export type Direction = 'up' | 'down' | 'left' | 'right';

export interface GridCell {
  x: number;
  z: number;
}

export type CollectibleType =
  | 'normal'
  | 'golden'
  | 'speed'
  | 'shield'
  | 'multiplier'
  | 'slowmo'
  | 'magnet';

export interface CollectibleItem {
  id: number;
  type: CollectibleType;
  x: number;
  z: number;
  visualX: number;
  visualZ: number;
  expiresAtSec: number | null; // null = persistent (normal food)
}

export interface PortalPair {
  a: GridCell;
  b: GridCell;
}

export interface MovingObstacle {
  id: number;
  axis: 'x' | 'z';
  fixedCoord: number;
  minCoord: number;
  maxCoord: number;
  speed: number;
  phase: number;
  currentX: number;
  currentZ: number;
}

export interface RotatingObstacle {
  id: number;
  centerX: number;
  centerZ: number;
  armLength: number; // grid cells out from center
  angularSpeed: number; // rad/s
  angle: number;
}

export interface TrapTile {
  id: number;
  x: number;
  z: number;
  cycleSec: number;
  phaseOffset: number;
  state: 'idle' | 'warning' | 'active';
}

export interface BossHazardTile {
  x: number;
  z: number;
  timer: number;
  state: 'warning' | 'active';
}

export interface BossState {
  active: boolean;
  hp: number;
  maxHp: number;
  hoverX: number;
  hoverZ: number;
  attackCooldown: number;
  hazards: BossHazardTile[];
}

export interface SnakeLevelConfig {
  level: number;
  title: string;
  tierLabel: 'Rookie' | 'Challenger' | 'Vanguard' | 'Master' | 'Apex';
  gridHalf: number; // cells span [-gridHalf .. +gridHalf], size = 2*gridHalf + 1
  baseStepRate: number; // grid cells per second
  targetFood: number;
  mazeWalls: GridCell[];
  portals: PortalPair | null;
  movingObstacles: Array<{
    axis: 'x' | 'z';
    fixedCoord: number;
    minCoord: number;
    maxCoord: number;
    speed: number;
    phase: number;
  }>;
  rotatingObstacles: Array<{
    centerX: number;
    centerZ: number;
    armLength: number;
    angularSpeed: number;
    angle: number;
  }>;
  traps: Array<{ x: number; z: number; cycleSec: number; phaseOffset: number }>;
  allowPowerups: boolean;
  isBossLevel: boolean;
  bossHp: number;
}

export interface SnakeSettings {
  sfxEnabled: boolean;
  sfxVolume: number;
  cameraStyle: CameraStyle;
  graphicsQuality: 'low' | 'medium' | 'high';
}

export interface SnakeProgressState {
  unlockedLevel: number;
  bestScore: number;
  bestByMode: Record<SnakeMode, number>;
  levelStars: Record<number, 1 | 2 | 3>;
}

export interface SnakeHudSnapshot {
  mode: SnakeMode;
  difficulty: SnakeDifficulty;
  level: number;
  levelTitle: string;
  score: number;
  bestScore: number;
  snakeLength: number;
  foodCollected: number;
  targetFood: number | null;
  combo: number;
  comboRemainingSec: number;
  speedRushRemainingSec: number;
  shieldRemainingSec: number;
  multiplierRemainingSec: number;
  slowMoRemainingSec: number;
  magnetRemainingSec: number;
  modeTimerRemainingSec: number | null;
  bossHp: number | null;
  bossMaxHp: number | null;
  cameraStyle: CameraStyle;
  mouthOpenAmt: number;
}

export interface SnakeRunSummary {
  won: boolean;
  mode: SnakeMode;
  level: number;
  levelTitle: string;
  score: number;
  bestScore: number;
  isNewBest: boolean;
  snakeLength: number;
  foodCollected: number;
  bestCombo: number;
  starsEarned: 0 | 1 | 2 | 3;
  nextLevelUnlocked: number | null;
  reason: string;
}

export type SnakeSimEvent =
  | { type: 'eat'; item: CollectibleItem; points: number; combo: number }
  | { type: 'powerup'; power: 'speed' | 'shield' | 'multiplier' | 'slowmo' | 'magnet' }
  | { type: 'portal'; from: GridCell; to: GridCell }
  | { type: 'shield_absorb'; reason: string }
  | { type: 'boss_hit'; remainingHp: number }
  | { type: 'level_win' }
  | { type: 'gameover'; reason: string };
