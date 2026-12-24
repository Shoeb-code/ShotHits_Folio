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

export type DifficultyLabel = 'Beginner' | 'Easy' | 'Intermediate' | 'Advanced' | 'Expert';

export type AdventurePhase =
  | 'hub'
  | 'running'
  | 'challenge'
  | 'portal_travel'
  | 'paused'
  | 'results';

export type CameraMode = 'run' | 'challenge' | 'portal' | 'victory';

export type RobotAnimationState =
  | 'idle'
  | 'walking'
  | 'running'
  | 'sprinting'
  | 'jumping'
  | 'landing'
  | 'lane_change'
  | 'collecting'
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
  challengeType: string;
  difficulty: DifficultyTier;
  difficultyLabel: DifficultyLabel;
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
  difficultyLabel: DifficultyLabel;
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
  difficultyLabel: DifficultyLabel;
  questionTimeSec: number; // Always >= 10 seconds
  gateCount: number;
  bossQuestions: number; // 0 if no boss finale on this level
  hasBonusShortcuts: boolean;
  hasMovingPlatforms: boolean;
  hasBarriers: boolean;
  hasTimedGates: boolean;
  baseSpeed: number;
  gateSpacing: number;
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
  answerTimerOverrideSec: 0 | 3 | 5 | 6 | 8 | 10 | 12; // 0 = Auto per level tier (3s–10s)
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
  unansweredCount: number;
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

export interface RewardPopup {
  id: number;
  text: string;
  kind: 'xp' | 'coins' | 'combo' | 'warn';
}

export interface HudSnapshot {
  phase: AdventurePhase;
  mode: GameMode;
  levelId: number;
  levelTitle: string;
  objectiveText: string;
  worldName: string;
  worldAccent: string;
  difficultyLabel: DifficultyLabel;
  score: number;
  targetScore: number;
  combo: number;
  multiplier: number;
  coins: number;
  xp: number;
  accuracyPct: number;
  speedMps: number;
  questionIndex: number;
  questionTotal: number;
  questionTimeRemainingSec: number;
  questionTimeLimitSec: number;
  nextChallengeInSec: number;
  modeTimerRemainingSec: number | null;
  question: MathQuestion | null;
  bossStep?: { current: number; total: number } | null;
  selectedPortal: 0 | 1 | 2 | null;
  hoveredPortal: 0 | 1 | 2 | null;
  activeLane: 0 | 1 | 2;
  sfxMuted?: boolean;
  musicEnabled?: boolean;
  feedbackBanner?: { text: string; kind: 'good' | 'bad' | 'bonus' | 'timeout' } | null;
  explanationText?: string | null;
  rewardPopup?: RewardPopup | null;
}
