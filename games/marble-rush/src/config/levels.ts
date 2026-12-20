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
      length: 14,
      width: 9.2,
      thickness: 1.0,
      pitchDeg: 0,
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
    isCheckpoint?: boolean;
    isFinish?: boolean;
    isBreakable?: boolean;
    isIce?: boolean;
    isHalfPipe?: boolean;
    isRotatingDisc?: boolean;
    discSpinSpeed?: number;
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
    const width = opts.width ?? 6.8;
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

    this.x += dirX * (horizLen - (gap === 0 ? 0.08 : 0));
    this.y += dy;
    this.z += dirZ * (horizLen - (gap === 0 ? 0.08 : 0));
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
      hasWalls: false, // ALWAYS open elevated track — zero raised boundary corridors!
      isCheckpoint: opts.isCheckpoint,
      isFinish: opts.isFinish,
      isBreakable: opts.isBreakable,
      isIce: opts.isIce,
      isHalfPipe: opts.isHalfPipe,
      isRotatingDisc: opts.isRotatingDisc,
      discSpinSpeed: opts.discSpinSpeed,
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
        const gy = seg.y + thickness * 0.5 + Math.sin(pitchRad) * along + 0.9 + (opts.gemHighY ?? 0);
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
        (ob.kind === 'pendulum'
          ? 4.6
          : ob.kind === 'rolling_boulder'
            ? 1.05
            : ob.kind === 'bouncer'
              ? 0.65
              : 0.85) +
        (ob.offsetY ?? 0);
      this.obstacles.push({
        id: `l${this.levelId}-o${this.obsSeq}`,
        kind: ob.kind,
        x: seg.x,
        y: Number(obY.toFixed(2)),
        z: seg.z,
        yawRad: seg.yawRad,
        radius:
          ob.radius ??
          (ob.kind === 'rolling_boulder'
            ? 1.05
            : ob.kind === 'bouncer'
              ? 0.92
              : ob.kind === 'pendulum'
                ? 0.88
                : ob.kind === 'falling_rock'
                  ? 0.95
                  : 0.38),
        length: ob.length ?? (ob.kind === 'pendulum' ? 3.65 : width * 0.85),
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
    opts: { width?: number; gems?: number; isIce?: boolean; obstacle?: Parameters<TrackBuilder['addSeg']>[0]['obstacle'] } = {}
  ): this {
    this.addSeg({
      kind: pitchDeg > 0 ? 'slope_up' : 'slope_down',
      length,
      pitchDeg,
      width: opts.width ?? 6.8,
      gems: opts.gems,
      isIce: opts.isIce,
      obstacle: opts.obstacle,
    });
    return this;
  }

  public curve(
    totalDeg: number,
    steps: number,
    stepLen: number,
    opts: { width?: number; pitchDeg?: number; bankDeg?: number; gemsEach?: number; isIce?: boolean } = {}
  ): this {
    const turnStep = totalDeg / steps;
    const bank = opts.bankDeg ?? (totalDeg > 0 ? 7 : -7);
    for (let i = 0; i < steps; i++) {
      this.addSeg({
        kind: opts.isIce ? 'ice' : 'flat',
        length: stepLen,
        turnDeg: turnStep,
        pitchDeg: opts.pitchDeg ?? 0,
        rollDeg: bank,
        width: opts.width ?? 7.0,
        gems: i % 2 === 0 ? (opts.gemsEach ?? 1) : 0,
        isIce: opts.isIce,
      });
    }
    return this;
  }

  public spiral(totalDeg: number, pitchDeg: number, steps = 10, width = 6.8, isIce = false): this {
    const turnStep = totalDeg / steps;
    const bank = totalDeg > 0 ? 9 : -9;
    for (let i = 0; i < steps; i++) {
      this.addSeg({
        kind: isIce ? 'ice' : pitchDeg >= 0 ? 'slope_up' : 'slope_down',
        length: 8.0,
        turnDeg: turnStep,
        pitchDeg,
        rollDeg: bank,
        width,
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
      width: 2.85,
      turnDeg: opts.turnDeg ?? 0,
      gems: opts.gems ?? 3,
      isIce: opts.isIce,
    });
    return this;
  }

  public halfPipe(length: number, opts: { pitchDeg?: number; gems?: number; gemOffsetX?: number } = {}): this {
    this.addSeg({
      kind: 'half_pipe',
      length,
      width: 9.0,
      isHalfPipe: true,
      pitchDeg: opts.pitchDeg ?? 0,
      gems: opts.gems ?? 3,
      gemOffsetX: opts.gemOffsetX,
    });
    return this;
  }

  public rotatingDisc(diameter = 10.5, spinSpeed = 1.25, gap = 1.2): this {
    this.addSeg({
      kind: 'rotating_disc',
      length: diameter,
      width: diameter,
      gap,
      isRotatingDisc: true,
      discSpinSpeed: spinSpeed,
      gems: 3,
    });
    return this;
  }

  public movingBridge(axis: 'x' | 'y' | 'z', amp: number, freq: number, length = 10.5, gap = 2.4): this {
    this.addSeg({
      kind: 'moving_bridge',
      length,
      width: 5.2,
      gap,
      moveAxis: axis,
      moveAmp: amp,
      moveFreq: freq,
      gems: 2,
    });
    return this;
  }

  public jumpGap(gap: number, boostFirst = true, isIce = false): this {
    if (boostFirst) {
      this.addSeg({ kind: 'boost_pad', length: 8.5, width: 6.8, pitchDeg: 8, gems: 2, isIce });
    } else {
      this.addSeg({ kind: 'jump_ramp', length: 8.5, width: 6.6, pitchDeg: 14, gems: 2, isIce });
    }
    this.addSeg({ kind: isIce ? 'ice' : 'wide', length: 13, width: 8.2, gap, gems: 2, isIce });
    return this;
  }

  public bounceLaunch(gap = 5.5): this {
    this.addSeg({ kind: 'bounce_pad', length: 6.0, width: 6.8, gems: 2, gemHighY: 2.3 });
    this.addSeg({ kind: 'wide', length: 12, width: 8.2, gap, gems: 2 });
    return this;
  }

  public breakableSpan(count: number, segLen = 5.2, isIce = false): this {
    for (let i = 0; i < count; i++) {
      this.addSeg({
        kind: 'breakable',
        length: segLen,
        width: 4.8,
        gap: 0.45,
        isBreakable: true,
        isIce,
        gems: i % 2 === 0 ? 1 : 0,
      });
    }
    return this;
  }

  public checkpoint(width = 8.4): this {
    this.addSeg({ kind: 'checkpoint', length: 9, width, isCheckpoint: true, gems: 2 });
    return this;
  }

  public finish(width = 10.2): this {
    this.addSeg({ kind: 'finish', length: 12, width, isFinish: true, gems: 4, gemHighY: 0.7 });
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
      fallFloorY: Number((this.minY - 15).toFixed(1)),
      totalCourseLength: Math.round(this.totalLen),
    };
  }
}

function buildSkyIslands(): MarbleLevelConfig[] {
  // Level 1: Sky Starter — long open elevated track, wide open deck, gentle curves, uphill/downhill momentum & braking (~240m+)
  const l1 = new TrackBuilder(1)
    .flat(18, { width: 8.2, gems: 3 })
    .curve(50, 5, 8.5, { width: 7.8, bankDeg: 6, gemsEach: 2 })
    .slope(-10, 22, { width: 7.6, gems: 3 })
    .flat(14, { width: 7.8, gems: 2 })
    .checkpoint()
    .slope(9, 18, { width: 7.4, gems: 2 })
    .curve(-65, 5, 8.5, { width: 7.4, bankDeg: -6, gemsEach: 2 })
    .flat(14, { kind: 'boost_pad', width: 7.4, gems: 3 })
    .checkpoint()
    .halfPipe(20, { pitchDeg: -6, gems: 3, gemOffsetX: 2.0 })
    .curve(35, 3, 8.5, { width: 7.6, gemsEach: 2 })
    .finish()
    .build({
      worldId: 1,
      worldLevel: 1,
      title: 'Sky Starter',
      description: 'Open elevated skyways with sweeping banked curves, gentle slopes, boost pads & open track edges.',
      targetTimeSec: 110,
      starTimeThresholds: [155, 110, 75],
      rewardXp: 110,
    });

  // Level 2: Cloud Runner — long winding track, narrow elevated bridges, moving platforms, hidden gem paths (~320m+)
  const l2 = new TrackBuilder(2)
    .flat(16, { width: 7.6, gems: 3 })
    .curve(-70, 5, 8.5, { width: 7.2, gemsEach: 2 })
    .narrow(16, { gems: 4 })
    .movingBridge('x', 2.6, 1.35, 11, 2.2)
    .checkpoint()
    .slope(-13, 22, { width: 7.0, gems: 3 })
    .flat(14, { width: 7.4, obstacle: { kind: 'bouncer', speed: 0, radius: 0.95 }, gems: 2 })
    .movingBridge('y', 1.5, 1.25, 11, 2.2)
    .checkpoint()
    .curve(90, 6, 8.2, { width: 6.8, bankDeg: 8, gemsEach: 2 })
    .narrow(15, { gems: 4 })
    .slope(10, 16, { width: 7.0, gems: 2 })
    .finish()
    .build({
      worldId: 1,
      worldLevel: 2,
      title: 'Cloud Runner',
      description: 'Long winding open skytracks linking narrow cloud beams, moving elevators & bouncers.',
      targetTimeSec: 135,
      starTimeThresholds: [185, 135, 92],
      rewardXp: 140,
    });

  // Level 3: Spiral Heights — multiple spiral sections, banked turns, steeper slopes, rotating turntable & spinning rods
  const l3 = new TrackBuilder(3)
    .flat(14, { width: 7.2, gems: 2 })
    .spiral(180, -8, 9, 7.0)
    .flat(14, { width: 7.2, obstacle: { kind: 'rotating_bar', speed: 1.9 }, gems: 2 })
    .checkpoint()
    .rotatingDisc(11.0, 1.1, 1.1)
    .curve(-100, 6, 8.0, { width: 6.8, bankDeg: -9, gemsEach: 2 })
    .checkpoint()
    .spiral(-180, 6, 8, 6.8)
    .slope(-16, 20, { width: 6.8, gems: 3, obstacle: { kind: 'spinning_hammer', speed: 2.0 } })
    .finish()
    .build({
      worldId: 1,
      worldLevel: 3,
      title: 'Spiral Heights',
      description: 'Twin ascending & descending sky spirals, spinning turntable disc & banked velocity curves.',
      targetTimeSec: 165,
      starTimeThresholds: [220, 165, 115],
      rewardXp: 175,
    });

  // Level 4: Floating Danger — large jump gaps, jump ramps, rotating hammers, rolling boulders, falling rocks & narrow beams
  const l4 = new TrackBuilder(4)
    .flat(14, { width: 7.0, gems: 2 })
    .jumpGap(4.2, false)
    .flat(16, { width: 7.2, obstacle: { kind: 'rolling_boulder', speed: 1.8, amp: 2.4 }, gems: 3 })
    .checkpoint()
    .narrow(16, { gems: 4 })
    .flat(16, { width: 7.2, obstacle: { kind: 'spinning_hammer', speed: 2.2 }, gems: 2 })
    .jumpGap(4.8, true)
    .checkpoint()
    .flat(16, { width: 7.2, obstacle: { kind: 'falling_rock', speed: 1.5 }, gems: 3 })
    .breakableSpan(4, 5.2)
    .flat(14, { width: 7.2, obstacle: { kind: 'magnet_node', speed: 0, radius: 0.7 }, gems: 2 })
    .finish()
    .build({
      worldId: 1,
      worldLevel: 4,
      title: 'Floating Danger',
      description: 'Leap wide sky chasms past rolling stone boulders, falling rocks, magnets & spinning hammers.',
      targetTimeSec: 190,
      starTimeThresholds: [255, 190, 130],
      rewardXp: 210,
    });

  // Level 5: Waterfall Spiral — massive multi-checkpoint descending spiral, moving bridges, pendulums & final challenge
  const l5 = new TrackBuilder(5)
    .flat(14, { width: 7.0, gems: 2 })
    .spiral(270, -8, 12, 6.8)
    .checkpoint()
    .movingBridge('x', 2.8, 1.55, 10.5, 2.2)
    .movingBridge('z', 2.4, 1.45, 10.5, 2.2)
    .flat(16, { width: 7.0, obstacle: { kind: 'pendulum', speed: 2.1 }, gems: 3 })
    .checkpoint()
    .halfPipe(22, { pitchDeg: -10, gems: 4, gemOffsetX: -2.4 })
    .rotatingDisc(11.0, -1.35, 1.2)
    .checkpoint()
    .narrow(15, { gems: 4 })
    .flat(16, { width: 7.0, obstacle: { kind: 'spinning_hammer', speed: 2.35 }, gems: 2 })
    .jumpGap(5.0, true)
    .finish()
    .build({
      worldId: 1,
      worldLevel: 5,
      title: 'Waterfall Spiral',
      description: 'Conquer a sweeping waterfall spiral, paired moving bridges, swinging pendulums & rotating decks.',
      targetTimeSec: 230,
      starTimeThresholds: [305, 230, 160],
      rewardXp: 260,
    });

  return [l1, l2, l3, l4, l5];
}

function buildNeonCity(): MarbleLevelConfig[] {
  return [
    new TrackBuilder(6)
      .flat(16, { gems: 2 })
      .flat(15, { obstacle: { kind: 'sliding_block', speed: 1.9, amp: 2.2 }, gems: 2 })
      .curve(90, 5, 7.6, { width: 6.4, bankDeg: 8 })
      .checkpoint()
      .movingBridge('x', 2.9, 1.5, 11, 2.4)
      .flat(15, { obstacle: { kind: 'rotating_bar', speed: 2.1 }, gems: 2 })
      .finish()
      .build({ worldId: 2, worldLevel: 1, title: 'Cyber Boulevard', description: 'Weave past sliding neon gates and glide across skybridges between towers.', targetTimeSec: 95, starTimeThresholds: [130, 95, 65], rewardXp: 280 }),

    new TrackBuilder(7)
      .flat(14, { gems: 2 })
      .slope(-16, 20, { gems: 3 })
      .jumpGap(4.8, true)
      .flat(15, { obstacle: { kind: 'bouncer', speed: 0, radius: 1.0 }, gems: 2 })
      .checkpoint()
      .narrow(15, { turnDeg: 25, gems: 3 })
      .movingBridge('y', 1.6, 1.4, 11, 2.4)
      .finish()
      .build({ worldId: 2, worldLevel: 2, title: 'Skyline Leaps', description: 'Boost across skyline gaps onto narrow beams and rising tower lifts.', targetTimeSec: 105, starTimeThresholds: [145, 105, 72], rewardXp: 300 }),

    new TrackBuilder(8)
      .flat(14, { gems: 2 })
      .halfPipe(22, { pitchDeg: -10, gems: 3, gemOffsetX: -2.5 })
      .flat(15, { obstacle: { kind: 'spinning_hammer', speed: 2.25 } })
      .checkpoint()
      .rotatingDisc(10.5, 1.4, 1.2)
      .curve(-120, 6, 7.5, { width: 6.2 })
      .bounceLaunch(5.8)
      .finish()
      .build({ worldId: 2, worldLevel: 3, title: 'Hologram Pipeway', description: 'Carve neon half-pipes past spinning hammers and turntable junctions.', targetTimeSec: 112, starTimeThresholds: [154, 112, 78], rewardXp: 320 }),

    new TrackBuilder(9)
      .flat(14, { gems: 2 })
      .movingBridge('x', 3.0, 1.7, 10, 2.5)
      .narrow(13, { gems: 2 })
      .movingBridge('z', 2.6, 1.6, 10, 2.5)
      .checkpoint()
      .slope(-18, 22, { gems: 3 })
      .flat(15, { obstacle: { kind: 'magnet_node', speed: 0, radius: 0.75 }, gems: 2 })
      .finish()
      .build({ worldId: 2, worldLevel: 4, title: 'Transit Gridlock', description: 'Chain moving transit decks and counter magnetic deflector pylons.', targetTimeSec: 118, starTimeThresholds: [160, 118, 82], rewardXp: 340 }),

    new TrackBuilder(10)
      .flat(14, { gems: 2 })
      .spiral(240, -7, 10, 6.4)
      .checkpoint()
      .flat(15, { obstacle: { kind: 'pendulum', speed: 2.15 }, gems: 2 })
      .jumpGap(5.2, true)
      .narrow(16, { gems: 3 })
      .finish()
      .build({ worldId: 2, worldLevel: 5, title: 'Reactor Overpass', description: 'Conquer a 240-degree neon helix and pendulum gate to unlock Lava Caverns.', targetTimeSec: 126, starTimeThresholds: [172, 126, 88], rewardXp: 375 }),
  ];
}

function buildLavaCaverns(): MarbleLevelConfig[] {
  return [
    new TrackBuilder(11)
      .flat(14, { gems: 2 })
      .slope(-20, 22, { gems: 3 })
      .flat(15, { obstacle: { kind: 'pendulum', speed: 2.25 }, gems: 2 })
      .checkpoint()
      .curve(95, 6, 7.5, { width: 6.2 })
      .slope(14, 16, { gems: 2 })
      .finish()
      .build({ worldId: 3, worldLevel: 1, title: 'Obsidian Descent', description: 'Master steep volcanic drops and sweeping open magma curves.', targetTimeSec: 115, starTimeThresholds: [155, 115, 80], rewardXp: 400 }),

    new TrackBuilder(12)
      .flat(14, { gems: 2 })
      .halfPipe(22, { pitchDeg: -12, gems: 4, gemOffsetX: 2.6 })
      .movingBridge('x', 3.2, 1.8, 10, 2.6)
      .checkpoint()
      .flat(15, { obstacle: { kind: 'rolling_boulder', speed: 2.0, amp: 2.5 } })
      .narrow(15, { turnDeg: -30, gems: 3 })
      .finish()
      .build({ worldId: 3, worldLevel: 2, title: 'Magma Half-Pipe', description: 'Surf canyon troughs and dodge rolling volcanic boulders.', targetTimeSec: 122, starTimeThresholds: [165, 122, 85], rewardXp: 425 }),

    new TrackBuilder(13)
      .flat(14, { gems: 2 })
      .breakableSpan(4, 5.2)
      .checkpoint()
      .flat(15, { obstacle: { kind: 'spinning_hammer', speed: 2.45 }, gems: 2 })
      .jumpGap(5.5, false)
      .curve(110, 6, 7.2, { width: 6.0 })
      .finish()
      .build({ worldId: 3, worldLevel: 3, title: 'Crumbling Caldera', description: 'Race across collapsing basalt bridges before gravity pulls you under.', targetTimeSec: 128, starTimeThresholds: [174, 128, 88], rewardXp: 450 }),

    new TrackBuilder(14)
      .flat(14, { gems: 2 })
      .slope(-22, 20, { gems: 3 })
      .bounceLaunch(6.2)
      .checkpoint()
      .flat(15, { obstacle: { kind: 'falling_rock', speed: 1.75 }, gems: 2 })
      .movingBridge('y', 1.8, 1.7, 10, 2.8)
      .flat(15, { obstacle: { kind: 'sliding_block', speed: 2.35, amp: 2.3 } })
      .finish()
      .build({ worldId: 3, worldLevel: 4, title: 'Volcanic Forge', description: 'Evade falling cavern boulders, rising magma lifts & forge pistons.', targetTimeSec: 136, starTimeThresholds: [184, 136, 94], rewardXp: 480 }),

    new TrackBuilder(15)
      .flat(14, { gems: 2 })
      .spiral(-270, -8, 11, 6.2)
      .checkpoint()
      .breakableSpan(5, 5.0)
      .checkpoint()
      .flat(15, { obstacle: { kind: 'rotating_bar', speed: 2.6 }, gems: 2 })
      .jumpGap(5.6, true)
      .finish()
      .build({ worldId: 3, worldLevel: 5, title: 'Inferno Spire', description: 'Dual-checkpoint volcanic descent through rotors and breakable stones.', targetTimeSec: 150, starTimeThresholds: [204, 150, 105], rewardXp: 520 }),
  ];
}

function buildCrystalValley(): MarbleLevelConfig[] {
  return [
    new TrackBuilder(16)
      .flat(14, { gems: 2 })
      .spiral(360, -7, 12, 6.2)
      .checkpoint()
      .narrow(15, { gems: 3 })
      .flat(15, { obstacle: { kind: 'bouncer', speed: 0, radius: 1.05 } })
      .finish()
      .build({ worldId: 4, worldLevel: 1, title: 'Prism Helix', description: 'Full 360-degree amethyst spiral overlooking reflective crystal cliffs.', targetTimeSec: 132, starTimeThresholds: [180, 132, 92], rewardXp: 540 }),

    new TrackBuilder(17)
      .flat(14, { gems: 2 })
      .breakableSpan(5, 4.9)
      .movingBridge('x', 3.4, 1.9, 9.5, 2.8)
      .checkpoint()
      .flat(15, { obstacle: { kind: 'spinning_hammer', speed: 2.5 }, gems: 2 })
      .flat(15, { obstacle: { kind: 'pendulum', speed: 2.6 }, gems: 2 })
      .finish()
      .build({ worldId: 4, worldLevel: 2, title: 'Shatterbridge Gorge', description: 'Sprint across fracturing crystal glass straight onto moving decks.', targetTimeSec: 140, starTimeThresholds: [190, 140, 96], rewardXp: 570 }),

    new TrackBuilder(18)
      .flat(14, { gems: 2 })
      .halfPipe(22, { pitchDeg: -14, gems: 4, gemOffsetX: -2.6 })
      .jumpGap(6.0, true)
      .checkpoint()
      .rotatingDisc(10.5, 1.6, 1.3)
      .curve(135, 7, 7.0, { width: 5.8 })
      .narrow(16, { turnDeg: -35, gems: 3 })
      .finish()
      .build({ worldId: 4, worldLevel: 3, title: 'Refraction Canyon', description: 'Launch from crystal half-pipes onto spinning discs and tight ledges.', targetTimeSec: 148, starTimeThresholds: [200, 148, 102], rewardXp: 600 }),

    new TrackBuilder(19)
      .flat(14, { gems: 2 })
      .slope(-22, 22, { gems: 3 })
      .flat(15, { obstacle: { kind: 'magnet_node', speed: 0, radius: 0.8 } })
      .checkpoint()
      .bounceLaunch(6.6)
      .breakableSpan(4, 4.8)
      .flat(15, { obstacle: { kind: 'rotating_bar', speed: -2.7 }, gems: 2 })
      .finish()
      .build({ worldId: 4, worldLevel: 4, title: 'Quartz Gauntlet', description: 'Thread magnetic quartz fields, bounce pads & rapid rotors.', targetTimeSec: 155, starTimeThresholds: [210, 155, 108], rewardXp: 635 }),

    new TrackBuilder(20)
      .flat(14, { gems: 2 })
      .spiral(270, 6, 10, 5.8)
      .checkpoint()
      .movingBridge('z', 3.0, 1.9, 9.5, 2.8)
      .flat(15, { obstacle: { kind: 'pendulum', speed: 2.7 }, gems: 2 })
      .checkpoint()
      .narrow(16, { gems: 4 })
      .jumpGap(5.8, false)
      .finish()
      .build({ worldId: 4, worldLevel: 5, title: 'Sapphire Crown', description: 'Ascend a crystal spiral before tackling final razor-thin open ridges.', targetTimeSec: 168, starTimeThresholds: [228, 168, 116], rewardXp: 680 }),
  ];
}

function buildJungleRuins(): MarbleLevelConfig[] {
  return [
    new TrackBuilder(21)
      .flat(14, { gems: 2 })
      .curve(90, 5, 7.5, { width: 5.8 })
      .narrow(16, { gems: 3 })
      .checkpoint()
      .flat(15, { obstacle: { kind: 'pendulum', speed: 2.8 }, gems: 2 })
      .breakableSpan(5, 4.8)
      .curve(-90, 5, 7.5, { width: 5.8 })
      .finish()
      .build({ worldId: 5, worldLevel: 1, title: 'Canopy Viaduct', description: 'Balance across open moss-stone ledges over lush jungle canopies.', targetTimeSec: 152, starTimeThresholds: [206, 152, 106], rewardXp: 710 }),

    new TrackBuilder(22)
      .flat(14, { gems: 2 })
      .slope(-24, 24, { gems: 4 })
      .jumpGap(6.5, true)
      .checkpoint()
      .movingBridge('x', 3.5, 2.0, 9.5, 3.0)
      .movingBridge('y', 2.0, 1.8, 9.5, 3.0)
      .checkpoint()
      .flat(15, { obstacle: { kind: 'rolling_boulder', speed: 2.3, amp: 2.6 }, gems: 2 })
      .finish()
      .build({ worldId: 5, worldLevel: 2, title: 'Vine Ascent', description: 'Leap deep jungle chasms past temple boulder traps and twin lifts.', targetTimeSec: 162, starTimeThresholds: [220, 162, 112], rewardXp: 745 }),

    new TrackBuilder(23)
      .flat(14, { gems: 2 })
      .halfPipe(24, { pitchDeg: -12, gems: 4, gemOffsetX: 2.8 })
      .breakableSpan(6, 4.6)
      .checkpoint()
      .flat(15, { obstacle: { kind: 'bouncer', speed: 0, radius: 1.1 } })
      .narrow(16, { turnDeg: 35, gems: 4 })
      .bounceLaunch(6.8)
      .finish()
      .build({ worldId: 5, worldLevel: 3, title: 'Emerald Abyss', description: 'Sprint over six crumbling stone slabs into angled canopy bridges.', targetTimeSec: 168, starTimeThresholds: [228, 168, 116], rewardXp: 780 }),

    new TrackBuilder(24)
      .flat(14, { gems: 2 })
      .spiral(-360, -7, 12, 5.6)
      .checkpoint()
      .flat(15, { obstacle: { kind: 'rotating_bar', speed: 2.9 }, gems: 2 })
      .flat(15, { obstacle: { kind: 'falling_rock', speed: 2.0 }, gems: 2 })
      .checkpoint()
      .jumpGap(6.2, false)
      .narrow(14, { gems: 3 })
      .finish()
      .build({ worldId: 5, worldLevel: 4, title: 'Totem Labyrinth', description: 'Full temple descent dodging falling monolith stones and rotors.', targetTimeSec: 178, starTimeThresholds: [240, 178, 124], rewardXp: 820 }),

    new TrackBuilder(25)
      .flat(14, { gems: 2 })
      .movingBridge('x', 3.6, 2.1, 9.5, 3.0)
      .breakableSpan(5, 4.6)
      .checkpoint()
      .rotatingDisc(10.5, -1.75, 1.3)
      .bounceLaunch(7.0)
      .checkpoint()
      .flat(15, { obstacle: { kind: 'pendulum', speed: 3.0 }, gems: 2 })
      .narrow(18, { gems: 4 })
      .finish()
      .build({ worldId: 5, worldLevel: 5, title: 'Sanctum Gauntlet', description: 'Conquer Jungle Ruins longest skybridges and unlock Arctic Peaks.', targetTimeSec: 192, starTimeThresholds: [260, 192, 134], rewardXp: 880 }),
  ];
}

function buildArcticPeaks(): MarbleLevelConfig[] {
  return [
    new TrackBuilder(26)
      .flat(14, { gems: 2, isIce: true })
      .slope(-18, 22, { gems: 3, isIce: true })
      .curve(120, 7, 7.4, { width: 6.2, isIce: true })
      .checkpoint()
      .narrow(15, { gems: 3, isIce: true })
      .flat(15, { isIce: true, obstacle: { kind: 'rotating_bar', speed: 2.8 } })
      .finish()
      .build({ worldId: 6, worldLevel: 1, title: 'Glacier Slide', description: 'Balance reduced ice traction around open alpine glacier turns.', targetTimeSec: 145, starTimeThresholds: [195, 145, 100], rewardXp: 920 }),

    new TrackBuilder(27)
      .flat(14, { isIce: true, gems: 2 })
      .breakableSpan(5, 4.8, true)
      .movingBridge('x', 3.6, 2.1, 9.5, 3.0)
      .checkpoint()
      .flat(15, { isIce: true, obstacle: { kind: 'spinning_hammer', speed: 3.0 }, gems: 2 })
      .jumpGap(6.5, true, true)
      .finish()
      .build({ worldId: 6, worldLevel: 2, title: 'Permafrost Run', description: 'Sprint across cracking blue ice sheets into boosted glacier jumps.', targetTimeSec: 158, starTimeThresholds: [214, 158, 110], rewardXp: 960 }),

    new TrackBuilder(28)
      .flat(14, { isIce: true, gems: 2 })
      .spiral(360, -8, 12, 5.8, true)
      .checkpoint()
      .flat(15, { isIce: true, obstacle: { kind: 'pendulum', speed: 3.1 }, gems: 2 })
      .halfPipe(22, { pitchDeg: -10, gems: 4, gemOffsetX: -2.4 })
      .checkpoint()
      .narrow(16, { gems: 4, isIce: true })
      .finish()
      .build({ worldId: 6, worldLevel: 3, title: 'Subzero Spiral', description: 'High-speed icy helix directly into pendulums and steep frozen chutes.', targetTimeSec: 174, starTimeThresholds: [235, 174, 120], rewardXp: 1020 }),

    new TrackBuilder(29)
      .flat(14, { isIce: true, gems: 2 })
      .slope(-24, 24, { isIce: true, gems: 4 })
      .bounceLaunch(7.2)
      .checkpoint()
      .movingBridge('z', 3.2, 2.1, 9.5, 3.0)
      .breakableSpan(5, 4.6, true)
      .checkpoint()
      .flat(15, { isIce: true, obstacle: { kind: 'magnet_node', speed: 0, radius: 0.85 } })
      .narrow(16, { turnDeg: -35, gems: 4, isIce: true })
      .finish()
      .build({ worldId: 6, worldLevel: 4, title: 'Aurora Pinnacle', description: 'Near-zero friction ice curves combined with magnets and fragile paths.', targetTimeSec: 192, starTimeThresholds: [260, 192, 134], rewardXp: 1100 }),

    new TrackBuilder(30)
      .flat(14, { isIce: true, gems: 2 })
      .spiral(-360, -8, 12, 5.6, true)
      .checkpoint()
      .breakableSpan(6, 4.5, true)
      .rotatingDisc(11.0, 1.9, 1.3)
      .movingBridge('x', 3.8, 2.2, 9.5, 3.0)
      .checkpoint()
      .flat(15, { isIce: true, obstacle: { kind: 'spinning_hammer', speed: 3.2 }, gems: 2 })
      .flat(15, { isIce: true, obstacle: { kind: 'pendulum', speed: 3.2 }, gems: 2 })
      .jumpGap(6.8, true, true)
      .narrow(18, { gems: 5, isIce: true })
      .finish()
      .build({ worldId: 6, worldLevel: 5, title: 'Summit Finale', description: 'The ultimate 30th course: ice spirals, turntable discs, crumble runs & dual hazards.', targetTimeSec: 215, starTimeThresholds: [290, 215, 150], rewardXp: 1350 }),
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
