import type {
  BalanceDifficulty,
  BalanceLevelDefinition,
  BalanceWorldDefinition,
  CreatureKind,
  CreatureSpec,
  CrystalSpec,
  HazardKind,
  ObstacleSpec,
  PlatformKind,
  PlatformSpec,
} from '../types.js';

export const BALANCE_WORLDS: BalanceWorldDefinition[] = [
  {
    id: 1,
    slug: 'training-grounds',
    name: 'Training Grounds',
    subtitle: 'Colorful mechanical obstacle playground & balance courses',
    difficultyLabel: 'Beginner',
    accentHex: '#06B6D4',
    secondaryHex: '#38BDF8',
    skyTop: [0.02, 0.06, 0.14],
    skyHorizon: [0.08, 0.2, 0.34],
    fogColor: [0.05, 0.13, 0.24],
    platformBaseColor: [0.13, 0.18, 0.26],
    platformTrimColor: [0.08, 0.76, 0.94],
  },
  {
    id: 2,
    slug: 'mechanical-factory',
    name: 'Mechanical Factory',
    subtitle: 'Giant gears, robotic spiders, hammers & spinning rods',
    difficultyLabel: 'Easy – Normal',
    accentHex: '#F59E0B',
    secondaryHex: '#94A3B8',
    skyTop: [0.04, 0.04, 0.07],
    skyHorizon: [0.18, 0.13, 0.09],
    fogColor: [0.11, 0.09, 0.08],
    platformBaseColor: [0.16, 0.16, 0.2],
    platformTrimColor: [0.95, 0.62, 0.12],
  },
  {
    id: 3,
    slug: 'sky-islands',
    name: 'Sky Islands',
    subtitle: 'Floating islands, suspended bridges & patrolling drones',
    difficultyLabel: 'Normal – Hard',
    accentHex: '#38BDF8',
    secondaryHex: '#818CF8',
    skyTop: [0.03, 0.08, 0.2],
    skyHorizon: [0.16, 0.32, 0.52],
    fogColor: [0.1, 0.22, 0.38],
    platformBaseColor: [0.15, 0.22, 0.34],
    platformTrimColor: [0.36, 0.82, 1.0],
  },
  {
    id: 4,
    slug: 'lava-fortress',
    name: 'Lava Fortress',
    subtitle: 'Volcanic crossings, rolling rock beasts & pendulum hammers',
    difficultyLabel: 'Hard',
    accentHex: '#F97316',
    secondaryHex: '#EF4444',
    skyTop: [0.08, 0.02, 0.03],
    skyHorizon: [0.36, 0.11, 0.05],
    fogColor: [0.22, 0.07, 0.04],
    platformBaseColor: [0.14, 0.1, 0.11],
    platformTrimColor: [0.98, 0.42, 0.1],
  },
  {
    id: 5,
    slug: 'frozen-laboratory',
    name: 'Frozen Laboratory',
    subtitle: 'Low-friction cryo bridges, guardians & collapsing ice',
    difficultyLabel: 'Very Hard',
    accentHex: '#67E8F9',
    secondaryHex: '#BAE6FD',
    skyTop: [0.02, 0.09, 0.18],
    skyHorizon: [0.15, 0.34, 0.5],
    fogColor: [0.1, 0.22, 0.35],
    platformBaseColor: [0.14, 0.24, 0.36],
    platformTrimColor: [0.58, 0.92, 1.0],
  },
  {
    id: 6,
    slug: 'gravity-dimension',
    name: 'Gravity Dimension',
    subtitle: 'Zero-G orbital spirals, double rods & multi-creature gauntlets',
    difficultyLabel: 'Extreme',
    accentHex: '#EC4899',
    secondaryHex: '#A855F7',
    skyTop: [0.03, 0.01, 0.09],
    skyHorizon: [0.2, 0.06, 0.26],
    fogColor: [0.12, 0.04, 0.18],
    platformBaseColor: [0.1, 0.08, 0.18],
    platformTrimColor: [0.92, 0.3, 0.65],
  },
];

type SegmentKind = PlatformKind;

interface SegmentBlueprint {
  kind: SegmentKind;
  width: number;
  length: number;
  gap: number;
  dy: number;
  turnDeg: number;
  sectionName: string;
  hintText?: string;
  slopePitchDeg?: number;
  rotateSpeed?: number;
  tiltAmpDeg?: number;
  tiltSpeed?: number;
  swingAmpDeg?: number;
  swingSpeed?: number;
  moveSideX?: number;
  moveUpY?: number;
  moveSpeed?: number;
  collapseDelaySec?: number;
  springImpulse?: number;
  friction?: number;
  hazard?: HazardKind;
  hazardSpeed?: number;
  creature?: CreatureKind;
  creatureSpeed?: number;
  isCheckpoint?: boolean;
}

class CourseBuilder {
  public platforms: PlatformSpec[] = [];
  public obstacles: ObstacleSpec[] = [];
  public creatures: CreatureSpec[] = [];
  public crystals: CrystalSpec[] = [];
  private x = 0;
  private y = 0;
  private z = 0;
  private headingDeg = 0;
  private prevHalfLen = 2.8;
  private minY = 0;
  private cpCount = 0;

  constructor(private readonly levelId: number) {
    this.platforms.push({
      id: 'start',
      kind: 'stable',
      position: { x: 0, y: 0, z: 0 },
      size: { x: 5.4, y: 0.85, z: 5.6 },
      yawDeg: 0,
      friction: 0.9,
      sectionName: 'Launch Pad',
      hintText: 'WASD / Arrows Move · Q/E Balance · Space Jump',
    });
  }

  public addSegment(bp: SegmentBlueprint, idx: number): void {
    // Keep cumulative heading within [-95°, +95°] so multi-directional zigzags/S-curves advance forward without overlapping earlier sections
    const proposed = this.headingDeg + bp.turnDeg;
    if (proposed > 95) {
      this.headingDeg -= Math.abs(bp.turnDeg);
    } else if (proposed < -95) {
      this.headingDeg += Math.abs(bp.turnDeg);
    } else {
      this.headingDeg = proposed;
    }
    const rad = (this.headingDeg * Math.PI) / 180;
    const dirX = Math.sin(rad);
    const dirZ = Math.cos(rad);
    const rightX = Math.cos(rad);
    const rightZ = -Math.sin(rad);

    const stepDist = this.prevHalfLen + bp.gap + bp.length * 0.5;
    this.x += dirX * stepDist;
    this.z += dirZ * stepDist;
    this.y += bp.dy;
    this.minY = Math.min(this.minY, this.y);

    let id = `seg-${idx}`;
    if (bp.isCheckpoint) {
      this.cpCount += 1;
      id = `cp-${this.cpCount}`;
    }

    const px = Number(this.x.toFixed(2));
    const py = Number(this.y.toFixed(2));
    const pz = Number(this.z.toFixed(2));

    const spec: PlatformSpec = {
      id,
      kind: bp.kind,
      position: { x: px, y: py, z: pz },
      size: { x: bp.width, y: 0.72, z: bp.length },
      yawDeg: Math.round(this.headingDeg),
      sectionName: bp.sectionName,
      hintText: bp.hintText,
      friction: bp.friction,
      slopePitchDeg: bp.slopePitchDeg,
      rotateSpeed: bp.rotateSpeed,
      tiltAmplitudeDeg: bp.tiltAmpDeg,
      tiltSpeed: bp.tiltSpeed,
      tiltAxis: bp.tiltAmpDeg ? 'z' : undefined,
      swingAmplitudeDeg: bp.swingAmpDeg,
      swingSpeed: bp.swingSpeed,
      collapseDelaySec: bp.collapseDelaySec,
      springImpulse: bp.springImpulse,
      isCheckpoint: bp.isCheckpoint,
    };

    if (bp.moveSideX || bp.moveUpY) {
      spec.moveOffset = {
        x: Number((rightX * (bp.moveSideX ?? 0)).toFixed(2)),
        y: bp.moveUpY ?? 0,
        z: Number((rightZ * (bp.moveSideX ?? 0)).toFixed(2)),
      };
      spec.moveSpeed = bp.moveSpeed ?? 1.35;
    }

    this.platforms.push(spec);

    // Collectibles along safe segments or crystals hovering mid-segment
    if (idx % 2 === 0 || bp.isCheckpoint) {
      this.crystals.push({
        id: `l${this.levelId}-c${idx}`,
        position: { x: px, y: Number((py + 1.3).toFixed(2)), z: pz },
        value: 1,
      });
    }

    // Add interactive 3D Hazard (never on checkpoints)
    if (bp.hazard && !bp.isCheckpoint) {
      const topSurfaceY = py + 0.36;
      const spd = bp.hazardSpeed ?? 1.5;
      const hzId = `l${this.levelId}-h${idx}`;
      if (bp.hazard === 'spinning_rod' || bp.hazard === 'double_rods') {
        this.obstacles.push({
          id: hzId,
          kind: bp.hazard,
          position: { x: px, y: topSurfaceY, z: pz },
          radius: Math.min(2.6, Math.max(1.4, bp.width * 0.95)),
          height: 0.55,
          speed: spd,
          phase: idx * 0.7,
        });
      } else if (bp.hazard === 'spinning_hammer') {
        this.obstacles.push({
          id: hzId,
          kind: 'spinning_hammer',
          position: { x: px, y: topSurfaceY, z: pz },
          radius: Math.min(2.5, Math.max(1.4, bp.width * 0.9)),
          height: 0.75,
          speed: spd,
          phase: idx * 0.9,
        });
      } else if (bp.hazard === 'pendulum') {
        this.obstacles.push({
          id: hzId,
          kind: 'pendulum',
          position: { x: px, y: topSurfaceY, z: pz },
          radius: Math.max(1.7, bp.width * 0.85),
          height: 2.3,
          speed: spd,
          phase: idx * 0.6,
          yawDeg: Math.round(this.headingDeg),
        });
      } else {
        const slideSpan = Math.max(1.2, bp.width * 0.55);
        this.obstacles.push({
          id: hzId,
          kind: bp.hazard,
          position: { x: px, y: topSurfaceY, z: pz },
          radius: 0.75,
          height: 1.5,
          speed: spd,
          phase: idx * 0.8,
          yawDeg: Math.round(this.headingDeg),
          moveOffset: {
            x: Number((rightX * slideSpan).toFixed(2)),
            y: 0,
            z: Number((rightZ * slideSpan).toFixed(2)),
          },
        });
      }
    }

    // Add Animated 3D Creature Patrol (never on checkpoints)
    if (bp.creature && !bp.isCheckpoint) {
      const topY = py + 0.36;
      const spanAcross = Math.max(1.4, bp.width * 0.45);
      const spanAlong = Math.max(1.8, bp.length * 0.32);
      const along = bp.creature === 'rock_beast' || bp.creature === 'jumping_blob';
      const ax = along ? dirX * spanAlong : rightX * spanAcross;
      const az = along ? dirZ * spanAlong : rightZ * spanAcross;
      const elev = bp.creature === 'flying_drone' ? 1.35 : 0;

      this.creatures.push({
        id: `l${this.levelId}-cr${idx}`,
        kind: bp.creature,
        patrolStart: { x: Number((px - ax).toFixed(2)), y: topY + elev, z: Number((pz - az).toFixed(2)) },
        patrolEnd: { x: Number((px + ax).toFixed(2)), y: topY + elev, z: Number((pz + az).toFixed(2)) },
        speed: bp.creatureSpeed ?? 1.2,
        radius: bp.creature === 'guardian_bot' ? 0.68 : 0.54,
        phase: idx * 0.75,
        jumpHeight: bp.creature === 'jumping_blob' ? 1.85 : undefined,
      });
    }

    this.prevHalfLen = bp.length * 0.5;
  }

  public addFinish(): number {
    const rad = (this.headingDeg * Math.PI) / 180;
    const finLen = 5.8;
    const step = this.prevHalfLen + 1.0 + finLen * 0.5;
    this.x += Math.sin(rad) * step;
    this.z += Math.cos(rad) * step;

    this.platforms.push({
      id: 'finish',
      kind: 'stable',
      position: { x: Number(this.x.toFixed(2)), y: Number(this.y.toFixed(2)), z: Number(this.z.toFixed(2)) },
      size: { x: 5.8, y: 0.85, z: finLen },
      yawDeg: Math.round(this.headingDeg),
      friction: 0.9,
      isFinish: true,
      sectionName: 'Victory Vault',
      hintText: 'Step onto the green beacon!',
    });

    return this.minY - 12.0;
  }
}

interface LevelSeed {
  name: string;
  description: string;
  difficulty: BalanceDifficulty;
  gravity: number;
  windForceX: number;
  instabilityFactor: number;
  segments: number;
  baseWidth: number;
  turnPattern: number[];
  elevPattern: number[];
  hazards: HazardKind[];
  creatures: CreatureKind[];
  platformMix: PlatformKind[];
  speedScale: number;
  iceFriction?: number;
}

const SEEDS: LevelSeed[] = [
  // WORLD 1: Training Grounds (1-5) — 12-14 sections, multi-turn & beginner hazards
  { name: 'First Steps', description: 'Turn through wide calibration decks, gentle slopes, and an introductory bridge.', difficulty: 'beginner', gravity: -24, windForceX: 0, instabilityFactor: 0.72, segments: 12, baseWidth: 3.4, turnPattern: [0, 35, -35, 45, 0, -45, 30, 0], elevPattern: [0, 0.3, 0.4, 0, -0.3, 0.4, 0.2, 0], hazards: ['spinning_rod', 'moving_wall'], creatures: ['jumping_blob'], platformMix: ['stable', 'beam', 'moving'], speedScale: 0.85 },
  { name: 'Narrow Path', description: 'Follow an S-curved narrow beam course guarded by rotating bars and jumping blobs.', difficulty: 'beginner', gravity: -24, windForceX: 0, instabilityFactor: 0.85, segments: 13, baseWidth: 1.8, turnPattern: [25, -45, 50, -35, 40, -30], elevPattern: [0, 0.3, 0, 0.4, 0, 0.3], hazards: ['spinning_rod', 'vertical_bar'], creatures: ['jumping_blob'], platformMix: ['beam', 'stable', 'tilting'], speedScale: 0.92 },
  { name: 'Gentle Slope', description: 'Ascend switchback ramps, cross a turning beam, and time past rotating obstacles.', difficulty: 'beginner', gravity: -24, windForceX: 0, instabilityFactor: 0.92, segments: 13, baseWidth: 2.5, turnPattern: [0, 45, 45, -60, -30, 45], elevPattern: [0.6, 0.8, -0.5, 0.5, -0.6, 0.5], hazards: ['spinning_rod', 'pendulum'], creatures: ['jumping_blob', 'mech_spider'], platformMix: ['stable', 'beam', 'moving'], speedScale: 0.98 },
  { name: 'Moving Bridge', description: 'Time multi-directional transfers across gliding bridges and winding piers.', difficulty: 'beginner', gravity: -24, windForceX: 0, instabilityFactor: 0.98, segments: 14, baseWidth: 2.6, turnPattern: [-35, 40, 45, -50, 35, 0], elevPattern: [0, 0.4, -0.3, 0.5, 0.2, 0], hazards: ['moving_wall', 'spinning_rod'], creatures: ['mech_spider'], platformMix: ['moving', 'beam', 'floating'], speedScale: 1.05 },
  { name: 'The First Gap', description: 'Chain angled spring launches, separated beams, and rotating hazards across turns.', difficulty: 'beginner', gravity: -24, windForceX: 0, instabilityFactor: 1.02, segments: 14, baseWidth: 2.2, turnPattern: [30, -55, 45, 45, -50, 35], elevPattern: [0.3, 0.9, -0.4, 0.7, 0.3, 0.4], hazards: ['spinning_rod', 'spinning_hammer'], creatures: ['jumping_blob', 'mech_spider'], platformMix: ['stable', 'beam', 'spring'], speedScale: 1.1 },

  // WORLD 2: Mechanical Factory (6-10) — 15-16 sections
  { name: 'Gear Walk', description: 'Traverse L-shaped factory catwalks linked by rotating gear discs and spider patrols.', difficulty: 'easy-normal', gravity: -24, windForceX: 0, instabilityFactor: 1.06, segments: 15, baseWidth: 2.4, turnPattern: [0, 60, -60, 45, 45, -55], elevPattern: [0.2, 0, 0.5, -0.2, 0.4, 0], hazards: ['spinning_rod', 'spinning_hammer'], creatures: ['mech_spider'], platformMix: ['rotating', 'beam', 'stable'], speedScale: 1.12 },
  { name: 'Shifting Floor', description: 'Zigzag across weight-reactive tilting plates while dodging mechanical hammers.', difficulty: 'easy-normal', gravity: -24, windForceX: 0, instabilityFactor: 1.14, segments: 15, baseWidth: 2.2, turnPattern: [45, -75, 65, -45, 50, -40], elevPattern: [0, 0.4, 0.3, -0.4, 0.5, 0.2], hazards: ['spinning_hammer', 'moving_wall', 'double_rods'], creatures: ['mech_spider', 'guardian_bot'], platformMix: ['tilting', 'beam', 'moving'], speedScale: 1.18 },
  { name: 'Conveyor Challenge', description: 'Ride multi-axis conveyor decks around tight 90-degree industrial corners.', difficulty: 'easy-normal', gravity: -24, windForceX: 0, instabilityFactor: 1.16, segments: 16, baseWidth: 2.1, turnPattern: [0, 80, -45, -45, 70, -50], elevPattern: [0.3, 0.4, -0.3, 0.6, 0, 0.4], hazards: ['spinning_rod', 'vertical_bar', 'pendulum'], creatures: ['mech_spider', 'guardian_bot'], platformMix: ['moving', 'beam', 'rotating'], speedScale: 1.22 },
  { name: 'Suspended Bridge', description: 'Cross U-shaped swaying suspension bridges guarded by swinging hammers and spiders.', difficulty: 'easy-normal', gravity: -24, windForceX: 0, instabilityFactor: 1.2, segments: 16, baseWidth: 1.85, turnPattern: [50, 50, 50, -60, -40, 45], elevPattern: [0.2, 0.5, 0.3, -0.3, 0.5, 0.2], hazards: ['pendulum', 'spinning_hammer', 'double_rods'], creatures: ['mech_spider'], platformMix: ['swinging', 'beam', 'tilting'], speedScale: 1.26 },
  { name: 'Factory Escape', description: 'Ascend through double spinning rods, conveyors, and spring shafts to escape the foundry.', difficulty: 'easy-normal', gravity: -24, windForceX: 0, instabilityFactor: 1.24, segments: 17, baseWidth: 1.9, turnPattern: [-45, 65, -55, 60, 45, -60], elevPattern: [0.4, 0.7, -0.4, 1.1, 0.5, 0.4], hazards: ['double_rods', 'spinning_hammer', 'laser_gate'], creatures: ['mech_spider', 'guardian_bot'], platformMix: ['rotating', 'moving', 'spring', 'beam'], speedScale: 1.32 },

  // WORLD 3: Sky Islands (11-15) — 17-18 sections
  { name: 'Floating Start', description: 'Spiral upward across drifting sky islands patrolled by hovering drones.', difficulty: 'normal-hard', gravity: -24, windForceX: 0.7, instabilityFactor: 1.24, segments: 17, baseWidth: 2.1, turnPattern: [40, 45, 45, -60, -45, 50], elevPattern: [0.6, 0.6, 0.5, -0.3, 0.7, 0.4], hazards: ['spinning_rod', 'pendulum'], creatures: ['flying_drone', 'jumping_blob'], platformMix: ['floating', 'beam', 'moving'], speedScale: 1.3 },
  { name: 'Cloud Bridge', description: 'Navigate S-curved suspended cloud bridges amidst lateral aerial sweeps.', difficulty: 'normal-hard', gravity: -24, windForceX: -0.9, instabilityFactor: 1.28, segments: 17, baseWidth: 1.65, turnPattern: [55, -75, 70, -65, 50, -35], elevPattern: [0.3, 0.5, -0.3, 0.6, 0.2, 0.3], hazards: ['double_rods', 'laser_gate'], creatures: ['flying_drone'], platformMix: ['swinging', 'beam', 'floating'], speedScale: 1.35 },
  { name: 'Wind Challenge', description: 'Lean into steady crosswinds while climbing staggered towers and dodging drones.', difficulty: 'normal-hard', gravity: -24, windForceX: 2.2, instabilityFactor: 1.28, segments: 18, baseWidth: 1.9, turnPattern: [-45, 60, 45, -70, 55, 0], elevPattern: [0.5, 0.6, -0.4, 0.8, -0.3, 0.5], hazards: ['spinning_hammer', 'pendulum', 'vertical_bar'], creatures: ['flying_drone', 'guardian_bot'], platformMix: ['beam', 'moving', 'floating'], speedScale: 1.38 },
  { name: 'Rotating Islands', description: 'Transfer across spinning circular island chains turning in opposing directions.', difficulty: 'normal-hard', gravity: -24, windForceX: 1.1, instabilityFactor: 1.32, segments: 18, baseWidth: 2.0, turnPattern: [50, -60, 65, -50, 45, -45], elevPattern: [0.3, 0.4, 0.5, -0.4, 0.6, 0.3], hazards: ['double_rods', 'spinning_rod'], creatures: ['flying_drone', 'mech_spider'], platformMix: ['rotating', 'floating', 'beam'], speedScale: 1.42 },
  { name: 'Sky Temple', description: 'Climb the sky citadel using spring launches, elevated beams, and multi-drone airspace.', difficulty: 'normal-hard', gravity: -24, windForceX: -1.5, instabilityFactor: 1.36, segments: 19, baseWidth: 1.75, turnPattern: [45, 45, -75, 60, 45, -60], elevPattern: [0.8, 1.2, -0.5, 0.7, 0.6, 0.4], hazards: ['double_rods', 'spinning_hammer', 'pendulum'], creatures: ['flying_drone', 'guardian_bot'], platformMix: ['spring', 'floating', 'beam', 'tilting'], speedScale: 1.46 },

  // WORLD 4: Lava Fortress (16-20) — 19-20 sections
  { name: 'Molten Walk', description: 'Wind around obsidian chasms while avoiding rolling rock beasts and hammers.', difficulty: 'hard', gravity: -24, windForceX: 0, instabilityFactor: 1.36, segments: 19, baseWidth: 1.65, turnPattern: [60, -70, 55, 45, -75, 50], elevPattern: [0.3, -0.3, 0.6, 0.4, -0.3, 0.5], hazards: ['spinning_hammer', 'pendulum'], creatures: ['rock_beast', 'mech_spider'], platformMix: ['beam', 'tilting', 'stable'], speedScale: 1.45 },
  { name: 'Rocking Bridge', description: 'Master zigzagging rocking bridges lined with double spinning rods and rock beasts.', difficulty: 'hard', gravity: -24, windForceX: 0, instabilityFactor: 1.4, segments: 19, baseWidth: 1.65, turnPattern: [50, 50, -80, 60, -50, 40], elevPattern: [0.2, 0.6, -0.4, 0.5, 0.3, 0.2], hazards: ['double_rods', 'spinning_hammer', 'moving_wall'], creatures: ['rock_beast'], platformMix: ['swinging', 'tilting', 'beam'], speedScale: 1.5 },
  { name: 'Fire Platforms', description: 'Sprint across angular collapsing magma slabs and dodge fiery laser gates.', difficulty: 'hard', gravity: -24, windForceX: 0, instabilityFactor: 1.4, segments: 20, baseWidth: 2.0, turnPattern: [-55, 65, -60, 75, -55, 45], elevPattern: [0.3, 0.5, -0.2, 0.6, 0.3, 0.2], hazards: ['laser_gate', 'pendulum', 'spinning_rod'], creatures: ['rock_beast', 'jumping_blob'], platformMix: ['collapsing', 'moving', 'beam'], speedScale: 1.52 },
  { name: 'Magma Towers', description: 'Scale spiral basalt towers connected by vertical lifts and narrow spans.', difficulty: 'hard', gravity: -24, windForceX: 1.3, instabilityFactor: 1.42, segments: 20, baseWidth: 1.85, turnPattern: [45, 55, 55, -75, 50, 45], elevPattern: [0.7, 0.8, 0.7, -0.5, 0.8, 0.4], hazards: ['double_rods', 'spinning_hammer', 'vertical_bar'], creatures: ['rock_beast', 'guardian_bot'], platformMix: ['moving', 'rotating', 'beam', 'collapsing'], speedScale: 1.56 },
  { name: 'Inferno Trial', description: 'Survive volcanic U-turns combining pendulums, collapsing basalt, and rock beasts.', difficulty: 'hard', gravity: -24, windForceX: -1.4, instabilityFactor: 1.46, segments: 21, baseWidth: 1.65, turnPattern: [65, 65, -80, 55, -65, 55], elevPattern: [0.5, 0.9, -0.5, 0.8, -0.3, 0.5], hazards: ['double_rods', 'pendulum', 'spinning_hammer', 'laser_gate'], creatures: ['rock_beast', 'flying_drone'], platformMix: ['beam', 'collapsing', 'swinging', 'spring'], speedScale: 1.6 },

  // WORLD 5: Frozen Laboratory (21-25) — 21-22 sections
  { name: 'Ice Entry', description: 'Control momentum on curved low-friction cryo corridors guarded by guardian bots.', difficulty: 'very-hard', gravity: -24, windForceX: 0, instabilityFactor: 1.42, segments: 21, baseWidth: 2.2, turnPattern: [45, -60, 55, -50, 65, -45], elevPattern: [0, 0.4, -0.3, 0.5, 0.2, 0.3], hazards: ['laser_gate', 'spinning_rod'], creatures: ['guardian_bot', 'jumping_blob'], platformMix: ['ice', 'beam', 'moving'], speedScale: 1.55, iceFriction: 0.17 },
  { name: 'Frozen Beam', description: 'Thread serpentine ice beams while timing past oscillating walls and double rods.', difficulty: 'very-hard', gravity: -24, windForceX: 0, instabilityFactor: 1.46, segments: 21, baseWidth: 1.5, turnPattern: [55, -75, 65, -65, 55, -45], elevPattern: [0.3, 0.5, -0.4, 0.4, 0.3, 0.2], hazards: ['double_rods', 'moving_wall', 'pendulum'], creatures: ['guardian_bot'], platformMix: ['ice', 'beam', 'tilting'], speedScale: 1.6, iceFriction: 0.16 },
  { name: 'Crystal Rotation', description: 'Leap between spinning cryo discs on a winding elevated lab circuit.', difficulty: 'very-hard', gravity: -24, windForceX: 0.8, instabilityFactor: 1.5, segments: 22, baseWidth: 2.0, turnPattern: [-50, 70, -55, 60, -70, 50], elevPattern: [0.4, 0.6, -0.3, 0.5, 0.4, 0.2], hazards: ['double_rods', 'spinning_hammer', 'laser_gate'], creatures: ['guardian_bot', 'flying_drone'], platformMix: ['rotating', 'ice', 'moving'], speedScale: 1.64, iceFriction: 0.18 },
  { name: 'Ice Collapse', description: 'Race through shattering frozen paths and 90-degree turns before blocks drop.', difficulty: 'very-hard', gravity: -24, windForceX: 1.2, instabilityFactor: 1.52, segments: 22, baseWidth: 1.75, turnPattern: [75, -75, 60, 60, -80, 55], elevPattern: [0.3, 0.5, -0.2, 0.6, -0.3, 0.4], hazards: ['spinning_hammer', 'laser_gate', 'double_rods'], creatures: ['guardian_bot', 'mech_spider'], platformMix: ['collapsing', 'ice', 'beam'], speedScale: 1.68, iceFriction: 0.17 },
  { name: 'Frozen Protocol', description: 'Master slippery S-curves, cryo guardians, collapsing ice, and pendulum hammers.', difficulty: 'very-hard', gravity: -24, windForceX: -1.6, instabilityFactor: 1.56, segments: 23, baseWidth: 1.65, turnPattern: [60, -80, 75, -60, 70, -55], elevPattern: [0.5, 0.6, -0.4, 0.7, 0.3, 0.4], hazards: ['double_rods', 'pendulum', 'spinning_hammer', 'laser_gate'], creatures: ['guardian_bot', 'flying_drone'], platformMix: ['ice', 'collapsing', 'swinging', 'tilting'], speedScale: 1.72, iceFriction: 0.16 },

  // WORLD 6: Gravity Dimension (26-30) — 23-24 sections
  { name: 'Gravity Gate', description: 'Arc across multi-level altered-gravity platforms spiralling around dimensional spires.', difficulty: 'extreme', gravity: -16.5, windForceX: 0, instabilityFactor: 1.48, segments: 23, baseWidth: 1.9, turnPattern: [50, 50, -70, 55, 55, -60], elevPattern: [0.8, 0.7, -0.4, 0.9, 0.5, 0.4], hazards: ['double_rods', 'pendulum', 'laser_gate'], creatures: ['flying_drone', 'guardian_bot'], platformMix: ['floating', 'beam', 'rotating'], speedScale: 1.7, },
  { name: 'Zero-G Platforms', description: 'Navigate long floaty Zero-G jumps across staggered floating rings and spring boosts.', difficulty: 'extreme', gravity: -14.2, windForceX: 1.2, instabilityFactor: 1.52, segments: 23, baseWidth: 1.9, turnPattern: [-55, 75, -60, 70, -65, 50], elevPattern: [0.7, 1.1, -0.5, 1.0, -0.3, 0.6], hazards: ['double_rods', 'spinning_hammer', 'laser_gate'], creatures: ['flying_drone', 'jumping_blob'], platformMix: ['floating', 'spring', 'moving', 'beam'], speedScale: 1.74 },
  { name: 'Orbital Balance', description: 'Ride fast-spinning orbital plates around sharp turns guarded by drones and spiders.', difficulty: 'extreme', gravity: -17.0, windForceX: -1.5, instabilityFactor: 1.56, segments: 24, baseWidth: 1.85, turnPattern: [65, 65, -80, 65, -70, 55], elevPattern: [0.5, 0.6, -0.4, 0.7, 0.4, 0.3], hazards: ['double_rods', 'pendulum', 'spinning_hammer'], creatures: ['flying_drone', 'mech_spider', 'guardian_bot'], platformMix: ['rotating', 'swinging', 'floating', 'tilting'], speedScale: 1.78 },
  { name: 'Final Calibration', description: 'Conquer slippery void beams, collapsing gates, and every rotating hazard at speed.', difficulty: 'extreme', gravity: -18.5, windForceX: 1.7, instabilityFactor: 1.6, segments: 24, baseWidth: 1.6, turnPattern: [70, -85, 75, -70, 80, -60], elevPattern: [0.6, 0.8, -0.5, 0.7, 0.5, 0.4], hazards: ['double_rods', 'spinning_hammer', 'pendulum', 'laser_gate'], creatures: ['guardian_bot', 'rock_beast', 'flying_drone'], platformMix: ['beam', 'ice', 'collapsing', 'tilting'], speedScale: 1.82, iceFriction: 0.17 },
  { name: 'Ultimate Balance', description: 'The ultimate 24-stage multi-directional obstacle odyssey uniting every mechanic.', difficulty: 'extreme', gravity: -17.5, windForceX: 1.8, instabilityFactor: 1.64, segments: 25, baseWidth: 1.65, turnPattern: [60, -80, 75, 55, -85, 65], elevPattern: [0.6, 1.0, -0.5, 0.9, 0.5, 0.6], hazards: ['double_rods', 'spinning_hammer', 'pendulum', 'laser_gate'], creatures: ['guardian_bot', 'flying_drone', 'mech_spider', 'rock_beast'], platformMix: ['beam', 'rotating', 'swinging', 'collapsing', 'spring', 'ice'], speedScale: 1.86, iceFriction: 0.18 },
];

const SECTION_LABELS = [
  'Approach Deck',
  'Turning Overpass',
  'Hazard Crossing',
  'Patrol Span',
  'Elevated Ascent',
  'Dynamic Bridge',
  'Spiral Corridor',
  'Gauntlet Run',
  'Summit Span',
];

function hintForHazardOrPlatform(kind: PlatformKind, hazard?: HazardKind, creature?: CreatureKind): string | undefined {
  if (hazard === 'spinning_rod' || hazard === 'double_rods') return 'WAIT FOR THE ROD!';
  if (hazard === 'spinning_hammer') return 'DODGE THE ROTATING HAMMER!';
  if (hazard === 'pendulum') return 'TIME THE PENDULUM SWING!';
  if (hazard === 'laser_gate' || hazard === 'moving_wall') return 'WATCH THE MOVING BARRIER!';
  if (creature === 'mech_spider') return 'WATCH THE SPIDER!';
  if (creature === 'flying_drone') return 'EVADE THE PATROL DRONE!';
  if (creature === 'rock_beast') return 'DODGE THE ROLLING BEAST!';
  if (creature === 'guardian_bot') return 'SLIP PAST THE GUARDIAN!';
  if (kind === 'moving') return 'CROSS THE MOVING BRIDGE!';
  if (kind === 'collapsing') return 'KEEP MOVING — UNSTABLE DECK!';
  if (kind === 'spring') return 'TIME YOUR JUMP!';
  if (kind === 'ice') return 'LOW FRICTION — STEER GENTLY!';
  return undefined;
}

function buildSeededLevel(seed: LevelSeed, idx: number): BalanceLevelDefinition {
  const id = idx + 1;
  const worldIdx = Math.floor(idx / 5);
  const world = BALANCE_WORLDS[worldIdx];
  const orderInWorld = (idx % 5) + 1;

  const cb = new CourseBuilder(id);
  const cpStep1 = Math.max(3, Math.floor(seed.segments * 0.3));
  const cpStep2 = Math.max(cpStep1 + 3, Math.floor(seed.segments * 0.62));
  const cpStep3 = Math.max(cpStep2 + 2, seed.segments - 3);
  let hazardCounter = 0;
  let creatureCounter = 0;

  for (let s = 0; s < seed.segments; s++) {
    const isCheckpoint = s === cpStep1 || s === cpStep2 || s === cpStep3;
    const turnDeg = isCheckpoint ? 0 : seed.turnPattern[s % seed.turnPattern.length];
    const dy = isCheckpoint ? 0 : seed.elevPattern[s % seed.elevPattern.length];
    const secName = isCheckpoint
      ? `Checkpoint ${s === cpStep1 ? 1 : s === cpStep2 ? 2 : 3}`
      : SECTION_LABELS[Math.floor((s / seed.segments) * SECTION_LABELS.length)];

    if (isCheckpoint) {
      cb.addSegment(
        {
          kind: 'stable',
          width: 4.8,
          length: 4.8,
          gap: 1.0,
          dy: 0,
          turnDeg: 0,
          sectionName: secName,
          hintText: 'Checkpoint Saved!',
          isCheckpoint: true,
        },
        s + 1
      );
      continue;
    }

    const pKind = seed.platformMix[s % seed.platformMix.length];
    const useHazard = s % 2 === 1;
    const useCreature = s % 3 === 2 && !useHazard;
    const hazard = useHazard ? seed.hazards[hazardCounter++ % seed.hazards.length] : undefined;
    const creature = useCreature ? seed.creatures[creatureCounter++ % seed.creatures.length] : undefined;

    const width =
      pKind === 'rotating'
        ? Math.max(3.6, seed.baseWidth + 1.4)
        : pKind === 'beam'
          ? Math.max(1.08, seed.baseWidth - 0.55)
          : pKind === 'spring'
            ? 2.8
            : Math.max(1.7, seed.baseWidth);

    const length =
      pKind === 'rotating'
        ? width
        : pKind === 'spring'
          ? 2.8
          : pKind === 'collapsing'
            ? 3.8
            : pKind === 'moving'
              ? 4.6
              : 6.2 + (s % 3) * 1.1;

    const prevSeg = cb.platforms[cb.platforms.length - 1];
    const prevWasSpring = prevSeg?.kind === 'spring';
    const gap = prevWasSpring
      ? 2.6
      : pKind === 'floating' || pKind === 'moving'
        ? 1.45
        : s % 4 === 0
          ? 1.5
          : 0.9;

    const springImpulse = seed.gravity > -19 ? 12.6 : 15.0;

    cb.addSegment(
      {
        kind: pKind,
        width,
        length,
        gap,
        dy: prevWasSpring ? 1.5 : dy,
        turnDeg,
        sectionName: secName,
        hintText: hintForHazardOrPlatform(pKind, hazard, creature),
        slopePitchDeg: pKind === 'stable' && s % 4 === 1 ? 8 : undefined,
        rotateSpeed: pKind === 'rotating' ? (s % 2 === 0 ? 0.65 : -0.7) * seed.speedScale : undefined,
        tiltAmpDeg: pKind === 'tilting' ? 10 + worldIdx : undefined,
        tiltSpeed: pKind === 'tilting' ? 1.4 * seed.speedScale : undefined,
        swingAmpDeg: pKind === 'swinging' ? 12 + worldIdx : undefined,
        swingSpeed: pKind === 'swinging' ? 1.65 * seed.speedScale : undefined,
        moveSideX: pKind === 'moving' ? (s % 2 === 0 ? 2.2 : -2.2) : undefined,
        moveSpeed: pKind === 'moving' ? 1.15 * seed.speedScale : undefined,
        collapseDelaySec: pKind === 'collapsing' ? Math.max(0.82, 1.35 - worldIdx * 0.08) : undefined,
        springImpulse: pKind === 'spring' ? springImpulse : undefined,
        friction: pKind === 'ice' ? seed.iceFriction ?? 0.17 : 0.85,
        hazard,
        hazardSpeed: 1.45 * seed.speedScale,
        creature,
        creatureSpeed: 1.05 * seed.speedScale,
      },
      s + 1
    );
  }

  const fallLimitY = cb.addFinish();

  return {
    id,
    worldId: world.id,
    worldSlug: world.slug,
    orderInWorld,
    name: seed.name,
    description: seed.description,
    difficulty: seed.difficulty,
    gravity: seed.gravity,
    windForceX: seed.windForceX,
    instabilityFactor: seed.instabilityFactor,
    parTimeSec: 120 + worldIdx * 65 + orderInWorld * 14,
    spawn: { x: 0, y: 0.48, z: 0 },
    fallLimitY,
    platforms: cb.platforms,
    obstacles: cb.obstacles,
    creatures: cb.creatures,
    crystals: cb.crystals,
    rewards: {
      xp: 110 + id * 22,
      coins: 30 + id * 6,
    },
  };
}

export const BALANCE_LEVELS: BalanceLevelDefinition[] = SEEDS.map((seed, idx) =>
  buildSeededLevel(seed, idx)
);

export function getBalanceLevelsByWorld(worldId: number): BalanceLevelDefinition[] {
  return BALANCE_LEVELS.filter((l) => l.worldId === worldId);
}
