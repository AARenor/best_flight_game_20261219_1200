// Deterministic, real game-state scenes for ?shot=start|play|end|damage&seed=N.
// Each scene uses the same world and renderer as normal play; no image assets.
import { MISSION, RAIDER } from './config.js';
import { gradeLanding, recoveryBonus, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';

function placeBeforeGate(world, gate, distance, heading, verticalOffset) {
  const p = world.state.plane;
  p.heading = heading;
  p.x = gate.x - Math.sin(heading) * distance;
  p.z = gate.z - Math.cos(heading) * distance;
  p.y = gate.y + verticalOffset;
}

function stageStart(world) {
  world.reset();
  const state = world.state;
  const p = state.plane;
  p.x = 0; p.z = 35; p.y = world.terrainHeightAt(0, 35) + 2;
  p.speed = 18; p.heading = 0; p.pitch = 0; p.roll = 0; p.throttle = 0.28;
  p.battery = 96; p.heat = 22; p.hull = 100; p.damage = 0; p.vy = 0;
  p.onGround = true; p.crashed = false; p.stall = false;
  state.elapsed = 3.2; state.timeLeft = MISSION.timeLimit;
  state.score = 0; state.gatesPassed = 0; state.coolant = 3;
  state.raider.active = false; state.raider.destroyed = false; state.raider.hp = RAIDER.maxHp;
  state.screen = SCREEN_TITLE;
  return { screen: SCREEN_TITLE, best: 0 };
}

function stagePlay(world) {
  world.reset();
  const state = world.state;
  const p = state.plane;
  const target = state.gates[1];
  state.gates[0].passed = true;
  state.gatesPassed = 1; state.score = 200;
  placeBeforeGate(world, target, 150, 0.18, -20);
  p.speed = 112; p.pitch = 0.02; p.roll = -0.12; p.throttle = 0.72;
  p.battery = 64; p.heat = 46; p.hull = 82; p.damage = 18; p.vy = 1;
  p.onGround = false; p.crashed = false; p.stall = false;
  state.elapsed = 28.4; state.timeLeft = 91.6; state.coolant = 2;
  state.raider.active = true; state.raider.destroyed = false; state.raider.hp = 34;
  state.raider.x = p.x + Math.sin(p.heading) * 100 + Math.cos(p.heading) * 35;
  state.raider.z = p.z + Math.cos(p.heading) * 100 - Math.sin(p.heading) * 35;
  state.raider.y = p.y + 20; state.raider.fireTimer = RAIDER.fireInterval;
  state.tracers.push({ x: state.raider.x, y: state.raider.y, z: state.raider.z,
    tx: p.x, ty: p.y, tz: p.z, life: 0.18, maxLife: 0.22, friendly: false });
  state.damageNumbers.push({ x: state.raider.x, y: state.raider.y + 10, z: state.raider.z,
    amount: 24, kind: 'hit', life: 1.1, maxLife: 1.25 });
  state.message = 'THERMAL 02 AHEAD  //  SOLAR +30'; state.messageTimer = 2.4;
  state.screen = SCREEN_PLAY;
  return { screen: SCREEN_PLAY, best: 0 };
}

function stageDamage(world) {
  world.reset();
  const state = world.state;
  const p = state.plane;
  const target = state.gates[2];
  state.gates[0].passed = true; state.gates[1].passed = true;
  state.gatesPassed = 2; state.score = 400;
  placeBeforeGate(world, target, 140, -0.22, -12);
  p.speed = 86; p.pitch = -0.04; p.roll = 0.22; p.throttle = 0.9;
  p.battery = 31; p.heat = 88; p.hull = 46; p.damage = 54; p.vy = -2;
  p.onGround = false; p.crashed = false; p.stall = false;
  state.elapsed = 47.8; state.timeLeft = 72.2; state.coolant = 1; state.ventTimer = 0;
  state.raider.active = true; state.raider.destroyed = false; state.raider.hp = 22;
  state.raider.x = p.x + Math.sin(p.heading) * 85 + Math.cos(p.heading) * 42;
  state.raider.z = p.z + Math.cos(p.heading) * 85 - Math.sin(p.heading) * 42;
  state.raider.y = p.y + 16; state.raider.fireTimer = RAIDER.fireInterval;
  state.tracers.push({ x: state.raider.x, y: state.raider.y, z: state.raider.z,
    tx: p.x, ty: p.y, tz: p.z, life: 0.2, maxLife: 0.22, friendly: false });
  state.damageNumbers.push({ x: p.x + 12, y: p.y + 22, z: p.z + 35,
    amount: 7, kind: 'damage', life: 1.15, maxLife: 1.25 });
  world.spawnParticles(p.x, p.y, p.z, 12, 'smoke');
  state.message = 'HEAT CRITICAL  //  E TO VENT'; state.messageTimer = 2.5;
  state.screen = SCREEN_PLAY;
  return { screen: SCREEN_PLAY, best: 0 };
}

function stageEnd(world) {
  world.reset();
  const state = world.state;
  const p = state.plane;
  for (const gate of state.gates) gate.passed = true;
  state.gatesPassed = MISSION.gateCount; state.score = 600;
  p.x = 0; p.z = 1000; p.y = world.terrainHeightAt(0, 1000) + 2;
  p.speed = 32; p.heading = 0; p.pitch = 0; p.roll = 0; p.throttle = 0.12;
  p.battery = 58; p.heat = 34; p.hull = 88; p.damage = 12; p.vy = 0;
  p.onGround = true; p.crashed = false; p.stall = false;
  state.elapsed = 64.2; state.timeLeft = 55.8; state.coolant = 2;
  state.landed = true; state.landingGrade = gradeLanding(p);
  state.score += recoveryBonus(state);
  state.raider.active = false; state.raider.destroyed = true; state.raider.hp = 0;
  state.message = ''; state.messageTimer = 0; state.screen = SCREEN_WIN;
  return { screen: SCREEN_WIN, best: state.score };
}

export function stageShot(name, world) {
  if (name === 'play') return stagePlay(world);
  if (name === 'end') return stageEnd(world);
  if (name === 'damage') return stageDamage(world);
  return stageStart(world);
}
