import { BALANCE_LEVELS } from '../config/levels.js';
import type {
  BalanceLevelDefinition,
  BalanceProgressState,
  LevelCompletionResult,
  LevelProgressRecord,
} from '../types.js';

const STORAGE_KEY = 'playgrid-robot-balance-v1';

function createDefaultProgress(): BalanceProgressState {
  const levels: Record<number, LevelProgressRecord> = {};
  for (const lvl of BALANCE_LEVELS) {
    levels[lvl.id] = {
      completed: false,
      stars: 0,
      bestTimeSec: null,
      bestStabilityPct: 0,
      bestCrystals: 0,
    };
  }
  return {
    xp: 0,
    playerLevel: 1,
    walletCoins: 0,
    highestUnlockedLevel: 1,
    tutorialSeen: false,
    levels,
  };
}

export class ProgressManager {
  private state: BalanceProgressState = createDefaultProgress();

  public load(): BalanceProgressState {
    if (typeof window === 'undefined') return this.state;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<BalanceProgressState>;
        const def = createDefaultProgress();
        this.state = {
          ...def,
          ...parsed,
          highestUnlockedLevel: Math.max(1, Math.min(30, parsed.highestUnlockedLevel ?? 1)),
          levels: { ...def.levels, ...(parsed.levels ?? {}) },
        };
      }
    } catch {
      this.state = createDefaultProgress();
    }
    return this.getState();
  }

  public save(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage errors
    }
  }

  public getState(): BalanceProgressState {
    return structuredClone(this.state);
  }

  public markTutorialSeen(): void {
    this.state.tutorialSeen = true;
    this.save();
  }

  public isLevelUnlocked(levelId: number): boolean {
    return levelId === 1 || levelId <= this.state.highestUnlockedLevel;
  }

  public isWorldUnlocked(worldId: number): boolean {
    const firstLevel = (worldId - 1) * 5 + 1;
    return this.isLevelUnlocked(firstLevel);
  }

  public getWorldStars(worldId: number): number {
    return BALANCE_LEVELS.filter((l) => l.worldId === worldId).reduce(
      (sum, l) => sum + (this.state.levels[l.id]?.stars ?? 0),
      0
    );
  }

  public getWorldCompletedCount(worldId: number): number {
    return BALANCE_LEVELS.filter(
      (l) => l.worldId === worldId && this.state.levels[l.id]?.completed
    ).length;
  }

  public getTotalStars(): number {
    return Object.values(this.state.levels).reduce((sum, r) => sum + (r.stars ?? 0), 0);
  }

  public recordLevelCompletion(params: {
    level: BalanceLevelDefinition;
    elapsedSec: number;
    avgStabilityPct: number;
    falls: number;
    crystalsCollected: number;
    totalCrystals: number;
  }): LevelCompletionResult {
    const { level, elapsedSec, avgStabilityPct, falls, crystalsCollected, totalCrystals } = params;

    // 1-3 Stars based on actual falls, time, and stability
    let starsEarned = 1;
    if (falls <= 1 && elapsedSec <= level.parTimeSec * 1.35) starsEarned = 2;
    if (
      falls === 0 &&
      avgStabilityPct >= 72 &&
      elapsedSec <= level.parTimeSec * 1.15 &&
      (totalCrystals === 0 || crystalsCollected >= Math.ceil(totalCrystals * 0.6))
    ) {
      starsEarned = 3;
    }

    const stabilityScore = Math.round(
      avgStabilityPct * 12 + crystalsCollected * 60 + Math.max(0, 300 - falls * 90)
    );

    const rec = this.state.levels[level.id] ?? {
      completed: false,
      stars: 0,
      bestTimeSec: null,
      bestStabilityPct: 0,
      bestCrystals: 0,
    };

    const isNewBestTime = rec.bestTimeSec === null || elapsedSec < rec.bestTimeSec;
    rec.completed = true;
    rec.stars = Math.max(rec.stars, starsEarned);
    rec.bestTimeSec = rec.bestTimeSec === null ? elapsedSec : Math.min(rec.bestTimeSec, elapsedSec);
    rec.bestStabilityPct = Math.max(rec.bestStabilityPct, Math.round(avgStabilityPct));
    rec.bestCrystals = Math.max(rec.bestCrystals, crystalsCollected);
    this.state.levels[level.id] = rec;

    const xpAwarded = level.rewards.xp + starsEarned * 25 + crystalsCollected * 10;
    const coinsAwarded = level.rewards.coins + crystalsCollected * 5;
    this.state.xp += xpAwarded;
    this.state.walletCoins += coinsAwarded;
    this.state.playerLevel = Math.max(1, 1 + Math.floor(this.state.xp / 350));

    let unlockedNextLevel: BalanceLevelDefinition | undefined;
    if (level.id < BALANCE_LEVELS.length) {
      const nextId = level.id + 1;
      if (nextId > this.state.highestUnlockedLevel) {
        this.state.highestUnlockedLevel = nextId;
      }
      unlockedNextLevel = BALANCE_LEVELS.find((l) => l.id === nextId);
    }

    this.save();

    return {
      starsEarned,
      xpAwarded,
      coinsAwarded,
      stabilityScore,
      isNewBestTime,
      unlockedNextLevel,
    };
  }
}
