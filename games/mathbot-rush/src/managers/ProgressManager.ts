import { MATH_LEVELS, ROBOT_SKINS } from '../config/levels.js';
import type {
  GameMode,
  MathLevelConfig,
  MathSettings,
  MathWorldTheme,
  PlayerProgressState,
  RobotSkinId,
  RunSummary,
} from '../types.js';

const STORAGE_PROGRESS_KEY = 'playgrid-mathbot-rush-progress-v1';
const STORAGE_SETTINGS_KEY = 'playgrid-mathbot-rush-settings-v1';

export function createDefaultProgress(): PlayerProgressState {
  return {
    unlockedLevelId: 1,
    xp: 0,
    coins: 0,
    totalCorrect: 0,
    totalAttempted: 0,
    bestCombo: 0,
    bestQuickMathScore: 0,
    bestTimeAttackScore: 0,
    unlockedSkins: ['volt_cyan'],
    selectedSkin: 'volt_cyan',
    levels: {},
  };
}

export function createDefaultSettings(): MathSettings {
  return {
    sfxEnabled: true,
    musicEnabled: false,
    sfxVolume: 0.75,
    musicVolume: 0.35,
    graphicsQuality: 'high',
    showHintsInPractice: true,
    answerTimerOverrideSec: 0,
  };
}

export class ProgressManager {
  private state: PlayerProgressState;
  private settings: MathSettings;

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

  private loadProgress(): PlayerProgressState {
    const fallback = createDefaultProgress();
    const store = this.getStorage();
    if (!store) return fallback;
    try {
      const raw = store.getItem(STORAGE_PROGRESS_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<PlayerProgressState>;
      return {
        ...fallback,
        ...parsed,
        unlockedSkins:
          Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length > 0
            ? parsed.unlockedSkins
            : ['volt_cyan'],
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
      store.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota error
    }
  }

  private loadSettings(): MathSettings {
    const fallback = createDefaultSettings();
    const store = this.getStorage();
    if (!store) return fallback;
    try {
      const raw = store.getItem(STORAGE_SETTINGS_KEY);
      if (!raw) return fallback;
      return { ...fallback, ...(JSON.parse(raw) as Partial<MathSettings>) };
    } catch {
      return fallback;
    }
  }

  public getSettings(): MathSettings {
    return { ...this.settings };
  }

  public updateSettings(patch: Partial<MathSettings>): MathSettings {
    this.settings = { ...this.settings, ...patch };
    const store = this.getStorage();
    if (store) {
      try {
        store.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(this.settings));
      } catch {
        // Ignore quota error
      }
    }
    return this.getSettings();
  }

  public resetSettings(): MathSettings {
    return this.updateSettings(createDefaultSettings());
  }

  public getProgress(): PlayerProgressState {
    return this.state;
  }

  public unlockAndSelectSkin(skinId: RobotSkinId): { ok: boolean; reason?: string } {
    const skin = ROBOT_SKINS.find((s) => s.id === skinId);
    if (!skin) return { ok: false, reason: 'Unknown skin' };

    if (!this.state.unlockedSkins.includes(skinId)) {
      if (this.state.coins < skin.costCoins) {
        return { ok: false, reason: `Need ${skin.costCoins - this.state.coins} more coins` };
      }
      this.state.coins -= skin.costCoins;
      this.state.unlockedSkins.push(skinId);
    }

    this.state.selectedSkin = skinId;
    this.saveProgress();
    return { ok: true };
  }

  public calculateStars(level: MathLevelConfig, score: number, accuracyPct: number, won: boolean): 0 | 1 | 2 | 3 {
    if (!won) return 0;
    if (score >= level.starThresholds[2] && accuracyPct >= 80) return 3;
    if (score >= level.starThresholds[1] && accuracyPct >= 60) return 2;
    return 1;
  }

  public recordRunCompletion(input: {
    mode: GameMode;
    level: MathLevelConfig;
    world: MathWorldTheme;
    won: boolean;
    score: number;
    correctCount: number;
    wrongCount: number;
    unansweredCount?: number;
    bestCombo: number;
    elapsedSec: number;
    coinsCollected: number;
    reason?: string;
  }): RunSummary {
    const unansweredCount = input.unansweredCount ?? 0;
    const total = input.correctCount + input.wrongCount + unansweredCount;
    const accuracyPct = total > 0 ? Math.round((input.correctCount / total) * 100) : 100;
    const starsEarned = input.mode === 'adventure'
      ? this.calculateStars(input.level, input.score, accuracyPct, input.won)
      : input.score > 0
        ? (accuracyPct >= 85 && input.correctCount >= 8 ? 3 : input.correctCount >= 4 ? 2 : 1)
        : 0;

    const bonusCoins = input.won ? input.level.rewardCoins : Math.round(input.correctCount * 4);
    const totalCoinsAdded = input.coinsCollected + bonusCoins;
    const xpEarned = Math.round(input.correctCount * 15 + input.bestCombo * 8 + (input.won ? input.level.rewardXp : 15));

    this.state.coins += totalCoinsAdded;
    this.state.xp += xpEarned;
    this.state.totalCorrect += input.correctCount;
    this.state.totalAttempted += total;
    this.state.bestCombo = Math.max(this.state.bestCombo, input.bestCombo);

    if (input.mode === 'quick_math') {
      this.state.bestQuickMathScore = Math.max(this.state.bestQuickMathScore, input.score);
    } else if (input.mode === 'time_attack') {
      this.state.bestTimeAttackScore = Math.max(this.state.bestTimeAttackScore, input.score);
    }

    let nextLevelUnlocked: number | null = null;
    if (input.mode === 'adventure' && input.won) {
      const prev = this.state.levels[input.level.id];
      this.state.levels[input.level.id] = {
        levelId: input.level.id,
        completed: true,
        stars: Math.max(prev?.stars ?? 0, starsEarned) as 0 | 1 | 2 | 3,
        bestScore: Math.max(prev?.bestScore ?? 0, input.score),
        bestAccuracyPct: Math.max(prev?.bestAccuracyPct ?? 0, accuracyPct),
        bestTimeSec:
          prev?.bestTimeSec && prev.bestTimeSec > 0
            ? Math.min(prev.bestTimeSec, input.elapsedSec)
            : input.elapsedSec,
      };

      if (input.level.id >= this.state.unlockedLevelId && input.level.id < MATH_LEVELS.length) {
        this.state.unlockedLevelId = input.level.id + 1;
        nextLevelUnlocked = input.level.id + 1;
      }
    }

    this.saveProgress();

    return {
      mode: input.mode,
      level: input.level,
      world: input.world,
      won: input.won,
      score: input.score,
      correctCount: input.correctCount,
      wrongCount: input.wrongCount,
      unansweredCount,
      accuracyPct,
      bestCombo: input.bestCombo,
      elapsedSec: Number(input.elapsedSec.toFixed(1)),
      coinsCollected: input.coinsCollected,
      bonusCoins,
      xpEarned,
      starsEarned,
      nextLevelUnlocked,
      reason: input.reason,
    };
  }
}
