import type {
  ActiveBlockState,
  FallingDebrisState,
  MoveAxis,
  PlacementGrade,
  TowerBlockState,
  TowerGameStatus,
  TowerLevelTheme,
  TowerPersistedStats,
  TowerPlacementResult,
  TowerSnapshot,
} from '../types.js';

export const INITIAL_BLOCK_SIZE = 3.2;
export const BLOCK_HEIGHT = 0.48;
export const MIN_SURVIVAL_OVERLAP = 0.05;
export const BLOCKS_PER_LEVEL = 5;
export const GRAVITY_MPS2 = 26.0;
export const DROP_COOLDOWN_SEC = 0.09;

const STORAGE_KEY = 'playgrid-tower-master-stats-v1';

const LEVEL_NAMES = [
  'Courtyard Dawn',
  'Limestone Rise',
  'Terracotta Drift',
  'Copper Horizon',
  'Cloud Canopy',
  'Indigo Spire',
  'Stratosphere Edge',
  'Twilight Crown',
  'Aurora Zenith',
  'Apex Citadel',
];

export function getLevelConfig(level: number): TowerLevelTheme {
  const safeLevel = Math.max(1, Math.floor(level));
  const idx = Math.min(LEVEL_NAMES.length - 1, safeLevel - 1);
  // Smooth progressive ramp: gentle start (3.35), challenging mid-game, high-skill asymptotic top
  const baseSpeed = Math.min(8.4, 3.35 + (safeLevel - 1) * 0.62 - Math.max(0, safeLevel - 5) * 0.14);
  const perfectTolFactor = Math.max(0.042, 0.058 - (safeLevel - 1) * 0.002);
  return {
    level: safeLevel,
    name: LEVEL_NAMES[idx],
    baseSpeed,
    perfectTolFactor,
  };
}

export function loadPersistedStats(): TowerPersistedStats {
  const empty: TowerPersistedStats = {
    bestScore: 0,
    highestLevel: 1,
    highestFloor: 0,
    totalPerfects: 0,
    gamesPlayed: 0,
  };
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<TowerPersistedStats>;
    return {
      bestScore: Number.isFinite(parsed.bestScore) && (parsed.bestScore ?? 0) >= 0 ? Math.floor(parsed.bestScore!) : 0,
      highestLevel: Number.isFinite(parsed.highestLevel) && (parsed.highestLevel ?? 1) >= 1 ? Math.floor(parsed.highestLevel!) : 1,
      highestFloor: Number.isFinite(parsed.highestFloor) && (parsed.highestFloor ?? 0) >= 0 ? Math.floor(parsed.highestFloor!) : 0,
      totalPerfects: Number.isFinite(parsed.totalPerfects) && (parsed.totalPerfects ?? 0) >= 0 ? Math.floor(parsed.totalPerfects!) : 0,
      gamesPlayed: Number.isFinite(parsed.gamesPlayed) && (parsed.gamesPlayed ?? 0) >= 0 ? Math.floor(parsed.gamesPlayed!) : 0,
    };
  } catch {
    return empty;
  }
}

export function savePersistedStats(stats: TowerPersistedStats): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export class TowerSimulation {
  public status: TowerGameStatus = 'start';
  public blocks: TowerBlockState[] = [];
  public debris: FallingDebrisState[] = [];
  public activeBlock: ActiveBlockState | null = null;

  public score = 0;
  public bestScore = 0;
  public highestLevel = 1;
  public totalPerfectsLifetime = 0;
  public gamesPlayed = 0;
  public highestFloorLifetime = 0;

  public level = 1;
  public floor = 0;
  public combo = 0;
  public bestCombo = 0;
  public perfectCount = 0;
  public totalPlacements = 0;
  public lastGrade: PlacementGrade | null = null;
  public lastPoints = 0;
  public isNewBestScore = false;
  public elapsedSec = 0;

  public levelBannerTimer = 0;
  public levelUpBanner: { level: number; name: string } | null = null;

  private nextId = 1;
  private dropCooldown = 0;

  constructor(initialStats?: Partial<TowerPersistedStats>) {
    const loaded = initialStats ? { ...loadPersistedStats(), ...initialStats } : loadPersistedStats();
    this.bestScore = loaded.bestScore;
    this.highestLevel = loaded.highestLevel;
    this.highestFloorLifetime = loaded.highestFloor;
    this.totalPerfectsLifetime = loaded.totalPerfects;
    this.gamesPlayed = loaded.gamesPlayed;
    this.resetToPreview();
  }

  public resetToPreview(): void {
    this.status = 'start';
    this.blocks = [];
    this.debris = [];
    this.activeBlock = null;
    this.score = 0;
    this.level = 1;
    this.floor = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.perfectCount = 0;
    this.totalPlacements = 0;
    this.lastGrade = null;
    this.lastPoints = 0;
    this.isNewBestScore = false;
    this.elapsedSec = 0;
    this.levelBannerTimer = 0;
    this.levelUpBanner = null;
    this.dropCooldown = 0;
    this.nextId = 1;

    // Build attractive showcase foundation + starter floors for start screen preview
    const base = this.makePlacedBlock(0, 0, 0, INITIAL_BLOCK_SIZE, INITIAL_BLOCK_SIZE, 'perfect', false);
    this.blocks.push(base);
  }

  public startNewGame(): void {
    this.resetToPreview();
    this.status = 'playing';
    this.gamesPlayed += 1;
    this.persist();
    this.spawnNextActiveBlock();
  }

  public pause(): boolean {
    if (this.status !== 'playing') return false;
    this.status = 'paused';
    return true;
  }

  public resume(): boolean {
    if (this.status !== 'paused') return false;
    this.status = 'playing';
    return true;
  }

  private makePlacedBlock(
    floor: number,
    x: number,
    z: number,
    w: number,
    d: number,
    grade: PlacementGrade,
    isBonusFloor: boolean
  ): TowerBlockState {
    return {
      id: this.nextId++,
      floor,
      x,
      y: floor * BLOCK_HEIGHT + BLOCK_HEIGHT * 0.5,
      z,
      w,
      h: BLOCK_HEIGHT,
      d,
      colorIndex: floor,
      isPerfect: grade === 'perfect',
      isBonusFloor,
      grade,
    };
  }

  private spawnNextActiveBlock(): void {
    const prev = this.blocks[this.blocks.length - 1];
    const nextFloor = prev.floor + 1;
    const axis: MoveAxis = nextFloor % 2 === 1 ? 'x' : 'z';
    const cfg = getLevelConfig(this.level);

    // Subtle distance variation at higher levels while ensuring block cleanly clears both sides of top block
    const prevAxisSize = axis === 'x' ? prev.w : prev.d;
    const distJitter = this.level >= 3 ? ((nextFloor % 3) - 1) * 0.25 : 0;
    const sweepAmp = Math.max(prevAxisSize * 0.9 + 2.15, 3.85) + distJitter;

    // Bonus double-perfect milestone on every 5th floor starting from Level 2
    const isBonusFloor = nextFloor >= 10 && nextFloor % BLOCKS_PER_LEVEL === 0;
    const anchorCenter = axis === 'x' ? prev.x : prev.z;
    const startSign = nextFloor % 4 < 2 ? -1 : 1;
    const sweepPhase = startSign < 0 ? -Math.PI / 2 : Math.PI / 2;

    // Convert linear cruise speed (u/s) across tower into angular omega for tanh turnaround motion
    // Derivative at center of tanh(2.1 * sin(t))/tanh(2.1) is ~2.16 * amp
    const omega = cfg.baseSpeed / Math.max(1.8, sweepAmp * 1.45);

    const x = axis === 'x' ? anchorCenter + startSign * sweepAmp : prev.x;
    const z = axis === 'z' ? anchorCenter + startSign * sweepAmp : prev.z;

    this.activeBlock = {
      id: this.nextId++,
      floor: nextFloor,
      axis,
      x,
      y: nextFloor * BLOCK_HEIGHT + BLOCK_HEIGHT * 0.5,
      z,
      w: prev.w,
      h: BLOCK_HEIGHT,
      d: prev.d,
      anchorCenter,
      sweepAmp,
      sweepPhase,
      omega,
      colorIndex: nextFloor,
      isBonusFloor,
    };
  }

  private evaluateAxisOffset(phase: number): number {
    // Smooth plateau-cruise curve: uniform predictable transit over tower, eased reversal at edges
    const k = 2.05;
    return Math.tanh(k * Math.sin(phase)) / Math.tanh(k);
  }

  public step(dt: number): void {
    const safeDt = Math.min(0.05, Math.max(0, dt));
    if (safeDt <= 0 || this.status === 'paused') return;

    if (this.dropCooldown > 0) {
      this.dropCooldown = Math.max(0, this.dropCooldown - safeDt);
    }

    if (this.levelBannerTimer > 0) {
      this.levelBannerTimer = Math.max(0, this.levelBannerTimer - safeDt);
      if (this.levelBannerTimer === 0) this.levelUpBanner = null;
    }

    // Update tumbling debris physics whenever playing or gameover (frozen when paused)
    if (this.status === 'playing' || this.status === 'gameover') {
      for (let i = this.debris.length - 1; i >= 0; i--) {
        const piece = this.debris[i];
        piece.age += safeDt;
        piece.vy -= GRAVITY_MPS2 * safeDt;
        piece.x += piece.vx * safeDt;
        piece.y += piece.vy * safeDt;
        piece.z += piece.vz * safeDt;
        piece.rx += piece.vrx * safeDt;
        piece.rz += piece.vrz * safeDt;
        if (piece.age >= piece.maxAge || piece.y < this.blocks[this.blocks.length - 1].y - 34) {
          this.debris.splice(i, 1);
        }
      }
    }

    if (this.status !== 'playing' || !this.activeBlock) return;

    this.elapsedSec += safeDt;
    const active = this.activeBlock;

    // Gentle speed modulation at level 4+ so movement stays engaging without jitter
    const mod = this.level >= 4 ? 1 + 0.08 * Math.sin(this.elapsedSec * 1.85 + active.floor) : 1;
    active.sweepPhase += active.omega * mod * safeDt;
    const offset = active.sweepAmp * this.evaluateAxisOffset(active.sweepPhase);

    if (active.axis === 'x') {
      active.x = active.anchorCenter + offset;
    } else {
      active.z = active.anchorCenter + offset;
    }
  }

  public dropActiveBlock(): TowerPlacementResult | null {
    if (this.status !== 'playing' || !this.activeBlock || this.dropCooldown > 0) {
      return null;
    }

    this.dropCooldown = DROP_COOLDOWN_SEC;
    const active = this.activeBlock;
    const prev = this.blocks[this.blocks.length - 1];
    const cfg = getLevelConfig(this.level);

    const isX = active.axis === 'x';
    const curCenter = isX ? active.x : active.z;
    const prevCenter = isX ? prev.x : prev.z;
    const curSize = isX ? active.w : active.d;
    const prevSize = isX ? prev.w : prev.d;

    const delta = curCenter - prevCenter;
    const absDelta = Math.abs(delta);

    const prevMin = prevCenter - prevSize * 0.5;
    const prevMax = prevCenter + prevSize * 0.5;
    const curMin = curCenter - curSize * 0.5;
    const curMax = curCenter + curSize * 0.5;
    const overlapMin = Math.max(prevMin, curMin);
    const overlapMax = Math.min(prevMax, curMax);
    const overlapSize = overlapMax - overlapMin;

    // Complete miss -> whole block tips off and game ends
    if (overlapSize <= MIN_SURVIVAL_OVERLAP) {
      const sign = delta >= 0 ? 1 : -1;
      const fallen: FallingDebrisState = {
        id: this.nextId++,
        x: active.x,
        y: active.y,
        z: active.z,
        w: active.w,
        h: active.h,
        d: active.d,
        vx: isX ? sign * 2.1 : 0,
        vy: -0.8,
        vz: !isX ? sign * 2.1 : 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: !isX ? sign * 3.1 : 0,
        vrz: isX ? -sign * 3.1 : 0,
        colorIndex: active.colorIndex,
        age: 0,
        maxAge: 3.0,
      };
      this.debris.push(fallen);
      this.activeBlock = null;
      this.status = 'gameover';
      this.combo = 0;
      this.lastGrade = 'miss';
      this.lastPoints = 0;
      this.persist();

      return {
        floor: active.floor,
        grade: 'miss',
        pointsAwarded: 0,
        combo: 0,
        expandedWidth: false,
        levelUpTo: null,
        placedBlock: null,
        debris: fallen,
        deltaOffset: delta,
      };
    }

    // Check Perfect Alignment
    const perfectTol = Math.max(
      0.068,
      Math.min(this.level === 1 ? 0.145 : 0.13, prevSize * cfg.perfectTolFactor)
    );

    let grade: PlacementGrade;
    let newCenter = (overlapMin + overlapMax) * 0.5;
    let newSize = overlapSize;
    let expandedWidth = false;
    let debris: FallingDebrisState | null = null;

    if (absDelta <= perfectTol) {
      grade = 'perfect';
      newCenter = prevCenter;
      newSize = curSize;
      this.combo += 1;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.perfectCount += 1;
      this.totalPerfectsLifetime += 1;
    } else {
      this.combo = 0;
      const ratio = overlapSize / curSize;
      if (ratio >= 0.72 || absDelta <= 0.36) {
        grade = 'good';
      } else if (ratio < 0.42) {
        grade = 'close';
      } else {
        grade = 'normal';
      }

      // Compute cut overhang geometry cleanly
      const cutSize = Math.max(0.02, curSize - overlapSize);
      const sign = delta > 0 ? 1 : -1;
      const cutCenter = sign > 0 ? overlapMax + cutSize * 0.5 : overlapMin - cutSize * 0.5;

      debris = {
        id: this.nextId++,
        x: isX ? cutCenter : active.x,
        y: active.y,
        z: !isX ? cutCenter : active.z,
        w: isX ? cutSize : active.w,
        h: active.h,
        d: !isX ? cutSize : active.d,
        vx: isX ? sign * (1.35 + Math.min(1.6, cutSize * 0.6)) : 0,
        vy: 0.45,
        vz: !isX ? sign * (1.35 + Math.min(1.6, cutSize * 0.6)) : 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: !isX ? sign * (2.6 + (1 / Math.max(0.35, cutSize)) * 0.55) : 0,
        vrz: isX ? -sign * (2.6 + (1 / Math.max(0.35, cutSize)) * 0.55) : 0,
        colorIndex: active.colorIndex,
        age: 0,
        maxAge: 2.6,
      };
      this.debris.push(debris);
    }

    const placedX = isX ? newCenter : active.x;
    const placedZ = !isX ? newCenter : active.z;
    let placedW = isX ? newSize : active.w;
    let placedD = !isX ? newSize : active.d;

    // Reward 5+ consecutive perfect placements by recovering narrowed footprint dimensions
    if (grade === 'perfect' && this.combo >= 5) {
      if (placedW < INITIAL_BLOCK_SIZE) {
        placedW = Math.min(INITIAL_BLOCK_SIZE, placedW + 0.12);
        expandedWidth = true;
      }
      if (placedD < INITIAL_BLOCK_SIZE) {
        placedD = Math.min(INITIAL_BLOCK_SIZE, placedD + 0.12);
        expandedWidth = true;
      }
    }

    const placedBlock = this.makePlacedBlock(
      active.floor,
      placedX,
      placedZ,
      placedW,
      placedD,
      grade,
      active.isBonusFloor
    );
    this.blocks.push(placedBlock);

    this.floor = placedBlock.floor;
    this.totalPlacements += 1;

    // Scoring: Normal +10, Close +15, Good +20, Perfect +50 + Combo Bonus (x2 on Bonus Floors)
    let pointsAwarded =
      grade === 'perfect'
        ? 50 + Math.min(150, (this.combo - 1) * 15)
        : grade === 'good'
          ? 20
          : grade === 'close'
            ? 15
            : 10;

    if (active.isBonusFloor && grade === 'perfect') {
      pointsAwarded *= 2;
    }

    this.score += pointsAwarded;
    this.lastGrade = grade;
    this.lastPoints = pointsAwarded;

    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.isNewBestScore = true;
    }

    const nextLevel = Math.floor(this.floor / BLOCKS_PER_LEVEL) + 1;
    let levelUpTo: number | null = null;
    if (nextLevel > this.level) {
      this.level = nextLevel;
      levelUpTo = nextLevel;
      const nextCfg = getLevelConfig(nextLevel);
      this.levelUpBanner = { level: nextCfg.level, name: nextCfg.name };
      this.levelBannerTimer = 2.1;
    }

    this.highestLevel = Math.max(this.highestLevel, this.level);
    this.highestFloorLifetime = Math.max(this.highestFloorLifetime, this.floor);
    this.persist();
    this.spawnNextActiveBlock();

    return {
      floor: placedBlock.floor,
      grade,
      pointsAwarded,
      combo: this.combo,
      expandedWidth,
      levelUpTo,
      placedBlock,
      debris,
      deltaOffset: delta,
    };
  }

  private persist(): void {
    savePersistedStats({
      bestScore: this.bestScore,
      highestLevel: this.highestLevel,
      highestFloor: this.highestFloorLifetime,
      totalPerfects: this.totalPerfectsLifetime,
      gamesPlayed: this.gamesPlayed,
    });
  }

  public getSnapshot(): TowerSnapshot {
    const top = this.blocks[this.blocks.length - 1];
    const cfg = getLevelConfig(this.level);
    const areaPct = Math.round(((top.w * top.d) / (INITIAL_BLOCK_SIZE * INITIAL_BLOCK_SIZE)) * 100);
    const accuracyPct =
      this.totalPlacements > 0 ? Math.round((this.perfectCount / this.totalPlacements) * 100) : 100;

    return {
      status: this.status,
      score: this.score,
      bestScore: this.bestScore,
      level: this.level,
      levelName: cfg.name,
      floor: this.floor,
      highestLevel: this.highestLevel,
      combo: this.combo,
      bestCombo: this.bestCombo,
      perfectCount: this.perfectCount,
      totalPlacements: this.totalPlacements,
      accuracyPct,
      lastGrade: this.lastGrade,
      lastPoints: this.lastPoints,
      isNewBestScore: this.isNewBestScore,
      isBonusFloor: Boolean(this.activeBlock?.isBonusFloor),
      levelUpBanner: this.levelBannerTimer > 0 ? this.levelUpBanner : null,
      blockWidthPct: Math.max(1, areaPct),
      activeBlock: this.activeBlock ? { ...this.activeBlock } : null,
      topBlock: { ...top },
    };
  }
}
