// Fixed-step flight, salvage recovery, rival drone and mesa runway mission.
import { DRONE, FLIGHT, LIMIT, POD_LAYOUT, RUNWAY } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

export const EVENT_RECOVERY = 1;
export const EVENT_FIRE = 2;
export const EVENT_HIT = 4;
export const EVENT_DECOY = 8;
export const EVENT_DRONE_DOWN = 16;
export const EVENT_STALL = 32;
export const EVENT_WIN = 64;
export const EVENT_CRASH = 128;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function groundHeightAt(x, z) {
  const onMesa = Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 + 50 &&
    z >= RUNWAY.start - 80 && z <= RUNWAY.end + 80;
  return onMesa ? RUNWAY.y : 0;
}

export function gradeLanding(plane, sink) {
  if (plane.hull >= 80 && plane.speed <= 82 && sink <= 8 && Math.abs(plane.roll) <= 0.2) return 'A';
  if (plane.hull >= 55 && plane.speed <= 98 && sink <= 15 && Math.abs(plane.roll) <= 0.35) return 'B';
  return 'C';
}

export function createWorld(seed = 1) {
  const layoutRandom = createRandom(seed);
  const layout = POD_LAYOUT.map((pod) => ({
    ...pod,
    x: pod.x + (layoutRandom() - 0.5) * 28,
    y: pod.y + (layoutRandom() - 0.5) * 12,
    z: pod.z + (layoutRandom() - 0.5) * 30,
  }));
  const encounterSeed = Math.floor(layoutRandom() * 4294967296);
  let random = createRandom(encounterSeed);
  let shotCooldown = 0;
  let decoyCooldown = 0;
  let fuelWarning = false;
  let stallWarning = false;
  const plane = {};
  const pods = layout.map((pod) => ({ ...pod, collected: false, progress: 0 }));
  const drone = {};
  const tracers = [];
  const numbers = [];
  const state = {
    seed, plane, pods, drone, tracers, numbers,
    screen: SCREEN_TITLE, elapsed: 0, timeLeft: LIMIT, podIndex: 0,
    score: 0, events: 0, notice: '', noticeTimer: 0, banner: '',
    bannerSub: '', bannerTimer: 0, decoyTime: 0, decoyReady: true,
    landingGrade: '', landingSink: 0, overReason: '',
  };

  function reset() {
    random = createRandom(encounterSeed);
    shotCooldown = 0;
    decoyCooldown = 0;
    fuelWarning = false;
    stallWarning = false;
    Object.assign(plane, {
      x: 0, y: 150, z: 0, speed: 112, heading: 0, pitch: 0, roll: 0,
      throttle: 0.72, vy: 0, fuel: 88, hull: 100, stall: false, crashed: false,
    });
    for (let i = 0; i < pods.length; i += 1) Object.assign(pods[i], layout[i], { collected: false, progress: 0 });
    Object.assign(drone, { x: 58, y: 168, z: 220, hp: DRONE.maxHp, active: true, down: false, fireTimer: DRONE.interval });
    tracers.length = 0;
    numbers.length = 0;
    Object.assign(state, {
      screen: SCREEN_TITLE, elapsed: 0, timeLeft: LIMIT, podIndex: 0,
      score: 0, events: 0, notice: 'RECOVER THE THREE SALVAGE PODS', noticeTimer: 3,
      banner: '', bannerSub: '', bannerTimer: 0, decoyTime: 0, decoyReady: true,
      landingGrade: '', landingSink: 0, overReason: '',
    });
  }

  function notice(text, duration = 2.2) {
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
    banner('FLIGHT ENDED', reason, 10);
  }

  function finish(sink) {
    state.landingGrade = gradeLanding(plane, sink);
    state.landingSink = sink;
    state.score += 500 + Math.round(state.timeLeft * 8 + plane.fuel * 4 + plane.hull * 5);
    state.screen = SCREEN_WIN;
    state.events |= EVENT_WIN;
    banner('SALVAGE DELIVERED', 'MESA RUNWAY 07 · MISSION COMPLETE', 10);
  }

  function recoverPod(dt, controls) {
    if (!controls.tractor || state.podIndex >= pods.length) return;
    const pod = pods[state.podIndex];
    const distance = Math.hypot(plane.x - pod.x, plane.y - pod.y, plane.z - pod.z);
    if (distance > 155) {
      pod.progress = 0;
      notice('MOVE WITHIN 155 M AND HOLD E TO RECOVER', 1.4);
      return;
    }
    pod.progress = Math.min(1, pod.progress + dt / 0.65);
    if (pod.progress < 1) return;
    pod.collected = true;
    state.podIndex += 1;
    state.score += 300;
    state.events |= EVENT_RECOVERY;
    if (state.podIndex === pods.length) {
      banner('ALL PODS SECURED', drone.down ? 'PROCEED TO MESA RUNWAY 07' : 'DISABLE THE RIVAL DRONE', 3.2);
    } else {
      banner('POD 0' + state.podIndex + ' RECOVERED', 'NEXT SALVAGE SIGNAL AHEAD', 2.4);
    }
  }

  function fire() {
    shotCooldown = DRONE.interval;
    state.events |= EVENT_FIRE;
    const sin = Math.sin(plane.heading), cos = Math.cos(plane.heading);
    const x = plane.x + sin * 14, y = plane.y + 2, z = plane.z + cos * 14;
    const dx = drone.x - x, dy = drone.y - y, dz = drone.z - z;
    const ahead = dx * sin + dz * cos;
    const side = Math.abs(dx * cos - dz * sin);
    const locked = drone.active && ahead > 0 && ahead < DRONE.range &&
      side < ahead * 0.75 + 35 && Math.abs(dy) < ahead * 0.5 + 35;
    if (!locked) {
      addTracer(x, y, z, x + sin * DRONE.range, y + Math.sin(plane.pitch) * DRONE.range * 0.6,
        z + cos * DRONE.range, true);
      if (drone.active) notice('CENTER THE DRONE IN THE RETICLE TO FIRE', 1.4);
      return;
    }
    addTracer(x, y, z, drone.x, drone.y, drone.z, true);
    const damage = 25;
    drone.hp = Math.max(0, drone.hp - damage);
    addNumber(drone.x, drone.y + 9, drone.z, damage, true);
    if (drone.hp <= 0) {
      drone.active = false;
      drone.down = true;
      state.score += 500;
      state.events |= EVENT_DRONE_DOWN;
      banner('DRONE DISABLED', state.podIndex === pods.length ? 'PROCEED TO MESA RUNWAY 07' : 'RECOVER THE REMAINING PODS', 3.4);
    }
  }

  function releaseDecoy() {
    if (decoyCooldown > 0) { notice('DECOY RECHARGING', 1.4); return; }
    if (plane.fuel < 6) { notice('NOT ENOUGH FUEL FOR DECOY', 1.6); return; }
    if (!drone.active) { notice('NO DRONE THREAT', 1.4); return; }
    plane.fuel -= 6;
    state.decoyTime = 3.5;
    decoyCooldown = 8;
    state.events |= EVENT_DECOY;
    notice('DECOY ACTIVE · DRONE AIM DISRUPTED', 2.4);
  }

  function updateDrone(dt) {
    if (!drone.active) return;
    const sin = Math.sin(plane.heading), cos = Math.cos(plane.heading);
    const sway = Math.sin(state.elapsed * 1.7 + seed) * 16;
    const targetX = plane.x + sin * 190 + cos * (58 + sway);
    const targetZ = plane.z + cos * 190 - sin * (58 + sway);
    const follow = Math.min(1, dt * 2.2);
    drone.x += (targetX - drone.x) * follow;
    drone.y += (plane.y + 18 + Math.sin(state.elapsed * 2.2) * 5 - drone.y) * follow;
    drone.z += (targetZ - drone.z) * follow;
    drone.fireTimer -= dt;
    if (drone.fireTimer > 0) return;
    drone.fireTimer += DRONE.interval;
    const chance = state.decoyTime > 0 ? 0.08 : (Math.abs(plane.roll) > 0.42 ? 0.25 : 0.48);
    const hit = random() < chance;
    const tx = plane.x + (hit ? 0 : (random() - 0.5) * 70);
    const ty = plane.y + (hit ? 0 : 12 + random() * 18);
    const tz = plane.z + (hit ? 0 : (random() - 0.5) * 40);
    addTracer(drone.x, drone.y, drone.z, tx, ty, tz, false);
    if (hit) {
      const damage = 5 + Math.floor(random() * 5);
      plane.hull = Math.max(0, plane.hull - damage);
      addNumber(plane.x + 8, plane.y + 12, plane.z + 28, damage, false);
      state.events |= EVENT_HIT;
      if (plane.hull <= 0) fail('AIRFRAME LOST TO DRONE FIRE');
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
    if (state.timeLeft <= 0) { fail('SALVAGE WINDOW CLOSED', false); return; }

    if (controls.decoy) releaseDecoy();
    if (controls.fire && shotCooldown <= 0) fire();
    recoverPod(dt, controls);
    plane.throttle = plane.fuel > 0 ? clamp(controls.throttle, 0, 1) : 0;
    if (plane.fuel > 0) {
      plane.fuel = Math.max(0, plane.fuel - (0.16 + plane.throttle * 0.52) * dt);
      if (plane.fuel === 0 && !fuelWarning) {
        fuelWarning = true;
        notice('FUEL EXHAUSTED · GLIDE TO THE RUNWAY', 5);
      }
    }
    const pitchInput = clamp(controls.pitch, -1, 1);
    const rollInput = clamp(controls.roll, -1, 1);
    plane.pitch += (pitchInput * 0.32 - plane.pitch) * Math.min(1, dt * 3.2);
    plane.roll += (rollInput * 0.68 - plane.roll) * Math.min(1, dt * 3.8);
    const thrust = plane.throttle * 24;
    const drag = 0.0011 * plane.speed * plane.speed + Math.abs(plane.roll) * 2;
    plane.speed = clamp(plane.speed + (thrust - drag - Math.sin(plane.pitch) * 5) * dt, 0, FLIGHT.maxSpeed);
    plane.heading = wrap(plane.heading + Math.sin(plane.roll) * 0.75 * clamp(plane.speed / 90, 0.25, 1) * dt);
    const stalled = plane.speed < FLIGHT.stallSpeed;
    if (stalled && !stallWarning) {
      stallWarning = true;
      state.events |= EVENT_STALL;
      notice('STALL · LOWER THE NOSE AND ADD POWER', 3);
    }
    if (!stalled) stallWarning = false;
    plane.stall = stalled;
    const deficit = clamp((FLIGHT.stallSpeed + 5 - plane.speed) / (FLIGHT.stallSpeed + 5), 0, 1);
    const targetVy = Math.sin(plane.pitch) * plane.speed * 0.72 - Math.abs(plane.roll) * 1.5 - deficit * 25;
    plane.vy += (targetVy - plane.vy) * Math.min(1, dt * 2.8);
    const horizontalSpeed = plane.speed * Math.cos(plane.pitch);
    plane.x += Math.sin(plane.heading) * horizontalSpeed * dt;
    plane.z += Math.cos(plane.heading) * horizontalSpeed * dt;
    plane.y += plane.vy * dt;
    if (plane.y > 420) { plane.y = 420; plane.vy = Math.min(0, plane.vy); }

    const ground = groundHeightAt(plane.x, plane.z);
    if (plane.y <= ground + FLIGHT.clearance) {
      const sink = Math.max(0, -plane.vy);
      const onRunway = Math.abs(plane.x - RUNWAY.x) <= RUNWAY.width / 2 &&
        plane.z >= RUNWAY.start && plane.z <= RUNWAY.end && ground === RUNWAY.y;
      plane.y = ground + FLIGHT.clearance;
      if (!onRunway) { fail('IMPACT WITH THE CANYON'); return; }
      if (state.podIndex < pods.length || !drone.down) { fail('SALVAGE MANIFEST INCOMPLETE'); return; }
      if (plane.speed > FLIGHT.landingSpeed || sink > FLIGHT.landingSink ||
          Math.abs(plane.roll) > 0.5 || Math.cos(plane.heading) < 0.7) {
        fail('UNSTABLE TOUCHDOWN'); return;
      }
      finish(sink);
      return;
    }
    if (Math.abs(plane.x) > 1400 || plane.z > 5200 || plane.z < -400) {
      fail('LEFT THE SALVAGE CORRIDOR', false);
      return;
    }
    updateDrone(dt);
  }

  reset();
  return { state, reset, step, groundHeightAt };
}
