'use client';

import type { UserProfile } from '@playgrid/shared-types';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { apiFetch } from '@/lib/api-client';

interface AuthState {
  user: UserProfile | null;
  token: string | null;
  loading: boolean;
  initialized: boolean;
  setSession: (user: UserProfile, token: string) => void;
  clearSession: () => void;
  hydrate: () => Promise<void>;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (payload: { email: string; password: string; username: string; displayName?: string }) => Promise<UserProfile>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      loading: false,
      initialized: false,

      setSession: (user, token) => set({ user, token, initialized: true }),
      clearSession: () => set({ user: null, token: null, initialized: true }),

      hydrate: async () => {
        const { token } = get();
        if (!token) {
          set({ initialized: true });
          return;
        }
        try {
          const data = await apiFetch<{ user: UserProfile }>('/api/auth/me', { token });
          set({ user: data.user, initialized: true });
        } catch {
          set({ user: null, token: null, initialized: true });
        }
      },

      login: async (email, password) => {
        set({ loading: true });
        try {
          const res = await apiFetch<{ user: UserProfile; token: string }>('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
          });
          set({ user: res.user, token: res.token, loading: false, initialized: true });
          return res.user;
        } catch (err) {
          set({ loading: false });
          throw err;
        }
      },

      register: async (payload) => {
        set({ loading: true });
        try {
          const res = await apiFetch<{ user: UserProfile; token: string }>('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          set({ user: res.user, token: res.token, loading: false, initialized: true });
          return res.user;
        } catch (err) {
          set({ loading: false });
          throw err;
        }
      },

      logout: async () => {
        try {
          await apiFetch('/api/auth/logout', { method: 'POST', token: get().token });
        } catch {
          // Clear client session regardless
        }
        set({ user: null, token: null });
      },
    }),
    {
      name: 'playgrid-auth',
      partialize: (state) => ({ token: state.token, user: state.user }),
    }
  )
);
