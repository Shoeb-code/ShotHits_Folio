import { resolveQuestionTimeSec } from '../config/levels.js';
import type { AdventurePhase, CameraMode, GameMode, MathLevelConfig, MathQuestion } from '../types.js';

export const FIXED_DT = 1 / 60;
export const NEXT_CHALLENGE_INTERVAL_SEC = 2.6;
export const PORTAL_X: readonly [number, number, number] = [-3.8, 0, 3.8];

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
    | 'portal_passed'
    | 'coin'
    | 'jump'
    | 'land'
    | 'checkpoint'
    | 'barrier'
    | 'boss_hit'
    | 'boss_clear'
    | 'finish'
    | 'mode_timeout';
  isCrystal?: boolean;
  isBonus?: boolean;
  question?: MathQuestion;
  chosenLane?: 0 | 1 | 2 | null;
  pointsAwarded?: number;
  coinsAwarded?: number;
  xpAwarded?: number;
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

export class MathRunnerSimulation {
  public phase: AdventurePhase = 'running';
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

  // Timing controls
  public readonly questionTimeLimitSec: number;
  public questionTimeRemainingSec: number;
  public challengeCooldownSec = 2.4; // Initial run-in before Q1, then NEXT_CHALLENGE_INTERVAL_SEC (7.5s)
  public modeTimerRemainingSec: number | null = null;

  // Question / Boss queue
  public questionIndex = 0;
  public bossActive = false;
  public bossIndex = 0;
  public bossQuestionsRemaining = 0;
  public bossQuestionsTotal = 0;
  public activeQuestion: MathQuestion | null = null;

  // Portal approach & pacing in 3D space (never teleports!)
  public gateWorldZ = 44;
  public selectedPortal: 0 | 1 | 2 | null = null;
  public pendingOutcome: 'correct' | 'wrong' | 'timeout' | null = null;
  public portalPassedHandled = false;
  public playerSteeredInChallenge = false;
  public boostTimer = 0;
  public stumbleTimer = 0;

  public finishPortalZ: number | null = null;
  public finished = false;
  public won = false;
  public finishReason = '';

  constructor(
    public readonly mode: GameMode,
    public readonly level: MathLevelConfig,
    public readonly questionQueue: MathQuestion[],
    public readonly coins: SimCoin[] = [],
    public readonly barriers: SimBarrier[] = [],
    public readonly bossQueue: MathQuestion[] = [],
    answerTimerOverrideSec: 0 | 3 | 5 | 6 | 8 | 10 | 12 = 0,
    initialCooldownSec = 1.6
  ) {
    this.speed = level.baseSpeed;
    this.challengeCooldownSec = Math.max(0.2, initialCooldownSec);
    this.questionTimeLimitSec = Math.max(3, resolveQuestionTimeSec(level, answerTimerOverrideSec));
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
    if (this.phase === 'challenge') return 'challenge';
    return 'run';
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
    return this.phase === 'challenge' || this.phase === 'portal_travel' ? this.activeQuestion : null;
  }

  public setTargetLane(lane: 0 | 1 | 2): void {
    this.lane = lane;
    if (this.phase === 'challenge') {
      this.playerSteeredInChallenge = true;
    }
  }

  public shiftLane(delta: -1 | 1): void {
    const next = Math.max(0, Math.min(2, this.lane + delta)) as 0 | 1 | 2;
    this.lane = next;
    if (this.phase === 'challenge') {
      this.playerSteeredInChallenge = true;
    }
  }

  public triggerJump(events: SimEvent[]): void {
    if (this.grounded && !this.finished) {
      this.vy = 11.4;
      this.grounded = false;
      events.push({ type: 'jump' });
    }
  }

  private activateNextChallenge(events: SimEvent[]): void {
    if (this.activeQuestion) return; // Never overlap questions!

    let nextQ: MathQuestion | null = null;
    if (this.questionIndex < this.questionQueue.length) {
      nextQ = this.questionQueue[this.questionIndex];
    } else if (this.bossQuestionsRemaining > 0 && this.bossIndex < this.bossQueue.length) {
      this.bossActive = true;
      nextQ = this.bossQueue[this.bossIndex];
    }

    if (!nextQ) {
      // Loop questions cleanly for arcade Quick Math / Time Attack
      if (this.mode === 'quick_math' || this.mode === 'time_attack' || this.mode === 'practice') {
        this.questionIndex = 0;
        nextQ = this.questionQueue[0] ?? null;
      }
      if (!nextQ) return;
    }

    this.activeQuestion = nextQ;
    this.questionTimeRemainingSec = this.questionTimeLimitSec;
    this.selectedPortal = null;
    this.pendingOutcome = null;
    this.portalPassedHandled = false;
    this.playerSteeredInChallenge = false;
    this.gateWorldZ = this.z + 44;
    this.phase = 'challenge';

    events.push({
      type: 'enter_challenge',
      question: nextQ,
    });
  }

  /**
   * Selects a portal answer while MathBot runs continuously forward.
   * Steers MathBot into that lane and anchors the 3D portal ahead so MathBot dashes physically through it.
   */
  public submitAnswer(chosenLane: 0 | 1 | 2, events: SimEvent[]): boolean {
    if (this.finished || this.phase !== 'challenge' || !this.activeQuestion || this.pendingOutcome) {
      return false;
    }

    const q = this.activeQuestion;
    this.lane = chosenLane;
    this.selectedPortal = chosenLane;
    const isCorrect = chosenLane === q.correctIndex;
    this.pendingOutcome = isCorrect ? 'correct' : 'wrong';

    // Anchor gate cleanly ahead so MathBot physically passes through the selected portal over ~0.55s
    this.gateWorldZ = this.z + Math.max(9.5, this.speed * 0.52);
    this.phase = 'portal_travel';

    if (isCorrect) {
      this.combo += 1;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.correctCount += 1;
      this.boostTimer = 1.45;
      const mult = this.getMultiplier();
      const basePts = q.isBoss ? 220 : q.isBonus ? 200 : 140;
      const pts = basePts * mult;
      const coinsEarned = q.isBoss ? 8 : q.isBonus ? 12 : 5;
      const xpEarned = q.isBoss ? 35 : 20 + mult * 5;
      this.score += pts;
      this.coinsCollected += coinsEarned;
      this.xpEarnedInRun += xpEarned;

      if (this.mode === 'time_attack' && this.modeTimerRemainingSec !== null) {
        this.modeTimerRemainingSec = Math.min(120, this.modeTimerRemainingSec + 3.0);
      }

      if (this.bossActive) {
        this.bossQuestionsRemaining = Math.max(0, this.bossQuestionsRemaining - 1);
        this.bossIndex += 1;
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
          events.push({ type: 'boss_clear' });
        }
      } else {
        events.push({
          type: 'correct',
          isBonus: q.isBonus,
          question: q,
          chosenLane,
          pointsAwarded: pts,
          coinsAwarded: coinsEarned,
          xpAwarded: xpEarned,
        });
      }
    } else {
      this.combo = 0;
      this.wrongCount += 1;
      this.stumbleTimer = 0.7;
      this.score = Math.max(0, this.score - 40);
      events.push({
        type: 'wrong',
        question: q,
        chosenLane,
      });
    }

    return true;
  }

  private expireChallengeUnanswered(events: SimEvent[]): void {
    const q = this.activeQuestion;
    if (!q || this.pendingOutcome) return;

    // If player steered into a lane using A/D or Arrow keys during this challenge, evaluate that lane portal on arrival!
    if (this.playerSteeredInChallenge) {
      this.submitAnswer(this.lane, events);
      return;
    }

    this.combo = 0;
    this.unansweredCount += 1;
    this.score = Math.max(0, this.score - 25);
    this.pendingOutcome = 'timeout';
    this.selectedPortal = null;
    this.gateWorldZ = this.z + Math.max(8.5, this.speed * 0.45);
    this.phase = 'portal_travel';

    if (this.bossActive) {
      this.bossQuestionsRemaining = Math.max(0, this.bossQuestionsRemaining - 1);
      this.bossIndex += 1;
      if (this.bossQuestionsRemaining <= 0) {
        this.bossActive = false;
      }
    }

    events.push({
      type: 'unanswered_timeout',
      question: q,
      chosenLane: null,
    });
  }

  public stepFixed(dt: number, input?: SimInput): SimEvent[] {
    const events: SimEvent[] = [];
    if (this.finished) return events;

    if (typeof input?.targetLane === 'number') {
      this.lane = input.targetLane;
    }
    if (input?.jumpRequested) {
      this.triggerJump(events);
    }

    this.elapsedSec += dt;

    // Optional arcade mode clock (Quick Math 60s / Time Attack)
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

    // Smooth lateral lane steering
    const targetX = PORTAL_X[this.lane];
    const diffX = targetX - this.x;
    this.lateralVel = diffX * 14.5;
    this.x += this.lateralVel * dt;

    // Vertical jump & gravity physics
    if (!this.grounded) {
      this.vy -= 32 * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
        this.grounded = true;
        events.push({ type: 'land' });
      }
    }

    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);

    // CONTINUOUS HIGH-SPEED RUNNING VELOCITY — never freezes when questions appear!
    // Progressive acceleration as player builds streaks and progresses through the run.
    const progressAccel = Math.min(6.5, this.correctCount * 0.42 + this.combo * 0.28);
    const baseTarget = this.level.baseSpeed + progressAccel;
    const desiredSpeed =
      this.boostTimer > 0
        ? baseTarget * 1.38
        : this.stumbleTimer > 0
          ? baseTarget * 0.8
          : baseTarget;

    this.speed += (desiredSpeed - this.speed) * Math.min(1, dt * 8.5);
    this.z += this.speed * dt;
    this.collectAlongPath(events);

    // PHASE: RUNNING (7.5s continuous run interval between mathematical challenges)
    if (this.phase === 'running') {
      if (this.finishPortalZ !== null) {
        if (this.z >= this.finishPortalZ) {
          this.finished = true;
          this.won = true;
          this.phase = 'results';
          this.finishReason = 'Sanctuary Portal Reached!';
          events.push({ type: 'finish' });
        }
        return events;
      }

      const moreQuestions =
        this.questionIndex < this.questionQueue.length || this.bossQuestionsRemaining > 0;
      if (!moreQuestions && this.mode === 'adventure') {
        this.finishPortalZ = this.z + 26;
        return events;
      }

      this.challengeCooldownSec = Math.max(0, this.challengeCooldownSec - dt);
      if (this.challengeCooldownSec === 0) {
        this.activateNextChallenge(events);
      }
      return events;
    }

    // PHASE: CHALLENGE (Active question with >=10s countdown while MathBot keeps running!)
    if (this.phase === 'challenge') {
      if (this.mode !== 'practice') {
        this.questionTimeRemainingSec = Math.max(0, this.questionTimeRemainingSec - dt);
        if (this.questionTimeRemainingSec === 0) {
          this.expireChallengeUnanswered(events);
          return events;
        }
      }

      // Pace 3D holographic portals smoothly in front of running MathBot, visibly approaching as timer runs down
      const desiredLead =
        this.mode === 'practice'
          ? 24
          : Math.max(10.5, 10.5 + (this.questionTimeRemainingSec / this.questionTimeLimitSec) * 32);
      this.gateWorldZ = this.z + desiredLead;
      return events;
    }

    // PHASE: PORTAL_TRAVEL (MathBot runs straight through the anchored 3D portal ahead!)
    if (this.phase === 'portal_travel') {
      if (!this.portalPassedHandled && this.z >= this.gateWorldZ) {
        this.portalPassedHandled = true;
        events.push({
          type: 'portal_passed',
          chosenLane: this.selectedPortal,
          question: this.activeQuestion ?? undefined,
        });

        // Advance queue pointer once portal passage completes
        if (!this.bossActive && this.questionIndex < this.questionQueue.length) {
          this.questionIndex += 1;
        }
        this.activeQuestion = null;
        this.selectedPortal = null;
        this.pendingOutcome = null;
        this.phase = 'running';
        this.challengeCooldownSec = NEXT_CHALLENGE_INTERVAL_SEC;

        // Trigger finish portal after final Adventure question + Boss clears
        if (
          this.mode === 'adventure' &&
          this.questionIndex >= this.questionQueue.length &&
          this.bossQuestionsRemaining <= 0
        ) {
          this.finishPortalZ = this.z + 26;
        }
      }
      return events;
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
      const bx = PORTAL_X[b.lane];
      if (Math.abs(b.z - this.z) < 0.95 && Math.abs(bx - this.x) < 1.55 && this.y < 0.85) {
        b.hit = true;
        this.stumbleTimer = 0.65;
        this.combo = 0;
        this.score = Math.max(0, this.score - 25);
        events.push({ type: 'barrier' });
      }
    }
  }

  public getProgressPct(): number {
    const total = Math.max(1, this.questionQueue.length + this.bossQuestionsTotal);
    const done = Math.min(total, this.questionIndex + this.bossIndex);
    return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
  }
}
