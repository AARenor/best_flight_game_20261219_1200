// Staged views use the same world and renderer as a flight, without advancing
// the simulation or depending on real-time input.
import { DRONE, MISSION } from './config.js';
import { gradeLanding, recoveryBonus, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';

function stageStart(world) {
  world.reset();
  const state = world.state;
  const p = state.plane;
  p.x = 0;
  p.z = 8;
  p.y = world.terrainHeightAt(p.x, p.z) + 3;
  p.speed = 0;
  p.heading = 0;
  p.pitch = 0;
  p.roll = 0;
  p.throttle = 0;
  p.vy = 0;
  p.fuel = 100;
  p.hull = 100;
  p.onGround = true;
  p.stall = false;
  p.crashed = false;
  state.screen = SCREEN_TITLE;
  return { screen: SCREEN_TITLE, best: 0 };
}

function stagePlay(world) {
  world.reset();
  const state = world.state;
  const p = state.plane;
  p.x = -28;
  p.z = 480;
  p.y = 70;
  p.speed = 94;
  p.heading = 0.03;
  p.pitch = 0.02;
  p.roll = -0.07;
  p.throttle = 0.72;
  p.vy = 0.5;
  p.fuel = 78;
  p.hull = 88;
  p.onGround = false;
  p.stall = false;
  p.crashed = false;
  state.phase = 1;
  state.gauge.passed = true;
  state.surveyProgress = 1;
  state.canisters = 2;
  state.elapsed = 24.5;
  state.timeLeft = MISSION.timeLimit - state.elapsed;
  state.score = 350;
  const drone = state.drone;
  drone.x = p.x + 54;
  drone.y = p.y + 46;
  drone.z = p.z + 185;
  drone.hp = 42;
  drone.active = true;
  drone.destroyed = false;
  drone.fireTimer = DRONE.fireInterval * 0.5;
  state.tracers.push({ x: p.x, y: p.y + 4, z: p.z + 12,
    tx: drone.x, ty: drone.y, tz: drone.z, life: 0.16, maxLife: 0.22, friendly: true });
  state.damageNumbers.push({ x: drone.x, y: drone.y + 14, z: drone.z,
    amount: 18, kind: 'friendly', life: 1.05, maxLife: 1.25 });
  state.message = 'PONTOON IN SIGHT';
  state.messageTimer = 2;
  state.screen = SCREEN_PLAY;
  return { screen: SCREEN_PLAY, best: 0 };
}

function stageDamage(world) {
  world.reset();
  const state = world.state;
  const p = state.plane;
  p.x = -35;
  p.z = 455;
  p.y = 70;
  p.speed = 99;
  p.heading = 0.02;
  p.pitch = -0.03;
  p.roll = 0.16;
  p.throttle = 0.82;
  p.vy = -1;
  p.fuel = 49;
  p.hull = 43;
  p.onGround = false;
  p.stall = false;
  p.crashed = false;
  state.phase = 1;
  state.gauge.passed = true;
  state.surveyProgress = 1;
  state.canisters = 1;
  state.elapsed = 58.2;
  state.timeLeft = MISSION.timeLimit - state.elapsed;
  state.score = 350;
  const drone = state.drone;
  drone.x = p.x + 55;
  drone.y = p.y + 46;
  drone.z = p.z + 180;
  drone.hp = 25;
  drone.active = true;
  drone.destroyed = false;
  drone.fireTimer = DRONE.fireInterval * 0.5;
  state.tracers.push({ x: drone.x, y: drone.y, z: drone.z,
    tx: p.x, ty: p.y, tz: p.z, life: 0.19, maxLife: 0.22, friendly: false });
  state.damageNumbers.push({ x: p.x + 6, y: p.y + 14, z: p.z + 24,
    amount: 7, kind: 'damage', life: 1.1, maxLife: 1.25 });
  state.message = 'AIRFRAME HIT';
  state.messageTimer = 2;
  state.screen = SCREEN_PLAY;
  return { screen: SCREEN_PLAY, best: 0 };
}

function stageEnd(world) {
  world.reset();
  const state = world.state;
  const p = state.plane;
  p.x = 0;
  p.z = MISSION.finishRunway.start + 65;
  p.y = world.terrainHeightAt(p.x, p.z) + 3;
  p.speed = 28;
  p.heading = 0;
  p.pitch = 0;
  p.roll = 0;
  p.throttle = 0.12;
  p.vy = -0.3;
  p.fuel = 38;
  p.hull = 88;
  p.onGround = true;
  p.stall = false;
  p.crashed = false;
  state.phase = 3;
  state.gauge.passed = true;
  state.target.passed = true;
  state.surveyProgress = 1;
  state.canisters = 1;
  state.dropResult = 'success';
  state.elapsed = 76.4;
  state.timeLeft = MISSION.timeLimit - state.elapsed;
  state.drone.active = false;
  state.drone.destroyed = true;
  state.drone.hp = 0;
  state.landingGrade = gradeLanding(p);
  state.timeBonus = recoveryBonus(state);
  state.score = 1200 + state.timeBonus;
  state.screen = SCREEN_WIN;
  return { screen: SCREEN_WIN, best: state.score };
}

export function stageShot(name, world) {
  if (name === 'play') return stagePlay(world);
  if (name === 'damage') return stageDamage(world);
  if (name === 'end') return stageEnd(world);
  return stageStart(world);
}
