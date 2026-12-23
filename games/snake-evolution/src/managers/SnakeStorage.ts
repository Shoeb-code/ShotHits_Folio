import type { SnakeMode, SnakeProgressState, SnakeSettings } from '../types.js';

const PROGRESS_KEY = 'playgrid-snake-evolution-progress-v1';
const SETTINGS_KEY = 'playgrid-snake-evolution-settings-v1';

const EMPTY_MODES: Record<SnakeMode, number> = {
  classic: 0,
  time_attack: 0,
  survival: 0,
  maze: 0,
  boss: 0,
  endless: 0,
};

export function loadSnakeProgress(): SnakeProgressState {
  const empty: SnakeProgressState = {
    unlockedLevel: 1,
    bestScore: 0,
    bestByMode: { ...EMPTY_MODES },
    levelStars: {},
  };
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return empty;
    const p = JSON.parse(raw) as Partial<SnakeProgressState>;
    return {
      unlockedLevel:
        Number.isFinite(p.unlockedLevel) && (p.unlockedLevel ?? 0) >= 1
          ? Math.floor(p.unlockedLevel!)
          : 1,
      bestScore:
        Number.isFinite(p.bestScore) && (p.bestScore ?? 0) >= 0 ? Math.floor(p.bestScore!) : 0,
      bestByMode: { ...EMPTY_MODES, ...(p.bestByMode ?? {}) },
      levelStars: p.levelStars && typeof p.levelStars === 'object' ? { ...p.levelStars } : {},
    };
  } catch {
    return empty;
  }
}

export function saveSnakeProgress(state: SnakeProgressState): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function loadSnakeSettings(): SnakeSettings {
  const def: SnakeSettings = {
    sfxEnabled: true,
    sfxVolume: 0.72,
    cameraStyle: 'isometric',
    graphicsQuality: 'high',
  };
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return def;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return def;
    const p = JSON.parse(raw) as Partial<SnakeSettings>;
    return {
      sfxEnabled: typeof p.sfxEnabled === 'boolean' ? p.sfxEnabled : true,
      sfxVolume:
        typeof p.sfxVolume === 'number' && Number.isFinite(p.sfxVolume)
          ? Math.max(0, Math.min(1, p.sfxVolume))
          : 0.72,
      cameraStyle:
        p.cameraStyle === 'isometric' || p.cameraStyle === 'follow' || p.cameraStyle === 'topdown'
          ? p.cameraStyle
          : 'isometric',
      graphicsQuality:
        p.graphicsQuality === 'low' || p.graphicsQuality === 'medium' || p.graphicsQuality === 'high'
          ? p.graphicsQuality
          : 'high',
    };
  } catch {
    return def;
  }
}

export function saveSnakeSettings(settings: SnakeSettings): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}
