import { NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import {
  ALL_MATH_TOPICS,
  CourseManager,
  FIXED_DT,
  MATH_LEVELS,
  MATH_WORLDS,
  MathGenerator,
  MathRunnerSimulation,
  ProgressManager,
  ROBOT_SKINS,
  RobotCharacter,
  getLevelsByWorld,
  getWorldForLevel,
  validateQuestionIntegrity,
  type DifficultyTier,
  type RobotAnimationState,
} from '../src/index';

describe('MathBot Rush 3D — Math Generator, Modes, Progression & Babylon Engine', () => {
  it('validates all 11 math operations across all 6 difficulty tiers without bad answers or duplicates', () => {
    const gen = new MathGenerator();
    for (const { id: topic } of ALL_MATH_TOPICS) {
      for (let tier = 1 as DifficultyTier; tier <= 6; tier = (tier + 1) as DifficultyTier) {
        for (let sample = 0; sample < 8; sample++) {
          const q = gen.generate([topic], tier);
          expect(validateQuestionIntegrity(q)).toBe(true);
          expect(q.topic).toBe(topic);
          expect(q.difficulty).toBe(tier);
        }
      }
    }

    // Ensure history buffer avoids immediate exact repeats
    gen.resetHistory();
    const seenKeys = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const q = gen.generate(['multiplication'], 3);
      expect(seenKeys.has(q.key)).toBe(false);
      seenKeys.add(q.key);
    }
  });

  it('defines 6 themed worlds and 30 progressively unlocking levels with varied mechanics and bosses', () => {
    expect(MATH_WORLDS).toHaveLength(6);
    expect(MATH_LEVELS).toHaveLength(30);

    for (let w = 1; w <= 6; w++) {
      const levels = getLevelsByWorld(w);
      expect(levels).toHaveLength(5);
    }

    expect(MATH_WORLDS[0].name).toBe('Neon Academy');
    expect(MATH_WORLDS[5].name).toBe('Final Math Dimension');
    expect(MATH_LEVELS[0].targetScore).toBeLessThan(MATH_LEVELS[29].targetScore);
    expect(MATH_LEVELS.some((l) => l.bossQuestions >= 3)).toBe(true);
    expect(MATH_LEVELS[29].bossQuestions).toBe(5);
  });

  it('runs Quick Math 60s timer, Time Attack +2.5s streak bonus, and untimed Practice mode accurately', () => {
    const gen = new MathGenerator();
    const lvl = MATH_LEVELS[0];
    const qs = Array.from({ length: 10 }, () => gen.generate(['addition'], 1));

    // Quick Math 60s timer accuracy
    const quickSim = new MathRunnerSimulation(
      'quick_math',
      lvl,
      qs.map((q, i) => ({ z: 25 + i * 30, question: q, resolved: false, isBonusShortcut: false })),
      [],
      [],
      [],
      2000,
      0
    );
    expect(quickSim.timeRemainingSec).toBe(60);
    for (let i = 0; i < 60 * 60 + 5; i++) {
      quickSim.stepFixed(FIXED_DT);
      if (quickSim.finished) break;
    }
    expect(quickSim.finished).toBe(true);
    expect(quickSim.won).toBe(true);
    expect(quickSim.timeRemainingSec).toBe(0);
    expect(quickSim.elapsedSec).toBeCloseTo(60, 0);

    // Time Attack adds +2.5s on correct answer & builds combo multipliers
    const taQ = gen.generate(['addition'], 2);
    const taSim = new MathRunnerSimulation(
      'time_attack',
      lvl,
      [{ z: 10, question: taQ, resolved: false, isBonusShortcut: false }],
      [],
      [],
      [],
      100,
      0
    );
    taSim.timeRemainingSec = 30;
    const evs: ReturnType<MathRunnerSimulation['stepFixed']> = [];
    taSim.submitLaneChoice(taQ.correctIndex, evs);
    expect(evs.some((e) => e.type === 'correct')).toBe(true);
    expect(taSim.timeRemainingSec).toBe(32.5);
    expect(taSim.combo).toBe(1);

    // Practice mode never loses on wrong answers and keeps timeRemainingSec null
    const pracQ = gen.generate(['algebra'], 3);
    const pracSim = new MathRunnerSimulation(
      'practice',
      lvl,
      [{ z: 10, question: pracQ, resolved: false, isBonusShortcut: false }],
      [],
      [],
      [],
      100,
      0
    );
    expect(pracSim.timeRemainingSec).toBeNull();
    const wrongLane = ((pracQ.correctIndex + 1) % 3) as 0 | 1 | 2;
    const pEvs: ReturnType<MathRunnerSimulation['stepFixed']> = [];
    pracSim.submitLaneChoice(wrongLane, pEvs);
    expect(pEvs.some((e) => e.type === 'wrong')).toBe(true);
    expect(pracSim.energy).toBe(100);
    expect(pracSim.finished).toBe(false);
  });

  it('handles combo multipliers, barrier jumps, checkpoints, and multi-equation Boss Core battles', () => {
    const gen = new MathGenerator();
    const lvl = MATH_LEVELS[14]; // World 3 boss level
    const gQ = gen.generate(['fractions'], 3);
    const bossQs = [gen.generate(['fractions'], 3), gen.generate(['percentages'], 3), gen.generate(['mixed'], 3)];

    const sim = new MathRunnerSimulation(
      'adventure',
      lvl,
      [{ z: 20, question: gQ, resolved: false, isBonusShortcut: true }],
      [{ id: 1, x: 0, y: 0.95, z: 10, isCrystal: true, collected: false }],
      [{ z: 14, lane: 1, hit: false }],
      [{ index: 1, z: 24, activated: false }],
      70,
      46,
      bossQs
    );

    // Step through crystal + jump barrier + bonus gate + checkpoint into Boss Core
    for (let step = 0; step < 300; step++) {
      const wantJump = Math.abs(sim.z - 12.2) < 0.8;
      if (Math.abs(sim.z - 19) < 1.2 && !sim.gates[0].resolved) {
        sim.setTargetLane(gQ.correctIndex);
      }
      sim.stepFixed(FIXED_DT, { jumpRequested: wantJump });
      if (sim.bossActive) break;
    }

    expect(sim.coins[0].collected).toBe(true);
    expect(sim.barriers[0].hit).toBe(false); // Cleared via jump!
    expect(sim.gates[0].resolved).toBe(true);
    expect(sim.checkpoints[0].activated).toBe(true);
    expect(sim.bossActive).toBe(true);

    // Solve all 3 Boss equations sequentially
    for (const bq of bossQs) {
      const bEvs: ReturnType<MathRunnerSimulation['stepFixed']> = [];
      sim.submitLaneChoice(bq.correctIndex, bEvs);
      expect(bEvs.some((e) => e.type === 'boss_hit')).toBe(true);
    }
    expect(sim.bossActive).toBe(false);
    expect(sim.bossQuestionsRemaining).toBe(0);
    expect(sim.combo).toBe(4);
    expect(sim.getMultiplier()).toBe(2);

    // Reach finish portal
    for (let i = 0; i < 200 && !sim.finished; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.finished).toBe(true);
    expect(sim.won).toBe(true);
  });

  it('persists XP, coins, 3-star completion, sequential level unlocks, and unlockable robot skins', () => {
    const pm = new ProgressManager();
    const lvl1 = MATH_LEVELS[0];
    const w1 = getWorldForLevel(lvl1.id);

    const summary = pm.recordRunCompletion({
      mode: 'adventure',
      level: lvl1,
      world: w1,
      won: true,
      score: lvl1.starThresholds[2] + 150,
      correctCount: 8,
      wrongCount: 0,
      bestCombo: 8,
      elapsedSec: 32.4,
      coinsCollected: 160,
    });

    expect(summary.starsEarned).toBe(3);
    expect(summary.nextLevelUnlocked).toBe(2);
    expect(pm.getProgress().unlockedLevelId).toBe(2);
    expect(pm.getProgress().xp).toBeGreaterThan(0);

    // Unlock Solar Amber (150 coins) and fail Nova Gold (1000 coins) when short on coins
    const solarRes = pm.unlockAndSelectSkin('solar_amber');
    expect(solarRes.ok).toBe(true);
    expect(pm.getProgress().selectedSkin).toBe('solar_amber');

    const novaRes = pm.unlockAndSelectSkin('nova_gold');
    expect(novaRes.ok).toBe(false);
  });

  it('renders Babylon.js NullEngine 3D world, cycles all 10 robot animations, pools particles, and disposes cleanly', () => {
    const prevOffscreen = (globalThis as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas;
    (globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas = class MockOffscreenCanvas {
      width: number;
      height: number;
      constructor(w = 256, h = 256) {
        this.width = w;
        this.height = h;
      }
      getContext() {
        return {
          fillStyle: '',
          strokeStyle: '',
          lineWidth: 1,
          lineCap: 'round',
          font: '',
          textAlign: 'center',
          textBaseline: 'middle',
          fillRect() {},
          strokeRect() {},
          clearRect() {},
          fillText() {},
          beginPath() {},
          moveTo() {},
          lineTo() {},
          quadraticCurveTo() {},
          arc() {},
          ellipse() {},
          stroke() {},
          fill() {},
          createRadialGradient: () => ({ addColorStop() {} }),
        };
      }
    };

    try {
      const engine = new NullEngine();
      const scene = new Scene(engine);
      const course = new CourseManager(scene, false);
      const robot = new RobotCharacter(scene, course.shadowGen);
      const gen = new MathGenerator();
      const lvl = MATH_LEVELS[14];
      const world = getWorldForLevel(lvl.id);
      const qs = Array.from({ length: lvl.gateCount }, () => gen.generate(lvl.topics, lvl.difficulty));

      course.buildCourse(world, lvl, qs);
      expect(course.worldRoot.position.length()).toBe(0);
      expect(course.courseRoot.rotation.length()).toBe(0);
      expect(course.gates).toHaveLength(lvl.gateCount);

      const allAnims: RobotAnimationState[] = [
        'idle',
        'running',
        'jumping',
        'landing',
        'celebrating',
        'thinking',
        'correct',
        'wrong',
        'winning',
        'losing',
      ];
      for (const anim of allAnims) {
        robot.setAnimationState(anim, 0.5);
        robot.updateVisual(FIXED_DT, new Vector3(0, 0, 5), 0.5, 10, true, 0);
        expect(robot.getAnimationState()).toBe(anim);
      }

      robot.applySkin(ROBOT_SKINS[2]);
      course.shatterBossRing();
      course.update(FIXED_DT, 1.0);

      robot.dispose();
      course.dispose();
      scene.dispose();
      engine.dispose();
    } finally {
      (globalThis as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas = prevOffscreen;
    }
  });
});
