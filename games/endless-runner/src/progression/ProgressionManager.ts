import { ROBOT_SKINS, RUNNER_LEVELS } from '../config/levels.js';
import type {
  LevelProgressRecord,
  RobotSkinId,
  RunEvaluationResult,
  RunStatsInput,
  RunnerAchievement,
  RunnerLevel,
  RunnerMission,
  RunnerProgressState,
} from '../types.js';

const STORAGE_KEY = 'playgrid-stratos-robot-progress-v3';

const ACHIEVEMENT_CATALOG: Record<string, { title: string; description: string }> = {
  'world-1-clear': { title: 'Cyber City Cleared', description: 'Completed all 5 Cyber City missions!' },
  'world-2-clear': { title: 'Factory Dominator', description: 'Conquered the Abyssal Factory!' },
  'world-3-clear': { title: 'Quantum Ace', description: 'Mastered the Quantum Frontier!' },
  'world-4-clear': { title: 'Lava Survivor', description: 'Cleared Lava Core!' },
  'world-5-clear': { title: 'Cryo Specialist', description: 'Beat the Frozen Nexus!' },
  'omega-champion': { title: 'Omega Champion', description: 'Conquered Level 30: The Last Horizon!' },
};

function createDefaultProgress(): RunnerProgressState {
  const levels: Record<number, LevelProgressRecord> = {};
  for (const lvl of RUNNER_LEVELS) {
    levels[lvl.id] = {
      completed: false,
      stars: 0,
      bestScore: 0,
      bestDistance: 0,
      bestCoins: 0,
      completedMissionIds: [],
    };
  }
  return {
    xp: 0,
    playerLevel: 1,
    walletCoins: 0,
    highestUnlockedLevel: 1,
    selectedSkinId: 'classic-blue',
    unlockedSkinIds: ['classic-blue'],
    levels,
    achievements: [],
  };
}

export class ProgressionManager {
  private state: RunnerProgressState = createDefaultProgress();

  public load(): RunnerProgressState {
    if (typeof window === 'undefined') return this.state;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<RunnerProgressState>;
        const def = createDefaultProgress();
        this.state = {
          ...def,
          ...parsed,
          highestUnlockedLevel: Math.max(1, Math.min(30, parsed.highestUnlockedLevel ?? 1)),
          unlockedSkinIds:
            Array.isArray(parsed.unlockedSkinIds) && parsed.unlockedSkinIds.length > 0
              ? parsed.unlockedSkinIds
              : def.unlockedSkinIds,
          levels: { ...def.levels, ...(parsed.levels ?? {}) },
          achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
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

  public getState(): RunnerProgressState {
    return structuredClone(this.state);
  }

  public getTotalStars(): number {
    return Object.values(this.state.levels).reduce((sum, l) => sum + (l.stars ?? 0), 0);
  }

  public getWorldStars(worldId: number): number {
    return RUNNER_LEVELS.filter((l) => l.worldId === worldId).reduce(
      (sum, l) => sum + (this.state.levels[l.id]?.stars ?? 0),
      0
    );
  }

  public getWorldCompletedCount(worldId: number): number {
    return RUNNER_LEVELS.filter(
      (l) => l.worldId === worldId && this.state.levels[l.id]?.completed
    ).length;
  }

  public isLevelUnlocked(levelId: number): boolean {
    if (levelId === 1) return true;
    return levelId <= this.state.highestUnlockedLevel;
  }

  public isWorldUnlocked(worldId: number): boolean {
    if (worldId === 1) return true;
    const firstLevelInWorld = (worldId - 1) * 5 + 1;
    return this.isLevelUnlocked(firstLevelInWorld);
  }

  public canUnlockSkin(skinId: RobotSkinId): { canBuy: boolean; reason?: string } {
    const spec = ROBOT_SKINS.find((s) => s.id === skinId);
    if (!spec) return { canBuy: false, reason: 'Skin not found' };
    if (this.state.unlockedSkinIds.includes(skinId)) return { canBuy: true };
    if (spec.unlockMinLevel && !this.state.levels[spec.unlockMinLevel]?.completed) {
      return { canBuy: false, reason: `Clear Level ${spec.unlockMinLevel}` };
    }
    if (this.state.walletCoins < spec.costCoins) {
      return { canBuy: false, reason: `Need ${spec.costCoins} coins` };
    }
    return { canBuy: true };
  }

  public unlockOrSelectSkin(skinId: RobotSkinId): { ok: boolean; bought: boolean; reason?: string } {
    const spec = ROBOT_SKINS.find((s) => s.id === skinId);
    if (!spec) return { ok: false, bought: false, reason: 'Unknown skin' };

    if (this.state.unlockedSkinIds.includes(skinId)) {
      this.state.selectedSkinId = skinId;
      this.save();
      return { ok: true, bought: false };
    }

    const check = this.canUnlockSkin(skinId);
    if (!check.canBuy) {
      return { ok: false, bought: false, reason: check.reason };
    }

    this.state.walletCoins -= spec.costCoins;
    this.state.unlockedSkinIds.push(skinId);
    this.state.selectedSkinId = skinId;
    this.save();
    return { ok: true, bought: true };
  }

  public evaluateAndRecordRun(input: RunStatsInput): RunEvaluationResult {
    const { level, distance, coins, score, jumpsCleared, slidesCleared } = input;
    const rec = this.state.levels[level.id] ?? {
      completed: false,
      stars: 0,
      bestScore: 0,
      bestDistance: 0,
      bestCoins: 0,
      completedMissionIds: [],
    };

    const previousBestScore = rec.bestScore;
    const isNewRecord = score > previousBestScore;
    const completedTarget = distance >= level.targetDistance;

    let starsEarned = 0;
    if (completedTarget) {
      starsEarned = 1;
      if (score >= level.starThresholds[1]) starsEarned = 2;
      if (score >= level.starThresholds[2]) starsEarned = 3;
    }

    const newlyCompletedMissions: RunnerMission[] = [];
    for (const m of level.missions) {
      if (rec.completedMissionIds.includes(m.id)) continue;
      let hit = false;
      if (m.type === 'distance' && distance >= m.target) hit = true;
      if (m.type === 'coins' && coins >= m.target) hit = true;
      if (m.type === 'jumps' && jumpsCleared >= m.target) hit = true;
      if (m.type === 'slides' && slidesCleared >= m.target) hit = true;
      if (m.type === 'score' && score >= m.target) hit = true;
      if (hit) {
        rec.completedMissionIds.push(m.id);
        newlyCompletedMissions.push(m);
      }
    }

    const firstClearBonus = completedTarget && !rec.completed ? level.rewards.bonusCoins : 0;
    const missionBonus = newlyCompletedMissions.length * 15;
    const bonusCoinsAwarded = firstClearBonus + missionBonus;
    const coinsEarnedTotal = coins + bonusCoinsAwarded;
    const xpAwarded =
      Math.round(distance * 0.1) +
      coins * 2 +
      (completedTarget ? level.rewards.xp : Math.round(level.rewards.xp * 0.2)) +
      newlyCompletedMissions.length * 35;

    rec.completed = rec.completed || completedTarget;
    rec.stars = Math.max(rec.stars, starsEarned);
    rec.bestScore = Math.max(rec.bestScore, score);
    rec.bestDistance = Math.max(rec.bestDistance, Math.round(distance));
    rec.bestCoins = Math.max(rec.bestCoins, coins);
    this.state.levels[level.id] = rec;

    this.state.walletCoins += coinsEarnedTotal;
    this.state.xp += xpAwarded;
    this.state.playerLevel = Math.max(1, 1 + Math.floor(this.state.xp / 400));

    let unlockedNextLevel: RunnerLevel | undefined;
    if (completedTarget && level.id < RUNNER_LEVELS.length) {
      const nextId = level.id + 1;
      if (nextId > this.state.highestUnlockedLevel) {
        this.state.highestUnlockedLevel = nextId;
        unlockedNextLevel = RUNNER_LEVELS.find((l) => l.id === nextId);
      } else {
        unlockedNextLevel = RUNNER_LEVELS.find((l) => l.id === nextId);
      }
    }

    let unlockedAchievement: RunnerAchievement | undefined;
    if (completedTarget && level.rewards.achievementId) {
      const aId = level.rewards.achievementId;
      if (!this.state.achievements.some((a) => a.id === aId)) {
        const meta = ACHIEVEMENT_CATALOG[aId];
        if (meta) {
          unlockedAchievement = {
            id: aId,
            title: meta.title,
            description: meta.description,
            unlockedAt: new Date().toISOString(),
          };
          this.state.achievements.push(unlockedAchievement);
        }
      }
    }

    this.save();

    return {
      completedTarget,
      isNewRecord,
      previousBestScore,
      starsEarned,
      xpAwarded,
      coinsEarnedTotal,
      bonusCoinsAwarded,
      newlyCompletedMissions,
      unlockedNextLevel,
      unlockedAchievement,
    };
  }
}
