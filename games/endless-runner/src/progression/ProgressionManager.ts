import { RUNNER_SKINS, RUNNER_WORLDS } from '../config/worlds.js';
import type {
  RunEvaluationResult,
  RunStatsInput,
  RunnerAchievement,
  RunnerProgressState,
  RunnerSkinId,
  WorldDefinition,
  WorldId,
  WorldMission,
} from '../types.js';

const STORAGE_KEY = 'playgrid-stratos-runner-progress-v2';

const ACHIEVEMENT_CATALOG: Record<string, { title: string; description: string }> = {
  'sky-rookie': { title: 'Sky City Sprinter', description: 'Complete Sky City target distance!' },
  'sugar-rush': { title: 'Candy Valley Star', description: 'Conquer Candy Valley!' },
  'canopy-sprinter': { title: 'Jungle Pathfinder', description: 'Master the Jungle Adventure bridge!' },
  'magma-runner': { title: 'Lava Dasher', description: 'Survive Lava Rush!' },
  'cloud-champion': { title: 'Cloud Kingdom Hero', description: 'Rule the Cloud Kingdom!' },
};

function createDefaultProgress(): RunnerProgressState {
  const worlds = {} as RunnerProgressState['worlds'];
  for (const w of RUNNER_WORLDS) {
    worlds[w.id] = {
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
    selectedSkinId: 'sky-runner',
    unlockedSkinIds: ['sky-runner'],
    worlds,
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
          unlockedSkinIds: Array.isArray(parsed.unlockedSkinIds) && parsed.unlockedSkinIds.length > 0
            ? parsed.unlockedSkinIds
            : def.unlockedSkinIds,
          worlds: { ...def.worlds, ...(parsed.worlds ?? {}) },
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
      // Ignore storage quota issues
    }
  }

  public getState(): RunnerProgressState {
    return structuredClone(this.state);
  }

  public getTotalStars(): number {
    return Object.values(this.state.worlds).reduce((sum, w) => sum + (w.stars ?? 0), 0);
  }

  public isWorldUnlocked(worldId: WorldId): boolean {
    const def = RUNNER_WORLDS.find((w) => w.id === worldId);
    if (!def) return false;
    if (def.order === 1) return true;
    const prevDone = def.unlockPreviousWorldId
      ? Boolean(this.state.worlds[def.unlockPreviousWorldId]?.completed)
      : true;
    return prevDone && this.getTotalStars() >= def.unlockStarsRequired;
  }

  public unlockOrSelectSkin(skinId: RunnerSkinId): { ok: boolean; bought: boolean } {
    const spec = RUNNER_SKINS.find((s) => s.id === skinId);
    if (!spec) return { ok: false, bought: false };
    if (this.state.unlockedSkinIds.includes(skinId)) {
      this.state.selectedSkinId = skinId;
      this.save();
      return { ok: true, bought: false };
    }
    if (this.state.walletCoins >= spec.costCoins) {
      this.state.walletCoins -= spec.costCoins;
      this.state.unlockedSkinIds.push(skinId);
      this.state.selectedSkinId = skinId;
      this.save();
      return { ok: true, bought: true };
    }
    return { ok: false, bought: false };
  }

  public evaluateAndRecordRun(input: RunStatsInput): RunEvaluationResult {
    const { world, distance, coins, score, jumpsCleared, slidesCleared } = input;
    const rec = this.state.worlds[world.id] ?? {
      completed: false,
      stars: 0,
      bestScore: 0,
      bestDistance: 0,
      bestCoins: 0,
      completedMissionIds: [],
    };

    const previousBestScore = rec.bestScore;
    const isNewRecord = score > previousBestScore;
    const completedTarget = distance >= world.targetDistance || score >= world.starThresholds[0];

    let starsEarned = 0;
    if (completedTarget) {
      starsEarned = 1;
      if (score >= world.starThresholds[1]) starsEarned = 2;
      if (score >= world.starThresholds[2]) starsEarned = 3;
    }

    const newlyCompletedMissions: WorldMission[] = [];
    for (const m of world.missions) {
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

    const wasWorldUnlocked = new Set<WorldId>(
      RUNNER_WORLDS.filter((w) => this.isWorldUnlocked(w.id)).map((w) => w.id)
    );

    const firstClearBonus = completedTarget && !rec.completed ? world.rewards.bonusCoins : 0;
    const missionBonus = newlyCompletedMissions.length * 20;
    const bonusCoinsAwarded = firstClearBonus + missionBonus;
    const coinsEarnedTotal = coins + bonusCoinsAwarded;
    const xpAwarded =
      Math.round(distance * 0.12) +
      coins * 2 +
      (completedTarget ? world.rewards.xp : Math.round(world.rewards.xp * 0.25)) +
      newlyCompletedMissions.length * 40;

    rec.completed = rec.completed || completedTarget;
    rec.stars = Math.max(rec.stars, starsEarned);
    rec.bestScore = Math.max(rec.bestScore, score);
    rec.bestDistance = Math.max(rec.bestDistance, Math.round(distance));
    rec.bestCoins = Math.max(rec.bestCoins, coins);
    this.state.worlds[world.id] = rec;

    this.state.walletCoins += coinsEarnedTotal;
    this.state.xp += xpAwarded;
    this.state.playerLevel = Math.max(1, 1 + Math.floor(this.state.xp / 350));

    let unlockedWorld: WorldDefinition | undefined;
    for (const w of RUNNER_WORLDS) {
      if (!wasWorldUnlocked.has(w.id) && this.isWorldUnlocked(w.id)) {
        unlockedWorld = w;
        break;
      }
    }

    let unlockedAchievement: RunnerAchievement | undefined;
    if (completedTarget && world.rewards.achievementId) {
      const aId = world.rewards.achievementId;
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
      unlockedWorld,
      unlockedAchievement,
    };
  }
}
