import type {
  CarSkin,
  EnvironmentThemeId,
  RaceLevel,
  SplineSample,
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
  curbColor: [number, number, number];
  useHeadlights: boolean;
}

export const ENVIRONMENT_THEMES: Record<EnvironmentThemeId, EnvironmentTheme> = {
  daylight: {
    id: 'daylight',
    name: 'Daylight Circuit',
    clearColor: [0.09, 0.14, 0.22],
    fogColor: [0.1, 0.16, 0.25],
    fogDensity: 0.0019,
    sunDirection: [-0.45, -1, -0.35],
    sunColor: [0.96, 0.98, 1.0],
    sunIntensity: 1.45,
    hemiIntensity: 0.85,
    groundColor: [0.09, 0.13, 0.18],
    curbColor: [0.08, 0.56, 0.88],
    useHeadlights: false,
  },
  sunset: {
    id: 'sunset',
    name: 'Sunset Speedway',
    clearColor: [0.12, 0.1, 0.18],
    fogColor: [0.16, 0.12, 0.2],
    fogDensity: 0.0022,
    sunDirection: [-0.75, -0.45, -0.45],
    sunColor: [1.0, 0.78, 0.58],
    sunIntensity: 1.35,
    hemiIntensity: 0.72,
    groundColor: [0.08, 0.08, 0.13],
    curbColor: [0.16, 0.65, 0.95],
    useHeadlights: true,
  },
  night: {
    id: 'night',
    name: 'Night Racing Arena',
    clearColor: [0.025, 0.035, 0.06],
    fogColor: [0.03, 0.045, 0.075],
    fogDensity: 0.0032,
    sunDirection: [-0.35, -1, -0.25],
    sunColor: [0.68, 0.84, 1.0],
    sunIntensity: 0.85,
    hemiIntensity: 0.45,
    groundColor: [0.04, 0.055, 0.085],
    curbColor: [0.12, 0.72, 0.98],
    useHeadlights: true,
  },
  mountain: {
    id: 'mountain',
    name: 'Mountain Racing Track',
    clearColor: [0.06, 0.11, 0.18],
    fogColor: [0.08, 0.13, 0.21],
    fogDensity: 0.0021,
    sunDirection: [-0.5, -0.9, 0.4],
    sunColor: [0.92, 0.96, 1.0],
    sunIntensity: 1.35,
    hemiIntensity: 0.78,
    groundColor: [0.06, 0.11, 0.14],
    curbColor: [0.22, 0.74, 0.97],
    useHeadlights: false,
  },
};

export const CAR_SKINS: CarSkin[] = [
  {
    id: 'electric-cyan',
    name: 'Apex Electric Blue',
    bodyHex: '#0284C7',
    accentHex: '#38BDF8',
    roughness: 0.22,
    metalness: 0.68,
    unlockXp: 0,
  },
  {
    id: 'glacier-silver',
    name: 'Glacier Metallic',
    bodyHex: '#E2E8F0',
    accentHex: '#0284C7',
    roughness: 0.2,
    metalness: 0.72,
    unlockXp: 150,
  },
  {
    id: 'obsidian-carbon',
    name: 'Obsidian Carbon',
    bodyHex: '#1E293B',
    accentHex: '#38BDF8',
    roughness: 0.28,
    metalness: 0.62,
    unlockXp: 350,
  },
  {
    id: 'cobalt-pro',
    name: 'Deep Cobalt GT',
    bodyHex: '#0369A1',
    accentHex: '#BAE6FD',
    roughness: 0.18,
    metalness: 0.78,
    unlockXp: 650,
  },
];

export const RACE_LEVELS: RaceLevel[] = [
  {
    id: 'level-1-rookie',
    order: 1,
    name: 'Rookie Circuit',
    subtitle: 'Wide high-grip circuit designed to master throttle, braking, and racing lines.',
    trackId: 'rookie-oval-loop',
    environment: 'daylight',
    difficulty: 'easy',
    laps: 2,
    roadWidth: 20,
    targetTimeMs: 68000,
    proTimeMs: 54000,
    requiredPosition: 3,
    opponentCount: 2,
    waypoints: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 75 },
      { x: 45, y: 0.5, z: 125 },
      { x: 115, y: 1.0, z: 115 },
      { x: 140, y: 0.5, z: 40 },
      { x: 118, y: 0, z: -45 },
      { x: 60, y: 0, z: -85 },
      { x: 5, y: 0, z: -55 },
    ],
    obstacles: [],
    objectives: [
      { type: 'finish', label: 'Complete 2 laps', targetValue: 2 },
      { type: 'time', label: 'Beat target time (1:08)', targetValue: 68000 },
      { type: 'time', label: 'Pro Gold time (0:54)', targetValue: 54000 },
    ],
    rewards: {
      xp: 180,
      unlocksSkinId: 'glacier-silver',
      achievementId: 'first-checkered-flag',
    },
  },
  {
    id: 'level-2-speed',
    order: 2,
    name: 'Speed Challenge',
    subtitle: 'High-velocity sunset straights paired with sweeping chicane transitions.',
    trackId: 'sunset-speedway',
    environment: 'sunset',
    difficulty: 'normal',
    laps: 3,
    roadWidth: 18,
    targetTimeMs: 105000,
    proTimeMs: 88000,
    requiredPosition: 2,
    opponentCount: 3,
    waypoints: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 105 },
      { x: 40, y: 1.2, z: 165 },
      { x: 120, y: 1.8, z: 155 },
      { x: 150, y: 0.8, z: 85 },
      { x: 102, y: 0.2, z: 18 },
      { x: 148, y: 0.6, z: -68 },
      { x: 88, y: 0, z: -135 },
      { x: 8, y: 0, z: -98 },
    ],
    obstacles: [
      { sampleIndex: 28, lateralOffset: -5.5 },
      { sampleIndex: 64, lateralOffset: 5.5 },
    ],
    objectives: [
      { type: 'finish', label: 'Complete 3 laps', targetValue: 3 },
      { type: 'time', label: 'Beat target time (1:45)', targetValue: 105000 },
      { type: 'position', label: 'Finish 2nd or better', targetValue: 2 },
    ],
    rewards: {
      xp: 260,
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
    subtitle: 'Technical hairpins built for handbrake initiations and sustained lateral slides.',
    trackId: 'drift-hairpin-park',
    environment: 'daylight',
    difficulty: 'normal',
    laps: 2,
    roadWidth: 18.5,
    targetTimeMs: 88000,
    proTimeMs: 74000,
    requiredDriftScore: 2200,
    opponentCount: 2,
    waypoints: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 78 },
      { x: 64, y: 0.4, z: 118 },
      { x: 122, y: 0.8, z: 70 },
      { x: 74, y: 0.4, z: 15 },
      { x: 126, y: 0.6, z: -48 },
      { x: 82, y: 0, z: -115 },
      { x: -12, y: 0, z: -95 },
      { x: -25, y: 0, z: -38 },
    ],
    obstacles: [
      { sampleIndex: 42, lateralOffset: 5.8 },
    ],
    objectives: [
      { type: 'drift', label: 'Score 2,200 Drift Pts', targetValue: 2200 },
      { type: 'time', label: 'Beat target time (1:28)', targetValue: 88000 },
      { type: 'drift', label: 'Pro 3,800 Drift Pts', targetValue: 3800 },
    ],
    rewards: {
      xp: 320,
      achievementId: 'drift-master',
    },
    unlockRequirement: 'level-2-speed',
  },
  {
    id: 'level-4-night',
    order: 4,
    name: 'Night Rush',
    subtitle: 'Floodlit stadium corners under low-visibility night fog. Keep impacts minimal.',
    trackId: 'night-stadium-circuit',
    environment: 'night',
    difficulty: 'hard',
    laps: 3,
    roadWidth: 16.5,
    targetTimeMs: 116000,
    proTimeMs: 98000,
    maxCollisions: 6,
    requiredPosition: 2,
    opponentCount: 4,
    waypoints: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 92 },
      { x: 48, y: 0.5, z: 148 },
      { x: 125, y: 1.0, z: 128 },
      { x: 142, y: 0.4, z: 48 },
      { x: 92, y: 0, z: -12 },
      { x: 132, y: 0.4, z: -88 },
      { x: 65, y: 0, z: -145 },
      { x: -18, y: 0, z: -115 },
      { x: -14, y: 0, z: -52 },
    ],
    obstacles: [
      { sampleIndex: 24, lateralOffset: 4.8 },
      { sampleIndex: 54, lateralOffset: -4.8 },
      { sampleIndex: 88, lateralOffset: 4.8 },
    ],
    objectives: [
      { type: 'clean', label: 'Max 6 barrier impacts', targetValue: 6 },
      { type: 'time', label: 'Beat target time (1:56)', targetValue: 116000 },
      { type: 'position', label: 'Finish 2nd or better', targetValue: 2 },
    ],
    rewards: {
      xp: 400,
      unlocksEnvironment: 'night',
      unlocksSkinId: 'cobalt-pro',
      achievementId: 'night-owl',
    },
    unlockRequirement: 'level-3-drift',
  },
  {
    id: 'level-5-pro',
    order: 5,
    name: 'Pro Circuit',
    subtitle: 'Elevated mountain grand prix with elevation climbs, technical S-curves, and elite AI.',
    trackId: 'alpine-grand-prix',
    environment: 'mountain',
    difficulty: 'hard',
    laps: 3,
    roadWidth: 16.5,
    targetTimeMs: 124000,
    proTimeMs: 105000,
    requiredPosition: 1,
    opponentCount: 5,
    waypoints: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 1.5, z: 102 },
      { x: 56, y: 4.2, z: 162 },
      { x: 142, y: 5.5, z: 142 },
      { x: 165, y: 3.4, z: 60 },
      { x: 108, y: 2.2, z: 4 },
      { x: 148, y: 3.0, z: -72 },
      { x: 96, y: 1.6, z: -148 },
      { x: 15, y: 0.4, z: -138 },
      { x: -24, y: 0, z: -72 },
    ],
    obstacles: [
      { sampleIndex: 18, lateralOffset: -4.8 },
      { sampleIndex: 48, lateralOffset: 4.8 },
      { sampleIndex: 78, lateralOffset: -4.8 },
      { sampleIndex: 102, lateralOffset: 4.5 },
    ],
    objectives: [
      { type: 'position', label: 'Win 1st Place', targetValue: 1 },
      { type: 'time', label: 'Beat target time (2:04)', targetValue: 124000 },
      { type: 'time', label: 'Pro Gold time (1:45)', targetValue: 105000 },
    ],
    rewards: {
      xp: 550,
      unlocksEnvironment: 'mountain',
      achievementId: 'apex-champion',
    },
    unlockRequirement: 'level-4-night',
  },
];

export function computeVehicleStats(upgrades: UpgradeState): VehicleStats {
  return {
    maxForwardSpeed: 46 + upgrades.engine * 3.5, // up to ~56.5 m/s (~237 km/h)
    maxReverseSpeed: -16,
    acceleration: 28 + upgrades.engine * 3.2,
    brakingForce: 40 + upgrades.brakes * 4.5,
    handlingSensitivity: 2.2 + upgrades.handling * 0.14,
    tireGrip: 6.2 + upgrades.handling * 0.65,
    driftControl: 2.85 + upgrades.handling * 0.2,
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
  samplesPerSegment = 14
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

export function findNearestSplineSample(
  samples: SplineSample[],
  x: number,
  z: number
): { index: number; distance: number; sample: SplineSample; lateralOffset: number } {
  let bestIdx = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const dx = x - samples[i].x;
    const dz = z - samples[i].z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestIdx = i;
    }
  }
  const sample = samples[bestIdx];
  // Right-hand orthogonal vector to tangent (tz, -tx)
  const rx = sample.tz;
  const rz = -sample.tx;
  const lateralOffset = (x - sample.x) * rx + (z - sample.z) * rz;
  return {
    index: bestIdx,
    distance: Math.sqrt(bestDistSq),
    sample,
    lateralOffset,
  };
}
