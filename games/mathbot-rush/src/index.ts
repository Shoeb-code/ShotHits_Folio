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
import { WorldMapManager } from './scene/WorldMapManager.js';
import type { GameMode, HudSnapshot, MathLevelConfig, MathTopic, RewardPopup, RunSummary } from './types.js';
import { MathBotUI, type HubScreen } from './ui/MathBotUI.js';

export * from './types.js';
export * from './math/MathGenerator.js';
export * from './config/levels.js';
export * from './managers/ProgressManager.js';
export * from './engine/MathRunnerSimulation.js';
export * from './scene/RobotCharacter.js';
export * from './scene/CourseManager.js';
export * from './scene/WorldMapManager.js';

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
  private worldMapMgr: WorldMapManager | null = null;
  private robot: RobotCharacter | null = null;
  private sim: MathRunnerSimulation | null = null;
  private ui: MathBotUI | null = null;

  private activeMode: GameMode = 'adventure';
  private activeLevel: MathLevelConfig = MATH_LEVELS[0];
  private practiceTopic: MathTopic | 'all' = 'all';
  private screen: HubScreen | 'playing' | 'paused' | 'results' = 'menu';
  private selectedWorldId = 1;
  private selectedLevelId = 1;
  private hoveredWorldId: number | null = null;
  private hoveredLevelIdx: number | null = null;
  private skinOrbitAngle = 0.28;
  private skinDragging = false;
  private skinDragLastX = 0;
  private pausedByVisibility = false;
  private finishPortalShown = false;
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
  private camLook = new Vector3(0, 2.2, 8);
  private shakeTimer = 0;
  private shakeDuration = 0.25;
  private shakeIntensity = 0;
  private resizeObserver: ResizeObserver | null = null;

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
    this.worldMapMgr = new WorldMapManager(this.scene);
    this.robot = new RobotCharacter(this.scene, this.courseMgr.shadowGen);
    this.syncActiveSkin();

    const unlockedId = Math.min(MATH_LEVELS.length, Math.max(1, this.progress.getProgress().unlockedLevelId));
    this.selectedLevelId = unlockedId;
    this.selectedWorldId = getWorldForLevel(unlockedId).id;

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
      onNavigateHub: (screen) => this.navigateHub(screen),
      onSelectWorld: (worldId) => {
        this.audio.unlock();
        this.audio.playClick();
        this.selectWorld(worldId);
      },
      onSelectLevel: (levelId) => {
        this.audio.unlock();
        this.audio.playClick();
        this.selectLevel(levelId);
      },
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
        if (patch.graphicsQuality && this.engine) {
          const scale = patch.graphicsQuality === 'low' ? 1.5 : patch.graphicsQuality === 'medium' ? 1.15 : 1;
          this.engine.setHardwareScalingLevel(scale);
        }
      },
      onResetSettings: () => {
        const next = this.progress.resetSettings();
        this.audio.configure({
          sfxMuted: (this.context?.muted ?? false) || !next.sfxEnabled,
          musicEnabled: next.musicEnabled && !(this.context?.muted ?? false),
          sfxVolume: next.sfxVolume,
          musicVolume: next.musicVolume,
        });
        if (this.engine) this.engine.setHardwareScalingLevel(1);
        return next;
      },
      onToggleSfxMute: () => {
        const cur = this.progress.getSettings();
        const next = this.progress.updateSettings({ sfxEnabled: !cur.sfxEnabled });
        this.audio.configure({
          sfxMuted: (this.context?.muted ?? false) || !next.sfxEnabled,
          musicEnabled: next.musicEnabled && !(this.context?.muted ?? false),
          sfxVolume: next.sfxVolume,
          musicVolume: next.musicVolume,
        });
        if (next.sfxEnabled) this.audio.unlock();
        if (this.screen === 'playing') this.ui?.updateHud(this.buildHudSnapshot());
      },
      onToggleMusic: () => {
        const cur = this.progress.getSettings();
        const next = this.progress.updateSettings({ musicEnabled: !cur.musicEnabled });
        this.audio.configure({
          sfxMuted: (this.context?.muted ?? false) || !next.sfxEnabled,
          musicEnabled: next.musicEnabled && !(this.context?.muted ?? false),
          sfxVolume: next.sfxVolume,
          musicVolume: next.musicVolume,
        });
        if (next.musicEnabled) this.audio.unlock();
        if (this.screen === 'playing') this.ui?.updateHud(this.buildHudSnapshot());
      },
    });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.engine?.resize();
      });
      this.resizeObserver.observe(container);
    }

    this.bindInputs();
    this.buildPreviewCourse();
    this.syncHubScene();
    this.ui.renderHubView(
      'menu',
      this.progress.getProgress(),
      this.progress.getSettings(),
      this.selectedWorldId,
      this.selectedLevelId
    );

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

  private isHubScreen(): boolean {
    return (
      this.screen === 'menu' ||
      this.screen === 'world_map' ||
      this.screen === 'level_select' ||
      this.screen === 'skins'
    );
  }

  private syncHubScene(): void {
    const inHub = this.isHubScreen();
    this.worldMapMgr?.root.setEnabled(inHub);
    if (inHub && this.worldMapMgr) {
      const hubScreen = this.screen as HubScreen;
      this.worldMapMgr.syncState(
        hubScreen,
        this.progress.getProgress(),
        this.selectedWorldId,
        this.selectedLevelId
      );
    }
  }

  private navigateHub(target: HubScreen): void {
    this.audio.unlock();
    this.audio.playClick();
    this.screen = target;
    this.hoveredWorldId = null;
    this.hoveredLevelIdx = null;
    this.worldMapMgr?.setHover(null, null);
    if (target === 'level_select') {
      const firstId = (this.selectedWorldId - 1) * 5 + 1;
      const maxUnlockedInWorld = Math.min(firstId + 4, Math.max(firstId, this.progress.getProgress().unlockedLevelId));
      if (getWorldForLevel(this.selectedLevelId).id !== this.selectedWorldId) {
        this.selectedLevelId = maxUnlockedInWorld;
      }
    }
    this.syncHubScene();
    this.ui?.renderHubView(
      target,
      this.progress.getProgress(),
      this.progress.getSettings(),
      this.selectedWorldId,
      this.selectedLevelId
    );
  }

  private selectWorld(worldId: number): void {
    this.selectedWorldId = Math.max(1, Math.min(6, worldId));
    const firstId = (this.selectedWorldId - 1) * 5 + 1;
    const unlockedId = this.progress.getProgress().unlockedLevelId;
    this.selectedLevelId = Math.min(firstId + 4, Math.max(firstId, unlockedId));
    this.syncHubScene();
    if (this.screen === 'world_map') {
      this.ui?.renderHubView(
        'world_map',
        this.progress.getProgress(),
        this.progress.getSettings(),
        this.selectedWorldId,
        this.selectedLevelId
      );
    }
  }

  private selectLevel(levelId: number): void {
    this.selectedLevelId = Math.max(1, Math.min(MATH_LEVELS.length, levelId));
    this.selectedWorldId = getWorldForLevel(this.selectedLevelId).id;
    this.syncHubScene();
    if (this.screen === 'level_select') {
      this.ui?.renderHubView(
        'level_select',
        this.progress.getProgress(),
        this.progress.getSettings(),
        this.selectedWorldId,
        this.selectedLevelId
      );
    }
  }

  private pickPortalAtPointer(clientX: number, clientY: number): 0 | 1 | 2 | null {
    if (!this.scene || !this.canvas || !this.sim || this.sim.phase !== 'challenge') return null;
    const rect = this.canvas.getBoundingClientRect();
    const pick = this.scene.pick(clientX - rect.left, clientY - rect.top);
    const meta = pick?.pickedMesh?.metadata as { portalLane?: 0 | 1 | 2 } | undefined;
    return meta && typeof meta.portalLane === 'number' ? meta.portalLane : null;
  }

  private pickHubMeta(clientX: number, clientY: number): { worldId?: number; levelIdx?: number } | null {
    if (!this.scene || !this.canvas || !this.isHubScreen()) return null;
    const rect = this.canvas.getBoundingClientRect();
    const pick = this.scene.pick(clientX - rect.left, clientY - rect.top);
    const meta = pick?.pickedMesh?.metadata as { worldId?: number; levelIdx?: number } | undefined;
    return meta ?? null;
  }

  private bindInputs(): void {
    this.keyDownHandler = (e: KeyboardEvent) => {
      if (this.disposed) return;

      if (this.screen === 'world_map') {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          e.preventDefault();
          this.selectWorld(((this.selectedWorldId - 2 + 6) % 6) + 1);
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          e.preventDefault();
          this.selectWorld((this.selectedWorldId % 6) + 1);
        } else if (e.code === 'Enter') {
          const firstLvl = (this.selectedWorldId - 1) * 5 + 1;
          if (firstLvl <= this.progress.getProgress().unlockedLevelId) this.navigateHub('level_select');
        } else if (e.code === 'Escape') {
          this.navigateHub('menu');
        }
        return;
      }

      if (this.screen === 'level_select') {
        const firstId = (this.selectedWorldId - 1) * 5 + 1;
        const curIdx = this.selectedLevelId - firstId;
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          e.preventDefault();
          this.selectLevel(firstId + ((curIdx + 4) % 5));
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          e.preventDefault();
          this.selectLevel(firstId + ((curIdx + 1) % 5));
        } else if (e.code === 'Enter') {
          if (this.selectedLevelId <= this.progress.getProgress().unlockedLevelId) {
            this.beginRun(this.selectedLevelId, 'adventure');
          }
        } else if (e.code === 'Escape') {
          this.navigateHub('world_map');
        }
        return;
      }

      if (this.screen === 'skins' && e.code === 'Escape') {
        this.navigateHub('menu');
        return;
      }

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
      } else if (e.code === 'Enter') {
        if (this.sim.phase === 'challenge') {
          e.preventDefault();
          this.handleAnswerInput(this.sim.lane);
        }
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
        if (this.screen === 'skins') {
          this.skinDragging = true;
          this.skinDragLastX = e.clientX;
          return;
        }
        if (this.screen === 'world_map') {
          const meta = this.pickHubMeta(e.clientX, e.clientY);
          if (meta && typeof meta.worldId === 'number') {
            this.audio.unlock();
            this.audio.playClick();
            if (meta.worldId === this.selectedWorldId) {
              const firstLvl = (meta.worldId - 1) * 5 + 1;
              if (firstLvl <= this.progress.getProgress().unlockedLevelId) {
                this.navigateHub('level_select');
              }
            } else {
              this.selectWorld(meta.worldId);
            }
          }
          return;
        }
        if (this.screen === 'level_select') {
          const meta = this.pickHubMeta(e.clientX, e.clientY);
          if (meta && typeof meta.levelIdx === 'number' && this.worldMapMgr) {
            this.audio.unlock();
            this.audio.playClick();
            const lid = this.worldMapMgr.getLevelIdAtIndex(meta.levelIdx);
            if (lid === this.selectedLevelId && lid <= this.progress.getProgress().unlockedLevelId) {
              this.beginRun(lid, 'adventure');
            } else {
              this.selectLevel(lid);
            }
          }
          return;
        }

        this.touchSwipeStartX = e.clientX;
        const lane = this.pickPortalAtPointer(e.clientX, e.clientY);
        if (lane !== null) {
          this.audio.unlock();
          this.handleAnswerInput(lane);
          this.touchSwipeStartX = null;
        }
      };
      this.pointerMoveHandler = (e: PointerEvent) => {
        if (this.screen === 'skins' && this.skinDragging) {
          const dx = e.clientX - this.skinDragLastX;
          this.skinDragLastX = e.clientX;
          this.skinOrbitAngle += dx * 0.012;
          return;
        }
        if (this.screen === 'world_map' || this.screen === 'level_select') {
          const meta = this.pickHubMeta(e.clientX, e.clientY);
          const wid = this.screen === 'world_map' && typeof meta?.worldId === 'number' ? meta.worldId : null;
          const lidx = this.screen === 'level_select' && typeof meta?.levelIdx === 'number' ? meta.levelIdx : null;
          if (wid !== this.hoveredWorldId || lidx !== this.hoveredLevelIdx) {
            this.hoveredWorldId = wid;
            this.hoveredLevelIdx = lidx;
            this.worldMapMgr?.setHover(wid, lidx);
            if (this.canvas) this.canvas.style.cursor = wid !== null || lidx !== null ? 'pointer' : 'default';
          }
          return;
        }
        const lane = this.pickPortalAtPointer(e.clientX, e.clientY);
        if (lane !== this.hoveredPortal && this.courseMgr) {
          this.hoveredPortal = lane;
          this.courseMgr.setPortalHover(lane);
          if (this.canvas) this.canvas.style.cursor = lane !== null ? 'pointer' : 'default';
        }
      };
      this.pointerUpHandler = (e: PointerEvent) => {
        this.skinDragging = false;
        if (this.touchSwipeStartX === null || this.screen !== 'playing' || !this.sim) return;
        const dx = e.clientX - this.touchSwipeStartX;
        this.touchSwipeStartX = null;
        if (Math.abs(dx) > 42) {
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
    this.courseMgr?.buildWorld(world, lvl);
    this.robot?.setAnimationState('idle', 1);
  }

  private beginRun(levelId: number, mode: GameMode): void {
    this.activeMode = mode;
    this.activeLevel = MATH_LEVELS.find((l) => l.id === levelId) ?? MATH_LEVELS[0];
    const world = getWorldForLevel(this.activeLevel.id);
    const settings = this.progress.getSettings();

    this.generator.resetHistory();
    const qTotal =
      mode === 'quick_math' || mode === 'time_attack'
        ? 25
        : mode === 'practice'
          ? 12
          : this.activeLevel.gateCount;

    const topics: MathTopic[] =
      mode === 'practice' && this.practiceTopic !== 'all'
        ? [this.practiceTopic]
        : mode === 'quick_math' || mode === 'time_attack'
          ? ['addition', 'subtraction', 'multiplication', 'division', 'tables', 'patterns', 'mixed']
          : this.activeLevel.topics;

    const questions = Array.from({ length: qTotal }, (_, i) => {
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

    if (!this.courseMgr) return;
    const { coins, barriers } = this.courseMgr.buildWorld(world, this.activeLevel);

    this.sim = new MathRunnerSimulation(
      mode,
      this.activeLevel,
      questions,
      coins.map((c) => ({
        id: c.id,
        x: c.x,
        y: c.y,
        z: c.z,
        isCrystal: c.isCrystal,
        collected: false,
      })),
      barriers.map((b) => ({
        z: b.z,
        lane: b.lane,
        hit: false,
      })),
      bossQueue,
      settings.answerTimerOverrideSec
    );

    this.accumulator = 0;
    this.finishPortalShown = false;
    this.feedbackBanner = null;
    this.bannerTimer = 0;
    this.explanationTimer = 0;
    this.explanationText = null;
    this.rewardPopup = null;
    this.rewardTimer = 0;
    this.hoveredPortal = null;
    this.camPos.set(0, 4.9, -8.5);
    this.camLook.set(0, 2.5, 11.5);
    this.screen = 'playing';
    this.worldMapMgr?.root.setEnabled(false);
    this.syncActiveSkin();
    this.robot?.setAnimationState('running', 0.4);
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

    for (const ev of events) {
      if (ev.type === 'enter_challenge' && ev.question) {
        this.courseMgr.showChallengeGate(ev.question, this.sim.gateWorldZ);
        this.hoveredPortal = null;
      } else if (ev.type === 'correct') {
        this.audio.playCorrect(this.sim.combo);
        this.triggerCameraShake(0.12, 0.18);
        this.robot?.setAnimationState(ev.isBonus ? 'celebrating' : 'correct', 0.8);
        if (ev.question) {
          this.courseMgr.markGateOutcome(ev.chosenLane ?? null, ev.question.correctIndex, true);
        }
        this.showBanner(
          ev.isBonus ? 'BONUS CRYSTAL UNLOCKED!' : `CORRECT! COMBO x${this.sim.getMultiplier()}`,
          ev.isBonus ? 'bonus' : 'good'
        );
        this.showReward(`+${ev.pointsAwarded ?? 140} PTS  •  +${ev.xpAwarded ?? 25} XP  •  +${ev.coinsAwarded ?? 5} C`);
      } else if (ev.type === 'wrong' || ev.type === 'unanswered_timeout') {
        this.audio.playWrong();
        this.triggerCameraShake(0.28, 0.34);
        this.robot?.setAnimationState('wrong', 0.85);
        if (ev.question) {
          this.courseMgr.markGateOutcome(ev.chosenLane ?? null, ev.question.correctIndex, false);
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
          this.explanationTimer = 2.6;
        }
      } else if (ev.type === 'boss_hit') {
        this.audio.playBossCrack();
        this.triggerCameraShake(0.22, 0.28);
        this.courseMgr.shatterBossRing();
        this.robot?.setAnimationState('correct', 0.8);
        if (ev.question) {
          this.courseMgr.markGateOutcome(ev.chosenLane ?? null, ev.question.correctIndex, true);
        }
        this.showBanner('BOSS SEAL SHATTERED!', 'bonus');
        this.showReward(`+${ev.pointsAwarded ?? 220} PTS  •  +${ev.xpAwarded ?? 35} XP`);
      } else if (ev.type === 'boss_clear') {
        this.audio.playLevelComplete();
        this.triggerCameraShake(0.32, 0.42);
        this.robot?.setAnimationState('celebrating', 1.1);
        this.showBanner('BOSS SANCTUM DEFEATED!', 'good');
      } else if (ev.type === 'portal_passed') {
        const hitCorrect =
          ev.question && typeof ev.chosenLane === 'number' && ev.chosenLane === ev.question.correctIndex;
        this.audio.playPortalEnter(Boolean(hitCorrect));
        this.courseMgr.spawnBurst(
          new Vector3(this.sim.x, this.sim.y + 1.2, this.sim.z + 1),
          hitCorrect ? new Color3(0.18, 0.96, 0.56) : new Color3(0.98, 0.5, 0.16),
          28
        );
        this.courseMgr.hideChallengeGate();
        this.hoveredPortal = null;
        if (this.canvas) this.canvas.style.cursor = 'default';
      } else if (ev.type === 'coin') {
        this.audio.playCoin(Boolean(ev.isCrystal));
        this.robot?.triggerCollectPulse();
        const world = getWorldForLevel(this.activeLevel.id);
        this.courseMgr.spawnBurst(
          new Vector3(this.sim.x, this.sim.y + 0.5, this.sim.z + 0.6),
          ev.isCrystal ? Color3.FromHexString(world.accentHex) : new Color3(1, 0.84, 0.2),
          ev.isCrystal ? 16 : 9
        );
      } else if (ev.type === 'jump') {
        this.audio.playJump();
      } else if (ev.type === 'land') {
        this.robot?.setAnimationState('landing', 0.14);
      } else if (ev.type === 'barrier') {
        this.audio.playWrong();
        this.triggerCameraShake(0.36, 0.36);
        this.robot?.setAnimationState('wrong', 0.55);
        this.showBanner('Energy Barrier Hit! Jump with Space', 'bad');
      } else if (ev.type === 'finish' || ev.type === 'mode_timeout') {
        this.finishRun();
      }
    }

    // Sync recycled coins & barriers smoothly with visual meshes
    for (let i = 0; i < this.sim.coins.length; i++) {
      if (this.sim.coins[i].collected && this.courseMgr.coins[i]) {
        this.courseMgr.coins[i].collected = true;
        this.courseMgr.coins[i].mesh.isVisible = false;
      }
    }
  }

  private triggerCameraShake(intensity: number, duration = 0.28): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(0.08, duration);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private showBanner(text: string, kind: 'good' | 'bad' | 'bonus' | 'timeout'): void {
    this.feedbackBanner = { text, kind };
    this.bannerTimer = 2.0;
  }

  private showReward(text: string): void {
    this.rewardSeq += 1;
    this.rewardPopup = { id: this.rewardSeq, text, kind: 'xp' };
    this.rewardTimer = 1.8;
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
    const settings = this.progress.getSettings();
    const totalQ = sim ? Math.max(1, sim.questionQueue.length + sim.bossQuestionsTotal) : 1;
    const currentQNum = sim ? Math.min(totalQ, sim.questionIndex + sim.bossIndex + 1) : 1;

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
      speedMps: Number((sim?.speed ?? this.activeLevel.baseSpeed).toFixed(1)),
      questionIndex: currentQNum,
      questionTotal: totalQ,
      questionTimeRemainingSec: sim?.questionTimeRemainingSec ?? this.activeLevel.questionTimeSec,
      questionTimeLimitSec: sim?.questionTimeLimitSec ?? this.activeLevel.questionTimeSec,
      nextChallengeInSec: sim?.challengeCooldownSec ?? 2.6,
      modeTimerRemainingSec: sim?.modeTimerRemainingSec ?? null,
      question: sim?.getCurrentQuestion() ?? null,
      bossStep:
        sim && sim.bossActive
          ? { current: sim.bossIndex + 1, total: sim.bossQuestionsTotal }
          : null,
      selectedPortal: sim?.selectedPortal ?? null,
      hoveredPortal: this.hoveredPortal,
      activeLane: sim?.lane ?? 1,
      sfxMuted: (this.context?.muted ?? false) || !settings.sfxEnabled,
      musicEnabled: settings.musicEnabled && !(this.context?.muted ?? false),
      feedbackBanner: this.bannerTimer > 0 ? this.feedbackBanner : null,
      explanationText: this.explanationTimer > 0 ? this.explanationText : null,
      rewardPopup: this.rewardTimer > 0 ? this.rewardPopup : null,
    };
  }

  private stepFrame(dt: number): void {
    if (this.isHubScreen()) {
      const t = performance.now() / 1000;
      this.courseMgr?.update(dt, t, 0);
      this.worldMapMgr?.update(dt, t);
      const yaw = Math.PI + (this.screen === 'skins' ? this.skinOrbitAngle : 0.28);
      this.robot?.updateVisual(dt, new Vector3(0, 0.14, 2), 0, 0, true, 0, undefined, yaw);

      if (this.camera) {
        const aspect = this.engine ? this.engine.getAspectRatio(this.camera) : 1.6;
        const targetFov = aspect < 0.78 ? 1.06 : aspect < 1.0 ? 0.96 : 0.82;
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);

        let desiredPos = new Vector3(Math.sin(t * 0.35) * 1.15, 2.55, -4.4);
        let desiredLook = new Vector3(0, 1.5, 4.5);

        if (this.screen === 'skins') {
          desiredPos = new Vector3(0, 2.1, -3.45);
          desiredLook = new Vector3(0, 1.38, 2.0);
        } else if (this.screen === 'world_map' && this.worldMapMgr) {
          const focus = this.worldMapMgr.getSelectedWorldFocus();
          desiredPos = focus.pos;
          desiredLook = focus.look;
        } else if (this.screen === 'level_select' && this.worldMapMgr) {
          const focus = this.worldMapMgr.getLevelPathwayCamera();
          desiredPos = focus.pos;
          desiredLook = focus.look;
        }

        const blend = Math.min(1, dt * 5.2);
        Vector3.LerpToRef(this.camPos, desiredPos, blend, this.camPos);
        Vector3.LerpToRef(this.camLook, desiredLook, blend, this.camLook);
        this.camera.position.copyFrom(this.camPos);
        this.camera.setTarget(this.camLook);
      }
      return;
    }

    if (this.screen !== 'playing' || !this.sim || !this.courseMgr) {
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

    // Sync simulation coins/barriers with CourseManager chunk recycling
    for (let i = 0; i < this.courseMgr.coins.length; i++) {
      this.sim.coins[i].z = this.courseMgr.coins[i].z;
      this.sim.coins[i].collected = this.courseMgr.coins[i].collected;
    }
    for (let i = 0; i < this.courseMgr.barriers.length; i++) {
      this.sim.barriers[i].z = this.courseMgr.barriers[i].z;
      this.sim.barriers[i].hit = this.courseMgr.barriers[i].hit;
    }

    if (this.sim.finishPortalZ !== null && !this.finishPortalShown) {
      this.finishPortalShown = true;
      this.courseMgr.showFinishPortal(this.sim.finishPortalZ);
    }

    this.courseMgr.setActiveLane(this.sim.lane, this.hoveredPortal);
    this.courseMgr.updateGatePosition(this.sim.gateWorldZ);
    this.courseMgr.update(dt, this.sim.elapsedSec, this.sim.z);
    this.robot?.updateVisual(
      dt,
      new Vector3(this.sim.x, this.sim.y, this.sim.z),
      this.sim.lateralVel,
      this.sim.speed,
      this.sim.grounded,
      this.sim.vy,
      () => this.audio.playFootstep((this.sim?.speed ?? 16.5) / 16.5)
    );

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }

    // Dynamic responsive third-person follow camera with subtle sprint bob, speed FOV & impact shake
    if (this.camera) {
      const aspect = this.engine ? this.engine.getAspectRatio(this.camera) : 1.6;
      const portraitPullback = aspect < 1.0 ? (1.0 - aspect) * 4.2 : 0;
      const baseFov = aspect < 0.75 ? 1.04 : aspect < 1.0 ? 0.96 : 0.84;
      const speedFov = Math.min(0.14, Math.max(0, (this.sim.speed - 16) * 0.0085));
      this.camera.fov += (baseFov + speedFov - this.camera.fov) * Math.min(1, dt * 6);

      const camMode = this.sim.getCameraMode();
      const bobY = this.sim.grounded ? Math.sin(this.sim.elapsedSec * 14.5) * 0.055 : 0;
      const bobX = this.sim.grounded ? Math.cos(this.sim.elapsedSec * 7.25) * 0.035 : 0;

      const desiredPos =
        camMode === 'portal'
          ? new Vector3(this.sim.x * 0.65 + bobX, 3.45 + this.sim.y * 0.4 + bobY + portraitPullback * 0.25, this.sim.z - 6.6 - portraitPullback)
          : camMode === 'challenge'
            ? new Vector3(this.sim.x * 0.35 + bobX, 4.4 + this.sim.y * 0.4 + bobY + portraitPullback * 0.35, this.sim.z - 8.1 - portraitPullback)
            : new Vector3(this.sim.x * 0.42 + bobX, 4.75 + this.sim.y * 0.45 + bobY + portraitPullback * 0.35, this.sim.z - 8.6 - portraitPullback);

      const desiredLook = new Vector3(
        this.sim.x * 0.45,
        camMode === 'challenge' ? 3.1 : 2.3 + this.sim.y * 0.3,
        this.sim.z + 14.5
      );

      const blend = Math.min(1, dt * 7.2);
      Vector3.LerpToRef(this.camPos, desiredPos, blend, this.camPos);
      Vector3.LerpToRef(this.camLook, desiredLook, blend, this.camLook);

      if (this.shakeTimer > 0 && this.shakeIntensity > 0) {
        const decay = this.shakeTimer / this.shakeDuration;
        const mag = this.shakeIntensity * decay;
        this.camera.position.set(
          this.camPos.x + (Math.random() - 0.5) * mag * 2,
          this.camPos.y + (Math.random() - 0.5) * mag * 1.6,
          this.camPos.z
        );
      } else {
        this.camera.position.copyFrom(this.camPos);
      }
      this.camera.setTarget(this.camLook);
    }

    const now = performance.now();
    if (now - this.lastHudEmit > 55) {
      this.lastHudEmit = now;
      const snap = this.buildHudSnapshot();
      this.ui?.updateHud(snap);
      this.context?.onHudUpdate?.({
        score: snap.score,
        coins: snap.coins,
        timeRemainingSec:
          snap.phase === 'challenge' && snap.mode !== 'practice'
            ? Math.ceil(snap.questionTimeRemainingSec)
            : undefined,
        statusText: snap.question?.prompt,
        isPaused: false,
      });
    }
  }

  public openHub(): void {
    this.screen = 'menu';
    this.sim = null;
    this.buildPreviewCourse();
    this.syncHubScene();
    this.context?.onHudUpdate?.({ isPaused: false, statusText: 'Main Menu' });
    this.ui?.renderHubView(
      'menu',
      this.progress.getProgress(),
      this.progress.getSettings(),
      this.selectedWorldId,
      this.selectedLevelId
    );
  }

  public start(): void {
    this.openHub();
  }

  public pause(): void {
    if (this.screen !== 'playing') return;
    this.screen = 'paused';
    this.audio.stopMusicLoop();
    this.context?.onHudUpdate?.({ isPaused: true });
    this.ui?.renderPause(this.progress.getProgress(), this.progress.getSettings());
  }

  public resume(): void {
    if (this.screen !== 'paused' || !this.sim) return;
    this.pausedByVisibility = false;
    this.screen = 'playing';
    this.audio.unlock();
    this.context?.onHudUpdate?.({ isPaused: false });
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
    this.screen = 'menu';
    if (this.keyDownHandler) window.removeEventListener('keydown', this.keyDownHandler);
    if (this.resizeHandler) window.removeEventListener('resize', this.resizeHandler);
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
    }
    if (this.pointerDownHandler && this.canvas) this.canvas.removeEventListener('pointerdown', this.pointerDownHandler);
    if (this.pointerMoveHandler && this.canvas) this.canvas.removeEventListener('pointermove', this.pointerMoveHandler);
    if (this.pointerUpHandler) window.removeEventListener('pointerup', this.pointerUpHandler);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.ui?.dispose();
    this.ui = null;
    this.robot?.dispose();
    this.robot = null;
    this.worldMapMgr?.dispose();
    this.worldMapMgr = null;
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
