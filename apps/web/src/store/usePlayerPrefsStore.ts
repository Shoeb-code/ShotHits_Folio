'use client';

import type { GraphicsBackend, GraphicsQuality } from '@playgrid/shared-types';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface PlayerPrefsState {
  quality: GraphicsQuality;
  adaptiveResolution: boolean;
  preferredBackend: GraphicsBackend;
  muted: boolean;
  volume: number;
  sensitivity: number;
  setQuality: (q: GraphicsQuality) => void;
  setAdaptiveResolution: (enabled: boolean) => void;
  setPreferredBackend: (backend: GraphicsBackend) => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  setSensitivity: (sensitivity: number) => void;
  resetPrefs: () => void;
}

const DEFAULT_PREFS = {
  quality: 'medium' as GraphicsQuality,
  adaptiveResolution: true,
  preferredBackend: 'webgl2' as GraphicsBackend,
  muted: false,
  volume: 0.7,
  sensitivity: 1.0,
};

export const usePlayerPrefsStore = create<PlayerPrefsState>()(
  persist(
    (set) => ({
      ...DEFAULT_PREFS,
      setQuality: (quality) => set({ quality }),
      setAdaptiveResolution: (adaptiveResolution) => set({ adaptiveResolution }),
      setPreferredBackend: (preferredBackend) => set({ preferredBackend }),
      setMuted: (muted) => set({ muted }),
      setVolume: (volume) => set({ volume }),
      setSensitivity: (sensitivity) => set({ sensitivity }),
      resetPrefs: () => set({ ...DEFAULT_PREFS }),
    }),
    { name: 'playgrid-player-prefs' }
  )
);
