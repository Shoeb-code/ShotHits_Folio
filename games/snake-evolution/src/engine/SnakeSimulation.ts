import {
  buildSymmetricalMazeWalls,
  getDifficultyMultiplier,
  getSnakeLevelConfig,
} from '../config/levels.js';
import type {
  BossState,
  CollectibleItem,
  CollectibleType,
  Direction,
  GridCell,
  MovingObstacle,
  PortalPair,
  RotatingObstacle,
  SnakeDifficulty,
  SnakeLevelConfig,
  SnakeMode,
  SnakeSimEvent,
  TrapTile,
} from '../types.js';

export const CELL_SIZE = 1.15;
export const TIME_ATTACK_DURATION_SEC = 90;

const DIR_DELTA: Record<Direction, GridCell> = {
  up: { x: 0, z: 1 },
  down: { x: 0, z: -1 },
  left: { x: -1, z: 0 },
  right: { x: 1, z: 0 },
};

const OPPOSITE: Record<Direction, Direction> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

export interface InterpolatedSegment {
  x: number;
  z: number;
}

export class SnakeSimulation {
  public readonly mode: SnakeMode;
  public readonly difficulty: SnakeDifficulty;
  public readonly levelConfig: SnakeLevelConfig;

  public gridHalf: number;
  public segments: GridCell[] = [];
  public prevSegments: GridCell[] = [];
  public portalJumpSegmentSet = new Set<number>();

  public direction: Direction = 'right';
  public inputQueue: Direction[] = [];
  public moveProgress = 0;
  public pendingGrowth = 0;

  public score = 0;
  public foodCollected = 0;
  public targetFood: number | null;
  public combo = 0;
  public bestCombo = 0;
  public comboTimer = 0;

  public speedRushRemainingSec = 0;
  public shieldRemainingSec = 0;
  public shieldGraceSec = 0;
  public multiplierRemainingSec = 0;
  public slowMoRemainingSec = 0;
  public magnetRemainingSec = 0;
  public eatPulseTimer = 0;
  public modeTimerRemainingSec: number | null = null;
  public survivalRamp = 0;
  public portalCooldownSteps = 0;

  public mazeWalls: GridCell[] = [];
  public wallSet = new Set<string>();
  public portals: PortalPair | null = null;
  public movingObstacles: MovingObstacle[] = [];
  public rotatingObstacles: RotatingObstacle[] = [];
  public traps: TrapTile[] = [];
  public boss: BossState;
  public collectibles: CollectibleItem[] = [];

  public elapsedSec = 0;
  public finished = false;
  public won = false;
  public finishReason = '';
  public mouthOpenAmt = 0;

  private nextItemId = 1;
  private rngState: number;

  constructor(
    mode: SnakeMode,
    difficulty: SnakeDifficulty,
    levelNumber: number,
    seedOffset = 0
  ) {
    this.mode = mode;
    this.difficulty = difficulty;
    const baseCfg = getSnakeLevelConfig(levelNumber);

    // Tailor config cleanly by selected mode
    this.gridHalf = mode === 'boss' || mode === 'maze' ? Math.max(9, baseCfg.gridHalf) : baseCfg.gridHalf;
    const isBoss = mode === 'boss' || (mode === 'classic' && baseCfg.isBossLevel);
    const bossHp = mode === 'boss' ? Math.min(9, 5 + Math.floor(levelNumber / 10)) : baseCfg.bossHp;
    const walls =
      mode === 'maze'
        ? buildSymmetricalMazeWalls(this.gridHalf, levelNumber + 1)
        : mode === 'classic'
          ? baseCfg.mazeWalls
          : [];

    this.levelConfig = {
      ...baseCfg,
      gridHalf: this.gridHalf,
      mazeWalls: walls,
      isBossLevel: isBoss,
      bossHp,
      portals:
        mode === 'endless' || mode === 'survival'
          ? baseCfg.portals ?? {
              a: { x: -this.gridHalf + 2, z: -this.gridHalf + 2 },
              b: { x: this.gridHalf - 2, z: this.gridHalf - 2 },
            }
          : baseCfg.portals,
    };

    this.mazeWalls = this.levelConfig.mazeWalls;
    this.mazeWalls.forEach((w) => this.wallSet.add(`${w.x},${w.z}`));
    this.portals = this.levelConfig.portals;

    this.movingObstacles = this.levelConfig.movingObstacles.map((m, idx) => ({
      id: idx + 1,
      ...m,
      currentX: m.axis === 'x' ? m.minCoord : m.fixedCoord,
      currentZ: m.axis === 'z' ? m.minCoord : m.fixedCoord,
    }));

    this.rotatingObstacles = this.levelConfig.rotatingObstacles.map((r, idx) => ({
      id: idx + 1,
      ...r,
    }));

    this.traps = this.levelConfig.traps.map((t, idx) => ({
      id: idx + 1,
      ...t,
      state: 'idle',
    }));

    this.boss = {
      active: isBoss,
      hp: bossHp,
      maxHp: bossHp,
      hoverX: 0,
      hoverZ: 0,
      attackCooldown: 2.2,
      hazards: [],
    };

    if (mode === 'endless' || mode === 'survival' || mode === 'time_attack') {
      this.targetFood = null;
    } else if (isBoss) {
      this.targetFood = null;
    } else {
      this.targetFood = this.levelConfig.targetFood;
    }

    if (mode === 'time_attack') {
      this.modeTimerRemainingSec = TIME_ATTACK_DURATION_SEC;
    }

    this.rngState = (levelNumber * 73856093 + seedOffset * 19349663 + 424242) >>> 0;

    // Initialize clean 4-segment snake along center row facing right
    this.segments = [
      { x: 0, z: 0 },
      { x: -1, z: 0 },
      { x: -2, z: 0 },
      { x: -3, z: 0 },
    ];
    this.prevSegments = this.segments.map((s) => ({ ...s }));

    this.spawnFood('normal');
    if (isBoss) {
      this.spawnFood('golden');
    }
  }

  private rand(): number {
    let t = (this.rngState += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  public queueDirection(dir: Direction): boolean {
    if (this.finished) return false;
    const reference =
      this.inputQueue.length > 0 ? this.inputQueue[this.inputQueue.length - 1] : this.direction;
    if (dir === reference || OPPOSITE[reference] === dir) {
      return false;
    }
    if (this.inputQueue.length >= 2) return false;
    this.inputQueue.push(dir);
    return true;
  }

  public getCurrentStepRate(): number {
    const diff = getDifficultyMultiplier(this.difficulty);
    const lengthBoost = Math.min(2.2, Math.max(0, this.segments.length - 4) * 0.045);
    const rushBoost = this.speedRushRemainingSec > 0 ? 1.48 : 1.0;
    const slowFactor = this.slowMoRemainingSec > 0 ? 0.62 : 1.0;
    const survBoost = this.mode === 'survival' ? this.survivalRamp : 0;
    return (this.levelConfig.baseStepRate * diff.speedScale + lengthBoost + survBoost) * rushBoost * slowFactor;
  }

  private isCellBlockedForSpawn(x: number, z: number): boolean {
    if (this.wallSet.has(`${x},${z}`)) return true;
    for (const seg of this.segments) {
      if (seg.x === x && seg.z === z) return true;
    }
    if (this.portals) {
      if (
        (Math.abs(this.portals.a.x - x) <= 1 && Math.abs(this.portals.a.z - z) <= 1) ||
        (Math.abs(this.portals.b.x - x) <= 1 && Math.abs(this.portals.b.z - z) <= 1)
      ) {
        return true;
      }
    }
    for (const m of this.movingObstacles) {
      if (m.axis === 'x' && z === m.fixedCoord && x >= m.minCoord && x <= m.maxCoord) return true;
      if (m.axis === 'z' && x === m.fixedCoord && z >= m.minCoord && z <= m.maxCoord) return true;
    }
    for (const r of this.rotatingObstacles) {
      if (Math.abs(x - r.centerX) <= r.armLength && Math.abs(z - r.centerZ) <= r.armLength) return true;
    }
    for (const t of this.traps) {
      if (t.x === x && t.z === z) return true;
    }
    for (const c of this.collectibles) {
      if (c.x === x && c.z === z) return true;
    }
    return false;
  }

  public spawnFood(type: CollectibleType): CollectibleItem | null {
    const candidates: GridCell[] = [];
    for (let x = -this.gridHalf; x <= this.gridHalf; x++) {
      for (let z = -this.gridHalf; z <= this.gridHalf; z++) {
        if (!this.isCellBlockedForSpawn(x, z)) {
          candidates.push({ x, z });
        }
      }
    }

    // Fallback relaxing moving-track restriction if board is nearly full
    if (candidates.length === 0) {
      for (let x = -this.gridHalf; x <= this.gridHalf; x++) {
        for (let z = -this.gridHalf; z <= this.gridHalf; z++) {
          const occupied =
            this.wallSet.has(`${x},${z}`) ||
            this.segments.some((s) => s.x === x && s.z === z) ||
            this.collectibles.some((c) => c.x === x && c.z === z);
          if (!occupied) candidates.push({ x, z });
        }
      }
    }

    if (candidates.length === 0) return null;
    const pick = candidates[Math.floor(this.rand() * candidates.length)];
    const ttl =
      type === 'normal'
        ? null
        : type === 'golden'
          ? this.boss.active
            ? 14
            : 9
          : 11;

    const item: CollectibleItem = {
      id: this.nextItemId++,
      type,
      x: pick.x,
      z: pick.z,
      visualX: pick.x,
      visualZ: pick.z,
      expiresAtSec: ttl !== null ? this.elapsedSec + ttl : null,
    };
    this.collectibles.push(item);
    return item;
  }

  public step(dt: number, outEvents: SnakeSimEvent[] = []): SnakeSimEvent[] {
    const safeDt = Math.min(0.05, Math.max(0, dt));
    if (safeDt <= 0 || this.finished) return outEvents;

    this.elapsedSec += safeDt;
    const worldTimeScale = this.slowMoRemainingSec > 0 ? 0.6 : 1.0;
    if (this.speedRushRemainingSec > 0) this.speedRushRemainingSec = Math.max(0, this.speedRushRemainingSec - safeDt);
    if (this.shieldRemainingSec > 0) this.shieldRemainingSec = Math.max(0, this.shieldRemainingSec - safeDt);
    if (this.shieldGraceSec > 0) this.shieldGraceSec = Math.max(0, this.shieldGraceSec - safeDt);
    if (this.multiplierRemainingSec > 0) this.multiplierRemainingSec = Math.max(0, this.multiplierRemainingSec - safeDt);
    if (this.slowMoRemainingSec > 0) this.slowMoRemainingSec = Math.max(0, this.slowMoRemainingSec - safeDt);
    if (this.magnetRemainingSec > 0) this.magnetRemainingSec = Math.max(0, this.magnetRemainingSec - safeDt);
    if (this.eatPulseTimer > 0) this.eatPulseTimer = Math.max(0, this.eatPulseTimer - safeDt);
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - safeDt);
      if (this.comboTimer === 0) this.combo = 0;
    }

    if (this.mode === 'survival') {
      this.survivalRamp = Math.min(4.2, this.elapsedSec * 0.045);
    }

    if (this.modeTimerRemainingSec !== null) {
      this.modeTimerRemainingSec = Math.max(0, this.modeTimerRemainingSec - safeDt);
      if (this.modeTimerRemainingSec === 0) {
        this.finished = true;
        this.won = this.score > 0;
        this.finishReason = 'Time Expired! Great Run';
        outEvents.push({ type: 'level_win' });
        return outEvents;
      }
    }

    // Remove expired temporary collectibles
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const c = this.collectibles[i];
      if (c.expiresAtSec !== null && this.elapsedSec >= c.expiresAtSec) {
        this.collectibles.splice(i, 1);
        if (this.boss.active && c.type === 'golden') {
          this.spawnFood('golden');
        }
      }
    }

    // Magnet attraction pulls nearby food cleanly toward the snake head
    const headLive = this.getHeadWorldGridPos();
    if (this.magnetRemainingSec > 0) {
      for (let i = this.collectibles.length - 1; i >= 0; i--) {
        const c = this.collectibles[i];
        c.visualX = c.visualX ?? c.x;
        c.visualZ = c.visualZ ?? c.z;
        const dx = headLive.x - c.visualX;
        const dz = headLive.z - c.visualZ;
        const dist = Math.hypot(dx, dz);
        if (dist <= 4.2 && dist > 0.01) {
          const pull = Math.min(dist, safeDt * 6.8);
          c.visualX += (dx / dist) * pull;
          c.visualZ += (dz / dist) * pull;
          if (Math.hypot(headLive.x - c.visualX, headLive.z - c.visualZ) <= 0.65) {
            this.collectibles.splice(i, 1);
            this.processCollectible(c, outEvents);
            if (this.finished) return outEvents;
          }
        }
      }
    }

    // Update moving obstacles (slowed cleanly during Slow Motion)
    for (const m of this.movingObstacles) {
      const t = (Math.sin(this.elapsedSec * m.speed * worldTimeScale + m.phase) + 1) * 0.5;
      const pos = m.minCoord + t * (m.maxCoord - m.minCoord);
      if (m.axis === 'x') m.currentX = pos;
      else m.currentZ = pos;
    }

    // Update rotating blade obstacles
    for (const r of this.rotatingObstacles) {
      r.angle += r.angularSpeed * worldTimeScale * safeDt;
    }

    // Update periodic traps
    for (const tr of this.traps) {
      const mod = ((this.elapsedSec + tr.phaseOffset) % tr.cycleSec) / tr.cycleSec;
      tr.state = mod < 0.52 ? 'idle' : mod < 0.74 ? 'warning' : 'active';
    }

    // Update Boss attack choreography
    if (this.boss.active) {
      this.boss.hoverX = Math.sin(this.elapsedSec * 0.9) * (this.gridHalf * 0.45);
      this.boss.hoverZ = Math.cos(this.elapsedSec * 0.7) * (this.gridHalf * 0.45);
      this.boss.attackCooldown -= safeDt;
      if (this.boss.attackCooldown <= 0) {
        this.boss.attackCooldown = Math.max(2.1, 3.6 - (this.boss.maxHp - this.boss.hp) * 0.22);
        this.spawnBossHazardPattern();
      }
      for (let i = this.boss.hazards.length - 1; i >= 0; i--) {
        const hz = this.boss.hazards[i];
        hz.timer -= safeDt;
        if (hz.state === 'warning' && hz.timer <= 0) {
          hz.state = 'active';
          hz.timer = 1.45;
        } else if (hz.state === 'active' && hz.timer <= 0) {
          this.boss.hazards.splice(i, 1);
        }
      }
    }

    // Mouth anticipation animation near food
    const headInterp = this.getHeadWorldGridPos();
    let minFoodDist = 99;
    for (const c of this.collectibles) {
      const d = Math.hypot(c.x - headInterp.x, c.z - headInterp.z);
      if (d < minFoodDist) minFoodDist = d;
    }
    const desiredMouth = minFoodDist <= 2.3 ? Math.max(0, 1 - (minFoodDist - 0.5) / 1.8) : 0;
    this.mouthOpenAmt += (desiredMouth - this.mouthOpenAmt) * Math.min(1, safeDt * 14);

    // Advance grid step progress smoothly
    const rate = this.getCurrentStepRate();
    this.moveProgress += rate * safeDt;
    while (this.moveProgress >= 1.0 && !this.finished) {
      this.moveProgress -= 1.0;
      this.advanceOneCell(outEvents);
    }

    // Continuous hazard check against moving/rotating obstacles at interpolated head pos
    if (!this.finished && this.checkDynamicHazardHit()) {
      this.handleCollisionImpact('Struck a moving arena hazard!', outEvents);
    }

    return outEvents;
  }

  private spawnBossHazardPattern(): void {
    const head = this.segments[0];
    // Target 3 cells near snake ahead or cross tiles, avoiding instant unavoidable hit
    const offsets = [
      { dx: 3, dz: 0 },
      { dx: -3, dz: 0 },
      { dx: 0, dz: 3 },
      { dx: 0, dz: -3 },
    ];
    for (const off of offsets) {
      const tx = Math.max(-this.gridHalf, Math.min(this.gridHalf, head.x + off.dx));
      const tz = Math.max(-this.gridHalf, Math.min(this.gridHalf, head.z + off.dz));
      if (tx === head.x && tz === head.z) continue;
      this.boss.hazards.push({ x: tx, z: tz, timer: 1.35, state: 'warning' });
    }
  }

  private isInsideWallOrBounds(x: number, z: number): boolean {
    if (Math.abs(x) > this.gridHalf || Math.abs(z) > this.gridHalf) return true;
    return this.wallSet.has(`${x},${z}`);
  }

  private findSafeTurnUnderShield(cur: GridCell): { next: GridCell; dir: Direction } | null {
    const order: Direction[] =
      this.direction === 'left' || this.direction === 'right'
        ? ['up', 'down']
        : ['left', 'right'];
    for (const d of order) {
      const delta = DIR_DELTA[d];
      const nx = cur.x + delta.x;
      const nz = cur.z + delta.z;
      if (!this.isInsideWallOrBounds(nx, nz)) {
        return { next: { x: nx, z: nz }, dir: d };
      }
    }
    return null;
  }

  private advanceOneCell(outEvents: SnakeSimEvent[]): void {
    if (this.inputQueue.length > 0) {
      this.direction = this.inputQueue.shift()!;
    }
    if (this.portalCooldownSteps > 0) {
      this.portalCooldownSteps -= 1;
    }

    const head = this.segments[0];
    const delta = DIR_DELTA[this.direction];
    let nextX = head.x + delta.x;
    let nextZ = head.z + delta.z;

    // 1. Check wall / static maze collision
    if (this.isInsideWallOrBounds(nextX, nextZ)) {
      if (this.shieldRemainingSec > 0 && this.shieldGraceSec <= 0) {
        const deflect = this.findSafeTurnUnderShield(head);
        if (deflect) {
          this.direction = deflect.dir;
          nextX = deflect.next.x;
          nextZ = deflect.next.z;
          this.shieldRemainingSec = Math.max(0, this.shieldRemainingSec - 1.5);
          this.shieldGraceSec = 0.65;
          outEvents.push({ type: 'shield_absorb', reason: 'Shield deflected wall impact!' });
        } else {
          this.handleCollisionImpact('Collided with arena barrier', outEvents);
          return;
        }
      } else if (this.shieldGraceSec > 0) {
        const deflect = this.findSafeTurnUnderShield(head);
        if (deflect) {
          this.direction = deflect.dir;
          nextX = deflect.next.x;
          nextZ = deflect.next.z;
        }
      } else {
        this.handleCollisionImpact(
          this.wallSet.has(`${nextX},${nextZ}`) ? 'Crashed into maze wall' : 'Hit arena perimeter wall',
          outEvents
        );
        return;
      }
    }

    // 2. Check Teleport Portals (exit cleanly 1 cell out from destination portal!)
    this.portalJumpSegmentSet.clear();
    if (this.portals && this.portalCooldownSteps === 0) {
      let exitCenter: GridCell | null = null;
      let enterCenter: GridCell | null = null;
      if (nextX === this.portals.a.x && nextZ === this.portals.a.z) {
        enterCenter = this.portals.a;
        exitCenter = this.portals.b;
      } else if (nextX === this.portals.b.x && nextZ === this.portals.b.z) {
        enterCenter = this.portals.b;
        exitCenter = this.portals.a;
      }
      if (exitCenter && enterCenter) {
        const candDirs: Direction[] = [this.direction, 'right', 'up', 'left', 'down'];
        for (const d of candDirs) {
          const dt = DIR_DELTA[d];
          const ex = exitCenter.x + dt.x;
          const ez = exitCenter.z + dt.z;
          if (!this.isInsideWallOrBounds(ex, ez)) {
            this.direction = d;
            nextX = ex;
            nextZ = ez;
            break;
          }
        }
        this.portalCooldownSteps = 3;
        this.portalJumpSegmentSet.add(0);
        outEvents.push({ type: 'portal', from: enterCenter, to: { x: nextX, z: nextZ } });
      }
    }

    // 3. Snapshot previous segments before moving forward
    this.prevSegments = this.segments.map((s) => ({ ...s }));
    const willEatIdx = this.collectibles.findIndex((c) => c.x === nextX && c.z === nextZ);
    const tailCheckEnd =
      willEatIdx >= 0 || this.pendingGrowth > 0 ? this.segments.length : this.segments.length - 1;

    // 4. Self-collision check (never false-positives on departing tail)
    let hitSelf = false;
    for (let i = 0; i < tailCheckEnd; i++) {
      if (this.segments[i].x === nextX && this.segments[i].z === nextZ) {
        hitSelf = true;
        break;
      }
    }
    if (hitSelf) {
      if (this.shieldRemainingSec > 0 || this.shieldGraceSec > 0) {
        if (this.shieldGraceSec <= 0) {
          this.shieldRemainingSec = Math.max(0, this.shieldRemainingSec - 1.5);
          this.shieldGraceSec = 0.65;
          outEvents.push({ type: 'shield_absorb', reason: 'Shield protected from body overlap!' });
        }
      } else {
        this.handleCollisionImpact('Collided with own tail', outEvents);
        return;
      }
    }

    // 5. Advance snake body cleanly
    this.segments.unshift({ x: nextX, z: nextZ });
    if (this.pendingGrowth > 0) {
      this.pendingGrowth -= 1;
      // Pad prevSegments so tail grows smoothly from prior tail coordinate
      this.prevSegments.push({ ...this.prevSegments[this.prevSegments.length - 1] });
    } else {
      this.segments.pop();
    }

    // 6. Active Trap / Boss Hazard Tile check at head
    for (const tr of this.traps) {
      if (tr.state === 'active' && tr.x === nextX && tr.z === nextZ) {
        this.handleCollisionImpact('Triggered active spike trap', outEvents);
        if (this.finished) return;
      }
    }
    if (this.boss.active) {
      for (const hz of this.boss.hazards) {
        if (hz.state === 'active' && hz.x === nextX && hz.z === nextZ) {
          this.handleCollisionImpact('Hit by Sentinel Boss blast', outEvents);
          if (this.finished) return;
        }
      }
    }

    // 7. Collectible Consumption
    if (willEatIdx >= 0) {
      const eaten = this.collectibles.splice(willEatIdx, 1)[0];
      this.processCollectible(eaten, outEvents);
    }
  }

  private checkDynamicHazardHit(): boolean {
    const head = this.getHeadWorldGridPos();
    for (const m of this.movingObstacles) {
      const dist = Math.hypot(head.x - m.currentX, head.z - m.currentZ);
      if (dist < 0.72) return true;
    }
    for (const r of this.rotatingObstacles) {
      const dx = head.x - r.centerX;
      const dz = head.z - r.centerZ;
      const distFromPivot = Math.hypot(dx, dz);
      if (distFromPivot > r.armLength + 0.35) continue;
      if (distFromPivot < 0.55) return true;
      // Distance to dual-ended spinning bar along angle
      const dirX = Math.cos(r.angle);
      const dirZ = Math.sin(r.angle);
      const proj = dx * dirX + dz * dirZ;
      const perp = Math.abs(-dx * dirZ + dz * dirX);
      if (Math.abs(proj) <= r.armLength + 0.25 && perp < 0.48) return true;
    }
    return false;
  }

  private handleCollisionImpact(reason: string, outEvents: SnakeSimEvent[]): void {
    if (this.finished) return;
    if (this.shieldRemainingSec > 0 || this.shieldGraceSec > 0) {
      if (this.shieldGraceSec <= 0) {
        this.shieldRemainingSec = Math.max(0, this.shieldRemainingSec - 1.5);
        this.shieldGraceSec = 0.75;
        outEvents.push({ type: 'shield_absorb', reason: 'Shield absorbed collision!' });
      }
      return;
    }
    this.finished = true;
    this.won = false;
    this.finishReason = reason;
    outEvents.push({ type: 'gameover', reason });
  }

  private processCollectible(item: CollectibleItem, outEvents: SnakeSimEvent[]): void {
    const mult = getDifficultyMultiplier(this.difficulty).scoreScale;
    this.combo = this.comboTimer > 0 ? Math.min(6, this.combo + 1) : 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.comboTimer = 4.8;
    this.foodCollected += 1;

    let basePts = 100;
    if (item.type === 'golden') {
      basePts = 350;
      this.pendingGrowth += 2;
    } else if (item.type === 'speed') {
      basePts = 150;
      this.speedRushRemainingSec = 6.0;
      outEvents.push({ type: 'powerup', power: 'speed' });
    } else if (item.type === 'shield') {
      basePts = 150;
      this.shieldRemainingSec = 7.0;
      outEvents.push({ type: 'powerup', power: 'shield' });
    } else if (item.type === 'multiplier') {
      basePts = 150;
      this.multiplierRemainingSec = 8.0;
      outEvents.push({ type: 'powerup', power: 'multiplier' });
    } else if (item.type === 'slowmo') {
      basePts = 150;
      this.slowMoRemainingSec = 7.0;
      outEvents.push({ type: 'powerup', power: 'slowmo' });
    } else if (item.type === 'magnet') {
      basePts = 150;
      this.magnetRemainingSec = 8.0;
      outEvents.push({ type: 'powerup', power: 'magnet' });
    } else {
      basePts = 100;
      this.pendingGrowth += 1;
    }

    this.eatPulseTimer = 0.55;
    const rushBonus = this.speedRushRemainingSec > 0 ? 1.5 : 1.0;
    const multBonus = this.multiplierRemainingSec > 0 ? 2.0 : 1.0;
    const points = Math.round(basePts * (1 + (this.combo - 1) * 0.25) * mult * rushBonus * multBonus);
    this.score += points;
    outEvents.push({ type: 'eat', item, points, combo: this.combo });

    // Boss Mode damage on golden strike core pickup
    if (this.boss.active && item.type === 'golden') {
      this.boss.hp = Math.max(0, this.boss.hp - 1);
      outEvents.push({ type: 'boss_hit', remainingHp: this.boss.hp });
      if (this.boss.hp <= 0) {
        this.score += 1000;
        this.finished = true;
        this.won = true;
        this.finishReason = 'Sentinel Boss Defeated!';
        outEvents.push({ type: 'level_win' });
        return;
      }
      this.spawnFood('golden');
    }

    // Standard food respawn & occasional special collectibles (all 5 power-ups!)
    if (item.type === 'normal') {
      this.spawnFood('normal');
      if (this.rand() < 0.24 && !this.collectibles.some((c) => c.type === 'golden')) {
        this.spawnFood('golden');
      } else if (this.levelConfig.allowPowerups && this.collectibles.length < 3 && this.rand() < 0.38) {
        const powers: CollectibleType[] = ['speed', 'shield', 'multiplier', 'slowmo', 'magnet'];
        this.spawnFood(powers[Math.floor(this.rand() * powers.length)]);
      }
    }

    // Check target food win condition (Classic / Maze levels)
    if (this.targetFood !== null && this.foodCollected >= this.targetFood) {
      this.finished = true;
      this.won = true;
      this.finishReason = 'Level Target Complete!';
      outEvents.push({ type: 'level_win' });
    }
  }

  public getHeadWorldGridPos(): InterpolatedSegment {
    const cur = this.segments[0];
    const prev = this.prevSegments[0] ?? cur;
    if (this.portalJumpSegmentSet.has(0)) {
      return { x: cur.x, z: cur.z };
    }
    return {
      x: prev.x + (cur.x - prev.x) * this.moveProgress,
      z: prev.z + (cur.z - prev.z) * this.moveProgress,
    };
  }

  public getInterpolatedSegments(): InterpolatedSegment[] {
    const out: InterpolatedSegment[] = new Array(this.segments.length);
    for (let i = 0; i < this.segments.length; i++) {
      const cur = this.segments[i];
      const prev = this.prevSegments[i] ?? cur;
      // Avoid streaking straight across the arena if segment crossed portal threshold
      const jumpDist = Math.abs(cur.x - prev.x) + Math.abs(cur.z - prev.z);
      if (jumpDist > 2.2) {
        out[i] = { x: cur.x, z: cur.z };
      } else {
        out[i] = {
          x: prev.x + (cur.x - prev.x) * this.moveProgress,
          z: prev.z + (cur.z - prev.z) * this.moveProgress,
        };
      }
    }
    return out;
  }

  /**
   * Returns smooth corner-rounded spline points along the snake's actual grid trajectory
   * so procedural 3D tube geometry never shows disconnected spheres or rigid sharp kinks.
   */
  public getSmoothSpinePoints(samplesPerCorner = 3): InterpolatedSegment[] {
    const raw = this.getInterpolatedSegments();
    if (raw.length <= 2) return raw;

    const pts: InterpolatedSegment[] = [raw[0]];
    for (let i = 1; i < raw.length - 1; i++) {
      const a = raw[i - 1];
      const b = raw[i];
      const c = raw[i + 1];
      // Check for teleport break so we don't bridge across arena
      if (Math.hypot(b.x - a.x, b.z - a.z) > 2.2 || Math.hypot(c.x - b.x, c.z - b.z) > 2.2) {
        pts.push(b);
        continue;
      }
      // Corner rounding via quadratic Bezier across midpoints around b
      const m1x = (a.x + b.x) * 0.5;
      const m1z = (a.z + b.z) * 0.5;
      const m2x = (b.x + c.x) * 0.5;
      const m2z = (b.z + c.z) * 0.5;
      for (let s = 0; s <= samplesPerCorner; s++) {
        const t = s / samplesPerCorner;
        const u = 1 - t;
        pts.push({
          x: u * u * m1x + 2 * u * t * b.x + t * t * m2x,
          z: u * u * m1z + 2 * u * t * b.z + t * t * m2z,
        });
      }
    }
    pts.push(raw[raw.length - 1]);
    return pts;
  }

  public getTurnAnticipationOffset(): number {
    if (this.inputQueue.length === 0 || this.moveProgress < 0.45) return 0;
    const queued = this.inputQueue[0];
    const order: Direction[] = ['up', 'right', 'down', 'left'];
    const curIdx = order.indexOf(this.direction);
    const nextIdx = order.indexOf(queued);
    if ((curIdx + 1) % 4 === nextIdx) return 0.22; // leaning slightly right before turning
    if ((curIdx + 3) % 4 === nextIdx) return -0.22;
    return 0;
  }
}
