import type { GameRegistryEntry } from '@playgrid/shared-types';

export interface GameVisualTheme {
  slug: string;
  subtitle: string;
  accentHex: string;
  secondaryHex: string;
  headerBg: string;
  borderColor: string;
  pillBg: string;
  pillText: string;
  badgeVariant: 'cyan' | 'emerald' | 'amber' | 'violet' | 'indigo' | 'rose';
  roundedStyle: 'rounded-2xl' | 'rounded-3xl';
  emblem: 'bot' | 'marble' | 'gyro' | 'runner' | 'car' | 'crosshair' | 'hex' | 'orbit' | 'tower' | 'snake';
  hideTechnicalMeta?: boolean;
  emblem: 'bot' | 'marble' | 'gyro' | 'runner' | 'car' | 'crosshair' | 'hex' | 'orbit' | 'tower' | 'droplet';
  objective: string;
  howToPlay: string[];
  scoringRules: string[];
  specialMechanics: string[];
}

const THEMES: Record<string, GameVisualTheme> = {
  'mathbot-rush-3d': {
    slug: 'mathbot-rush-3d',
    subtitle: '3D Mental Math Runner',
    accentHex: '#22D3EE',
    secondaryHex: '#3B82F6',
    headerBg: 'linear-gradient(135deg, rgba(6, 13, 30, 0.96) 0%, rgba(10, 24, 52, 0.95) 100%)',
    borderColor: 'rgba(34, 211, 238, 0.35)',
    pillBg: 'rgba(34, 211, 238, 0.14)',
    pillText: '#67E8F9',
    badgeVariant: 'cyan',
    roundedStyle: 'rounded-2xl',
    emblem: 'bot',
    objective: 'Sprint continuously down futuristic skyways, solve each mental math equation before the timer runs out, and dash through the matching 3D answer portal.',
    howToPlay: [
      'Read the static equation card fixed at the top-center of your HUD.',
      'Press 1, 2, or 3, click a 3D portal directly, or steer with A/D + Enter.',
      'Jump over energy barriers with Space and collect gold coins & crystals.',
    ],
    scoringRules: [
      'Correct portals award 140+ PTS multiplied by your active combo streak (up to x5).',
      'Bonus crystal challenges award 200 PTS & extra coins; Boss seals award 220 PTS & 35 XP.',
      'Wrong portals or barrier collisions reset your combo and deduct minor points.',
    ],
    specialMechanics: [
      'Progressive speed acceleration as your streak grows across 30 levels & 6 worlds.',
      'Adaptive timers: Beginner (8–10s), Intermediate (6–8s), Advanced (4–6s), Expert (3–5s).',
      'Includes Quick Math 60s, Time Attack (+3s per correct), and untimed Practice mode.',
    ],
  },
  'marble-rush-3d': {
    slug: 'marble-rush-3d',
    subtitle: '3D Physics Marble Course',
    accentHex: '#38BDF8',
    secondaryHex: '#34D399',
    headerBg: 'linear-gradient(135deg, rgba(8, 18, 36, 0.96) 0%, rgba(10, 32, 48, 0.95) 100%)',
    borderColor: 'rgba(56, 189, 248, 0.38)',
    pillBg: 'rgba(52, 211, 153, 0.14)',
    pillText: '#6EE7B7',
    badgeVariant: 'emerald',
    roundedStyle: 'rounded-3xl',
    emblem: 'marble',
    objective: 'Roll a physics-driven PBR marble across floating slopes, spirals, and moving bridges to reach the finish goal under par time.',
    howToPlay: [
      'Steer and accelerate your marble using WASD, Arrow Keys, or the touch joystick.',
      'Press Space to leap gaps and drag with mouse/touch to orbit the camera.',
      'Hit checkpoints along the track and press R anytime for instant checkpoint recovery.',
    ],
    scoringRules: [
      'Earn up to 3 stars by beating par time and collecting track gems.',
      'Gems unlock 8 glossy PBR marble skins in the collection armory.',
      'XP scales with completion speed, stars, and gem percentage.',
    ],
    specialMechanics: [
      'True slope gravity, momentum banking, boost pads, and low-friction ice surfaces.',
      'Camera orbit and auto-reset (C) without disrupting marble steering.',
    ],
  },
  'robot-balance-3d': {
    slug: 'robot-balance-3d',
    subtitle: '3D Gyro Balance Platformer',
    accentHex: '#0EA5E9',
    secondaryHex: '#FACC15',
    headerBg: 'linear-gradient(135deg, rgba(9, 16, 32, 0.96) 0%, rgba(18, 28, 52, 0.95) 100%)',
    borderColor: 'rgba(14, 165, 233, 0.38)',
    pillBg: 'rgba(250, 204, 21, 0.14)',
    pillText: '#FDE047',
    badgeVariant: 'amber',
    roundedStyle: 'rounded-2xl',
    emblem: 'gyro',
    objective: 'Guide your gyro-stabilized robot across narrow beams, tilting decks, and wind tunnels to the finish beacon without losing balance.',
    howToPlay: [
      'Move with WASD or Arrow Keys and jump with Space.',
      'Counter-lean with Q and E whenever the stability meter warns of tilt.',
      'Activate checkpoints and collect glowing energy crystals across 30 stages.',
    ],
    scoringRules: [
      'Stars depend on average gyro stability %, finish time vs par, and crystals.',
      'Fewer falls yield higher stability scores and bonus coin rewards.',
    ],
    specialMechanics: [
      'Live 4-state gyro stability gauge and roll-angle needle in the HUD.',
      'Cryo slippery beams, crosswind zones, bounce pads, and zero-G platforms.',
    ],
  },
  'stratos-runner-3d': {
    slug: 'stratos-runner-3d',
    subtitle: '3D Orbital Sky-Lane Runner',
    accentHex: '#38BDF8',
    secondaryHex: '#818CF8',
    headerBg: 'linear-gradient(135deg, rgba(8, 14, 30, 0.96) 0%, rgba(20, 24, 58, 0.95) 100%)',
    borderColor: 'rgba(129, 140, 248, 0.38)',
    pillBg: 'rgba(129, 140, 248, 0.16)',
    pillText: '#C7D2FE',
    badgeVariant: 'indigo',
    roundedStyle: 'rounded-2xl',
    emblem: 'runner',
    objective: 'Sprint across three orbital sky-lanes, complete level distance targets and bonus missions, and unlock all 6 robot chassis skins.',
    howToPlay: [
      'Switch lanes with A/D or Arrow Left/Right (or swipe on touch devices).',
      'Jump over low barriers/gears with Space/W and slide under overhead gates with S/Down.',
      'Grab shields, magnets, turbo boosts, and 2x coin multipliers.',
    ],
    scoringRules: [
      'Distance traveled, energy cores collected, and jump/slide clears build your score.',
      'Completing stage missions and exceeding distance targets awards up to 3 stars.',
    ],
    specialMechanics: [
      '30 campaign stages across 6 worlds with moving gates, rolling boulders, and rotating gears.',
      '3D Robot Garage with interactive turntable preview and unlockable skins.',
    ],
  },
  'apex-circuit-3d': {
    slug: 'apex-circuit-3d',
    subtitle: '3D Championship Circuit Racer',
    accentHex: '#38BDF8',
    secondaryHex: '#F97316',
    headerBg: 'linear-gradient(135deg, rgba(7, 10, 18, 0.97) 0%, rgba(16, 24, 42, 0.96) 100%)',
    borderColor: 'rgba(56, 189, 248, 0.38)',
    pillBg: 'rgba(249, 115, 22, 0.15)',
    pillText: '#FDBA74',
    badgeVariant: 'cyan',
    roundedStyle: 'rounded-2xl',
    emblem: 'car',
    objective: 'Outpace rival racers, clear every circuit checkpoint cleanly, and cross the finish line in podium position across 5 championship stages.',
    howToPlay: [
      'Accelerate with W/Up, brake/reverse with S/Down, and steer with A/D or Left/Right.',
      'Hold Space during turns to initiate a high-angle drift boost.',
      'Press C to cycle chase/hood/cinematic cameras and R to recover to the track.',
    ],
    scoringRules: [
      'Career races award up to 3 stars based on podium placement and best lap time.',
      'Drift Challenge awards points for sustained drift angles and speed.',
    ],
    specialMechanics: [
      '3D Vehicle Garage with selectable sports cars, metallic paints, and T1–T3 tuning.',
      'Real-time chassis integrity, surface grip (curb, shoulder, drift pad), and RPM gearshift telemetry.',
    ],
  },
  'strike-sector-arena': {
    slug: 'strike-sector-arena',
    subtitle: '2D Tactical Multiplayer Arena',
    accentHex: '#818CF8',
    secondaryHex: '#22D3EE',
    headerBg: 'linear-gradient(135deg, rgba(10, 12, 28, 0.96) 0%, rgba(24, 20, 56, 0.95) 100%)',
    borderColor: 'rgba(129, 140, 248, 0.42)',
    pillBg: 'rgba(129, 140, 248, 0.16)',
    pillText: '#C7D2FE',
    badgeVariant: 'violet',
    roundedStyle: 'rounded-2xl',
    emblem: 'crosshair',
    objective: 'Outmaneuver opponents in real-time server-authoritative arena combat and lead the live scoreboard before the match clock hits zero.',
    howToPlay: [
      'Move with WASD or Arrow Keys and use tactical cover blocks.',
      'Aim with your mouse pointer and click (or hold) to fire plasma bolts.',
      'Press Space or Shift to execute a quick evasion dash.',
    ],
    scoringRules: [
      'Each elimination scores points and boosts your live match ranking.',
      'Staying alive and maintaining accuracy keeps you at the top of the leaderboard.',
    ],
    specialMechanics: [
      'Real-time Colyseus room sync supporting public matchmaking and 6-character private rooms.',
      'Copyable room invite code right in the top gaming header.',
    ],
  },
  'hexgrid-vault': {
    slug: 'hexgrid-vault',
    subtitle: 'Tactical Circuit Conduit Puzzle',
    accentHex: '#10B981',
    secondaryHex: '#34D399',
    headerBg: 'linear-gradient(135deg, rgba(6, 20, 18, 0.96) 0%, rgba(10, 34, 28, 0.95) 100%)',
    borderColor: 'rgba(16, 185, 129, 0.4)',
    pillBg: 'rgba(16, 185, 129, 0.16)',
    pillText: '#6EE7B7',
    badgeVariant: 'emerald',
    roundedStyle: 'rounded-2xl',
    emblem: 'hex',
    objective: 'Crack sequential security vaults by energizing every 4x4 circuit conduit tile simultaneously in the fewest moves.',
    howToPlay: [
      'Click or tap any conduit node to toggle its polarity and its 4 orthogonal neighbors.',
      'Plan flips from top to bottom to light up all 16 nodes green.',
      'Use Reset Stage inside the puzzle if you want to retry the current scramble cleanly.',
    ],
    scoringRules: [
      'Clearing a vault stage awards up to 800 points minus 25 points per move (minimum 150).',
      'Stages escalate automatically in scramble depth as your score climbs.',
    ],
    specialMechanics: [
      'Deterministic solvable vault scrambles generated for every stage.',
      'Synthesized conduit click and vault-unlock audio feedback.',
    ],
  },
  'orbit-pulse': {
    slug: 'orbit-pulse',
    subtitle: 'Orbital Reflex Arcade',
    accentHex: '#6366F1',
    secondaryHex: '#FB7185',
    headerBg: 'linear-gradient(135deg, rgba(9, 11, 26, 0.96) 0%, rgba(24, 18, 48, 0.95) 100%)',
    borderColor: 'rgba(99, 102, 241, 0.42)',
    pillBg: 'rgba(251, 113, 133, 0.15)',
    pillText: '#FDA4AF',
    badgeVariant: 'rose',
    roundedStyle: 'rounded-3xl',
    emblem: 'orbit',
    objective: 'Time your orbital transfers between the inner and outer energy rings to dodge incoming solar flares and stack high scores.',
    howToPlay: [
      'Click, tap, or press Space to switch immediately between the inner and outer orbit.',
      'Watch the counter-rotating red solar flare and anticipate ring swaps.',
      'Survive as speed increases with your score.',
    ],
    scoringRules: [
      'Every safe orbital transfer earns +50 points.',
      'Beat your personal best before colliding with a flare.',
    ],
    specialMechanics: [
      'Dynamic flare ring switching and escalating angular velocity.',
      'Instant-response single-button arcade control scheme.',
    ],
  },
  'tower-master-3d': {
    slug: 'tower-master-3d',
    subtitle: 'Three.js 3D Block Stacker',
    accentHex: '#F59E0B',
    secondaryHex: '#38BDF8',
    headerBg: 'linear-gradient(135deg, rgba(12, 16, 28, 0.96) 0%, rgba(28, 22, 18, 0.95) 100%)',
    borderColor: 'rgba(245, 158, 11, 0.38)',
    pillBg: 'rgba(245, 158, 11, 0.16)',
    pillText: '#FDE68A',
    badgeVariant: 'amber',
    roundedStyle: 'rounded-2xl',
    emblem: 'tower',
    objective: 'Stack moving beveled 3D architectural blocks as high as possible while keeping overhang alignment tight.',
    howToPlay: [
      'Wait for the moving block to center over the top floor of the tower.',
      'Press Space, Left Click, or Tap anywhere to drop the block.',
      'Align tightly for Perfect streaks to earn bonus points and recover block width.',
    ],
    scoringRules: [
      'Normal placement: +10 PTS · Good: +20 PTS · Close save: +15 PTS.',
      'Perfect placement: +50 PTS plus ascending combo bonus (doubled on milestone floors).',
    ],
    specialMechanics: [
      'Real Three.js 3D overhang slicing with gravity and rotational tumble physics.',
      'Dynamic altitude sky transitions and 5x consecutive Perfect width recovery.',
    ],
  },
  'snake-evolution-3d': {
    slug: 'snake-evolution-3d',
    subtitle: '3D Arcade Snake',
    accentHex: '#20D99A',
    secondaryHex: '#A66BFF',
    headerBg: 'linear-gradient(135deg, rgba(16, 24, 43, 0.98) 0%, rgba(23, 34, 56, 0.96) 100%)',
    borderColor: 'rgba(32, 217, 154, 0.28)',
    pillBg: 'rgba(22, 201, 139, 0.16)',
    pillText: '#8FFFCB',
    badgeVariant: 'emerald',
    roundedStyle: 'rounded-2xl',
    emblem: 'snake',
    hideTechnicalMeta: true,
    objective: 'Grow your continuous 3D snake, collect golden food and power-ups, warp through portals, and clear 55 arenas.',
    howToPlay: [
      'Steer using WASD, Arrow Keys, mobile D-pad, or swipe gestures.',
      'Press C anytime to switch between Isometric 3D, Dynamic Follow, and Top-Down cameras.',
      'Use Speed Rush and Shield Mode bubbles strategically to conquer Bosses and Mazes.',
    ],
    scoringRules: [
      'Normal food (+100), Bonus (+250), Golden Core (+350 + 2 growth), Speed Rush (+50% points).',
      'Consecutive pickups within 4.8s build Combo Multipliers.',
    ],
    specialMechanics: [
      '6 Game Modes and 55 progressive arenas with moving barriers, rotating blades & portals.',
      'Articulated 3D snake head with proximity jaw opening & connected tapered body.',
  'water-sort-3d': {
    slug: 'water-sort-3d',
    subtitle: 'Babylon.js 3D Liquid Sorting',
    accentHex: '#38BDF8',
    secondaryHex: '#8B5CF6',
    headerBg: 'linear-gradient(135deg, rgba(8, 13, 28, 0.96) 0%, rgba(16, 28, 52, 0.95) 100%)',
    borderColor: 'rgba(56, 189, 248, 0.38)',
    pillBg: 'rgba(56, 189, 248, 0.16)',
    pillText: '#BAE6FD',
    badgeVariant: 'cyan',
    roundedStyle: 'rounded-2xl',
    emblem: 'droplet',
    objective: 'Pour coloured liquids between 3D borosilicate glass tubes until every filled tube contains 4 matching units.',
    howToPlay: [
      'Click or tap a glass tube to lift it, then tap a valid destination tube to pour.',
      'Only empty tubes or matching top colours with free space can accept a pour.',
      'Use Undo (Z), Hint (H), Restart (R), or +1 Tube anytime.',
    ],
    scoringRules: [
      'Earn 1–3 Stars based on moves used vs the solver-verified Par target.',
      'Completed levels grant Alchemist Crystals for extra sorting tubes.',
    ],
    specialMechanics: [
      '120 solver-verified solvable levels across Easy, Medium, Hard & Expert.',
      'Procedural tilted pouring stream and meniscus filling animations.',
    ],
  },
};

export function getGameVisualTheme(game: Pick<GameRegistryEntry, 'slug' | 'shortDescription' | 'instructions' | 'controls'>): GameVisualTheme {
  const found = THEMES[game.slug];
  if (found) return found;
  return {
    slug: game.slug,
    subtitle: game.shortDescription,
    accentHex: '#38BDF8',
    secondaryHex: '#818CF8',
    headerBg: 'linear-gradient(135deg, rgba(8, 13, 28, 0.96) 0%, rgba(16, 24, 48, 0.95) 100%)',
    borderColor: 'rgba(56, 189, 248, 0.35)',
    pillBg: 'rgba(56, 189, 248, 0.14)',
    pillText: '#7DD3FC',
    badgeVariant: 'cyan',
    roundedStyle: 'rounded-2xl',
    emblem: 'bot',
    objective: game.instructions,
    howToPlay: [game.instructions],
    scoringRules: ['Score points by completing level objectives accurately and quickly.'],
    specialMechanics: ['Adaptive difficulty and responsive desktop/mobile controls.'],
  };
}
