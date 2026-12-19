import type { GameRegistryEntry, GameSessionRecord } from '@playgrid/shared-types';

export interface RecommendedGameEntry {
  game: GameRegistryEntry;
  label: string;
  isPersonalized: boolean;
}

export function buildRecommendations({
  games,
  favorites = [],
  recentSessions = [],
  excludeSlugs = [],
  limit = 5,
}: {
  games: GameRegistryEntry[];
  favorites?: GameRegistryEntry[];
  recentSessions?: GameSessionRecord[];
  excludeSlugs?: string[];
  limit?: number;
}): RecommendedGameEntry[] {
  const published = games.filter((g) => g.status === 'published');
  if (published.length === 0) return [];

  const sessionSlugs = new Set(recentSessions.map((s) => s.gameSlug));
  const favoriteSlugs = new Set(favorites.map((f) => f.slug));
  const historySlugs = new Set([...sessionSlugs, ...favoriteSlugs]);

  // Extract real explored categories from the user's favorites and played sessions
  const exploredCategoryCounts = new Map<string, number>();
  for (const game of published) {
    if (historySlugs.has(game.slug)) {
      for (const cat of game.categories) {
        exploredCategoryCounts.set(cat, (exploredCategoryCounts.get(cat) ?? 0) + 1);
      }
    }
  }

  const hasUserSignals = exploredCategoryCounts.size > 0;
  const avoidSet = new Set(excludeSlugs);

  const scored = published.map((game) => {
    let score = 0;
    let matchedCategory: string | null = null;
    let bestCatWeight = 0;

    if (hasUserSignals) {
      for (const cat of game.categories) {
        const w = exploredCategoryCounts.get(cat) ?? 0;
        if (w > 0) {
          score += w * 12;
          if (w > bestCatWeight) {
            bestCatWeight = w;
            matchedCategory = cat;
          }
        }
      }
      // Prefer games the user hasn't played yet over repeats
      if (!sessionSlugs.has(game.slug)) score += 8;
    } else {
      // General editorial ranking: prioritize flagship ratings, popularity, and avoid duplicating primary spotlights when possible
      score += game.rating * 5 + Math.log10(Math.max(10, game.playCount)) * 3;
      if (game.featured) score += 4;
      if (!avoidSet.has(game.slug)) score += 6;
    }

    const label = hasUserSignals && matchedCategory
      ? `Based on ${matchedCategory.replace('-', ' ')}`
      : game.featured
        ? 'Featured Pick'
        : game.trending
          ? 'Popular Pick'
          : 'Curated Pick';

    return {
      game,
      score,
      label,
      isPersonalized: Boolean(hasUserSignals && matchedCategory),
    };
  });

  return scored
    .sort((a, b) => b.score - a.score || b.game.rating - a.game.rating)
    .slice(0, limit)
    .map(({ game, label, isPersonalized }) => ({
      game,
      label,
      isPersonalized,
    }));
}
