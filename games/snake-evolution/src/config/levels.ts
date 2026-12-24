import type { GridCell, SnakeDifficulty, SnakeLevelConfig } from '../types.js';

export const TOTAL_SNAKE_LEVELS = 55;

const TIER_TITLES = [
  'Genesis Grid',
  'Circuit Pulse',
  'Kinetic Shift',
  'Apex Gate',
  'Sentinel Matrix',
];

export function buildSymmetricalMazeWalls(gridHalf: number, patternIdx: number): GridCell[] {
  const walls: GridCell[] = [];
  const seen = new Set<string>();

  const addSafe = (x: number, z: number) => {
    // Never place walls on spawn corridor (-3..3, 0) or outer perimeter track (+/- gridHalf)
    if (Math.abs(x) >= gridHalf - 1 || Math.abs(z) >= gridHalf - 1) return;
    if (Math.abs(z) <= 1 && Math.abs(x) <= 4) return;
    if (Math.abs(x) <= 1 && Math.abs(z) <= 2) return;
    const key = `${x},${z}`;
    if (!seen.has(key)) {
      seen.add(key);
      walls.push({ x, z });
    }
  };

  const p = patternIdx % 5;
  if (p === 0) {
    // Four symmetrical L-pillars leaving wide center cross + outer loop open
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bx = sx * 4;
        const bz = sz * 4;
        addSafe(bx, bz);
        addSafe(bx + sx, bz);
        addSafe(bx, bz + sz);
      }
    }
  } else if (p === 1) {
    // Twin vertical chicane ribs
    for (const sx of [-4, 4]) {
      for (let z = -gridHalf + 3; z <= gridHalf - 3; z++) {
        if (Math.abs(z) <= 1) continue;
        addSafe(sx, z);
      }
    }
  } else if (p === 2) {
    // Twin horizontal ribs + corner blocks
    for (const sz of [-4, 4]) {
      for (let x = -gridHalf + 3; x <= gridHalf - 3; x++) {
        if (Math.abs(x) <= 2) continue;
        addSafe(x, sz);
      }
    }
  } else if (p === 3) {
    // Diamond quadrant bunkers
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addSafe(sx * 3, sz * 3);
        addSafe(sx * 4, sz * 3);
        addSafe(sx * 5, sz * 4);
      }
    }
  } else {
    // Slalom pillars
    for (let x = -gridHalf + 3; x <= gridHalf - 3; x += 3) {
      for (let z = -gridHalf + 3; z <= gridHalf - 3; z += 3) {
        addSafe(x, z);
      }
    }
  }

  return walls;
}

const levelCache = new Map<number, SnakeLevelConfig>();

export function getSnakeLevelConfig(levelNumber: number): SnakeLevelConfig {
  const lv = Math.max(1, Math.floor(levelNumber));
  const cached = levelCache.get(lv);
  if (cached) return cached;

  let gridHalf = 9; // 19x19
  let tierLabel: SnakeLevelConfig['tierLabel'] = 'Rookie';
  if (lv <= 5) {
    gridHalf = 9;
    tierLabel = 'Rookie';
  } else if (lv <= 15) {
    gridHalf = lv % 2 === 0 ? 8 : 9;
    tierLabel = 'Challenger';
  } else if (lv <= 30) {
    gridHalf = 8;
    tierLabel = 'Vanguard';
  } else if (lv <= 50) {
    gridHalf = lv % 3 === 0 ? 8 : 9;
    tierLabel = 'Master';
  } else {
    gridHalf = 9;
    tierLabel = 'Apex';
  }

  // Smooth progressive step rate (cells per sec)
  const baseStepRate = Math.min(11.2, 5.2 + (lv - 1) * 0.11);
  const isBossLevel = lv === 15 || lv === 30 || lv === 40 || lv >= 50;
  const targetFood = isBossLevel ? 0 : Math.min(26, 7 + Math.floor(lv * 0.4));

  // Obstacles scale by exact tier ranges specified in requirements
  const movingObstacles: SnakeLevelConfig['movingObstacles'] = [];
  const rotatingObstacles: SnakeLevelConfig['rotatingObstacles'] = [];
  const traps: SnakeLevelConfig['traps'] = [];
  let portals: SnakeLevelConfig['portals'] = null;
  let mazeWalls: GridCell[] = [];

  if (lv >= 6 && lv <= 15) {
    movingObstacles.push({
      axis: 'x',
      fixedCoord: 4,
      minCoord: -5,
      maxCoord: 5,
      speed: 2.2 + (lv - 6) * 0.15,
      phase: 0,
    });
    if (lv >= 10) {
      movingObstacles.push({
        axis: 'x',
        fixedCoord: -4,
        minCoord: -5,
        maxCoord: 5,
        speed: 2.4 + (lv - 10) * 0.15,
        phase: Math.PI,
      });
    }
    if (lv >= 12) {
      traps.push({ x: -3, z: 2, cycleSec: 4.4, phaseOffset: 0 });
      traps.push({ x: 3, z: -2, cycleSec: 4.4, phaseOffset: 2.2 });
    }
  } else if (lv >= 16 && lv <= 30) {
    portals = {
      a: { x: -gridHalf + 2, z: -gridHalf + 2 },
      b: { x: gridHalf - 2, z: gridHalf - 2 },
    };
    rotatingObstacles.push({
      centerX: 0,
      centerZ: 3,
      armLength: 2,
      angularSpeed: 1.05 + (lv - 16) * 0.04,
      angle: 0,
    });
    if (lv >= 22) {
      movingObstacles.push({
        axis: 'z',
        fixedCoord: -4,
        minCoord: -5,
        maxCoord: 5,
        speed: 2.7,
        phase: 0.7,
      });
    }
    traps.push({ x: 4, z: -3, cycleSec: 4.0, phaseOffset: 0.5 });
    traps.push({ x: -4, z: -3, cycleSec: 4.0, phaseOffset: 2.5 });
  } else if (lv >= 31) {
    mazeWalls = buildSymmetricalMazeWalls(gridHalf, lv - 31);
    if (lv % 2 === 0 || lv >= 42) {
      portals = {
        a: { x: -gridHalf + 1, z: gridHalf - 1 },
        b: { x: gridHalf - 1, z: -gridHalf + 1 },
      };
    }
    movingObstacles.push({
      axis: 'x',
      fixedCoord: 2,
      minCoord: -3,
      maxCoord: 3,
      speed: 3.1 + Math.min(1.6, (lv - 31) * 0.07),
      phase: 0,
    });
    if (lv >= 38) {
      rotatingObstacles.push({
        centerX: 0,
        centerZ: -3,
        armLength: 2,
        angularSpeed: 1.35,
        angle: 0.8,
      });
    }
    traps.push({ x: 2, z: -2, cycleSec: 3.8, phaseOffset: 0 });
    traps.push({ x: -2, z: 2, cycleSec: 3.8, phaseOffset: 1.9 });
  }

  const cfg: SnakeLevelConfig = {
    level: lv,
    title: `${TIER_TITLES[Math.min(4, Math.floor((lv - 1) / 10))]} ${lv}`,
    tierLabel,
    gridHalf,
    baseStepRate,
    targetFood,
    mazeWalls,
    portals,
    movingObstacles,
    rotatingObstacles,
    traps,
    allowPowerups: lv >= 3,
    isBossLevel,
    bossHp: isBossLevel ? Math.min(8, 5 + Math.floor(lv / 20)) : 0,
  };
  levelCache.set(lv, cfg);
  return cfg;
}

export function getDifficultyMultiplier(diff: SnakeDifficulty): {
  speedScale: number;
  scoreScale: number;
} {
  if (diff === 'easy') return { speedScale: 0.85, scoreScale: 0.9 };
  if (diff === 'hard') return { speedScale: 1.18, scoreScale: 1.25 };
  return { speedScale: 1.0, scoreScale: 1.0 };
}
