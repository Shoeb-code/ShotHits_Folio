import { resolveQuestionTimeSec } from '../config/levels.js';
import { LANE_X } from '../scene/CourseManager.js';
import type { AdventurePhase, CameraMode, GameMode, MathLevelConfig, MathQuestion } from '../types.js';

export const FIXED_DT = 1 / 60;

export interface SimInput {
  targetLane?: 0 | 1 | 2;
  jumpRequested?: boolean;
}

export interface SimEvent {
  type:
    | 'enter_challenge'
    | 'correct'
    | 'wrong'
    | 'unanswered_timeout'
    | 'portal_enter'
    | 'coin'
    | 'jump'
    | 'land'
    | 'checkpoint'
    | 'barrier'
    | 'boss_hit'
    | 'boss_clear'
    | 'finish'
    | 'mode_timeout';
  arenaIndex?: number;
  isCrystal?: boolean;
  isBonus?: boolean;
  question?: MathQuestion;
  chosenLane?: 0 | 1 | 2 | null;
  pointsAwarded?: number;
  coinsAwarded?: number;
  xpAwarded?: number;
}

export interface SimQuestionArena {
  index: number;
  stopZ: number;
  portalZ: number;
  question: MathQuestion;
  resolved: boolean;
  isBonusShortcut: boolean;
}

export interface SimCoin {
  id: number;
  x: number;
  y: number;
  z: number;
  isCrystal: boolean;
  collected: boolean;
}

export interface SimBarrier {
  z: number;
  lane: 0 | 1 | 2;
  hit: boolean;
}

export interface SimCheckpoint {
  index: number;
  z: number;
  activated: boolean;
}

export class MathRunnerSimulation {
  public phase: AdventurePhase = 'exploring';
  public lane: 0 | 1 | 2 = 1;
  public x = 0;
  public y = 0;
  public z = 0;
  public vy = 0;
  public lateralVel = 0;
  public speed = 0;
  public grounded = true;

  public score = 0;
  public xpEarnedInRun = 0;
  public combo = 0;
  public bestCombo = 0;
  public coinsCollected = 0;
  public correctCount = 0;
  public wrongCount = 0;
  public unansweredCount = 0;
  public elapsedSec = 0;

  // Per-question timer (guaranteed >= 10s!)
  public readonly questionTimeLimitSec: number;
  public questionTimeRemainingSec: number;

  // Optional arcade mode sprint timer (null in Adventure & Practice modes)
  public modeTimerRemainingSec: number | null = null;

  public activeArenaIdx = 0;
  public bossActive = false;
  public bossIndex = 0;
  public bossQuestionsRemaining = 0;
  public bossQuestionsTotal = 0;
  public activeBossQuestion: MathQuestion | null = null;

  public selectedPortal: 0 | 1 | 2 | null = null;
  public feedbackTimer = 0;
  public portalTravelTargetZ = 0;
  public stumbleTimer = 0;
  public checkpointZ = 0;

  public finished = false;
  public won = false;
  public finishReason = '';

  constructor(
    public readonly mode: GameMode,
    public readonly level: MathLevelConfig,
    public readonly arenas: SimQuestionArena[],
    public readonly coins: SimCoin[],
    public readonly barriers: SimBarrier[],
    public readonly checkpoints: SimCheckpoint[],
    public readonly finishZ: number,
    public readonly bossZ: number,
    public readonly bossQueue: MathQuestion[] = [],
    answerTimerOverrideSec: 0 | 10 | 12 | 15 | 20 | 25 = 0
  ) {
    this.speed = level.baseSpeed;
    this.questionTimeLimitSec = Math.max(10, resolveQuestionTimeSec(level, answerTimerOverrideSec));
    this.questionTimeRemainingSec = this.questionTimeLimitSec;
    this.bossQuestionsTotal = bossQueue.length;
    this.bossQuestionsRemaining = bossQueue.length;

    if (mode === 'quick_math') {
      this.modeTimerRemainingSec = 60;
    } else if (mode === 'time_attack') {
      this.modeTimerRemainingSec = 75;
    } else {
      this.modeTimerRemainingSec = null;
    }
  }

  public getCameraMode(): CameraMode {
    if (this.finished) return 'victory';
    if (this.phase === 'portal_travel') return 'portal';
    if (this.phase === 'challenge' || this.phase === 'feedback') return 'challenge';
    return 'explore';
  }

  public getMultiplier(): number {
    if (this.combo >= 10) return 5;
    if (this.combo >= 7) return 4;
    if (this.combo >= 4) return 3;
    if (this.combo >= 2) return 2;
    return 1;
  }

  public getAccuracyPct(): number {
    const total = this.correctCount + this.wrongCount + this.unansweredCount;
    return total > 0 ? Math.round((this.correctCount / total) * 100) : 100;
  }

  public getCurrentQuestion(): MathQuestion | null {
    if (this.bossActive && this.activeBossQuestion) {
      return this.activeBossQuestion;
    }
    const arena = this.arenas[this.activeArenaIdx];
    if (arena && (this.phase === 'challenge' || this.phase === 'feedback')) {
      return arena.question;
    }
    return null;
  }

  public setTargetLane(lane: 0 | 1 | 2): void {
    this.lane = lane;
  }

  public shiftLane(delta: -1 | 1): void {
    this.lane = Math.max(0, Math.min(2, this.lane + delta)) as 0 | 1 | 2;
  }

  public triggerJump(events: SimEvent[]): void {
    if (this.grounded && !this.finished && this.phase === 'exploring') {
      this.vy = 11.4;
      this.grounded = false;
      events.push({ type: 'jump' });
    }
  }

  /**
   * Immediately submits a portal selection for the active challenge (keyboard 1/2/3, 3D portal click, or tap).
   * Ignored cleanly if no challenge is currently open (never skips questions early!).
   */
  public submitAnswer(chosenLane: 0 | 1 | 2, events: SimEvent[]): boolean {
    if (this.finished || this.phase !== 'challenge') return false;

    const q = this.getCurrentQuestion();
    if (!q) return false;

    this.lane = chosenLane;
    this.selectedPortal = chosenLane;
    const isCorrect = chosenLane === q.correctIndex;

    if (this.bossActive) {
      this.resolveBossAnswer(chosenLane, isCorrect, q, events);
      return true;
    }

    const arena = this.arenas[this.activeArenaIdx];
    if (!arena || arena.resolved) return false;
    arena.resolved = true;

    if (isCorrect) {
      this.combo += 1;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.correctCount += 1;
      const mult = this.getMultiplier();
      // Reward accuracy + mild consistency bonus without punishing slower thinkers
      const basePts = arena.isBonusShortcut ? 200 : 140;
      const pts = basePts * mult;
      const coinsEarned = arena.isBonusShortcut ? 12 : 5;
      const xpEarned = 20 + mult * 5;
      this.score += pts;
      this.coinsCollected += coinsEarned;
      this.xpEarnedInRun += xpEarned;

      if (this.mode === 'time_attack' && this.modeTimerRemainingSec !== null) {
        this.modeTimerRemainingSec = Math.min(120, this.modeTimerRemainingSec + 3.0);
      }

      this.phase = 'feedback';
      this.feedbackTimer = 0.85;
      this.portalTravelTargetZ = arena.portalZ + 8.5;

      events.push({
        type: 'correct',
        arenaIndex: arena.index,
        isBonus: arena.isBonusShortcut,
        question: q,
        chosenLane,
        pointsAwarded: pts,
        coinsAwarded: coinsEarned,
        xpAwarded: xpEarned,
      });
    } else {
      this.combo = 0;
      this.wrongCount += 1;
      this.stumbleTimer = 0.9;
      this.phase = 'feedback';
      this.feedbackTimer = 2.0; // Comfortable time to read the explanation
      this.portalTravelTargetZ = arena.portalZ + 8.5;

      events.push({
        type: 'wrong',
        arenaIndex: arena.index,
        question: q,
        chosenLane,
      });
    }

    return true;
  }

  private resolveTimeoutUnanswered(events: SimEvent[]): void {
    const q = this.getCurrentQuestion();
    if (!q) return;

    this.combo = 0;
    this.unansweredCount += 1;
    this.selectedPortal = null;
    this.phase = 'feedback';
    this.feedbackTimer = 2.1;

    if (this.bossActive) {
      events.push({
        type: 'unanswered_timeout',
        question: q,
        chosenLane: null,
      });
      return;
    }

    const arena = this.arenas[this.activeArenaIdx];
    if (arena) {
      arena.resolved = true;
      this.portalTravelTargetZ = arena.portalZ + 8.5;
      events.push({
        type: 'unanswered_timeout',
        arenaIndex: arena.index,
        question: q,
        chosenLane: null,
      });
    }
  }

  private resolveBossAnswer(chosenLane: 0 | 1 | 2, isCorrect: boolean, q: MathQuestion, events: SimEvent[]): void {
    if (isCorrect) {
      this.combo += 1;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.correctCount += 1;
      const pts = 220 * this.getMultiplier();
      const coinsEarned = 8;
      const xpEarned = 35;
      this.score += pts;
      this.coinsCollected += coinsEarned;
      this.xpEarnedInRun += xpEarned;
      this.bossQuestionsRemaining = Math.max(0, this.bossQuestionsRemaining - 1);
      this.bossIndex += 1;
      this.phase = 'feedback';
      this.feedbackTimer = 0.95;

      events.push({
        type: 'boss_hit',
        question: q,
        chosenLane,
        pointsAwarded: pts,
        coinsAwarded: coinsEarned,
        xpAwarded: xpEarned,
      });

      if (this.bossQuestionsRemaining <= 0) {
        this.bossActive = false;
        this.activeBossQuestion = null;
        this.portalTravelTargetZ = this.finishZ;
        events.push({ type: 'boss_clear' });
      }
    } else {
      this.combo = 0;
      this.wrongCount += 1;
      this.stumbleTimer = 0.9;
      this.phase = 'feedback';
      this.feedbackTimer = 2.0;

      events.push({
        type: 'wrong',
        question: q,
        chosenLane,
      });
    }
  }

  public stepFixed(dt: number, input?: SimInput): SimEvent[] {
    const events: SimEvent[] = [];
    if (this.finished) return events;

    if (typeof input?.targetLane === 'number' && this.phase === 'exploring') {
      this.lane = input.targetLane;
    }
    if (input?.jumpRequested) {
      this.triggerJump(events);
    }

    this.elapsedSec += dt;

    // Optional arcade sprint clock (Quick Math / Time Attack)
    if (this.modeTimerRemainingSec !== null && this.phase !== 'hub' && this.phase !== 'results') {
      this.modeTimerRemainingSec = Math.max(0, this.modeTimerRemainingSec - dt);
      if (this.modeTimerRemainingSec === 0) {
        this.finished = true;
        this.won = true;
        this.phase = 'results';
        this.finishReason =
          this.mode === 'quick_math' ? 'Quick Math Sprint Complete!' : 'Time Attack Complete!';
        events.push({ type: 'mode_timeout' });
        return events;
      }
    }

    // Smooth lateral steering to lane target
    const targetX = LANE_X[this.lane];
    const diffX = targetX - this.x;
    this.lateralVel = diffX * 10.5;
    this.x += this.lateralVel * dt;

    // Vertical jump physics
    if (!this.grounded) {
      this.vy -= 28 * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
        this.grounded = true;
        events.push({ type: 'land' });
      }
    }

    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);

    // PHASE: CHALLENGE — MathBot stands in arena thinking while full >= 10s timer runs
    if (this.phase === 'challenge') {
      this.speed = 0;
      if (this.mode !== 'practice') {
        this.questionTimeRemainingSec = Math.max(0, this.questionTimeRemainingSec - dt);
        if (this.questionTimeRemainingSec === 0) {
          this.resolveTimeoutUnanswered(events);
        }
      }
      return events;
    }

    // PHASE: FEEDBACK — Show answer celebration / explanation before moving through portal
    if (this.phase === 'feedback') {
      this.speed = 0;
      this.feedbackTimer = Math.max(0, this.feedbackTimer - dt);
      if (this.feedbackTimer === 0) {
        if (this.bossActive) {
          // Load next Boss Seal equation with fresh >= 10s timer
          this.activeBossQuestion = this.bossQueue[this.bossIndex] ?? null;
          this.questionTimeRemainingSec = this.questionTimeLimitSec;
          this.selectedPortal = null;
          this.lane = 1;
          this.phase = 'challenge';
          events.push({ type: 'enter_challenge', question: this.activeBossQuestion ?? undefined });
        } else {
          this.phase = 'portal_travel';
          events.push({ type: 'portal_enter' });
        }
      }
      return events;
    }

    // PHASE: PORTAL_TRAVEL — Robot dashes cleanly through the activated 3D portal onto next bridge
    if (this.phase === 'portal_travel') {
      const dashSpeed = this.level.baseSpeed * 1.45;
      this.speed += (dashSpeed - this.speed) * Math.min(1, dt * 10);
      this.z += this.speed * dt;
      this.collectAlongPath(events);

      if (this.z >= this.portalTravelTargetZ) {
        this.lane = 1;
        this.selectedPortal = null;
        this.activeArenaIdx += 1;
        this.phase = 'exploring';
      }
      return events;
    }

    // PHASE: EXPLORING — Travel smoothly along the bridge toward next Arena Pad or Boss Sanctum
    const exploreSpeed = this.stumbleTimer > 0 ? this.level.baseSpeed * 0.55 : this.level.baseSpeed;
    this.speed += (exploreSpeed - this.speed) * Math.min(1, dt * 9);
    this.z += this.speed * dt;
    this.collectAlongPath(events);

    // Trigger next Challenge Arena when reaching its stop pad
    const nextArena = this.arenas[this.activeArenaIdx];
    if (nextArena && !nextArena.resolved && this.z >= nextArena.stopZ) {
      this.z = nextArena.stopZ;
      this.speed = 0;
      this.lane = 1;
      this.selectedPortal = null;
      this.questionTimeRemainingSec = this.questionTimeLimitSec;
      this.phase = 'challenge';
      events.push({
        type: 'enter_challenge',
        arenaIndex: nextArena.index,
        question: nextArena.question,
      });
      return events;
    }

    // Trigger Boss Sanctum Challenge if boss seals remain
    if (
      this.mode === 'adventure' &&
      !this.bossActive &&
      this.bossQuestionsRemaining > 0 &&
      this.bossZ > 0 &&
      this.z >= this.bossZ - 9.5
    ) {
      this.bossActive = true;
      this.z = this.bossZ - 9.5;
      this.speed = 0;
      this.lane = 1;
      this.selectedPortal = null;
      this.activeBossQuestion = this.bossQueue[this.bossIndex] ?? null;
      this.questionTimeRemainingSec = this.questionTimeLimitSec;
      this.phase = 'challenge';
      events.push({
        type: 'enter_challenge',
        question: this.activeBossQuestion ?? undefined,
      });
      return events;
    }

    // Reached Victory Finish Portal!
    if (this.z >= this.finishZ && this.bossQuestionsRemaining <= 0 && !this.bossActive) {
      // In Quick Math / Time Attack if course ends early, loop track cleanly back to start pad
      if (this.mode === 'quick_math' || this.mode === 'time_attack') {
        this.z = 2;
        this.activeArenaIdx = 0;
        this.arenas.forEach((a) => {
          a.resolved = false;
        });
        return events;
      }

      this.finished = true;
      this.won = true;
      this.phase = 'results';
      this.finishReason = 'Sanctuary Portal Reached!';
      events.push({ type: 'finish' });
    }

    return events;
  }

  private collectAlongPath(events: SimEvent[]): void {
    for (const c of this.coins) {
      if (c.collected) continue;
      if (Math.abs(c.z - this.z) < 1.5 && Math.abs(c.x - this.x) < 1.75 && Math.abs(c.y - (this.y + 0.9)) < 1.5) {
        c.collected = true;
        this.coinsCollected += c.isCrystal ? 3 : 1;
        this.score += c.isCrystal ? 40 : 15;
        this.xpEarnedInRun += c.isCrystal ? 8 : 2;
        events.push({ type: 'coin', isCrystal: c.isCrystal });
      }
    }

    for (const b of this.barriers) {
      if (b.hit) continue;
      const bx = b.lane === 0 ? -2.2 : b.lane === 2 ? 2.2 : 0;
      if (Math.abs(b.z - this.z) < 0.85 && Math.abs(bx - this.x) < 1.45 && this.y < 0.8) {
        b.hit = true;
        this.stumbleTimer = 0.65;
        this.combo = 0;
        events.push({ type: 'barrier' });
      }
    }

    for (const cp of this.checkpoints) {
      if (!cp.activated && this.z >= cp.z) {
        cp.activated = true;
        this.checkpointZ = cp.z;
        events.push({ type: 'checkpoint' });
      }
    }
  }

  public getProgressPct(): number {
    const total = this.arenas.length + this.bossQuestionsTotal;
    if (total <= 0) return 0;
    const done = this.arenas.filter((a) => a.resolved).length + this.bossIndex;
    return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
  }
}
