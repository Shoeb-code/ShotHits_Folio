import { CAR_MODELS, CAR_SKINS, RACE_LEVELS } from '../levels/levelConfig.js';
import type {
  AchievementRecord,
  CarModelId,
  GameModeId,
  PlayerProgressState,
  RaceLevel,
  UpgradeState,
} from '../types.js';

const STORAGE_KEY = 'playgrid-apex-circuit-progress-v2';

const ACHIEVEMENT_CATALOG: Record<string, { title: string; description: string }> = {
  'first-checkered-flag': {
    title: 'First Checkered Flag',
    description: 'Win Stage 01 Rookie Circuit.',
  },
  'speed-demon': {
    title: 'Sunset Velocity',
    description: 'Win Stage 02 Speed Challenge.',
  },
  'drift-master': {
    title: 'Apex Drifter',
    description: 'Hit the drift objective in Stage 03 Drift Arena.',
  },
  'night-owl': {
    title: 'Night Circuit Specialist',
    description: 'Finish Stage 04 Night Rush cleanly.',
  },
  'apex-champion': {
    title: 'Apex Circuit Champion',
    description: 'Win 1st place in Stage 05 Pro Circuit.',
  },
};

export interface RaceCompletionInput {
  level: RaceLevel;
  mode: GameModeId;
  elapsedMs: number;
  bestLapMs?: number;
  driftScore: number;
  collisions: number;
  position: number;
}

export interface RaceCompletionSummary {
  won: boolean;
  failureReason?: string;
  starsEarned: number;
  xpAwarded: number;
  totalScore: number;
  isNewBestTime: boolean;
  unlockedNextLevelId?: string;
  unlockedNextLevelName?: string;
  unlockedCarName?: string;
  unlockedSkinName?: string;
  unlockedAchievement?: AchievementRecord;
}

function createInitialState(): PlayerProgressState {
  return {
    xp: 0,
    playerLevel: 1,
    selectedCarId: 'street-racer',
    unlockedCarIds: ['street-racer'],
    selectedSkinId: 'electric-cyan',
    unlockedSkinIds: ['electric-cyan'],
    upgrades: { engine: 0, handling: 0, brakes: 0 },
    levels: {},
    achievements: [],
  };
}

export class ProgressionManager {
  private state: PlayerProgressState;

  constructor(initial?: Partial<PlayerProgressState>) {
    this.state = {
      ...createInitialState(),
      ...initial,
    };
  }

  public load(): PlayerProgressState {
    if (typeof window === 'undefined') return this.state;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PlayerProgressState>;
        this.state = {
          ...createInitialState(),
          ...parsed,
          upgrades: { ...createInitialState().upgrades, ...parsed.upgrades },
          levels: parsed.levels ?? {},
          achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
          unlockedCarIds:
            Array.isArray(parsed.unlockedCarIds) && parsed.unlockedCarIds.length > 0
              ? parsed.unlockedCarIds
              : ['street-racer'],
          unlockedSkinIds:
            Array.isArray(parsed.unlockedSkinIds) && parsed.unlockedSkinIds.length > 0
              ? parsed.unlockedSkinIds
              : ['electric-cyan'],
        };
      }
    } catch {
      // Ignore storage read errors
    }
    return this.state;
  }

  public save(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota errors
    }
  }

  public getState(): PlayerProgressState {
    return this.state;
  }

  public isLevelUnlocked(levelId: string): boolean {
    const level = RACE_LEVELS.find((l) => l.id === levelId);
    if (!level) return false;
    if (!level.unlockRequirement) return true;
    return Boolean(this.state.levels[level.unlockRequirement]?.completed);
  }

  public getMaxUpgradeTier(): number {
    if (this.state.playerLevel >= 5) return 3;
    if (this.state.playerLevel >= 3) return 2;
    if (this.state.playerLevel >= 2) return 1;
    return 0;
  }

  public setSelectedCar(carId: CarModelId): boolean {
    if (!this.state.unlockedCarIds.includes(carId)) return false;
    this.state.selectedCarId = carId;
    this.save();
    return true;
  }

  public setSelectedSkin(skinId: string): boolean {
    if (!this.state.unlockedSkinIds.includes(skinId)) return false;
    this.state.selectedSkinId = skinId;
    this.save();
    return true;
  }

  public setUpgradeLevel(category: keyof UpgradeState, tier: number): boolean {
    const maxTier = this.getMaxUpgradeTier();
    if (tier < 0 || tier > maxTier) return false;
    this.state.upgrades[category] = tier;
    this.save();
    return true;
  }

  public evaluateAndRecordRace(input: RaceCompletionInput): RaceCompletionSummary {
    const { level, mode, elapsedMs, driftScore, collisions, position } = input;

    // Validate win conditions
    let won = true;
    let failureReason: string | undefined;

    if (mode === 'career' || mode === 'drift') {
      if (level.requiredPosition && position > level.requiredPosition) {
        won = false;
        failureReason = `Finished #${position} — Top ${level.requiredPosition} finish required to advance.`;
      } else if (level.requiredDriftScore && driftScore < level.requiredDriftScore) {
        won = false;
        failureReason = `Drift score ${driftScore.toLocaleString()} — Need ${level.requiredDriftScore.toLocaleString()} pts to advance.`;
      } else if (level.maxCollisions !== undefined && collisions > level.maxCollisions) {
        won = false;
        failureReason = `${collisions} barrier impacts — Stay at or below ${level.maxCollisions} impacts.`;
      }
    }

    const totalScore = Math.max(
      won ? 600 : 150,
      Math.round(
        (won ? 1400 : 200) +
          Math.max(0, (level.targetTimeMs * 1.4 - elapsedMs) / 35) +
          driftScore * 0.8 +
          Math.max(0, (5 - position) * 350) -
          collisions * 70
      )
    );

    if (!won) {
      // Loss: Do NOT mark completed, do NOT unlock next level!
      return {
        won: false,
        failureReason,
        starsEarned: 0,
        xpAwarded: 0,
        totalScore,
        isNewBestTime: false,
      };
    }

    // Calculate 1..3 stars on victory
    let stars = 1;
    const beatTargetTime = elapsedMs <= level.targetTimeMs;
    const beatProTime = elapsedMs <= level.proTimeMs;
    const proDriftTarget = level.requiredDriftScore ? level.requiredDriftScore * 1.55 : 0;

    if (beatTargetTime) {
      stars = 2;
    }
    if (
      stars >= 2 &&
      beatProTime &&
      (!level.requiredDriftScore || driftScore >= proDriftTarget) &&
      (level.order !== 5 || position === 1)
    ) {
      stars = 3;
    }

    const prevRecord = this.state.levels[level.id];
    const isNewBestTime = !prevRecord?.bestTimeMs || elapsedMs < prevRecord.bestTimeMs;
    const wasAlreadyCompleted = Boolean(prevRecord?.completed);

    this.state.levels[level.id] = {
      completed: true,
      stars: Math.max(prevRecord?.stars ?? 0, stars),
      bestTimeMs: isNewBestTime ? elapsedMs : prevRecord?.bestTimeMs,
      bestDriftScore: Math.max(prevRecord?.bestDriftScore ?? 0, driftScore),
      bestScore: Math.max(prevRecord?.bestScore ?? 0, totalScore),
    };

    const modeScale = mode === 'career' ? 1.0 : 0.8;
    const xpAwarded = Math.round(
      (wasAlreadyCompleted ? level.rewards.xp * 0.5 : level.rewards.xp) *
        modeScale *
        (0.8 + stars * 0.2)
    );
    this.state.xp += xpAwarded;
    this.state.playerLevel = 1 + Math.floor(this.state.xp / 250);

    // Unlock car models earned by level reward or XP milestone
    let unlockedCarName: string | undefined;
    if (level.rewards.unlocksCarId && !this.state.unlockedCarIds.includes(level.rewards.unlocksCarId)) {
      this.state.unlockedCarIds.push(level.rewards.unlocksCarId);
      unlockedCarName = CAR_MODELS.find((c) => c.id === level.rewards.unlocksCarId)?.name;
    }
    for (const car of CAR_MODELS) {
      if (this.state.xp >= car.unlockXp && !this.state.unlockedCarIds.includes(car.id)) {
        this.state.unlockedCarIds.push(car.id);
        unlockedCarName = unlockedCarName ?? car.name;
      }
    }

    // Unlock skins earned
    let unlockedSkinName: string | undefined;
    if (
      level.rewards.unlocksSkinId &&
      !this.state.unlockedSkinIds.includes(level.rewards.unlocksSkinId)
    ) {
      this.state.unlockedSkinIds.push(level.rewards.unlocksSkinId);
      unlockedSkinName = CAR_SKINS.find((s) => s.id === level.rewards.unlocksSkinId)?.name;
    }
    for (const skin of CAR_SKINS) {
      if (this.state.xp >= skin.unlockXp && !this.state.unlockedSkinIds.includes(skin.id)) {
        this.state.unlockedSkinIds.push(skin.id);
        unlockedSkinName = unlockedSkinName ?? skin.name;
      }
    }

    // Unlock achievement
    let unlockedAchievement: AchievementRecord | undefined;
    if (
      level.rewards.achievementId &&
      !this.state.achievements.some((a) => a.id === level.rewards.achievementId)
    ) {
      const meta = ACHIEVEMENT_CATALOG[level.rewards.achievementId];
      if (meta) {
        unlockedAchievement = {
          id: level.rewards.achievementId,
          title: meta.title,
          description: meta.description,
          unlockedAt: new Date().toISOString(),
        };
        this.state.achievements.push(unlockedAchievement);
      }
    }

    // Unlock next career stage
    const nextLevel = RACE_LEVELS.find((l) => l.unlockRequirement === level.id);
    this.save();

    return {
      won: true,
      starsEarned: stars,
      xpAwarded,
      totalScore,
      isNewBestTime,
      unlockedNextLevelId: nextLevel?.id,
      unlockedNextLevelName: nextLevel?.name,
      unlockedCarName,
      unlockedSkinName,
      unlockedAchievement,
    };
  }
}
