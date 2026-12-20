// Seeded stills use the same world data and renderer as a real flight.
import { DRONE, RUNWAY } from './config.js';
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
    Object.assign(plane, { x: RUNWAY.x, y: RUNWAY.y + 3, z: RUNWAY.start + 260,
      speed: 73, heading: 0, pitch: 0, roll: 0, throttle: 0.23, vy: -5, fuel: 42, hull: 86 });
    for (const pod of state.pods) pod.collected = true;
    state.podIndex = 3;
    Object.assign(state.drone, { active: false, down: true, hp: 0 });
    Object.assign(state, { screen: SCREEN_WIN, elapsed: 62.4, timeLeft: 47.6,
      landingGrade: 'A', landingSink: 5, score: 3269 });
    return;
  }
  const target = state.pods[2];
  Object.assign(plane, { x: target.x - 12, y: target.y + 8, z: target.z - 270,
    speed: 109, heading: 0.02, pitch: 0.01, roll: -0.09, throttle: 0.74,
    vy: 0, fuel: 67, hull: 86 });
  state.pods[0].collected = true;
  state.pods[1].collected = true;
  state.podIndex = 2;
  Object.assign(state.drone, { active: true, down: false, hp: 95,
    x: plane.x + 55, y: plane.y + 18, z: plane.z + 240, fireTimer: DRONE.interval * 0.5 });
  Object.assign(state, { screen: SCREEN_PLAY, elapsed: 28.8, timeLeft: 81.2, score: 500,
    banner: 'SALVAGE IN SIGHT', bannerSub: 'HOLD E TO RECOVER · F TO FIRE', bannerTimer: 2 });
  state.tracers.push({ x: plane.x, y: plane.y + 1, z: plane.z + 12,
    tx: state.drone.x, ty: state.drone.y, tz: state.drone.z,
    friendly: true, life: 0.32, maxLife: 0.42 });
  state.numbers.push({ x: state.drone.x + 10, y: state.drone.y + 12, z: state.drone.z,
    amount: 22, friendly: true, life: 1.1, maxLife: 1.3 });
  if (name === 'damage') {
    plane.hull = 38;
    plane.fuel = 29;
    state.drone.hp = 60;
    state.banner = 'AIRFRAME HIT';
    state.bannerSub = 'BANK OR RELEASE A DECOY';
    state.tracers.push({ x: state.drone.x, y: state.drone.y, z: state.drone.z,
      tx: plane.x, ty: plane.y + 2, tz: plane.z + 15,
      friendly: false, life: 0.38, maxLife: 0.42 });
    state.numbers.push({ x: plane.x + 8, y: plane.y + 13, z: plane.z + 35,
      amount: 9, friendly: false, life: 1.1, maxLife: 1.3 });
  }
}
