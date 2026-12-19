import type {
  CarModelId,
  CarModelSpec,
  CarSkin,
  EnvironmentThemeId,
  RaceLevel,
  SplineProjection,
  SplineSample,
  TrackSurfaceType,
  TrackWaypoint,
  UpgradeState,
  VehicleStats,
} from '../types.js';

export interface EnvironmentTheme {
  id: EnvironmentThemeId;
  name: string;
  clearColor: [number, number, number];
  fogColor: [number, number, number];
  fogDensity: number;
  sunDirection: [number, number, number];
  sunColor: [number, number, number];
  sunIntensity: number;
  hemiIntensity: number;
  groundColor: [number, number, number];
  curbPrimary: [number, number, number];
  curbSecondary: [number, number, number];
  useHeadlights: boolean;
}

export const ENVIRONMENT_THEMES: Record<EnvironmentThemeId, EnvironmentTheme> = {
  daylight: {
    id: 'daylight',
    name: 'Daylight Racing Track',
    clearColor: [0.16, 0.25, 0.38],
    fogColor: [0.18, 0.27, 0.4],
    fogDensity: 0.00075,
    sunDirection: [-0.45, -1, -0.35],
    sunColor: [1.0, 0.99, 0.96],
    sunIntensity: 1.6,
    hemiIntensity: 0.95,
    groundColor: [0.09, 0.14, 0.11],
    curbPrimary: [0.05, 0.56, 0.88],
    curbSecondary: [0.92, 0.95, 0.98],
    useHeadlights: false,
  },
  sunset: {
    id: 'sunset',
    name: 'Sunset Speedway',
    clearColor: [0.16, 0.12, 0.22],
    fogColor: [0.22, 0.15, 0.24],
    fogDensity: 0.00085,
    sunDirection: [-0.75, -0.45, -0.45],
    sunColor: [1.0, 0.78, 0.56],
    sunIntensity: 1.45,
    hemiIntensity: 0.78,
    groundColor: [0.1, 0.09, 0.14],
    curbPrimary: [0.12, 0.65, 0.96],
    curbSecondary: [0.92, 0.94, 0.98],
    useHeadlights: true,
  },
  night: {
    id: 'night',
    name: 'Illuminated Night Circuit',
    clearColor: [0.025, 0.038, 0.07],
    fogColor: [0.03, 0.05, 0.085],
    fogDensity: 0.00125,
    sunDirection: [-0.35, -1, -0.25],
    sunColor: [0.68, 0.85, 1.0],
    sunIntensity: 0.95,
    hemiIntensity: 0.52,
    groundColor: [0.035, 0.05, 0.08],
    curbPrimary: [0.08, 0.72, 0.98],
    curbSecondary: [0.85, 0.92, 0.98],
    useHeadlights: true,
  },
  mountain: {
    id: 'mountain',
    name: 'Alpine Pro Circuit',
    clearColor: [0.1, 0.18, 0.28],
    fogColor: [0.13, 0.21, 0.31],
    fogDensity: 0.0008,
    sunDirection: [-0.5, -0.9, 0.4],
    sunColor: [0.94, 0.98, 1.0],
    sunIntensity: 1.5,
    hemiIntensity: 0.88,
    groundColor: [0.07, 0.12, 0.13],
    curbPrimary: [0.02, 0.52, 0.8],
    curbSecondary: [0.92, 0.95, 0.98],
    useHeadlights: false,
  },
};

export const CAR_MODELS: CarModelSpec[] = [
  {
    id: 'street-racer',
    name: 'Street Racer',
    tagline: 'Balanced sports coupe with agile chassis tuning and predictable cornering.',
    unlockXp: 0,
    speedBonus: 0,
    accelBonus: 0,
    handlingBonus: 0.1,
    brakingBonus: 0,
  },
  {
    id: 'supercar',
    name: 'Apex Supercar',
    tagline: 'Low-slung mid-engine hypercar built for top-end straightaways and crisp downforce.',
    unlockXp: 250,
    speedBonus: 3.0,
    accelBonus: 2.2,
    handlingBonus: 0.18,
    brakingBonus: 2.5,
  },
  {
    id: 'track-racer',
    name: 'GT Track Racer',
    tagline: 'Widebody endurance racer with rear swan-neck wing, extreme lateral grip, and carbon brakes.',
    unlockXp: 550,
    speedBonus: 4.5,
    accelBonus: 3.5,
    handlingBonus: 0.32,
    brakingBonus: 5.0,
  },
];

export const CAR_SKINS: CarSkin[] = [
  {
    id: 'electric-cyan',
    name: 'Apex Electric Blue',
    bodyHex: '#0284C7',
    accentHex: '#38BDF8',
    roughness: 0.2,
    metalness: 0.72,
    unlockXp: 0,
  },
  {
    id: 'glacier-silver',
    name: 'Glacier Metallic',
    bodyHex: '#E2E8F0',
    accentHex: '#0284C7',
    roughness: 0.18,
    metalness: 0.78,
    unlockXp: 150,
  },
  {
    id: 'obsidian-carbon',
    name: 'Obsidian Carbon',
    bodyHex: '#1E293B',
    accentHex: '#38BDF8',
    roughness: 0.26,
    metalness: 0.65,
    unlockXp: 350,
  },
  {
    id: 'cobalt-pro',
    name: 'Deep Cobalt GT',
    bodyHex: '#0369A1',
    accentHex: '#BAE6FD',
    roughness: 0.16,
    metalness: 0.82,
    unlockXp: 650,
  },
];

function scaleCircuitWaypoints(
  pts: TrackWaypoint[],
  scaleXZ: number,
  scaleY = 1
): TrackWaypoint[] {
  return pts.map((p) => ({
    x: Math.round(p.x * scaleXZ * 10) / 10,
    y: Math.round(p.y * scaleY * 10) / 10,
    z: Math.round(p.z * scaleXZ * 10) / 10,
  }));
}

// Grand Prix scale circuits engineered for 4-5+ minute races AND collinear straight start grids (tx = 0, tz = 1 at spawn)
export const RACE_LEVELS: RaceLevel[] = [
  {
    id: 'level-1-rookie',
    order: 1,
    name: 'Rookie Circuit',
    subtitle: 'Full 4-lap daylight Grand Prix circuit with wide lanes, sweeping bends, and gentle chicanes.',
    trackId: 'rookie-gp-circuit',
    environment: 'daylight',
    difficulty: 'easy',
    laps: 4,
    roadWidth: 21,
    targetTimeMs: 280000, // 4m 40s
    proTimeMs: 245000, // 4m 05s
    requiredPosition: 3,
    opponentCount: 3,
    waypoints: scaleCircuitWaypoints(
      [
        { x: 0, y: 0, z: 0 },
        { x: 0, y: 0, z: 62 },
        { x: 0, y: 0, z: 124 },
        { x: 64, y: 1.0, z: 205 },
        { x: 165, y: 2.0, z: 185 },
        { x: 215, y: 1.2, z: 85 },
        { x: 175, y: 0.4, z: -30 },
        { x: 105, y: 0, z: -135 },
        { x: 0, y: 0, z: -125 },
      ],
      2.15,
      1.3
    ),
    obstacles: [
      { id: 'r1-bar-1', kind: 'barrier', sampleIndex: 56, lateralOffset: -6.4, radius: 1.7, warningAheadSamples: 8 },
      { id: 'r1-bar-2', kind: 'barrier', sampleIndex: 102, lateralOffset: 6.4, radius: 1.7, warningAheadSamples: 8 },
    ],
    objectives: [
      { type: 'position', label: 'Finish 3rd or better (4 Laps)', targetValue: 3 },
      { type: 'time', label: 'Beat target time (4:40)', targetValue: 280000 },
      { type: 'time', label: 'Pro Gold time (4:05)', targetValue: 245000 },
    ],
    rewards: {
      xp: 260,
      unlocksCarId: 'supercar',
      unlocksSkinId: 'glacier-silver',
      achievementId: 'first-checkered-flag',
    },
  },
  {
    id: 'level-2-speed',
    order: 2,
    name: 'Speed Challenge',
    subtitle: 'Long high-velocity sunset circuit featuring flat-out straights, barriers, and roving track bots.',
    trackId: 'sunset-speedway-gp',
    environment: 'sunset',
    difficulty: 'normal',
    laps: 4,
    roadWidth: 19,
    targetTimeMs: 295000, // 4m 55s
    proTimeMs: 258000, // 4m 18s
    requiredPosition: 2,
    opponentCount: 4,
    waypoints: scaleCircuitWaypoints(
      [
        { x: 0, y: 0, z: 0 },
        { x: 0, y: 0, z: 70 },
        { x: 0, y: 0, z: 142 },
        { x: 56, y: 2.0, z: 225 },
        { x: 155, y: 3.0, z: 210 },
        { x: 195, y: 1.5, z: 112 },
        { x: 138, y: 0.5, z: 25 },
        { x: 195, y: 1.0, z: -78 },
        { x: 118, y: 0, z: -170 },
        { x: 0, y: 0, z: -135 },
      ],
      2.15,
      1.4
    ),
    obstacles: [
      { id: 's2-bar-1', kind: 'barrier', sampleIndex: 38, lateralOffset: -5.4, radius: 1.75, warningAheadSamples: 9 },
      { id: 's2-mov-1', kind: 'moving_barrier', sampleIndex: 72, lateralOffset: 0, radius: 1.55, patrolAmplitude: 5.2, patrolSpeed: 1.35, phaseOffset: 0, warningAheadSamples: 10 },
      { id: 's2-rock-1', kind: 'rock', sampleIndex: 108, lateralOffset: 5.2, radius: 2.05, warningAheadSamples: 9 },
      { id: 's2-bot-1', kind: 'bot', sampleIndex: 132, lateralOffset: 0, radius: 1.45, patrolAmplitude: 5.0, patrolSpeed: 1.65, phaseOffset: 1.4, warningAheadSamples: 10 },
    ],
    objectives: [
      { type: 'position', label: 'Finish 2nd or better (4 Laps)', targetValue: 2 },
      { type: 'time', label: 'Beat target time (4:55)', targetValue: 295000 },
      { type: 'time', label: 'Pro Gold time (4:18)', targetValue: 258000 },
    ],
    rewards: {
      xp: 340,
      unlocksCarId: 'track-racer',
      unlocksEnvironment: 'sunset',
      unlocksSkinId: 'obsidian-carbon',
      achievementId: 'speed-demon',
    },
    unlockRequirement: 'level-1-rookie',
  },
  {
    id: 'level-3-drift',
    order: 3,
    name: 'Drift Arena',
    subtitle: '5-lap technical circuit with low-grip drift zones, hairpin apexes, and patrolling track drones.',
    trackId: 'drift-arena-circuit',
    environment: 'daylight',
    difficulty: 'normal',
    laps: 5,
    roadWidth: 19,
    targetTimeMs: 300000, // 5m 00s
    proTimeMs: 265000, // 4m 25s
    requiredDriftScore: 4500,
    opponentCount: 3,
    waypoints: scaleCircuitWaypoints(
      [
        { x: 0, y: 0, z: 0 },
        { x: 0, y: 0, z: 54 },
        { x: 0, y: 0, z: 108 },
        { x: 78, y: 0.6, z: 155 },
        { x: 152, y: 1.2, z: 92 },
        { x: 92, y: 0.4, z: 18 },
        { x: 158, y: 0.8, z: -64 },
        { x: 96, y: 0, z: -152 },
        { x: 0, y: 0, z: -120 },
      ],
      1.95,
      1.2
    ),
    driftZones: [
      { startSampleFrac: 0.24, endSampleFrac: 0.42, gripMultiplier: 0.68 },
      { startSampleFrac: 0.62, endSampleFrac: 0.8, gripMultiplier: 0.68 },
    ],
    obstacles: [
      { id: 'd3-bar-1', kind: 'barrier', sampleIndex: 28, lateralOffset: 5.4, radius: 1.7, warningAheadSamples: 8 },
      { id: 'd3-bot-1', kind: 'bot', sampleIndex: 66, lateralOffset: 0, radius: 1.45, patrolAmplitude: 5.2, patrolSpeed: 1.75, phaseOffset: 0.6, warningAheadSamples: 10 },
      { id: 'd3-rock-1', kind: 'rock', sampleIndex: 118, lateralOffset: -5.2, radius: 2.0, warningAheadSamples: 9 },
    ],
    objectives: [
      { type: 'drift', label: 'Score 4,500 Drift Pts (5 Laps)', targetValue: 4500 },
      { type: 'time', label: 'Beat target time (5:00)', targetValue: 300000 },
      { type: 'drift', label: 'Pro 7,500 Drift Pts', targetValue: 7500 },
    ],
    rewards: {
      xp: 420,
      achievementId: 'drift-master',
    },
    unlockRequirement: 'level-2-speed',
  },
  {
    id: 'level-4-night',
    order: 4,
    name: 'Night Rush',
    subtitle: '5-lap floodlit night stadium race with illuminated barricades, boulders, and hard-charging rivals.',
    trackId: 'night-rush-arena',
    environment: 'night',
    difficulty: 'hard',
    laps: 5,
    roadWidth: 17.5,
    targetTimeMs: 315000, // 5m 15s
    proTimeMs: 275000, // 4m 35s
    maxCollisions: 10,
    requiredPosition: 2,
    opponentCount: 4,
    waypoints: scaleCircuitWaypoints(
      [
        { x: 0, y: 0, z: 0 },
        { x: 0, y: 0, z: 60 },
        { x: 0, y: 0, z: 120 },
        { x: 60, y: 0.8, z: 185 },
        { x: 150, y: 1.5, z: 154 },
        { x: 170, y: 0.6, z: 58 },
        { x: 108, y: 0, z: -18 },
        { x: 156, y: 0.6, z: -108 },
        { x: 82, y: 0, z: -176 },
        { x: 0, y: 0, z: -135 },
      ],
      1.9,
      1.2
    ),
    obstacles: [
      { id: 'n4-bar-1', kind: 'barrier', sampleIndex: 32, lateralOffset: 4.5, radius: 1.75, warningAheadSamples: 9 },
      { id: 'n4-mov-1', kind: 'moving_barrier', sampleIndex: 64, lateralOffset: 0, radius: 1.55, patrolAmplitude: 4.6, patrolSpeed: 1.9, phaseOffset: 0.4, warningAheadSamples: 10 },
      { id: 'n4-rock-1', kind: 'rock', sampleIndex: 96, lateralOffset: -4.4, radius: 2.05, warningAheadSamples: 9 },
      { id: 'n4-bot-1', kind: 'bot', sampleIndex: 122, lateralOffset: 0, radius: 1.45, patrolAmplitude: 4.8, patrolSpeed: 2.05, phaseOffset: 2.1, warningAheadSamples: 10 },
      { id: 'n4-bar-2', kind: 'barrier', sampleIndex: 144, lateralOffset: 4.3, radius: 1.7, warningAheadSamples: 9 },
    ],
    objectives: [
      { type: 'clean', label: 'Max 10 impacts & Finish Top 2', targetValue: 10 },
      { type: 'time', label: 'Beat target time (5:15)', targetValue: 315000 },
      { type: 'time', label: 'Pro Gold time (4:35)', targetValue: 275000 },
    ],
    rewards: {
      xp: 480,
      unlocksEnvironment: 'night',
      unlocksSkinId: 'cobalt-pro',
      achievementId: 'night-owl',
    },
    unlockRequirement: 'level-3-drift',
  },
  {
    id: 'level-5-pro',
    order: 5,
    name: 'Survival Circuit',
    subtitle: 'Flagship 5-lap Alpine Grand Prix featuring narrow mountain lanes, boulders, crossing bots, and elite AI.',
    trackId: 'pro-alpine-gp',
    environment: 'mountain',
    difficulty: 'hard',
    laps: 5,
    roadWidth: 16.5,
    targetTimeMs: 330000, // 5m 30s
    proTimeMs: 288000, // 4m 48s
    requiredPosition: 1,
    opponentCount: 5,
    waypoints: scaleCircuitWaypoints(
      [
        { x: 0, y: 0, z: 0 },
        { x: 0, y: 0.5, z: 64 },
        { x: 0, y: 1.2, z: 128 },
        { x: 66, y: 4.8, z: 196 },
        { x: 164, y: 6.8, z: 164 },
        { x: 188, y: 4.2, z: 72 },
        { x: 120, y: 2.5, z: 4 },
        { x: 170, y: 3.4, z: -88 },
        { x: 110, y: 1.8, z: -176 },
        { x: 0, y: 0, z: -140 },
      ],
      1.95,
      1.35
    ),
    driftZones: [
      { startSampleFrac: 0.48, endSampleFrac: 0.64, gripMultiplier: 0.72 },
    ],
    obstacles: [
      { id: 'p5-rock-1', kind: 'rock', sampleIndex: 28, lateralOffset: -4.2, radius: 2.15, warningAheadSamples: 10 },
      { id: 'p5-bot-1', kind: 'bot', sampleIndex: 56, lateralOffset: 0, radius: 1.5, patrolAmplitude: 4.4, patrolSpeed: 2.15, phaseOffset: 0, warningAheadSamples: 10 },
      { id: 'p5-bar-1', kind: 'barrier', sampleIndex: 82, lateralOffset: 4.2, radius: 1.75, warningAheadSamples: 9 },
      { id: 'p5-mov-1', kind: 'moving_barrier', sampleIndex: 108, lateralOffset: 0, radius: 1.6, patrolAmplitude: 4.4, patrolSpeed: 2.25, phaseOffset: 1.5, warningAheadSamples: 10 },
      { id: 'p5-rock-2', kind: 'rock', sampleIndex: 132, lateralOffset: -4.0, radius: 2.1, warningAheadSamples: 10 },
      { id: 'p5-bot-2', kind: 'bot', sampleIndex: 148, lateralOffset: 0, radius: 1.45, patrolAmplitude: 4.3, patrolSpeed: 2.1, phaseOffset: 3.1, warningAheadSamples: 10 },
    ],
    objectives: [
      { type: 'position', label: 'Win 1st Place (5 Laps)', targetValue: 1 },
      { type: 'time', label: 'Beat target time (5:30)', targetValue: 330000 },
      { type: 'time', label: 'Pro Gold time (4:48)', targetValue: 288000 },
    ],
    rewards: {
      xp: 650,
      unlocksEnvironment: 'mountain',
      achievementId: 'apex-champion',
    },
    unlockRequirement: 'level-4-night',
  },
];

export function resolveTrackSurface(
  level: RaceLevel,
  segmentIndex: number,
  totalSamples: number,
  lateralOffset: number
): { surface: TrackSurfaceType; gripMultiplier: number; dragRate: number } {
  const halfRoad = level.roadWidth * 0.5;
  const absLat = Math.abs(lateralOffset);
  if (absLat > halfRoad + 0.55) {
    return { surface: 'offtrack', gripMultiplier: 0.56, dragRate: 1.35 };
  }
  if (absLat > halfRoad - 0.15) {
    return { surface: 'curb', gripMultiplier: 0.88, dragRate: 0.25 };
  }
  if (level.driftZones && totalSamples > 0) {
    const frac = segmentIndex / totalSamples;
    for (const dz of level.driftZones) {
      if (frac >= dz.startSampleFrac && frac <= dz.endSampleFrac) {
        return { surface: 'drift_pad', gripMultiplier: dz.gripMultiplier, dragRate: 0.08 };
      }
    }
  }
  return { surface: 'asphalt', gripMultiplier: 1.0, dragRate: 0 };
}

export function computeVehicleStats(
  upgrades: UpgradeState,
  carModelId: CarModelId = 'street-racer'
): VehicleStats {
  const model = CAR_MODELS.find((m) => m.id === carModelId) ?? CAR_MODELS[0];
  return {
    maxForwardSpeed: 48 + upgrades.engine * 3.5 + model.speedBonus,
    maxReverseSpeed: -16,
    acceleration: 29 + upgrades.engine * 3.2 + model.accelBonus,
    brakingForce: 42 + upgrades.brakes * 4.5 + model.brakingBonus,
    handlingSensitivity: 2.15 + upgrades.handling * 0.14 + model.handlingBonus,
    tireGrip: 6.4 + upgrades.handling * 0.65 + model.handlingBonus * 1.5,
    driftControl: 2.8 + upgrades.handling * 0.2 + model.handlingBonus,
  };
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export function buildClosedSplineSamples(
  waypoints: TrackWaypoint[],
  samplesPerSegment = 18
): { samples: SplineSample[]; totalLength: number } {
  const n = waypoints.length;
  const raw: TrackWaypoint[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = waypoints[(i - 1 + n) % n];
    const p1 = waypoints[i];
    const p2 = waypoints[(i + 1) % n];
    const p3 = waypoints[(i + 2) % n];
    for (let s = 0; s < samplesPerSegment; s++) {
      const t = s / samplesPerSegment;
      raw.push({
        x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
        y: catmullRom(p0.y, p1.y, p2.y, p3.y, t),
        z: catmullRom(p0.z, p1.z, p2.z, p3.z, t),
      });
    }
  }

  const samples: SplineSample[] = [];
  let totalLength = 0;
  for (let i = 0; i < raw.length; i++) {
    const curr = raw[i];
    const next = raw[(i + 1) % raw.length];
    const dx = next.x - curr.x;
    const dy = next.y - curr.y;
    const dz = next.z - curr.z;
    const segLen = Math.hypot(dx, dy, dz) || 1;
    samples.push({
      x: curr.x,
      y: curr.y,
      z: curr.z,
      tx: dx / segLen,
      ty: dy / segLen,
      tz: dz / segLen,
      distanceFromStart: totalLength,
    });
    totalLength += segLen;
  }

  return { samples, totalLength };
}

/**
 * Continuous segment-projected query across closed spline samples.
 * Eliminates quantized height/pitch steps responsible for vehicle vibration.
 */
export function projectOntoTrackSpline(
  samples: SplineSample[],
  x: number,
  z: number
): SplineProjection {
  const n = samples.length;
  let bestSeg = 0;
  let bestT = 0;
  let bestDistSq = Infinity;

  for (let i = 0; i < n; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % n];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const apx = x - a.x;
    const apz = z - a.z;
    const abLenSq = abx * abx + abz * abz || 1;
    const t = Math.max(0, Math.min(1, (apx * abx + apz * abz) / abLenSq));
    const px = a.x + abx * t;
    const pz = a.z + abz * t;
    const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestSeg = i;
      bestT = t;
    }
  }

  const a = samples[bestSeg];
  const b = samples[(bestSeg + 1) % n];
  const cx = a.x + (b.x - a.x) * bestT;
  const cy = a.y + (b.y - a.y) * bestT;
  const cz = a.z + (b.z - a.z) * bestT;

  let tx = a.tx + (b.tx - a.tx) * bestT;
  let ty = a.ty + (b.ty - a.ty) * bestT;
  let tz = a.tz + (b.tz - a.tz) * bestT;
  const tLen = Math.hypot(tx, ty, tz) || 1;
  tx /= tLen;
  ty /= tLen;
  tz /= tLen;

  const rx = tz;
  const rz = -tx;
  const lateralOffset = (x - cx) * rx + (z - cz) * rz;

  return {
    segmentIndex: bestSeg,
    t: bestT,
    continuousProgress: bestSeg + bestT,
    x: cx,
    y: cy,
    z: cz,
    tx,
    ty,
    tz,
    lateralOffset,
    distanceToCenter: Math.sqrt(bestDistSq),
  };
}

export function findNearestSplineSample(
  samples: SplineSample[],
  x: number,
  z: number
): { index: number; distance: number; sample: SplineSample; lateralOffset: number } {
  const proj = projectOntoTrackSpline(samples, x, z);
  return {
    index: proj.segmentIndex,
    distance: proj.distanceToCenter,
    sample: {
      x: proj.x,
      y: proj.y,
      z: proj.z,
      tx: proj.tx,
      ty: proj.ty,
      tz: proj.tz,
      distanceFromStart: samples[proj.segmentIndex]?.distanceFromStart ?? 0,
    },
    lateralOffset: proj.lateralOffset,
  };
}
