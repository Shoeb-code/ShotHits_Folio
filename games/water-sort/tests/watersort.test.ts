import { NullEngine, FreeCamera, Scene, Vector3 } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import {
  TOTAL_LEVELS,
  WaterSortScene,
  applyPourMove,
  canPour,
  computeStarsForMoves,
  findBestHint,
  generateLevel,
  getLevelDifficultySpec,
  isPuzzleSolved,
  isTubeComplete,
  solvePuzzle,
  type TubeState,
} from '../src/index';

function withMockCanvas<T>(fn: () => T): T {
  const prevOffscreen = (globalThis as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas;
  (globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas = class MockOffscreenCanvas {
    width: number;
    height: number;
    constructor(w = 64, h = 256) {
      this.width = w;
      this.height = h;
    }
    getContext() {
      return {
        createLinearGradient: () => ({ addColorStop: () => undefined }),
        fillStyle: '',
        fillRect: () => undefined,
        clearRect: () => undefined,
      };
    }
  };
  try {
    return fn();
  } finally {
    (globalThis as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas = prevOffscreen;
  }
}

describe('Water Sort Puzzle 3D — Core Rules, Solver, 120 Levels & Babylon Scene', () => {
  it('validates valid pours, same-colour, empty tube, full tube, invalid pours, partial pours, and completion', () => {
    const board: TubeState[] = [
      ['azure', 'crimson', 'crimson', 'crimson'], // 0: 3 crimson on top
      ['crimson', 'crimson'],                     // 1: 2 free slots above crimson -> partial pour of 2
      ['azure', 'azure', 'azure', 'azure'],       // 2: full complete tube
      ['emerald', 'amber', 'emerald'],            // 3: emerald on top
      [],                                         // 4: empty tube
    ];

    // Invalid moves do not modify state
    expect(canPour(board, 0, 0)).toBe(false); // self
    expect(canPour(board, 4, 0)).toBe(false); // empty source
    expect(canPour(board, 0, 2)).toBe(false); // full destination
    expect(canPour(board, 0, 3)).toBe(false); // mismatched color
    expect(applyPourMove(board, 0, 3)).toBeNull();

    // Partial pour: src has 3 crimson, dest has 2 free slots -> pours 2, completes tube 1!
    expect(canPour(board, 0, 1)).toBe(true);
    const partial = applyPourMove(board, 0, 1)!;
    expect(partial.move.amount).toBe(2);
    expect(partial.move.completedDestTube).toBe(true);
    expect(partial.nextTubes[0]).toEqual(['azure', 'crimson']);
    expect(partial.nextTubes[1]).toEqual(['crimson', 'crimson', 'crimson', 'crimson']);
    expect(isTubeComplete(partial.nextTubes[1])).toBe(true);

    // Pour remaining top crimson into empty tube
    const toEmpty = applyPourMove(partial.nextTubes, 0, 4)!;
    expect(toEmpty.move.amount).toBe(1);
    expect(toEmpty.nextTubes[4]).toEqual(['crimson']);
    expect(isPuzzleSolved(toEmpty.nextTubes)).toBe(false);

    // Solved state check
    const solvedBoard: TubeState[] = [
      ['crimson', 'crimson', 'crimson', 'crimson'],
      ['azure', 'azure', 'azure', 'azure'],
      [],
      [],
    ];
    expect(isPuzzleSolved(solvedBoard)).toBe(true);
  });

  it('finds valid hints using the solver and calculates move stars', () => {
    const cfg = generateLevel(1);
    const hint = findBestHint(cfg.initialTubes);
    expect(hint).not.toBeNull();
    expect(canPour(cfg.initialTubes, hint!.from, hint!.to)).toBe(true);
    expect(computeStarsForMoves(cfg.parMoves, cfg)).toBe(3);
    expect(computeStarsForMoves(cfg.parMoves + 20, cfg)).toBe(1);
  });

  it('generates all 120 levels across Easy/Medium/Hard/Expert with every level verified solvable', () => {
    for (let lv = 1; lv <= TOTAL_LEVELS; lv++) {
      const spec = getLevelDifficultySpec(lv);
      if (lv <= 20) expect(spec.difficulty).toBe('easy');
      else if (lv <= 50) expect(spec.difficulty).toBe('medium');
      else if (lv <= 85) expect(spec.difficulty).toBe('hard');
      else expect(spec.difficulty).toBe('expert');

      const cfg = generateLevel(lv);
      expect(cfg.initialTubes.length).toBe(cfg.numColors + cfg.emptyTubes);
      expect(isPuzzleSolved(cfg.initialTubes)).toBe(false);
      const solved = solvePuzzle(cfg.initialTubes, 18000);
      expect(solved.solvable).toBe(true);
    }
  });

  it('renders 3D glass tubes in Babylon, runs complete pour animation lifecycle, and cleans up', () => {
    withMockCanvas(() => {
      const engine = new NullEngine();
      const scene = new Scene(engine);
      const cam = new FreeCamera('ws-test-cam', new Vector3(0, 6, -14), scene);
      cam.setTarget(new Vector3(0, 1.8, 0));

      const wsScene = new WaterSortScene(scene, false);
      const easyCfg = generateLevel(1); // 5 tubes
      wsScene.buildPuzzleTubes(easyCfg.initialTubes, 1.78);
      wsScene.update(1 / 60, 0, 1.78, false);
      const desktopDist = Math.abs(cam.position.z);
      expect(desktopDist).toBeGreaterThanOrEqual(11.5);

      const cfg = generateLevel(25); // Medium 2-row level (9 tubes)
      wsScene.buildPuzzleTubes(cfg.initialTubes, 1.6);
      expect(wsScene.getTubeCount()).toBe(cfg.initialTubes.length);

      // Verify responsive mobile portrait layout handles 12-tube Expert boards without clipping
      const expertCfg = generateLevel(100);
      wsScene.buildPuzzleTubes(expertCfg.initialTubes, 0.56);
      wsScene.update(1 / 60, 0.1, 0.56, false);
      const portraitDist = Math.abs(cam.position.z);
      expect(wsScene.getTubeCount()).toBe(expertCfg.initialTubes.length);
      expect(portraitDist).toBeGreaterThan(desktopDist);

      // Run a full pour animation frame-by-frame to completion
      const hint = findBestHint(expertCfg.initialTubes)!;
      const srcBefore = [...expertCfg.initialTubes[hint.from]];
      const destBefore = [...expertCfg.initialTubes[hint.to]];
      const applied = applyPourMove(expertCfg.initialTubes, hint.from, hint.to)!;

      let finished = false;
      wsScene.triggerPourAnimation({
        fromIdx: hint.from,
        toIdx: hint.to,
        srcOldTubes: srcBefore,
        srcNewTubes: [...applied.nextTubes[hint.from]],
        destOldTubes: destBefore,
        destNewTubes: [...applied.nextTubes[hint.to]],
        color: applied.move.color,
        amount: applied.move.amount,
        completedDest: applied.move.completedDestTube,
        onComplete: () => {
          finished = true;
        },
      });

      for (let i = 0; i < 80 && !finished; i++) {
        wsScene.update(1 / 60, i / 60, 0.56, false);
      }
      expect(finished).toBe(true);

      wsScene.triggerInvalidShake(0);
      wsScene.celebrateVictory();
      wsScene.dispose();
      scene.dispose();
      engine.dispose();
    });
  });
});
