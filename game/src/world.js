// Fixed-step flight and the storm-gate / raider / runway mission.
import { FLIGHT, GATE_LAYOUT, LIMIT, RAIDER, RUNWAY } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

export const EVENT_GATE = 1;
export const EVENT_FIRE = 2;
export const EVENT_HIT = 4;
export const EVENT_DECOY = 8;
export const EVENT_RAIDER_DOWN = 16;
export const EVENT_STALL = 32;
export const EVENT_WIN = 64;
export const EVENT_CRASH = 128;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function gradeLanding(plane, sink) {
  if (plane.hull >= 80 && plane.speed <= 82 && sink <= 8 && Math.abs(plane.roll) <= 0.2) return 'A';
  if (plane.hull >= 55 && plane.speed <= 98 && sink <= 15 && Math.abs(plane.roll) <= 0.35) return 'B';
  return 'C';
}

export function createWorld(seed = 1) {
  const layoutRandom = createRandom(seed);
  const layout = GATE_LAYOUT.map((gate) => ({
    ...gate,
    x: gate.x + (layoutRandom() - 0.5) * 24,
    y: gate.y + (layoutRandom() - 0.5) * 12,
  }));
  const encounterSeed = Math.floor(layoutRandom() * 4294967296);
  let random = createRandom(encounterSeed);
  let shotCooldown = 0;
  let decoyCooldown = 0;
  let fuelWarning = false;
  const plane = {};
  const gates = layout.map((gate) => ({ ...gate, passed: false }));
  const raider = {};
  const tracers = [];
  const numbers = [];
  const state = {
    seed, plane, gates, raider, tracers, numbers,
    screen: SCREEN_TITLE, elapsed: 0, timeLeft: LIMIT, gateIndex: 0,
    score: 0, events: 0, notice: '', noticeTimer: 0, banner: '',
    bannerSub: '', bannerTimer: 0, decoyTime: 0, decoyReady: true,
    landingGrade: '', landingSink: 0, overReason: '',
  };

  function reset() {
    random = createRandom(encounterSeed);
    shotCooldown = 0;
    decoyCooldown = 0;
    fuelWarning = false;
    Object.assign(plane, {
      x: 0, y: 108, z: 0, speed: 105, heading: 0, pitch: 0, roll: 0,
      throttle: 0.7, vy: 0, fuel: 76, hull: 100, stall: false, crashed: false,
    });
    for (let i = 0; i < gates.length; i += 1) Object.assign(gates[i], layout[i], { passed: false });
    Object.assign(raider, { x: 0, y: 0, z: 0, hp: RAIDER.maxHp, active: false, down: false, fireTimer: RAIDER.interval });
    tracers.length = 0;
    numbers.length = 0;
    Object.assign(state, {
      screen: SCREEN_TITLE, elapsed: 0, timeLeft: LIMIT, gateIndex: 0,
      score: 0, events: 0, notice: 'HOLD THE CORRIDOR', noticeTimer: 3,
      banner: '', bannerSub: '', bannerTimer: 0, decoyTime: 0, decoyReady: true,
      landingGrade: '', landingSink: 0, overReason: '',
    });
  }

  function notice(text, duration = 2.4) {
    state.notice = text;
    state.noticeTimer = duration;
  }

  function banner(text, sub, duration = 2.8) {
    state.banner = text;
    state.bannerSub = sub;
    state.bannerTimer = duration;
  }

  function addTracer(x, y, z, tx, ty, tz, friendly) {
    tracers.push({ x, y, z, tx, ty, tz, friendly, life: 0.42, maxLife: 0.42 });
  }

  function addNumber(x, y, z, amount, friendly) {
    numbers.push({ x, y, z, amount, friendly, life: 1.3, maxLife: 1.3 });
  }

  function fail(reason, crashed = true) {
    if (state.screen !== SCREEN_PLAY) return;
    plane.crashed = crashed;
    state.screen = SCREEN_OVER;
    state.overReason = reason;
    state.events |= EVENT_CRASH;
    banner('SIGNAL LOST', reason, 10);
  }

  function finish(sink) {
    state.landingGrade = gradeLanding(plane, sink);
    state.landingSink = sink;
    state.score += 500 + Math.round(state.timeLeft * 8 + plane.fuel * 4 + plane.hull * 5);
    state.screen = SCREEN_WIN;
    state.events |= EVENT_WIN;
    banner('RUNWAY SECURED', 'INTERCEPT COMPLETE', 10);
  }

  function activateRaider() {
    const sin = Math.sin(plane.heading), cos = Math.cos(plane.heading);
    Object.assign(raider, {
      x: plane.x + sin * 185 + cos * 28,
      y: plane.y + 12,
      z: plane.z + cos * 185 - sin * 28,
      active: true, fireTimer: RAIDER.interval,
    });
    banner('RAIDER ON SCOPE', 'HOLD F TO FIRE · DEFEND THE COAST', 3.2);
  }

  function checkGate(previousZ) {
    if (state.gateIndex >= gates.length) return;
    const gate = gates[state.gateIndex];
    if ((previousZ - gate.z) * (plane.z - gate.z) > 0) return;
    if (Math.abs(plane.z - previousZ) < 0.00001) return;
    const horizontal = (plane.x - gate.x) / gate.rx;
    const vertical = (plane.y - gate.y) / gate.ry;
    if (horizontal * horizontal + vertical * vertical > 1) {
      notice('GATE MISSED · TURN BACK THROUGH THE RING', 4);
      return;
    }
    gate.passed = true;
    state.gateIndex += 1;
    state.score += 250;
    state.events |= EVENT_GATE;
    if (state.gateIndex === 3) activateRaider();
    else banner('GATE 0' + state.gateIndex + ' CLEARED', 'HOLD THE STORM CORRIDOR', 2.2);
  }

  function fire() {
    shotCooldown = RAIDER.interval;
    state.events |= EVENT_FIRE;
    const sin = Math.sin(plane.heading), cos = Math.cos(plane.heading);
    const x = plane.x + sin * 12, y = plane.y + 1, z = plane.z + cos * 12;
    const dx = raider.x - x, dy = raider.y - y, dz = raider.z - z;
    const ahead = dx * sin + dz * cos;
    const side = Math.abs(dx * cos - dz * sin);
    const locked = raider.active && ahead > 0 && ahead < RAIDER.range &&
      side < ahead * 0.4 + 16 && Math.abs(dy) < ahead * 0.3 + 22;
    if (!locked) {
      addTracer(x, y, z, x + sin * RAIDER.range, y + Math.sin(plane.pitch) * RAIDER.range * 0.6,
        z + cos * RAIDER.range, true);
      if (raider.active) notice('BANK TOWARD THE RAIDER TO LOCK', 1.4);
      return;
    }
    addTracer(x, y, z, raider.x, raider.y, raider.z, true);
    const damage = 20 + Math.floor(random() * 3);
    raider.hp = Math.max(0, raider.hp - damage);
    addNumber(raider.x, raider.y + 7, raider.z, damage, true);
    if (raider.hp <= 0) {
      raider.active = false;
      raider.down = true;
      state.score += 500;
      state.events |= EVENT_RAIDER_DOWN;
      banner('RAIDER DISABLED', 'PREPARE FOR RUNWAY 04', 3.4);
    }
  }

  function releaseDecoy() {
    if (decoyCooldown > 0) { notice('DECOY RECHARGING', 1.5); return; }
    if (plane.fuel < 6) { notice('NOT ENOUGH FUEL FOR DECOY', 1.8); return; }
    if (!raider.active) { notice('NO RAIDER IN RANGE', 1.5); return; }
    plane.fuel -= 6;
    state.decoyTime = 3.5;
    decoyCooldown = 8;
    state.events |= EVENT_DECOY;
    notice('DECOY ACTIVE · RAIDER AIM DISRUPTED', 2.5);
  }

  function updateRaider(dt) {
    if (!raider.active) return;
    const sin = Math.sin(plane.heading), cos = Math.cos(plane.heading);
    const sway = Math.sin(state.elapsed * 1.7 + seed) * 14;
    const targetX = plane.x + sin * 185 + cos * (28 + sway);
    const targetZ = plane.z + cos * 185 - sin * (28 + sway);
    const follow = Math.min(1, dt * 2.5);
    raider.x += (targetX - raider.x) * follow;
    raider.y += (plane.y + 12 + Math.sin(state.elapsed * 2.2) * 5 - raider.y) * follow;
    raider.z += (targetZ - raider.z) * follow;
    raider.fireTimer -= dt;
    if (raider.fireTimer > 0) return;
    raider.fireTimer += RAIDER.interval;
    const chance = state.decoyTime > 0 ? 0.12 : (Math.abs(plane.roll) > 0.42 ? 0.38 : 0.62);
    const hit = random() < chance;
    const tx = plane.x + (hit ? 0 : (random() - 0.5) * 65);
    const ty = plane.y + (hit ? 0 : 12 + random() * 18);
    const tz = plane.z + (hit ? 0 : (random() - 0.5) * 35);
    addTracer(raider.x, raider.y, raider.z, tx, ty, tz, false);
    if (hit) {
      const damage = 6 + Math.floor(random() * 5);
      plane.hull = Math.max(0, plane.hull - damage);
      addNumber(plane.x + 7, plane.y + 10, plane.z + 24, damage, false);
      state.events |= EVENT_HIT;
      if (plane.hull <= 0) fail('AIRFRAME LOST TO RAIDER FIRE');
    }
  }

  function updateEffects(dt) {
    for (let i = tracers.length - 1; i >= 0; i -= 1) {
      tracers[i].life -= dt;
      if (tracers[i].life <= 0) tracers.splice(i, 1);
    }
    for (let i = numbers.length - 1; i >= 0; i -= 1) {
      numbers[i].life -= dt;
      numbers[i].y += dt * 9;
      if (numbers[i].life <= 0) numbers.splice(i, 1);
    }
    state.noticeTimer = Math.max(0, state.noticeTimer - dt);
    state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    state.decoyTime = Math.max(0, state.decoyTime - dt);
  }

  function step(dt, controls) {
    if (state.screen !== SCREEN_PLAY || dt <= 0) return;
    state.events = 0;
    state.elapsed += dt;
    state.timeLeft = Math.max(0, LIMIT - state.elapsed);
    shotCooldown = Math.max(0, shotCooldown - dt);
    decoyCooldown = Math.max(0, decoyCooldown - dt);
    state.decoyReady = decoyCooldown === 0;
    updateEffects(dt);
    if (state.timeLeft <= 0) { fail('INTERCEPT WINDOW CLOSED', false); return; }

    if (controls.decoy) releaseDecoy();
    if (controls.fire && shotCooldown <= 0) fire();
    plane.throttle = plane.fuel > 0 ? clamp(controls.throttle, 0, 1) : 0;
    if (plane.fuel > 0) {
      plane.fuel = Math.max(0, plane.fuel - (0.18 + plane.throttle * 0.72) * dt);
      if (plane.fuel === 0 && !fuelWarning) {
        fuelWarning = true;
        notice('FUEL EXHAUSTED · GLIDE TO THE RUNWAY', 5);
      }
    }
    const pitchInput = clamp(controls.pitch, -1, 1);
    const rollInput = clamp(controls.roll, -1, 1);
    plane.pitch += (pitchInput * 0.32 - plane.pitch) * Math.min(1, dt * 2.8);
    plane.roll += (rollInput * 0.68 - plane.roll) * Math.min(1, dt * 3.2);
    const thrust = plane.throttle * 22;
    const drag = 0.0014 * plane.speed * plane.speed + Math.abs(plane.roll) * 1.8;
    plane.speed = clamp(plane.speed + (thrust - drag - Math.sin(plane.pitch) * 4) * dt, 0, FLIGHT.maxSpeed);
    plane.heading = wrap(plane.heading + Math.sin(plane.roll) * 0.84 * clamp(plane.speed / 85, 0.25, 1) * dt);
    const stalled = plane.speed < FLIGHT.stallSpeed;
    if (stalled && !plane.stall) {
      state.events |= EVENT_STALL;
      notice('STALL · LOWER THE NOSE AND ADD POWER', 3);
    }
    plane.stall = stalled;
    const deficit = clamp((FLIGHT.stallSpeed + 5 - plane.speed) / (FLIGHT.stallSpeed + 5), 0, 1);
    const targetVy = Math.sin(plane.pitch) * plane.speed * 0.75 - 0.8 - deficit * 24 - Math.abs(plane.roll) * 2;
    plane.vy += (targetVy - plane.vy) * Math.min(1, dt * 2.5);
    const previousZ = plane.z;
    const horizontalSpeed = plane.speed * Math.cos(plane.pitch);
    plane.x += Math.sin(plane.heading) * horizontalSpeed * dt;
    plane.z += Math.cos(plane.heading) * horizontalSpeed * dt;
    plane.y += plane.vy * dt;
    if (plane.y > 340) { plane.y = 340; plane.vy = Math.min(0, plane.vy); }

    if (plane.y <= FLIGHT.clearance) {
      const sink = Math.max(0, -plane.vy);
      const onRunway = Math.abs(plane.x - RUNWAY.x) <= RUNWAY.width / 2 &&
        plane.z >= RUNWAY.start && plane.z <= RUNWAY.end;
      const complete = state.gateIndex === gates.length && raider.down;
      plane.y = FLIGHT.clearance;
      if (!onRunway) { fail('IMPACT WITH THE STORM SEA'); return; }
      if (!complete) { fail('MISSION OBJECTIVES INCOMPLETE'); return; }
      if (plane.speed > FLIGHT.landingSpeed || sink > FLIGHT.landingSink ||
          Math.abs(plane.roll) > 0.5 || Math.cos(plane.heading) < 0.7) {
        fail('UNSTABLE TOUCHDOWN'); return;
      }
      finish(sink);
      return;
    }
    checkGate(previousZ);
    updateRaider(dt);
  }

  reset();
  return { state, reset, step };
}
