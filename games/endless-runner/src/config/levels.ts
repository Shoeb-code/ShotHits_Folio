import type {
  LevelDifficulty,
  ObstacleKind,
  RobotSkinSpec,
  RunnerLevel,
  WorldDefinition,
} from '../types.js';

export const RUNNER_WORLDS: WorldDefinition[] = [
  {
    id: 1,
    slug: 'cyber-city',
    name: 'Cyber City',
    themeLabel: 'Futuristic city at night',
    difficultyLabel: 'Beginner – Easy',
    accentHex: '#06B6D4',
    secondaryHex: '#38BDF8',
    skyTop: [0.02, 0.04, 0.1],
    skyHorizon: [0.06, 0.16, 0.28],
    fogColor: [0.04, 0.1, 0.2],
    deckColor: [0.09, 0.12, 0.19],
    laneColor: [0.08, 0.72, 0.92],
    railColor: [0.22, 0.62, 0.94],
    propPrimary: [0.07, 0.11, 0.2],
    propSecondary: [0.14, 0.74, 0.96],
    obstaclePrimary: [0.18, 0.24, 0.34],
    overheadColor: [0.08, 0.56, 0.88],
    coinColor: [0.98, 0.82, 0.2],
    coinLabel: 'Credits',
  },
  {
    id: 2,
    slug: 'abyssal-factory',
    name: 'Abyssal Factory',
    themeLabel: 'Dark industrial robotic factory',
    difficultyLabel: 'Easy – Normal',
    accentHex: '#F59E0B',
    secondaryHex: '#94A3B8',
    skyTop: [0.04, 0.05, 0.07],
    skyHorizon: [0.16, 0.13, 0.1],
    fogColor: [0.1, 0.09, 0.09],
    deckColor: [0.12, 0.13, 0.16],
    laneColor: [0.96, 0.62, 0.08],
    railColor: [0.56, 0.6, 0.66],
    propPrimary: [0.14, 0.16, 0.2],
    propSecondary: [0.94, 0.58, 0.1],
    obstaclePrimary: [0.28, 0.22, 0.16],
    overheadColor: [0.88, 0.48, 0.08],
    coinColor: [1.0, 0.78, 0.18],
    coinLabel: 'Bolts',
  },
  {
    id: 3,
    slug: 'quantum-frontier',
    name: 'Quantum Frontier',
    themeLabel: 'Futuristic quantum research facility',
    difficultyLabel: 'Normal – Hard',
    accentHex: '#A855F7',
    secondaryHex: '#38BDF8',
    skyTop: [0.04, 0.02, 0.12],
    skyHorizon: [0.16, 0.08, 0.32],
    fogColor: [0.1, 0.05, 0.22],
    deckColor: [0.1, 0.09, 0.2],
    laneColor: [0.68, 0.36, 0.98],
    railColor: [0.22, 0.82, 0.98],
    propPrimary: [0.12, 0.1, 0.26],
    propSecondary: [0.66, 0.34, 0.98],
    obstaclePrimary: [0.22, 0.14, 0.36],
    overheadColor: [0.64, 0.28, 0.94],
    coinColor: [0.36, 0.9, 1.0],
    coinLabel: 'Quanta',
  },
  {
    id: 4,
    slug: 'lava-core',
    name: 'Lava Core',
    themeLabel: 'Volcanic industrial planet',
    difficultyLabel: 'Hard',
    accentHex: '#F97316',
    secondaryHex: '#EF4444',
    skyTop: [0.08, 0.02, 0.03],
    skyHorizon: [0.34, 0.1, 0.05],
    fogColor: [0.22, 0.07, 0.04],
    deckColor: [0.12, 0.09, 0.1],
    laneColor: [1.0, 0.44, 0.08],
    railColor: [0.92, 0.24, 0.12],
    propPrimary: [0.1, 0.08, 0.1],
    propSecondary: [1.0, 0.4, 0.08],
    obstaclePrimary: [0.22, 0.11, 0.1],
    overheadColor: [0.96, 0.32, 0.08],
    coinColor: [1.0, 0.72, 0.16],
    coinLabel: 'Cores',
  },
  {
    id: 5,
    slug: 'frozen-nexus',
    name: 'Frozen Nexus',
    themeLabel: 'Frozen futuristic research world',
    difficultyLabel: 'Very Hard',
    accentHex: '#38BDF8',
    secondaryHex: '#BAE6FD',
    skyTop: [0.02, 0.08, 0.16],
    skyHorizon: [0.14, 0.32, 0.48],
    fogColor: [0.09, 0.2, 0.32],
    deckColor: [0.12, 0.2, 0.3],
    laneColor: [0.58, 0.9, 1.0],
    railColor: [0.44, 0.78, 0.98],
    propPrimary: [0.14, 0.26, 0.4],
    propSecondary: [0.68, 0.92, 1.0],
    obstaclePrimary: [0.18, 0.34, 0.48],
    overheadColor: [0.24, 0.72, 0.96],
    coinColor: [0.78, 0.96, 1.0],
    coinLabel: 'Shards',
  },
  {
    id: 6,
    slug: 'omega-dimension',
    name: 'Omega Dimension',
    themeLabel: 'Advanced futuristic dimension',
    difficultyLabel: 'Extreme',
    accentHex: '#EC4899',
    secondaryHex: '#22D3EE',
    skyTop: [0.03, 0.01, 0.08],
    skyHorizon: [0.2, 0.05, 0.24],
    fogColor: [0.12, 0.03, 0.16],
    deckColor: [0.08, 0.06, 0.14],
    laneColor: [0.92, 0.28, 0.62],
    railColor: [0.14, 0.84, 0.94],
    propPrimary: [0.1, 0.07, 0.2],
    propSecondary: [0.92, 0.26, 0.62],
    obstaclePrimary: [0.22, 0.1, 0.26],
    overheadColor: [0.88, 0.24, 0.62],
    coinColor: [1.0, 0.88, 0.34],
    coinLabel: 'Omega',
  },
];

export const ROBOT_SKINS: RobotSkinSpec[] = [
  {
    id: 'classic-blue',
    name: 'Classic Blue Robot',
    tagline: 'Standard-issue Stratos chassis with electric cyan LED optics.',
    costCoins: 0,
    bodyHex: '#1E293B',
    armorHex: '#0284C7',
    accentHex: '#38BDF8',
    eyeHex: '#7DD3FC',
    metalness: 0.76,
    roughness: 0.24,
    unlockRequirementLabel: 'Unlocked by default',
  },
  {
    id: 'cyber-silver',
    name: 'Cyber Silver Robot',
    tagline: 'Brushed titanium plating calibrated for high-speed reflection.',
    costCoins: 140,
    bodyHex: '#334155',
    armorHex: '#CBD5E1',
    accentHex: '#38BDF8',
    eyeHex: '#E0F2FE',
    metalness: 0.9,
    roughness: 0.16,
    unlockRequirementLabel: '140 Coins',
  },
  {
    id: 'shadow-bot',
    name: 'Shadow Robot',
    tagline: 'Stealth matte-carbon exo-shell with sharp cyan reactor veins.',
    costCoins: 260,
    bodyHex: '#0F172A',
    armorHex: '#1E293B',
    accentHex: '#06B6D4',
    eyeHex: '#22D3EE',
    metalness: 0.62,
    roughness: 0.38,
    unlockRequirementLabel: '260 Coins',
  },
  {
    id: 'neon-purple',
    name: 'Neon Purple Robot',
    tagline: 'Quantum-alloy runner tuned for rapid lateral energy shifts.',
    costCoins: 400,
    bodyHex: '#1E1B4B',
    armorHex: '#7E22CE',
    accentHex: '#C084FC',
    eyeHex: '#E9D5FF',
    metalness: 0.82,
    roughness: 0.2,
    unlockRequirementLabel: '400 Coins & Clear Level 5',
    unlockMinLevel: 5,
  },
  {
    id: 'lava-core-bot',
    name: 'Lava Core Robot',
    tagline: 'Thermal-shielded industrial frame housing a molten reactor.',
    costCoins: 560,
    bodyHex: '#1C1917',
    armorHex: '#EA580C',
    accentHex: '#FACC15',
    eyeHex: '#FDBA74',
    metalness: 0.8,
    roughness: 0.26,
    unlockRequirementLabel: '560 Coins & Clear Level 10',
    unlockMinLevel: 10,
  },
  {
    id: 'golden-elite',
    name: 'Golden Elite Robot',
    tagline: 'Championship alloy chassis awarded to masters of the frontier.',
    costCoins: 800,
    bodyHex: '#1E293B',
    armorHex: '#EAB308',
    accentHex: '#38BDF8',
    eyeHex: '#FEF08A',
    metalness: 0.94,
    roughness: 0.14,
    unlockRequirementLabel: '800 Coins & Clear Level 20',
    unlockMinLevel: 20,
  },
];

interface LevelSeed {
  name: string;
  summary: string;
  difficulty: LevelDifficulty;
  obstaclePool: ObstacleKind[];
  targetDist: number;
  baseSpeed: number;
  maxSpeed: number;
  density: number;
  coinsGoal: number;
  movesGoal: number;
  moveType: 'jumps' | 'slides';
}

const LEVEL_SEEDS: LevelSeed[] = [
  // WORLD 1: Cyber City (1-5)
  { name: 'Neon Gateway', summary: 'Introduction to the robotic runner, three lanes, and starter barriers.', difficulty: 'beginner', obstaclePool: ['low', 'tall'], targetDist: 380, baseSpeed: 23, maxSpeed: 34, density: 0.42, coinsGoal: 12, movesGoal: 4, moveType: 'jumps' },
  { name: 'Circuit Boulevard', summary: 'Moving barriers, narrow passages, and increased running speed.', difficulty: 'beginner', obstaclePool: ['low', 'overhead', 'moving_gate'], targetDist: 440, baseSpeed: 25, maxSpeed: 37, density: 0.46, coinsGoal: 16, movesGoal: 4, moveType: 'slides' },
  { name: 'Skyline Rush', summary: 'Elevated platforms and crisp jump timing across neon bridges.', difficulty: 'easy', obstaclePool: ['low', 'tall', 'overhead'], targetDist: 500, baseSpeed: 26, maxSpeed: 39, density: 0.5, coinsGoal: 18, movesGoal: 5, moveType: 'jumps' },
  { name: 'Traffic Protocol', summary: 'Oscillating security gates, quick lane shifts, and slide frames.', difficulty: 'easy', obstaclePool: ['moving_gate', 'overhead', 'low'], targetDist: 540, baseSpeed: 27, maxSpeed: 41, density: 0.54, coinsGoal: 20, movesGoal: 5, moveType: 'slides' },
  { name: 'Cyberstorm', summary: 'Faster Cyber City combinations and demanding final reactions.', difficulty: 'easy', obstaclePool: ['low', 'tall', 'overhead', 'moving_gate'], targetDist: 620, baseSpeed: 29, maxSpeed: 44, density: 0.58, coinsGoal: 24, movesGoal: 6, moveType: 'jumps' },

  // WORLD 2: Abyssal Factory (6-10)
  { name: 'Factory Entrance', summary: 'Mechanical crates, sliding beams, and rotating steel gears.', difficulty: 'easy', obstaclePool: ['low', 'tall', 'gear'], targetDist: 640, baseSpeed: 28, maxSpeed: 43, density: 0.56, coinsGoal: 22, movesGoal: 6, moveType: 'jumps' },
  { name: 'Gear District', summary: 'Spinning gear lines paired with overhead hydraulic gates.', difficulty: 'normal', obstaclePool: ['gear', 'overhead', 'moving_gate'], targetDist: 700, baseSpeed: 30, maxSpeed: 46, density: 0.6, coinsGoal: 24, movesGoal: 6, moveType: 'slides' },
  { name: 'Pressure Chamber', summary: 'Timed factory gates and tight industrial lane passages.', difficulty: 'normal', obstaclePool: ['moving_gate', 'tall', 'overhead', 'low'], targetDist: 740, baseSpeed: 31, maxSpeed: 47, density: 0.64, coinsGoal: 26, movesGoal: 7, moveType: 'slides' },
  { name: 'Assembly Line', summary: 'Complex rotating gear waves and fast armored barriers.', difficulty: 'normal', obstaclePool: ['gear', 'low', 'tall', 'moving_gate'], targetDist: 790, baseSpeed: 32, maxSpeed: 49, density: 0.66, coinsGoal: 28, movesGoal: 7, moveType: 'jumps' },
  { name: 'Core Overload', summary: 'High-speed factory climax demanding crisp slide/jump rhythms.', difficulty: 'normal', obstaclePool: ['gear', 'overhead', 'moving_gate', 'tall', 'low'], targetDist: 860, baseSpeed: 33, maxSpeed: 52, density: 0.7, coinsGoal: 32, movesGoal: 8, moveType: 'jumps' },

  // WORLD 3: Quantum Frontier (11-15)
  { name: 'Portal Entry', summary: 'Phase-lit quantum track introducing shifting gate lanes.', difficulty: 'normal', obstaclePool: ['moving_gate', 'overhead', 'low'], targetDist: 820, baseSpeed: 32, maxSpeed: 50, density: 0.66, coinsGoal: 28, movesGoal: 7, moveType: 'slides' },
  { name: 'Gravity Shift', summary: 'Floating energy segments packed with jump-heavy patterns.', difficulty: 'normal', obstaclePool: ['low', 'gear', 'boulder'], targetDist: 880, baseSpeed: 33, maxSpeed: 52, density: 0.68, coinsGoal: 30, movesGoal: 8, moveType: 'jumps' },
  { name: 'Data Stream', summary: 'Rapid moving barriers requiring early lane anticipation.', difficulty: 'hard', obstaclePool: ['moving_gate', 'tall', 'overhead'], targetDist: 920, baseSpeed: 35, maxSpeed: 54, density: 0.72, coinsGoal: 32, movesGoal: 8, moveType: 'slides' },
  { name: 'Quantum Collapse', summary: 'Tight overlapping hazards combining gears and sliding beams.', difficulty: 'hard', obstaclePool: ['gear', 'moving_gate', 'overhead', 'low'], targetDist: 970, baseSpeed: 36, maxSpeed: 56, density: 0.74, coinsGoal: 34, movesGoal: 9, moveType: 'jumps' },
  { name: 'Singularity Run', summary: 'High-velocity quantum gauntlet at peak facility speed.', difficulty: 'hard', obstaclePool: ['gear', 'moving_gate', 'boulder', 'overhead', 'tall'], targetDist: 1040, baseSpeed: 37, maxSpeed: 58, density: 0.76, coinsGoal: 38, movesGoal: 9, moveType: 'slides' },

  // WORLD 4: Lava Core (16-20)
  { name: 'Molten Entrance', summary: 'Volcanic channel run with rolling magma boulders and crates.', difficulty: 'hard', obstaclePool: ['boulder', 'low', 'tall'], targetDist: 960, baseSpeed: 35, maxSpeed: 55, density: 0.72, coinsGoal: 32, movesGoal: 8, moveType: 'jumps' },
  { name: 'Magma Bridge', summary: 'Narrow obsidian bridge lined with sliding energy barricades.', difficulty: 'hard', obstaclePool: ['boulder', 'moving_gate', 'overhead'], targetDist: 1020, baseSpeed: 36, maxSpeed: 57, density: 0.75, coinsGoal: 34, movesGoal: 9, moveType: 'slides' },
  { name: 'Volcanic Pressure', summary: 'Aggressive boulder frequency paired with rapid overhead gates.', difficulty: 'hard', obstaclePool: ['boulder', 'gear', 'overhead', 'low'], targetDist: 1080, baseSpeed: 38, maxSpeed: 59, density: 0.78, coinsGoal: 36, movesGoal: 9, moveType: 'jumps' },
  { name: 'Inferno Circuit', summary: 'Mixed industrial volcanic hazards with tighter reaction windows.', difficulty: 'hard', obstaclePool: ['boulder', 'moving_gate', 'gear', 'tall'], targetDist: 1140, baseSpeed: 39, maxSpeed: 60, density: 0.8, coinsGoal: 40, movesGoal: 10, moveType: 'slides' },
  { name: 'Core Meltdown', summary: 'Intense volcanic finale across blistering speed ramps.', difficulty: 'hard', obstaclePool: ['boulder', 'moving_gate', 'gear', 'overhead', 'low'], targetDist: 1200, baseSpeed: 40, maxSpeed: 62, density: 0.82, coinsGoal: 44, movesGoal: 10, moveType: 'jumps' },

  // WORLD 5: Frozen Nexus (21-25)
  { name: 'Frost Protocol', summary: 'Cryo research track featuring crystalline blocks and beams.', difficulty: 'very-hard', obstaclePool: ['low', 'tall', 'overhead', 'boulder'], targetDist: 1100, baseSpeed: 38, maxSpeed: 59, density: 0.78, coinsGoal: 36, movesGoal: 9, moveType: 'slides' },
  { name: 'Crystal Passage', summary: 'Glacial shard walls paired with sliding cryo gates.', difficulty: 'very-hard', obstaclePool: ['moving_gate', 'tall', 'overhead'], targetDist: 1160, baseSpeed: 40, maxSpeed: 61, density: 0.8, coinsGoal: 38, movesGoal: 10, moveType: 'jumps' },
  { name: 'Frozen Machinery', summary: 'Rotating cryo gears alternating with narrow beam clearances.', difficulty: 'very-hard', obstaclePool: ['gear', 'overhead', 'moving_gate'], targetDist: 1220, baseSpeed: 41, maxSpeed: 63, density: 0.83, coinsGoal: 42, movesGoal: 10, moveType: 'slides' },
  { name: 'Glacier Collapse', summary: 'High-speed falling boulders and multi-stage hazard sequences.', difficulty: 'very-hard', obstaclePool: ['boulder', 'gear', 'low', 'moving_gate'], targetDist: 1280, baseSpeed: 42, maxSpeed: 65, density: 0.86, coinsGoal: 46, movesGoal: 11, moveType: 'jumps' },
  { name: 'Zero Temperature', summary: 'Precision cryo sprint at maximum research facility velocity.', difficulty: 'very-hard', obstaclePool: ['boulder', 'gear', 'moving_gate', 'overhead', 'tall'], targetDist: 1350, baseSpeed: 43, maxSpeed: 67, density: 0.88, coinsGoal: 50, movesGoal: 11, moveType: 'slides' },

  // WORLD 6: Omega Dimension (26-30)
  { name: 'Dimension Entry', summary: 'Deep void highway introducing extreme hyper-gate patterns.', difficulty: 'extreme', obstaclePool: ['moving_gate', 'gear', 'overhead', 'low'], targetDist: 1260, baseSpeed: 42, maxSpeed: 65, density: 0.85, coinsGoal: 44, movesGoal: 10, moveType: 'jumps' },
  { name: 'Void Runner', summary: 'Relentless lateral lane-switching across omega energy waves.', difficulty: 'extreme', obstaclePool: ['moving_gate', 'tall', 'boulder', 'overhead'], targetDist: 1320, baseSpeed: 43, maxSpeed: 67, density: 0.88, coinsGoal: 48, movesGoal: 11, moveType: 'slides' },
  { name: 'Omega Reactor', summary: 'Simultaneous rotating gears, boulders, and sliding beams.', difficulty: 'extreme', obstaclePool: ['gear', 'boulder', 'moving_gate', 'overhead'], targetDist: 1380, baseSpeed: 44, maxSpeed: 69, density: 0.9, coinsGoal: 52, movesGoal: 12, moveType: 'jumps' },
  { name: 'Final Protocol', summary: 'Near-limit speed run with tight recovery windows.', difficulty: 'extreme', obstaclePool: ['gear', 'boulder', 'moving_gate', 'overhead', 'tall'], targetDist: 1450, baseSpeed: 45, maxSpeed: 71, density: 0.92, coinsGoal: 56, movesGoal: 12, moveType: 'slides' },
  { name: 'The Last Horizon', summary: 'Ultimate 30th-level challenge across the Omega Dimension.', difficulty: 'extreme', obstaclePool: ['gear', 'boulder', 'moving_gate', 'overhead', 'tall', 'low'], targetDist: 1600, baseSpeed: 46, maxSpeed: 74, density: 0.95, coinsGoal: 65, movesGoal: 14, moveType: 'jumps' },
];

export const RUNNER_LEVELS: RunnerLevel[] = LEVEL_SEEDS.map((seed, idx) => {
  const id = idx + 1;
  const worldIdx = Math.floor(idx / 5);
  const world = RUNNER_WORLDS[worldIdx];
  const orderInWorld = (idx % 5) + 1;

  const star1 = seed.targetDist + 200;
  const star2 = Math.round(star1 * 1.45);
  const star3 = Math.round(star1 * 2.0);

  return {
    id,
    name: seed.name,
    worldId: world.id,
    worldSlug: world.slug,
    orderInWorld,
    summary: seed.summary,
    difficulty: seed.difficulty,
    environmentId: world.slug,
    obstaclePool: seed.obstaclePool,
    obstacleDensity: seed.density,
    baseSpeed: seed.baseSpeed,
    maxSpeed: seed.maxSpeed,
    speedRamp: 0.4 + worldIdx * 0.08 + orderInWorld * 0.02,
    collectibleDensity: Math.max(0.55, 1.0 - worldIdx * 0.06),
    targetDistance: seed.targetDist,
    starThresholds: [star1, star2, star3],
    missions: [
      { id: `l${id}-dist`, type: 'distance', label: `Run ${seed.targetDist}m`, target: seed.targetDist },
      { id: `l${id}-coins`, type: 'coins', label: `Collect ${seed.coinsGoal} ${world.coinLabel}`, target: seed.coinsGoal },
      {
        id: `l${id}-move`,
        type: seed.moveType,
        label: seed.moveType === 'jumps' ? `Jump ${seed.movesGoal} hazards` : `Slide ${seed.movesGoal} gates`,
        target: seed.movesGoal,
      },
    ],
    rewards: {
      xp: 90 + id * 18,
      bonusCoins: 25 + id * 5,
      achievementId:
        id === 5
          ? 'world-1-clear'
          : id === 10
            ? 'world-2-clear'
            : id === 15
              ? 'world-3-clear'
              : id === 20
                ? 'world-4-clear'
                : id === 25
                  ? 'world-5-clear'
                  : id === 30
                    ? 'omega-champion'
                    : undefined,
    },
  };
});

export function getLevelsByWorld(worldId: number): RunnerLevel[] {
  return RUNNER_LEVELS.filter((l) => l.worldId === worldId);
}
