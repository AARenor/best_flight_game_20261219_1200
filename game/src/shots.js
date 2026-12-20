// Frozen, seeded scenes use the same world data and renderer as a real flight.
import { RAIDER, RUNWAY } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';

export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  const plane = state.plane;
  if (name === 'start') {
    state.screen = SCREEN_TITLE;
    state.elapsed = 3.2;
    plane.roll = -0.07;
    return;
  }
  if (name === 'end') {
    Object.assign(plane, { x: 0, y: 3, z: RUNWAY.start + 180, speed: 73, heading: 0,
      pitch: 0, roll: 0, throttle: 0.23, vy: -5, fuel: 42, hull: 86 });
    for (const gate of state.gates) gate.passed = true;
    state.gateIndex = 3;
    Object.assign(state.raider, { active: false, down: true, hp: 0 });
    Object.assign(state, { screen: SCREEN_WIN, elapsed: 51.4, timeLeft: 58.6,
      landingGrade: 'A', landingSink: 5, score: 3269 });
    return;
  }
  Object.assign(plane, { x: -6, y: 112, z: 1400, speed: 109, heading: 0.02,
    pitch: 0.01, roll: -0.09, throttle: 0.74, vy: 0, fuel: 57, hull: 86 });
  for (const gate of state.gates) gate.passed = true;
  state.gateIndex = 3;
  Object.assign(state.raider, { active: true, down: false, hp: 56,
    x: 35, y: 126, z: 1588, fireTimer: RAIDER.interval * 0.5 });
  Object.assign(state, { screen: SCREEN_PLAY, elapsed: 23.8, timeLeft: 86.2, score: 750,
    banner: 'RAIDER ON SCOPE', bannerSub: 'GATES 03 / 03 · HOLD F TO FIRE', bannerTimer: 2 });
  state.tracers.push({ x: plane.x, y: plane.y + 1, z: plane.z + 12,
    tx: state.raider.x, ty: state.raider.y, tz: state.raider.z,
    friendly: true, life: 0.32, maxLife: 0.42 });
  state.numbers.push({ x: state.raider.x + 10, y: state.raider.y + 12, z: state.raider.z,
    amount: 22, friendly: true, life: 1.1, maxLife: 1.3 });
  if (name === 'damage') {
    plane.hull = 38;
    plane.fuel = 29;
    state.raider.hp = 34;
    state.banner = 'AIRFRAME HIT';
    state.bannerSub = 'BANK OR RELEASE A DECOY';
    state.tracers.push({ x: state.raider.x, y: state.raider.y, z: state.raider.z,
      tx: plane.x, ty: plane.y + 2, tz: plane.z + 15,
      friendly: false, life: 0.38, maxLife: 0.42 });
    state.numbers.push({ x: plane.x + 8, y: plane.y + 13, z: plane.z + 35,
      amount: 9, friendly: false, life: 1.1, maxLife: 1.3 });
  }
}
