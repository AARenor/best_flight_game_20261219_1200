// Northstar Whiteout rules: alpine terrain, medical beacon gates, a jammer drone,
// fuel, damage, collisions and the runway recovery. step() advances one fixed step
// and returns event bit flags; this module has no drawing or browser dependency.
import { DRONE, MISSION, PLANE, RING, TERRAIN, WEATHER } from './config.js';
import { createNoise } from './random.js';

export const EVENT_RING = 1;
export const EVENT_HIT = 2;
export const EVENT_CRASH = 4;
export const EVENT_WIN = 8;
export const EVENT_FIRE = 16;
export const EVENT_DRONE_DOWN = 32;
export const EVENT_STALL = 64;
export const EVENT_FLARE = 128;

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

export function gradeLanding(plane) {
  if (plane.damage < 30 && plane.speed < 45) return 'A';
  if (plane.damage < 65 && plane.speed < 55) return 'B';
  return 'C';
}

export function weatherWhiteoutAt(elapsed) {
  const exposure = clamp((elapsed - 8) / 18, 0, 1);
  const squall = 0.5 + 0.5 * Math.sin(elapsed * 0.105 - 1.2);
  return exposure * (0.25 + 0.65 * squall);
}

// Flares cut obscuration for the pilot but also restore the jammer's accuracy.
export function visibilityObscured(weather) {
  const whiteout = clamp(weather?.whiteout ?? 0, 0, 1);
  const flare = clamp((weather?.flareTimer ?? 0) * 2, 0, 1);
  return whiteout * (1 - flare * 0.68);
}

export function recoveryBonus(state) {
  return Math.round(state.timeLeft * 10) + Math.round(state.plane.fuel * 5);
}

export function createWorld(random) {
  const noise = createNoise(random);

  const terrainCache = new Map();
  function terrainHeight(z) {
    const key = Math.round(z / TERRAIN.segmentLength);
    if (terrainCache.has(key)) return terrainCache.get(key);
    const wz = key * TERRAIN.segmentLength;
    const runwayFlat = wz > -300 && wz < MISSION.runwayLength + 200;
    let h = TERRAIN.baseHeight;
    h += noise(wz * 0.003 + TERRAIN.seedOffset) * TERRAIN.peakHeight;
    h += noise(wz * 0.011 + TERRAIN.seedOffset * 2) * TERRAIN.peakHeight * 0.4;
    h += noise(wz * 0.03 + TERRAIN.seedOffset * 3) * TERRAIN.peakHeight * 0.15;
    h -= TERRAIN.valleyDepth * Math.max(0, 1 - Math.abs(wz * 0.001));
    if (runwayFlat) h = TERRAIN.baseHeight;
    if (wz > MISSION.runwayLength + 200 && wz < MISSION.runwayLength + 500) {
      const t = (wz - MISSION.runwayLength - 200) / 300;
      h = TERRAIN.baseHeight + (h - TERRAIN.baseHeight) * t;
    }
    terrainCache.set(key, h);
    return h;
  }

  function terrainHeightAt(x, z) {
    const base = terrainHeight(z);
    const ridge = Math.abs(x) * 0.08 * Math.max(0, noise(z * 0.005 + 99) - 0.3);
    return base + ridge;
  }

  const plane = {
    x: 0, y: TERRAIN.baseHeight + 2.2, z: 0,
    speed: 0, heading: 0, pitch: 0, roll: 0,
    throttle: 0, fuel: PLANE.maxFuel, damage: 0,
    vy: 0, stall: false, onGround: true, crashed: false,
  };

  const rings = [];
  for (let i = 0; i < MISSION.ringCount; i += 1) {
    const rz = MISSION.ringFirstZ + i * MISSION.ringSpacing;
    const rx = (i % 2 === 0 ? -1 : 1) * (28 + random() * 42);
    const ry = terrainHeightAt(rx, rz) + 34 + random() * 22;
    rings.push({ x: rx, y: ry, z: rz, radius: RING.radius, passed: false, index: i });
  }

  const drone = {
    x: 80, y: 60, z: 200, hp: DRONE.maxHp, active: false,
    fireTimer: DRONE.fireInterval, phase: random() * Math.PI * 2,
    destroyed: false,
  };

  const tracers = [];
  const damageNumbers = [];
  const particles = [];
  let pendingEvents = 0;

  const state = {
    plane, rings, drone, tracers, damageNumbers, particles,
    weather: { whiteout: 0, flareTimer: 0, flares: WEATHER.flareCount },
    score: 0, ringsPassed: 0, elapsed: 0, timeLeft: MISSION.timeLimit,
    screen: SCREEN_TITLE, events: 0, best: 0,
    message: '', messageTimer: 0,
    landed: false, winTimer: 0, landingGrade: '',
  };

  function reset() {
    plane.x = 0; plane.y = TERRAIN.baseHeight + 2.2; plane.z = 0;
    plane.speed = 0; plane.heading = 0; plane.pitch = 0; plane.roll = 0;
    plane.throttle = 0; plane.fuel = PLANE.maxFuel; plane.damage = 0;
    plane.vy = 0; plane.stall = false; plane.onGround = true; plane.crashed = false;
    for (const r of rings) r.passed = false;
    drone.x = 80; drone.y = 60; drone.z = 200; drone.hp = DRONE.maxHp;
    drone.active = false; drone.fireTimer = DRONE.fireInterval; drone.destroyed = false;
    tracers.length = 0; damageNumbers.length = 0; particles.length = 0;
    state.score = 0; state.ringsPassed = 0; state.elapsed = 0;
    state.timeLeft = MISSION.timeLimit; state.events = 0;
    state.weather.whiteout = 0; state.weather.flareTimer = 0;
    state.weather.flares = WEATHER.flareCount; pendingEvents = 0;
    state.message = ''; state.messageTimer = 0; state.landed = false; state.winTimer = 0;
    state.landingGrade = '';
    terrainCache.clear();
  }

  function spawnParticles(x, y, z, count, kind) {
    for (let i = 0; i < count; i += 1) {
      if (particles.length > 120) break;
      particles.push({
        x, y, z,
        vx: (random() - 0.5) * 8, vy: (random() - 0.3) * 8, vz: (random() - 0.5) * 8,
        life: 0.5 + random() * 0.8, maxLife: 1.3, kind,
      });
    }
  }

  function addDamageNumber(x, y, z, amount) {
    damageNumbers.push({ x, y, z, amount, life: 1.2, maxLife: 1.2 });
  }

  function step(dt, controls, harmless) {
    state.events = 0;
    if (state.screen !== SCREEN_PLAY && !harmless) return state.events;
    state.events = pendingEvents;
    pendingEvents = 0;
    state.elapsed += dt;
    if (!harmless) state.timeLeft = Math.max(0, state.timeLeft - dt);

    const weather = state.weather;
    weather.flareTimer = Math.max(0, weather.flareTimer - dt);
    // Flares change visibility, not the deterministic weather front.
    weather.whiteout = weatherWhiteoutAt(state.elapsed);

    const p = plane;
    const throttleTarget = clamp(controls.throttle, 0, 1);
    p.throttle += (throttleTarget - p.throttle) * Math.min(1, dt * 3);

    const thrust = (p.fuel > 0 || harmless) ? PLANE.idleThrust + p.throttle * PLANE.maxThrust : 0;
    const drag = PLANE.drag * p.speed * p.speed;
    p.speed += (thrust - drag) * dt;
    p.speed = clamp(p.speed, 0, PLANE.maxSpeed);

    if (!harmless) {
      p.fuel = Math.max(0, p.fuel - (PLANE.fuelBurnIdle + p.throttle * PLANE.fuelBurnFull) * dt);
    }

    const authority = clamp(p.speed / 55, 0.2, 1);
    // Arcade stability keeps the rescue plane readable at every speed: pitch and roll
    // return toward level when the pilot releases the controls.
    p.pitch += controls.pitch * PLANE.pitchRate * authority * dt;
    p.pitch = clamp(p.pitch, -0.55, 0.55);
    p.pitch *= 1 - dt * (2.2 - 1.85 * Math.min(1, Math.abs(controls.pitch)));

    p.roll += controls.roll * PLANE.rollRate * authority * dt;
    p.roll = clamp(p.roll, -0.9, 0.9);
    p.roll *= 1 - dt * (2.8 - 2.3 * Math.min(1, Math.abs(controls.roll)));

    p.heading += p.roll * PLANE.turnRate * authority * dt;
    p.heading = Math.atan2(Math.sin(p.heading), Math.cos(p.heading));

    // Lift supports the aircraft near cruising speed; pitch provides a direct,
    // predictable climb or descent instead of an ever-growing vertical velocity.
    const lift = PLANE.liftFactor * p.speed * p.speed * 0.002 * Math.cos(p.pitch);
    const gravity = PLANE.gravity;
    const verticalCommand = Math.sin(p.pitch) * p.speed * 0.72;
    p.vy += (lift - gravity + verticalCommand - p.vy * 1.4) * dt;
    p.vy = clamp(p.vy, -42, 42);

    p.stall = p.speed < PLANE.stallSpeed && p.pitch > 0.1 && !p.onGround;
    if (p.stall) {
      p.vy -= 30 * dt;
      p.pitch -= dt * 0.5;
      if (!harmless) state.events |= EVENT_STALL;
    }

    p.z += p.speed * Math.cos(p.heading) * dt;
    p.x += p.speed * Math.sin(p.heading) * dt;
    p.y += p.vy * dt;

    const groundH = terrainHeightAt(p.x, p.z);
    if (p.y <= groundH + 1.5) {
      if (p.onGround) {
        p.y = groundH + 1.5;
        // Once there is enough lift, leave the runway instead of pinning the
        // aircraft to it; low speed remains grounded and rolls to a stop.
        if (p.speed > 62 && p.vy > 0) {
          p.onGround = false;
        } else {
          p.vy = 0;
          p.speed *= (1 - dt * 0.32);
        }
      } else {
        const impact = Math.abs(p.vy) + p.speed * 0.3;
        if (impact > PLANE.crashSpeed && !harmless) {
          p.crashed = true;
          state.events |= EVENT_CRASH;
          spawnParticles(p.x, p.y, p.z, 30, 'fire');
        } else {
          p.onGround = true;
          p.y = groundH + 1.5;
          p.vy = 0;
          p.pitch = 0;
          p.roll = 0;
          if (impact > 20 && !harmless) {
            p.damage = Math.min(PLANE.maxDamage, p.damage + impact * PLANE.terrainDamage);
            addDamageNumber(p.x, p.y + 5, p.z, Math.round(impact * PLANE.terrainDamage));
            spawnParticles(p.x, p.y, p.z, 8, 'smoke');
          }
        }
      }
    } else {
      p.onGround = false;
    }

    if (p.y > 180) { p.y = 180; p.vy = Math.min(0, p.vy); }

    if (!harmless && p.damage >= PLANE.maxDamage && !p.crashed) {
      p.crashed = true;
      state.events |= EVENT_CRASH;
    }

    if (!harmless) {
      for (const r of rings) {
        if (r.passed) continue;
        const dx = p.x - r.x, dy = p.y - r.y, dz = p.z - r.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist < r.radius) {
          r.passed = true;
          state.ringsPassed += 1;
          state.score += RING.points;
          state.events |= EVENT_RING;
          state.message = 'Beacon ' + state.ringsPassed + '/' + MISSION.ringCount + '  +' + RING.points;
          state.messageTimer = 2;
          spawnParticles(r.x, r.y, r.z, 20, 'spark');
        }
      }
    }

    if (!harmless && !drone.destroyed && state.ringsPassed < MISSION.ringCount) {
      if (!drone.active && p.z > 150) drone.active = true;
      if (drone.active) {
        drone.phase += dt * 0.8;
        const targetX = p.x + Math.cos(drone.phase) * 60;
        const targetZ = p.z + 80 + Math.sin(drone.phase * 0.7) * 40;
        const targetY = Math.max(terrainHeightAt(targetX, targetZ) + 25, p.y + 15);
        drone.x += (targetX - drone.x) * Math.min(1, dt * 1.5);
        drone.z += (targetZ - drone.z) * Math.min(1, dt * 1.5);
        drone.y += (targetY - drone.y) * Math.min(1, dt * 1.5);

        drone.fireTimer -= dt;
        if (drone.fireTimer <= 0) {
          drone.fireTimer = DRONE.fireInterval;
          const dx = p.x - drone.x, dy = p.y - drone.y, dz = p.z - drone.z;
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (dist < DRONE.range) {
            state.events |= EVENT_FIRE;
            tracers.push({ x: drone.x, y: drone.y, z: drone.z, tx: p.x, ty: p.y, tz: p.z, life: 0.15, maxLife: 0.15 });
            if (random() < DRONE.hitChance * (1 - visibilityObscured(weather) * 0.65)) {
              const dmg = Math.round(DRONE.damageMin + random() * (DRONE.damageMax - DRONE.damageMin));
              p.damage = Math.min(PLANE.maxDamage, p.damage + dmg);
              addDamageNumber(p.x, p.y + 6, p.z, dmg);
              state.events |= EVENT_HIT;
              spawnParticles(p.x, p.y, p.z, 6, 'spark');
              if (p.damage >= PLANE.maxDamage) {
                p.crashed = true;
                state.events |= EVENT_CRASH;
                spawnParticles(p.x, p.y, p.z, 40, 'fire');
              }
            }
          }
        }
      }
    }

    for (let i = tracers.length - 1; i >= 0; i -= 1) {
      tracers[i].life -= dt;
      if (tracers[i].life <= 0) tracers.splice(i, 1);
    }
    for (let i = damageNumbers.length - 1; i >= 0; i -= 1) {
      const d = damageNumbers[i];
      d.life -= dt;
      d.y += dt * 8;
      if (d.life <= 0) damageNumbers.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const pt = particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
      pt.vy -= 12 * dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    if (state.messageTimer > 0) state.messageTimer -= dt;

    if (!harmless) {
      if (p.crashed) {
        state.screen = SCREEN_OVER;
        state.message = p.damage >= PLANE.maxDamage ? 'Rescue plane disabled!' : 'Crashed in the alpine terrain!';
      } else if (p.fuel <= 0 && !p.onGround) {
        p.speed *= (1 - dt * 0.1);
        if (state.messageTimer <= 0) {
          state.message = 'Fuel exhausted  ·  glide to runway!';
          state.messageTimer = 2;
        }
      } else if (state.ringsPassed >= MISSION.ringCount) {
        drone.active = false;
        const onRunway = Math.abs(p.x) < MISSION.runwayWidth / 2 &&
          p.z > -50 && p.z < MISSION.runwayLength && p.onGround && p.speed < 55;
        if (onRunway) {
          state.landed = true;
          state.landingGrade = gradeLanding(p);
          state.screen = SCREEN_WIN;
          state.events |= EVENT_WIN;
          state.message = '';
          state.messageTimer = 0;
          state.score += recoveryBonus(state);
        } else if (state.messageTimer <= 0) {
          state.message = 'Return to runway 27 and land below 107 KT!';
          state.messageTimer = 0.8;
        }
      }
      if (state.timeLeft <= 0 && state.screen === SCREEN_PLAY) {
        state.screen = SCREEN_OVER;
        state.message = 'Time up!';
      }
    }

    return state.events;
  }

  function playerFlare() {
    if (state.screen !== SCREEN_PLAY) return false;
    const weather = state.weather;
    if (weather.flareTimer > 0) {
      state.message = 'Flare already burning';
      state.messageTimer = 1.5;
      return false;
    }
    if (weather.flares <= 0) {
      state.message = 'No flares remaining';
      state.messageTimer = 1.5;
      return false;
    }
    weather.flares -= 1;
    weather.flareTimer = WEATHER.flareDuration;
    state.events |= EVENT_FLARE;
    pendingEvents |= EVENT_FLARE;
    state.message = 'Flare launched  ·  ' + weather.flares + ' remaining';
    state.messageTimer = 2.5;
    return true;
  }

  function playerFire() {
    if (drone.destroyed || !drone.active) return false;
    const p = plane;
    const dx = drone.x - p.x, dy = drone.y - p.y, dz = drone.z - p.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const range = 180 * (1 - visibilityObscured(state.weather) * 0.45);
    if (dist > range) return false;
    const forwardX = Math.sin(p.heading), forwardZ = Math.cos(p.heading);
    const dot = (dx * forwardX + dz * forwardZ) / (dist || 1);
    if (dot < 0.85) return false;
    const dmg = 15 + Math.round(random() * 10);
    drone.hp -= dmg;
    addDamageNumber(drone.x, drone.y + 4, drone.z, dmg);
    spawnParticles(drone.x, drone.y, drone.z, 8, 'spark');
    tracers.push({ x: p.x, y: p.y, z: p.z, tx: drone.x, ty: drone.y, tz: drone.z, life: 0.12, maxLife: 0.12, friendly: true });
    if (drone.hp <= 0) {
      drone.destroyed = true;
      state.score += 300;
      state.events |= EVENT_DRONE_DOWN;
      state.message = 'Jammer disabled!  +300';
      state.messageTimer = 2.5;
      spawnParticles(drone.x, drone.y, drone.z, 30, 'fire');
    }
    return true;
  }

  reset();
  return { state, reset, step, playerFire, playerFlare, terrainHeightAt };
}
