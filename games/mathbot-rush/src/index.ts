import { Color3, Engine, FreeCamera, Scene, Vector3 } from '@babylonjs/core';
import {
  PerformanceMonitor,
  type GameContext,
  type GameInstance,
  type GraphicsSettings,
  type TouchInputState,
} from '@playgrid/game-sdk';
import { AudioManager } from './audio/AudioManager.js';
import { MATH_LEVELS, ROBOT_SKINS, getWorldForLevel } from './config/levels.js';
import { FIXED_DT, MathRunnerSimulation, type SimEvent } from './engine/MathRunnerSimulation.js';
import { MathGenerator } from './math/MathGenerator.js';
import { ProgressManager } from './managers/ProgressManager.js';
import { CourseManager } from './scene/CourseManager.js';
import { RobotCharacter } from './scene/RobotCharacter.js';
import type { GameMode, HudSnapshot, MathLevelConfig, MathTopic, RewardPopup, RunSummary } from './types.js';
import { MathBotUI } from './ui/MathBotUI.js';

export * from './types.js';
export * from './math/MathGenerator.js';
export * from './config/levels.js';
export * from './managers/ProgressManager.js';
export * from './engine/MathRunnerSimulation.js';
export * from './scene/RobotCharacter.js';
export * from './scene/CourseManager.js';

export class MathBotRush3DGame implements GameInstance {
  public readonly id = 'mathbot-rush-3d';

  private canvas: HTMLCanvasElement | null = null;
  private engine: Engine | null = null;
  private scene: Scene | null = null;
  private camera: FreeCamera | null = null;
  private context: GameContext | null = null;

  private audio = new AudioManager();
  private perf = new PerformanceMonitor('webgl2');
  private progress = new ProgressManager();
  private generator = new MathGenerator();
  private courseMgr: CourseManager | null = null;
  private robot: RobotCharacter | null = null;
  private sim: MathRunnerSimulation | null = null;
  private ui: MathBotUI | null = null;

  private activeMode: GameMode = 'adventure';
  private activeLevel: MathLevelConfig = MATH_LEVELS[0];
  private practiceTopic: MathTopic | 'all' = 'all';
  private screen: 'hub' | 'playing' | 'paused' | 'results' = 'hub';
  private pausedByVisibility = false;
  private disposed = false;

  private accumulator = 0;
  private feedbackBanner: { text: string; kind: 'good' | 'bad' | 'bonus' | 'timeout' } | null = null;
  private bannerTimer = 0;
  private explanationTimer = 0;
  private explanationText: string | null = null;
  private rewardPopup: RewardPopup | null = null;
  private rewardTimer = 0;
  private rewardSeq = 0;
  private hoveredPortal: 0 | 1 | 2 | null = null;
  private lastHudEmit = 0;
  private touchSwipeStartX: number | null = null;

  private camPos = new Vector3(0, 4.8, -8.5);
  private camLook = new Vector3(0, 2.0, 8);

  private keyDownHandler: ((e: KeyboardEvent) => void) | null = null;
  private resizeHandler: (() => void) | null = null;
  private visibilityHandler: (() => void) | null = null;
  private pointerDownHandler: ((e: PointerEvent) => void) | null = null;
  private pointerMoveHandler: ((e: PointerEvent) => void) | null = null;
  private pointerUpHandler: ((e: PointerEvent) => void) | null = null;

  private graphicsSettings: GraphicsSettings = {
    quality: 'high',
    adaptiveResolution: true,
    preferredBackend: 'webgl2',
    hardwareScalingLevel: 1,
    shadowsEnabled: true,
    particleDensity: 1,
  };

  public async init(context: GameContext): Promise<void> {
    this.context = context;
    this.graphicsSettings = { ...this.graphicsSettings, ...context.graphics };

    const settings = this.progress.getSettings();
    this.audio.configure({
      sfxMuted: context.muted || !settings.sfxEnabled,
      musicEnabled: settings.musicEnabled && !context.muted,
      sfxVolume: Math.min(context.volume ?? 0.75, settings.sfxVolume),
      musicVolume: settings.musicVolume,
    });

    const container = context.container;
    container.innerHTML = '';
    container.style.position = 'relative';

    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.outline = 'none';
    canvas.style.touchAction = 'none';
    canvas.tabIndex = 0;
    container.appendChild(canvas);
    this.canvas = canvas;

    this.engine = new Engine(canvas, true, { preserveDrawingBuffer: false, stencil: true });
    this.engine.setHardwareScalingLevel(this.graphicsSettings.hardwareScalingLevel || 1);

    this.scene = new Scene(this.engine);
    this.camera = new FreeCamera('mb-cam', this.camPos.clone(), this.scene);
    this.camera.setTarget(this.camLook);
    this.camera.minZ = 0.2;
    this.camera.maxZ = 340;

    this.courseMgr = new CourseManager(this.scene, this.graphicsSettings.shadowsEnabled);
    this.robot = new RobotCharacter(this.scene, this.courseMgr.shadowGen);
    this.syncActiveSkin();

    this.ui = new MathBotUI(container, {
      onStartLevel: (levelId, mode) => {
        this.audio.unlock();
        this.audio.playClick();
        this.beginRun(levelId, mode);
      },
      onStartPractice: (topic) => {
        this.audio.unlock();
        this.audio.playClick();
        this.practiceTopic = topic;
        this.beginRun(1, 'practice');
      },
      onChooseAnswer: (lane) => {
        this.audio.unlock();
        this.handleAnswerInput(lane);
      },
      onShiftLane: (delta) => {
        this.audio.unlock();
        this.sim?.shiftLane(delta);
      },
      onJump: () => {
        this.audio.unlock();
        if (this.sim && this.screen === 'playing') {
          const evs: SimEvent[] = [];
          this.sim.triggerJump(evs);
          this.processSimEvents(evs);
        }
      },
      onPause: () => this.pause(),
      onResume: () => this.resume(),
      onRestart: () => this.restart(),
      onOpenHub: () => this.openHub(),
      onSelectSkin: (skinId) => {
        this.audio.unlock();
        const res = this.progress.unlockAndSelectSkin(skinId);
        if (res.ok) {
          this.audio.playCoin(true);
          this.syncActiveSkin();
        }
        return res;
      },
      onUpdateSettings: (patch) => {
        const next = this.progress.updateSettings(patch);
        this.audio.configure({
          sfxMuted: (this.context?.muted ?? false) || !next.sfxEnabled,
          musicEnabled: next.musicEnabled && !(this.context?.muted ?? false),
          sfxVolume: next.sfxVolume,
          musicVolume: next.musicVolume,
        });
      },
    });

    this.bindInputs();
    this.buildPreviewCourse();
    this.ui.renderHub(this.progress.getProgress(), this.progress.getSettings());

    this.engine.runRenderLoop(() => {
      if (this.disposed || !this.scene || !this.engine) return;
      const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
      this.stepFrame(dt);
      this.scene.render();
      const metrics = this.perf.recordFrame(this.engine.getDeltaTime(), this.graphicsSettings.adaptiveResolution);
      if (metrics) {
        this.engine.setHardwareScalingLevel(metrics.adaptiveScale);
        this.context?.onMetrics?.(metrics);
      }
    });

    this.context.onReady?.();
  }

  private syncActiveSkin(): void {
    const id = this.progress.getProgress().selectedSkin;
    const spec = ROBOT_SKINS.find((s) => s.id === id) ?? ROBOT_SKINS[0];
    this.robot?.applySkin(spec);
  }

  private pickPortalAtPointer(clientX: number, clientY: number): { arenaIndex: number; portalLane: 0 | 1 | 2 } | null {
    if (!this.scene || !this.canvas || !this.sim || this.sim.phase !== 'challenge') return null;
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const pick = this.scene.pick(x, y);
    const meta = pick?.pickedMesh?.metadata as { arenaIndex?: number; portalLane?: 0 | 1 | 2 } | undefined;
    if (
      meta &&
      typeof meta.arenaIndex === 'number' &&
      typeof meta.portalLane === 'number' &&
      meta.arenaIndex === this.sim.activeArenaIdx
    ) {
      return { arenaIndex: meta.arenaIndex, portalLane: meta.portalLane };
    }
    return null;
  }

  private bindInputs(): void {
    this.keyDownHandler = (e: KeyboardEvent) => {
      if (this.disposed) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.screen === 'playing') this.pause();
        else if (this.screen === 'paused') this.resume();
        return;
      }
      if (this.screen !== 'playing' || !this.sim) return;

      this.audio.unlock();
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        this.sim.shiftLane(-1);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        this.sim.shiftLane(1);
      } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        const evs: SimEvent[] = [];
        this.sim.triggerJump(evs);
        this.processSimEvents(evs);
      } else if (e.code === 'Digit1' || e.code === 'Numpad1') {
        this.handleAnswerInput(0);
      } else if (e.code === 'Digit2' || e.code === 'Numpad2') {
        this.handleAnswerInput(1);
      } else if (e.code === 'Digit3' || e.code === 'Numpad3') {
        this.handleAnswerInput(2);
      }
    };
    window.addEventListener('keydown', this.keyDownHandler);

    this.resizeHandler = () => {
      this.engine?.resize();
    };
    window.addEventListener('resize', this.resizeHandler);

    this.visibilityHandler = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden && this.screen === 'playing') {
        this.pausedByVisibility = true;
        this.pause();
      } else if (!document.hidden && this.pausedByVisibility && this.screen === 'paused') {
        this.pausedByVisibility = false;
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.visibilityHandler);
    }

    if (this.canvas) {
      this.pointerDownHandler = (e: PointerEvent) => {
        this.touchSwipeStartX = e.clientX;
        const picked = this.pickPortalAtPointer(e.clientX, e.clientY);
        if (picked) {
          this.audio.unlock();
          this.handleAnswerInput(picked.portalLane);
          this.touchSwipeStartX = null;
        }
      };
      this.pointerMoveHandler = (e: PointerEvent) => {
        const picked = this.pickPortalAtPointer(e.clientX, e.clientY);
        const nextHover = picked ? picked.portalLane : null;
        if (nextHover !== this.hoveredPortal && this.sim && this.courseMgr) {
          this.hoveredPortal = nextHover;
          this.courseMgr.setPortalHover(this.sim.activeArenaIdx, nextHover);
          if (this.canvas) this.canvas.style.cursor = nextHover !== null ? 'pointer' : 'default';
        }
      };
      this.pointerUpHandler = (e: PointerEvent) => {
        if (this.touchSwipeStartX === null || this.screen !== 'playing' || !this.sim) return;
        const dx = e.clientX - this.touchSwipeStartX;
        this.touchSwipeStartX = null;
        if (this.sim.phase === 'exploring' && Math.abs(dx) > 42) {
          this.sim.shiftLane(dx > 0 ? 1 : -1);
        }
      };
      this.canvas.addEventListener('pointerdown', this.pointerDownHandler);
      this.canvas.addEventListener('pointermove', this.pointerMoveHandler);
      window.addEventListener('pointerup', this.pointerUpHandler);
    }
  }

  private buildPreviewCourse(): void {
    const lvl = MATH_LEVELS[0];
    const world = getWorldForLevel(lvl.id);
    this.generator.resetHistory();
    const questions = Array.from({ length: 3 }, () => this.generator.generate(lvl.topics, lvl.difficulty));
    this.courseMgr?.buildCourse(world, lvl, questions);
    this.robot?.setAnimationState('idle', 1);
  }

  private beginRun(levelId: number, mode: GameMode): void {
    this.activeMode = mode;
    this.activeLevel = MATH_LEVELS.find((l) => l.id === levelId) ?? MATH_LEVELS[0];
    const world = getWorldForLevel(this.activeLevel.id);
    const settings = this.progress.getSettings();

    this.generator.resetHistory();
    const arenaCount =
      mode === 'quick_math' || mode === 'time_attack'
        ? 25
        : mode === 'practice'
          ? 10
          : this.activeLevel.gateCount;

    const topics: MathTopic[] =
      mode === 'practice' && this.practiceTopic !== 'all'
        ? [this.practiceTopic]
        : mode === 'quick_math' || mode === 'time_attack'
          ? ['addition', 'subtraction', 'multiplication', 'division', 'tables', 'patterns', 'mixed']
          : this.activeLevel.topics;

    const questions = Array.from({ length: arenaCount }, (_, i) => {
      const diff =
        mode === 'time_attack'
          ? (Math.min(6, 1 + Math.floor(i / 4)) as 1 | 2 | 3 | 4 | 5 | 6)
          : mode === 'quick_math'
            ? (Math.min(4, 1 + Math.floor(i / 5)) as 1 | 2 | 3 | 4)
            : this.activeLevel.difficulty;
      const isBonus = this.activeLevel.hasBonusShortcuts && i > 0 && i % 3 === 2 && mode === 'adventure';
      return this.generator.generate(topics, diff, { isBonus });
    });

    const bossQueue =
      mode === 'adventure' && this.activeLevel.bossQuestions > 0
        ? Array.from({ length: this.activeLevel.bossQuestions }, () =>
            this.generator.generate(this.activeLevel.topics, this.activeLevel.difficulty, { isBoss: true })
          )
        : [];

    this.courseMgr?.buildCourse(world, this.activeLevel, questions);
    if (!this.courseMgr) return;

    this.sim = new MathRunnerSimulation(
      mode,
      this.activeLevel,
      this.courseMgr.arenas.map((a) => ({
        index: a.index,
        stopZ: a.stopZ,
        portalZ: a.portalZ,
        question: a.question,
        resolved: false,
        isBonusShortcut: a.isBonusShortcut,
      })),
      this.courseMgr.coins.map((c) => ({
        id: c.id,
        x: c.x,
        y: c.y,
        z: c.z,
        isCrystal: c.isCrystal,
        collected: false,
      })),
      this.courseMgr.barriers.map((b) => ({
        z: b.z,
        lane: b.lane,
        hit: false,
      })),
      this.courseMgr.checkpoints.map((cp) => ({
        index: cp.index,
        z: cp.z,
        activated: false,
      })),
      this.courseMgr.finishZ,
      this.courseMgr.bossZ,
      bossQueue,
      settings.answerTimerOverrideSec
    );

    this.accumulator = 0;
    this.feedbackBanner = null;
    this.bannerTimer = 0;
    this.explanationTimer = 0;
    this.explanationText = null;
    this.rewardPopup = null;
    this.rewardTimer = 0;
    this.hoveredPortal = null;
    this.camPos.set(0, 4.5, -8.5);
    this.camLook.set(0, 2.0, 8);
    this.screen = 'playing';
    this.syncActiveSkin();
    this.robot?.setAnimationState('walking', 0.4);
    this.ui?.mountHud(this.buildHudSnapshot());
    this.canvas?.focus();
  }

  private handleAnswerInput(lane: 0 | 1 | 2): void {
    if (!this.sim || this.screen !== 'playing') return;
    const evs: SimEvent[] = [];
    const accepted = this.sim.submitAnswer(lane, evs);
    if (accepted) {
      this.processSimEvents(evs);
    }
  }

  private processSimEvents(events: SimEvent[]): void {
    if (!this.sim || !this.courseMgr) return;
    const world = getWorldForLevel(this.activeLevel.id);

    for (const ev of events) {
      if (ev.type === 'enter_challenge') {
        this.robot?.setAnimationState('thinking', this.sim.questionTimeLimitSec);
        if (this.sim.bossActive && ev.question) {
          this.courseMgr.showBossChallenge(ev.question, world.accentHex);
        }
      } else if (ev.type === 'correct') {
        this.audio.playCorrect(this.sim.combo);
        this.robot?.setAnimationState(ev.isBonus ? 'celebrating' : 'correct', 0.85);
        this.courseMgr.spawnBurst(
          new Vector3(this.sim.x, this.sim.y + 1, this.sim.z + 2),
          ev.isBonus ? new Color3(1, 0.82, 0.16) : new Color3(0.18, 0.96, 0.56),
          28
        );
        if (typeof ev.arenaIndex === 'number' && ev.question) {
          this.courseMgr.markArenaPortalOutcome(
            ev.arenaIndex,
            ev.chosenLane ?? null,
            true,
            ev.question.correctIndex
          );
        }
        this.showBanner(
          ev.isBonus ? 'BONUS CRYSTAL UNLOCKED!' : `CORRECT! COMBO x${this.sim.getMultiplier()}`,
          ev.isBonus ? 'bonus' : 'good'
        );
        this.showReward(`+${ev.pointsAwarded ?? 140} PTS  •  +${ev.xpAwarded ?? 25} XP  •  +${ev.coinsAwarded ?? 5} C`);
      } else if (ev.type === 'wrong' || ev.type === 'unanswered_timeout') {
        this.audio.playWrong();
        this.robot?.setAnimationState('wrong', 0.9);
        this.courseMgr.spawnBurst(
          new Vector3(this.sim.x, this.sim.y + 1, this.sim.z + 2),
          new Color3(0.98, 0.42, 0.14),
          14
        );
        if (typeof ev.arenaIndex === 'number' && ev.question) {
          this.courseMgr.markArenaPortalOutcome(
            ev.arenaIndex,
            ev.chosenLane ?? null,
            false,
            ev.question.correctIndex
          );
        }
        const isTimeout = ev.type === 'unanswered_timeout';
        this.showBanner(
          isTimeout
            ? `Time Expired — Correct Answer: ${ev.question?.answer ?? ''}`
            : `Not Quite — Correct Answer: ${ev.question?.answer ?? ''}`,
          isTimeout ? 'timeout' : 'bad'
        );
        if (ev.question?.explanation) {
          this.explanationText = ev.question.explanation;
          this.explanationTimer = 2.4;
        }
      } else if (ev.type === 'boss_hit') {
        this.audio.playBossCrack();
        this.courseMgr.shatterBossRing();
        this.robot?.setAnimationState('correct', 0.85);
        this.courseMgr.spawnBurst(new Vector3(0, 3.2, this.sim.z + 5), new Color3(0.2, 0.92, 1), 30);
        this.showBanner('BOSS SEAL SHATTERED!', 'bonus');
        this.showReward(`+${ev.pointsAwarded ?? 220} PTS  •  +${ev.xpAwarded ?? 35} XP`);
      } else if (ev.type === 'boss_clear') {
        this.courseMgr.showBossChallenge(null, world.accentHex);
        this.audio.playVictory();
        this.robot?.setAnimationState('celebrating', 1.2);
        this.showBanner('BOSS SANCTUM DEFEATED!', 'good');
      } else if (ev.type === 'portal_enter') {
        this.robot?.setAnimationState('celebrating', 0.55);
      } else if (ev.type === 'coin') {
        this.audio.playCoin(Boolean(ev.isCrystal));
      } else if (ev.type === 'jump') {
        this.audio.playJump();
      } else if (ev.type === 'land') {
        this.robot?.setAnimationState('landing', 0.16);
      } else if (ev.type === 'checkpoint') {
        this.audio.playCoin(true);
        this.showReward('CHECKPOINT ACTIVATED');
      } else if (ev.type === 'barrier') {
        this.audio.playWrong();
        this.robot?.setAnimationState('wrong', 0.55);
        this.showBanner('Energy Barrier Hit! Jump with Space', 'bad');
      } else if (ev.type === 'finish' || ev.type === 'mode_timeout') {
        this.finishRun();
      }
    }

    // Sync coin & checkpoint visuals
    for (let i = 0; i < this.sim.coins.length; i++) {
      if (this.sim.coins[i].collected && this.courseMgr.coins[i]) {
        this.courseMgr.coins[i].collected = true;
        this.courseMgr.coins[i].mesh.isVisible = false;
      }
    }
    for (let i = 0; i < this.sim.checkpoints.length; i++) {
      if (this.sim.checkpoints[i].activated && this.courseMgr.checkpoints[i] && !this.courseMgr.checkpoints[i].activated) {
        this.courseMgr.checkpoints[i].activated = true;
        this.courseMgr.checkpoints[i].mat.emissiveColor = new Color3(0.1, 0.95, 0.55);
      }
    }
  }

  private showBanner(text: string, kind: 'good' | 'bad' | 'bonus' | 'timeout'): void {
    this.feedbackBanner = { text, kind };
    this.bannerTimer = 1.9;
  }

  private showReward(text: string): void {
    this.rewardSeq += 1;
    this.rewardPopup = { id: this.rewardSeq, text, kind: 'xp' };
    this.rewardTimer = 1.65;
  }

  private finishRun(): void {
    if (!this.sim || this.screen === 'results') return;
    this.screen = 'results';
    const world = getWorldForLevel(this.activeLevel.id);

    if (this.sim.won) {
      this.audio.playVictory();
      this.robot?.setAnimationState('winning', 3.5);
    } else {
      this.robot?.setAnimationState('losing', 3.5);
    }

    const summary: RunSummary = this.progress.recordRunCompletion({
      mode: this.activeMode,
      level: this.activeLevel,
      world,
      won: this.sim.won,
      score: this.sim.score,
      correctCount: this.sim.correctCount,
      wrongCount: this.sim.wrongCount,
      unansweredCount: this.sim.unansweredCount,
      bestCombo: this.sim.bestCombo,
      elapsedSec: this.sim.elapsedSec,
      coinsCollected: this.sim.coinsCollected,
      reason: this.sim.finishReason,
    });

    const meta = {
      mode: this.activeMode,
      levelId: this.activeLevel.id,
      stars: summary.starsEarned,
      accuracyPct: summary.accuracyPct,
    };
    this.context?.onScore?.(summary.score, meta);
    this.context?.onGameOver?.(summary.score, meta);
    this.ui?.renderResults(summary);
  }

  private buildHudSnapshot(): HudSnapshot {
    const world = getWorldForLevel(this.activeLevel.id);
    const sim = this.sim;
    const totalQ = sim ? Math.max(1, sim.arenas.length + sim.bossQuestionsTotal) : 1;
    const currentQNum = sim
      ? Math.min(totalQ, sim.arenas.filter((a) => a.resolved).length + sim.bossIndex + 1)
      : 1;

    return {
      phase: sim?.phase ?? 'hub',
      mode: this.activeMode,
      levelId: this.activeLevel.id,
      levelTitle: this.activeLevel.title,
      objectiveText: this.activeLevel.objectiveText,
      worldName: world.name,
      worldAccent: world.accentHex,
      difficultyLabel: this.activeLevel.difficultyLabel,
      score: sim?.score ?? 0,
      targetScore: this.activeLevel.targetScore,
      combo: sim?.combo ?? 0,
      multiplier: sim?.getMultiplier() ?? 1,
      coins: sim?.coinsCollected ?? 0,
      xp: this.progress.getProgress().xp + (sim?.xpEarnedInRun ?? 0),
      accuracyPct: sim?.getAccuracyPct() ?? 100,
      questionIndex: currentQNum,
      questionTotal: totalQ,
      questionTimeRemainingSec: sim?.questionTimeRemainingSec ?? this.activeLevel.questionTimeSec,
      questionTimeLimitSec: sim?.questionTimeLimitSec ?? this.activeLevel.questionTimeSec,
      modeTimerRemainingSec: sim?.modeTimerRemainingSec ?? null,
      question: sim?.getCurrentQuestion() ?? null,
      bossStep:
        sim && sim.bossActive
          ? { current: sim.bossIndex + 1, total: sim.bossQuestionsTotal }
          : null,
      selectedPortal: sim?.selectedPortal ?? null,
      hoveredPortal: this.hoveredPortal,
      feedbackBanner: this.bannerTimer > 0 ? this.feedbackBanner : null,
      explanationText: this.explanationTimer > 0 ? this.explanationText : null,
      rewardPopup: this.rewardTimer > 0 ? this.rewardPopup : null,
    };
  }

  private stepFrame(dt: number): void {
    if (this.screen === 'hub') {
      const t = performance.now() / 1000;
      this.courseMgr?.update(dt, t);
      this.robot?.updateVisual(dt, new Vector3(0, 0, 2), 0, 0, true, 0);
      this.camera?.position.set(Math.sin(t * 0.45) * 3.0, 4.6, -7.8);
      this.camera?.setTarget(new Vector3(0, 2.5, 16));
      return;
    }

    if (this.screen !== 'playing' || !this.sim) {
      return;
    }

    this.accumulator += dt;
    while (this.accumulator >= FIXED_DT) {
      this.accumulator -= FIXED_DT;
      const evs = this.sim.stepFixed(FIXED_DT);
      if (evs.length > 0) this.processSimEvents(evs);
      if (this.screen !== 'playing') break;
    }

    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    if (this.explanationTimer > 0) this.explanationTimer = Math.max(0, this.explanationTimer - dt);
    if (this.rewardTimer > 0) this.rewardTimer = Math.max(0, this.rewardTimer - dt);

    const elapsed = this.sim.elapsedSec;
    this.courseMgr?.update(dt, elapsed);
    this.robot?.updateVisual(
      dt,
      new Vector3(this.sim.x, this.sim.y, this.sim.z),
      this.sim.lateralVel,
      this.sim.speed,
      this.sim.grounded,
      this.sim.vy
    );

    // Smooth Multi-Angle Cinematic Adventure Camera
    if (this.camera) {
      const camMode = this.sim.getCameraMode();
      let desiredPos: Vector3;
      let desiredLook: Vector3;

      if (camMode === 'challenge') {
        // Slightly offset scenic framing so MathBot stands cleanly bottom-left/center looking at 3 portals + hologram!
        desiredPos = new Vector3(this.sim.x * 0.25 - 1.4, 3.85, this.sim.z - 6.6);
        desiredLook = new Vector3(0, 3.65, this.sim.z + 9.2);
      } else if (camMode === 'portal') {
        // Exciting close-up follow right behind MathBot dashing into the portal
        desiredPos = new Vector3(this.sim.x * 0.75, 2.75 + this.sim.y * 0.4, this.sim.z - 4.8);
        desiredLook = new Vector3(this.sim.x * 0.85, 2.2, this.sim.z + 6.5);
      } else {
        // Third-person adventure bridge exploration
        desiredPos = new Vector3(this.sim.x * 0.4, 4.9 + this.sim.y * 0.45, this.sim.z - 8.4);
        desiredLook = new Vector3(this.sim.x * 0.5, 2.2 + this.sim.y * 0.3, this.sim.z + 11.5);
      }

      const blend = Math.min(1, dt * 5.2);
      Vector3.LerpToRef(this.camPos, desiredPos, blend, this.camPos);
      Vector3.LerpToRef(this.camLook, desiredLook, blend, this.camLook);
      this.camera.position.copyFrom(this.camPos);
      this.camera.setTarget(this.camLook);
    }

    const now = performance.now();
    if (now - this.lastHudEmit > 60) {
      this.lastHudEmit = now;
      const snap = this.buildHudSnapshot();
      this.ui?.updateHud(snap);
      this.context?.onHudUpdate?.({
        score: snap.score,
        coins: snap.coins,
        timeRemainingSec:
          snap.mode === 'practice' ? undefined : Math.ceil(snap.questionTimeRemainingSec),
        statusText: snap.question?.prompt,
      });
    }
  }

  public openHub(): void {
    this.screen = 'hub';
    this.sim = null;
    this.buildPreviewCourse();
    this.ui?.renderHub(this.progress.getProgress(), this.progress.getSettings());
  }

  public start(): void {
    this.openHub();
  }

  public pause(): void {
    if (this.screen !== 'playing') return;
    this.screen = 'paused';
    this.ui?.renderPause(this.progress.getProgress(), this.progress.getSettings());
  }

  public resume(): void {
    if (this.screen !== 'paused' || !this.sim) return;
    this.pausedByVisibility = false;
    this.screen = 'playing';
    this.ui?.mountHud(this.buildHudSnapshot());
    this.canvas?.focus();
  }

  public restart(): void {
    this.beginRun(this.activeLevel.id, this.activeMode);
  }

  public setGraphics(settings: Partial<GraphicsSettings>): void {
    this.graphicsSettings = { ...this.graphicsSettings, ...settings };
    if (this.engine && settings.hardwareScalingLevel) {
      this.engine.setHardwareScalingLevel(settings.hardwareScalingLevel);
    }
  }

  public setMuted(muted: boolean, volume?: number): void {
    const prefs = this.progress.getSettings();
    this.audio.configure({
      sfxMuted: muted || !prefs.sfxEnabled,
      musicEnabled: prefs.musicEnabled && !muted,
      sfxVolume: volume ?? prefs.sfxVolume,
    });
  }

  public setTouchInput(input: Partial<TouchInputState>): void {
    if (!this.sim || this.screen !== 'playing') return;
    if (input.laneDelta === -1 || input.laneDelta === 1) {
      this.sim.shiftLane(input.laneDelta);
    } else if (typeof input.moveX === 'number' && Math.abs(input.moveX) > 0.45) {
      this.sim.setTargetLane(input.moveX < 0 ? 0 : 2);
    }
    if (input.jump) {
      const evs: SimEvent[] = [];
      this.sim.triggerJump(evs);
      this.processSimEvents(evs);
    }
  }

  public async dispose(): Promise<void> {
    this.disposed = true;
    this.screen = 'hub';
    if (this.keyDownHandler) window.removeEventListener('keydown', this.keyDownHandler);
    if (this.resizeHandler) window.removeEventListener('resize', this.resizeHandler);
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
    }
    if (this.pointerDownHandler && this.canvas) this.canvas.removeEventListener('pointerdown', this.pointerDownHandler);
    if (this.pointerMoveHandler && this.canvas) this.canvas.removeEventListener('pointermove', this.pointerMoveHandler);
    if (this.pointerUpHandler) window.removeEventListener('pointerup', this.pointerUpHandler);
    this.ui?.dispose();
    this.ui = null;
    this.robot?.dispose();
    this.robot = null;
    this.courseMgr?.dispose();
    this.courseMgr = null;
    this.audio.dispose();
    this.scene?.dispose();
    this.engine?.stopRenderLoop();
    this.engine?.dispose();
    this.scene = null;
    this.engine = null;
    this.camera = null;
    if (this.context) this.context.container.innerHTML = '';
    this.canvas = null;
    this.context = null;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }
}

export function createMathBotRushGame(): GameInstance {
  return new MathBotRush3DGame();
}
