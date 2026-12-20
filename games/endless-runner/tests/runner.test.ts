import { describe, expect, it } from 'vitest';
import {
  ROBOT_SKINS,
  RUNNER_LEVELS,
  RUNNER_WORLDS,
  getLevelsByWorld,
} from '../src/config/levels.js';
import { ProgressionManager } from '../src/progression/ProgressionManager.js';

describe('Stratos Runner 3D — 30-Level Dark Futuristic Robot Campaign', () => {
  it('defines exactly 6 distinct worlds, 30 unique named levels (5 per world), and 6 robot skins', () => {
    expect(RUNNER_WORLDS.length).toBe(6);
    expect(new Set(RUNNER_WORLDS.map((w) => w.slug)).size).toBe(6);
    expect(new Set(RUNNER_WORLDS.map((w) => w.coinLabel)).size).toBe(6);

    expect(RUNNER_LEVELS.length).toBe(30);
    expect(new Set(RUNNER_LEVELS.map((l) => l.id)).size).toBe(30);
    expect(new Set(RUNNER_LEVELS.map((l) => l.name)).size).toBe(30);

    for (const w of RUNNER_WORLDS) {
      const levels = getLevelsByWorld(w.id);
      expect(levels.length).toBe(5);
      for (const lvl of levels) {
        expect(lvl.obstaclePool.length).toBeGreaterThanOrEqual(2);
        expect(lvl.missions.length).toBe(3);
        expect(lvl.rewards.xp).toBeGreaterThan(0);
        expect(lvl.rewards.bonusCoins).toBeGreaterThan(0);
      }
    }

    // Progressive difficulty scaling from World 1 to World 6
    expect(RUNNER_LEVELS[0].baseSpeed).toBeLessThan(RUNNER_LEVELS[29].baseSpeed);
    expect(RUNNER_LEVELS[0].targetDistance).toBeLessThan(RUNNER_LEVELS[29].targetDistance);
    expect(RUNNER_LEVELS[0].obstacleDensity).toBeLessThan(RUNNER_LEVELS[29].obstacleDensity);
    expect(RUNNER_LEVELS[29].name).toBe('The Last Horizon');

    // 6 Robot Skins starting with Classic Blue free
    expect(ROBOT_SKINS.length).toBe(6);
    expect(ROBOT_SKINS[0].id).toBe('classic-blue');
    expect(ROBOT_SKINS[0].costCoins).toBe(0);
  });

  it('enforces sequential level unlocking and fails without unlocking next level', () => {
    const prog = new ProgressionManager();
    expect(prog.isWorldUnlocked(1)).toBe(true);
    expect(prog.isWorldUnlocked(2)).toBe(false);
    expect(prog.isLevelUnlocked(1)).toBe(true);
    expect(prog.isLevelUnlocked(2)).toBe(false);

    // Fail Level 1
    const fail = prog.evaluateAndRecordRun({
      level: RUNNER_LEVELS[0],
      distance: 150,
      coins: 4,
      score: 190,
      jumpsCleared: 1,
      slidesCleared: 0,
      crashed: true,
      crashReason: 'Crashed into a track barrier',
    });
    expect(fail.completedTarget).toBe(false);
    expect(fail.starsEarned).toBe(0);
    expect(fail.unlockedNextLevel).toBeUndefined();
    expect(prog.isLevelUnlocked(2)).toBe(false);

    // Clear Levels 1..5 to unlock World 2 (Level 6)
    for (let i = 0; i < 5; i++) {
      const lvl = RUNNER_LEVELS[i];
      const res = prog.evaluateAndRecordRun({
        level: lvl,
        distance: lvl.targetDistance + 80,
        coins: 30,
        score: lvl.starThresholds[2] + 50,
        jumpsCleared: 10,
        slidesCleared: 10,
        crashed: true,
      });
      expect(res.completedTarget).toBe(true);
      expect(res.starsEarned).toBe(3);
      expect(res.unlockedNextLevel?.id).toBe(lvl.id + 1);
      if (lvl.id === 5) {
        expect(res.unlockedAchievement?.id).toBe('world-1-clear');
      }
    }

    expect(prog.getWorldCompletedCount(1)).toBe(5);
    expect(prog.getWorldStars(1)).toBe(15);
    expect(prog.isWorldUnlocked(2)).toBe(true);
    expect(prog.isLevelUnlocked(6)).toBe(true);
    expect(prog.isLevelUnlocked(7)).toBe(false);
    expect(prog.getState().playerLevel).toBeGreaterThanOrEqual(2);
  });

  it('strictly gates robot skins by both required cleared level and wallet coins', () => {
    const prog = new ProgressionManager();
    // Cannot buy Neon Purple without clearing Level 5 or having 400 coins
    expect(prog.canUnlockSkin('neon-purple').canBuy).toBe(false);
    expect(prog.unlockOrSelectSkin('neon-purple').ok).toBe(false);

    // Clear Levels 1..5 with plenty of coins
    for (let i = 0; i < 5; i++) {
      const lvl = RUNNER_LEVELS[i];
      prog.evaluateAndRecordRun({
        level: lvl,
        distance: lvl.targetDistance + 40,
        coins: 60,
        score: lvl.starThresholds[1],
        jumpsCleared: 10,
        slidesCleared: 10,
        crashed: true,
      });
    }

    // Now Level 5 cleared + coins >= 400 -> Neon Purple unlockable
    expect(prog.canUnlockSkin('neon-purple').canBuy).toBe(true);
    const buy = prog.unlockOrSelectSkin('neon-purple');
    expect(buy.ok).toBe(true);
    expect(buy.bought).toBe(true);
    expect(prog.getState().selectedSkinId).toBe('neon-purple');

    // Lava Core still locked until Level 10 cleared
    expect(prog.canUnlockSkin('lava-core-bot').canBuy).toBe(false);
    expect(prog.canUnlockSkin('lava-core-bot').reason).toBe('Clear Level 10');
    expect(prog.unlockOrSelectSkin('lava-core-bot').ok).toBe(false);

    // Golden Elite locked until Level 20 cleared
    expect(prog.canUnlockSkin('golden-elite').canBuy).toBe(false);
    expect(prog.canUnlockSkin('golden-elite').reason).toBe('Clear Level 20');
  });
});
