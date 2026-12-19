// Deterministic, real game-state scenes for ?shot=start|play|end|damage&seed=N.
// Each scene uses the same world and renderer as normal play; no image assets are involved.
import { DRONE, MISSION, RING } from './config.js';
import { gradeLanding, recoveryBonus, weatherWhiteoutAt,
  SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';

function clearTransient(state) {
  state.tracers.length = 0;
  state.damageNumbers.length = 0;
  state.particles.length = 0;
  state.message = '';
  state.messageTimer = 0;
}

function stageStart(world) {
  const state = world.state;
  const p = state.plane;
  clearTransient(state);
  p.x = 0; p.z = 46; p.y = world.terrainHeightAt(0, 46) + 1.5;
  p.speed = 22; p.heading = 0; p.pitch = 0; p.roll = 0;
  p.throttle = 0.28; p.fuel = 94; p.damage = 0; p.vy = 0;
  p.onGround = true; p.crashed = false; p.stall = false;
  state.elapsed = 3.2; state.timeLeft = MISSION.timeLimit;
  state.weather.whiteout = weatherWhiteoutAt(state.elapsed); state.weather.flareTimer = 0;
  state.score = 0; state.ringsPassed = 0;
  state.drone.active = false; state.drone.destroyed = false; state.drone.hp = DRONE.maxHp;
  state.screen = SCREEN_TITLE;
  return { screen: SCREEN_TITLE, best: 0 };
}

function stagePlay(world) {
  const state = world.state;
  const p = state.plane;
  clearTransient(state);
  const first = state.rings[0];
  const target = state.rings[1];
  first.passed = true;
  state.ringsPassed = 1;
  state.score = RING.points;
  p.x = target.x; p.z = target.z - 105; p.y = target.y - 2;
  p.speed = 112; p.heading = 0; p.pitch = 0.04; p.roll = 0.18;
  p.throttle = 0.78; p.fuel = 66; p.damage = 16; p.vy = 0;
  p.onGround = false; p.crashed = false; p.stall = false;
  state.elapsed = 31.5; state.timeLeft = 88.5;
  state.weather.whiteout = weatherWhiteoutAt(state.elapsed); state.weather.flareTimer = 3.2; state.weather.flares = 2;
  state.drone.active = true; state.drone.destroyed = false;
  state.drone.x = p.x + 42; state.drone.y = p.y + 18; state.drone.z = p.z + 58;
  state.drone.hp = 42; state.drone.fireTimer = DRONE.fireInterval;
  state.tracers.push({ x: state.drone.x, y: state.drone.y, z: state.drone.z,
    tx: p.x, ty: p.y, tz: p.z, life: 0.12, maxLife: 0.15 });
  state.damageNumbers.push({ x: p.x + 4, y: p.y + 9, z: p.z + 28,
    amount: 4, life: 1.1, maxLife: 1.2 });
  state.message = 'FLARE DEPLOYED  ·  VISIBILITY RESTORED';
  state.messageTimer = 2.4;
  state.screen = SCREEN_PLAY;
  return { screen: SCREEN_PLAY, best: 0 };
}

function stageEnd(world) {
  const state = world.state;
  const p = state.plane;
  clearTransient(state);
  for (const ring of state.rings) ring.passed = true;
  state.ringsPassed = MISSION.ringCount;
  state.score = RING.points * MISSION.ringCount + 300;
  p.x = 0; p.z = 170; p.y = world.terrainHeightAt(0, 170) + 1.5;
  p.speed = 14; p.heading = 0; p.pitch = 0; p.roll = 0;
  p.throttle = 0.08; p.fuel = 41; p.damage = 22; p.vy = 0;
  p.onGround = true; p.crashed = false; p.stall = false;
  state.elapsed = 76; state.timeLeft = 44;
  state.weather.whiteout = weatherWhiteoutAt(state.elapsed); state.weather.flareTimer = 0; state.weather.flares = 1;
  state.drone.active = false; state.drone.destroyed = true; state.drone.hp = 0;
  state.landed = true;
  state.landingGrade = gradeLanding(p);
  for (let i = 0; i < 6; i += 1) {
    state.particles.push({ x: p.x + 5 + i * 2, y: p.y + 4 + i * 2, z: p.z + 12 + i * 3,
      vx: 0.4, vy: 1.2, vz: 1.5, life: 0.8 + i * 0.1, maxLife: 1.4, kind: 'smoke' });
  }
  state.score += recoveryBonus(state);
  state.screen = SCREEN_WIN;
  return { screen: SCREEN_WIN, best: state.score };
}

function stageDamage(world) {
  const staged = stagePlay(world);
  const state = world.state;
  const p = state.plane;
  p.damage = 68; p.fuel = 31; p.speed = 88; p.throttle = 0.42;
  state.elapsed = 73; state.timeLeft = 47; state.score = RING.points;
  state.weather.whiteout = weatherWhiteoutAt(state.elapsed); state.weather.flareTimer = 0.55; state.weather.flares = 1;
  state.message = 'HULL DAMAGE  ·  LANDING ADVISED';
  state.messageTimer = 3;
  state.damageNumbers.push({ x: p.x - 5, y: p.y + 12, z: p.z + 24,
    amount: 5, life: 1.1, maxLife: 1.2 });
  return staged;
}

export function stageShot(name, world) {
  world.reset();
  if (name === 'start') return stageStart(world);
  if (name === 'end') return stageEnd(world);
  if (name === 'damage') return stageDamage(world);
  return stagePlay(world);
}
