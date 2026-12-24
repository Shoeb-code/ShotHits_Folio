import type { WaterSortProgressState, WaterSortSettings } from '../types.js';

const PROGRESS_KEY = 'playgrid-water-sort-progress-v1';
const SETTINGS_KEY = 'playgrid-water-sort-settings-v1';

const DEFAULT_PROGRESS: WaterSortProgressState = {
  unlockedLevel: 1,
  crystals: 45,
  levels: {},
};

const DEFAULT_SETTINGS: WaterSortSettings = {
  sfxEnabled: true,
  sfxVolume: 0.75,
  graphicsQuality: 'high',
};

export function loadWaterSortProgress(): WaterSortProgressState {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return { ...DEFAULT_PROGRESS, levels: {} };
  }
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS, levels: {} };
    const parsed = JSON.parse(raw) as Partial<WaterSortProgressState>;
    return {
      unlockedLevel:
        Number.isFinite(parsed.unlockedLevel) && (parsed.unlockedLevel ?? 0) >= 1
          ? Math.floor(parsed.unlockedLevel!)
          : 1,
      crystals:
        Number.isFinite(parsed.crystals) && (parsed.crystals ?? 0) >= 0
          ? Math.floor(parsed.crystals!)
          : 45,
      levels: parsed.levels && typeof parsed.levels === 'object' ? { ...parsed.levels } : {},
    };
  } catch {
    return { ...DEFAULT_PROGRESS, levels: {} };
  }
}

export function saveWaterSortProgress(state: WaterSortProgressState): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadWaterSortSettings(): WaterSortSettings {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<WaterSortSettings>;
    return {
      sfxEnabled: typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : true,
      sfxVolume:
        typeof parsed.sfxVolume === 'number' && Number.isFinite(parsed.sfxVolume)
          ? Math.max(0, Math.min(1, parsed.sfxVolume))
          : 0.75,
      graphicsQuality:
        parsed.graphicsQuality === 'low' || parsed.graphicsQuality === 'medium' || parsed.graphicsQuality === 'high'
          ? parsed.graphicsQuality
          : 'high',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveWaterSortSettings(settings: WaterSortSettings): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}
