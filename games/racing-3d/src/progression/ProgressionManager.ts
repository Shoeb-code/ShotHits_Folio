import { CAR_SKINS, RACE_LEVELS } from '../levels/levelConfig.js';
import type {
  AchievementRecord,
  GameModeId,
  PlayerProgressState,
  RaceLevel,
  UpgradeState,
} from '../types.js';

const STORAGE_KEY = 'playgrid-apex-circuit-progress-v1';

const ACHIEVEMENT_CATALOG: Record<string, { title: string; description: string }> = {
  'first-checkered-flag': {
    title: 'First Checkered Flag',
    description: 'Complete Rookie Circuit for the first time.',
  },
  'speed-demon': {
    title: 'Sunset Velocity',
    description: 'Conquer the Speed Challenge circuit.',
  },
  'drift-master': {
    title: 'Apex Drifter',
    description: 'Score over 2,200 drift points in Drift Arena.',
  },
  'night-owl': {
    title: 'Night Circuit Specialist',
    description: 'Complete Night Rush cleanly.',
  },
  'apex-champion': {
    title: 'Apex Circuit Champion',
    description: 'Conquer Pro Circuit in the alpine mountains.',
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
  starsEarned: number;
  xpAwarded: number;
  totalScore: number;
  isNewBestTime: boolean;
  unlockedNextLevelName?: string;
  unlockedSkinName?: string;
  unlockedAchievement?: AchievementRecord;
}

function createInitialState(): PlayerProgressState {
  return {
    xp: 0,
    playerLevel: 1,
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
          unlockedSkinIds: Array.isArray(parsed.unlockedSkinIds) && parsed.unlockedSkinIds.length > 0
            ? parsed.unlockedSkinIds
            : ['electric-cyan'],
        };
      }
    } catch {
      // Ignore corrupt storage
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

    // Calculate Stars (1..3) strictly from configured objectives
    let stars = 1;
    const beatTargetTime = elapsedMs <= level.targetTimeMs;
    const beatProTime = elapsedMs <= level.proTimeMs;
    const metDrift = !level.requiredDriftScore || driftScore >= level.requiredDriftScore;
    const metClean = level.maxCollisions === undefined || collisions <= level.maxCollisions;
    const metPos = !level.requiredPosition || position <= level.requiredPosition;

    if (beatTargetTime && metDrift && metClean && metPos) {
      stars = 2;
    }
    const proDriftTarget = level.requiredDriftScore ? level.requiredDriftScore * 1.6 : 0;
    if (
      stars >= 2 &&
      beatProTime &&
      (!level.requiredDriftScore || driftScore >= proDriftTarget) &&
      (level.order !== 5 || position === 1)
    ) {
      stars = 3;
    }

    const totalScore = Math.max(
      500,
      Math.round(
        stars * 1200 +
          Math.max(0, (level.targetTimeMs * 1.5 - elapsedMs) / 25) +
          driftScore * 0.8 +
          Math.max(0, (4 - position) * 350) -
          collisions * 75
      )
    );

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

    const modeScale = mode === 'career' ? 1.0 : 0.75;
    const xpAwarded = Math.round(
      (wasAlreadyCompleted ? level.rewards.xp * 0.45 : level.rewards.xp) *
        modeScale *
        (0.75 + stars * 0.25)
    );
    this.state.xp += xpAwarded;
    this.state.playerLevel = 1 + Math.floor(this.state.xp / 250);

    // Unlock skins earned by XP or level reward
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

    // Unlock level achievement if new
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

    // Determine if next career level unlocked
    let unlockedNextLevelName: string | undefined;
    if (!wasAlreadyCompleted) {
      const nextLevel = RACE_LEVELS.find((l) => l.unlockRequirement === level.id);
      if (nextLevel) unlockedNextLevelName = nextLevel.name;
    }

    this.save();

    return {
      starsEarned: stars,
      xpAwarded,
      totalScore,
      isNewBestTime,
      unlockedNextLevelName,
      unlockedSkinName,
      unlockedAchievement,
    };
  }
}
