// Aurora Courier flight rules: seeded arctic terrain, beacon gates, fuel battery,
// heat venting, ice buildup, a watchable raider and a graded runway recovery. No drawing here.
import { MISSION, PLANE, RAIDER } from './config.js';
import { createNoise } from './random.js';

export const EVENT_GATE = 1;
export const EVENT_HIT = 2;
export const EVENT_CRASH = 4;
export const EVENT_WIN = 8;
export const EVENT_FIRE = 16;
export const EVENT_RAIDER_DOWN = 32;
export const EVENT_STALL = 64;
export const EVENT_VENT = 128;
export const EVENT_RING = EVENT_GATE;
export const EVENT_DRONE_DOWN = EVENT_RAIDER_DOWN;
export const EVENT_FLARE = EVENT_VENT;
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

export function gradeLanding(plane) {
  if (plane.hull >= 85 && plane.speed < 50 && plane.heat < 65) return 'A';
  if (plane.hull >= 60 && plane.speed < 68) return 'B';
  return 'C';
}

export function recoveryBonus(state) {
  return Math.round(state.timeLeft * 8 + state.plane.battery * 4 + state.plane.hull * 2);
}

export function createWorld(random) {
  const noise = createNoise(random);

  function terrainHeightAt(x, z) {
    let h = -14 + noise(z * 0.004 + 11) * 42 + noise(x * 0.006 + z * 0.002 + 37) * 22;
    h += Math.abs(x) * 0.04 * noise(z * 0.003 + 71);
    h += Math.max(0, noise(x * 0.002 + z * 0.001 + 99) - 0.3) * 80;
    const inStart = z > MISSION.startRunway.start - 35 && z < MISSION.startRunway.end + 35;
    const inFinish = z > MISSION.finishRunway.start - 35 && z < MISSION.finishRunway.end + 35;
    if ((inStart || inFinish) && Math.abs(x) < 100) {
      const blend = clamp((100 - Math.abs(x)) / 55, 0, 1);
      h = h * (1 - blend) - 8 * blend;
    }
    return h;
  }

  const plane = {
    x: 0, y: terrainHeightAt(0, 0) + 2, z: 0,
    speed: 0, heading: 0, pitch: 0, roll: 0, throttle: 0,
    battery: PLANE.maxBattery, heat: 18, hull: PLANE.maxHull, damage: 0,
    vy: 0, stall: false, onGround: true, crashed: false,
  };

  const gates = MISSION.gateZ.map((z, index) => {
    const x = (index % 2 === 0 ? -1 : 1) * (30 + random() * 30);
    return { x, z, y: terrainHeightAt(x, z) + 40 + random() * 12,
      radius: MISSION.gateRadius, passed: false, index };
  });
  const raider = {
    x: 70, y: 45, z: 220, hp: RAIDER.maxHp, active: false,
    fireTimer: RAIDER.fireInterval, phase: random() * Math.PI * 2, destroyed: false,
  };
  const tracers = [];
  const damageNumbers = [];
  const particles = [];
  const state = {
    plane, gates, rings: gates, raider, drone: raider, tracers, damageNumbers, particles,
    score: 0, gatesPassed: 0, elapsed: 0, timeLeft: MISSION.timeLimit,
    screen: SCREEN_TITLE, events: 0, message: '', messageTimer: 0,
    coolant: 3, ventTimer: 0, fireCooldown: 0,
    landed: false, landingGrade: '', timeBonus: 0, overReason: '',
    ice: 0, bigText: '', bigTextTimer: 0, bigTextColor: '', bigSubtext: '',
  };

  function bigText(text, subtext, color, seconds = 2.2) {
    state.bigText = text;
    state.bigSubtext = subtext || '';
    state.bigTextColor = color || '';
    state.bigTextTimer = seconds;
  }

  function message(text, seconds = 2) {
    state.message = text;
    state.messageTimer = seconds;
  }

  function reset() {
    plane.x = 0; plane.z = 0; plane.y = terrainHeightAt(0, 0) + 2;
    plane.speed = 0; plane.heading = 0; plane.pitch = 0; plane.roll = 0; plane.throttle = 0;
    plane.battery = PLANE.maxBattery; plane.heat = 18; plane.hull = PLANE.maxHull; plane.damage = 0;
    plane.vy = 0; plane.stall = false; plane.onGround = true; plane.crashed = false;
    for (const gate of gates) gate.passed = false;
    raider.x = 70; raider.y = 45; raider.z = 220; raider.hp = RAIDER.maxHp;
    raider.active = false; raider.fireTimer = RAIDER.fireInterval; raider.destroyed = false;
    tracers.length = 0; damageNumbers.length = 0; particles.length = 0;
    state.score = 0; state.gatesPassed = 0; state.elapsed = 0; state.timeLeft = MISSION.timeLimit;
    state.screen = SCREEN_TITLE; state.events = 0; state.message = ''; state.messageTimer = 0;
    state.coolant = 3; state.ventTimer = 0; state.fireCooldown = 0;
    state.landed = false; state.landingGrade = ''; state.timeBonus = 0; state.overReason = '';
    state.ice = 0; state.bigText = ''; state.bigTextTimer = 0; state.bigTextColor = ''; state.bigSubtext = '';
  }

  function spawnParticles(x, y, z, count, kind) {
    for (let i = 0; i < count && particles.length < 140; i += 1) {
      particles.push({ x, y, z,
        vx: (random() - 0.5) * 10, vy: (random() - 0.25) * 9, vz: (random() - 0.5) * 10,
        life: 0.45 + random() * 0.85, maxLife: 1.3, kind });
    }
  }

  function addDamageNumber(x, y, z, amount, kind = 'damage') {
    damageNumbers.push({ x, y, z, amount, kind, life: 1.25, maxLife: 1.25 });
  }

  function crash(text) {
    if (plane.crashed) return;
    plane.crashed = true;
    state.screen = SCREEN_OVER;
    state.events |= EVENT_CRASH;
    if (!state.overReason) state.overReason = text.split('//')[1] ? text.split('//')[1].trim() : 'AIRFRAME LOST';
    message(text, 4);
    bigText('MAYDAY', state.overReason, '#ff4444', 3.0);
    spawnParticles(plane.x, plane.y, plane.z, 34, 'fire');
  }

  function step(dt, controls = {}, harmless = false) {
    state.events = 0;
    if (state.screen !== SCREEN_PLAY && !harmless) return state.events;
    state.elapsed += dt;
    if (!harmless) state.timeLeft = Math.max(0, state.timeLeft - dt);
    state.fireCooldown = Math.max(0, state.fireCooldown - dt);
    state.ventTimer = Math.max(0, state.ventTimer - dt);
    if (state.messageTimer > 0) state.messageTimer -= dt;
    if (state.bigTextTimer > 0) state.bigTextTimer -= dt;

    const p = plane;

    // Ice builds up at altitude in the arctic night; venting or descending clears it.
    if (!harmless && !p.onGround) {
      const alt = p.y - terrainHeightAt(p.x, p.z);
      if (alt > 60) state.ice = clamp(state.ice + dt * 1.8, 0, 100);
      else state.ice = clamp(state.ice - dt * 4, 0, 100);
      if (state.ventTimer > 0) state.ice = clamp(state.ice - dt * 30, 0, 100);
      if (state.ice > 70) {
        p.speed *= 1 - dt * 0.15;
        p.hull = Math.max(0, p.hull - dt * 1.5);
        if (state.messageTimer <= 0) message('ICE CRITICAL // DESCEND OR VENT', 1.5);
      }
    }

    const throttleTarget = clamp(Number.isFinite(controls.throttle) ? controls.throttle : p.throttle, 0, 1);
    p.throttle += (throttleTarget - p.throttle) * Math.min(1, dt * 4);
    const pitchCommand = clamp(controls.pitch || 0, -1, 1);
    const rollCommand = clamp(controls.roll || 0, -1, 1);

    // Fuel reserve drains under power; gates are the meaningful refill opportunity.
    if (!harmless) {
      const fuelGain = p.throttle < 0.5 ? 0.18 : 0;
      p.battery = clamp(p.battery + (fuelGain - 0.12 - p.throttle * 0.55) * dt, 0, PLANE.maxBattery);
      const cooling = 2.5 + (1 - p.throttle) * 3 + (state.ventTimer > 0 ? 15 : 0);
      p.heat = clamp(p.heat + (p.throttle * 7 + p.speed * 0.018 - cooling) * dt, 0, PLANE.maxHeat);
      if (p.heat > 90) {
        p.hull = Math.max(0, p.hull - (p.heat - 90) * 0.08 * dt);
        p.damage = 100 - p.hull;
      }
    }

    const thrust = p.battery > 0 || harmless ? PLANE.idleThrust + p.throttle * PLANE.maxThrust : PLANE.idleThrust * 0.35;
    p.speed += (thrust - PLANE.drag * p.speed * p.speed) * dt;
    p.speed = clamp(p.speed, 0, PLANE.maxSpeed);
    if (p.onGround && p.throttle < 0.1) p.speed *= 1 - dt * 0.5;

    const authority = clamp(p.speed / 60, 0.25, 1);
    p.pitch += pitchCommand * PLANE.pitchRate * authority * dt;
    p.pitch = clamp(p.pitch, -0.52, 0.52);
    if (pitchCommand === 0) p.pitch *= 1 - dt * 2.2;
    p.roll += rollCommand * PLANE.rollRate * authority * dt;
    p.roll = clamp(p.roll, -0.85, 0.85);
    if (rollCommand === 0) p.roll *= 1 - dt * 2.7;
    p.heading += p.roll * PLANE.turnRate * authority * dt;
    p.heading = Math.atan2(Math.sin(p.heading), Math.cos(p.heading));

    p.stall = !p.onGround && p.speed < PLANE.stallSpeed;
    if (!p.onGround) {
      const liftAssist = p.stall ? -22 : 1.5;
      const targetVy = Math.sin(p.pitch) * p.speed * 0.72 + liftAssist;
      p.vy += (targetVy - p.vy) * Math.min(1, dt * 2.4);
      if (p.stall) {
        p.vy -= 18 * dt;
        p.pitch -= dt * 0.35;
        if (!harmless) state.events |= EVENT_STALL;
      }
    } else {
      p.vy = 0;
    }

    p.x += p.speed * Math.sin(p.heading) * dt;
    p.z += p.speed * Math.cos(p.heading) * dt;
    p.y += p.vy * dt;
    if (p.y > 180) { p.y = 180; p.vy = Math.min(0, p.vy); }

    const ground = terrainHeightAt(p.x, p.z);
    if (p.onGround) {
      p.y = ground + 2;
      // A little speed and nose-up command produce a predictable runway departure.
      if (p.speed > 56 && (p.pitch > 0.025 || p.speed > 68)) {
        p.onGround = false;
        p.vy = 4 + Math.max(0, p.pitch) * p.speed * 0.3;
        p.y += 1;
      }
    } else if (p.y <= ground + 2) {
      const impact = Math.abs(p.vy) + p.speed * 0.1;
      if (impact > 78 && !harmless) {
        crash('COURIER LOST // TERRAIN IMPACT');
      } else {
        p.onGround = true; p.y = ground + 2; p.vy = 0; p.pitch = 0; p.roll = 0;
        if (impact > 28 && !harmless) {
          const damage = Math.round(impact * 0.12);
          p.hull = Math.max(0, p.hull - damage); p.damage = 100 - p.hull;
          addDamageNumber(p.x, p.y + 7, p.z, damage);
          spawnParticles(p.x, p.y, p.z, 10, 'smoke');
          message('HARD TOUCHDOWN // HULL -' + damage, 2);
        }
      }
    }

    if (!harmless && p.hull <= 0 && !p.crashed) crash('COURIER LOST // HULL FAILURE');

    // Beacon gates are generous three-dimensional targets and restore fuel reserve.
    if (!harmless) {
      for (const gate of gates) {
        if (gate.passed) continue;
        const dx = p.x - gate.x, dy = p.y - gate.y, dz = p.z - gate.z;
        if (Math.sqrt(dx * dx + dy * dy + dz * dz) < gate.radius + 14) {
          gate.passed = true;
          state.gatesPassed += 1;
          state.score += 200;
          p.battery = Math.min(PLANE.maxBattery, p.battery + 30);
          p.heat = Math.max(0, p.heat - 18);
          state.events |= EVENT_GATE;
          message('BEACON ' + String(state.gatesPassed).padStart(2, '0') + ' // FUEL +30  HEAT -18', 2.6);
          const gateLabels = ['FIRST LIGHT', 'HALFWAY', 'FINAL BEACON'];
          bigText(gateLabels[state.gatesPassed - 1] || 'BEACON CLEAR', '+' + 200 + ' PTS  //  FUEL +30', '#00ffcc', 2.0);
          addDamageNumber(gate.x, gate.y + 10, gate.z, 200, 'gate');
          spawnParticles(gate.x, gate.y, gate.z, 24, 'spark');
        }
      }
    }

    // The raider telegraphs every shot for 0.7 seconds; tracers and numbers persist.
    if (!harmless && !raider.destroyed && state.gatesPassed < MISSION.gateCount) {
      if (!raider.active && (p.z > 170 || state.gatesPassed > 0)) raider.active = true;
      if (raider.active) {
        raider.phase += dt * 0.9;
        const targetX = p.x + Math.sin(p.heading) * 75 + Math.cos(p.heading) * 55;
        const targetZ = p.z + Math.cos(p.heading) * 75 - Math.sin(p.heading) * 55;
        const targetY = p.y + 18 + Math.sin(raider.phase) * 8;
        raider.x += (targetX - raider.x) * Math.min(1, dt * 1.7);
        raider.z += (targetZ - raider.z) * Math.min(1, dt * 1.7);
        raider.y += (targetY - raider.y) * Math.min(1, dt * 1.7);
        raider.fireTimer -= dt;
        if (raider.fireTimer <= 0) {
          raider.fireTimer = RAIDER.fireInterval;
          const dx = p.x - raider.x, dy = p.y - raider.y, dz = p.z - raider.z;
          const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (distance < RAIDER.range) {
            state.events |= EVENT_FIRE;
            tracers.push({ x: raider.x, y: raider.y, z: raider.z,
              tx: p.x, ty: p.y, tz: p.z, life: 0.22, maxLife: 0.22, friendly: false });
            if (random() < RAIDER.hitChance) {
              const damage = Math.round(RAIDER.damageMin + random() * (RAIDER.damageMax - RAIDER.damageMin));
              p.hull = Math.max(0, p.hull - damage); p.damage = 100 - p.hull;
              addDamageNumber(p.x, p.y + 8, p.z, damage, 'hit');
              state.events |= EVENT_HIT;
              spawnParticles(p.x, p.y, p.z, 7, 'spark');
              if (p.hull <= 0) { state.overReason = 'SHOT DOWN BY RAIDER'; crash('COURIER LOST // RAIDER FIRE'); }
              else if (damage >= 6) bigText('HULL HIT', '-' + damage + ' AIRFRAME', '#ff4444', 1.2);
            }
          }
        }
      }
    } else if (raider.active && state.gatesPassed >= MISSION.gateCount) {
      raider.active = false;
    }

    for (let i = tracers.length - 1; i >= 0; i -= 1) {
      tracers[i].life -= dt;
      if (tracers[i].life <= 0) tracers.splice(i, 1);
    }
    for (let i = damageNumbers.length - 1; i >= 0; i -= 1) {
      const number = damageNumbers[i];
      number.life -= dt; number.y += dt * 8;
      if (number.life <= 0) damageNumbers.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const particle = particles[i];
      particle.life -= dt;
      particle.x += particle.vx * dt; particle.y += particle.vy * dt; particle.z += particle.vz * dt;
      particle.vy -= 10 * dt;
      if (particle.life <= 0) particles.splice(i, 1);
    }

    if (!harmless && !p.crashed) {
      const runway = MISSION.finishRunway;
      const onFinish = p.onGround && p.z >= runway.start && p.z <= runway.end && Math.abs(p.x) < runway.width / 2;
      if (state.gatesPassed >= MISSION.gateCount && onFinish) {
        if (p.speed < 68) {
          state.landed = true;
          state.landingGrade = gradeLanding(p);
          state.timeBonus = recoveryBonus(state);
          state.screen = SCREEN_WIN;
          state.events |= EVENT_WIN;
          state.score += state.timeBonus;
          state.message = ''; state.messageTimer = 0;
          bigText('TOUCHDOWN', 'GRADE ' + state.landingGrade + '  //  +' + state.timeBonus, '#44ff88', 3.0);
        } else if (state.messageTimer <= 0) {
          message('RUNWAY 27 // S TO BRAKE BELOW 132 KT', 1.2);
        }
      } else if (state.gatesPassed >= MISSION.gateCount && state.messageTimer <= 0 && p.z > 800) {
        message('FINAL // RUNWAY 27 AHEAD // LAND BELOW 132 KT', 1.2);
      }
      if (state.timeLeft <= 0 && state.screen === SCREEN_PLAY) {
        state.screen = SCREEN_OVER;
        state.overReason = 'FUEL EXHAUSTED';
        message('NIGHTFALL // MISSION TIME EXPIRED', 4);
      }
    }
    return state.events;
  }

  function playerVent() {
    if (state.screen !== SCREEN_PLAY) return false;
    if (state.coolant <= 0) { message('VENT EMPTY // USE BEACON GATES', 1.8); return false; }
    if (plane.heat < 20) { message('VENT NOT NEEDED // HEAT NOMINAL', 1.5); return false; }
    state.coolant -= 1;
    plane.heat = Math.max(0, plane.heat - 38);
    state.ventTimer = 1.5;
    plane.speed *= 0.97;
    state.events |= EVENT_VENT;
    message('HEAT VENT // COOLANT ' + state.coolant + ' REMAINING', 2);
    spawnParticles(plane.x, plane.y + 2, plane.z, 18, 'vent');
    return true;
  }

  function playerFire() {
    if (state.screen !== SCREEN_PLAY || state.fireCooldown > 0 || !raider.active || raider.destroyed) return false;
    const p = plane;
    const dx = raider.x - p.x, dy = raider.y - p.y, dz = raider.z - p.z;
    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (distance > 250) return false;
    const forwardX = Math.sin(p.heading), forwardZ = Math.cos(p.heading);
    if ((dx * forwardX + dz * forwardZ) / (distance || 1) < 0.25) return false;
    state.fireCooldown = 0.28;
    const damage = 20 + Math.round(random() * 8);
    raider.hp -= damage;
    addDamageNumber(raider.x, raider.y + 5, raider.z, damage, 'hit');
    tracers.push({ x: p.x, y: p.y, z: p.z, tx: raider.x, ty: raider.y, tz: raider.z,
      life: 0.18, maxLife: 0.18, friendly: true });
    spawnParticles(raider.x, raider.y, raider.z, 8, 'spark');
    state.events |= EVENT_FIRE;
    if (raider.hp <= 0) {
      raider.hp = 0; raider.destroyed = true; raider.active = false;
      state.score += 300; state.events |= EVENT_RAIDER_DOWN;
      message('RAIDER DISABLED // +300', 2.6);
      spawnParticles(raider.x, raider.y, raider.z, 32, 'fire');
    }
    return true;
  }

  reset();
  return { state, reset, step, playerFire, playerVent, playerFlare: playerVent,
    terrainHeightAt, spawnParticles };
}
