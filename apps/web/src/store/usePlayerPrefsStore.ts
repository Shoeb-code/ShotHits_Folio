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
  setQuality: (q: GraphicsQuality) => void;
  setAdaptiveResolution: (enabled: boolean) => void;
  setPreferredBackend: (backend: GraphicsBackend) => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
}

export const usePlayerPrefsStore = create<PlayerPrefsState>()(
  persist(
    (set) => ({
      quality: 'medium',
      adaptiveResolution: true,
      preferredBackend: 'webgl2',
      muted: false,
      volume: 0.7,
      setQuality: (quality) => set({ quality }),
      setAdaptiveResolution: (adaptiveResolution) => set({ adaptiveResolution }),
      setPreferredBackend: (preferredBackend) => set({ preferredBackend }),
      setMuted: (muted) => set({ muted }),
      setVolume: (volume) => set({ volume }),
    }),
    { name: 'playgrid-player-prefs' }
  )
);
