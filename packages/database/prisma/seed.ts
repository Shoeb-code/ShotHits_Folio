import { PrismaClient, GameEngine, GameDimension, PlayerMode, GameStatus, UserRole } from '@prisma/client';
import { randomBytes, scryptSync } from 'node:crypto';

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

async function main() {
  console.log('Seeding PlayGrid database...');

  const categories = [
    { name: 'Racing', slug: 'racing', description: 'High-speed circuit racers and drift challenges.', icon: 'Gauge', sortOrder: 1 },
    { name: 'Action', slug: 'action', description: 'Fast-paced reflexes, combat, and arcade intensity.', icon: 'Zap', sortOrder: 2 },
    { name: 'Adventure', slug: 'adventure', description: 'Explore worlds, dodge hazards, and conquer runs.', icon: 'Compass', sortOrder: 3 },
    { name: 'Shooting', slug: 'shooting', description: 'Precision aim, arena skirmishes, and tactical battles.', icon: 'Crosshair', sortOrder: 4 },
    { name: 'Sports', slug: 'sports', description: 'Competitive athletic and stadium challenges.', icon: 'Trophy', sortOrder: 5 },
    { name: 'Simulation', slug: 'simulation', description: 'Physics-driven vehicles, builders, and tactical sims.', icon: 'Cpu', sortOrder: 6 },
    { name: 'Puzzle', slug: 'puzzle', description: 'Brain teasers, logic grids, and spatial challenges.', icon: 'Puzzle', sortOrder: 7 },
    { name: 'Arcade', slug: 'arcade', description: 'Pick-up-and-play score chasers and retro classics.', icon: 'Joystick', sortOrder: 8 },
    { name: 'Multiplayer', slug: 'multiplayer', description: 'Real-time online arenas and private friend rooms.', icon: 'Users', sortOrder: 9 },
    { name: '3D Games', slug: '3d-games', description: 'Hardware-accelerated Babylon.js 3D browser worlds.', icon: 'Box', sortOrder: 10 },
    { name: 'Casual Games', slug: 'casual-games', description: 'Accessible, relaxing, and instant browser fun.', icon: 'Sparkles', sortOrder: 11 },
  ];

  for (const cat of categories) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: cat,
      create: cat,
    });
  }

  const dev = await prisma.developer.upsert({
    where: { email: 'studios@playgrid.gg' },
    update: {},
    create: {
      name: 'PlayGrid Originals Studio',
      email: 'studios@playgrid.gg',
      website: 'https://playgrid.gg',
      verified: true,
    },
  });

  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@playgrid.gg' },
    update: {},
    create: {
      email: 'admin@playgrid.gg',
      username: 'playgrid_admin',
      displayName: 'Platform Admin',
      role: UserRole.admin,
      passwordHash: hashPassword('AdminPlayGrid2026!'),
      gamesPlayed: 42,
      totalPlaytimeSeconds: 18400,
    },
  });

  const playerUser = await prisma.user.upsert({
    where: { email: 'alex@playgrid.gg' },
    update: {},
    create: {
      email: 'alex@playgrid.gg',
      username: 'apex_alex',
      displayName: 'Alex Mercer',
      role: UserRole.player,
      passwordHash: hashPassword('PlayerPlayGrid2026!'),
      gamesPlayed: 18,
      totalPlaytimeSeconds: 7400,
      multiplayerMatches: 9,
      multiplayerWins: 5,
    },
  });

  const achievements = [
    { code: 'FIRST_LAUNCH', title: 'First Ignition', description: 'Play your first game on PlayGrid.', icon: 'Rocket', points: 10 },
    { code: 'SPEED_DEMON', title: 'Apex Lap', description: 'Complete a 3-lap race in Apex Circuit 3D.', icon: 'Gauge', points: 25 },
    { code: 'RUNNER_1000', title: 'Stratos Sprinter', description: 'Score 1,000+ points in Stratos Runner 3D.', icon: 'Zap', points: 25 },
    { code: 'ARENA_CHAMP', title: 'Arena Victor', description: 'Win a real-time match in Strike Sector Arena.', icon: 'Swords', points: 50 },
  ];

  for (const ach of achievements) {
    await prisma.achievement.upsert({
      where: { code: ach.code },
      update: ach,
      create: ach,
    });
  }

  const seededGames = [
    {
      title: 'Apex Circuit 3D',
      slug: 'apex-circuit-3d',
      shortDescription: 'High-speed 3D track racer with real vehicle physics, checkpoints, and lap telemetry.',
      description:
        'Tear through a sweeping floodlit circuit in Apex Circuit 3D. Powered by Babylon.js with WebGL 2 and optional WebGPU acceleration, responsive suspension steering, checkpoint validation, lap timing, and synthesized engine acoustics.',
      instructions: 'Complete 3 laps as fast as possible. Pass through every glowing checkpoint gate in sequence.',
      thumbnail: '/thumbnails/apex-circuit-3d.svg',
      bannerImage: '/thumbnails/apex-circuit-3d.svg',
      engine: GameEngine.babylonjs,
      gameType: GameDimension.dim_3d,
      playerMode: PlayerMode.singleplayer,
      assetLocation: 'internal://games/racing-3d',
      launchConfig: { allowFullscreen: true, supportsWebGPU: true, recommendedBackend: 'webgl2' },
      controls: [
        { action: 'Accelerate', keys: ['W', 'ArrowUp'], touchLabel: 'GAS' },
        { action: 'Brake / Reverse', keys: ['S', 'ArrowDown'], touchLabel: 'BRAKE' },
        { action: 'Steer Left / Right', keys: ['A', 'D', 'ArrowLeft', 'ArrowRight'], touchLabel: 'STEER' },
        { action: 'Handbrake Drift', keys: ['Space'], touchLabel: 'DRIFT' },
      ],
      supportedDevices: ['desktop', 'mobile', 'tablet'],
      version: '1.2.0',
      status: GameStatus.published,
      featured: true,
      trending: true,
      rating: 4.9,
      playCount: 14820,
      cats: ['racing', '3d-games', 'simulation', 'sports'],
    },
    {
      title: 'Stratos Runner 3D',
      slug: 'stratos-runner-3d',
      shortDescription: 'Dodge orbital barriers across three sky-lanes, leap energy gaps, and collect cores.',
      description:
        'Sprint across an elevated orbital skyway in Stratos Runner 3D. Switch cleanly between three lanes, jump over laser barriers, slide beneath security beams, and chain energy cores as velocity ramps up.',
      instructions: 'Switch lanes to avoid obstacles, jump over low barriers, slide under overhead beams, and grab energy cores.',
      thumbnail: '/thumbnails/stratos-runner-3d.svg',
      bannerImage: '/thumbnails/stratos-runner-3d.svg',
      engine: GameEngine.babylonjs,
      gameType: GameDimension.dim_3d,
      playerMode: PlayerMode.singleplayer,
      assetLocation: 'internal://games/endless-runner',
      launchConfig: { allowFullscreen: true, supportsWebGPU: true, recommendedBackend: 'webgl2' },
      controls: [
        { action: 'Move Left / Right', keys: ['A', 'D', 'ArrowLeft', 'ArrowRight'], touchLabel: 'LANE' },
        { action: 'Jump', keys: ['W', 'ArrowUp', 'Space'], touchLabel: 'JUMP' },
        { action: 'Slide', keys: ['S', 'ArrowDown'], touchLabel: 'SLIDE' },
      ],
      supportedDevices: ['desktop', 'mobile', 'tablet'],
      version: '1.1.0',
      status: GameStatus.published,
      featured: true,
      trending: true,
      rating: 4.8,
      playCount: 11240,
      cats: ['adventure', 'action', '3d-games', 'arcade', 'casual-games'],
    },
    {
      title: 'Strike Sector Arena',
      slug: 'strike-sector-arena',
      shortDescription: 'Real-time 2D multiplayer tactical arena powered by Phaser 3 and Colyseus.',
      description:
        'Drop into live, server-authoritative 2D arena battles with real players. Join quick matchmaking or host a private 6-character room code for friends. Move, dash, aim, fire plasma bolts, collect shields, and top the match scoreboard.',
      instructions: 'Move with WASD, aim with your mouse, click to fire. Eliminate opponents before the 120-second timer expires.',
      thumbnail: '/thumbnails/strike-sector-arena.svg',
      bannerImage: '/thumbnails/strike-sector-arena.svg',
      engine: GameEngine.phaser3,
      gameType: GameDimension.dim_2d,
      playerMode: PlayerMode.multiplayer,
      assetLocation: 'internal://games/multiplayer-arena',
      launchConfig: { allowFullscreen: true, supportsWebGPU: false, recommendedBackend: 'webgl2' },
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
        { action: 'Tactical Dash', keys: ['Space', 'Shift'], touchLabel: 'DASH' },
      ],
      supportedDevices: ['desktop', 'mobile', 'tablet'],
      version: '1.4.0',
      status: GameStatus.published,
      featured: true,
      trending: true,
      rating: 4.9,
      playCount: 19350,
      cats: ['shooting', 'multiplayer', 'action', 'arcade'],
    },
    {
      title: 'HexGrid Vault',
      slug: 'hexgrid-vault',
      shortDescription: 'Licensed HTML5 tactical tile-flip puzzle running in a hardened sandbox.',
      description:
        'Crack sequential security vaults by aligning geometric conduits in minimum moves. Runs inside PlayGrid’s domain-allowlisted HTML5 sandboxed iframe bridge with bidirectional score telemetry.',
      instructions: 'Click adjacent circuit nodes to flip polarity until every core reaches equilibrium.',
      thumbnail: '/thumbnails/hexgrid-vault.svg',
      bannerImage: '/thumbnails/hexgrid-vault.svg',
      engine: GameEngine.html5,
      gameType: GameDimension.dim_2d,
      playerMode: PlayerMode.singleplayer,
      assetLocation: '/external-games/hexgrid-vault/index.html',
      launchConfig: {
        iframeUrl: '/external-games/hexgrid-vault/index.html',
        allowFullscreen: true,
        sandboxPermissions: ['allow-scripts'],
      },
      controls: [{ action: 'Flip Conduit', keys: ['Click', 'Tap'], touchLabel: 'TAP' }],
      supportedDevices: ['desktop', 'mobile', 'tablet'],
      version: '1.0.2',
      status: GameStatus.published,
      featured: false,
      trending: true,
      rating: 4.6,
      playCount: 6410,
      cats: ['puzzle', 'casual-games', 'arcade'],
    },
    {
      title: 'MathBot Rush 3D',
      slug: 'mathbot-rush-3d',
      shortDescription: '30-level futuristic 3D mental math runner with portals, boss cores & 4 modes.',
      description:
        'Control MathBot across 6 themed 3D worlds and 30 stages! Solve rapid mental math equations across 3-lane glowing portals, unlock bonus shortcut rails, shatter mathematical Boss Cores, or practice 11 topics with step-by-step explanations.',
      instructions: 'Switch lanes with A/D or Arrow Keys, press 1/2/3 or click portals to answer, and press Space to jump barriers.',
      thumbnail: '/thumbnails/mathbot-rush-3d.svg',
      bannerImage: '/thumbnails/mathbot-rush-3d.svg',
      engine: GameEngine.babylonjs,
      gameType: GameDimension.dim_3d,
      playerMode: PlayerMode.singleplayer,
      assetLocation: '/games/mathbot-rush-3d',
      launchConfig: { entryModule: '@playgrid/game-mathbot-rush', allowFullscreen: true, supportsWebGPU: true, recommendedBackend: 'webgl2' },
      controls: [
        { action: 'Switch Lane', keys: ['A', 'D'], touchLabel: 'LEFT / RIGHT' },
        { action: 'Select Portal', keys: ['1', '2', '3'], touchLabel: 'TAP PORTAL' },
        { action: 'Jump Barrier', keys: ['Space', 'W'], touchLabel: 'JUMP' },
      ],
      supportedDevices: ['desktop', 'mobile', 'tablet'],
      version: '1.0.0',
      status: GameStatus.published,
      featured: true,
      trending: true,
      rating: 4.9,
      playCount: 1450,
      cats: ['puzzle', 'arcade', 'adventure', '3d-games', 'casual-games'],
    },
    {
      title: 'Marble Rush 3D',
      slug: 'marble-rush-3d',
      shortDescription: 'Real-physics 3D marble roller across 6 worlds, 30 courses & 8 PBR skins.',
      description:
        'Roll a glossy physically simulated marble across 6 worlds and 30 unique courses featuring slopes, half-pipes, spirals, moving bridges, breakable tiles, pendulums, and unlockable skins.',
      instructions: 'Roll with WASD or Arrow Keys, jump with Space, orbit camera with mouse/trackpad, R to retry checkpoint.',
      thumbnail: '/thumbnails/marble-rush-3d.svg',
      bannerImage: '/thumbnails/marble-rush-3d.svg',
      engine: GameEngine.babylonjs,
      gameType: GameDimension.dim_3d,
      playerMode: PlayerMode.singleplayer,
      assetLocation: '/games/marble-rush-3d',
      launchConfig: { entryModule: '@playgrid/game-marble-rush', allowFullscreen: true, supportsWebGPU: true, recommendedBackend: 'webgl2' },
      controls: [
        { action: 'Roll & Steer', keys: ['W', 'A', 'S', 'D'], touchLabel: 'JOYSTICK' },
        { action: 'Jump', keys: ['Space'], touchLabel: 'JUMP' },
        { action: 'Checkpoint / Cam', keys: ['R', 'C'], touchLabel: 'RETRY / CAM' },
      ],
      supportedDevices: ['desktop', 'mobile', 'tablet'],
      version: '1.0.0',
      status: GameStatus.published,
      featured: true,
      trending: true,
      rating: 4.9,
      playCount: 980,
      cats: ['arcade', 'adventure', '3d-games', 'casual-games', 'action'],
    },
    {
      title: 'Tower Master 3D',
      slug: 'tower-master-3d',
      shortDescription: 'Precision 3D architectural block-stacking arcade with real overlap slicing.',
      description:
        'Stack moving beveled 3D blocks skyward in Tower Master 3D. Time every drop to keep your tower aligned, slice overhanging edges into tumbling physics debris, chain consecutive Perfect placements for combo multipliers, and ascend through shifting sky altitudes.',
      instructions: 'Press Space or Click/Tap anywhere on the stage to drop each moving block cleanly onto the tower.',
      thumbnail: '/thumbnails/tower-master-3d.svg',
      bannerImage: '/thumbnails/tower-master-3d.svg',
      engine: GameEngine.threejs,
      gameType: GameDimension.dim_3d,
      playerMode: PlayerMode.singleplayer,
      assetLocation: '/games/tower-master-3d',
      launchConfig: { entryModule: '@playgrid/game-tower-master', allowFullscreen: true, supportsWebGPU: false, recommendedBackend: 'webgl2' },
      controls: [
        { action: 'Drop Block', keys: ['Space', 'Click'], touchLabel: 'TAP / DROP' },
        { action: 'Pause / Resume', keys: ['Esc'], touchLabel: 'PAUSE' },
        { action: 'Quick Restart', keys: ['R'], touchLabel: 'RESTART' },
      ],
      supportedDevices: ['desktop', 'mobile', 'tablet'],
      version: '1.0.0',
      status: GameStatus.published,
      featured: true,
      trending: true,
      rating: 4.9,
      playCount: 1260,
      cats: ['arcade', 'puzzle', '3d-games', 'casual-games', 'action'],
    },
    {
      title: 'Snake Evolution 3D',
      slug: 'snake-evolution-3d',
      shortDescription: 'Babylon.js 3D classic Snake with 6 modes, 55 levels, portals, boss battles & power-ups.',
      description:
        'Guide an articulated 3D scaled snake across 6 game modes and 55 progressive arenas featuring Teleport Portals, Speed Rush, Shield Bubbles, moving obstacles & Sentinel Boss battles.',
      instructions: 'Steer with WASD, Arrow Keys, Swipe, or D-pad. Press C to cycle cameras and Space/Esc to pause.',
      thumbnail: '/thumbnails/snake-evolution-3d.svg',
      bannerImage: '/thumbnails/snake-evolution-3d.svg',
      engine: GameEngine.babylonjs,
      gameType: GameDimension.dim_3d,
      playerMode: PlayerMode.singleplayer,
      assetLocation: '/games/snake-evolution-3d',
      launchConfig: { entryModule: '@playgrid/game-snake-evolution', allowFullscreen: true, supportsWebGPU: true, recommendedBackend: 'webgl2' },
      controls: [
        { action: 'Steer Snake', keys: ['WASD', 'Arrows'], touchLabel: 'D-PAD / SWIPE' },
        { action: 'Switch Camera', keys: ['C'], touchLabel: 'CAMERA' },
        { action: 'Pause / Resume', keys: ['Space', 'Esc'], touchLabel: 'PAUSE' },
      title: 'Water Sort Puzzle 3D',
      slug: 'water-sort-3d',
      shortDescription: '120-level 3D borosilicate liquid sorting puzzle with realistic PBR glass and pour physics.',
      description:
        'Sort vibrant layered liquids across transparent 3D glass tubes across 120 solver-verified levels with Babylon.js PBR glass shaders and tilted pouring animations.',
      instructions: 'Click or tap a tube to lift it, then tap a matching or empty tube to pour.',
      thumbnail: '/thumbnails/water-sort-3d.svg',
      bannerImage: '/thumbnails/water-sort-3d.svg',
      engine: GameEngine.babylonjs,
      gameType: GameDimension.dim_3d,
      playerMode: PlayerMode.singleplayer,
      assetLocation: '/games/water-sort-3d',
      launchConfig: { entryModule: '@playgrid/game-water-sort', allowFullscreen: true, supportsWebGPU: true, recommendedBackend: 'webgl2' },
      controls: [
        { action: 'Select / Pour Tube', keys: ['Click', 'Tap'], touchLabel: 'TAP TUBE' },
        { action: 'Undo / Hint', keys: ['Z', 'H'], touchLabel: 'UNDO / HINT' },
        { action: 'Restart / Pause', keys: ['R', 'Esc'], touchLabel: 'PAUSE' },
      ],
      supportedDevices: ['desktop', 'mobile', 'tablet'],
      version: '1.0.0',
      status: GameStatus.published,
      featured: true,
      trending: true,
      rating: 4.9,
      playCount: 1340,
      cats: ['arcade', 'action', '3d-games', 'casual-games'],
      playCount: 1180,
      cats: ['puzzle', 'casual-games', '3d-games', 'arcade'],
    },
  ];

  for (const g of seededGames) {
    const { cats, ...gameData } = g;
    const game = await prisma.game.upsert({
      where: { slug: gameData.slug },
      update: { ...gameData, developerId: dev.id },
      create: { ...gameData, developerId: dev.id },
    });

    for (let i = 0; i < cats.length; i++) {
      const cat = await prisma.category.findUnique({ where: { slug: cats[i] } });
      if (cat) {
        await prisma.gameCategory.upsert({
          where: { gameId_categoryId: { gameId: game.id, categoryId: cat.id } },
          update: { isPrimary: i === 0 },
          create: { gameId: game.id, categoryId: cat.id, isPrimary: i === 0 },
        });
      }
    }
  }

  // Initial verified leaderboard scores
  const apexGame = await prisma.game.findUnique({ where: { slug: 'apex-circuit-3d' } });
  const arenaGame = await prisma.game.findUnique({ where: { slug: 'strike-sector-arena' } });
  if (apexGame && arenaGame) {
    await prisma.score.createMany({
      data: [
        { userId: playerUser.id, gameId: apexGame.id, score: 9450, verified: true, source: 'session' },
        { userId: adminUser.id, gameId: apexGame.id, score: 8820, verified: true, source: 'session' },
        { userId: playerUser.id, gameId: arenaGame.id, score: 2400, verified: true, source: 'colyseus' },
      ],
      skipDuplicates: true,
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
