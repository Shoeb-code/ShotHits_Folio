export type TowerGameStatus = 'start' | 'playing' | 'paused' | 'gameover';

export type MoveAxis = 'x' | 'z';

export type PlacementGrade = 'perfect' | 'good' | 'close' | 'normal' | 'miss';

export interface TowerBlockState {
  id: number;
  floor: number;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  colorIndex: number;
  isPerfect: boolean;
  isBonusFloor: boolean;
  grade: PlacementGrade;
}

export interface ActiveBlockState {
  id: number;
  floor: number;
  axis: MoveAxis;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  anchorCenter: number;
  sweepAmp: number;
  sweepPhase: number;
  omega: number;
  colorIndex: number;
  isBonusFloor: boolean;
}

export interface FallingDebrisState {
  id: number;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vrz: number;
  colorIndex: number;
  age: number;
  maxAge: number;
}

export interface TowerPlacementResult {
  floor: number;
  grade: PlacementGrade;
  pointsAwarded: number;
  combo: number;
  expandedWidth: boolean;
  levelUpTo: number | null;
  placedBlock: TowerBlockState | null;
  debris: FallingDebrisState | null;
  deltaOffset: number;
}

export interface TowerLevelTheme {
  level: number;
  name: string;
  baseSpeed: number;
  perfectTolFactor: number;
}

export interface TowerPersistedStats {
  bestScore: number;
  highestLevel: number;
  highestFloor: number;
  totalPerfects: number;
  gamesPlayed: number;
}

export interface TowerSnapshot {
  status: TowerGameStatus;
  score: number;
  bestScore: number;
  level: number;
  levelName: string;
  floor: number;
  highestLevel: number;
  combo: number;
  bestCombo: number;
  perfectCount: number;
  totalPlacements: number;
  accuracyPct: number;
  lastGrade: PlacementGrade | null;
  lastPoints: number;
  isNewBestScore: boolean;
  isBonusFloor: boolean;
  levelUpBanner: { level: number; name: string } | null;
  blockWidthPct: number;
  activeBlock: ActiveBlockState | null;
  topBlock: TowerBlockState;
}
