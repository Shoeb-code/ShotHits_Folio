import { LANE_X } from '../scene/CourseManager.js';
import type { GameMode, MathLevelConfig, MathQuestion } from '../types.js';

export const FIXED_DT = 1 / 60;

export interface SimInput {
  targetLane?: 0 | 1 | 2;
  jumpRequested?: boolean;
}

export interface SimEvent {
  type: 'correct' | 'wrong' | 'coin' | 'jump' | 'land' | 'checkpoint' | 'barrier' | 'boss_hit' | 'boss_clear' | 'finish' | 'timeout' | 'out_of_energy';
  isCrystal?: boolean;
  isBonus?: boolean;
  question?: MathQuestion;
  chosenLane?: 0 | 1 | 2;
}

export interface SimQuestionGate {
  z: number;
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
  public lane: 0 | 1 | 2 = 1;
  public x = 0;
  public y = 0;
  public z = 0;
  public vy = 0;
  public lateralVel = 0;
  public speed = 10;
  public grounded = true;

  public score = 0;
  public combo = 0;
  public bestCombo = 0;
  public coinsCollected = 0;
  public energy = 100;
  public correctCount = 0;
  public wrongCount = 0;
  public elapsedSec = 0;
  public timeRemainingSec: number | null = null;

  public boostTimer = 0;
  public stumbleTimer = 0;
  public checkpointZ = 0;
  public finished = false;
  public won = false;
  public finishReason = '';

  public activeGateIdx = 0;
  public bossActive = false;
  public bossQuestionsRemaining = 0;
  public bossQuestionsTotal = 0;
  public activeBossQuestion: MathQuestion | null = null;

  constructor(
    public readonly mode: GameMode,
    public readonly level: MathLevelConfig,
    public readonly gates: SimQuestionGate[],
    public readonly coins: SimCoin[],
    public readonly barriers: SimBarrier[],
    public readonly checkpoints: SimCheckpoint[],
    public readonly finishZ: number,
    public readonly bossZ: number,
    public readonly bossQueue: MathQuestion[] = []
  ) {
    this.speed = level.baseSpeed;
    this.bossQuestionsTotal = bossQueue.length;
    this.bossQuestionsRemaining = bossQueue.length;
    if (mode === 'quick_math') {
      this.timeRemainingSec = 60;
    } else if (mode === 'time_attack') {
      this.timeRemainingSec = 45;
    } else if (mode === 'adventure' && level.timeLimitSec > 0) {
      this.timeRemainingSec = level.timeLimitSec;
    } else {
      this.timeRemainingSec = null;
    }
  }

  public getMultiplier(): number {
    if (this.combo >= 12) return 5;
    if (this.combo >= 8) return 4;
    if (this.combo >= 5) return 3;
    if (this.combo >= 2) return 2;
    return 1;
  }

  public getCurrentQuestion(): MathQuestion | null {
    if (this.bossActive && this.activeBossQuestion) {
      return this.activeBossQuestion;
    }
    for (let i = 0; i < this.gates.length; i++) {
      if (!this.gates[i].resolved && this.gates[i].z >= this.z - 0.8) {
        return this.gates[i].question;
      }
    }
    return null;
  }

  public setTargetLane(lane: 0 | 1 | 2): void {
    this.lane = lane;
  }

  public shiftLane(delta: -1 | 1): void {
    const next = Math.max(0, Math.min(2, this.lane + delta)) as 0 | 1 | 2;
    this.lane = next;
  }

  public triggerJump(events: SimEvent[]): void {
    if (this.grounded && !this.finished) {
      this.vy = 11.2;
      this.grounded = false;
      events.push({ type: 'jump' });
    }
  }

  /**
   * Direct answer selection (clicking portal button / pressing 1, 2, 3) moves the robot to that lane
   * and triggers immediate answer resolution if the gate or boss battle is active.
   */
  public submitLaneChoice(chosenLane: 0 | 1 | 2, events: SimEvent[]): void {
    this.lane = chosenLane;
    if (this.bossActive && this.activeBossQuestion) {
      this.resolveBossAnswer(chosenLane, events);
      return;
    }
    const gate = this.gates[this.activeGateIdx];
    if (gate && !gate.resolved && gate.z - this.z < 24) {
      this.resolveGateAnswer(gate, chosenLane, events);
    }
  }

  private resolveGateAnswer(gate: SimQuestionGate, chosenLane: 0 | 1 | 2, events: SimEvent[]): void {
    gate.resolved = true;
    const isCorrect = chosenLane === gate.question.correctIndex;
    if (isCorrect) {
      this.combo += 1;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.correctCount += 1;
      const mult = this.getMultiplier();
      const basePts = gate.isBonusShortcut ? 180 : 120;
      this.score += basePts * mult;
      this.coinsCollected += gate.isBonusShortcut ? 10 : 4;
      this.energy = Math.min(100, this.energy + 12);
      this.boostTimer = gate.isBonusShortcut ? 2.2 : 1.4;
      this.stumbleTimer = 0;

      if (this.mode === 'time_attack' && this.timeRemainingSec !== null) {
        this.timeRemainingSec = Math.min(90, this.timeRemainingSec + 2.5);
      }

      events.push({
        type: 'correct',
        isBonus: gate.isBonusShortcut,
        question: gate.question,
        chosenLane,
      });
    } else {
      this.combo = 0;
      this.wrongCount += 1;
      this.stumbleTimer = 0.85;
      this.boostTimer = 0;
      if (this.mode === 'adventure' || this.mode === 'time_attack') {
        this.energy = Math.max(0, this.energy - 18);
      } else if (this.mode === 'quick_math') {
        this.energy = Math.max(15, this.energy - 10);
      }
      events.push({
        type: 'wrong',
        question: gate.question,
        chosenLane,
      });

      if ((this.mode === 'adventure' || this.mode === 'time_attack') && this.energy <= 0) {
        this.finished = true;
        this.won = false;
        this.finishReason = 'Energy depleted! Recharge and try again.';
        events.push({ type: 'out_of_energy' });
      }
    }

    while (this.activeGateIdx < this.gates.length && this.gates[this.activeGateIdx].resolved) {
      this.activeGateIdx += 1;
    }
  }

  private resolveBossAnswer(chosenLane: 0 | 1 | 2, events: SimEvent[]): void {
    const q = this.activeBossQuestion;
    if (!q) return;

    if (chosenLane === q.correctIndex) {
      this.combo += 1;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.correctCount += 1;
      this.score += 180 * this.getMultiplier();
      this.coinsCollected += 6;
      this.energy = Math.min(100, this.energy + 10);
      this.bossQuestionsRemaining = Math.max(0, this.bossQuestionsRemaining - 1);
      events.push({ type: 'boss_hit', question: q, chosenLane });

      if (this.bossQuestionsRemaining <= 0) {
        this.bossActive = false;
        this.activeBossQuestion = null;
        this.boostTimer = 2.0;
        events.push({ type: 'boss_clear' });
      } else {
        this.activeBossQuestion = this.bossQueue[this.bossQueue.length - this.bossQuestionsRemaining] ?? null;
      }
    } else {
      this.combo = 0;
      this.wrongCount += 1;
      this.stumbleTimer = 0.8;
      if (this.mode !== 'practice') {
        this.energy = Math.max(0, this.energy - 16);
      }
      events.push({ type: 'wrong', question: q, chosenLane });
      if (this.mode !== 'practice' && this.energy <= 0) {
        this.finished = true;
        this.won = false;
        this.finishReason = 'Boss shield overwhelmed MathBot energy!';
        events.push({ type: 'out_of_energy' });
      }
    }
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

    // Timer countdown for Quick Math / Time Attack / Timed Levels
    if (this.timeRemainingSec !== null) {
      this.timeRemainingSec = Math.max(0, this.timeRemainingSec - dt);
      if (this.timeRemainingSec === 0) {
        this.finished = true;
        // Quick Math & Time Attack treat timer finish as successful arcade run!
        this.won = this.mode === 'quick_math' || this.mode === 'time_attack';
        this.finishReason =
          this.mode === 'quick_math'
            ? '60-Second Sprint Complete!'
            : this.mode === 'time_attack'
              ? 'Time Attack Complete!'
              : 'Gate Timer Expired!';
        events.push({ type: 'timeout' });
        return events;
      }
    }

    // Smooth lateral lane alignment
    const targetX = LANE_X[this.lane];
    const diffX = targetX - this.x;
    this.lateralVel = diffX * 11;
    this.x += this.lateralVel * dt;

    // Vertical jump & gravity kinematics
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

    // Forward speed modulation
    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);

    const escalatingSpeed =
      this.mode === 'time_attack' ? Math.min(7, this.correctCount * 0.32) : 0;
    const baseTarget = this.level.baseSpeed + escalatingSpeed;
    const desiredSpeed = this.bossActive
      ? 0
      : this.stumbleTimer > 0
        ? baseTarget * 0.48
        : this.boostTimer > 0
          ? baseTarget * 1.48
          : baseTarget;

    this.speed += (desiredSpeed - this.speed) * Math.min(1, dt * 8);
    this.z += this.speed * dt;

    // Boss Battle Trigger in front of boss core
    if (!this.bossActive && this.bossQuestionsRemaining > 0 && this.bossZ > 0 && this.z >= this.bossZ - 6.5) {
      this.bossActive = true;
      this.z = this.bossZ - 6.5;
      this.activeBossQuestion = this.bossQueue[this.bossQueue.length - this.bossQuestionsRemaining] ?? null;
    }

    // Check Gate passage
    const gate = this.gates[this.activeGateIdx];
    if (gate && !gate.resolved && this.z >= gate.z - 0.5) {
      this.resolveGateAnswer(gate, this.lane, events);
    }

    // Check Coins & Crystals pickup
    for (const c of this.coins) {
      if (c.collected) continue;
      if (Math.abs(c.z - this.z) < 1.35 && Math.abs(c.x - this.x) < 1.35 && Math.abs(c.y - (this.y + 0.9)) < 1.45) {
        c.collected = true;
        this.coinsCollected += c.isCrystal ? 3 : 1;
        this.score += c.isCrystal ? 35 : 15;
        this.energy = Math.min(100, this.energy + (c.isCrystal ? 5 : 2));
        events.push({ type: 'coin', isCrystal: c.isCrystal });
      }
    }

    // Check Jump Barriers
    for (const b of this.barriers) {
      if (b.hit) continue;
      if (Math.abs(b.z - this.z) < 0.75 && b.lane === this.lane && this.y < 0.78) {
        b.hit = true;
        this.stumbleTimer = 0.65;
        this.combo = 0;
        if (this.mode !== 'practice') {
          this.energy = Math.max(0, this.energy - 10);
        }
        events.push({ type: 'barrier' });
      }
    }

    // Check Checkpoints
    for (const cp of this.checkpoints) {
      if (!cp.activated && this.z >= cp.z) {
        cp.activated = true;
        this.checkpointZ = cp.z;
        events.push({ type: 'checkpoint' });
      }
    }

    // Finish line check (Adventure & Practice)
    if (
      (this.mode === 'adventure' || this.mode === 'practice') &&
      this.z >= this.finishZ &&
      this.bossQuestionsRemaining <= 0
    ) {
      this.finished = true;
      this.won = true;
      this.finishReason = 'Portal Reached!';
      events.push({ type: 'finish' });
    }

    return events;
  }

  public getProgressPct(): number {
    return Math.max(0, Math.min(100, Math.round((this.z / Math.max(1, this.finishZ)) * 100)));
  }
}
