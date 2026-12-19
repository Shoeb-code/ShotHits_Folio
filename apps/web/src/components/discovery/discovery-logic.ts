import type { GameRegistryEntry } from '@playgrid/shared-types';

export type PortalThemeKey = 'racing' | 'puzzle' | 'adventure' | 'arcade' | 'shooting';

export interface DiscoveryPortalEntry {
  game: GameRegistryEntry;
  theme: PortalThemeKey;
  discoveryBadge: string;
}

export function getPortalTheme(game: GameRegistryEntry): PortalThemeKey {
  if (game.categories.includes('racing')) return 'racing';
  if (game.categories.includes('puzzle')) return 'puzzle';
  if (game.categories.includes('shooting') || game.categories.includes('multiplayer')) return 'shooting';
  if (game.categories.includes('adventure')) return 'adventure';
  return 'arcade';
}

export function getDiscoveryBadge(
  game: GameRegistryEntry,
  index: number,
  playedSlugs: Set<string>
): string {
  if (playedSlugs.size > 0 && !playedSlugs.has(game.slug)) {
    return 'Undiscovered for You';
  }
  if (index === 0) return 'Recently Added';
  if (index === 1) return 'New Release';
  if (game.gameType === '3d') return '3D World';
  return 'Fresh Pick';
}

export function selectEligibleDiscoveryGames(
  games: GameRegistryEntry[],
  playedSlugs: string[] = [],
  limit = 5
): DiscoveryPortalEntry[] {
  const published = games.filter((g) => g.status === 'published');
  if (published.length === 0) return [];

  const playedSet = new Set(playedSlugs);
  const byNewest = [...published].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const unplayed =
    playedSet.size > 0 ? byNewest.filter((g) => !playedSet.has(g.slug)) : byNewest;
  const pool =
    unplayed.length >= Math.min(3, byNewest.length)
      ? unplayed
      : [...unplayed, ...byNewest.filter((g) => playedSet.has(g.slug))];

  return pool.slice(0, limit).map((game, index) => ({
    game,
    theme: getPortalTheme(game),
    discoveryBadge: getDiscoveryBadge(game, index, playedSet),
  }));
}

export function pickSurpriseGame(
  entries: DiscoveryPortalEntry[],
  currentSlug?: string
): DiscoveryPortalEntry | null {
  if (entries.length === 0) return null;
  if (entries.length === 1) return entries[0] ?? null;
  const candidates = currentSlug
    ? entries.filter((item) => item.game.slug !== currentSlug)
    : entries;
  const list = candidates.length > 0 ? candidates : entries;
  const idx = Math.floor(Math.random() * list.length);
  return list[idx] ?? null;
}

export function computePortalCoordinates(index: number, total: number): {
  position: [number, number, number];
  rotationY: number;
} {
  if (total <= 1) {
    return { position: [0, 0.02, 1.35], rotationY: 0 };
  }
  const maxSpread = total >= 5 ? 1.15 : 0.95;
  const t = total === 1 ? 0 : (index / (total - 1)) * 2 - 1;
  const angle = t * maxSpread;
  const radiusX = 2.05;
  const radiusZ = 1.55;
  const x = Math.sin(angle) * radiusX;
  const z = Math.cos(angle) * radiusZ;
  return {
    position: [x, 0.02, z],
    rotationY: angle * 0.68,
  };
}
