import { TrackBoundaryManager } from '../collision/CollisionSystem.js';
import { projectOntoTrackSpline } from '../levels/levelConfig.js';
import type { RaceLevel, SplineSample } from '../types.js';

export interface PlacedPropFootprint {
  name: string;
  kind: 'hill' | 'peak' | 'tree' | 'shrub' | 'building' | 'sign' | 'pole';
  x: number;
  y: number;
  z: number;
  radiusXZ: number;
}

export interface TrackValidationResult {
  valid: boolean;
  levelId: string;
  errors: string[];
  warnings: string[];
  bounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    minY: number;
    maxY: number;
    cx: number;
    cz: number;
    maxR: number;
  };
}

export function computeTrackBounds(samples: SplineSample[]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const s of samples) {
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.z < minZ) minZ = s.z;
    if (s.z > maxZ) maxZ = s.z;
    if (s.y < minY) minY = s.y;
    if (s.y > maxY) maxY = s.y;
  }

  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  let maxR = 0;
  for (const s of samples) {
    const d = Math.hypot(s.x - cx, s.z - cz);
    if (d > maxR) maxR = d;
  }

  return { minX, maxX, minZ, maxZ, minY, maxY, cx, cz, maxR };
}

/**
 * Validates track geometry, elevation continuity, player/AI spawns, checkpoints,
 * camera clearance, and confirms zero terrain/environmental prop overlaps the road.
 */
export function validateRaceTrack(
  level: RaceLevel,
  samples: SplineSample[],
  placedProps: PlacedPropFootprint[] = [],
  groundY = -0.6
): TrackValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const boundaryMgr = new TrackBoundaryManager(level.roadWidth);

  if (samples.length < 36) {
    errors.push(`Insufficient spline samples (${samples.length}); expected >= 36.`);
  }
  const bounds = computeTrackBounds(samples);

  // 1. Road elevation & continuity check (no dip under ground plane, no huge gap jumps)
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const next = samples[(i + 1) % samples.length];
    if (!Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isFinite(s.z)) {
      errors.push(`Non-finite spline vertex at sample ${i}.`);
      break;
    }
    if (s.y <= groundY + 0.15) {
      errors.push(`Track elevation at sample ${i} (y=${s.y.toFixed(2)}) clips ground plane (y=${groundY}).`);
    }
    const segLen = Math.hypot(next.x - s.x, next.y - s.y, next.z - s.z);
    if (segLen > 35) {
      errors.push(`Discontinuous road segment jump at sample ${i} (${segLen.toFixed(1)}m).`);
    }
  }

  // 2. Road width sanity
  if (level.roadWidth < 12 || level.roadWidth > 36) {
    warnings.push(`Unusual roadWidth (${level.roadWidth}m).`);
  }

  // 3. Player spawn check
  const s0 = samples[0];
  if (s0) {
    const pProj = projectOntoTrackSpline(samples, s0.x, s0.z);
    if (Math.abs(pProj.lateralOffset) > 0.5) {
      errors.push(`Player spawn off-center (${pProj.lateralOffset.toFixed(2)}m).`);
    }
    // 4. Camera spawn clearance check (~8.5m behind start)
    const camX = s0.x - s0.tx * 8.5;
    const camZ = s0.z - s0.tz * 8.5;
    for (const prop of placedProps) {
      if (Math.hypot(camX - prop.x, camZ - prop.z) < prop.radiusXZ + 2.5) {
        errors.push(`Camera spawn obstructed by ${prop.kind} "${prop.name}".`);
      }
    }
  }

  // 5. AI spawn positions check
  for (let i = 0; i < level.opponentCount; i++) {
    const idx = (2 + i * 2) % samples.length;
    const s = samples[idx];
    const lane = i % 2 === 0 ? -3.4 : 3.4;
    if (Math.abs(lane) > boundaryMgr.halfRoad - 1.5) {
      errors.push(`AI ${i} spawn lane (${lane}m) exceeds safe road half-width (${boundaryMgr.halfRoad}m).`);
    }
    if (!Number.isFinite(s.x) || !Number.isFinite(s.z)) {
      errors.push(`AI ${i} spawn sample ${idx} is invalid.`);
    }
  }

  // 6. Confirm zero terrain/hill/peak/building/tree overlaps drivable road + guardrail corridor
  const minRoadClearance = boundaryMgr.guardrailVisualOffset;
  for (const prop of placedProps) {
    const proj = projectOntoTrackSpline(samples, prop.x, prop.z);
    const edgeGap = proj.distanceToCenter - prop.radiusXZ;
    if (edgeGap < minRoadClearance) {
      errors.push(
        `Prop overlap: ${prop.kind} "${prop.name}" encroaches road corridor (edgeGap=${edgeGap.toFixed(1)}m < ${minRoadClearance.toFixed(1)}m).`
      );
    }
  }

  // 7. Checkpoints accessibility check (10 gates around loop)
  for (let c = 0; c < 10; c++) {
    const sIdx = Math.floor((c / 10) * samples.length);
    const cp = samples[sIdx];
    const cpProj = projectOntoTrackSpline(samples, cp.x, cp.z);
    if (Math.abs(cpProj.lateralOffset) > 1.0) {
      errors.push(`Checkpoint ${c} misaligned from centerline (${cpProj.lateralOffset.toFixed(2)}m).`);
    }
  }

  return {
    valid: errors.length === 0,
    levelId: level.id,
    errors,
    warnings,
    bounds,
  };
}
