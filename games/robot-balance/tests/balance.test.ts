import { FreeCamera, Matrix, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import {
  BALANCE_LEVELS,
  BALANCE_WORLDS,
  getBalanceLevelsByWorld,
} from '../src/config/levels.js';
import { CheckpointManager } from '../src/managers/CheckpointManager.js';
import { CollectibleManager } from '../src/managers/CollectibleManager.js';
import { ProgressManager } from '../src/managers/ProgressManager.js';
import { FIXED_DT, PhysicsManager } from '../src/physics/PhysicsManager.js';
import { CameraController } from '../src/scene/CameraController.js';
import { PlatformManager } from '../src/scene/PlatformManager.js';
import { RobotController } from '../src/scene/RobotController.js';

describe('Robot Balance 3D — Long Multi-Directional 30-Level Courses, Hazards & Creatures', () => {
  it('validates all 30 levels are long multi-directional courses with checkpoints, hazards & creatures', () => {
    expect(BALANCE_WORLDS.length).toBe(6);
    expect(BALANCE_LEVELS.length).toBe(30);
    expect(new Set(BALANCE_LEVELS.map((l) => l.name)).size).toBe(30);

    for (const lvl of BALANCE_LEVELS) {
      expect(lvl.platforms.length).toBeGreaterThanOrEqual(14);
      expect(lvl.platforms.some((p) => p.isFinish)).toBe(true);
      const checkpoints = lvl.platforms.filter((p) => p.isCheckpoint);
      expect(checkpoints.length).toBeGreaterThanOrEqual(3);
      expect(lvl.obstacles.length).toBeGreaterThanOrEqual(2);
      expect(lvl.creatures.length).toBeGreaterThanOrEqual(1);

      // Verify multi-directional heading changes (no purely straight level!)
      const uniqueHeadings = new Set(lvl.platforms.map((p) => p.yawDeg ?? 0));
      expect(uniqueHeadings.size).toBeGreaterThanOrEqual(3);

      // Verify no hazard or creature overlaps spawn or any checkpoint
      const safePads = [lvl.platforms[0], ...checkpoints];
      for (const safe of safePads) {
        for (const obs of lvl.obstacles) {
          const d = Math.hypot(obs.position.x - safe.position.x, obs.position.z - safe.position.z);
          expect(d).toBeGreaterThan(1.5);
        }
        for (const cr of lvl.creatures) {
          const d = Math.hypot(cr.patrolStart.x - safe.position.x, cr.patrolStart.z - safe.position.z);
          expect(d).toBeGreaterThan(1.5);
        }
      }
    }

    // World 6 courses are longer than World 1 courses
    expect(BALANCE_LEVELS[29].platforms.length).toBeGreaterThan(BALANCE_LEVELS[0].platforms.length);
    expect(BALANCE_LEVELS[29].name).toBe('Ultimate Balance');
  });

  it('simulates gravity, walking, jumping, landing, and falling stably', () => {
    const lvl1 = BALANCE_LEVELS[0];
    const phys = new PhysicsManager(lvl1);

    for (let i = 0; i < 60; i++) {
      phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
    }
    expect(phys.state.grounded).toBe(true);
    expect(phys.state.y).toBeCloseTo(0.425, 2);

    for (let i = 0; i < 35; i++) {
      phys.stepFixed(FIXED_DT, { moveX: 0.25, moveZ: 0.6, balanceInput: 0, jumpRequested: false });
    }
    expect(phys.state.z).toBeGreaterThan(0.5);
    expect(phys.state.x).toBeGreaterThan(0.1);

    // Return to spawn center for vertical jump & landing check
    phys.respawnAt(0, 0.48, 0);
    for (let i = 0; i < 30; i++) {
      phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
    }
    const jumpEv = phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: true });
    expect(jumpEv.jumped).toBe(true);
    expect(phys.state.grounded).toBe(false);

    let landedBack = false;
    for (let i = 0; i < 160; i++) {
      const ev = phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
      if (ev.landed) landedBack = true;
    }
    expect(landedBack).toBe(true);
    expect(phys.state.grounded).toBe(true);

    for (let i = 0; i < 240; i++) {
      const ev = phys.stepFixed(FIXED_DT, { moveX: 1, moveZ: 0, balanceInput: 0, jumpRequested: false });
      if (ev.fellOutOfBounds) {
        expect(ev.fellOutOfBounds).toBe(true);
        return;
      }
    }
    throw new Error('Expected robot to fall out of bounds when walking off platform');
  });

  it('transfers moving/rotating platform motion, tilts under weight, and collapses ice/lava slabs', () => {
    const lvl4 = BALANCE_LEVELS[3];
    const physMov = new PhysicsManager(lvl4);
    const bridge = physMov.platforms.find((p) => p.spec.kind === 'moving')!;
    physMov.respawnAt(bridge.x, bridge.y + bridge.spec.size.y * 0.5 + 0.05, bridge.z);
    for (let i = 0; i < 40; i++) {
      physMov.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
    }
    expect(physMov.state.grounded).toBe(true);

    const lvl21 = BALANCE_LEVELS[20];
    const physIce = new PhysicsManager(lvl21);
    const icePlat = physIce.platforms.find((p) => p.spec.kind === 'ice')!;
    physIce.respawnAt(icePlat.x, icePlat.y + icePlat.spec.size.y * 0.5 + 0.05, icePlat.z);
    for (let i = 0; i < 30; i++) {
      physIce.stepFixed(FIXED_DT, { moveX: 0, moveZ: 1, balanceInput: 0, jumpRequested: false });
    }
    expect(physIce.state.surfaceFriction).toBeLessThan(0.25);

    const lvl7 = BALANCE_LEVELS[6];
    const physTilt = new PhysicsManager(lvl7);
    const tiltPlat = physTilt.platforms.find((p) => p.spec.kind === 'tilting')!;
    const yaw = ((tiltPlat.spec.yawDeg ?? 0) * Math.PI) / 180;
    physTilt.respawnAt(
      tiltPlat.x + Math.cos(yaw) * 0.75,
      tiltPlat.y + tiltPlat.spec.size.y * 0.5 + 0.05,
      tiltPlat.z - Math.sin(yaw) * 0.75
    );
    for (let i = 0; i < 60; i++) {
      physTilt.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false, courseYawRad: yaw });
    }
    expect(Math.abs(tiltPlat.weightRollRad)).toBeGreaterThan(0.01);

    const lvl18 = BALANCE_LEVELS[17];
    const physCol = new PhysicsManager(lvl18);
    const colPlat = physCol.platforms.find((p) => p.spec.kind === 'collapsing')!;
    physCol.respawnAt(colPlat.x, colPlat.y + colPlat.spec.size.y * 0.5 + 0.05, colPlat.z);
    for (let i = 0; i < 200; i++) {
      physCol.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
    }
    expect(colPlat.collapsed).toBe(true);
    expect(colPlat.collapseFallOffset).toBeGreaterThan(0);

    physCol.respawnAt(0, 0.5, 0);
    expect(colPlat.collapsed).toBe(false);
    expect(colPlat.collapseFallOffset).toBe(0);
  });

  it('detects rotating rod & creature collisions with physical knockback and updates route progress', () => {
    const lvl1 = BALANCE_LEVELS[0];
    const phys = new PhysicsManager(lvl1);
    const rod = phys.obstacles.find((o) => o.spec.kind === 'spinning_rod')!;
    expect(rod).toBeDefined();
    phys.respawnAt(rod.x + 0.65, rod.y + 0.1, rod.z);
    let hitRod = false;
    for (let i = 0; i < 420; i++) {
      const ev = phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
      if (ev.hitHazard) {
        hitRod = true;
        break;
      }
    }
    expect(hitRod).toBe(true);

    // Creature patrol moves continuously
    const cr = phys.creatures[0];
    const startX = cr.x;
    const startZ = cr.z;
    for (let i = 0; i < 90; i++) {
      phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
    }
    expect(Math.hypot(cr.x - startX, cr.z - startZ)).toBeGreaterThan(0.15);

    const route = phys.getRouteProgress();
    expect(route.sectionName.length).toBeGreaterThan(0);
    expect(route.distanceRemaining).toBeGreaterThan(10);
  });

  it('keeps robot upright for 30s idle, during turns/sudden stops, and on narrow extreme beams', () => {
    const lvl1 = BALANCE_LEVELS[0];
    const phys1 = new PhysicsManager(lvl1);
    for (let i = 0; i < 3600; i++) {
      phys1.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
    }
    const d1 = phys1.getDiagnostics();
    expect(d1.physicalState).toBe('GROUNDED_STABLE');
    expect(Math.abs(d1.roll)).toBeLessThan(0.001);

    const lvl30 = BALANCE_LEVELS[29];
    const phys30 = new PhysicsManager(lvl30);
    const beam = phys30.platforms.find((p) => p.spec.kind === 'beam')!;
    phys30.respawnAt(beam.x, beam.y + beam.spec.size.y * 0.5 + 0.05, beam.z);
    for (let i = 0; i < 240; i++) {
      phys30.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
    }
    const d30 = phys30.getDiagnostics();
    expect(d30.grounded).toBe(true);
    expect(d30.physicalState).not.toBe('FALLING');
    expect(Math.abs(d30.roll)).toBeLessThan(0.15);
  });

  it('saves checkpoints, collectibles, stars, and unlocks next level sequentially', () => {
    const lvl1 = BALANCE_LEVELS[0];
    const cp = new CheckpointManager(lvl1);
    expect(cp.getTotalCheckpoints()).toBeGreaterThanOrEqual(3);
    expect(cp.tryActivate('cp-1', { x: 2, y: 1, z: 20 })).toBe(true);
    expect(cp.getRespawnPosition().y).toBeCloseTo(1.08, 2);

    const col = new CollectibleManager();
    col.load(lvl1.crystals);
    const first = lvl1.crystals[0];
    expect(col.checkPickup(first.position.x, first.position.y - 0.85, first.position.z)).not.toBeNull();

    const prog = new ProgressManager();
    expect(prog.isLevelUnlocked(2)).toBe(false);
    const comp = prog.recordLevelCompletion({
      level: lvl1,
      elapsedSec: 120,
      avgStabilityPct: 90,
      falls: 0,
      crystalsCollected: lvl1.crystals.length,
      totalCrystals: lvl1.crystals.length,
    });
    expect(comp.starsEarned).toBe(3);
    expect(prog.isLevelUnlocked(2)).toBe(true);
  });

  it('orients robot facingYaw toward actual multi-directional travel around left/right 90-degree turns and slopes', () => {
    const lvl1 = BALANCE_LEVELS[0];
    const phys = new PhysicsManager(lvl1);

    // Move straight forward (+Z -> facingYaw ≈ 0)
    for (let i = 0; i < 45; i++) {
      phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 1, balanceInput: 0, jumpRequested: false, courseYawRad: 0 });
    }
    expect(Math.abs(phys.state.facingYaw)).toBeLessThan(0.15);

    // Turn right (+90° aligned camera & course heading -> facingYaw ≈ +PI/2)
    for (let i = 0; i < 70; i++) {
      phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 1, balanceInput: 0, jumpRequested: false, courseYawRad: Math.PI / 2, cameraYawRad: Math.PI / 2 });
    }
    expect(phys.state.facingYaw).toBeGreaterThan(1.2);
    expect(phys.state.facingYaw).toBeLessThan(2.1);

    // Reset on deck and turn left (-90° aligned camera & course heading -> facingYaw ≈ -PI/2)
    phys.respawnAt(0, 0.48, 0);
    for (let i = 0; i < 65; i++) {
      phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 1, balanceInput: 0, jumpRequested: false, courseYawRad: -Math.PI / 2, cameraYawRad: -Math.PI / 2 });
    }
    expect(phys.state.facingYaw).toBeLessThan(-1.2);

    // Slope alignment check on Level 3 gentle slope
    const lvl3 = BALANCE_LEVELS[2];
    const physSlope = new PhysicsManager(lvl3);
    const slopePlat = physSlope.platforms.find((p) => (p.spec.slopePitchDeg ?? 0) !== 0)!;
    expect(slopePlat).toBeDefined();
    const sYaw = ((slopePlat.spec.yawDeg ?? 0) * Math.PI) / 180;
    physSlope.respawnAt(slopePlat.x, slopePlat.y + slopePlat.spec.size.y * 0.5 + 0.05, slopePlat.z);
    for (let i = 0; i < 45; i++) {
      physSlope.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0.4, balanceInput: 0, jumpRequested: false, courseYawRad: sYaw });
    }
    expect(Math.abs(physSlope.state.surfaceSlopePitch)).toBeGreaterThan(0.05);
  });

  it('keeps Babylon worldRoot and levelRoot stationary in world space while robot & camera turn independently', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const cam = new FreeCamera('testCam', new Vector3(0, 4.5, -7.5), scene);
    const lvl = BALANCE_LEVELS[0];
    const world = BALANCE_WORLDS[0];
    const phys = new PhysicsManager(lvl);
    const col = new CollectibleManager();
    col.load(lvl.crystals);

    const platMgr = new PlatformManager(
      scene,
      world,
      lvl,
      phys.platforms,
      col.getItems(),
      false,
      phys.obstacles,
      phys.creatures
    );
    const robot = new RobotController(scene, platMgr.shadowGen);
    const camCtrl = new CameraController(cam);

    const testCamSettings = {
      cameraSensitivityTier: 'low',
      cameraFollowStrength: 'high',
      cameraDistance: 'normal',
      cameraHeight: 'normal',
      cameraAutoFollow: true,
    } as const;

    // Move straight, then turn right (+35°), then turn left (-45°)
    const turnAngles = [0, (35 * Math.PI) / 180, (-45 * Math.PI) / 180];
    for (const yaw of turnAngles) {
      for (let i = 0; i < 40; i++) {
        const ev = phys.stepFixed(FIXED_DT, {
          moveX: 0,
          moveZ: 1,
          balanceInput: 0,
          jumpRequested: false,
          courseYawRad: yaw,
        });
        robot.updateVisual(FIXED_DT, phys.state, ev.telemetry, 'walk');
        camCtrl.updateFollow(FIXED_DT, phys.state, testCamSettings, false);
        platMgr.sync(FIXED_DT, i * FIXED_DT, phys.platforms, col.getItems(), phys.obstacles, phys.creatures);
      }

      // worldRoot & levelRoot MUST ALWAYS remain at origin with zero rotation
      expect(platMgr.worldRoot.position.length()).toBe(0);
      expect(platMgr.worldRoot.rotation.length()).toBe(0);
      expect(platMgr.levelRoot.position.length()).toBe(0);
      expect(platMgr.levelRoot.rotation.length()).toBe(0);
    }

    // Robot visual quaternion actually rotated smoothly from origin orientation (yaw != 0)
    expect(Math.abs(phys.state.facingYaw)).toBeGreaterThan(0.3);
    expect(robot.root.rotationQuaternion).toBeTruthy();

    // Explicitly verify RIGHT / LEFT turning from standstill, direction retention, and smooth camera orbit behind new heading
    phys.respawnAt(0, 0.48, 0);
    camCtrl.resetHeading(0);
    for (let i = 0; i < 40; i++) {
      const ev = phys.stepFixed(FIXED_DT, { moveX: 1, moveZ: 0, balanceInput: 0, jumpRequested: false, courseYawRad: 0, cameraYawRad: 0 });
      robot.updateVisual(FIXED_DT, phys.state, ev.telemetry, 'walk');
    }
    const rightYaw = phys.state.facingYaw;
    expect(rightYaw).toBeGreaterThan(1.3); // ~ +PI/2 (Right)
    // Release D -> robot retains rightward facing AND camera smoothly rotates behind the robot's new +90° heading!
    for (let i = 0; i < 180; i++) {
      const ev = phys.stepFixed(FIXED_DT, {
        moveX: 0,
        moveZ: 0,
        balanceInput: 0,
        jumpRequested: false,
        courseYawRad: 0,
        cameraYawRad: camCtrl.getMovementYaw(),
      });
      robot.updateVisual(FIXED_DT, phys.state, ev.telemetry, 'idle');
      camCtrl.updateFollow(1 / 60, phys.state, testCamSettings, false, phys.platforms, phys.obstacles);
    }
    expect(phys.state.facingYaw).toBeGreaterThan(1.2);
    expect(Math.abs(camCtrl.getSmoothedYaw() - phys.state.facingYaw)).toBeLessThan(0.36);
    // And worldRoot / levelRoot STILL stay at zero rotation!
    expect(platMgr.worldRoot.rotation.length()).toBe(0);
    expect(platMgr.levelRoot.rotation.length()).toBe(0);
    // Verify Babylon world forward vector of robot visual root points +X (Right)
    const mRight = new Matrix();
    robot.root.rotationQuaternion!.toRotationMatrix(mRight);
    const visualFwdRight = Vector3.TransformNormal(new Vector3(0, 0, 1), mRight);
    expect(visualFwdRight.x).toBeGreaterThan(0.85);

    // Stand still & press LEFT -> robot faces -X (Left) and camera orbits to -PI/2 behind it
    phys.respawnAt(0, 0.48, 0);
    camCtrl.resetHeading(0);
    for (let i = 0; i < 40; i++) {
      const ev = phys.stepFixed(FIXED_DT, { moveX: -1, moveZ: 0, balanceInput: 0, jumpRequested: false, courseYawRad: 0, cameraYawRad: 0 });
      robot.updateVisual(FIXED_DT, phys.state, ev.telemetry, 'walk');
    }
    expect(phys.state.facingYaw).toBeLessThan(-1.3);
    for (let i = 0; i < 180; i++) {
      camCtrl.updateFollow(1 / 60, phys.state, testCamSettings, false, phys.platforms, phys.obstacles);
    }
    expect(Math.abs(camCtrl.getSmoothedYaw() - phys.state.facingYaw)).toBeLessThan(0.36);
    const mLeft = new Matrix();
    robot.root.rotationQuaternion!.toRotationMatrix(mLeft);
    const visualFwdLeft = Vector3.TransformNormal(new Vector3(0, 0, 1), mLeft);
    expect(visualFwdLeft.x).toBeLessThan(-0.85);

    // Small directional jitter while standing still stays inside auto-follow deadzone
    phys.respawnAt(0, 0.48, 0);
    camCtrl.resetHeading(0);
    phys.state.facingYaw = 0.09; // inside 0.35 idle threshold
    for (let i = 0; i < 30; i++) {
      camCtrl.updateFollow(1 / 60, phys.state, testCamSettings, false, phys.platforms, phys.obstacles);
    }
    expect(Math.abs(camCtrl.getMovementYaw())).toBeLessThan(0.01);

    // Manual mouse/trackpad orbit shifts view WITHOUT altering movement yaw or robot steering, then auto-relaxes after idle
    phys.state.facingYaw = 0;
    const yawBeforeOrbit = camCtrl.getMovementYaw();
    camCtrl.applyManualDelta(0.7, 0.5, 'medium');
    expect(camCtrl.getMovementYaw()).toBe(yawBeforeOrbit);
    expect(Math.abs(camCtrl.getSmoothedYaw() - yawBeforeOrbit)).toBeGreaterThan(0.3);
    expect(camCtrl.getManualOffsets().elev).toBeGreaterThan(0.1);

    // Stepping robot forward using getMovementYaw() keeps heading straight despite manual camera look
    for (let i = 0; i < 15; i++) {
      phys.stepFixed(FIXED_DT, {
        moveX: 0,
        moveZ: 1,
        balanceInput: 0,
        jumpRequested: false,
        courseYawRad: 0,
        cameraYawRad: camCtrl.getMovementYaw(),
      });
    }
    expect(Math.abs(phys.state.facingYaw)).toBeLessThan(0.1);

    // After 2.4s+ idle without manual input, manual offset smoothly returns toward 0
    const manualStartYaw = Math.abs(camCtrl.getManualOffsets().yaw);
    for (let i = 0; i < 210; i++) {
      camCtrl.updateFollow(1 / 60, phys.state, testCamSettings, false, phys.platforms, phys.obstacles);
    }
    expect(Math.abs(camCtrl.getManualOffsets().yaw)).toBeLessThan(manualStartYaw * 0.4);

    camCtrl.applyManualDelta(-0.5, 0.4, 'high');
    camCtrl.resetManualCamera();
    expect(camCtrl.getManualOffsets().yaw).toBe(0);
    expect(camCtrl.getManualOffsets().elev).toBe(0);

    // Path tangent smoothly turns toward seg-2 (+35° right) as robot approaches front edge of seg-1
    const seg1 = phys.platforms[1];
    phys.respawnAt(seg1.x, seg1.y + seg1.spec.size.y * 0.5 + 0.05, seg1.z + seg1.spec.size.z * 0.35);
    phys.stepFixed(FIXED_DT, { moveX: 0, moveZ: 0, balanceInput: 0, jumpRequested: false });
    const edgeRoute = phys.getRouteProgress();
    expect(edgeRoute.courseYawRad).toBeGreaterThan(0.15);

    robot.dispose();
    platMgr.dispose();
    scene.dispose();
    engine.dispose();
  });
});
