export type WorldId =
  | 'sky-city'
  | 'candy-valley'
  | 'jungle-adventure'
  | 'lava-rush'
  | 'cloud-kingdom';

export type RunnerSkinId =
  | 'sky-runner'
  | 'turbo-flare'
  | 'jungle-explorer'
  | 'robo-dash';

export type ObstacleKind =
  | 'low'
  | 'tall'
  | 'overhead'
  | 'moving_gate'
  | 'boulder';

export type PowerUpKind = 'magnet' | 'shield' | 'boost' | 'double_coins';

export type RunnerAnimState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'slide'
  | 'land'
  | 'crash'
  | 'celebrate';

export interface WorldMission {
  id: string;
  type: 'distance' | 'coins' | 'jumps' | 'slides' | 'score' | 'clean_distance';
  label: string;
  target: number;
}

export interface WorldRewards {
  xp: number;
  bonusCoins: number;
  unlocksWorldId?: WorldId;
  achievementId?: string;
}

export interface WorldDefinition {
  id: WorldId;
  order: number;
  name: string;
  tagline: string;
  difficulty: 'Easy' | 'Normal' | 'Tricky' | 'Hard' | 'Heroic';
  accentHex: string;
  skyTop: [number, number, number];
  skyHorizon: [number, number, number];
  fogColor: [number, number, number];
  deckColor: [number, number, number];
  laneColor: [number, number, number];
  railColor: [number, number, number];
  propPrimary: [number, number, number];
  propSecondary: [number, number, number];
  obstaclePrimary: [number, number, number];
  overheadColor: [number, number, number];
  coinColor: [number, number, number];
  coinLabel: string;
  cloudColor: [number, number, number];
  baseSpeed: number;
  maxSpeed: number;
  speedRamp: number;
  targetDistance: number;
  starThresholds: [number, number, number]; // score thresholds for 1, 2, 3 stars
  unlockStarsRequired: number;
  unlockPreviousWorldId?: WorldId;
  missions: WorldMission[];
  rewards: WorldRewards;
  mapPos: { xPct: number; yPct: number };
}

export interface RunnerSkinSpec {
  id: RunnerSkinId;
  name: string;
  tagline: string;
  costCoins: number;
  outfitHex: string;
  accentHex: string;
  shoeHex: string;
  skinToneHex: string;
  accessory: 'cap' | 'visor' | 'explorer' | 'antenna';
}

export interface WorldProgressRecord {
  completed: boolean;
  stars: number; // 0..3
  bestScore: number;
  bestDistance: number;
  bestCoins: number;
  completedMissionIds: string[];
}

export interface RunnerAchievement {
  id: string;
  title: string;
  description: string;
  unlockedAt: string;
}

export interface RunnerProgressState {
  xp: number;
  playerLevel: number;
  walletCoins: number;
  selectedSkinId: RunnerSkinId;
  unlockedSkinIds: RunnerSkinId[];
  worlds: Record<WorldId, WorldProgressRecord>;
  achievements: RunnerAchievement[];
}

export interface RunStatsInput {
  world: WorldDefinition;
  distance: number;
  coins: number;
  score: number;
  jumpsCleared: number;
  slidesCleared: number;
  crashed: boolean;
  crashReason?: string;
}

export interface RunEvaluationResult {
  completedTarget: boolean;
  isNewRecord: boolean;
  previousBestScore: number;
  starsEarned: number;
  xpAwarded: number;
  coinsEarnedTotal: number;
  bonusCoinsAwarded: number;
  newlyCompletedMissions: WorldMission[];
  unlockedWorld?: WorldDefinition;
  unlockedAchievement?: RunnerAchievement;
}
