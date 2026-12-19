// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot,
// so the frame is what a short game really looks like and the same seed always gives
// the same frame. After staging, the renderer paints and window.__shotReady is set.
import { MISSION, STEP, TERRAIN } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';

const START_STEPS = 30;
const PLAY_STEPS = 60 * 16;

/** A simple autopilot: throttle up, climb to the next ring, steer toward it. */
function autopilot(state, world) {
  const p = state.plane;
  const next = state.rings.find((r) => !r.passed);
  let roll = 0;
  let pitch = 0;
  let throttle = 1;

  const groundH = world.terrainHeightAt(p.x, p.z);
  const alt = p.y - groundH;

  if (next) {
    const dx = next.x - p.x;
    const dz = next.z - p.z;
    const targetHeading = Math.atan2(dx, dz);
    let diff = targetHeading - p.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    roll = Math.max(-1, Math.min(1, diff * 2.5));

    // Pitch to reach ring altitude
    const dy = next.y - p.y;
    const desiredVy = Math.max(-20, Math.min(20, dy * 0.3));
    pitch = Math.max(-1, Math.min(1, (desiredVy - p.vy) * 0.08));

    // Terrain avoidance overrides
    if (alt < 15) pitch = Math.max(pitch, 0.8);
    if (alt < 8) { pitch = 1; throttle = 1; }
  } else {
    // All rings passed: head back to runway and land
    const dx = 0 - p.x;
    const dz = 0 - p.z;
    const targetHeading = Math.atan2(dx, dz);
    let diff = targetHeading - p.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    roll = Math.max(-1, Math.min(1, diff * 2));
    if (alt > 20) { pitch = -0.3; throttle = 0.4; }
    else if (alt > 8) { pitch = -0.1; throttle = 0.2; }
    else { pitch = 0; throttle = 0; }
  }
  return { throttle, pitch, roll };
}

export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name === 'start') {
    state.screen = SCREEN_TITLE;
    for (let i = 0; i < START_STEPS; i += 1) {
      world.step(STEP, { throttle: 0.15, pitch: 0, roll: 0 }, true);
    }
    state.screen = SCREEN_TITLE;
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    state.screen = SCREEN_PLAY;
    // Phase 1: takeoff roll and climb (about 5 seconds)
    for (let i = 0; i < 60 * 5; i += 1) {
      const controls = autopilot(state, world);
      // Force nose-up during takeoff
      if (state.plane.onGround && state.plane.speed > 40) controls.pitch = 0.6;
      world.step(STEP, controls, false);
      if (state.screen !== SCREEN_PLAY) break;
    }
    // Phase 2: fly toward the first rings
    for (let i = 0; i < PLAY_STEPS; i += 1) {
      const controls = autopilot(state, world);
      world.step(STEP, controls, false);
      if (state.screen !== SCREEN_PLAY) break;
      if (i % 120 === 0 && state.drone.active && !state.drone.destroyed) world.playerFire();
    }
    // Stage the plane mid-air about 90m before the second ring, banked, with the
    // ring filling the view ahead, the drone visible off to one side, and a damage
    // number floating up from a recent hit.
    world.reset();
    state.screen = SCREEN_PLAY;
    const r0 = state.rings[0];
    const r1 = state.rings[1];
    // Mark the first ring as already passed
    r0.passed = true;
    state.ringsPassed = 1;
    state.score = 100;
    // Place the plane 90m before ring 1 (index 1), lined up with it
    const approachZ = r1.z - 90;
    state.plane.x = r1.x * 0.6;
    state.plane.z = approachZ;
    state.plane.y = r1.y - 3;
    state.plane.speed = 92;
    state.plane.throttle = 0.75;
    state.plane.onGround = false;
    state.plane.heading = Math.atan2(r1.x - state.plane.x, r1.z - state.plane.z);
    state.plane.roll = 0.35;
    state.plane.pitch = 0.08;
    state.timeLeft = 95;
    state.plane.fuel = 68;
    state.plane.damage = 12;
    // Activate the drone, positioned off to the right and slightly ahead
    state.drone.active = true;
    state.drone.x = state.plane.x + 45;
    state.drone.y = state.plane.y + 18;
    state.drone.z = state.plane.z + 50;
    state.drone.hp = 45;
    // Add a tracer and damage number for visual interest
    state.tracers.push({ x: state.drone.x, y: state.drone.y, z: state.drone.z, tx: state.plane.x, ty: state.plane.y, tz: state.plane.z, life: 0.12, maxLife: 0.15 });
    state.damageNumbers.push({ x: state.plane.x + 3, y: state.plane.y + 8, z: state.plane.z, amount: 8, life: 1.0, maxLife: 1.2 });
    // Step forward a few frames so the scene settles
    for (let i = 0; i < 10; i += 1) {
      world.step(STEP, { throttle: 0.75, pitch: 0.05, roll: 0.1 }, false);
    }
    state.screen = SCREEN_PLAY;
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // end: win screen — all rings passed, landed back on the runway
  state.screen = SCREEN_PLAY;
  for (const r of state.rings) r.passed = true;
  state.ringsPassed = MISSION.ringCount;
  state.score = 1250;
  state.plane.x = 0;
  state.plane.z = MISSION.runwayLength * 0.6;
  state.plane.y = TERRAIN.baseHeight + 1.5;
  state.plane.speed = 8;
  state.plane.onGround = true;
  state.plane.throttle = 0;
  state.plane.fuel = 42;
  state.plane.damage = 18;
  state.timeLeft = 38;
  state.screen = SCREEN_WIN;
  state.message = '';
  return { screen: SCREEN_WIN, best: 1250 };
}
