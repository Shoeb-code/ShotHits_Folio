export type MathTopic =
  | 'addition'
  | 'subtraction'
  | 'multiplication'
  | 'division'
  | 'tables'
  | 'fractions'
  | 'percentages'
  | 'squares_roots'
  | 'algebra'
  | 'patterns'
  | 'mixed';

export type GameMode = 'adventure' | 'quick_math' | 'time_attack' | 'practice';

export type DifficultyTier = 1 | 2 | 3 | 4 | 5 | 6;

export type RobotAnimationState =
  | 'idle'
  | 'running'
  | 'jumping'
  | 'landing'
  | 'celebrating'
  | 'thinking'
  | 'correct'
  | 'wrong'
  | 'winning'
  | 'losing';

export type RobotSkinId = 'volt_cyan' | 'solar_amber' | 'quantum_violet' | 'emerald_nexus' | 'nova_gold';

export interface RobotSkinSpec {
  id: RobotSkinId;
  name: string;
  costCoins: number;
  primaryRgb: [number, number, number];
  secondaryRgb: [number, number, number];
  accentRgb: [number, number, number];
  visorHex: string;
}

export interface MathQuestion {
  id: string;
  key: string;
  topic: MathTopic;
  difficulty: DifficultyTier;
  prompt: string;
  answer: string;
  choices: [string, string, string];
  correctIndex: 0 | 1 | 2;
  explanation: string;
  isBonus?: boolean;
  isBoss?: boolean;
}

export interface MathWorldTheme {
  id: number;
  slug: string;
  name: string;
  subtitle: string;
  difficultyLabel: string;
  accentHex: string;
  secondaryHex: string;
  skyTop: [number, number, number];
  skyHorizon: [number, number, number];
  fogColor: [number, number, number];
  trackColor: [number, number, number];
  railColor: [number, number, number];
  propStyle: 'academy' | 'city' | 'crystal' | 'jungle' | 'station' | 'dimension';
}

export interface MathLevelConfig {
  id: number;
  worldId: number;
  worldLevel: number;
  title: string;
  objectiveText: string;
  topics: MathTopic[];
  difficulty: DifficultyTier;
  gateCount: number;
  bossQuestions: number; // 0 if no boss finale on this level
  hasBonusShortcuts: boolean;
  hasMovingPlatforms: boolean;
  hasBarriers: boolean;
  hasTimedGates: boolean;
  baseSpeed: number;
  gateSpacing: number;
  timeLimitSec: number; // 0 = untimed objective race, >0 countdown limit
  targetScore: number;
  starThresholds: [number, number, number];
  rewardCoins: number;
  rewardXp: number;
  checkpoints: number;
}

export interface MathSettings {
  sfxEnabled: boolean;
  musicEnabled: boolean;
  sfxVolume: number;
  musicVolume: number;
  graphicsQuality: 'low' | 'medium' | 'high';
  showHintsInPractice: boolean;
}

export interface LevelProgressRecord {
  levelId: number;
  completed: boolean;
  stars: 0 | 1 | 2 | 3;
  bestScore: number;
  bestAccuracyPct: number;
  bestTimeSec: number;
}

export interface PlayerProgressState {
  unlockedLevelId: number;
  xp: number;
  coins: number;
  totalCorrect: number;
  totalAttempted: number;
  bestCombo: number;
  bestQuickMathScore: number;
  bestTimeAttackScore: number;
  unlockedSkins: RobotSkinId[];
  selectedSkin: RobotSkinId;
  levels: Record<number, LevelProgressRecord>;
}

export interface RunSummary {
  mode: GameMode;
  level: MathLevelConfig;
  world: MathWorldTheme;
  won: boolean;
  score: number;
  correctCount: number;
  wrongCount: number;
  accuracyPct: number;
  bestCombo: number;
  elapsedSec: number;
  coinsCollected: number;
  bonusCoins: number;
  xpEarned: number;
  starsEarned: 0 | 1 | 2 | 3;
  nextLevelUnlocked: number | null;
  reason?: string;
}

export interface HudSnapshot {
  mode: GameMode;
  levelId: number;
  levelTitle: string;
  worldName: string;
  worldAccent: string;
  score: number;
  targetScore: number;
  combo: number;
  multiplier: number;
  coins: number;
  energyPct: number;
  progressPct: number;
  timeRemainingSec: number | null;
  question: MathQuestion | null;
  bossStep?: { current: number; total: number } | null;
  lane: 0 | 1 | 2;
  bannerText?: string;
  bannerKind?: 'good' | 'bad' | 'info' | 'bonus';
  explanationText?: string | null;
  xp: number;
}
