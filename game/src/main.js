// Offline boot, fixed-step flight loop and deterministic screenshot entry points.
import { BEST_KEY, STEP } from './config.js';
import { createWorld, EVENT_CRASH, EVENT_DECOY, EVENT_FIRE, EVENT_RECOVERY, EVENT_HIT,
  EVENT_DRONE_DOWN, EVENT_STALL, EVENT_WIN, SCREEN_OVER, SCREEN_PAUSED,
  SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';
import { CONFIRM, DECOY, PAUSE, RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const parsedSeed = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(parsedSeed) ? parsedSeed : 1;
const shot = params.get('shot');
const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function announce(message) { status.textContent = message; }
function loadBest() {
  try { return Number.parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; }
  catch { return 0; }
}
function saveBest(score) {
  try { localStorage.setItem(BEST_KEY, String(score)); } catch { /* Optional local score. */ }
}

function showShot(name) {
  stageShot(name, world);
  renderer.draw(world.state, 0);
  requestAnimationFrame(() => {
    renderer.draw(world.state, 0);
    window.__shotReady = true;
    announce('GOLDEN HOUR / SALVAGE RUN screenshot: ' + name + '.');
  });
}

function run() {
  let best = loadBest();
  let last = performance.now();
  let accumulator = 0;
  let throttle = world.state.plane.throttle;
  let pendingDecoy = false;

  function startFlight() {
    world.reset();
    world.state.screen = SCREEN_PLAY;
    throttle = world.state.plane.throttle;
    accumulator = 0;
    pendingDecoy = false;
    input.resetSteering();
    audio.start();
    announce('Flight started. Recover three pods with E, defend against the drone, then land on the mesa runway.');
  }
  function handleEvents(events) {
    if (events & EVENT_FIRE) audio.fire();
    if (events & EVENT_RECOVERY) { audio.recovery(); announce('Salvage pod ' + world.state.podIndex + ' of 3 recovered.'); }
    if (events & EVENT_HIT) { audio.hit(); announce('Aircraft hit. Hull ' + Math.round(world.state.plane.hull) + ' percent.'); }
    if (events & EVENT_DECOY) audio.decoy();
    if (events & EVENT_DRONE_DOWN) { audio.recovery(); announce('Rival drone disabled. Recover all pods and land on the mesa runway.'); }
    if (events & EVENT_STALL) announce('Stall warning. Lower the nose and add power.');
    if (events & EVENT_WIN) {
      audio.win();
      if (world.state.score > best) { best = world.state.score; saveBest(best); }
      announce('Salvage complete. Landing grade ' + world.state.landingGrade + '.');
    }
    if (events & EVENT_CRASH) { audio.crash(); announce('Flight ended: ' + world.state.overReason + '.'); }
  }

  function frame(now) {
    const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
    last = now;
    const actions = input.takeActions();
    let screen = world.state.screen;
    if (actions & RESTART) startFlight();
    else if (actions & CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_WIN || screen === SCREEN_OVER) startFlight();
      else if (screen === SCREEN_PAUSED) { world.state.screen = SCREEN_PLAY; announce('Flight resumed.'); }
    }
    screen = world.state.screen;
    if (actions & PAUSE) {
      if (screen === SCREEN_PLAY) { world.state.screen = SCREEN_PAUSED; announce('Flight paused.'); }
      else if (screen === SCREEN_PAUSED) { world.state.screen = SCREEN_PLAY; announce('Flight resumed.'); }
    }
    if (world.state.screen === SCREEN_PLAY) {
      if (actions & DECOY) pendingDecoy = true;
      accumulator += dt;
      while (accumulator >= STEP && world.state.screen === SCREEN_PLAY) {
        throttle = clamp(throttle + input.throttle() * STEP * 0.65, 0, 1);
        world.step(STEP, { throttle, pitch: input.pitch(), roll: input.roll(),
          fire: input.fire(), tractor: input.recover(), decoy: pendingDecoy });
        pendingDecoy = false;
        handleEvents(world.state.events);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      pendingDecoy = false;
    }
    audio.update(world.state.plane.throttle, world.state.plane.speed, world.state.screen === SCREEN_PLAY);
    renderer.draw(world.state, best);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot === 'start' || shot === 'play' || shot === 'end' || shot === 'damage') showShot(shot);
else run();
