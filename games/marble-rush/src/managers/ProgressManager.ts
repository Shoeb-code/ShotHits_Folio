import { MARBLE_LEVELS } from '../config/levels.js';
import { MARBLE_SKINS } from '../config/skins.js';
import type {
  MarbleLevelConfig,
  MarbleProgressState,
  MarbleRunResult,
  MarbleSettings,
  MarbleSkinId,
  MarbleWorldTheme,
} from '../types.js';

const STORAGE_PROGRESS = 'playgrid-marble-rush-progress-v1';
const STORAGE_SETTINGS = 'playgrid-marble-rush-settings-v1';

export function createDefaultProgress(): MarbleProgressState {
  return {
    unlockedLevelId: 1,
    xp: 0,
    gems: 0,
    unlockedSkins: ['electric_blue'],
    selectedSkin: 'electric_blue',
    levels: {},
  };
}

export function createDefaultSettings(): MarbleSettings {
  return {
    sfxEnabled: true,
    musicEnabled: false,
    sfxVolume: 0.75,
    cameraSensitivity: 'medium',
    graphicsQuality: 'high',
  };
}

export class ProgressManager {
  private state: MarbleProgressState;
  private settings: MarbleSettings;

  constructor() {
    this.state = this.loadProgress();
    this.settings = this.loadSettings();
  }

  private getStorage(): Storage | null {
    try {
      return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
    } catch {
      return null;
    }
  }

  private loadProgress(): MarbleProgressState {
    const fallback = createDefaultProgress();
    const store = this.getStorage();
    if (!store) return fallback;
    try {
      const raw = store.getItem(STORAGE_PROGRESS);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<MarbleProgressState>;
      const validSkin = MARBLE_SKINS.some((s) => s.id === parsed.selectedSkin)
        ? parsed.selectedSkin!
        : 'electric_blue';
      return {
        ...fallback,
        ...parsed,
        selectedSkin: validSkin,
        unlockedSkins:
          Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length > 0
            ? parsed.unlockedSkins.filter((id) => MARBLE_SKINS.some((s) => s.id === id))
            : ['electric_blue'],
        levels: parsed.levels && typeof parsed.levels === 'object' ? parsed.levels : {},
      };
    } catch {
      return fallback;
    }
  }

  private saveProgress(): void {
    const store = this.getStorage();
    if (!store) return;
    try {
      store.setItem(STORAGE_PROGRESS, JSON.stringify(this.state));
    } catch {
      // Ignore quota errors
    }
  }

  private loadSettings(): MarbleSettings {
    const fallback = createDefaultSettings();
    const store = this.getStorage();
    if (!store) return fallback;
    try {
      const raw = store.getItem(STORAGE_SETTINGS);
      if (!raw) return fallback;
      return { ...fallback, ...(JSON.parse(raw) as Partial<MarbleSettings>) };
    } catch {
      return fallback;
    }
  }

  public getProgress(): MarbleProgressState {
    return this.state;
  }

  public getSettings(): MarbleSettings {
    return { ...this.settings };
  }

  public updateSettings(patch: Partial<MarbleSettings>): MarbleSettings {
    this.settings = { ...this.settings, ...patch };
    const store = this.getStorage();
    if (store) {
      try {
        store.setItem(STORAGE_SETTINGS, JSON.stringify(this.settings));
      } catch {
        // Ignore quota errors
      }
    }
    return this.getSettings();
  }

  public resetSettings(): MarbleSettings {
    return this.updateSettings(createDefaultSettings());
  }

  public isWorldUnlocked(worldId: number): boolean {
    if (worldId <= 1) return true;
    const prevLastLevel = (worldId - 1) * 5;
    return this.state.unlockedLevelId > prevLastLevel;
  }

  public unlockAndSelectSkin(skinId: MarbleSkinId): { ok: boolean; reason?: string } {
    const skin = MARBLE_SKINS.find((s) => s.id === skinId);
    if (!skin) return { ok: false, reason: 'Unknown marble skin' };

    if (!this.state.unlockedSkins.includes(skinId)) {
      if (this.state.gems < skin.costGems) {
        return { ok: false, reason: `Collect ${skin.costGems - this.state.gems} more gems to unlock` };
      }
      this.state.gems -= skin.costGems;
      this.state.unlockedSkins.push(skinId);
    }
    this.state.selectedSkin = skinId;
    this.saveProgress();
    return { ok: true };
  }

  public calculateStars(level: MarbleLevelConfig, elapsedSec: number, gemsCollected: number): 1 | 2 | 3 {
    const [t1, t2, t3] = level.starTimeThresholds;
    const gemBonusRatio = level.gems.length > 0 ? gemsCollected / level.gems.length : 1;
    if (elapsedSec <= t3 && gemBonusRatio >= 0.4) return 3;
    if (elapsedSec <= t2 || (elapsedSec <= t1 && gemBonusRatio >= 0.7)) return 2;
    return 1;
  }

  public recordCompletion(input: {
    level: MarbleLevelConfig;
    world: MarbleWorldTheme;
    elapsedSec: number;
    gemsCollected: number;
    secretsCollected?: number;
    falls: number;
    score?: number;
  }): MarbleRunResult {
    const starsEarned = this.calculateStars(input.level, input.elapsedSec, input.gemsCollected);
    const secretsCollected = input.secretsCollected ?? 0;
    const xpEarned =
      input.level.rewardXp + input.gemsCollected * 6 + secretsCollected * 25 + (input.falls === 0 ? 35 : 0);
    const computedScore =
      input.score ??
      Math.max(
        200,
        Math.round(8000 / Math.max(10, input.elapsedSec) + input.gemsCollected * 60 + secretsCollected * 200 + starsEarned * 250)
      );

    this.state.gems += input.gemsCollected;
    this.state.xp += xpEarned;

    const prev = this.state.levels[input.level.id];
    this.state.levels[input.level.id] = {
      levelId: input.level.id,
      completed: true,
      stars: Math.max(prev?.stars ?? 0, starsEarned) as 0 | 1 | 2 | 3,
      bestTimeSec:
        prev?.bestTimeSec && prev.bestTimeSec > 0
          ? Math.min(prev.bestTimeSec, Number(input.elapsedSec.toFixed(2)))
          : Number(input.elapsedSec.toFixed(2)),
      bestGems: Math.max(prev?.bestGems ?? 0, input.gemsCollected),
    };

    let nextLevelUnlocked: number | null = null;
    if (input.level.id >= this.state.unlockedLevelId && input.level.id < MARBLE_LEVELS.length) {
      this.state.unlockedLevelId = input.level.id + 1;
      nextLevelUnlocked = input.level.id + 1;
    }

    this.saveProgress();

    return {
      level: input.level,
      world: input.world,
      score: computedScore,
      elapsedSec: Number(input.elapsedSec.toFixed(2)),
      gemsCollected: input.gemsCollected,
      totalGems: input.level.gems.length,
      secretsCollected,
      falls: input.falls,
      starsEarned,
      xpEarned,
      nextLevelUnlocked,
    };
  }
}
