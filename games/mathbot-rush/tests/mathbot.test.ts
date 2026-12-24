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
  WorldMapManager,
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

describe('MathBot Rush 3D — High-Speed Runner, Static HUD Portals & Difficulty Tiers', () => {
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

  it('enforces difficulty answer windows (Beginner 8-10s, Intermediate 6-8s, Advanced 4-6s, Expert 3-5s) and fast base speeds', () => {
    expect(MIN_QUESTION_TIME_SEC).toBe(3);
    expect(NEXT_CHALLENGE_INTERVAL_SEC).toBe(2.6);
    expect(MATH_WORLDS).toHaveLength(6);
    expect(MATH_LEVELS).toHaveLength(30);
    for (let w = 1; w <= 6; w++) {
      expect(getLevelsByWorld(w)).toHaveLength(5);
    }
    for (const lvl of MATH_LEVELS) {
      expect(lvl.baseSpeed).toBeGreaterThanOrEqual(16.5);
      if (lvl.id <= 3) {
        expect(lvl.difficultyLabel).toBe('Beginner');
        expect(lvl.questionTimeSec).toBeGreaterThanOrEqual(8);
        expect(lvl.questionTimeSec).toBeLessThanOrEqual(10);
      } else if (lvl.id <= 6) {
        expect(lvl.difficultyLabel).toBe('Intermediate');
        expect(lvl.questionTimeSec).toBeGreaterThanOrEqual(6);
        expect(lvl.questionTimeSec).toBeLessThanOrEqual(8);
      } else if (lvl.id <= 10) {
        expect(lvl.difficultyLabel).toBe('Advanced');
        expect(lvl.questionTimeSec).toBeGreaterThanOrEqual(4);
        expect(lvl.questionTimeSec).toBeLessThanOrEqual(6);
      } else {
        expect(lvl.difficultyLabel).toBe('Expert');
        expect(lvl.questionTimeSec).toBeGreaterThanOrEqual(3);
        expect(lvl.questionTimeSec).toBeLessThanOrEqual(5);
      }
      expect(resolveQuestionTimeSec(lvl, 0)).toBe(lvl.questionTimeSec);
      expect(resolveQuestionTimeSec(lvl, 8)).toBe(8);
    }
  });

  it('keeps robot continuously running at high speed during challenges, progressively accelerates, and never overlaps questions', () => {
    const gen = new MathGenerator();
    const lvl = MATH_LEVELS[0]; // Beginner: 10s calculation window, 16.5 m/s baseSpeed
    const q1 = gen.generate(['addition'], 1);
    const q2 = gen.generate(['subtraction'], 1);

    const sim = new MathRunnerSimulation('adventure', lvl, [q1, q2], [], [], [], 0, 1.5);
    expect(sim.phase).toBe('running');
    expect(sim.speed).toBeGreaterThanOrEqual(16.5);

    // Run 1.5s until Challenge 1 activates
    for (let i = 0; i < 95 && sim.phase === 'running'; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.phase).toBe('challenge');
    expect(sim.activeQuestion?.id).toBe(q1.id);
    expect(sim.questionTimeRemainingSec).toBe(10);

    const zChallengeStart = sim.z;

    // Robot MUST continue running forward at high speed while player calculates for 6 full seconds!
    for (let i = 0; i < 6 * 60; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.speed).toBeGreaterThan(16);
    expect(sim.z).toBeGreaterThan(zChallengeStart + 95);
    expect(sim.phase).toBe('challenge'); // Still Q1 — never changes mid-round!
    expect(sim.activeQuestion?.id).toBe(q1.id);
    expect(sim.questionTimeRemainingSec).toBeCloseTo(4.0, 1);

    // Finish remaining 4s unanswered -> transitions to portal_travel, then back to 2.6s running interval
    for (let i = 0; i < 5 * 60 && sim.phase === 'challenge'; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.phase).toBe('portal_travel');
    expect(sim.unansweredCount).toBe(1);

    for (let i = 0; i < 120 && sim.phase === 'portal_travel'; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.phase).toBe('running');
    expect(sim.challengeCooldownSec).toBeCloseTo(NEXT_CHALLENGE_INTERVAL_SEC, 1);
    expect(sim.activeQuestion).toBeNull();

    // Verify Question 2 activates after ~2.6 seconds of continuous running
    for (let i = 0; i < 165 && sim.phase === 'running'; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.phase).toBe('challenge');
    expect(sim.activeQuestion?.id).toBe(q2.id);

    // Early correct answer triggers portal_travel + speed boost without stopping robot
    const speedBeforeAnswer = sim.speed;
    const evs: ReturnType<MathRunnerSimulation['stepFixed']> = [];
    expect(sim.submitAnswer(q2.correctIndex, evs)).toBe(true);
    expect(evs.some((e) => e.type === 'correct')).toBe(true);
    expect(sim.phase).toBe('portal_travel');
    sim.stepFixed(FIXED_DT);
    expect(sim.speed).toBeGreaterThan(speedBeforeAnswer);
    // Repeated submit blocked cleanly (no duplicate/overlapping event)
    expect(sim.submitAnswer(q2.correctIndex, evs)).toBe(false);

    // Pass portal -> finish portal spawns -> reach finish cleanly
    for (let i = 0; i < 600 && !sim.finished; i++) {
      sim.stepFixed(FIXED_DT);
    }
    expect(sim.finished).toBe(true);
    expect(sim.won).toBe(true);
  });

  it('handles boss Sanctum sequential questions (including timeouts) while running and completes level', () => {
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

    // Verify boss timeout advances cleanly without looping infinitely
    const simTimeout = new MathRunnerSimulation('adventure', lvl, [], [], [], [bossQs[0]], 3, 0.2);
    for (let i = 0; i < 900 && !simTimeout.finished; i++) {
      simTimeout.stepFixed(FIXED_DT);
    }
    expect(simTimeout.finished).toBe(true);
    expect(simTimeout.unansweredCount).toBe(1);
    expect(simTimeout.bossQuestionsRemaining).toBe(0);
  });

  it('renders 3 upright unmirrored 3D portal planes (question decoupled from 3D world), continuous running animation, and cleans up resources', () => {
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
        expect(infos).toHaveLength(3); // Only 3 portal answer discs in 3D; question is in static HUD!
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

      // Continuous running frames remain synchronized in 'running' state and fire stride footsteps
      robot.setAnimationState('running', 1);
      let footsteps = 0;
      for (let i = 0; i < 60; i++) {
        robot.updateVisual(FIXED_DT, new Vector3(0, 0, i * 0.3), 0.1, 18.5, true, 0, () => {
          footsteps += 1;
        });
        expect(robot.getAnimationState()).toBe('running');
      }
      expect(footsteps).toBeGreaterThan(2);

      robot.applySkin(ROBOT_SKINS[2]);
      course.setActiveLane(2, null);
      course.markGateOutcome(1, 1, true);
      course.update(FIXED_DT, 1.0, 200); // Exercises chunk recycling + shadow tracking + speed streaks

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

  it('supports lane switching, jumping, barrier collisions, coin pickups, and all 4 game modes', () => {
    const gen = new MathGenerator();
    const lvl = MATH_LEVELS[3]; // Level 4: Intermediate, 8s timer, barriers enabled
    const q1 = gen.generate(['addition'], 2);
    const q2 = gen.generate(['subtraction'], 2);

    const sim = new MathRunnerSimulation(
      'time_attack',
      lvl,
      [q1, q2],
      [{ id: 1, x: 0, y: 1.05, z: 3, isCrystal: true, collected: false }],
      [{ z: 5, lane: 0, hit: false }],
      [],
      0,
      0.5
    );

    const events: ReturnType<MathRunnerSimulation['stepFixed']> = [];
    // Lane switching
    expect(sim.lane).toBe(1);
    sim.shiftLane(-1);
    expect(sim.lane).toBe(0);
    sim.shiftLane(1);
    expect(sim.lane).toBe(1);

    // Run over crystal coin at z=3
    for (let i = 0; i < 40; i++) {
      events.push(...sim.stepFixed(FIXED_DT));
    }
    expect(events.some((e) => e.type === 'coin' && e.isCrystal)).toBe(true);
    expect(sim.coinsCollected).toBe(3);

    // Jump & land physics
    const jumpEvs: ReturnType<MathRunnerSimulation['stepFixed']> = [];
    sim.triggerJump(jumpEvs);
    expect(jumpEvs.some((e) => e.type === 'jump')).toBe(true);
    expect(sim.grounded).toBe(false);
    for (let i = 0; i < 60 && !sim.grounded; i++) {
      jumpEvs.push(...sim.stepFixed(FIXED_DT));
    }
    expect(sim.grounded).toBe(true);
    expect(jumpEvs.some((e) => e.type === 'land')).toBe(true);

    // Time Attack +3s bonus on correct answer
    while (sim.phase !== 'challenge') {
      sim.stepFixed(FIXED_DT);
    }
    const timeBefore = sim.modeTimerRemainingSec ?? 0;
    sim.submitAnswer(q1.correctIndex, []);
    expect((sim.modeTimerRemainingSec ?? 0) - timeBefore).toBeCloseTo(3, 1);

    // Practice mode has no countdown expiry
    const practiceSim = new MathRunnerSimulation('practice', lvl, [q1], [], [], [], 0, 0.1);
    for (let i = 0; i < 30; i++) practiceSim.stepFixed(FIXED_DT);
    expect(practiceSim.phase).toBe('challenge');
    for (let i = 0; i < 1200; i++) practiceSim.stepFixed(FIXED_DT);
    expect(practiceSim.phase).toBe('challenge');
    expect(practiceSim.unansweredCount).toBe(0);
  });

  it('builds 3D world map islands, 3D level monuments, and smooth decoupled sprint cadence', () => {
    withMockCanvas(() => {
      const engine = new NullEngine();
      const scene = new Scene(engine);
      const pm = new ProgressManager();
      const worldMap = new WorldMapManager(scene);
      const course = new CourseManager(scene, false);
      const robot = new RobotCharacter(scene, course.shadowGen);

      worldMap.syncState('menu', pm.getProgress(), 1, 1);
      worldMap.syncState('world_map', pm.getProgress(), 2, 6);
      const worldCam = worldMap.getSelectedWorldFocus();
      expect(worldCam.pos.z).toBeLessThan(worldCam.look.z);

      worldMap.syncState('level_select', pm.getProgress(), 1, 3);
      const levelCam = worldMap.getLevelPathwayCamera();
      expect(levelCam.pos.z).toBeLessThan(levelCam.look.z);
      expect(worldMap.getLevelIdAtIndex(2)).toBe(3);

      worldMap.setHover(2, 1);
      worldMap.update(FIXED_DT, 1.5);

      // High forward speed triggers sprinting state while stride footsteps stay athletic (not 2x speed)
      let sprintingFootsteps = 0;
      for (let i = 0; i < 60; i++) {
        robot.updateVisual(FIXED_DT, new Vector3(0, 0, i * 0.4), 0, 26.0, true, 0, () => {
          sprintingFootsteps += 1;
        });
      }
      expect(robot.getAnimationState()).toBe('sprinting');
      expect(sprintingFootsteps).toBeGreaterThanOrEqual(2);
      expect(sprintingFootsteps).toBeLessThanOrEqual(6);

      robot.dispose();
      worldMap.dispose();
      course.dispose();
      scene.dispose();
      engine.dispose();
    });
  });
});
