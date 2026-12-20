import type { CrystalSpec } from '../types.js';

export interface ActiveCrystal {
  spec: CrystalSpec;
  collected: boolean;
}

export class CollectibleManager {
  private items: ActiveCrystal[] = [];
  private collectedCount = 0;

  public load(crystals: CrystalSpec[]): void {
    this.items = crystals.map((spec) => ({ spec, collected: false }));
    this.collectedCount = 0;
  }

  public checkPickup(rx: number, ry: number, rz: number): ActiveCrystal | null {
    for (const item of this.items) {
      if (item.collected) continue;
      const dx = item.spec.position.x - rx;
      const dy = item.spec.position.y - (ry + 0.85);
      const dz = item.spec.position.z - rz;
      if (dx * dx + dy * dy + dz * dz <= 1.25 * 1.25) {
        item.collected = true;
        this.collectedCount += 1;
        return item;
      }
    }
    return null;
  }

  public getItems(): ActiveCrystal[] {
    return this.items;
  }

  public getCollectedCount(): number {
    return this.collectedCount;
  }

  public getTotalCount(): number {
    return this.items.length;
  }
}
