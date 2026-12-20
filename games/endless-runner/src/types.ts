export type WorldSlug =
  | 'cyber-city'
  | 'abyssal-factory'
  | 'quantum-frontier'
  | 'lava-core'
  | 'frozen-nexus'
  | 'omega-dimension';

export type LevelDifficulty =
  | 'beginner'
  | 'easy'
  | 'normal'
  | 'hard'
  | 'very-hard'
  | 'extreme';

export type RobotSkinId =
  | 'classic-blue'
  | 'cyber-silver'
  | 'shadow-bot'
  | 'neon-purple'
  | 'lava-core-bot'
  | 'golden-elite';

export type ObstacleKind =
  | 'low'
  | 'tall'
  | 'overhead'
  | 'moving_gate'
  | 'gear'
  | 'boulder';

export type PowerUpKind = 'magnet' | 'shield' | 'boost' | 'double_coins';

export type RobotAnimState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'slide'
  | 'land'
  | 'crash'
  | 'celebrate';

export interface RunnerMission {
  id: string;
  type: 'distance' | 'coins' | 'jumps' | 'slides' | 'score';
  label: string;
  target: number;
}

export interface LevelRewards {
  xp: number;
  bonusCoins: number;
  achievementId?: string;
}

export interface WorldDefinition {
  id: number; // 1..6
  slug: WorldSlug;
  name: string;
  themeLabel: string;
  difficultyLabel: string;
  accentHex: string;
  secondaryHex: string;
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
}

export interface RunnerLevel {
  id: number; // 1..30
  name: string;
  worldId: number; // 1..6
  worldSlug: WorldSlug;
  orderInWorld: number; // 1..5
  summary: string;
  difficulty: LevelDifficulty;
  environmentId: WorldSlug;
  obstaclePool: ObstacleKind[];
  obstacleDensity: number; // 0.35..1.0
  baseSpeed: number;
  maxSpeed: number;
  speedRamp: number;
  collectibleDensity: number;
  targetDistance: number;
  starThresholds: [number, number, number]; // score thresholds for 1, 2, 3 stars
  missions: RunnerMission[];
  rewards: LevelRewards;
}

export interface RobotSkinSpec {
  id: RobotSkinId;
  name: string;
  tagline: string;
  costCoins: number;
  bodyHex: string;
  armorHex: string;
  accentHex: string;
  eyeHex: string;
  metalness: number;
  roughness: number;
  unlockRequirementLabel: string;
  unlockMinLevel?: number;
}

export interface LevelProgressRecord {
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
  highestUnlockedLevel: number; // 1..30
  selectedSkinId: RobotSkinId;
  unlockedSkinIds: RobotSkinId[];
  levels: Record<number, LevelProgressRecord>;
  achievements: RunnerAchievement[];
}

export interface RunStatsInput {
  level: RunnerLevel;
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
  newlyCompletedMissions: RunnerMission[];
  unlockedNextLevel?: RunnerLevel;
  unlockedAchievement?: RunnerAchievement;
}
