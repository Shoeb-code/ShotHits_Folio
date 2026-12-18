import { CORE_GAME_REGISTRY, PLATFORM_CATEGORIES } from '@playgrid/game-registry';
import type {
  AchievementItem,
  AdminAnalytics,
  CategorySummary,
  DeveloperSubmission,
  GameRegistryEntry,
  GameSessionRecord,
  LeaderboardEntry,
  RoomSummary,
  UserProfile,
} from '@playgrid/shared-types';

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export const COLYSEUS_URL =
  process.env.NEXT_PUBLIC_COLYSEUS_URL ?? 'ws://localhost:2567';

export class ApiError extends Error {
  public readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const { token, headers, ...rest } = options;
  const mergedHeaders = new Headers(headers);
  if (!mergedHeaders.has('Content-Type') && rest.body) {
    mergedHeaders.set('Content-Type', 'application/json');
  }
  if (token) {
    mergedHeaders.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: mergedHeaders,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      (data as { error?: string }).error ?? `Request failed (${res.status})`,
      res.status
    );
  }
  return data as T;
}

export async function fetchGamesSafe(query = ''): Promise<{
  items: GameRegistryEntry[];
  total: number;
  page: number;
  totalPages: number;
}> {
  try {
    return await apiFetch(`/api/games${query ? `?${query}` : ''}`, { cache: 'no-store' });
  } catch {
    return {
      items: CORE_GAME_REGISTRY,
      total: CORE_GAME_REGISTRY.length,
      page: 1,
      totalPages: 1,
    };
  }
}

export async function fetchCategoriesSafe(): Promise<CategorySummary[]> {
  try {
    const res = await apiFetch<{ categories: CategorySummary[] }>('/api/categories', { cache: 'no-store' });
    return res.categories;
  } catch {
    return PLATFORM_CATEGORIES;
  }
}

export async function fetchGameBySlugSafe(slug: string): Promise<{
  game: GameRegistryEntry;
  similar: GameRegistryEntry[];
} | null> {
  try {
    return await apiFetch(`/api/games/${encodeURIComponent(slug)}`, { cache: 'no-store' });
  } catch {
    const found = CORE_GAME_REGISTRY.find((g) => g.slug === slug);
    if (!found) return null;
    return {
      game: found,
      similar: CORE_GAME_REGISTRY.filter((g) => g.slug !== slug).slice(0, 4),
    };
  }
}

export async function fetchLeaderboardSafe(
  period: 'global' | 'weekly' | 'monthly' = 'global',
  gameSlug?: string,
  limit = 20
): Promise<LeaderboardEntry[]> {
  try {
    const params = new URLSearchParams({ period, limit: String(limit) });
    if (gameSlug) params.set('gameSlug', gameSlug);
    const res = await apiFetch<{ entries: LeaderboardEntry[] }>(`/api/leaderboards?${params.toString()}`, {
      cache: 'no-store',
    });
    return res.entries;
  } catch {
    return [];
  }
}

export type ProfilePayload = {
  user: UserProfile;
  favorites: GameRegistryEntry[];
  achievements: AchievementItem[];
  recentSessions: GameSessionRecord[];
  bestScores: LeaderboardEntry[];
};

export type AdminAnalyticsPayload = { analytics: AdminAnalytics };
export type AdminSubmissionsPayload = { submissions: DeveloperSubmission[] };
export type RoomPayload = { room: RoomSummary };
