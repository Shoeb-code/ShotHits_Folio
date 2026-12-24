import { Engine, FreeCamera, Scene, Vector3 } from '@babylonjs/core';
import {
  PerformanceMonitor,
  type GameContext,
  type GameInstance,
  type GraphicsSettings,
  type TouchInputState,
} from '@playgrid/game-sdk';
import { WaterSortAudio } from './audio/WaterSortAudio.js';
import {
  TOTAL_LEVELS,
  applyPourMove,
  canPour,
  cloneTubes,
  computeStarsForMoves,
  findBestHint,
  generateLevel,
  hasAnyValidMove,
  isPuzzleSolved,
  isTubeComplete,
} from './engine/WaterSortPuzzle.js';
import {
  loadWaterSortProgress,
  loadWaterSortSettings,
  saveWaterSortProgress,
  saveWaterSortSettings,
} from './managers/WaterSortStorage.js';
import { WaterSortScene } from './scene/WaterSortScene.js';
import type {
  LevelConfig,
  TubeState,
  VictorySummary,
  WaterSortHudState,
  WaterSortProgressState,
  WaterSortSettings,
} from './types.js';
import { WaterSortUI } from './ui/WaterSortUI.js';

export * from './types.js';
export * from './engine/WaterSortPuzzle.js';
export * from './audio/WaterSortAudio.js';
export * from './managers/WaterSortStorage.js';
export * from './scene/WaterSortScene.js';

const EXTRA_TUBE_COST = 25;

interface MoveHistoryEntry {
  tubes: TubeState[];
  moves: number;
  extraTubeUsed: boolean;
}

export class WaterSort3DGame implements GameInstance {
  public readonly id = 'water-sort-3d';

  private canvas: HTMLCanvasElement | null = null;
  private engine: Engine | null = null;
  private scene: Scene | null = null;
  private camera: FreeCamera | null = null;
  private context: GameContext | null = null;

  private audio = new WaterSortAudio();
  private perf = new PerformanceMonitor('webgl2');
  private scene3d: WaterSortScene | null = null;
  private ui: WaterSortUI | null = null;

  private progress: WaterSortProgressState = loadWaterSortProgress();
  private settings: WaterSortSettings = loadWaterSortSettings();
  private levelConfig: LevelConfig = generateLevel(1);
  private tubes: TubeState[] = [];
  private history: MoveHistoryEntry[] = [];
  private moves = 0;
  private extraTubeUsed = false;
  private selectedTube: number | null = null;
  private hoveredTube: number | null = null;
  private hintMove: { from: number; to: number } | null = null;

  private screen: 'menu' | 'playing' | 'paused' | 'victory' = 'menu';
  private isAnimating = false;
  private disposed = false;

  private resizeObserver: ResizeObserver | null = null;
  private keyDownHandler: ((e: KeyboardEvent) => void) | null = null;
  private resizeHandler: (() => void) | null = null;
  private pointerDownHandler: ((e: PointerEvent) => void) | null = null;
  private pointerMoveHandler: ((e: PointerEvent) => void) | null = null;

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

    const muted = context.muted || !this.settings.sfxEnabled;
    this.audio.configure(muted, Math.min(context.volume ?? 0.75, this.settings.sfxVolume));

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
    const qScale =
      this.settings.graphicsQuality === 'low' ? 1.5 : this.settings.graphicsQuality === 'medium' ? 1.15 : 1;
    this.engine.setHardwareScalingLevel(qScale);

    this.scene = new Scene(this.engine);
    this.camera = new FreeCamera('ws-cam', new Vector3(0, 6.2, -14.5), this.scene);
    this.camera.setTarget(new Vector3(0, 1.85, 0));
    this.camera.minZ = 0.2;
    this.camera.maxZ = 140;

    this.scene3d = new WaterSortScene(this.scene, this.graphicsSettings.shadowsEnabled);
    this.scene3d.setGraphicsQuality(this.settings.graphicsQuality, this.graphicsSettings.shadowsEnabled);

    this.ui = new WaterSortUI(container, {
      onPlayLevel: (lv) => {
        this.audio.unlock();
        this.audio.playClick();
        this.startLevel(lv);
      },
      onUndo: () => {
        this.audio.unlock();
        this.undo();
      },
      onRestart: () => {
        this.audio.unlock();
        this.audio.playClick();
        this.restart();
      },
      onHint: () => {
        this.audio.unlock();
        this.triggerHint();
      },
      onAddExtraTube: () => {
        this.audio.unlock();
        this.addExtraTube();
      },
      onPause: () => this.pause(),
      onResume: () => this.resume(),
      onOpenMenu: () => this.openStartMenu(),
      onToggleMute: () => {
        const next = !this.settings.sfxEnabled;
        this.updateSettings({ sfxEnabled: next });
        if (this.screen === 'playing') {
          this.ui?.updateGameplayHud(this.buildHudState(), this.isEffectivelyMuted());
        }
      },
      onUpdateSettings: (patch) => this.updateSettings(patch),
    });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.engine?.resize();
        if (this.scene3d && this.engine && this.camera) {
          this.scene3d.updateCameraFraming(
            this.tubes.length,
            undefined,
            undefined,
            this.engine.getAspectRatio(this.camera),
            this.screen === 'menu'
          );
        }
      });
      this.resizeObserver.observe(container);
    }

    this.bindInputs();
    this.openStartMenu();

    this.engine.runRenderLoop(() => {
      if (this.disposed || !this.scene || !this.engine || !this.camera) return;
      const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
      const t = performance.now() / 1000;
      const aspect = this.engine.getAspectRatio(this.camera);

      if (this.screen !== 'paused') {
        this.scene3d?.update(dt, t, aspect, this.screen === 'menu');
      }
      this.scene.render();

      const metrics = this.perf.recordFrame(this.engine.getDeltaTime(), this.graphicsSettings.adaptiveResolution);
      if (metrics) {
        this.engine.setHardwareScalingLevel(metrics.adaptiveScale);
        this.context?.onMetrics?.(metrics);
      }
    });

    this.context.onReady?.();
  }

  private isEffectivelyMuted(): boolean {
    return (this.context?.muted ?? false) || !this.settings.sfxEnabled;
  }

  private updateSettings(patch: Partial<WaterSortSettings>): void {
    this.settings = { ...this.settings, ...patch };
    saveWaterSortSettings(this.settings);
    this.audio.configure(
      this.isEffectivelyMuted(),
      Math.min(this.context?.volume ?? 0.75, this.settings.sfxVolume)
    );
    if (patch.graphicsQuality && this.engine && this.scene3d) {
      const scale = patch.graphicsQuality === 'low' ? 1.5 : patch.graphicsQuality === 'medium' ? 1.15 : 1;
      this.engine.setHardwareScalingLevel(scale);
      this.scene3d.setGraphicsQuality(patch.graphicsQuality, this.graphicsSettings.shadowsEnabled);
    }
  }

  private pickTubeAtPointer(clientX: number, clientY: number): number | null {
    if (!this.scene || !this.canvas || this.screen !== 'playing' || this.isAnimating) return null;
    const rect = this.canvas.getBoundingClientRect();
    const pick = this.scene.pick(clientX - rect.left, clientY - rect.top);
    const meta = pick?.pickedMesh?.metadata as { tubeIndex?: number } | undefined;
    return meta && typeof meta.tubeIndex === 'number' ? meta.tubeIndex : null;
  }

  private bindInputs(): void {
    this.keyDownHandler = (e: KeyboardEvent) => {
      if (this.disposed || e.repeat) return;
      if (e.code === 'Escape') {
        if (this.screen === 'playing' && !this.isAnimating) this.pause();
        else if (this.screen === 'paused') this.resume();
        return;
      }
      if (this.screen !== 'playing' || this.isAnimating) return;

      if (e.code === 'KeyZ' || e.code === 'KeyU') {
        e.preventDefault();
        this.undo();
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        this.restart();
      } else if (e.code === 'KeyH') {
        e.preventDefault();
        this.triggerHint();
      }
    };
    window.addEventListener('keydown', this.keyDownHandler);

    this.resizeHandler = () => {
      this.engine?.resize();
    };
    window.addEventListener('resize', this.resizeHandler);

    if (this.canvas) {
      this.pointerDownHandler = (e: PointerEvent) => {
        if (this.screen !== 'playing' || this.isAnimating) return;
        const idx = this.pickTubeAtPointer(e.clientX, e.clientY);
        if (idx !== null) {
          this.audio.unlock();
          this.handleTubeSelection(idx);
        } else if (this.selectedTube !== null) {
          this.selectedTube = null;
          this.audio.playDeselect();
          this.syncSceneInteraction();
          this.ui?.updateGameplayHud(this.buildHudState(), this.isEffectivelyMuted());
        }
      };
      this.pointerMoveHandler = (e: PointerEvent) => {
        const idx = this.pickTubeAtPointer(e.clientX, e.clientY);
        if (idx !== this.hoveredTube) {
          this.hoveredTube = idx;
          this.syncSceneInteraction();
          if (this.canvas) this.canvas.style.cursor = idx !== null ? 'pointer' : 'default';
        }
      };
      this.canvas.addEventListener('pointerdown', this.pointerDownHandler);
      this.canvas.addEventListener('pointermove', this.pointerMoveHandler);
    }
  }

  private syncSceneInteraction(): void {
    this.scene3d?.setInteractionState(this.selectedTube, this.hoveredTube, this.hintMove);
  }

  private buildHudState(): WaterSortHudState {
    let completed = 0;
    for (const t of this.tubes) {
      if (isTubeComplete(t)) completed += 1;
    }
    return {
      level: this.levelConfig.level,
      difficulty: this.levelConfig.difficulty,
      moves: this.moves,
      parMoves: this.levelConfig.parMoves,
      undoCount: this.history.length,
      canAddExtraTube: !this.extraTubeUsed,
      extraTubeCost: EXTRA_TUBE_COST,
      crystals: this.progress.crystals,
      selectedTube: this.selectedTube,
      hintMove: this.hintMove,
      isAnimating: this.isAnimating,
      completedTubes: completed,
      totalColorTubes: this.levelConfig.numColors,
    };
  }

  public openStartMenu(): void {
    if (this.isAnimating) return;
    this.screen = 'menu';
    const preview = generateLevel(Math.min(4, Math.max(1, this.progress.unlockedLevel)));
    this.tubes = cloneTubes(preview.initialTubes);
    const aspect = this.engine && this.camera ? this.engine.getAspectRatio(this.camera) : 1.6;
    this.scene3d?.buildPuzzleTubes(this.tubes, aspect, true);
    this.scene3d?.updateCameraFraming(this.tubes.length, undefined, undefined, aspect, true, true);
    this.context?.onHudUpdate?.({ isPaused: false, statusText: 'Lobby' });
    this.ui?.renderStartMenu(this.progress, this.settings);
  }

  public startLevel(levelNumber: number): void {
    const safeLv = Math.max(1, Math.min(TOTAL_LEVELS, Math.min(levelNumber, this.progress.unlockedLevel)));
    this.levelConfig = generateLevel(safeLv);
    this.tubes = cloneTubes(this.levelConfig.initialTubes);
    this.history = [];
    this.moves = 0;
    this.extraTubeUsed = false;
    this.selectedTube = null;
    this.hoveredTube = null;
    this.hintMove = null;
    this.isAnimating = false;
    this.screen = 'playing';

    const aspect = this.engine && this.camera ? this.engine.getAspectRatio(this.camera) : 1.6;
    this.scene3d?.buildPuzzleTubes(this.tubes, aspect);
    this.context?.onHudUpdate?.({
      score: 0,
      isPaused: false,
      statusText: `Level ${safeLv}`,
    });
    this.ui?.mountGameplayHud(this.buildHudState(), this.isEffectivelyMuted());
    this.canvas?.focus();
  }

  private handleTubeSelection(idx: number): void {
    if (this.isAnimating || this.screen !== 'playing') return;

    // First selection
    if (this.selectedTube === null) {
      if (this.tubes[idx].length === 0) {
        this.audio.playInvalid();
        this.scene3d?.triggerInvalidShake(idx);
        this.ui?.showToast('Pick a tube with liquid first', 'warn');
        return;
      }
      if (isTubeComplete(this.tubes[idx])) {
        this.audio.playInvalid();
        this.scene3d?.triggerInvalidShake(idx);
        this.ui?.showToast('Tube is already sorted!', 'good');
        return;
      }
      this.selectedTube = idx;
      this.audio.playSelect();
      this.syncSceneInteraction();
      this.ui?.updateGameplayHud(this.buildHudState(), this.isEffectivelyMuted());
      return;
    }

    // Deselect same tube
    if (this.selectedTube === idx) {
      this.selectedTube = null;
      this.audio.playDeselect();
      this.syncSceneInteraction();
      this.ui?.updateGameplayHud(this.buildHudState(), this.isEffectivelyMuted());
      return;
    }

    // Validate pour move (Source -> Destination)
    const fromIdx = this.selectedTube;
    const toIdx = idx;
    if (!canPour(this.tubes, fromIdx, toIdx)) {
      this.audio.playInvalid();
      this.scene3d?.triggerInvalidShake(toIdx);
      const dest = this.tubes[toIdx];
      const msg =
        dest.length >= 4
          ? 'Destination tube is full!'
          : 'Colours must match top liquid or tube must be empty';
      this.ui?.showToast(msg, 'warn');
      this.selectedTube = null;
      this.syncSceneInteraction();
      this.ui?.updateGameplayHud(this.buildHudState(), this.isEffectivelyMuted());
      return;
    }

    // Execute pour & lock input until pour + return completes
    const srcBefore = [...this.tubes[fromIdx]];
    const destBefore = [...this.tubes[toIdx]];
    const applied = applyPourMove(this.tubes, fromIdx, toIdx);
    if (!applied) return;

    this.history.push({
      tubes: cloneTubes(this.tubes),
      moves: this.moves,
      extraTubeUsed: this.extraTubeUsed,
    });
    this.tubes = applied.nextTubes;
    this.moves += 1;
    this.selectedTube = null;
    this.hintMove = null;
    this.isAnimating = true;
    this.syncSceneInteraction();
    this.ui?.updateGameplayHud(this.buildHudState(), this.isEffectivelyMuted());

    this.audio.playPour(applied.move.amount, destBefore.length + applied.move.amount);

    this.scene3d?.triggerPourAnimation({
      fromIdx,
      toIdx,
      srcOldTubes: srcBefore,
      srcNewTubes: [...this.tubes[fromIdx]],
      destOldTubes: destBefore,
      destNewTubes: [...this.tubes[toIdx]],
      color: applied.move.color,
      amount: applied.move.amount,
      completedDest: applied.move.completedDestTube,
      onComplete: () => {
        if (this.disposed) return;
        this.isAnimating = false;
        if (applied.move.completedDestTube) {
          this.audio.playTubeComplete();
        }
        this.ui?.updateGameplayHud(this.buildHudState(), this.isEffectivelyMuted());

        if (isPuzzleSolved(this.tubes)) {
          this.completeLevel();
        } else if (!hasAnyValidMove(this.tubes)) {
          this.ui?.showToast('No moves left — use Undo, Restart, or +1 Tube!', 'warn');
        }
      },
    });
  }

  public undo(): void {
    if (this.isAnimating || this.screen !== 'playing' || this.history.length === 0) return;
    const prev = this.history.pop()!;
    this.tubes = prev.tubes;
    this.moves = prev.moves;
    this.extraTubeUsed = prev.extraTubeUsed;
    this.selectedTube = null;
    this.hintMove = null;
    this.audio.playUndo();

    const aspect = this.engine && this.camera ? this.engine.getAspectRatio(this.camera) : 1.6;
    if (this.tubes.length !== this.scene3d?.getTubeCount()) {
      this.scene3d?.buildPuzzleTubes(this.tubes, aspect, false);
    } else {
      this.scene3d?.syncAllTubes(this.tubes);
    }
    this.syncSceneInteraction();
    this.ui?.updateGameplayHud(this.buildHudState(), this.isEffectivelyMuted());
  }

  public triggerHint(): void {
    if (this.isAnimating || this.screen !== 'playing') return;
    const hint = findBestHint(this.tubes);
    if (!hint) {
      this.audio.playInvalid();
      this.ui?.showToast('No valid moves left — Undo or Restart!', 'warn');
      return;
    }
    this.hintMove = hint;
    this.selectedTube = hint.from;
    this.audio.playHint();
    this.syncSceneInteraction();
    this.ui?.showToast(`Hint: Tube ${hint.from + 1} → Tube ${hint.to + 1}`, 'info');
    this.ui?.updateGameplayHud(this.buildHudState(), this.isEffectivelyMuted());
  }

  public addExtraTube(): void {
    if (this.isAnimating || this.screen !== 'playing' || this.extraTubeUsed) return;
    if (this.progress.crystals < EXTRA_TUBE_COST) {
      this.audio.playInvalid();
      this.ui?.showToast(`Need ${EXTRA_TUBE_COST} Crystals for +1 Tube`, 'warn');
      return;
    }
    this.history.push({
      tubes: cloneTubes(this.tubes),
      moves: this.moves,
      extraTubeUsed: this.extraTubeUsed,
    });
    this.extraTubeUsed = true;
    this.progress.crystals -= EXTRA_TUBE_COST;
    saveWaterSortProgress(this.progress);

    this.tubes.push([]);
    this.selectedTube = null;
    this.hintMove = null;
    this.audio.playTubeComplete();

    const aspect = this.engine && this.camera ? this.engine.getAspectRatio(this.camera) : 1.6;
    this.scene3d?.buildPuzzleTubes(this.tubes, aspect, false);
    this.syncSceneInteraction();
    this.ui?.showToast('Added 1 Extra Empty Tube!', 'good');
    this.ui?.updateGameplayHud(this.buildHudState(), this.isEffectivelyMuted());
  }

  private completeLevel(): void {
    this.screen = 'victory';
    this.audio.playVictory();
    this.scene3d?.celebrateVictory();

    const starsEarned = computeStarsForMoves(this.moves, this.levelConfig);
    const crystalsEarned = 15 + starsEarned * 5;
    const prevRec = this.progress.levels[this.levelConfig.level];
    const isBestMoves = !prevRec?.bestMoves || this.moves < prevRec.bestMoves;

    const nextUnlocked =
      this.levelConfig.level >= this.progress.unlockedLevel && this.levelConfig.level < TOTAL_LEVELS
        ? this.levelConfig.level + 1
        : null;

    if (nextUnlocked) {
      this.progress.unlockedLevel = Math.max(this.progress.unlockedLevel, nextUnlocked);
    }
    this.progress.crystals += crystalsEarned;
    this.progress.levels[this.levelConfig.level] = {
      completed: true,
      stars: Math.max(prevRec?.stars ?? 0, starsEarned) as 0 | 1 | 2 | 3,
      bestMoves: prevRec?.bestMoves ? Math.min(prevRec.bestMoves, this.moves) : this.moves,
    };
    saveWaterSortProgress(this.progress);

    const scoreValue = this.levelConfig.level * 120 + starsEarned * 100 + Math.max(0, 60 - this.moves * 2);
    this.context?.onScore?.(scoreValue, {
      level: this.levelConfig.level,
      moves: this.moves,
      stars: starsEarned,
    });
    this.context?.onGameOver?.(scoreValue, {
      level: this.levelConfig.level,
      moves: this.moves,
      stars: starsEarned,
      won: true,
    });

    const summary: VictorySummary = {
      level: this.levelConfig.level,
      difficulty: this.levelConfig.difficulty,
      moves: this.moves,
      parMoves: this.levelConfig.parMoves,
      starsEarned,
      crystalsEarned,
      isBestMoves,
      nextLevelUnlocked: nextUnlocked,
    };

    this.ui?.renderVictory(summary, this.progress, this.settings);
  }

  public start(): void {
    this.openStartMenu();
  }

  public pause(): void {
    if (this.screen !== 'playing' || this.isAnimating) return;
    this.screen = 'paused';
    this.context?.onHudUpdate?.({ isPaused: true });
    this.ui?.renderPause(this.levelConfig.level, this.settings);
  }

  public resume(): void {
    if (this.screen !== 'paused') return;
    this.screen = 'playing';
    this.audio.unlock();
    this.context?.onHudUpdate?.({ isPaused: false });
    this.ui?.mountGameplayHud(this.buildHudState(), this.isEffectivelyMuted());
    this.canvas?.focus();
  }

  public restart(): void {
    if (this.isAnimating) return;
    this.startLevel(this.levelConfig.level);
  }

  public setGraphics(settings: Partial<GraphicsSettings>): void {
    this.graphicsSettings = { ...this.graphicsSettings, ...settings };
    if (settings.quality) {
      this.updateSettings({ graphicsQuality: settings.quality });
    } else if (this.engine && settings.hardwareScalingLevel) {
      this.engine.setHardwareScalingLevel(settings.hardwareScalingLevel);
    }
  }

  public setMuted(muted: boolean, volume?: number): void {
    this.audio.configure(
      muted || !this.settings.sfxEnabled,
      Math.min(volume ?? 0.75, this.settings.sfxVolume)
    );
    if (this.screen === 'playing') {
      this.ui?.updateGameplayHud(this.buildHudState(), muted || !this.settings.sfxEnabled);
    }
  }

  public setTouchInput(_input: Partial<TouchInputState>): void {
    // Tube taps handled directly via Babylon ray picking on pointerdown
  }

  public async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.screen = 'menu';
    if (this.keyDownHandler) window.removeEventListener('keydown', this.keyDownHandler);
    if (this.resizeHandler) window.removeEventListener('resize', this.resizeHandler);
    if (this.pointerDownHandler && this.canvas) {
      this.canvas.removeEventListener('pointerdown', this.pointerDownHandler);
    }
    if (this.pointerMoveHandler && this.canvas) {
      this.canvas.removeEventListener('pointermove', this.pointerMoveHandler);
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.ui?.dispose();
    this.ui = null;
    this.scene3d?.dispose();
    this.scene3d = null;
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

export function createWaterSortGame(): GameInstance {
  return new WaterSort3DGame();
}
