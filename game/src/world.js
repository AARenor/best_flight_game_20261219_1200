// Deterministic estuary flight, rescue mission, and drone encounter.
import { DRONE, MISSION, PLANE } from './config.js';
import { createNoise, createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

export const EVENT_GATE = 1;
export const EVENT_HIT = 2;
export const EVENT_CRASH = 4;
export const EVENT_WIN = 8;
export const EVENT_FIRE = 16;
export const EVENT_DRONE_DOWN = 32;
export const EVENT_STALL = 64;
export const EVENT_VENT = 128;

const SURVEY_SECONDS = 1.5;
const FIRE_COOLDOWN = 0.26;
const VENT_COOLDOWN = 7;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function onRunway(x, z, runway) {
  return Math.abs(x) <= runway.width / 2 && z >= runway.start && z <= runway.end;
}

function runwayBlend(x, z, runway) {
  const side = Math.max(0, Math.abs(x) - runway.width / 2 - 20);
  const end = Math.max(0, runway.start - z, z - runway.end);
  return clamp(1 - Math.max(side, end) / 45, 0, 1);
}

export function gradeLanding(plane) {
  const sink = Math.max(0, -plane.vy);
  if (plane.hull >= 85 && plane.speed <= 62 && sink <= 5 && Math.abs(plane.roll) <= 0.2) return 'A';
  if (plane.hull >= 60 && plane.speed <= 78 && sink <= 10 && Math.abs(plane.roll) <= 0.4) return 'B';
  return 'C';
}

export function recoveryBonus(state) {
  return Math.round(Math.max(0, state.timeLeft) * 10 + state.plane.fuel * 5 + state.plane.hull * 8);
}

export function createWorld(random = createRandom(1)) {
  const noise = createNoise(random);
  const encounterSeed = Math.floor(random() * 4294967296);
  let encounterRandom = createRandom(encounterSeed);
  let fireCooldown = 0;
  let ventCooldown = 0;
  let decoyTimer = 0;
  let fuelWarning = false;

  function terrainHeightAt(x, z) {
    const tide = noise(x * 0.004 + z * 0.002 + 11);
    const shoal = Math.sin(x * 0.011 + noise(z * 0.003 + 47) * 5) * 1.5;
    const natural = -1.5 + tide * 4.5 + shoal;
    const blend = Math.max(runwayBlend(x, z, MISSION.startRunway),
      runwayBlend(x, z, MISSION.finishRunway));
    return natural + (3 - natural) * blend;
  }

  const plane = {};
  const gauge = {};
  const target = {};
  const drone = {};
  const damageNumbers = [];
  const tracers = [];
  const particles = [];
  const state = {
    screen: SCREEN_TITLE, plane, elapsed: 0, timeLeft: MISSION.timeLimit,
    score: 0, phase: 0, surveyProgress: 0, canisters: 2, dropResult: null,
    target, gauge, drone, damageNumbers, tracers, particles,
    message: '', messageTimer: 0, bigText: '', bigSubtext: '', bigTextTimer: 0,
    bigTextColor: '', landingGrade: '', timeBonus: 0, overReason: '', events: 0,
  };

  function message(text, seconds = 2) {
    state.message = text;
    state.messageTimer = seconds;
  }

  function bigText(text, subtext, color, seconds = 2.5) {
    state.bigText = text;
    state.bigSubtext = subtext;
    state.bigTextColor = color;
    state.bigTextTimer = seconds;
  }

  function reset() {
    encounterRandom = createRandom(encounterSeed);
    fireCooldown = 0;
    ventCooldown = 0;
    decoyTimer = 0;
    fuelWarning = false;
    Object.assign(plane, {
      x: 0, y: 3 + PLANE.radius, z: -75, speed: 0, heading: 0, pitch: 0, roll: 0,
      throttle: 0, vy: 0, fuel: PLANE.maxFuel, hull: PLANE.maxHull,
      onGround: true, stall: false, crashed: false,
    });
    Object.assign(gauge, MISSION.gauge, { passed: false });
    Object.assign(target, MISSION.pontoon, { passed: false });
    Object.assign(drone, {
      x: 45, y: 70, z: 460, hp: DRONE.maxHp, active: false,
      fireTimer: DRONE.fireInterval, destroyed: false,
    });
    damageNumbers.length = 0;
    tracers.length = 0;
    particles.length = 0;
    Object.assign(state, {
      screen: SCREEN_TITLE, elapsed: 0, timeLeft: MISSION.timeLimit, score: 0,
      phase: 0, surveyProgress: 0, canisters: 2, dropResult: null,
      message: 'POWER UP, THEN PULL BACK TO TAKE OFF', messageTimer: 5,
      bigText: '', bigSubtext: '', bigTextTimer: 0, bigTextColor: '',
      landingGrade: '', timeBonus: 0, overReason: '', events: 0,
    });
  }

  function addParticle(x, y, z, vx, vy, vz, kind, life, size) {
    particles.push({ x, y, z, vx, vy, vz, kind, life, maxLife: life, size });
  }

  function burst(x, y, z, kind, count) {
    for (let i = 0; i < count; i += 1) {
      addParticle(x, y, z, (encounterRandom() - 0.5) * 15,
        3 + encounterRandom() * 10, (encounterRandom() - 0.5) * 15,
        kind, 0.7 + encounterRandom() * 0.7, 1 + encounterRandom() * 2);
    }
  }

  function addDamageNumber(x, y, z, amount, kind) {
    damageNumbers.push({ x, y, z, amount, kind, life: 1.3, maxLife: 1.3 });
  }

  function addTracer(x, y, z, tx, ty, tz, friendly) {
    tracers.push({ x, y, z, tx, ty, tz, friendly, life: 0.32, maxLife: 0.32 });
  }

  function endFlight(reason, crashed = false) {
    if (state.screen !== SCREEN_PLAY) return;
    state.screen = SCREEN_OVER;
    state.overReason = reason;
    plane.crashed = crashed;
    if (crashed) {
      state.events |= EVENT_CRASH;
      burst(plane.x, plane.y, plane.z, 'smoke', 14);
    }
    bigText('DISPATCH ENDED', reason, '#f58c6c', 10);
  }

  function finishLanding() {
    state.landingGrade = gradeLanding(plane);
    state.timeBonus = recoveryBonus(state);
    state.score += state.timeBonus;
    state.phase = 3;
    state.screen = SCREEN_WIN;
    state.events |= EVENT_WIN;
    bigText('CREW RECOVERED', 'SAFE ON LEVEE 27', '#a6ddb1', 10);
  }

  function activateDrone() {
    const forwardX = Math.sin(plane.heading);
    const forwardZ = Math.cos(plane.heading);
    drone.x = plane.x + forwardX * 95 + forwardZ * 46;
    drone.y = plane.y + 16;
    drone.z = plane.z + forwardZ * 95 - forwardX * 46;
    drone.active = true;
    drone.fireTimer = DRONE.fireInterval;
  }

  function updateMission(dt) {
    if (state.phase !== 0 || plane.onGround) return;
    const dx = plane.x - gauge.x;
    const dz = plane.z - gauge.z;
    const altitude = plane.y - Math.max(0, terrainHeightAt(plane.x, plane.z));
    const inSurvey = dx * dx + dz * dz <= gauge.radius * gauge.radius &&
      plane.y >= gauge.y - 40 && plane.y <= gauge.y + 55 && altitude >= 12;
    if (inSurvey) state.surveyProgress = Math.min(1, state.surveyProgress + dt / SURVEY_SECONDS);
    else state.surveyProgress = Math.max(0, state.surveyProgress - dt / (SURVEY_SECONDS * 3));
    if (state.surveyProgress >= 1) {
      gauge.passed = true;
      state.phase = 1;
      state.score += 1000;
      state.events |= EVENT_GATE;
      activateDrone();
      bigText('TIDE SURVEY COMPLETE', 'DELIVER FLOTATION TO THE PONTOON', '#a6ddb1');
      message('PONTOON AHEAD • SPACE TO DROP', 4);
    }
  }

  function updateEffects(dt) {
    for (let i = damageNumbers.length - 1; i >= 0; i -= 1) {
      const number = damageNumbers[i];
      number.life -= dt;
      number.y += 8 * dt;
      if (number.life <= 0) {
        damageNumbers[i] = damageNumbers[damageNumbers.length - 1];
        damageNumbers.pop();
      }
    }
    for (let i = tracers.length - 1; i >= 0; i -= 1) {
      tracers[i].life -= dt;
      if (tracers[i].life <= 0) {
        tracers[i] = tracers[tracers.length - 1];
        tracers.pop();
      }
    }
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const particle = particles[i];
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.z += particle.vz * dt;
      particle.vy -= 9 * dt;
      if (particle.life <= 0) {
        particles[i] = particles[particles.length - 1];
        particles.pop();
      }
    }
    state.messageTimer = Math.max(0, state.messageTimer - dt);
    state.bigTextTimer = Math.max(0, state.bigTextTimer - dt);
  }

  function updateDrone(dt) {
    if (!drone.active || drone.destroyed) return;
    const forwardX = Math.sin(plane.heading);
    const forwardZ = Math.cos(plane.heading);
    const follow = Math.min(1, dt * 2);
    drone.x += (plane.x + forwardX * 95 + forwardZ * 46 - drone.x) * follow;
    drone.y += (plane.y + 16 + Math.sin(state.elapsed * 2) * 4 - drone.y) * follow;
    drone.z += (plane.z + forwardZ * 95 - forwardX * 46 - drone.z) * follow;

    const dx = plane.x - drone.x;
    const dy = plane.y - drone.y;
    const dz = plane.z - drone.z;
    drone.fireTimer -= dt;
    if (drone.fireTimer > 0 || dx * dx + dy * dy + dz * dz > DRONE.range * DRONE.range) return;
    drone.fireTimer += DRONE.fireInterval;
    if (drone.fireTimer < 0) drone.fireTimer = DRONE.fireInterval;
    const hit = encounterRandom() < (decoyTimer > 0 ? 0.12 : DRONE.hitChance);
    const tx = plane.x + (hit ? 0 : (encounterRandom() - 0.5) * 45);
    const ty = plane.y + (hit ? 0 : 7 + encounterRandom() * 12);
    const tz = plane.z + (hit ? 0 : (encounterRandom() - 0.5) * 30);
    addTracer(drone.x, drone.y, drone.z, tx, ty, tz, false);
    if (hit) {
      const damage = DRONE.damageMin + Math.floor(encounterRandom() * (DRONE.damageMax - DRONE.damageMin + 1));
      plane.hull = Math.max(0, plane.hull - damage);
      addDamageNumber(plane.x, plane.y + 6, plane.z, damage, 'damage');
      state.events |= EVENT_HIT;
      if (plane.hull <= 0) endFlight('AIRFRAME LOST TO DRONE FIRE', true);
    }
  }

  function step(dt, controls = {}) {
    if (state.screen !== SCREEN_PLAY || dt <= 0) return;
    state.elapsed += dt;
    state.timeLeft = Math.max(0, MISSION.timeLimit - state.elapsed);
    fireCooldown = Math.max(0, fireCooldown - dt);
    ventCooldown = Math.max(0, ventCooldown - dt);
    decoyTimer = Math.max(0, decoyTimer - dt);
    updateEffects(dt);
    if (state.timeLeft <= 0) {
      endFlight('THE RESCUE WINDOW CLOSED');
      return;
    }

    const throttle = clamp(controls.throttle ?? plane.throttle, 0, 1);
    const pitchInput = clamp(controls.pitch ?? 0, -1, 1);
    const rollInput = clamp(controls.roll ?? 0, -1, 1);
    plane.throttle = plane.fuel > 0 ? throttle : 0;
    if (plane.fuel > 0) {
      plane.fuel = Math.max(0, plane.fuel - (0.12 + plane.throttle * 1.25) * dt);
      if (plane.fuel === 0 && !fuelWarning) {
        fuelWarning = true;
        message('FUEL EXHAUSTED • GLIDE TO THE LEVEE', 5);
      }
    }

    plane.pitch += (pitchInput * 0.42 - plane.pitch) * Math.min(1, PLANE.pitchRate * dt);
    plane.roll += (rollInput * 0.68 - plane.roll) * Math.min(1, PLANE.rollRate * dt);
    const engine = plane.fuel > 0 ? plane.throttle * PLANE.maxThrust : 0;
    const drag = PLANE.drag * plane.speed * plane.speed;
    const groundFriction = plane.onGround ? 3.5 : 0;
    const dive = plane.onGround ? 0 : -Math.sin(plane.pitch) * 4.5;
    plane.speed = clamp(plane.speed + (engine - drag - groundFriction + dive) * dt, 0, PLANE.maxSpeed);
    const steering = clamp(plane.speed / 55, 0, 1);
    plane.heading += Math.sin(plane.roll) * PLANE.turnRate * steering * dt;
    if (plane.heading > Math.PI) plane.heading -= Math.PI * 2;
    if (plane.heading < -Math.PI) plane.heading += Math.PI * 2;

    if (plane.onGround && plane.speed >= PLANE.takeoffSpeed && plane.pitch > 0.06) {
      plane.onGround = false;
      plane.vy = 3;
      message('AIRBORNE • FIND THE TIDE GAUGE', 3);
    }

    const horizontalSpeed = plane.speed * Math.cos(plane.pitch);
    plane.x += Math.sin(plane.heading) * horizontalSpeed * dt;
    plane.z += Math.cos(plane.heading) * horizontalSpeed * dt;
    const surface = Math.max(0, terrainHeightAt(plane.x, plane.z)) + PLANE.radius;
    const startStrip = onRunway(plane.x, plane.z, MISSION.startRunway);
    const finishStrip = onRunway(plane.x, plane.z, MISSION.finishRunway);

    if (plane.onGround) {
      plane.y = surface;
      plane.vy = 0;
      plane.stall = false;
      if (!startStrip && !finishStrip && plane.speed > 12) {
        endFlight('LEFT THE LEVEE AT SPEED', true);
        return;
      }
    } else {
      const stalled = plane.speed < PLANE.stallSpeed;
      if (stalled && !plane.stall) {
        state.events |= EVENT_STALL;
        message('STALL • LOWER NOSE AND ADD POWER', 2.5);
      }
      plane.stall = stalled;
      const deficit = clamp((PLANE.stallSpeed + 5 - plane.speed) / (PLANE.stallSpeed + 5), 0, 1);
      const targetVy = Math.sin(plane.pitch) * plane.speed * 0.65 - 0.5 - deficit * 18;
      plane.vy += (targetVy - plane.vy) * Math.min(1, 2.5 * dt);
      plane.y += plane.vy * dt;
      if (plane.y <= surface) {
        const sink = Math.max(0, -plane.vy);
        if (!startStrip && !finishStrip) {
          endFlight('STRUCK THE FLOODED ESTUARY', true);
          return;
        }
        if (plane.speed <= PLANE.maxLandingSpeed && sink <= PLANE.maxLandingSink && Math.abs(plane.roll) <= 0.5) {
          plane.y = surface;
          plane.onGround = true;
          plane.stall = false;
          if (finishStrip && state.phase === 2) finishLanding();
          else message('ON THE LEVEE • COMPLETE THE DISPATCH FIRST', 4);
          plane.vy = 0;
          plane.pitch = 0;
          plane.roll = 0;
          if (state.screen !== SCREEN_PLAY) return;
        } else if (plane.speed <= 112 && sink <= 22 && Math.abs(plane.roll) <= 0.8) {
          const damage = Math.round(14 + Math.max(0, plane.speed - PLANE.maxLandingSpeed) * 0.5 +
            Math.max(0, sink - PLANE.maxLandingSink));
          plane.hull = Math.max(0, plane.hull - damage);
          addDamageNumber(plane.x, surface + 6, plane.z, damage, 'damage');
          state.events |= EVENT_HIT;
          if (plane.hull <= 0) {
            endFlight('AIRFRAME BROKE ON LANDING', true);
            return;
          }
          plane.y = surface + 0.1;
          plane.vy = 8;
          message('HARD TOUCHDOWN • LEVEL OFF AND SLOW DOWN', 3);
        } else {
          endFlight('HARD LANDING ON THE LEVEE', true);
          return;
        }
      }
    }

    updateMission(dt);
    updateDrone(dt);
  }

  function dropCanister() {
    if (state.phase !== 1) {
      message(state.phase === 0 ? 'SURVEY THE TIDE GAUGE FIRST' : 'PONTOON ALREADY SUPPLIED', 2);
      return false;
    }
    const dx = plane.x - target.x;
    const dz = plane.z - target.z;
    const distanceSquared = dx * dx + dz * dz;
    if (plane.onGround || distanceSquared > (target.radius * 1.5) ** 2) {
      message('FLY CLOSER TO THE PONTOON TO DROP', 2);
      return false;
    }
    state.canisters -= 1;
    addParticle(plane.x, plane.y, plane.z, Math.sin(plane.heading) * plane.speed * 0.5,
      -6, Math.cos(plane.heading) * plane.speed * 0.5, 'canister', 2.5, 2.5);
    const goodDrop = distanceSquared <= target.radius * target.radius &&
      plane.y >= 10 && plane.y <= 115;
    if (goodDrop) {
      target.passed = true;
      state.dropResult = 'success';
      state.phase = 2;
      state.score += 1500;
      state.events |= EVENT_GATE;
      burst(target.x, target.y, target.z, 'splash', 8);
      bigText('FLOTATION DELIVERED', 'LAND ON LEVEE 27', '#a6ddb1');
      message('LEVEE 27 AHEAD • SLOW AND LEVEL FOR TOUCHDOWN', 5);
    } else {
      state.dropResult = 'miss';
      if (state.canisters > 0) message('DROP MISSED • ONE CANISTER LEFT', 3);
      else endFlight('BOTH FLOTATION CANISTERS MISSED');
    }
    return true;
  }

  function fire() {
    if (fireCooldown > 0) return false;
    fireCooldown = FIRE_COOLDOWN;
    state.events |= EVENT_FIRE;
    const forwardX = Math.sin(plane.heading);
    const forwardZ = Math.cos(plane.heading);
    const x = plane.x + forwardX * 5;
    const y = plane.y + 1;
    const z = plane.z + forwardZ * 5;
    const dx = drone.x - x;
    const dy = drone.y - y;
    const dz = drone.z - z;
    const distanceSquared = dx * dx + dy * dy + dz * dz;
    const ahead = dx * forwardX + dz * forwardZ;
    if (drone.active && !drone.destroyed && distanceSquared <= DRONE.range * DRONE.range &&
        ahead > 0 && ahead * ahead >= distanceSquared * 0.3) {
      addTracer(x, y, z, drone.x, drone.y, drone.z, true);
      const damage = 20 + Math.floor(encounterRandom() * 5);
      drone.hp = Math.max(0, drone.hp - damage);
      addDamageNumber(drone.x, drone.y + 5, drone.z, damage, 'friendly');
      if (drone.hp <= 0) {
        drone.active = false;
        drone.destroyed = true;
        state.score += 400;
        state.events |= EVENT_DRONE_DOWN;
        burst(drone.x, drone.y, drone.z, 'smoke', 10);
        message('DRONE DISABLED', 2.5);
      }
    } else {
      addTracer(x, y, z, x + forwardX * DRONE.range,
        y + Math.sin(plane.pitch) * DRONE.range, z + forwardZ * DRONE.range, true);
    }
    return true;
  }

  function vent() {
    if (ventCooldown > 0 || !drone.active || plane.fuel < 2) return false;
    plane.fuel = Math.max(0, plane.fuel - 2);
    ventCooldown = VENT_COOLDOWN;
    decoyTimer = 3;
    state.events |= EVENT_VENT;
    burst(plane.x, plane.y, plane.z, 'smoke', 8);
    message('DECOY RELEASED • DRONE AIM DISRUPTED', 2.5);
    return true;
  }

  function playerAction(action) {
    if (state.screen !== SCREEN_PLAY) return false;
    if (action === 'drop') return dropCanister();
    if (action === 'fire') return fire();
    if (action === 'vent') return vent();
    return false;
  }

  reset();
  return { state, reset, step, playerAction, terrainHeightAt };
}
