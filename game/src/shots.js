// Deterministic, real game-state scenes for ?shot=start|play|end|damage&seed=N.
// Each scene uses the same world and renderer as normal play; no image assets.
import { MISSION, RAIDER } from './config.js';
import { gradeLanding, recoveryBonus, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, SCREEN_OVER } from './world.js';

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
  state.score = 0; state.gatesPassed = 0; state.coolant = 3; state.ice = 0;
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
  state.elapsed = 28.4; state.timeLeft = 91.6; state.coolant = 2; state.ice = 34;
  state.raider.active = true; state.raider.destroyed = false; state.raider.hp = 34;
  state.raider.x = p.x + Math.sin(p.heading) * 100 + Math.cos(p.heading) * 35;
  state.raider.z = p.z + Math.cos(p.heading) * 100 - Math.sin(p.heading) * 35;
  state.raider.y = p.y + 20; state.raider.fireTimer = RAIDER.fireInterval;
  state.tracers.push({ x: state.raider.x, y: state.raider.y, z: state.raider.z,
    tx: p.x, ty: p.y, tz: p.z, life: 0.18, maxLife: 0.22, friendly: false });
  state.damageNumbers.push({ x: state.raider.x, y: state.raider.y + 10, z: state.raider.z,
    amount: 24, kind: 'hit', life: 1.1, maxLife: 1.25 });
  state.message = 'BEACON 02 AHEAD  //  150M'; state.messageTimer = 2.4;
  state.bigText = 'HALFWAY'; state.bigSubtext = '+200 PTS  //  FUEL +30';
  state.bigTextColor = '#00ffcc'; state.bigTextTimer = 1.8;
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
  placeBeforeGate(world, target, 120, -0.15, -15);
  p.speed = 98; p.pitch = -0.04; p.roll = 0.2; p.throttle = 0.85;
  p.battery = 38; p.heat = 78; p.hull = 45; p.damage = 55; p.vy = -2;
  p.onGround = false; p.crashed = false; p.stall = false;
  state.elapsed = 65.2; state.timeLeft = 54.8; state.coolant = 1; state.ice = 72;
  state.raider.active = true; state.raider.destroyed = false; state.raider.hp = 12;
  state.raider.x = p.x + Math.sin(p.heading) * 80 + Math.cos(p.heading) * 40;
  state.raider.z = p.z + Math.cos(p.heading) * 80 - Math.sin(p.heading) * 40;
  state.raider.y = p.y + 15; state.raider.fireTimer = RAIDER.fireInterval * 0.5;
  state.tracers.push({ x: state.raider.x, y: state.raider.y, z: state.raider.z,
    tx: p.x, ty: p.y, tz: p.z, life: 0.2, maxLife: 0.22, friendly: false });
  state.damageNumbers.push({ x: p.x, y: p.y + 8, z: p.z,
    amount: 7, kind: 'hit', life: 1.0, maxLife: 1.25 });
  state.message = 'ICE CRITICAL // DESCEND OR VENT'; state.messageTimer = 2.0;
  state.bigText = 'HULL HIT'; state.bigSubtext = '-7 AIRFRAME';
  state.bigTextColor = '#ff4444'; state.bigTextTimer = 1.5;
  state.screen = SCREEN_PLAY;
  return { screen: SCREEN_PLAY, best: 0 };
}

function stageEnd(world) {
  world.reset();
  const state = world.state;
  const p = state.plane;
  for (const gate of state.gates) gate.passed = true;
  state.gatesPassed = MISSION.gateCount; state.score = 600;
  const runway = MISSION.finishRunway;
  const midZ = (runway.start + runway.end) / 2;
  p.x = 0; p.z = runway.start + 60; p.y = world.terrainHeightAt(0, p.z) + 1.5;
  p.speed = 42; p.heading = 0; p.pitch = -0.02; p.roll = 0; p.throttle = 0.15;
  p.battery = 22; p.heat = 30; p.hull = 88; p.damage = 12; p.vy = -0.5;
  p.onGround = true; p.crashed = false; p.stall = false;
  state.elapsed = 102.5; state.timeLeft = 17.5; state.coolant = 0; state.ice = 5;
  state.raider.active = false; state.raider.destroyed = true; state.raider.hp = 0;
  state.landed = true; state.landingGrade = gradeLanding(p);
  state.timeBonus = recoveryBonus(state);
  state.score += state.timeBonus;
  state.screen = SCREEN_WIN;
  state.bigText = 'TOUCHDOWN'; state.bigSubtext = 'GRADE ' + state.landingGrade + '  //  +' + state.timeBonus;
  state.bigTextColor = '#44ff88'; state.bigTextTimer = 2.5;
  return { screen: SCREEN_WIN, best: 0 };
}

export function stageShot(name, world) {
  if (name === 'play') return stagePlay(world);
  if (name === 'end') return stageEnd(world);
  if (name === 'damage') return stageDamage(world);
  return stageStart(world);
}
