import type { BalanceLevelDefinition, Vec3Tuple } from '../types.js';

export class CheckpointManager {
  private activeIndex = 0;
  private checkpointPos: Vec3Tuple;
  private totalCheckpoints = 0;

  constructor(level: BalanceLevelDefinition) {
    this.checkpointPos = { ...level.spawn };
    this.reset(level);
  }

  public reset(level: BalanceLevelDefinition): void {
    this.activeIndex = 0;
    this.checkpointPos = { ...level.spawn };
    this.totalCheckpoints = level.platforms.filter((p) => p.isCheckpoint).length;
  }

  public tryActivate(platformId: string, spawnSurfacePos: Vec3Tuple): boolean {
    const idxMatch = /^cp-(\d+)/.exec(platformId);
    const cpNum = idxMatch ? Number(idxMatch[1]) : this.activeIndex + 1;
    if (cpNum <= this.activeIndex) return false;
    this.activeIndex = cpNum;
    this.checkpointPos = { x: spawnSurfacePos.x, y: spawnSurfacePos.y + 0.08, z: spawnSurfacePos.z };
    return true;
  }

  public getRespawnPosition(): Vec3Tuple {
    return { ...this.checkpointPos };
  }

  public getActiveIndex(): number {
    return this.activeIndex;
  }

  public getTotalCheckpoints(): number {
    return this.totalCheckpoints;
  }
}
