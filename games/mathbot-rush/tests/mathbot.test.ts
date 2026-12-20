import { NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import {
  ALL_MATH_TOPICS,
  CourseManager,
  FIXED_DT,
  MATH_LEVELS,
  MATH_WORLDS,
  MIN_QUESTION_TIME_SEC,
  MathGenerator,
  MathRunnerSimulation,
  ProgressManager,
  ROBOT_SKINS,
  RobotCharacter,
  getLevelsByWorld,
  getWorldForLevel,
  resolveQuestionTimeSec,
  validateQuestionIntegrity,
  type DifficultyTier,
  type RobotAnimationState,
} from '../src/index';

function withMockCanvas<T>(fn: () => T): T {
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
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
      };
    }
  };
  try {
    return fn();
  } finally {
    (globalThis as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas = prevOffscreen;
  }
}

describe('MathBot Rush 3D — 10s+ Per-Question Timers, Adventure Arenas & 30-Level Progression', () => {
  it('validates all 11 math operations across all 6 difficulty tiers with distinct answers and explanations', () => {
    const gen = new MathGenerator();
    for (const { id: topic } of ALL_MATH_TOPICS) {
      for (let tier = 1 as DifficultyTier; tier <= 6; tier = (tier + 1) as DifficultyTier) {
        for (let sample = 0; sample < 6; sample++) {
          const q = gen.generate([topic], tier);
          expect(validateQuestionIntegrity(q)).toBe(true);
          expect(q.challengeType.length).toBeGreaterThan(3);
          expect(q.explanation.length).toBeGreaterThan(8);
        }
      }
    }
  });

  it('guarantees at least 10 seconds per calculation across all 30 levels and custom overrides', () => {
    expect(MIN_QUESTION_TIME_SEC).toBe(10);
    expect(MATH_WORLDS).toHaveLength(6);
    expect(MATH_LEVELS).toHaveLength(30);

    for (let w = 1; w <= 6; w++) {
      expect(getLevelsByWorld(w)).toHaveLength(5);
    }

    for (const lvl of MATH_LEVELS) {
      expect(lvl.questionTimeSec).toBeGreaterThanOrEqual(10);
      expect(resolveQuestionTimeSec(lvl, 0)).toBeGreaterThanOrEqual(10);
      expect(resolveQuestionTimeSec(lvl, 10)).toBe(10);
      expect(resolveQuestionTimeSec(lvl, 25)).toBe(25);
    }
    expect(MATH_LEVELS[0].questionTimeSec).toBe(15); // Beginner
    expect(MATH_LEVELS[5].questionTimeSec).toBe(12); // Easy
    expect(MATH_LEVELS[10].questionTimeSec).toBe(15); // Intermediate
    expect(MATH_LEVELS[15].questionTimeSec).toBe(20); // Advanced
    expect(MATH_LEVELS[25].questionTimeSec).toBe(25); // Expert
  });

  it('enforces full >=10s countdown before expiring unanswered and supports immediate early answers without overlap', () => {
    const gen = new MathGenerator();
    const lvl = MATH_LEVELS[0]; // Beginner: 15s per question
    const q1 = gen.generate(['addition'], 1);
    const q2 = gen.generate(['subtraction'], 1);

    const sim = new MathRunnerSimulation(
      'adventure',
      lvl,
      [
        { index: 0, stopZ: 10, portalZ: 19, question: q1, resolved: false, isBonusShortcut: false },
        { index: 1, stopZ: 54, portalZ: 63, question: q2, resolved: false, isBonusShortcut: false },
      ],
      [],
      [],
      [],
      100,
      0
    );

    // Step across skybridge until Arena 0 challenge begins
    for (let i = 0; i < 120 && sim.phase === 'exploring'; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.phase).toBe('challenge');
    expect(sim.getCameraMode()).toBe('challenge');
    expect(sim.questionTimeRemainingSec).toBe(15);
    expect(sim.getCurrentQuestion()?.id).toBe(q1.id);

    // After 10.0 seconds, q1 MUST STILL be active (never auto-skipped early!)
    for (let i = 0; i < 10 * 60; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.phase).toBe('challenge');
    expect(sim.getCurrentQuestion()?.id).toBe(q1.id);
    expect(sim.questionTimeRemainingSec).toBeCloseTo(5.0, 1);

    // Let the remaining 5.0 seconds expire -> only now marked unanswered & shows explanation feedback
    for (let i = 0; i < 5 * 60 + 4; i++) {
      sim.stepFixed(FIXED_DT);
      if (sim.phase === 'feedback') break;
    }
    expect(sim.phase).toBe('feedback');
    expect(sim.unansweredCount).toBe(1);
    expect(sim.arenas[0].resolved).toBe(true);

    // Travel through portal to Arena 1 and answer immediately before countdown finishes!
    for (let i = 0; i < 600 && sim.phase !== 'challenge'; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.phase).toBe('challenge');
    expect(sim.getCurrentQuestion()?.id).toBe(q2.id);
    expect(sim.questionTimeRemainingSec).toBe(15);

    const ansEvs: ReturnType<MathRunnerSimulation['stepFixed']> = [];
    const submitted = sim.submitAnswer(q2.correctIndex, ansEvs);
    expect(submitted).toBe(true);
    expect(ansEvs.some((e) => e.type === 'correct')).toBe(true);
    expect(sim.phase).toBe('feedback');
    expect(sim.score).toBeGreaterThan(0);
    expect(sim.xpEarnedInRun).toBeGreaterThan(0);
    // Double submit on same challenge is blocked cleanly (no question overlap!)
    expect(sim.submitAnswer(q2.correctIndex, ansEvs)).toBe(false);
  });

  it('handles boss Sanctum multi-equation sequences cleanly and reaches Finish Sanctuary', () => {
    const gen = new MathGenerator();
    const lvl = MATH_LEVELS[14]; // World 3 Boss
    const q0 = gen.generate(['fractions'], 3);
    const bossQs = [gen.generate(['fractions'], 3), gen.generate(['percentages'], 3), gen.generate(['mixed'], 3)];

    const sim = new MathRunnerSimulation(
      'adventure',
      lvl,
      [{ index: 0, stopZ: 12, portalZ: 21, question: q0, resolved: false, isBonusShortcut: true }],
      [{ id: 1, x: 0, y: 1.0, z: 6, isCrystal: true, collected: false }],
      [],
      [{ index: 1, z: 25, activated: false }],
      72,
      46,
      bossQs
    );

    // Reach Arena 0 -> answer correctly -> pass checkpoint -> trigger Boss Sanctum
    for (let i = 0; i < 600; i++) {
      if (sim.phase === 'challenge' && !sim.bossActive) {
        sim.submitAnswer(q0.correctIndex, []);
      }
      sim.stepFixed(FIXED_DT);
      if (sim.bossActive) break;
    }

    expect(sim.coins[0].collected).toBe(true);
    expect(sim.checkpoints[0].activated).toBe(true);
    expect(sim.bossActive).toBe(true);
    expect(sim.phase).toBe('challenge');
    expect(sim.questionTimeRemainingSec).toBe(lvl.questionTimeSec);

    // Solve all 3 Boss questions cleanly
    for (let b = 0; b < bossQs.length; b++) {
      expect(sim.phase).toBe('challenge');
      const bEvs: ReturnType<MathRunnerSimulation['stepFixed']> = [];
      sim.submitAnswer(bossQs[b].correctIndex, bEvs);
      expect(bEvs.some((e) => e.type === 'boss_hit')).toBe(true);
      // Advance past feedback timer
      for (let f = 0; f < 120 && sim.phase === 'feedback'; f++) {
        sim.stepFixed(FIXED_DT);
      }
    }

    expect(sim.bossActive).toBe(false);
    expect(sim.bossQuestionsRemaining).toBe(0);

    for (let i = 0; i < 400 && !sim.finished; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.finished).toBe(true);
    expect(sim.won).toBe(true);
  });

  it('unlocks all 30 levels sequentially through valid completion and persists skins/coins/XP', () => {
    const pm = new ProgressManager();
    for (const lvl of MATH_LEVELS) {
      const world = getWorldForLevel(lvl.id);
      const summary = pm.recordRunCompletion({
        mode: 'adventure',
        level: lvl,
        world,
        won: true,
        score: lvl.starThresholds[2] + 50,
        correctCount: lvl.gateCount,
        wrongCount: 0,
        unansweredCount: 0,
        bestCombo: lvl.gateCount,
        elapsedSec: 45,
        coinsCollected: 20,
      });
      expect(summary.starsEarned).toBe(3);
      if (lvl.id < 30) {
        expect(summary.nextLevelUnlocked).toBe(lvl.id + 1);
      }
    }
    expect(pm.getProgress().unlockedLevelId).toBe(30);
    expect(Object.keys(pm.getProgress().levels)).toHaveLength(30);
    expect(pm.unlockAndSelectSkin('nova_gold').ok).toBe(true);
  });

  it('builds all 6 distinct 3D world environments, cycles all 11 robot animations, and disposes cleanly', () => {
    withMockCanvas(() => {
      const engine = new NullEngine();
      const scene = new Scene(engine);
      const course = new CourseManager(scene, false);
      const robot = new RobotCharacter(scene, course.shadowGen);
      const gen = new MathGenerator();

      // Build representative level from each of the 6 distinct themed worlds
      for (let w = 0; w < 6; w++) {
        const lvl = MATH_LEVELS[w * 5 + 4];
        const world = getWorldForLevel(lvl.id);
        const qs = Array.from({ length: lvl.gateCount }, () => gen.generate(lvl.topics, lvl.difficulty));
        course.buildCourse(world, lvl, qs);
        expect(course.arenas).toHaveLength(lvl.gateCount);
        expect(course.worldRoot.position.length()).toBe(0);
        expect(course.courseRoot.rotation.length()).toBe(0);
      }

      course.markArenaPortalOutcome(0, 1, true, 1);

      const allAnims: RobotAnimationState[] = [
        'idle',
        'walking',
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
        robot.updateVisual(FIXED_DT, new Vector3(0, 0, 5), 0.3, 6, true, 0);
        expect(robot.getAnimationState()).toBe(anim);
      }

      robot.applySkin(ROBOT_SKINS[1]);
      course.shatterBossRing();
      course.update(FIXED_DT, 1.0);

      robot.dispose();
      course.dispose();
      scene.dispose();
      engine.dispose();
    });
  });
});
