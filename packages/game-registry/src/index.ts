import type { CategorySummary, GameRegistryEntry } from '@playgrid/shared-types';

export const PLATFORM_CATEGORIES: CategorySummary[] = [
  { id: 'cat-racing', name: 'Racing', slug: 'racing', description: 'High-speed circuit racers and drift challenges.', icon: 'Gauge' },
  { id: 'cat-action', name: 'Action', slug: 'action', description: 'Fast-paced reflexes, combat, and arcade intensity.', icon: 'Zap' },
  { id: 'cat-adventure', name: 'Adventure', slug: 'adventure', description: 'Explore worlds, dodge hazards, and conquer runs.', icon: 'Compass' },
  { id: 'cat-shooting', name: 'Shooting', slug: 'shooting', description: 'Precision aim, arena skirmishes, and tactical battles.', icon: 'Crosshair' },
  { id: 'cat-sports', name: 'Sports', slug: 'sports', description: 'Competitive athletic and stadium challenges.', icon: 'Trophy' },
  { id: 'cat-simulation', name: 'Simulation', slug: 'simulation', description: 'Physics-driven vehicles, builders, and tactical sims.', icon: 'Cpu' },
  { id: 'cat-puzzle', name: 'Puzzle', slug: 'puzzle', description: 'Brain teasers, logic grids, and spatial challenges.', icon: 'Puzzle' },
  { id: 'cat-arcade', name: 'Arcade', slug: 'arcade', description: 'Pick-up-and-play score chasers and retro classics.', icon: 'Joystick' },
  { id: 'cat-multiplayer', name: 'Multiplayer', slug: 'multiplayer', description: 'Real-time online arenas and private friend rooms.', icon: 'Users' },
  { id: 'cat-3d', name: '3D Games', slug: '3d-games', description: 'Hardware-accelerated Babylon.js 3D browser worlds.', icon: 'Box' },
  { id: 'cat-casual', name: 'Casual Games', slug: 'casual-games', description: 'Accessible, relaxing, and instant browser fun.', icon: 'Sparkles' },
];

export const CORE_GAME_REGISTRY: GameRegistryEntry[] = [
  {
    id: 'game-apex-circuit-3d',
    title: 'Apex Circuit 3D',
    slug: 'apex-circuit-3d',
    shortDescription: 'High-speed 3D circuit racer with responsive physics, checkpoints, and lap telemetry.',
    description:
      'Tear through a sweeping floodlit circuit in Apex Circuit 3D. Built on Babylon.js with WebGL 2 and optional WebGPU enhancement, featuring dynamic chase camera, physics-driven acceleration and drift braking, sequential checkpoints, 3-lap timing, and synthesized engine acoustics.',
    instructions: 'Accelerate through the circuit, hit every checkpoint gate in order, and complete 3 laps in the fastest time possible.',
    thumbnail: '/thumbnails/apex-circuit-3d.svg',
    bannerImage: '/thumbnails/apex-circuit-3d.svg',
    engine: 'babylonjs',
    gameType: '3d',
    playerMode: 'singleplayer',
    launchConfig: {
      entryModule: '@playgrid/game-racing-3d',
      allowFullscreen: true,
      recommendedBackend: 'webgl2',
      supportsWebGPU: true,
    },
    assetLocation: 'internal://games/racing-3d',
    controls: [
      { action: 'Accelerate', keys: ['W', 'ArrowUp'], touchLabel: 'GAS' },
      { action: 'Brake / Reverse', keys: ['S', 'ArrowDown'], touchLabel: 'BRAKE' },
      { action: 'Steer Left / Right', keys: ['A', 'D', 'ArrowLeft', 'ArrowRight'], touchLabel: 'STEER' },
      { action: 'Drift', keys: ['Space'], touchLabel: 'DRIFT' },
    ],
    categories: ['racing', '3d-games', 'simulation', 'sports'],
    primaryCategory: 'racing',
    supportedDevices: ['desktop', 'mobile', 'tablet'],
    version: '1.2.0',
    status: 'published',
    featured: true,
    trending: true,
    rating: 4.9,
    playCount: 14820,
    createdAt: '2026-12-01T10:00:00.000Z',
  },
  {
    id: 'game-stratos-runner-3d',
    title: 'Stratos Runner 3D',
    slug: 'stratos-runner-3d',
    shortDescription: 'Sprint across three orbital sky-lanes, leap barriers, slide beams, and collect energy cores.',
    description:
      'Dash down an elevated orbital skyway in Stratos Runner 3D. Built with Babylon.js, featuring crisp 3-lane switching, jump and slide kinematics, escalating speed curves, collectible energy cores, and instant restart.',
    instructions: 'Move between 3 lanes to dodge barriers, jump over low walls, slide beneath overhead gates, and collect glowing cores.',
    thumbnail: '/thumbnails/stratos-runner-3d.svg',
    bannerImage: '/thumbnails/stratos-runner-3d.svg',
    engine: 'babylonjs',
    gameType: '3d',
    playerMode: 'singleplayer',
    launchConfig: {
      entryModule: '@playgrid/game-endless-runner',
      allowFullscreen: true,
      recommendedBackend: 'webgl2',
      supportsWebGPU: true,
    },
    assetLocation: 'internal://games/endless-runner',
    controls: [
      { action: 'Switch Lane', keys: ['A', 'D', 'ArrowLeft', 'ArrowRight'], touchLabel: 'LANE' },
      { action: 'Jump', keys: ['W', 'ArrowUp', 'Space'], touchLabel: 'JUMP' },
      { action: 'Slide', keys: ['S', 'ArrowDown'], touchLabel: 'SLIDE' },
    ],
    categories: ['adventure', 'action', '3d-games', 'arcade', 'casual-games'],
    primaryCategory: 'adventure',
    supportedDevices: ['desktop', 'mobile', 'tablet'],
    version: '1.1.0',
    status: 'published',
    featured: true,
    trending: true,
    rating: 4.8,
    playCount: 11240,
    createdAt: '2026-12-05T10:00:00.000Z',
  },
  {
    id: 'game-strike-sector-arena',
    title: 'Strike Sector Arena',
    slug: 'strike-sector-arena',
    shortDescription: 'Real-time 2D multiplayer tactical arena powered by Phaser 3 and Colyseus.',
    description:
      'Drop into live, server-authoritative 2D arena battles with real players. Join quick matchmaking or create a private 6-character room code for friends. Move, dash, aim with precision, fire plasma bolts, and climb the live match leaderboard.',
    instructions: 'Use WASD to move, mouse to aim, click to fire, and Space to dash. Score eliminations before the match timer ends.',
    thumbnail: '/thumbnails/strike-sector-arena.svg',
    bannerImage: '/thumbnails/strike-sector-arena.svg',
    engine: 'phaser3',
    gameType: '2d',
    playerMode: 'multiplayer',
    launchConfig: {
      entryModule: '@playgrid/game-multiplayer-arena',
      allowFullscreen: true,
      recommendedBackend: 'webgl2',
      supportsWebGPU: false,
    },
    assetLocation: 'internal://games/multiplayer-arena',
    multiplayerConfig: {
      roomName: 'arena_room',
      minPlayers: 1,
      maxPlayers: 8,
      supportsPrivateRooms: true,
      supportsMatchmaking: true,
      tickRateHz: 20,
      matchDurationSeconds: 120,
    },
    controls: [
      { action: 'Move', keys: ['W', 'A', 'S', 'D'], touchLabel: 'MOVE' },
      { action: 'Aim & Fire', keys: ['Mouse', 'Click'], touchLabel: 'FIRE' },
      { action: 'Dash', keys: ['Space', 'Shift'], touchLabel: 'DASH' },
    ],
    categories: ['shooting', 'multiplayer', 'action', 'arcade'],
    primaryCategory: 'shooting',
    supportedDevices: ['desktop', 'mobile', 'tablet'],
    version: '1.4.0',
    status: 'published',
    featured: true,
    trending: true,
    rating: 4.9,
    playCount: 19350,
    createdAt: '2026-12-08T10:00:00.000Z',
  },
  {
    id: 'game-hexgrid-vault',
    title: 'HexGrid Vault',
    slug: 'hexgrid-vault',
    shortDescription: 'Licensed HTML5 tactical tile-flip puzzle running in a hardened sandbox.',
    description:
      'Crack sequential security vaults by aligning geometric conduits in minimum moves. Runs inside PlayGrid’s domain-allowlisted HTML5 sandboxed iframe bridge with bidirectional score telemetry.',
    instructions: 'Click circuit nodes to toggle polarity for the tile and its orthogonal neighbors until all nodes glow active.',
    thumbnail: '/thumbnails/hexgrid-vault.svg',
    bannerImage: '/thumbnails/hexgrid-vault.svg',
    engine: 'html5',
    gameType: '2d',
    playerMode: 'singleplayer',
    launchConfig: {
      iframeUrl: '/external-games/hexgrid-vault/index.html',
      allowFullscreen: true,
      sandboxPermissions: ['allow-scripts'],
    },
    assetLocation: '/external-games/hexgrid-vault/index.html',
    controls: [{ action: 'Flip Conduit', keys: ['Click', 'Tap'], touchLabel: 'TAP' }],
    categories: ['puzzle', 'casual-games', 'arcade'],
    primaryCategory: 'puzzle',
    supportedDevices: ['desktop', 'mobile', 'tablet'],
    version: '1.0.2',
    status: 'published',
    featured: false,
    trending: true,
    rating: 4.6,
    playCount: 6410,
    createdAt: '2026-12-10T10:00:00.000Z',
  },
  {
    id: 'game-orbit-pulse',
    title: 'Orbit Pulse HTML5',
    slug: 'orbit-pulse',
    shortDescription: 'Timing-based casual arcade orbiter running in the licensed HTML5 sandbox.',
    description:
      'Tap at the exact orbital alignment window to jump from ring to ring without hitting sweeping flares. Lightweight instant HTML5 canvas game.',
    instructions: 'Click or press Space to leap outward to the next safe orbital ring.',
    thumbnail: '/thumbnails/orbit-pulse.svg',
    bannerImage: '/thumbnails/orbit-pulse.svg',
    engine: 'html5',
    gameType: '2d',
    playerMode: 'singleplayer',
    launchConfig: {
      iframeUrl: '/external-games/orbit-pulse/index.html',
      allowFullscreen: true,
      sandboxPermissions: ['allow-scripts'],
    },
    assetLocation: '/external-games/orbit-pulse/index.html',
    controls: [{ action: 'Launch Orbit', keys: ['Space', 'Click'], touchLabel: 'JUMP' }],
    categories: ['casual-games', 'arcade', 'adventure'],
    primaryCategory: 'casual-games',
    supportedDevices: ['desktop', 'mobile', 'tablet'],
    version: '1.0.0',
    status: 'published',
    featured: false,
    trending: true,
    rating: 4.5,
    playCount: 4890,
    createdAt: '2026-12-14T10:00:00.000Z',
  },
  {
    id: 'game-robot-balance-3d',
    title: 'Robot Balance 3D',
    slug: 'robot-balance-3d',
    shortDescription: '30-level physics-based 3D robot balancing adventure across 6 dynamic worlds.',
    description:
      'Control a gyro-stabilized futuristic robot across narrow beams, rotating gears, tilting floors, slippery cryo bridges, and Zero-G platforms. Collect energy crystals, activate checkpoints, and master center-of-mass physics.',
    instructions:
      'Move with WASD or Arrow Keys, jump with Space, and counter-lean with Q/E to keep your robot balanced. Reach the finish beacon on each of the 30 stages.',
    thumbnail: '/thumbnails/robot-balance-3d.svg',
    bannerImage: '/thumbnails/robot-balance-3d.svg',
    engine: 'babylonjs',
    gameType: '3d',
    playerMode: 'singleplayer',
    launchConfig: {
      entryModule: '@playgrid/game-robot-balance',
      allowFullscreen: true,
    },
    assetLocation: '/games/robot-balance-3d',
    controls: [
      { action: 'Move Robot', keys: ['W', 'A', 'S', 'D'], touchLabel: 'JOYSTICK' },
      { action: 'Adjust Balance', keys: ['Q', 'E'], touchLabel: 'Q / E' },
      { action: 'Jump', keys: ['Space'], touchLabel: 'JUMP' },
      { action: 'Retry Checkpoint', keys: ['R'], touchLabel: 'RETRY' },
    ],
    categories: ['puzzle', 'adventure', 'casual-games', 'arcade'],
    primaryCategory: 'adventure',
    supportedDevices: ['desktop', 'mobile', 'tablet'],
    version: '1.0.0',
    status: 'published',
    featured: true,
    trending: true,
    rating: 4.8,
    playCount: 3120,
    createdAt: '2026-12-20T10:00:00.000Z',
  },
  {
    id: 'game-mathbot-rush-3d',
    title: 'MathBot Rush 3D',
    slug: 'mathbot-rush-3d',
    shortDescription: '30-level 3D mental math adventure across 6 science worlds with 10s+ per challenge.',
    description:
      'Explore 6 distinct 3D mathematical worlds across 30 stages! Step into holographic arenas with 10–25s per calculation, activate 3D crystal answer portals, shatter multi-equation Boss Sanctums, or practice 11 topics with step-by-step explanations.',
    instructions:
      'Click any 3D answer portal or press 1/2/3 to lock your answer before the ring timer expires. Use A/D and Space while exploring skybridges between arenas.',
    thumbnail: '/thumbnails/mathbot-rush-3d.svg',
    bannerImage: '/thumbnails/mathbot-rush-3d.svg',
    engine: 'babylonjs',
    gameType: '3d',
    playerMode: 'singleplayer',
    launchConfig: {
      entryModule: '@playgrid/game-mathbot-rush',
      allowFullscreen: true,
    },
    assetLocation: '/games/mathbot-rush-3d',
    controls: [
      { action: 'Select 3D Portal', keys: ['Click', '1', '2', '3'], touchLabel: 'TAP PORTAL' },
      { action: 'Steer Skybridge', keys: ['A', 'D'], touchLabel: 'LEFT / RIGHT' },
      { action: 'Jump Barrier', keys: ['Space', 'W'], touchLabel: 'JUMP' },
      { action: 'Pause / Timer', keys: ['P', 'Esc'], touchLabel: 'PAUSE' },
    ],
    categories: ['puzzle', 'arcade', 'adventure', '3d-games', 'casual-games'],
    primaryCategory: 'puzzle',
    supportedDevices: ['desktop', 'mobile', 'tablet'],
    version: '1.0.0',
    status: 'published',
    featured: true,
    trending: true,
    rating: 4.9,
    playCount: 1450,
    createdAt: '2026-12-20T23:45:00.000Z',
  },
  {
    id: 'game-marble-rush-3d',
    title: 'Marble Rush 3D',
    slug: 'marble-rush-3d',
    shortDescription: 'Real-physics 3D marble roller on open elevated courses across 6 worlds & 8 PBR skins.',
    description:
      'Roll a glossy physically simulated marble across open elevated tracks in Sky Islands, Neon City, Lava Caverns, Crystal Valley, Jungle Ruins & Arctic Peaks. Master gravity slopes, half-pipes, spirals, rotating discs, hammers, boulders, and 30 unique courses.',
    instructions:
      'Roll and steer with WASD or Arrow Keys, jump with Space, orbit camera with mouse/trackpad drag, reset camera with C, and retry checkpoint with R.',
    thumbnail: '/thumbnails/marble-rush-3d.svg',
    bannerImage: '/thumbnails/marble-rush-3d.svg',
    engine: 'babylonjs',
    gameType: '3d',
    playerMode: 'singleplayer',
    launchConfig: {
      entryModule: '@playgrid/game-marble-rush',
      allowFullscreen: true,
    },
    assetLocation: '/games/marble-rush-3d',
    controls: [
      { action: 'Roll & Steer', keys: ['W', 'A', 'S', 'D'], touchLabel: 'JOYSTICK' },
      { action: 'Jump', keys: ['Space'], touchLabel: 'JUMP' },
      { action: 'Orbit Camera', keys: ['Drag', 'Swipe'], touchLabel: 'DRAG' },
      { action: 'Checkpoint / Cam', keys: ['R', 'C'], touchLabel: 'RETRY / CAM' },
    ],
    categories: ['arcade', 'adventure', '3d-games', 'casual-games', 'action'],
    primaryCategory: 'arcade',
    supportedDevices: ['desktop', 'mobile', 'tablet'],
    version: '1.0.0',
    status: 'published',
    featured: true,
    trending: true,
    rating: 4.9,
    playCount: 980,
    createdAt: '2026-12-21T01:05:00.000Z',
  },
  {
    id: 'game-tower-master-3d',
    title: 'Tower Master 3D',
    slug: 'tower-master-3d',
    shortDescription: 'Precision 3D block-stacking arcade with real overlap slicing and combo multipliers.',
    description:
      'Build towering geometric monuments in Tower Master 3D. Time every drop to keep moving beveled 3D blocks aligned, slice off overhanging edges with realistic gravity and tumble physics, build Perfect placement streaks for combo multipliers and block recovery, and climb through dynamic atmospheric altitudes.',
    instructions:
      'Press Space, Left Click, or Tap anywhere to drop each moving block cleanly onto the tower. Press Escape to pause and R to quick-restart.',
    thumbnail: '/thumbnails/tower-master-3d.svg',
    bannerImage: '/thumbnails/tower-master-3d.svg',
    engine: 'threejs',
    gameType: '3d',
    playerMode: 'singleplayer',
    launchConfig: {
      entryModule: '@playgrid/game-tower-master',
      allowFullscreen: true,
      recommendedBackend: 'webgl2',
      supportsWebGPU: false,
    },
    assetLocation: '/games/tower-master-3d',
    controls: [
      { action: 'Drop Block', keys: ['Space', 'Click'], touchLabel: 'TAP' },
      { action: 'Pause / Resume', keys: ['Esc'], touchLabel: 'PAUSE' },
      { action: 'Quick Restart', keys: ['R'], touchLabel: 'RESTART' },
    ],
    categories: ['arcade', 'puzzle', '3d-games', 'casual-games', 'action'],
    primaryCategory: 'arcade',
    supportedDevices: ['desktop', 'mobile', 'tablet'],
    version: '1.0.0',
    status: 'published',
    featured: true,
    trending: true,
    rating: 4.9,
    playCount: 1260,
    createdAt: '2026-12-24T01:00:00.000Z',
  },
  {
    id: 'game-water-sort-3d',
    title: 'Water Sort Puzzle 3D',
    slug: 'water-sort-3d',
    shortDescription: '120-level 3D borosilicate liquid sorting puzzle with realistic PBR glass and pour physics.',
    description:
      'Sort vibrant layered liquids across transparent 3D glass tubes in Water Sort Puzzle 3D. Powered by Babylon.js PBR glass shaders and smooth tilted liquid pouring animations across 120 solver-verified Easy, Medium, Hard, and Expert stages with Undo, Hint solver, and Extra Tube support.',
    instructions:
      'Click or tap a glass tube to lift it, then select a matching or empty destination tube to pour. Use Undo (Z), Hint (H), Restart (R), or +1 Tube anytime.',
    thumbnail: '/thumbnails/water-sort-3d.svg',
    bannerImage: '/thumbnails/water-sort-3d.svg',
    engine: 'babylonjs',
    gameType: '3d',
    playerMode: 'singleplayer',
    launchConfig: {
      entryModule: '@playgrid/game-water-sort',
      allowFullscreen: true,
      recommendedBackend: 'webgl2',
      supportsWebGPU: true,
    },
    assetLocation: '/games/water-sort-3d',
    controls: [
      { action: 'Select / Pour Tube', keys: ['Click', 'Tap'], touchLabel: 'TAP TUBE' },
      { action: 'Undo Last Move', keys: ['Z', 'U'], touchLabel: 'UNDO' },
      { action: 'Solver Hint', keys: ['H'], touchLabel: 'HINT' },
      { action: 'Restart / Pause', keys: ['R', 'Esc'], touchLabel: 'PAUSE' },
    ],
    categories: ['puzzle', 'casual-games', '3d-games', 'arcade'],
    primaryCategory: 'puzzle',
    supportedDevices: ['desktop', 'mobile', 'tablet'],
    version: '1.0.0',
    status: 'published',
    featured: true,
    trending: true,
    rating: 4.9,
    playCount: 1180,
    createdAt: '2026-12-24T01:30:00.000Z',
  },
  {
    id: 'game-snake-evolution-3d',
    title: 'Snake Evolution 3D',
    slug: 'snake-evolution-3d',
    shortDescription: 'Babylon.js 3D classic Snake with 6 modes, 55 levels, portals, boss battles & power-ups.',
    description:
      'Guide an articulated 3D scaled snake across futuristic arenas in Snake Evolution 3D. Master 6 modes (Classic, Time Attack, Survival, Maze Challenge, Boss Mode & Endless) across 55 progressive levels featuring Speed Rush, Shield Bubbles, Teleport Portals, moving hazards & 3 camera perspectives.',
    instructions:
      'Steer with WASD, Arrow Keys, Swipe, or D-pad. Eat foods to grow & chain combos, pass through Teleport Portals, press C to cycle 3D cameras, and Space/Esc to pause.',
    thumbnail: '/thumbnails/snake-evolution-3d.svg',
    bannerImage: '/thumbnails/snake-evolution-3d.svg',
    engine: 'babylonjs',
    gameType: '3d',
    playerMode: 'singleplayer',
    launchConfig: {
      entryModule: '@playgrid/game-snake-evolution',
      allowFullscreen: true,
      recommendedBackend: 'webgl2',
      supportsWebGPU: true,
    },
    assetLocation: '/games/snake-evolution-3d',
    controls: [
      { action: 'Steer Snake', keys: ['WASD', 'Arrows', 'Swipe'], touchLabel: 'D-PAD / SWIPE' },
      { action: 'Switch Camera', keys: ['C'], touchLabel: 'CAMERA' },
      { action: 'Pause / Resume', keys: ['Space', 'Esc'], touchLabel: 'PAUSE' },
      { action: 'Quick Restart', keys: ['R'], touchLabel: 'RESTART' },
    ],
    categories: ['arcade', 'action', '3d-games', 'casual-games'],
    primaryCategory: 'arcade',
    supportedDevices: ['desktop', 'mobile', 'tablet'],
    version: '1.0.0',
    status: 'published',
    featured: true,
    trending: true,
    rating: 4.9,
    playCount: 1340,
    createdAt: '2026-12-24T01:45:00.000Z',
  },
];

export const LEGACY_GAME_SLUG_REDIRECTS: Record<string, string> = {
  'neon-canyon-drift': 'apex-circuit-3d',
};

/**
 * Resolves a game's canonical underlying bundle identity so duplicate records
 * pointing at the same gameplay package/runtime can be detected and deduplicated.
 */
export function getCanonicalGameKey(
  game: Pick<GameRegistryEntry, 'id' | 'engine' | 'assetLocation' | 'launchConfig'>
): string {
  const entryModule = game.launchConfig?.entryModule?.trim().toLowerCase();
  if (entryModule) return `module:${entryModule}`;
  const asset = game.assetLocation?.trim().toLowerCase();
  if (asset) return `asset:${asset}`;
  const iframeUrl = game.launchConfig?.iframeUrl?.trim().toLowerCase();
  if (iframeUrl) return `iframe:${iframeUrl}`;
  return `id:${game.id.trim().toLowerCase()}`;
}

export function dedupeGamesByCanonicalKey(games: GameRegistryEntry[]): GameRegistryEntry[] {
  const byKey = new Map<string, GameRegistryEntry>();
  for (const g of games) {
    const key = getCanonicalGameKey(g);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, g);
      continue;
    }
    // Prefer featured > higher playCount > earlier createdAt
    const pickCurrent =
      (g.featured && !existing.featured) ||
      (g.featured === existing.featured && g.playCount > existing.playCount) ||
      (g.featured === existing.featured &&
        g.playCount === existing.playCount &&
        g.createdAt < existing.createdAt);
    if (pickCurrent) {
      byKey.set(key, g);
    }
  }
  return Array.from(byKey.values());
}

export function getGameBundleIdentifiers(game: {
  assetLocation?: string;
  launchConfig?: Partial<GameRegistryEntry['launchConfig']>;
}): string[] {
  const keys: string[] = [];
  const entryModule = game.launchConfig?.entryModule?.trim().toLowerCase();
  if (entryModule) keys.push(`module:${entryModule}`);
  const asset = game.assetLocation?.trim().toLowerCase();
  if (asset) keys.push(`asset:${asset}`);
  const iframeUrl = game.launchConfig?.iframeUrl?.trim().toLowerCase();
  if (iframeUrl) keys.push(`iframe:${iframeUrl}`);
  return keys;
}

export function findDuplicateGame(
  games: GameRegistryEntry[],
  candidate: {
    id?: string;
    slug: string;
    engine: GameRegistryEntry['engine'];
    assetLocation: string;
    launchConfig?: Partial<GameRegistryEntry['launchConfig']>;
  },
  excludeId?: string
): { reason: 'slug' | 'bundle'; existing: GameRegistryEntry } | null {
  const candSlug = candidate.slug.trim().toLowerCase();
  const candIds = new Set(
    getGameBundleIdentifiers({
      assetLocation: candidate.assetLocation,
      launchConfig: candidate.launchConfig ?? {},
    })
  );

  for (const g of games) {
    if (excludeId && g.id === excludeId) continue;
    if (g.slug.trim().toLowerCase() === candSlug) {
      return { reason: 'slug', existing: g };
    }
    const existingIds = getGameBundleIdentifiers(g);
    if (existingIds.some((k) => candIds.has(k))) {
      return { reason: 'bundle', existing: g };
    }
  }
  return null;
}

export function findGameBySlug(games: GameRegistryEntry[], slug: string): GameRegistryEntry | undefined {
  return games.find((g) => g.slug === slug);
}

export function getSimilarGames(games: GameRegistryEntry[], target: GameRegistryEntry, limit = 4): GameRegistryEntry[] {
  const targetKey = getCanonicalGameKey(target);
  const eligible = dedupeGamesByCanonicalKey(
    games.filter((g) => g.status === 'published' && g.slug !== target.slug && g.id !== target.id)
  ).filter((g) => getCanonicalGameKey(g) !== targetKey);

  return eligible
    .map((g) => {
      const overlap = g.categories.filter((c) => target.categories.includes(c)).length;
      return { game: g, overlap };
    })
    .sort((a, b) => b.overlap - a.overlap || b.game.playCount - a.game.playCount)
    .slice(0, limit)
    .map((item) => item.game);
}
