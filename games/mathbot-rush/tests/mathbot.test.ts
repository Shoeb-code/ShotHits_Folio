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
  NEXT_CHALLENGE_INTERVAL_SEC,
  ProgressManager,
  ROBOT_SKINS,
  RobotCharacter,
  getLevelsByWorld,
  getWorldForLevel,
  resolveQuestionTimeSec,
  validateQuestionIntegrity,
  type DifficultyTier,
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

describe('MathBot Rush 3D — Unmirrored Text, Continuous Running & 7.5s / >=10s Timers', () => {
  it('validates all 11 math operations across 6 difficulty tiers with distinct answers and explanations', () => {
    const gen = new MathGenerator();
    for (const { id: topic } of ALL_MATH_TOPICS) {
      for (let tier = 1 as DifficultyTier; tier <= 6; tier = (tier + 1) as DifficultyTier) {
        for (let sample = 0; sample < 6; sample++) {
          const q = gen.generate([topic], tier);
          expect(validateQuestionIntegrity(q)).toBe(true);
          expect(q.explanation.length).toBeGreaterThan(8);
        }
      }
    }
  });

  it('guarantees >=10s calculation windows and 7.5s running intervals across all 30 levels', () => {
    expect(MIN_QUESTION_TIME_SEC).toBe(10);
    expect(NEXT_CHALLENGE_INTERVAL_SEC).toBe(7.5);
    expect(MATH_WORLDS).toHaveLength(6);
    expect(MATH_LEVELS).toHaveLength(30);
    for (let w = 1; w <= 6; w++) {
      expect(getLevelsByWorld(w)).toHaveLength(5);
    }
    for (const lvl of MATH_LEVELS) {
      expect(lvl.questionTimeSec).toBeGreaterThanOrEqual(10);
      expect(resolveQuestionTimeSec(lvl, 0)).toBeGreaterThanOrEqual(10);
      expect(resolveQuestionTimeSec(lvl, 10)).toBe(10);
    }
  });

  it('keeps robot continuously running during challenges, schedules questions every 7.5s, and preserves full >=10s answer windows', () => {
    const gen = new MathGenerator();
    const lvl = MATH_LEVELS[0]; // Beginner: 15s calculation window
    const q1 = gen.generate(['addition'], 1);
    const q2 = gen.generate(['subtraction'], 1);

    const sim = new MathRunnerSimulation('adventure', lvl, [q1, q2], [], [], [], 0, 2.0);
    expect(sim.phase).toBe('running');

    // Run 2.0s until Challenge 1 activates
    for (let i = 0; i < 125 && sim.phase === 'running'; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.phase).toBe('challenge');
    expect(sim.activeQuestion?.id).toBe(q1.id);
    expect(sim.questionTimeRemainingSec).toBe(15);

    const zChallengeStart = sim.z;

    // Robot MUST continue running forward continuously while player calculates for 10 full seconds!
    for (let i = 0; i < 10 * 60; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.speed).toBeGreaterThan(5);
    expect(sim.z).toBeGreaterThan(zChallengeStart + 70);
    expect(sim.phase).toBe('challenge'); // Still Q1 — never skipped before full 15s expires!
    expect(sim.activeQuestion?.id).toBe(q1.id);
    expect(sim.questionTimeRemainingSec).toBeCloseTo(5.0, 1);

    // Finish remaining 5s unanswered -> transitions to portal_travel, then back to 7.5s running interval
    for (let i = 0; i < 6 * 60 && sim.phase === 'challenge'; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.phase).toBe('portal_travel');
    expect(sim.unansweredCount).toBe(1);

    for (let i = 0; i < 120 && sim.phase === 'portal_travel'; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.phase).toBe('running');
    expect(sim.challengeCooldownSec).toBeCloseTo(7.5, 1);
    expect(sim.activeQuestion).toBeNull();

    // Verify Question 2 activates after ~7.5 seconds of continuous running
    for (let i = 0; i < 455 && sim.phase === 'running'; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.phase).toBe('challenge');
    expect(sim.activeQuestion?.id).toBe(q2.id);

    // Early correct answer triggers portal_travel without stopping robot
    const evs: ReturnType<MathRunnerSimulation['stepFixed']> = [];
    expect(sim.submitAnswer(q2.correctIndex, evs)).toBe(true);
    expect(evs.some((e) => e.type === 'correct')).toBe(true);
    expect(sim.phase).toBe('portal_travel');
    expect(sim.speed).toBeGreaterThan(5);
    // Repeated submit blocked cleanly (no duplicate/overlapping event)
    expect(sim.submitAnswer(q2.correctIndex, evs)).toBe(false);

    // Pass portal -> finish portal spawns -> reach finish cleanly
    for (let i = 0; i < 600 && !sim.finished; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.finished).toBe(true);
    expect(sim.won).toBe(true);
  });

  it('handles boss Sanctum sequential questions while running and completes level', () => {
    const gen = new MathGenerator();
    const lvl = MATH_LEVELS[14];
    const q0 = gen.generate(['fractions'], 3);
    const bossQs = [gen.generate(['fractions'], 3), gen.generate(['mixed'], 3)];

    const sim = new MathRunnerSimulation('adventure', lvl, [q0], [], [], bossQs, 0, 0.5);

    for (let i = 0; i < 1200 && !sim.finished; i++) {
      if (sim.phase === 'challenge' && sim.activeQuestion) {
        sim.submitAnswer(sim.activeQuestion.correctIndex, []);
      }
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.finished).toBe(true);
    expect(sim.won).toBe(true);
    expect(sim.bossQuestionsRemaining).toBe(0);
    expect(sim.correctCount).toBe(3);
  });

  it('renders upright unmirrored 3D hologram and portal text planes, continuous running animation, and cleans up resources', () => {
    withMockCanvas(() => {
      const engine = new NullEngine();
      const scene = new Scene(engine);
      const course = new CourseManager(scene, false);
      const robot = new RobotCharacter(scene, course.shadowGen);
      const gen = new MathGenerator();

      for (let w = 0; w < 6; w++) {
        const lvl = MATH_LEVELS[w * 5 + 4];
        const world = getWorldForLevel(lvl.id);
        course.buildWorld(world, lvl);
        const q = gen.generate(lvl.topics, lvl.difficulty);
        course.showChallengeGate(q, 24);

        const infos = course.getTextPlanesDiagnostics();
        expect(infos).toHaveLength(4); // 1 holographic question board + 3 portal discs
        for (const info of infos) {
          expect(info.rotY).toBe(0); // Never rotated 180° (no mirroring!)
          expect(info.scaleX).toBeGreaterThan(0);
          expect(info.scaleY).toBeGreaterThan(0);
          expect(info.uScale).toBe(1);
          expect(info.vScale).toBe(1);
        }
        expect(course.worldRoot.position.length()).toBe(0);
        expect(course.courseRoot.rotation.length()).toBe(0);
      }

      // Continuous running frames remain synchronized in 'running' state without reverting to 'walking'
      robot.setAnimationState('running', 1);
      for (let i = 0; i < 60; i++) {
        robot.updateVisual(FIXED_DT, new Vector3(0, 0, i * 0.2), 0.1, 11.5, true, 0);
        expect(robot.getAnimationState()).toBe('running');
      }

      robot.applySkin(ROBOT_SKINS[2]);
      course.markGateOutcome(1, 1, true);
      course.update(FIXED_DT, 1.0, 200); // Exercises chunk recycling too

      robot.dispose();
      course.dispose();
      scene.dispose();
      engine.dispose();
    });
  });

  it('unlocks all 30 levels sequentially and persists coins/XP/skins', () => {
    const pm = new ProgressManager();
    for (const lvl of MATH_LEVELS) {
      const world = getWorldForLevel(lvl.id);
      pm.recordRunCompletion({
        mode: 'adventure',
        level: lvl,
        world,
        won: true,
        score: lvl.starThresholds[2] + 50,
        correctCount: lvl.gateCount,
        wrongCount: 0,
        unansweredCount: 0,
        bestCombo: lvl.gateCount,
        elapsedSec: 50,
        coinsCollected: 25,
      });
    }
    expect(pm.getProgress().unlockedLevelId).toBe(30);
    expect(pm.unlockAndSelectSkin('nova_gold').ok).toBe(true);
  });
});
