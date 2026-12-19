import { describe, expect, it } from 'vitest';
import { RUNNER_SKINS, RUNNER_WORLDS } from '../src/config/worlds.js';
import { ProgressionManager } from '../src/progression/ProgressionManager.js';

describe('Stratos Runner 3D Worlds & Progression', () => {
  it('defines 5 distinct themed adventure worlds and 4 skins', () => {
    expect(RUNNER_WORLDS.length).toBe(5);
    expect(new Set(RUNNER_WORLDS.map((w) => w.id)).size).toBe(5);
    expect(new Set(RUNNER_WORLDS.map((w) => w.coinLabel)).size).toBe(5);
    expect(RUNNER_SKINS.length).toBe(4);
    expect(RUNNER_SKINS[0].costCoins).toBe(0);
  });

  it('tracks missions, awards 1-3 stars, records new bests, and unlocks Candy Valley', () => {
    const prog = new ProgressionManager();
    expect(prog.isWorldUnlocked('sky-city')).toBe(true);
    expect(prog.isWorldUnlocked('candy-valley')).toBe(false);

    const skyCity = RUNNER_WORLDS[0];
    const failRun = prog.evaluateAndRecordRun({
      world: skyCity,
      distance: 180,
      coins: 4,
      score: 380,
      jumpsCleared: 1,
      slidesCleared: 0,
      crashed: true,
      crashReason: 'Ran into a barrier',
    });
    expect(failRun.completedTarget).toBe(false);
    expect(failRun.starsEarned).toBe(0);
    expect(failRun.unlockedWorld).toBeUndefined();
    expect(prog.isWorldUnlocked('candy-valley')).toBe(false);

    const winRun = prog.evaluateAndRecordRun({
      world: skyCity,
      distance: 560,
      coins: 18,
      score: 1460,
      jumpsCleared: 7,
      slidesCleared: 2,
      crashed: true,
    });
    expect(winRun.completedTarget).toBe(true);
    expect(winRun.isNewRecord).toBe(true);
    expect(winRun.starsEarned).toBe(2);
    expect(winRun.newlyCompletedMissions.length).toBe(3);
    expect(winRun.unlockedWorld?.id).toBe('candy-valley');
    expect(prog.isWorldUnlocked('candy-valley')).toBe(true);
  });

  it('allows buying and equipping skins strictly with real earned coins', () => {
    const prog = new ProgressionManager();
    expect(prog.unlockOrSelectSkin('turbo-flare').ok).toBe(false);

    prog.evaluateAndRecordRun({
      world: RUNNER_WORLDS[0],
      distance: 550,
      coins: 50,
      score: 3050,
      jumpsCleared: 8,
      slidesCleared: 4,
      crashed: true,
    });

    expect(prog.getState().walletCoins).toBeGreaterThanOrEqual(120);
    const buy = prog.unlockOrSelectSkin('turbo-flare');
    expect(buy.ok).toBe(true);
    expect(buy.bought).toBe(true);
    expect(prog.getState().selectedSkinId).toBe('turbo-flare');
  });
});
