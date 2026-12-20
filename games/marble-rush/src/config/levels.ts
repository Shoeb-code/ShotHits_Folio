import type {
  CollectibleGemSpec,
  MarbleLevelConfig,
  MarbleObstacleKind,
  MarbleObstacleSpec,
  SegmentKind,
  TrackSegmentSpec,
} from '../types.js';

export class TrackBuilder {
  public segments: TrackSegmentSpec[] = [];
  public obstacles: MarbleObstacleSpec[] = [];
  public gems: CollectibleGemSpec[] = [];

  private x = 0;
  private y = 0;
  private z = 0;
  private yawRad = 0;
  private minY = 0;
  private totalLen = 0;
  private seq = 0;
  private gemSeq = 0;
  private obsSeq = 0;

  constructor(private levelId: number) {
    this.addSeg({
      kind: 'start',
      length: 12,
      width: 8,
      thickness: 1.0,
      pitchDeg: 0,
      hasWalls: true,
      gems: 2,
    });
  }

  private addSeg(opts: {
    kind: SegmentKind;
    length: number;
    width?: number;
    thickness?: number;
    turnDeg?: number;
    pitchDeg?: number;
    rollDeg?: number;
    gap?: number;
    hasWalls?: boolean;
    isCheckpoint?: boolean;
    isFinish?: boolean;
    isBreakable?: boolean;
    isIce?: boolean;
    isHalfPipe?: boolean;
    moveAxis?: 'x' | 'y' | 'z';
    moveAmp?: number;
    moveFreq?: number;
    movePhase?: number;
    gems?: number;
    gemOffsetX?: number;
    gemHighY?: number;
    obstacle?: { kind: MarbleObstacleKind; speed: number; radius?: number; length?: number; amp?: number; offsetY?: number };
  }): TrackSegmentSpec {
    this.seq += 1;
    this.yawRad += ((opts.turnDeg ?? 0) * Math.PI) / 180;
    const pitchRad = ((opts.pitchDeg ?? 0) * Math.PI) / 180;
    const rollRad = ((opts.rollDeg ?? 0) * Math.PI) / 180;
    const width = opts.width ?? 6.2;
    const thickness = opts.thickness ?? 0.9;
    const length = opts.length;
    const gap = opts.gap ?? 0;

    const dirX = Math.sin(this.yawRad);
    const dirZ = Math.cos(this.yawRad);
    const horizLen = length * Math.cos(pitchRad);
    const dy = length * Math.sin(pitchRad);

    if (gap > 0) {
      this.x += dirX * gap;
      this.z += dirZ * gap;
    }

    const cx = this.x + dirX * (horizLen * 0.5);
    const cy = this.y + dy * 0.5 - thickness * 0.5;
    const cz = this.z + dirZ * (horizLen * 0.5);

    this.x += dirX * (horizLen - (gap === 0 ? 0.06 : 0));
    this.y += dy;
    this.z += dirZ * (horizLen - (gap === 0 ? 0.06 : 0));
    this.minY = Math.min(this.minY, cy);
    this.totalLen += length + gap;

    const seg: TrackSegmentSpec = {
      id: `l${this.levelId}-s${this.seq}`,
      kind: opts.kind,
      length,
      width,
      thickness,
      x: Number(cx.toFixed(3)),
      y: Number(cy.toFixed(3)),
      z: Number(cz.toFixed(3)),
      yawRad: Number(this.yawRad.toFixed(4)),
      pitchRad: Number(pitchRad.toFixed(4)),
      rollRad: Number(rollRad.toFixed(4)),
      hasWalls: opts.hasWalls ?? false,
      isCheckpoint: opts.isCheckpoint,
      isFinish: opts.isFinish,
      isBreakable: opts.isBreakable,
      isIce: opts.isIce,
      isHalfPipe: opts.isHalfPipe,
      moveAxis: opts.moveAxis,
      moveAmp: opts.moveAmp,
      moveFreq: opts.moveFreq,
      movePhase: opts.movePhase,
    };
    this.segments.push(seg);

    const gemCount = opts.gems ?? 0;
    if (gemCount > 0) {
      const rightX = Math.cos(this.yawRad);
      const rightZ = -Math.sin(this.yawRad);
      const gxOff = opts.gemOffsetX ?? 0;
      for (let g = 0; g < gemCount; g++) {
        this.gemSeq += 1;
        const frac = (g + 0.5) / gemCount - 0.5;
        const along = frac * length * 0.72;
        const gy = seg.y + thickness * 0.5 + Math.sin(pitchRad) * along + 0.72 + (opts.gemHighY ?? 0);
        this.gems.push({
          id: `l${this.levelId}-g${this.gemSeq}`,
          x: Number((seg.x + dirX * Math.cos(pitchRad) * along + rightX * gxOff).toFixed(2)),
          y: Number(gy.toFixed(2)),
          z: Number((seg.z + dirZ * Math.cos(pitchRad) * along + rightZ * gxOff).toFixed(2)),
          value: opts.gemHighY ? 3 : 1,
          isStarGem: Boolean(opts.gemHighY),
        });
      }
    }

    if (opts.obstacle) {
      this.obsSeq += 1;
      const ob = opts.obstacle;
      const obY =
        seg.y +
        thickness * 0.5 +
        (ob.kind === 'pendulum' ? 4.35 : ob.kind === 'bouncer' ? 0.58 : 0.75) +
        (ob.offsetY ?? 0);
      this.obstacles.push({
        id: `l${this.levelId}-o${this.obsSeq}`,
        kind: ob.kind,
        x: seg.x,
        y: Number(obY.toFixed(2)),
        z: seg.z,
        yawRad: seg.yawRad,
        radius: ob.radius ?? (ob.kind === 'bouncer' ? 0.88 : ob.kind === 'pendulum' ? 0.82 : 0.36),
        length: ob.length ?? (ob.kind === 'pendulum' ? 3.5 : width * 0.84),
        speed: ob.speed,
        phase: (this.obsSeq * 1.15) % (Math.PI * 2),
        amp: ob.amp,
      });
    }

    return seg;
  }

  public flat(
    length: number,
    opts: {
      width?: number;
      hasWalls?: boolean;
      gems?: number;
      isIce?: boolean;
      kind?: SegmentKind;
      obstacle?: Parameters<TrackBuilder['addSeg']>[0]['obstacle'];
    } = {}
  ): this {
    this.addSeg({ kind: opts.kind ?? (opts.isIce ? 'ice' : 'flat'), length, ...opts });
    return this;
  }

  public slope(
    pitchDeg: number,
    length: number,
    opts: { width?: number; hasWalls?: boolean; gems?: number; isIce?: boolean } = {}
  ): this {
    this.addSeg({
      kind: pitchDeg > 0 ? 'slope_up' : 'slope_down',
      length,
      pitchDeg,
      width: opts.width ?? 6.2,
      hasWalls: opts.hasWalls ?? true,
      gems: opts.gems,
      isIce: opts.isIce,
    });
    return this;
  }

  public curve(
    totalDeg: number,
    steps: number,
    stepLen: number,
    opts: { width?: number; pitchDeg?: number; hasWalls?: boolean; gemsEach?: number; isIce?: boolean } = {}
  ): this {
    const turnStep = totalDeg / steps;
    for (let i = 0; i < steps; i++) {
      this.addSeg({
        kind: opts.isIce ? 'ice' : 'flat',
        length: stepLen,
        turnDeg: turnStep,
        pitchDeg: opts.pitchDeg ?? 0,
        width: opts.width ?? 6.4,
        hasWalls: opts.hasWalls ?? true,
        gems: i % 2 === 0 ? (opts.gemsEach ?? 1) : 0,
        isIce: opts.isIce,
      });
    }
    return this;
  }

  public spiral(totalDeg: number, pitchDeg: number, steps = 10, width = 6.2, isIce = false): this {
    const turnStep = totalDeg / steps;
    for (let i = 0; i < steps; i++) {
      this.addSeg({
        kind: isIce ? 'ice' : pitchDeg >= 0 ? 'slope_up' : 'slope_down',
        length: 7.2,
        turnDeg: turnStep,
        pitchDeg,
        width,
        hasWalls: true,
        gems: i % 2 === 0 ? 2 : 0,
        isIce,
      });
    }
    return this;
  }

  public narrow(length: number, opts: { turnDeg?: number; gems?: number; isIce?: boolean } = {}): this {
    this.addSeg({
      kind: opts.isIce ? 'ice' : 'narrow',
      length,
      width: 2.75,
      hasWalls: false,
      turnDeg: opts.turnDeg ?? 0,
      gems: opts.gems ?? 2,
      isIce: opts.isIce,
    });
    return this;
  }

  public halfPipe(length: number, opts: { pitchDeg?: number; gems?: number; gemOffsetX?: number } = {}): this {
    this.addSeg({
      kind: 'half_pipe',
      length,
      width: 8.6,
      hasWalls: true,
      isHalfPipe: true,
      pitchDeg: opts.pitchDeg ?? 0,
      gems: opts.gems ?? 2,
      gemOffsetX: opts.gemOffsetX,
    });
    return this;
  }

  public movingBridge(axis: 'x' | 'y' | 'z', amp: number, freq: number, length = 10, gap = 2.5): this {
    this.addSeg({
      kind: 'moving_bridge',
      length,
      width: 4.8,
      gap,
      hasWalls: false,
      moveAxis: axis,
      moveAmp: amp,
      moveFreq: freq,
      gems: 1,
    });
    return this;
  }

  public jumpGap(gap: number, boostFirst = true, isIce = false): this {
    if (boostFirst) {
      this.addSeg({ kind: 'boost_pad', length: 7.5, width: 6.2, hasWalls: true, pitchDeg: 8, gems: 1, isIce });
    } else {
      this.addSeg({ kind: 'jump_ramp', length: 7.5, width: 6.0, hasWalls: true, pitchDeg: 14, gems: 1, isIce });
    }
    this.addSeg({ kind: isIce ? 'ice' : 'wide', length: 12, width: 7.2, gap, hasWalls: true, gems: 2, isIce });
    return this;
  }

  public bounceLaunch(gap = 5.5): this {
    this.addSeg({ kind: 'bounce_pad', length: 5.5, width: 6.0, hasWalls: true, gems: 1, gemHighY: 2.2 });
    this.addSeg({ kind: 'wide', length: 11, width: 7.6, gap, hasWalls: true, gems: 2 });
    return this;
  }

  public breakableSpan(count: number, segLen = 5.2, isIce = false): this {
    for (let i = 0; i < count; i++) {
      this.addSeg({
        kind: 'breakable',
        length: segLen,
        width: 4.4,
        gap: 0.45,
        isBreakable: true,
        isIce,
        hasWalls: false,
        gems: i % 2 === 0 ? 1 : 0,
      });
    }
    return this;
  }

  public checkpoint(width = 7.4): this {
    this.addSeg({ kind: 'checkpoint', length: 8, width, hasWalls: true, isCheckpoint: true, gems: 1 });
    return this;
  }

  public finish(width = 9.0): this {
    this.addSeg({ kind: 'finish', length: 11, width, hasWalls: true, isFinish: true, gems: 3, gemHighY: 0.6 });
    return this;
  }

  public build(
    meta: Pick<
      MarbleLevelConfig,
      'worldId' | 'worldLevel' | 'title' | 'description' | 'targetTimeSec' | 'starTimeThresholds' | 'rewardXp'
    >
  ): MarbleLevelConfig {
    return {
      id: this.levelId,
      ...meta,
      segments: this.segments,
      obstacles: this.obstacles,
      gems: this.gems,
      fallFloorY: Number((this.minY - 14).toFixed(1)),
      totalCourseLength: Math.round(this.totalLen),
    };
  }
}

function buildSkyIslands(): MarbleLevelConfig[] {
  return [
    new TrackBuilder(1)
      .flat(16, { width: 7.6, hasWalls: true, gems: 3 })
      .slope(-12, 18, { width: 7.4, gems: 3 })
      .curve(45, 4, 8, { width: 7.2, gemsEach: 2 })
      .checkpoint()
      .slope(10, 14, { width: 7.0, gems: 2 })
      .flat(16, { width: 7.2, hasWalls: true, gems: 2 })
      .finish()
      .build({ worldId: 1, worldLevel: 1, title: 'Cloudtop Cruise', description: 'Wide sunlit runways introducing marble momentum, slopes & gentle turns.', targetTimeSec: 42, starTimeThresholds: [58, 42, 30], rewardXp: 80 }),

    new TrackBuilder(2)
      .flat(14, { width: 7.2, hasWalls: true, gems: 2 })
      .curve(-60, 5, 7.5, { width: 6.8, gemsEach: 2 })
      .slope(-15, 20, { width: 6.8, gems: 3 })
      .flat(10, { kind: 'boost_pad', hasWalls: true, gems: 2 })
      .checkpoint()
      .curve(75, 5, 7.5, { width: 6.6, gemsEach: 2 })
      .slope(12, 14, { width: 6.6, gems: 2 })
      .finish()
      .build({ worldId: 1, worldLevel: 2, title: 'Rainbow Viaduct', description: 'Sweeping S-curves, boost pads & downhill speed control.', targetTimeSec: 50, starTimeThresholds: [68, 50, 36], rewardXp: 95 }),

    new TrackBuilder(3)
      .flat(14, { hasWalls: true, gems: 2 })
      .halfPipe(18, { pitchDeg: -8, gems: 3, gemOffsetX: 2.2 })
      .halfPipe(16, { pitchDeg: 0, gems: 3, gemOffsetX: -2.2 })
      .checkpoint()
      .jumpGap(3.6, true)
      .narrow(12, { gems: 3 })
      .finish()
      .build({ worldId: 1, worldLevel: 3, title: 'Half-Pipe Horizon', description: 'Carve along curved sky half-pipes and clear your first island gap.', targetTimeSec: 54, starTimeThresholds: [74, 54, 39], rewardXp: 110 }),

    new TrackBuilder(4)
      .flat(12, { hasWalls: true, gems: 2 })
      .slope(-16, 18, { gems: 3 })
      .flat(14, { hasWalls: true, gems: 2, obstacle: { kind: 'bouncer', speed: 0, radius: 0.9 } })
      .checkpoint()
      .movingBridge('x', 2.4, 1.3, 12, 2.2)
      .curve(-90, 6, 7, { width: 6.4 })
      .finish()
      .build({ worldId: 1, worldLevel: 4, title: 'Drifting Cloudbridge', description: 'Dodge sky bouncers and ride a gliding bridge across the clouds.', targetTimeSec: 58, starTimeThresholds: [78, 58, 42], rewardXp: 125 }),

    new TrackBuilder(5)
      .flat(12, { hasWalls: true, gems: 2 })
      .spiral(180, -7, 8, 6.4)
      .checkpoint()
      .flat(14, { hasWalls: true, gems: 2, obstacle: { kind: 'rotating_bar', speed: 1.8 } })
      .jumpGap(4.2, false)
      .narrow(14, { gems: 3 })
      .finish()
      .build({ worldId: 1, worldLevel: 5, title: 'Waterfall Spiral', description: 'Descend a 180-degree sky spiral past rotating gates to complete World 1.', targetTimeSec: 65, starTimeThresholds: [88, 65, 48], rewardXp: 150 }),
  ];
}

function buildNeonCity(): MarbleLevelConfig[] {
  return [
    new TrackBuilder(6)
      .flat(14, { hasWalls: true, gems: 2 })
      .flat(14, { hasWalls: true, obstacle: { kind: 'sliding_block', speed: 1.8, amp: 2.0 }, gems: 2 })
      .curve(90, 5, 7, { width: 6.0 })
      .checkpoint()
      .movingBridge('x', 2.8, 1.5, 11, 2.4)
      .flat(14, { hasWalls: true, obstacle: { kind: 'rotating_bar', speed: 2.1 }, gems: 2 })
      .finish()
      .build({ worldId: 2, worldLevel: 1, title: 'Cyber Boulevard', description: 'Navigate sliding neon blockers and glide across illuminated bridges.', targetTimeSec: 56, starTimeThresholds: [76, 56, 40], rewardXp: 165 }),

    new TrackBuilder(7)
      .flat(12, { hasWalls: true, gems: 2 })
      .slope(-16, 18, { gems: 3 })
      .jumpGap(4.6, true)
      .flat(14, { hasWalls: true, obstacle: { kind: 'bouncer', speed: 0, radius: 1.0 }, gems: 2 })
      .checkpoint()
      .narrow(14, { turnDeg: 25, gems: 3 })
      .movingBridge('y', 1.5, 1.4, 11, 2.4)
      .finish()
      .build({ worldId: 2, worldLevel: 2, title: 'Skyline Leaps', description: 'Chain turbo ramps into narrow neon beams and vertical elevators.', targetTimeSec: 62, starTimeThresholds: [85, 62, 44], rewardXp: 180 }),

    new TrackBuilder(8)
      .flat(12, { hasWalls: true, gems: 2 })
      .halfPipe(20, { pitchDeg: -10, gems: 3, gemOffsetX: -2.5 })
      .flat(14, { hasWalls: true, obstacle: { kind: 'spinning_hammer', speed: 2.2 } })
      .checkpoint()
      .curve(-120, 6, 7.2, { width: 5.8 })
      .bounceLaunch(5.8)
      .finish()
      .build({ worldId: 2, worldLevel: 3, title: 'Hologram Pipeway', description: 'Weave past spinning hammers and bounce skyward over city gaps.', targetTimeSec: 66, starTimeThresholds: [90, 66, 48], rewardXp: 195 }),

    new TrackBuilder(9)
      .flat(12, { hasWalls: true, gems: 2 })
      .movingBridge('x', 3.0, 1.7, 10, 2.5)
      .narrow(12, { gems: 2 })
      .movingBridge('z', 2.6, 1.6, 10, 2.5)
      .checkpoint()
      .slope(-18, 22, { gems: 3 })
      .flat(14, { hasWalls: true, obstacle: { kind: 'rotating_bar', speed: -2.3 }, gems: 2 })
      .finish()
      .build({ worldId: 2, worldLevel: 4, title: 'Transit Gridlock', description: 'Conquer twin moving skybridges followed by steep high-speed drops.', targetTimeSec: 70, starTimeThresholds: [94, 70, 50], rewardXp: 215 }),

    new TrackBuilder(10)
      .flat(12, { hasWalls: true, gems: 2 })
      .spiral(240, -6, 10, 6.0)
      .checkpoint()
      .flat(14, { hasWalls: true, obstacle: { kind: 'pendulum', speed: 2.1 }, gems: 2 })
      .jumpGap(5.2, true)
      .narrow(15, { gems: 3 })
      .finish()
      .build({ worldId: 2, worldLevel: 5, title: 'Reactor Overpass', description: 'Master a 240-degree neon helix and pendulum gate to unlock World 3.', targetTimeSec: 76, starTimeThresholds: [104, 76, 54], rewardXp: 240 }),
  ];
}

function buildLavaCaverns(): MarbleLevelConfig[] {
  return [
    new TrackBuilder(11)
      .flat(12, { hasWalls: true, gems: 2 })
      .slope(-20, 22, { gems: 3 })
      .flat(14, { hasWalls: true, obstacle: { kind: 'pendulum', speed: 2.2 }, gems: 2 })
      .checkpoint()
      .curve(95, 6, 7.2, { width: 5.8 })
      .slope(14, 16, { gems: 2 })
      .finish()
      .build({ worldId: 3, worldLevel: 1, title: 'Obsidian Descent', description: 'Control steep volcanic downhill acceleration before swinging pendulums.', targetTimeSec: 64, starTimeThresholds: [86, 64, 46], rewardXp: 260 }),

    new TrackBuilder(12)
      .flat(12, { hasWalls: true, gems: 2 })
      .halfPipe(22, { pitchDeg: -12, gems: 4, gemOffsetX: 2.6 })
      .movingBridge('x', 3.2, 1.8, 10, 2.8)
      .checkpoint()
      .flat(14, { hasWalls: true, obstacle: { kind: 'bouncer', speed: 0, radius: 1.05 } })
      .narrow(14, { turnDeg: -30, gems: 3 })
      .finish()
      .build({ worldId: 3, worldLevel: 2, title: 'Magma Half-Pipe', description: 'Bank cleanly through a sizzling canyon half-pipe onto shifting basalt.', targetTimeSec: 68, starTimeThresholds: [92, 68, 49], rewardXp: 280 }),

    new TrackBuilder(13)
      .flat(12, { hasWalls: true, gems: 2 })
      .breakableSpan(4, 5.2)
      .checkpoint()
      .flat(14, { hasWalls: true, obstacle: { kind: 'spinning_hammer', speed: 2.4 }, gems: 2 })
      .jumpGap(5.5, false)
      .curve(110, 6, 7, { width: 5.6 })
      .finish()
      .build({ worldId: 3, worldLevel: 3, title: 'Crumbling Caldera', description: 'Keep rolling swiftly across cracking lava tiles before they drop.', targetTimeSec: 72, starTimeThresholds: [98, 72, 52], rewardXp: 300 }),

    new TrackBuilder(14)
      .flat(12, { hasWalls: true, gems: 2 })
      .slope(-22, 20, { gems: 3 })
      .bounceLaunch(6.2)
      .checkpoint()
      .flat(14, { hasWalls: true, obstacle: { kind: 'pendulum', speed: 2.5 }, gems: 2 })
      .movingBridge('y', 1.8, 1.7, 10, 2.8)
      .flat(14, { hasWalls: true, obstacle: { kind: 'sliding_block', speed: 2.3, amp: 2.3 } })
      .finish()
      .build({ worldId: 3, worldLevel: 4, title: 'Volcanic Forge', description: 'Launch off magma geysers past pendulums and rising elevator decks.', targetTimeSec: 78, starTimeThresholds: [106, 78, 56], rewardXp: 325 }),

    new TrackBuilder(15)
      .flat(12, { hasWalls: true, gems: 2 })
      .spiral(-270, -8, 11, 5.8)
      .checkpoint()
      .breakableSpan(5, 5.0)
      .checkpoint()
      .flat(14, { hasWalls: true, obstacle: { kind: 'rotating_bar', speed: 2.6 }, gems: 2 })
      .jumpGap(5.6, true)
      .finish()
      .build({ worldId: 3, worldLevel: 5, title: 'Inferno Spire', description: 'Survive breakable chains, double checkpoints & spinning forge gates.', targetTimeSec: 88, starTimeThresholds: [118, 88, 64], rewardXp: 360 }),
  ];
}

function buildCrystalValley(): MarbleLevelConfig[] {
  return [
    new TrackBuilder(16)
      .flat(12, { hasWalls: true, gems: 2 })
      .spiral(360, -7, 12, 5.8)
      .checkpoint()
      .narrow(14, { gems: 3 })
      .flat(14, { hasWalls: true, obstacle: { kind: 'bouncer', speed: 0, radius: 1.05 } })
      .finish()
      .build({ worldId: 4, worldLevel: 1, title: 'Prism Helix', description: 'Complete a full 360-degree amethyst spiral overlooking Crystal Valley.', targetTimeSec: 72, starTimeThresholds: [96, 72, 52], rewardXp: 380 }),

    new TrackBuilder(17)
      .flat(12, { hasWalls: true, gems: 2 })
      .breakableSpan(5, 4.9)
      .movingBridge('x', 3.4, 1.9, 9.5, 2.8)
      .checkpoint()
      .flat(14, { hasWalls: true, obstacle: { kind: 'spinning_hammer', speed: 2.5 }, gems: 2 })
      .flat(14, { hasWalls: true, obstacle: { kind: 'pendulum', speed: 2.6 }, gems: 2 })
      .finish()
      .build({ worldId: 4, worldLevel: 2, title: 'Shatterbridge Gorge', description: 'Sprint across brittle crystal panels straight onto moving glass spans.', targetTimeSec: 78, starTimeThresholds: [105, 78, 56], rewardXp: 400 }),

    new TrackBuilder(18)
      .flat(12, { hasWalls: true, gems: 2 })
      .halfPipe(22, { pitchDeg: -14, gems: 4, gemOffsetX: -2.6 })
      .jumpGap(6.0, true)
      .checkpoint()
      .curve(135, 7, 6.8, { width: 5.0 })
      .narrow(16, { turnDeg: -35, gems: 3 })
      .finish()
      .build({ worldId: 4, worldLevel: 3, title: 'Refraction Canyon', description: 'Carry speed out of a plunging half-pipe across wide canyon gaps.', targetTimeSec: 82, starTimeThresholds: [110, 82, 59], rewardXp: 425 }),

    new TrackBuilder(19)
      .flat(12, { hasWalls: true, gems: 2 })
      .slope(-22, 22, { gems: 3 })
      .flat(14, { hasWalls: true, obstacle: { kind: 'sliding_block', speed: 2.6, amp: 2.2 } })
      .checkpoint()
      .bounceLaunch(6.6)
      .breakableSpan(4, 4.8)
      .flat(14, { hasWalls: true, obstacle: { kind: 'rotating_bar', speed: -2.7 }, gems: 2 })
      .finish()
      .build({ worldId: 4, worldLevel: 4, title: 'Quartz Gauntlet', description: 'Precision timing through sliding monoliths, bounce launches & rotors.', targetTimeSec: 88, starTimeThresholds: [118, 88, 63], rewardXp: 450 }),

    new TrackBuilder(20)
      .flat(12, { hasWalls: true, gems: 2 })
      .spiral(270, 6, 10, 5.4)
      .checkpoint()
      .movingBridge('z', 3.0, 1.9, 9.5, 2.8)
      .flat(14, { hasWalls: true, obstacle: { kind: 'pendulum', speed: 2.7 }, gems: 2 })
      .checkpoint()
      .narrow(16, { gems: 4 })
      .jumpGap(5.8, false)
      .finish()
      .build({ worldId: 4, worldLevel: 5, title: 'Sapphire Crown', description: 'Climb an uphill crystal spiral before clearing final razor-thin bridges.', targetTimeSec: 96, starTimeThresholds: [130, 96, 70], rewardXp: 490 }),
  ];
}

function buildJungleRuins(): MarbleLevelConfig[] {
  return [
    new TrackBuilder(21)
      .flat(12, { hasWalls: true, gems: 2 })
      .curve(90, 5, 7.2, { width: 5.4 })
      .narrow(16, { gems: 3 })
      .checkpoint()
      .flat(14, { hasWalls: true, obstacle: { kind: 'pendulum', speed: 2.8 }, gems: 2 })
      .breakableSpan(5, 4.8)
      .curve(-90, 5, 7.2, { width: 5.4 })
      .finish()
      .build({ worldId: 5, worldLevel: 1, title: 'Canopy Viaduct', description: 'Thread elevated jungle beams and dodge ancient temple pendulums.', targetTimeSec: 88, starTimeThresholds: [118, 88, 64], rewardXp: 520 }),

    new TrackBuilder(22)
      .flat(12, { hasWalls: true, gems: 2 })
      .slope(-24, 24, { gems: 4 })
      .jumpGap(6.5, true)
      .checkpoint()
      .movingBridge('x', 3.5, 2.0, 9, 3.0)
      .movingBridge('y', 2.0, 1.8, 9, 3.0)
      .checkpoint()
      .flat(14, { hasWalls: true, obstacle: { kind: 'spinning_hammer', speed: 2.8 }, gems: 2 })
      .finish()
      .build({ worldId: 5, worldLevel: 2, title: 'Vine Ascent', description: 'Plunge downhill, jump wide temple chasms & cross paired moving platforms.', targetTimeSec: 94, starTimeThresholds: [126, 94, 68], rewardXp: 550 }),

    new TrackBuilder(23)
      .flat(12, { hasWalls: true, gems: 2 })
      .halfPipe(24, { pitchDeg: -12, gems: 4, gemOffsetX: 2.8 })
      .breakableSpan(6, 4.6)
      .checkpoint()
      .flat(14, { hasWalls: true, obstacle: { kind: 'bouncer', speed: 0, radius: 1.1 } })
      .narrow(16, { turnDeg: 35, gems: 4 })
      .bounceLaunch(6.8)
      .finish()
      .build({ worldId: 5, worldLevel: 3, title: 'Emerald Abyss', description: 'Sprint through a six-tile crumbling temple floor into an angled narrow ledge.', targetTimeSec: 98, starTimeThresholds: [132, 98, 72], rewardXp: 580 }),

    new TrackBuilder(24)
      .flat(12, { hasWalls: true, gems: 2 })
      .spiral(-360, -7, 12, 5.2)
      .checkpoint()
      .flat(14, { hasWalls: true, obstacle: { kind: 'rotating_bar', speed: 2.9 }, gems: 2 })
      .flat(14, { hasWalls: true, obstacle: { kind: 'sliding_block', speed: 2.8, amp: 2.3 }, gems: 2 })
      .checkpoint()
      .jumpGap(6.2, false)
      .narrow(14, { gems: 3 })
      .finish()
      .build({ worldId: 5, worldLevel: 4, title: 'Totem Labyrinth', description: 'Descend a 360-degree ruin spiral into a rapid double-obstacle gauntlet.', targetTimeSec: 104, starTimeThresholds: [140, 104, 76], rewardXp: 615 }),

    new TrackBuilder(25)
      .flat(12, { hasWalls: true, gems: 2 })
      .movingBridge('x', 3.6, 2.1, 9, 3.0)
      .breakableSpan(5, 4.6)
      .checkpoint()
      .slope(-22, 22, { gems: 3 })
      .bounceLaunch(7.0)
      .checkpoint()
      .flat(14, { hasWalls: true, obstacle: { kind: 'pendulum', speed: 3.0 }, gems: 2 })
      .narrow(18, { gems: 4 })
      .finish()
      .build({ worldId: 5, worldLevel: 5, title: 'Sanctum Gauntlet', description: 'Conquer Jungle Ruins longest skybridges and unlock Arctic Peaks.', targetTimeSec: 112, starTimeThresholds: [152, 112, 82], rewardXp: 660 }),
  ];
}

function buildArcticPeaks(): MarbleLevelConfig[] {
  return [
    new TrackBuilder(26)
      .flat(12, { hasWalls: true, gems: 2, isIce: true })
      .slope(-18, 22, { gems: 3, isIce: true })
      .curve(120, 7, 7, { width: 5.8, isIce: true })
      .checkpoint()
      .narrow(14, { gems: 3, isIce: true })
      .flat(14, { hasWalls: true, isIce: true, obstacle: { kind: 'rotating_bar', speed: 2.8 } })
      .finish()
      .build({ worldId: 6, worldLevel: 1, title: 'Glacier Slide', description: 'Control reduced ice traction through sweeping alpine corners.', targetTimeSec: 84, starTimeThresholds: [112, 84, 62], rewardXp: 700 }),

    new TrackBuilder(27)
      .flat(12, { hasWalls: true, isIce: true, gems: 2 })
      .breakableSpan(5, 4.8, true)
      .movingBridge('x', 3.6, 2.1, 9, 3.0)
      .checkpoint()
      .flat(14, { hasWalls: true, isIce: true, obstacle: { kind: 'spinning_hammer', speed: 3.0 }, gems: 2 })
      .jumpGap(6.5, true, true)
      .finish()
      .build({ worldId: 6, worldLevel: 2, title: 'Permafrost Run', description: 'Master shattering ice slabs before flying off boosted glacial ramps.', targetTimeSec: 92, starTimeThresholds: [124, 92, 68], rewardXp: 740 }),

    new TrackBuilder(28)
      .flat(12, { hasWalls: true, isIce: true, gems: 2 })
      .spiral(360, -8, 12, 5.4, true)
      .checkpoint()
      .flat(14, { hasWalls: true, isIce: true, obstacle: { kind: 'pendulum', speed: 3.1 }, gems: 2 })
      .halfPipe(22, { pitchDeg: -10, gems: 4, gemOffsetX: -2.4 })
      .checkpoint()
      .narrow(16, { gems: 4, isIce: true })
      .finish()
      .build({ worldId: 6, worldLevel: 3, title: 'Subzero Spiral', description: 'Carve a high-speed icy helix directly into a pendulum & half-pipe.', targetTimeSec: 102, starTimeThresholds: [138, 102, 74], rewardXp: 780 }),

    new TrackBuilder(29)
      .flat(12, { hasWalls: true, isIce: true, gems: 2 })
      .slope(-24, 24, { isIce: true, gems: 4 })
      .bounceLaunch(7.2)
      .checkpoint()
      .movingBridge('z', 3.2, 2.1, 9, 3.0)
      .breakableSpan(5, 4.6, true)
      .checkpoint()
      .flat(14, { hasWalls: true, isIce: true, obstacle: { kind: 'sliding_block', speed: 3.0, amp: 2.3 } })
      .narrow(16, { turnDeg: -35, gems: 4, isIce: true })
      .finish()
      .build({ worldId: 6, worldLevel: 4, title: 'Aurora Pinnacle', description: 'Near-zero friction ice curves combined with triple hazard chains.', targetTimeSec: 112, starTimeThresholds: [152, 112, 82], rewardXp: 830 }),

    new TrackBuilder(30)
      .flat(12, { hasWalls: true, isIce: true, gems: 2 })
      .spiral(-360, -8, 12, 5.2, true)
      .checkpoint()
      .breakableSpan(6, 4.5, true)
      .movingBridge('x', 3.8, 2.2, 9, 3.0)
      .checkpoint()
      .flat(14, { hasWalls: true, isIce: true, obstacle: { kind: 'spinning_hammer', speed: 3.2 }, gems: 2 })
      .flat(14, { hasWalls: true, isIce: true, obstacle: { kind: 'pendulum', speed: 3.2 }, gems: 2 })
      .jumpGap(6.8, true, true)
      .narrow(18, { gems: 5, isIce: true })
      .finish()
      .build({ worldId: 6, worldLevel: 5, title: 'Summit Finale', description: 'The ultimate 30th course: ice spirals, crumble runs, dual hazards & narrow ridge.', targetTimeSec: 126, starTimeThresholds: [170, 126, 92], rewardXp: 1000 }),
  ];
}

export const MARBLE_LEVELS: MarbleLevelConfig[] = [
  ...buildSkyIslands(),
  ...buildNeonCity(),
  ...buildLavaCaverns(),
  ...buildCrystalValley(),
  ...buildJungleRuins(),
  ...buildArcticPeaks(),
];

export function getLevelsByWorld(worldId: number): MarbleLevelConfig[] {
  return MARBLE_LEVELS.filter((l) => l.worldId === worldId);
}
