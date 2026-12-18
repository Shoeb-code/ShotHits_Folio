import { describe, expect, it, vi } from 'vitest';
import type { GameRegistryEntry } from '@playgrid/shared-types';
import { isAllowedGameUrl } from '@playgrid/validation';
import { GameLoader, PerformanceMonitor, buildGraphicsSettings, type GameContext, type GameInstance } from '../src/index';

function makeMockEntry(overrides: Partial<GameRegistryEntry> = {}): GameRegistryEntry {
  return {
    id: 'mock-1',
    title: 'Mock Game',
    slug: 'mock-game',
    shortDescription: 'Mock short description',
    description: 'Mock long description for testing.',
    instructions: 'Press Space',
    thumbnail: '/thumbnails/apex-circuit-3d.svg',
    engine: 'babylonjs',
    gameType: '3d',
    playerMode: 'singleplayer',
    launchConfig: { allowFullscreen: true },
    assetLocation: 'internal://mock',
    controls: [{ action: 'Jump', keys: ['Space'] }],
    categories: ['arcade'],
    primaryCategory: 'arcade',
    supportedDevices: ['desktop'],
    version: '1.0.0',
    status: 'published',
    rating: 4.5,
    playCount: 0,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('GameLoader & Runtime SDK', () => {
  it('lazily loads internal game and disposes previous instance on switch or exit', async () => {
    const loader = new GameLoader(['http://localhost:3000']);
    const disposeSpy1 = vi.fn();
    const disposeSpy2 = vi.fn();
    let disposed1 = false;

    const inst1: GameInstance = {
      id: 'g1',
      init: vi.fn(async (ctx: GameContext) => ctx.onReady?.()),
      start: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
      restart: vi.fn(),
      dispose: () => {
        disposed1 = true;
        disposeSpy1();
      },
      isDisposed: () => disposed1,
    };

    const inst2: GameInstance = {
      id: 'g2',
      init: vi.fn(async (ctx: GameContext) => ctx.onReady?.()),
      start: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
      restart: vi.fn(),
      dispose: disposeSpy2,
      isDisposed: () => false,
    };

    loader.registerInternal('g1', async () => () => inst1);
    loader.registerInternal('g2', async () => () => inst2);

    const fakeContainer = { innerHTML: '', appendChild: vi.fn() } as unknown as HTMLElement;
    const graphics = buildGraphicsSettings('medium');

    await loader.loadAndInit(makeMockEntry({ slug: 'g1' }), {
      container: fakeContainer,
      graphics,
      muted: false,
      volume: 0.7,
    });
    expect(loader.getActiveInstance()?.id).toBe('g1');

    // Switching games must automatically dispose g1
    await loader.loadAndInit(makeMockEntry({ slug: 'g2' }), {
      container: fakeContainer,
      graphics,
      muted: false,
      volume: 0.7,
    });
    expect(disposeSpy1).toHaveBeenCalledTimes(1);
    expect(inst1.isDisposed()).toBe(true);
    expect(loader.getActiveInstance()?.id).toBe('g2');

    await loader.disposeActive();
    expect(disposeSpy2).toHaveBeenCalledTimes(1);
    expect(loader.getActiveInstance()).toBeNull();
  });

  it('enforces external HTML5 domain allowlist', () => {
    const allowed = ['http://localhost:3000', 'https://cdn.playgrid.gg'];
    expect(isAllowedGameUrl('/external-games/hexgrid-vault/index.html', allowed)).toBe(true);
    expect(isAllowedGameUrl('https://cdn.playgrid.gg/game/index.html', allowed)).toBe(true);
    expect(isAllowedGameUrl('https://evil.example.com/phish.html', allowed)).toBe(false);
    expect(isAllowedGameUrl('javascript:alert(1)', allowed)).toBe(false);
  });

  it('builds graphics presets and tracks adaptive FPS metrics', () => {
    const low = buildGraphicsSettings('low');
    const high = buildGraphicsSettings('high');
    expect(low.shadowsEnabled).toBe(false);
    expect(low.hardwareScalingLevel).toBeGreaterThan(high.hardwareScalingLevel);

    const monitor = new PerformanceMonitor('webgl2', 1.0);
    const snap = monitor.snapshot();
    expect(snap.backend).toBe('webgl2');
    expect(snap.fps).toBeGreaterThan(0);
  });
});
