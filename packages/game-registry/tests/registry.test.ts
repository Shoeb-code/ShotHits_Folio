import { describe, expect, it } from 'vitest';
import { CORE_GAME_REGISTRY, PLATFORM_CATEGORIES, findGameBySlug, getSimilarGames } from '../src/index';

describe('Game Registry', () => {
  it('defines all 11 required categories', () => {
    const slugs = PLATFORM_CATEGORIES.map((c) => c.slug);
    expect(slugs).toContain('racing');
    expect(slugs).toContain('action');
    expect(slugs).toContain('adventure');
    expect(slugs).toContain('shooting');
    expect(slugs).toContain('sports');
    expect(slugs).toContain('simulation');
    expect(slugs).toContain('puzzle');
    expect(slugs).toContain('arcade');
    expect(slugs).toContain('multiplayer');
    expect(slugs).toContain('3d-games');
    expect(slugs).toContain('casual-games');
  });

  it('has unique IDs and slugs for all registered games', () => {
    const ids = new Set(CORE_GAME_REGISTRY.map((g) => g.id));
    const slugs = new Set(CORE_GAME_REGISTRY.map((g) => g.slug));
    expect(ids.size).toBe(CORE_GAME_REGISTRY.length);
    expect(slugs.size).toBe(CORE_GAME_REGISTRY.length);
  });

  it('finds games by slug and computes similar games excluding target', () => {
    const apex = findGameBySlug(CORE_GAME_REGISTRY, 'apex-circuit-3d');
    expect(apex).toBeDefined();
    expect(apex?.engine).toBe('babylonjs');
    const similar = getSimilarGames(CORE_GAME_REGISTRY, apex!, 3);
    expect(similar.length).toBeGreaterThan(0);
    expect(similar.some((g) => g.slug === apex!.slug)).toBe(false);
  });
});
