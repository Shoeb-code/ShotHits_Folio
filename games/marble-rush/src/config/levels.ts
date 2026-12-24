import type {
  CollectibleGemSpec,
  MarbleLevelConfig,
  MarbleObstacleKind,
  MarbleObstacleSpec,
  MarblePowerupKind,
  MarblePowerupSpec,
  SegmentKind,
  TrackSegmentSpec,
  TrackSurfaceMaterial,
} from '../types.js';

export class TrackBuilder {
  public segments: TrackSegmentSpec[] = [];
  public obstacles: MarbleObstacleSpec[] = [];
  public gems: CollectibleGemSpec[] = [];
  public powerups: MarblePowerupSpec[] = [];

  private x = 0;
  private y = 0;
  private z = 0;
  private yawRad = 0;
  private minY = 0;
  private totalLen = 0;
  private seq = 0;
  private gemSeq = 0;
  private obsSeq = 0;
  private pwrSeq = 0;

  constructor(
    private levelId: number,
    private defaultMat: TrackSurfaceMaterial = 'stone'
  ) {
    this.addSeg({
      kind: 'start',
      surfaceMaterial: defaultMat,
      length: 14,
      width: 9.4,
      thickness: 1.0,
      pitchDeg: 0,
      gems: 2,
    });
  }

  private addSeg(opts: {
    kind: SegmentKind;
    surfaceMaterial?: TrackSurfaceMaterial;
    length: number;
    width?: number;
    thickness?: number;
    turnDeg?: number;
    pitchDeg?: number;
    rollDeg?: number;
    gap?: number;
    dropY?: number;
    isCheckpoint?: boolean;
    isFinish?: boolean;
    isBreakable?: boolean;
    isDisappearing?: boolean;
    disappearPeriod?: number;
    disappearPhase?: number;
    isTunnel?: boolean;
    isIce?: boolean;
    isHalfPipe?: boolean;
    isRotatingDisc?: boolean;
    isShortcut?: boolean;
    discSpinSpeed?: number;
    moveAxis?: 'x' | 'y' | 'z';
    moveAmp?: number;
    moveFreq?: number;
    movePhase?: number;
    gems?: number;
    gemOffsetX?: number;
    gemHighY?: number;
    powerup?: MarblePowerupKind;
    secretDiamond?: boolean;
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

    if (opts.dropY) {
      this.y -= opts.dropY;
    }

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

    const surfaceMaterial = opts.surfaceMaterial ?? (opts.isIce ? 'ice' : this.defaultMat);

    const seg: TrackSegmentSpec = {
      id: `l${this.levelId}-s${this.seq}`,
      kind: opts.kind,
      surfaceMaterial,
      length,
      width,
      thickness,
      x: Number(cx.toFixed(3)),
      y: Number(cy.toFixed(3)),
      z: Number(cz.toFixed(3)),
      yawRad: Number(this.yawRad.toFixed(4)),
      pitchRad: Number(pitchRad.toFixed(4)),
      rollRad: Number(rollRad.toFixed(4)),
      hasWalls: false,
      isCheckpoint: opts.isCheckpoint,
      isFinish: opts.isFinish,
      isBreakable: opts.isBreakable,
      isDisappearing: opts.isDisappearing,
      disappearPeriod: opts.disappearPeriod,
      disappearPhase: opts.disappearPhase,
      isTunnel: opts.isTunnel,
      isIce: opts.isIce,
      isHalfPipe: opts.isHalfPipe,
      isRotatingDisc: opts.isRotatingDisc,
      isShortcut: opts.isShortcut,
      discSpinSpeed: opts.discSpinSpeed,
      moveAxis: opts.moveAxis,
      moveAmp: opts.moveAmp,
      moveFreq: opts.moveFreq,
      movePhase: opts.movePhase,
    };
    this.segments.push(seg);

    const gemCount = opts.gems ?? 0;
    const rightX = Math.cos(this.yawRad);
    const rightZ = -Math.sin(this.yawRad);
    if (gemCount > 0) {
      const gxOff = opts.gemOffsetX ?? 0;
      for (let g = 0; g < gemCount; g++) {
        this.gemSeq += 1;
        const frac = (g + 0.5) / gemCount - 0.5;
        const along = frac * length * 0.72;
        const gy = seg.y + thickness * 0.5 + Math.sin(pitchRad) * along + 0.92 + (opts.gemHighY ?? 0);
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

    if (opts.secretDiamond) {
      this.gemSeq += 1;
      const sideOff = (this.gemSeq % 2 === 0 ? 1 : -1) * Math.max(0, width * 0.34);
      this.gems.push({
        id: `l${this.levelId}-sec-${this.gemSeq}`,
        x: Number((seg.x + rightX * sideOff).toFixed(2)),
        y: Number((seg.y + thickness * 0.5 + 1.05).toFixed(2)),
        z: Number((seg.z + rightZ * sideOff).toFixed(2)),
        value: 5,
        isStarGem: true,
        isSecret: true,
      });
    }

    if (opts.powerup) {
      this.pwrSeq += 1;
      this.powerups.push({
        id: `l${this.levelId}-p${this.pwrSeq}`,
        kind: opts.powerup,
        x: Number(seg.x.toFixed(2)),
        y: Number((seg.y + thickness * 0.5 + 1.02).toFixed(2)),
        z: Number(seg.z.toFixed(2)),
      });
    }

    if (opts.obstacle) {
      this.obsSeq += 1;
      const ob = opts.obstacle;
      const obY =
        seg.y +
        thickness * 0.5 +
        (ob.kind === 'pendulum'
          ? 4.6
          : ob.kind === 'spinning_wheel'
            ? 2.25
            : ob.kind === 'moving_wall'
              ? 1.25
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
                  : ob.kind === 'moving_wall'
                    ? 0.48
                    : 0.38),
        length:
          ob.length ??
          (ob.kind === 'pendulum'
            ? 3.65
            : ob.kind === 'moving_wall'
              ? width * 0.44
              : ob.kind === 'spinning_wheel'
                ? 4.4
                : width * 0.85),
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
      surfaceMaterial?: TrackSurfaceMaterial;
      kind?: SegmentKind;
      powerup?: MarblePowerupKind;
      secretDiamond?: boolean;
      dropY?: number;
      obstacle?: Parameters<TrackBuilder['addSeg']>[0]['obstacle'];
    } = {}
  ): this {
    this.addSeg({ kind: opts.kind ?? (opts.isIce ? 'ice' : 'flat'), length, ...opts });
    return this;
  }

  public slope(
    pitchDeg: number,
    length: number,
    opts: {
      width?: number;
      gems?: number;
      isIce?: boolean;
      surfaceMaterial?: TrackSurfaceMaterial;
      powerup?: MarblePowerupKind;
      obstacle?: Parameters<TrackBuilder['addSeg']>[0]['obstacle'];
    } = {}
  ): this {
    this.addSeg({
      kind: pitchDeg > 0 ? 'slope_up' : 'slope_down',
      length,
      pitchDeg,
      width: opts.width ?? 6.8,
      gems: opts.gems,
      isIce: opts.isIce,
      surfaceMaterial: opts.surfaceMaterial,
      powerup: opts.powerup,
      obstacle: opts.obstacle,
    });
    return this;
  }

  public drop(dropY = 3.2, length = 14, width = 7.4): this {
    this.addSeg({
      kind: 'wide',
      dropY,
      length,
      width,
      gems: 2,
    });
    return this;
  }

  public curve(
    totalDeg: number,
    steps: number,
    stepLen: number,
    opts: { width?: number; pitchDeg?: number; bankDeg?: number; gemsEach?: number; isIce?: boolean; surfaceMaterial?: TrackSurfaceMaterial } = {}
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
        surfaceMaterial: opts.surfaceMaterial,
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

  public narrow(
    length: number,
    opts: { turnDeg?: number; gems?: number; isIce?: boolean; surfaceMaterial?: TrackSurfaceMaterial; secretDiamond?: boolean } = {}
  ): this {
    this.addSeg({
      kind: opts.isIce ? 'ice' : 'narrow',
      length,
      width: 2.9,
      turnDeg: opts.turnDeg ?? 0,
      gems: opts.gems ?? 3,
      isIce: opts.isIce,
      surfaceMaterial: opts.surfaceMaterial ?? (opts.isIce ? 'ice' : 'wood'),
      secretDiamond: opts.secretDiamond,
    });
    return this;
  }

  public tunnel(length = 22, opts: { turnDeg?: number; gems?: number; surfaceMaterial?: TrackSurfaceMaterial } = {}): this {
    this.addSeg({
      kind: 'tunnel',
      length,
      width: 5.2,
      turnDeg: opts.turnDeg ?? 0,
      isTunnel: true,
      gems: opts.gems ?? 3,
      surfaceMaterial: opts.surfaceMaterial ?? 'stone',
    });
    return this;
  }

  public elevator(heightAmp = 2.6, freq = 1.35, length = 10.5, gap = 2.0): this {
    this.addSeg({
      kind: 'elevator',
      length,
      width: 5.6,
      gap,
      moveAxis: 'y',
      moveAmp: heightAmp,
      moveFreq: freq,
      surfaceMaterial: 'metal',
      gems: 2,
    });
    return this;
  }

  public disappearingSpan(count: number, segLen = 6.2, period = 4.6): this {
    for (let i = 0; i < count; i++) {
      this.addSeg({
        kind: 'disappearing',
        length: segLen,
        width: 4.8,
        gap: 0.75,
        isDisappearing: true,
        disappearPeriod: period,
        disappearPhase: i * 1.15,
        surfaceMaterial: 'crystal',
        gems: i % 2 === 0 ? 1 : 0,
      });
    }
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
      surfaceMaterial: 'metal',
      gems: 3,
    });
    return this;
  }

  public movingBridge(axis: 'x' | 'y' | 'z', amp: number, freq: number, length = 10.5, gap = 2.2): this {
    this.addSeg({
      kind: 'moving_bridge',
      length,
      width: 5.4,
      gap,
      moveAxis: axis,
      moveAmp: amp,
      moveFreq: freq,
      surfaceMaterial: 'metal',
      gems: 2,
    });
    return this;
  }

  public jumpGap(gap: number, boostFirst = true, isIce = false): this {
    if (boostFirst) {
      this.addSeg({ kind: 'boost_pad', length: 9.0, width: 6.8, pitchDeg: 8, gems: 2, isIce });
    } else {
      this.addSeg({ kind: 'jump_ramp', length: 9.0, width: 6.6, pitchDeg: 14, gems: 2, isIce });
    }
    this.addSeg({ kind: isIce ? 'ice' : 'wide', length: 13.5, width: 8.4, gap, gems: 2, isIce });
    return this;
  }

  public bounceLaunch(gap = 5.5): this {
    this.addSeg({ kind: 'bounce_pad', length: 6.2, width: 6.8, gems: 2, gemHighY: 2.3 });
    this.addSeg({ kind: 'wide', length: 12.5, width: 8.4, gap, gems: 2 });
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

  /**
   * Optional risky elevated shortcut running parallel off to one side of the current section with a Secret Diamond!
   */
  public hiddenShortcutBranch(length = 18, side: 1 | -1 = 1): this {
    const segLen = length;
    const savedX = this.x;
    const savedY = this.y;
    const savedZ = this.z;
    const rightX = Math.cos(this.yawRad) * side;
    const rightZ = -Math.sin(this.yawRad) * side;
    const dirX = Math.sin(this.yawRad);
    const dirZ = Math.cos(this.yawRad);

    this.seq += 1;
    this.gemSeq += 1;
    const sx = savedX + rightX * 5.6 + dirX * (segLen * 0.5);
    const sy = savedY + 0.65;
    const sz = savedZ + rightZ * 5.6 + dirZ * (segLen * 0.5);

    this.segments.push({
      id: `l${this.levelId}-sc-${this.seq}`,
      kind: 'narrow',
      surfaceMaterial: 'wood',
      length: segLen,
      width: 2.5,
      thickness: 0.65,
      x: Number(sx.toFixed(3)),
      y: Number(sy.toFixed(3)),
      z: Number(sz.toFixed(3)),
      yawRad: Number(this.yawRad.toFixed(4)),
      pitchRad: 0,
      rollRad: 0,
      hasWalls: false,
      isShortcut: true,
    });

    this.gems.push({
      id: `l${this.levelId}-sec-${this.gemSeq}`,
      x: Number(sx.toFixed(2)),
      y: Number((sy + 1.35).toFixed(2)),
      z: Number(sz.toFixed(2)),
      value: 5,
      isStarGem: true,
      isSecret: true,
    });
    return this;
  }

  public checkpoint(width = 8.4): this {
    this.addSeg({ kind: 'checkpoint', length: 9.5, width, isCheckpoint: true, gems: 2 });
    return this;
  }

  public finish(width = 10.6): this {
    this.addSeg({ kind: 'finish', length: 13, width, isFinish: true, gems: 5, gemHighY: 0.8 });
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
      powerups: this.powerups,
      fallFloorY: Number((this.minY - 17).toFixed(1)),
      totalCourseLength: Math.round(this.totalLen),
    };
  }
}

function defaultMaterialForWorld(worldId: number): TrackSurfaceMaterial {
  switch (worldId) {
    case 2:
      return 'metal';
    case 3:
      return 'stone';
    case 4:
      return 'crystal';
    case 5:
      return 'stone';
    case 6:
      return 'ice';
    default:
      return 'stone';
  }
}

/**
 * Generates rich 5-section tracks scaled cleanly to target duration:
 * - Beginner (W1): ~480-660m (2-3 min)
 * - Medium (W2-W3): ~700-960m (3-5 min)
 * - Hard (W4-W5): ~920-1180m (4-6 min)
 * - Expert (W6): ~1150-1450m (5-8 min)
 */
function appendMultiSectionCourse(
  tb: TrackBuilder,
  worldId: number,
  lvl: number,
  opts: {
    hasDisc?: boolean;
    hasBoulder?: boolean;
    hasMagnet?: boolean;
    isIce?: boolean;
  }
): void {
  const spd = 1.6 + worldId * 0.25 + (lvl % 5) * 0.14;
  const isIce = Boolean(opts.isIce);

  // SECTION 1: Starting descent, sweeping turns & initial speed/shield orb
  tb.flat(16, { width: 8.2, gems: 3, isIce, powerup: 'speed' })
    .curve(55, 5, 9.0, { width: 7.6, bankDeg: 7, gemsEach: 2, isIce })
    .slope(-11, 24, { width: 7.4, gems: 3, isIce })
    .flat(16, { width: 7.4, gems: 2, isIce, obstacle: { kind: 'rotating_bar', speed: spd * 0.9 } })
    .checkpoint();

  // SECTION 2: Narrow wooden/ice bridge, hidden shortcut branch, moving bridges & speed challenge
  tb.hiddenShortcutBranch(22, lvl % 2 === 0 ? 1 : -1)
    .narrow(20, { gems: 4, isIce })
    .movingBridge('x', 2.6 + worldId * 0.18, 1.3 + worldId * 0.1, 11.5, 2.2)
    .flat(16, { width: 7.2, gems: 3, isIce, powerup: 'magnet' })
    .slope(9, 18, { width: 7.2, gems: 2, isIce })
    .flat(16, {
      width: 7.2,
      kind: 'boost_pad',
      gems: 3,
      isIce,
      obstacle: { kind: 'sliding_block', speed: spd, amp: 2.3 },
    })
    .checkpoint();

  // SECTION 3: Elevated ramp, large jump gap, tunnel & rotating wheel/gates
  tb.jumpGap(4.6 + worldId * 0.28, lvl % 2 === 1, isIce)
    .tunnel(22, { turnDeg: lvl % 2 === 0 ? 15 : -15, gems: 3 })
    .flat(18, {
      width: 7.4,
      gems: 3,
      isIce,
      powerup: 'shield',
      obstacle: { kind: lvl % 2 === 0 ? 'spinning_wheel' : 'rotating_gate', speed: spd },
    });

  if (opts.hasDisc) {
    tb.rotatingDisc(11.0, (lvl % 2 === 0 ? 1 : -1) * (1.1 + worldId * 0.12), 1.2);
  }
  if (opts.hasBoulder) {
    tb.flat(18, {
      width: 7.4,
      gems: 3,
      isIce,
      obstacle: { kind: 'rolling_boulder', speed: spd * 0.9, amp: 2.4 },
    });
  }
  tb.checkpoint();

  // SECTION 4: Complex curved half-pipe, disappearing slabs, elevators & drops
  tb.halfPipe(24, { pitchDeg: -8, gems: 4, gemOffsetX: lvl % 2 === 0 ? 2.2 : -2.2 })
    .curve(-110, 6, 9.0, { width: 6.8, bankDeg: -8, gemsEach: 2, isIce })
    .elevator(2.2, 1.3 + worldId * 0.08, 11, 2.0)
    .drop(worldId >= 3 ? 3.5 : 2.2, 15, 7.6);

  if (worldId >= 2) {
    tb.disappearingSpan(worldId >= 5 ? 4 : 3, 6.2, Math.max(3.6, 5.2 - worldId * 0.22));
  } else {
    tb.breakableSpan(3, 5.6, false);
  }

  if (opts.hasMagnet) {
    tb.flat(16, { width: 7.2, gems: 3, isIce, obstacle: { kind: 'magnet_node', speed: 0, radius: 0.75 } });
  }
  tb.checkpoint();

  // SECTION 5: Multi-stage finale with pendulum, moving wall, big bounce/jump & finish
  if (worldId >= 3) {
    tb.spiral(worldId >= 5 ? 270 : 180, -7, 9, isIce ? 6.0 : 6.4, isIce);
  }
  if (worldId === 3) {
    tb.flat(16, { width: 7.0, surfaceMaterial: 'lava', gems: 3, obstacle: { kind: 'pendulum', speed: spd * 1.1 } });
  } else {
    tb.flat(16, { width: 7.2, gems: 3, isIce, obstacle: { kind: 'pendulum', speed: spd } });
  }
  tb.flat(16, {
    width: 7.2,
    gems: 3,
    isIce,
    secretDiamond: true,
    obstacle: { kind: 'moving_wall', speed: spd * 0.9, amp: 2.1 },
  })
    .bounceLaunch(5.8 + worldId * 0.25)
    .flat(16, { width: 7.4, gems: 2, isIce, obstacle: { kind: 'spinning_hammer', speed: spd * 1.05 } })
    .finish();
}

const WORLD_LEVEL_SPECS: Array<{
  worldId: number;
  levels: Array<{ title: string; subtitle: string; targetSec: number; xp: number }>;
}> = [
  {
    worldId: 1,
    levels: [
      { title: 'Sky Starter', subtitle: 'Sunlit slopes, cloud bridges & open curves', targetSec: 135, xp: 120 },
      { title: 'Cloud Runner', subtitle: 'Narrow skybeams & floating lifts', targetSec: 150, xp: 150 },
      { title: 'Spiral Heights', subtitle: 'Turntable decks & elevated spirals', targetSec: 165, xp: 185 },
      { title: 'Floating Danger', subtitle: 'Boulders, magnetic spires & sky jumps', targetSec: 175, xp: 220 },
      { title: 'Waterfall Spiral', subtitle: 'Misty cascades & pendulum crossings', targetSec: 185, xp: 265 },
    ],
  },
  {
    worldId: 2,
    levels: [
      { title: 'Cyber Boulevard', subtitle: 'Reflective steel skyways & rotating gates', targetSec: 195, xp: 295 },
      { title: 'Skyline Leaps', subtitle: 'Boosted skyscraper gaps & rising lifts', targetSec: 210, xp: 325 },
      { title: 'Hologram Pipeway', subtitle: 'Neon half-pipes & spinning wheels', targetSec: 220, xp: 355 },
      { title: 'Transit Gridlock', subtitle: 'Moving metro decks & magnet pylons', targetSec: 235, xp: 385 },
      { title: 'Reactor Overpass', subtitle: 'High-speed overpass & gate gauntlet', targetSec: 250, xp: 420 },
    ],
  },
  {
    worldId: 3,
    levels: [
      { title: 'Obsidian Descent', subtitle: 'Steep basalt drops & magma bridges', targetSec: 215, xp: 450 },
      { title: 'Magma Half-Pipe', subtitle: 'Molten chutes & volcanic boulders', targetSec: 230, xp: 480 },
      { title: 'Crumbling Caldera', subtitle: 'Collapsing slabs & lava hazards', targetSec: 245, xp: 510 },
      { title: 'Volcanic Forge', subtitle: 'Forge hammers, lifts & moving walls', targetSec: 260, xp: 550 },
      { title: 'Inferno Spire', subtitle: 'Descending cavern spiral to the core', targetSec: 280, xp: 590 },
    ],
  },
  {
    worldId: 4,
    levels: [
      { title: 'Prism Helix', subtitle: 'Amethyst spirals & crystal spans', targetSec: 245, xp: 620 },
      { title: 'Shatterbridge Gorge', subtitle: 'Phasing crystal tiles & moving decks', targetSec: 260, xp: 660 },
      { title: 'Refraction Canyon', subtitle: 'Glassy half-pipes & turntable rings', targetSec: 280, xp: 700 },
      { title: 'Quartz Gauntlet', subtitle: 'Magnetic nodes & laser-edged rotors', targetSec: 300, xp: 740 },
      { title: 'Sapphire Crown', subtitle: 'Elevated crystal ridge precision test', targetSec: 320, xp: 790 },
    ],
  },
  {
    worldId: 5,
    levels: [
      { title: 'Canopy Viaduct', subtitle: 'Stone aqueducts & wooden canopy walks', targetSec: 255, xp: 820 },
      { title: 'Vine Ascent', subtitle: 'Temple lifts, boulders & waterfall drops', targetSec: 275, xp: 860 },
      { title: 'Emerald Abyss', subtitle: 'Breaking stone slabs & deep tunnels', targetSec: 295, xp: 900 },
      { title: 'Totem Labyrinth', subtitle: 'Ancient stone spirals & swinging blades', targetSec: 315, xp: 950 },
      { title: 'Sanctum Gauntlet', subtitle: 'Longest temple skyways & traps', targetSec: 340, xp: 1000 },
    ],
  },
  {
    worldId: 6,
    levels: [
      { title: 'Glacier Slide', subtitle: 'Low-friction alpine ice turns', targetSec: 305, xp: 1050 },
      { title: 'Permafrost Run', subtitle: 'Phasing ice bridges & boosted jumps', targetSec: 330, xp: 1120 },
      { title: 'Subzero Spiral', subtitle: 'Icy helix into spinning frozen wheels', targetSec: 360, xp: 1190 },
      { title: 'Aurora Pinnacle', subtitle: 'Zero-grip curves & magnetic pylons', targetSec: 390, xp: 1270 },
      { title: 'Summit Finale', subtitle: 'The grand multi-stage arctic summit', targetSec: 425, xp: 1500 },
    ],
  },
];

export const MARBLE_LEVELS: MarbleLevelConfig[] = WORLD_LEVEL_SPECS.flatMap(({ worldId, levels }) =>
  levels.map((meta, idx) => {
    const levelId = (worldId - 1) * 5 + idx + 1;
    const tb = new TrackBuilder(levelId, defaultMaterialForWorld(worldId));
    appendMultiSectionCourse(tb, worldId, levelId, {
      hasDisc: levelId === 3 || idx === 2 || idx === 4,
      hasBoulder: levelId === 4 || worldId === 3 || idx === 1,
      hasMagnet: levelId === 4 || idx === 3 || levelId === 30,
      isIce: worldId === 6,
    });
    return tb.build({
      worldId,
      worldLevel: idx + 1,
      title: meta.title,
      description: meta.subtitle,
      targetTimeSec: meta.targetSec,
      starTimeThresholds: [Math.round(meta.targetSec * 1.38), meta.targetSec, Math.round(meta.targetSec * 0.72)],
      rewardXp: meta.xp,
    });
  })
);

export function getLevelsByWorld(worldId: number): MarbleLevelConfig[] {
  return MARBLE_LEVELS.filter((l) => l.worldId === worldId);
}
