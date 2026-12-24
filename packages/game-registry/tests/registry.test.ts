import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CORE_GAME_REGISTRY,
  PLATFORM_CATEGORIES,
  findDuplicateGame,
  findGameBySlug,
  getCanonicalGameKey,
  getSimilarGames,
} from '../src/index';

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

  it('has unique IDs, slugs, and canonical bundle identities without Neon Canyon Drift', () => {
    const ids = new Set(CORE_GAME_REGISTRY.map((g) => g.id));
    const slugs = new Set(CORE_GAME_REGISTRY.map((g) => g.slug));
    const bundleKeys = new Set(CORE_GAME_REGISTRY.map((g) => getCanonicalGameKey(g)));
    expect(ids.size).toBe(CORE_GAME_REGISTRY.length);
    expect(slugs.size).toBe(CORE_GAME_REGISTRY.length);
    expect(bundleKeys.size).toBe(CORE_GAME_REGISTRY.length);
    expect(findGameBySlug(CORE_GAME_REGISTRY, 'neon-canyon-drift')).toBeUndefined();
    expect(findGameBySlug(CORE_GAME_REGISTRY, 'apex-circuit-3d')).toBeDefined();
    expect(findGameBySlug(CORE_GAME_REGISTRY, 'mathbot-rush-3d')).toBeDefined();
    expect(findGameBySlug(CORE_GAME_REGISTRY, 'marble-rush-3d')).toBeDefined();
    expect(findGameBySlug(CORE_GAME_REGISTRY, 'tower-master-3d')).toBeDefined();
    expect(findGameBySlug(CORE_GAME_REGISTRY, 'snake-evolution-3d')).toBeDefined();
    expect(findGameBySlug(CORE_GAME_REGISTRY, 'water-sort-3d')).toBeDefined();
  });

  it('finds games by slug, prevents duplicate bundle registration, and deduplicates similar games', () => {
    const apex = findGameBySlug(CORE_GAME_REGISTRY, 'apex-circuit-3d');
    const runner = findGameBySlug(CORE_GAME_REGISTRY, 'stratos-runner-3d');
    expect(apex).toBeDefined();
    expect(apex?.engine).toBe('babylonjs');

    const dup = findDuplicateGame(CORE_GAME_REGISTRY, {
      slug: 'fake-canyon-clone',
      engine: 'babylonjs',
      assetLocation: 'internal://games/racing-3d',
      launchConfig: { entryModule: '@playgrid/game-racing-3d' },
    });
    expect(dup?.reason).toBe('bundle');
    expect(dup?.existing.slug).toBe('apex-circuit-3d');

    const withFakeDup = [
      ...CORE_GAME_REGISTRY,
      {
        ...apex!,
        id: 'game-fake-dup',
        slug: 'fake-canyon-clone',
        title: 'Fake Canyon Clone',
      },
    ];
    const similarToRunner = getSimilarGames(withFakeDup, runner!, withFakeDup.length);
    expect(similarToRunner.filter((g) => getCanonicalGameKey(g) === getCanonicalGameKey(apex!)).length).toBe(1);
    const similarToApex = getSimilarGames(withFakeDup, apex!, 4);
    expect(similarToApex.some((g) => getCanonicalGameKey(g) === getCanonicalGameKey(apex!))).toBe(false);
  });

  it('maps every game thumbnail to its own existing public SVG asset', () => {
    const publicDir = path.resolve(__dirname, '../../../apps/web/public');
    for (const game of CORE_GAME_REGISTRY) {
      expect(game.thumbnail).toBe(`/thumbnails/${game.slug}.svg`);
      if (game.bannerImage) {
        const bannerPath = path.join(publicDir, game.bannerImage.replace(/^\//, ''));
        expect(fs.existsSync(bannerPath)).toBe(true);
      }
      const thumbPath = path.join(publicDir, game.thumbnail.replace(/^\//, ''));
      expect(fs.existsSync(thumbPath), `Missing thumbnail file for ${game.slug}`).toBe(true);
      const svg = fs.readFileSync(thumbPath, 'utf8');
      expect(svg).toContain('<svg');
    }
  });
});
