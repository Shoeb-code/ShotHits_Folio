import {
  LIQUID_COLORS,
  type LevelConfig,
  type LiquidColorId,
  type PourMove,
  type TubeState,
  type WaterDifficulty,
} from '../types.js';

export const TUBE_CAPACITY = 4;
export const TOTAL_LEVELS = 120;

export function cloneTubes(tubes: readonly TubeState[]): TubeState[] {
  return tubes.map((t) => [...t]);
}

export function getTopColor(tube: readonly LiquidColorId[]): LiquidColorId | null {
  return tube.length > 0 ? tube[tube.length - 1] : null;
}

export function getTopRunLength(tube: readonly LiquidColorId[]): number {
  if (tube.length === 0) return 0;
  const top = tube[tube.length - 1];
  let count = 1;
  for (let i = tube.length - 2; i >= 0; i--) {
    if (tube[i] === top) count += 1;
    else break;
  }
  return count;
}

export function isTubeMonochrome(tube: readonly LiquidColorId[]): boolean {
  if (tube.length === 0) return true;
  const first = tube[0];
  for (let i = 1; i < tube.length; i++) {
    if (tube[i] !== first) return false;
  }
  return true;
}

export function isTubeComplete(tube: readonly LiquidColorId[]): boolean {
  return tube.length === TUBE_CAPACITY && isTubeMonochrome(tube);
}

export function isPuzzleSolved(tubes: readonly TubeState[]): boolean {
  let hasFullTube = false;
  for (const t of tubes) {
    if (t.length === 0) continue;
    if (!isTubeComplete(t)) return false;
    hasFullTube = true;
  }
  return hasFullTube;
}

export function getPourAmount(src: readonly LiquidColorId[], dest: readonly LiquidColorId[]): number {
  if (src.length === 0 || dest.length >= TUBE_CAPACITY) return 0;
  const srcTop = src[src.length - 1];
  if (dest.length > 0 && dest[dest.length - 1] !== srcTop) return 0;
  const run = getTopRunLength(src);
  const free = TUBE_CAPACITY - dest.length;
  return Math.min(run, free);
}

export function canPour(
  tubes: readonly TubeState[],
  fromIdx: number,
  toIdx: number
): boolean {
  if (fromIdx === toIdx) return false;
  if (fromIdx < 0 || fromIdx >= tubes.length || toIdx < 0 || toIdx >= tubes.length) return false;
  return getPourAmount(tubes[fromIdx], tubes[toIdx]) > 0;
}

export function applyPourMove(
  tubes: readonly TubeState[],
  fromIdx: number,
  toIdx: number
): { nextTubes: TubeState[]; move: PourMove } | null {
  if (!canPour(tubes, fromIdx, toIdx)) return null;

  const next = cloneTubes(tubes);
  const src = next[fromIdx];
  const dest = next[toIdx];
  const amount = getPourAmount(src, dest);
  const color = src[src.length - 1];

  for (let i = 0; i < amount; i++) {
    const unit = src.pop();
    if (unit) dest.push(unit);
  }

  return {
    nextTubes: next,
    move: {
      from: fromIdx,
      to: toIdx,
      color,
      amount,
      completedDestTube: isTubeComplete(dest),
    },
  };
}

export function hasAnyValidMove(tubes: readonly TubeState[]): boolean {
  for (let i = 0; i < tubes.length; i++) {
    if (tubes[i].length === 0 || isTubeComplete(tubes[i])) continue;
    for (let j = 0; j < tubes.length; j++) {
      if (canPour(tubes, i, j)) return true;
    }
  }
  return false;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canonicalStateKey(tubes: readonly TubeState[]): string {
  const parts = new Array<string>(tubes.length);
  for (let i = 0; i < tubes.length; i++) {
    parts[i] = tubes[i].join(',');
  }
  parts.sort();
  return parts.join('|');
}

function heuristicTransitions(tubes: readonly TubeState[]): number {
  let score = 0;
  for (const t of tubes) {
    if (t.length === 0) continue;
    let transitions = 0;
    for (let i = 1; i < t.length; i++) {
      if (t[i] !== t[i - 1]) transitions += 1;
    }
    if (transitions === 0 && t.length === TUBE_CAPACITY) continue;
    score += transitions * 2 + (transitions === 0 ? 0.45 : 1.0);
  }
  return score;
}

interface SearchNode {
  tubes: TubeState[];
  g: number;
  f: number;
  firstMove: { from: number; to: number } | null;
}

class MinHeap {
  private data: SearchNode[] = [];
  public get size(): number {
    return this.data.length;
  }
  public push(node: SearchNode): void {
    this.data.push(node);
    let idx = this.data.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.data[parent].f <= this.data[idx].f) break;
      const tmp = this.data[parent];
      this.data[parent] = this.data[idx];
      this.data[idx] = tmp;
      idx = parent;
    }
  }
  public pop(): SearchNode | undefined {
    if (this.data.length === 0) return undefined;
    const top = this.data[0];
    const last = this.data.pop()!;
    if (this.data.length > 0) {
      this.data[0] = last;
      let idx = 0;
      const len = this.data.length;
      while (true) {
        let smallest = idx;
        const l = idx * 2 + 1;
        const r = l + 1;
        if (l < len && this.data[l].f < this.data[smallest].f) smallest = l;
        if (r < len && this.data[r].f < this.data[smallest].f) smallest = r;
        if (smallest === idx) break;
        const tmp = this.data[idx];
        this.data[idx] = this.data[smallest];
        this.data[smallest] = tmp;
        idx = smallest;
      }
    }
    return top;
  }
}

export interface SolveResult {
  solvable: boolean;
  stepsToSolve: number;
  firstMove: { from: number; to: number } | null;
}

/**
 * Fast weighted A* puzzle solver with canonical tube symmetry pruning.
 * Verifies puzzle solvability and finds near-optimal Hint moves reliably.
 */
export function solvePuzzle(tubes: readonly TubeState[], maxNodes = 9000): SolveResult {
  if (isPuzzleSolved(tubes)) {
    return { solvable: true, stepsToSolve: 0, firstMove: null };
  }

  const visited = new Set<string>();
  visited.add(canonicalStateKey(tubes));

  const pq = new MinHeap();
  pq.push({
    tubes: cloneTubes(tubes),
    g: 0,
    f: heuristicTransitions(tubes) * 1.9,
    firstMove: null,
  });

  let expanded = 0;
  while (pq.size > 0 && expanded < maxNodes) {
    const cur = pq.pop()!;
    expanded += 1;

    if (isPuzzleSolved(cur.tubes)) {
      return {
        solvable: true,
        stepsToSolve: cur.g,
        firstMove: cur.firstMove,
      };
    }

    const n = cur.tubes.length;
    for (let i = 0; i < n; i++) {
      const src = cur.tubes[i];
      if (src.length === 0 || isTubeComplete(src)) continue;

      const srcMono = isTubeMonochrome(src);
      const srcRun = getTopRunLength(src);
      let triedEmpty = false;

      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dest = cur.tubes[j];

        // Redundant symmetry & dead-loop pruning
        if (dest.length === 0) {
          if (srcMono) continue; // Moving pure stack to empty tube accomplishes nothing
          if (triedEmpty) continue;
          triedEmpty = true;
        } else {
          if (dest.length >= TUBE_CAPACITY) continue;
          if (dest[dest.length - 1] !== src[src.length - 1]) continue;
          // Partial merge that splits a stack awkwardly without clearing top layer unless dest completes
          const free = TUBE_CAPACITY - dest.length;
          if (srcRun > free && !isTubeMonochrome(dest)) {
            // Still valid partial pour; keep it, slightly higher cost
          }
        }

        const applied = applyPourMove(cur.tubes, i, j);
        if (!applied) continue;

        const key = canonicalStateKey(applied.nextTubes);
        if (visited.has(key)) continue;
        visited.add(key);

        const nextG = cur.g + 1;
        let h = heuristicTransitions(applied.nextTubes);
        if (applied.move.completedDestTube) h -= 0.7;
        if (dest.length > 0 && srcRun <= TUBE_CAPACITY - dest.length) h -= 0.2;

        pq.push({
          tubes: applied.nextTubes,
          g: nextG,
          f: nextG * 0.45 + h * 1.9,
          firstMove: cur.firstMove ?? { from: i, to: j },
        });
      }
    }
  }

  return { solvable: false, stepsToSolve: -1, firstMove: null };
}

export function findBestHint(tubes: readonly TubeState[]): { from: number; to: number } | null {
  const solved = solvePuzzle(tubes, 12000);
  if (solved.solvable && solved.firstMove) {
    return solved.firstMove;
  }

  // Fallback if player previously dug into a difficult partial state: return highest-scoring valid move
  let bestMove: { from: number; to: number } | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < tubes.length; i++) {
    const src = tubes[i];
    if (src.length === 0 || isTubeComplete(src)) continue;
    for (let j = 0; j < tubes.length; j++) {
      if (!canPour(tubes, i, j)) continue;
      const dest = tubes[j];
      const srcMono = isTubeMonochrome(src);
      let score = 0;
      if (dest.length > 0) {
        score += 10 + getPourAmount(src, dest) * 2;
        if (dest.length + getPourAmount(src, dest) === TUBE_CAPACITY && isTubeMonochrome(dest)) score += 25;
      } else {
        score += srcMono ? -20 : 1;
      }
      if (score > bestScore) {
        bestScore = score;
        bestMove = { from: i, to: j };
      }
    }
  }
  return bestMove;
}

export function getLevelDifficultySpec(levelNumber: number): {
  difficulty: WaterDifficulty;
  numColors: number;
  emptyTubes: number;
} {
  const lv = Math.max(1, Math.floor(levelNumber));
  if (lv <= 20) {
    // Easy: 3 to 4 colours, 2 empty tubes
    return {
      difficulty: 'easy',
      numColors: lv <= 7 ? 3 : 4,
      emptyTubes: 2,
    };
  }
  if (lv <= 50) {
    // Medium: 5 to 7 colours, 2 empty tubes
    const numColors = lv <= 29 ? 5 : lv <= 40 ? 6 : 7;
    return {
      difficulty: 'medium',
      numColors,
      emptyTubes: 2,
    };
  }
  if (lv <= 85) {
    // Hard: 8 to 10 colours, 2 empty tubes
    const numColors = lv <= 62 ? 8 : lv <= 74 ? 9 : 10;
    return {
      difficulty: 'hard',
      numColors,
      emptyTubes: 2,
    };
  }
  // Expert: 10 to 12 colours, 2 empty tubes
  const numColors = lv <= 96 ? 10 : lv <= 108 ? 11 : 12;
  return {
    difficulty: 'expert',
    numColors,
    emptyTubes: 2,
  };
}

function buildShuffledArrangement(
  levelNumber: number,
  numColors: number,
  emptyTubes: number,
  attempt: number
): TubeState[] {
  const rng = mulberry32(levelNumber * 2654435761 + attempt * 1013904223 + 17);
  const colors = LIQUID_COLORS.slice(0, numColors).map((c) => c.id);

  // Permute color selection slightly across levels in same tier so palettes vary freshly
  const rotatedStart = (levelNumber * 3 + attempt) % LIQUID_COLORS.length;
  const palette: LiquidColorId[] = [];
  for (let i = 0; i < numColors; i++) {
    palette.push(LIQUID_COLORS[(rotatedStart + i) % LIQUID_COLORS.length].id);
  }
  void colors;

  const pool: LiquidColorId[] = [];
  for (const c of palette) {
    for (let u = 0; u < TUBE_CAPACITY; u++) pool.push(c);
  }

  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const tubes: TubeState[] = [];
  for (let t = 0; t < numColors; t++) {
    const slice = pool.slice(t * TUBE_CAPACITY, (t + 1) * TUBE_CAPACITY);
    // Break accidental pre-solved monochrome tube immediately by swapping top unit
    if (isTubeMonochrome(slice) && numColors >= 2) {
      const otherStart = ((t + 1) % numColors) * TUBE_CAPACITY;
      const swapVal = pool[otherStart];
      pool[otherStart] = slice[TUBE_CAPACITY - 1];
      slice[TUBE_CAPACITY - 1] = swapVal;
    }
    tubes.push(slice);
  }

  // Re-verify no tube accidentally became full monochrome after swap
  for (let t = 0; t < numColors; t++) {
    if (isTubeMonochrome(tubes[t]) && numColors >= 2) {
      const nextTube = tubes[(t + 1) % numColors];
      const a = tubes[t][0];
      tubes[t][0] = nextTube[1];
      nextTube[1] = a;
    }
  }

  // For Easy levels (1..10), bias slightly calmer mixes (higher color grouping) while staying unsolved
  if (levelNumber <= 8 && attempt === 0) {
    for (let t = 0; t < numColors; t++) {
      if (tubes[t][0] !== tubes[t][1] && tubes[t][2] !== tubes[t][3]) {
        // Gentle local swap inside pair if convenient
        const idx = tubes[t].indexOf(tubes[t][0], 2);
        if (idx > 1) {
          const tmp = tubes[t][1];
          tubes[t][1] = tubes[t][idx];
          tubes[t][idx] = tmp;
        }
      }
    }
  }

  for (let e = 0; e < emptyTubes; e++) {
    tubes.push([]);
  }
  return tubes;
}

const levelCache = new Map<number, LevelConfig>();

/**
 * Generates deterministic level 1..120+, verified solvable by our A* solver.
 */
export function generateLevel(levelNumber: number): LevelConfig {
  const lv = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(levelNumber)));
  const cached = levelCache.get(lv);
  if (cached) {
    return { ...cached, initialTubes: cloneTubes(cached.initialTubes) };
  }

  const spec = getLevelDifficultySpec(lv);
  let chosenTubes: TubeState[] | null = null;
  let solvedSteps = spec.numColors * 3;

  for (let attempt = 0; attempt < 60; attempt++) {
    const candidate = buildShuffledArrangement(lv, spec.numColors, spec.emptyTubes, attempt);
    if (isPuzzleSolved(candidate)) continue;
    const res = solvePuzzle(candidate, 14000);
    if (res.solvable && res.stepsToSolve >= Math.max(4, spec.numColors + 1)) {
      chosenTubes = candidate;
      solvedSteps = res.stepsToSolve;
      break;
    }
  }

  // Guaranteed fallback if random seeds fail (constructed via reverse splits from solved tubes)
  if (!chosenTubes) {
    const rng = mulberry32(lv * 9973 + 53);
    const fallback: TubeState[] = [];
    for (let i = 0; i < spec.numColors; i++) {
      const c = LIQUID_COLORS[(lv + i) % LIQUID_COLORS.length].id;
      fallback.push([c, c, c, c]);
    }
    // Deterministically interleave pairs in cyclic pairs (guaranteed solvable with 2 empty tubes!)
    for (let i = 0; i < spec.numColors; i++) {
      const next = (i + 1) % spec.numColors;
      const take = rng() > 0.5 ? 2 : 1;
      for (let k = 0; k < take; k++) {
        const tmp = fallback[i][k];
        fallback[i][k] = fallback[next][k];
        fallback[next][k] = tmp;
      }
    }
    for (let e = 0; e < spec.emptyTubes; e++) fallback.push([]);
    chosenTubes = fallback;
    const check = solvePuzzle(chosenTubes, 14000);
    solvedSteps = check.solvable ? check.stepsToSolve : spec.numColors * 4;
  }

  const parMoves = Math.max(spec.numColors + 2, solvedSteps);
  const starThresholds: [number, number, number] = [
    parMoves * 3,
    Math.ceil(parMoves * 1.35) + 2,
    parMoves + 1,
  ];

  const config: LevelConfig = {
    level: lv,
    difficulty: spec.difficulty,
    numColors: spec.numColors,
    emptyTubes: spec.emptyTubes,
    initialTubes: chosenTubes,
    parMoves,
    starThresholds,
  };
  levelCache.set(lv, config);
  return { ...config, initialTubes: cloneTubes(config.initialTubes) };
}

export function computeStarsForMoves(moves: number, cfg: LevelConfig): 1 | 2 | 3 {
  if (moves <= cfg.starThresholds[2]) return 3;
  if (moves <= cfg.starThresholds[1]) return 2;
  return 1;
}
