import type { DifficultyLabel, MathLevelConfig, MathTopic, MathWorldTheme, RobotSkinSpec } from '../types.js';

export const MIN_QUESTION_TIME_SEC = 3;

export const DIFFICULTY_QUESTION_SECONDS: Record<DifficultyLabel, number> = {
  Beginner: 9,
  Easy: 8,
  Intermediate: 7,
  Advanced: 5,
  Expert: 4,
};

export function getLevelDifficultyForId(levelId: number): { label: DifficultyLabel; timeSec: number } {
  if (levelId <= 3) {
    const times = [10, 9, 8];
    return { label: 'Beginner', timeSec: times[Math.max(0, levelId - 1)] ?? 9 };
  }
  if (levelId <= 6) {
    const times = [8, 7, 6];
    return { label: 'Intermediate', timeSec: times[levelId - 4] ?? 7 };
  }
  if (levelId <= 10) {
    const times = [6, 6, 5, 4];
    return { label: 'Advanced', timeSec: times[levelId - 7] ?? 5 };
  }
  if (levelId <= 18) return { label: 'Expert', timeSec: 5 };
  if (levelId <= 25) return { label: 'Expert', timeSec: 4 };
  return { label: 'Expert', timeSec: 3 };
}

export function resolveQuestionTimeSec(
  level: MathLevelConfig,
  overrideSec: 0 | 3 | 5 | 6 | 8 | 10 | 12 = 0
): number {
  const raw = overrideSec > 0 ? overrideSec : level.questionTimeSec;
  return Math.max(MIN_QUESTION_TIME_SEC, raw);
}

export const ROBOT_SKINS: RobotSkinSpec[] = [
  {
    id: 'volt_cyan',
    name: 'Volt Cyan',
    costCoins: 0,
    primaryRgb: [0.16, 0.72, 0.98],
    secondaryRgb: [0.11, 0.16, 0.28],
    accentRgb: [0.06, 0.92, 0.88],
    visorHex: '#22D3EE',
  },
  {
    id: 'solar_amber',
    name: 'Solar Amber',
    costCoins: 150,
    primaryRgb: [0.98, 0.58, 0.12],
    secondaryRgb: [0.15, 0.13, 0.24],
    accentRgb: [1.0, 0.82, 0.22],
    visorHex: '#FBBF24',
  },
  {
    id: 'quantum_violet',
    name: 'Quantum Violet',
    costCoins: 350,
    primaryRgb: [0.62, 0.34, 0.98],
    secondaryRgb: [0.12, 0.1, 0.24],
    accentRgb: [0.32, 0.88, 1.0],
    visorHex: '#C084FC',
  },
  {
    id: 'emerald_nexus',
    name: 'Emerald Nexus',
    costCoins: 600,
    primaryRgb: [0.14, 0.84, 0.56],
    secondaryRgb: [0.08, 0.18, 0.22],
    accentRgb: [0.45, 0.98, 0.82],
    visorHex: '#34D399',
  },
  {
    id: 'nova_gold',
    name: 'Nova Gold',
    costCoins: 1000,
    primaryRgb: [0.98, 0.82, 0.24],
    secondaryRgb: [0.14, 0.1, 0.2],
    accentRgb: [1.0, 0.42, 0.22],
    visorHex: '#FDE047',
  },
];

export const MATH_WORLDS: MathWorldTheme[] = [
  {
    id: 1,
    slug: 'neon-academy',
    name: 'Neon Academy',
    subtitle: 'Bright holographic training halls for mental arithmetic.',
    difficultyLabel: 'Beginner',
    accentHex: '#22D3EE',
    secondaryHex: '#3B82F6',
    skyTop: [0.03, 0.06, 0.16],
    skyHorizon: [0.08, 0.18, 0.38],
    fogColor: [0.06, 0.14, 0.3],
    trackColor: [0.1, 0.16, 0.28],
    railColor: [0.13, 0.83, 0.93],
    propStyle: 'academy',
  },
  {
    id: 2,
    slug: 'cyber-city',
    name: 'Cyber City',
    subtitle: 'Skyline highways of rapid tables and pattern gates.',
    difficultyLabel: 'Easy',
    accentHex: '#38BDF8',
    secondaryHex: '#818CF8',
    skyTop: [0.04, 0.04, 0.14],
    skyHorizon: [0.12, 0.14, 0.36],
    fogColor: [0.08, 0.1, 0.26],
    trackColor: [0.12, 0.14, 0.24],
    railColor: [0.22, 0.74, 0.97],
    propStyle: 'city',
  },
  {
    id: 3,
    slug: 'crystal-factory',
    name: 'Crystal Factory',
    subtitle: 'Prism conveyors, fraction vaults & moving decks.',
    difficultyLabel: 'Intermediate',
    accentHex: '#A855F7',
    secondaryHex: '#22D3EE',
    skyTop: [0.06, 0.03, 0.15],
    skyHorizon: [0.2, 0.1, 0.38],
    fogColor: [0.14, 0.07, 0.28],
    trackColor: [0.14, 0.11, 0.25],
    railColor: [0.66, 0.33, 0.97],
    propStyle: 'crystal',
  },
  {
    id: 4,
    slug: 'quantum-jungle',
    name: 'Quantum Jungle',
    subtitle: 'Bioluminescent canopies, percent puzzles & energy barriers.',
    difficultyLabel: 'Advanced',
    accentHex: '#10B981',
    secondaryHex: '#06B6D4',
    skyTop: [0.02, 0.09, 0.12],
    skyHorizon: [0.06, 0.26, 0.28],
    fogColor: [0.04, 0.18, 0.22],
    trackColor: [0.08, 0.19, 0.2],
    railColor: [0.06, 0.78, 0.55],
    propStyle: 'jungle',
  },
  {
    id: 5,
    slug: 'space-station',
    name: 'Space Station',
    subtitle: 'Zero-G orbital docks, algebra locks & timed portals.',
    difficultyLabel: 'Advanced',
    accentHex: '#F97316',
    secondaryHex: '#38BDF8',
    skyTop: [0.02, 0.02, 0.07],
    skyHorizon: [0.14, 0.09, 0.2],
    fogColor: [0.08, 0.06, 0.14],
    trackColor: [0.13, 0.15, 0.22],
    railColor: [0.98, 0.45, 0.09],
    propStyle: 'station',
  },
  {
    id: 6,
    slug: 'final-math-dimension',
    name: 'Math Dimension',
    subtitle: 'Massive geometric sanctuaries & multi-seal dimension trials.',
    difficultyLabel: 'Expert',
    accentHex: '#EC4899',
    secondaryHex: '#F59E0B',
    skyTop: [0.07, 0.02, 0.1],
    skyHorizon: [0.28, 0.06, 0.24],
    fogColor: [0.18, 0.04, 0.16],
    trackColor: [0.15, 0.08, 0.2],
    railColor: [0.93, 0.28, 0.6],
    propStyle: 'dimension',
  },
];

interface Blueprint {
  title: string;
  objectiveText: string;
  topics: MathTopic[];
  bossQuestions?: number;
  hasBonusShortcuts?: boolean;
  hasMovingPlatforms?: boolean;
  hasBarriers?: boolean;
  hasTimedGates?: boolean;
}

const BLUEPRINTS: Blueprint[] = [
  // World 1: Neon Academy (1-5)
  { title: 'First Spark Sums', objectiveText: 'Clear 6 addition gates cleanly', topics: ['addition'] },
  { title: 'Takeaway Track', objectiveText: 'Solve subtraction doors & collect coins', topics: ['addition', 'subtraction'], hasBonusShortcuts: true },
  { title: 'Twin Table Dash', objectiveText: 'Master early times tables on the jump rail', topics: ['tables', 'addition'], hasBarriers: true },
  { title: 'Logic Locker Lane', objectiveText: 'Crack mixed +/− gates & shortcut boost', topics: ['addition', 'subtraction', 'tables'], hasBonusShortcuts: true, hasBarriers: true },
  { title: 'Academy Guardian Trial', objectiveText: 'Unlock the Academy Boss Core (2 equations)', topics: ['addition', 'subtraction', 'tables'], hasBarriers: true, hasBonusShortcuts: true, bossQuestions: 2 },

  // World 2: Cyber City (6-10)
  { title: 'Skyline Multipliers', objectiveText: 'Race past Cyber multiplication gates', topics: ['multiplication', 'tables'], hasBarriers: true },
  { title: 'Metro Division Line', objectiveText: 'Split totals evenly under city lights', topics: ['division', 'multiplication'], hasMovingPlatforms: true },
  { title: 'Neon Sequence Freeway', objectiveText: 'Spot number patterns & leap barriers', topics: ['patterns', 'addition', 'subtraction'], hasBarriers: true, hasBonusShortcuts: true },
  { title: 'Gridlock Timed Sprint', objectiveText: 'Beat timed gates across the bridge', topics: ['multiplication', 'division', 'patterns'], hasTimedGates: true, hasMovingPlatforms: true },
  { title: 'Cyber Tower Vault', objectiveText: 'Defeat the City Core Firewall (3 equations)', topics: ['multiplication', 'division', 'tables', 'mixed'], hasBarriers: true, hasBonusShortcuts: true, bossQuestions: 3 },

  // World 3: Crystal Factory (11-15)
  { title: 'Fraction Prism Press', objectiveText: 'Solve crystal fraction portals', topics: ['fractions', 'division'], hasMovingPlatforms: true },
  { title: 'Alloy Percentage Line', objectiveText: 'Charge cores with % calculations', topics: ['percentages', 'multiplication'], hasBarriers: true, hasBonusShortcuts: true },
  { title: 'Shifting Conveyor Math', objectiveText: 'Ride moving decks & order-of-ops gates', topics: ['mixed', 'tables', 'fractions'], hasMovingPlatforms: true, hasTimedGates: true },
  { title: 'Twin Crystal Turbine', objectiveText: 'High-speed fraction & percent combo run', topics: ['fractions', 'percentages', 'patterns'], hasBarriers: true, hasMovingPlatforms: true, hasBonusShortcuts: true },
  { title: 'Prism Overseer Gate', objectiveText: 'Crack all 3 Prism Overseer math seals', topics: ['fractions', 'percentages', 'mixed'], hasBarriers: true, hasMovingPlatforms: true, bossQuestions: 3 },

  // World 4: Quantum Jungle (16-20)
  { title: 'Canopy Square Roots', objectiveText: 'Navigate squares & roots over glowing vines', topics: ['squares_roots', 'multiplication'], hasBarriers: true },
  { title: 'Vortex Algebra Bridge', objectiveText: 'Solve for x to open jungle gateways', topics: ['algebra', 'addition', 'subtraction'], hasMovingPlatforms: true, hasBonusShortcuts: true },
  { title: 'Bioluminescent Ratios', objectiveText: 'Combine % boosts & fraction shortcuts', topics: ['percentages', 'fractions', 'squares_roots'], hasTimedGates: true, hasBarriers: true },
  { title: 'Quantum Vine Gauntlet', objectiveText: 'Chain patterns, algebra & mixed combos', topics: ['patterns', 'algebra', 'mixed'], hasMovingPlatforms: true, hasBarriers: true, hasBonusShortcuts: true },
  { title: 'Jungle Sentinel Core', objectiveText: 'Solve 4 Sentinel equations to clear World 4', topics: ['algebra', 'squares_roots', 'percentages', 'mixed'], hasBarriers: true, hasMovingPlatforms: true, hasTimedGates: true, bossQuestions: 4 },

  // World 5: Space Station (21-25)
  { title: 'Docking Bay Equations', objectiveText: 'Two-step algebra on orbital bridges', topics: ['algebra', 'division'], hasMovingPlatforms: true, hasTimedGates: true },
  { title: 'Reactor Root Burn', objectiveText: 'Stabilize reactors with squares & roots', topics: ['squares_roots', 'percentages', 'mixed'], hasBarriers: true, hasBonusShortcuts: true },
  { title: 'Orbital Pattern Lock', objectiveText: 'Decode exponential & square sequences', topics: ['patterns', 'squares_roots', 'fractions'], hasMovingPlatforms: true, hasTimedGates: true },
  { title: 'Zero-G Hyper Algebra', objectiveText: 'High-speed timed gates & multi-op gates', topics: ['algebra', 'mixed', 'percentages', 'fractions'], hasBarriers: true, hasMovingPlatforms: true, hasBonusShortcuts: true },
  { title: 'Commander Astra Lock', objectiveText: 'Overpower the Orbital Boss Matrix (4 equations)', topics: ['algebra', 'squares_roots', 'mixed', 'patterns'], hasTimedGates: true, hasMovingPlatforms: true, bossQuestions: 4 },

  // World 6: Final Math Dimension (26-30)
  { title: 'Dimension Rift Warmup', objectiveText: 'All core operations at turbo pace', topics: ['addition', 'multiplication', 'division', 'mixed'], hasBarriers: true, hasTimedGates: true, hasBonusShortcuts: true },
  { title: 'Hyper-Fraction Matrix', objectiveText: 'Fractions, percentages & algebra fused', topics: ['fractions', 'percentages', 'algebra'], hasMovingPlatforms: true, hasTimedGates: true },
  { title: 'Chrono Cube Trial', objectiveText: 'Guardian mini-boss + shifting rails (4 equations)', topics: ['squares_roots', 'patterns', 'algebra'], hasBarriers: true, hasMovingPlatforms: true, hasBonusShortcuts: true, bossQuestions: 4 },
  { title: 'Omega Calculation Run', objectiveText: 'Every topic unlocked on timed hyper-gates', topics: ['algebra', 'fractions', 'percentages', 'squares_roots', 'patterns', 'mixed'], hasMovingPlatforms: true, hasTimedGates: true, hasBarriers: true },
  { title: 'Grand MathBot Finale', objectiveText: 'Defeat the 5-seal Final Dimension Core!', topics: ['addition', 'subtraction', 'multiplication', 'division', 'tables', 'fractions', 'percentages', 'squares_roots', 'algebra', 'patterns', 'mixed'], hasBarriers: true, hasMovingPlatforms: true, hasTimedGates: true, hasBonusShortcuts: true, bossQuestions: 5 },
];

export const MATH_LEVELS: MathLevelConfig[] = BLUEPRINTS.map((bp, idx) => {
  const id = idx + 1;
  const worldId = Math.floor(idx / 5) + 1;
  const worldLevel = (idx % 5) + 1;
  const difficulty = worldId as 1 | 2 | 3 | 4 | 5 | 6;
  const tierSpec = getLevelDifficultyForId(id);
  const difficultyLabel = tierSpec.label;
  const questionTimeSec = tierSpec.timeSec;
  const gateCount = 6 + Math.floor(idx / 5);
  const targetScore = 650 + idx * 160;
  return {
    id,
    worldId,
    worldLevel,
    title: bp.title,
    objectiveText: bp.objectiveText,
    topics: bp.topics,
    difficulty,
    difficultyLabel,
    questionTimeSec,
    gateCount,
    bossQuestions: bp.bossQuestions ?? 0,
    hasBonusShortcuts: Boolean(bp.hasBonusShortcuts),
    hasMovingPlatforms: Boolean(bp.hasMovingPlatforms),
    hasBarriers: Boolean(bp.hasBarriers),
    hasTimedGates: Boolean(bp.hasTimedGates),
    baseSpeed: Number((16.5 + idx * 0.34).toFixed(2)),
    gateSpacing: 44,
    targetScore,
    starThresholds: [Math.round(targetScore * 0.7), targetScore, Math.round(targetScore * 1.4)],
    rewardCoins: 40 + idx * 8 + (bp.bossQuestions ? 35 : 0),
    rewardXp: 75 + idx * 14 + (bp.bossQuestions ? 50 : 0),
    checkpoints: id >= 4 ? (id >= 16 ? 2 : 1) : 0,
  };
});

export function getWorldForLevel(levelId: number): MathWorldTheme {
  const worldId = Math.max(1, Math.min(6, Math.ceil(levelId / 5)));
  return MATH_WORLDS[worldId - 1];
}

export function getLevelsByWorld(worldId: number): MathLevelConfig[] {
  return MATH_LEVELS.filter((l) => l.worldId === worldId);
}
