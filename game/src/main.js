// Boot, fixed-step mission loop and deterministic screenshot entry points.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CRASH, EVENT_GATE, EVENT_HIT, EVENT_RAIDER_DOWN,
  EVENT_STALL, EVENT_VENT, EVENT_WIN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY,
  SCREEN_TITLE, SCREEN_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_FIRE, ACTION_PAUSE, ACTION_VENT, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;
const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, world.terrainHeightAt);
const input = createInput(canvas);
const audio = createAudio();
const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; }
  catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* storage is optional */ }
}
let best = readBest();
function announce(text) { if (status) status.textContent = text; }

function runShot(name) {
  const staged = stageShot(name, world);
  renderer.draw(world.state, staged.screen, staged.best);
  requestAnimationFrame(() => {
    renderer.draw(world.state, staged.screen, staged.best);
    window.__shotReady = true;
    announce('Screenshot scene: ' + name);
  });
}

function runGame() {
  let screen = SCREEN_TITLE;
  let last = performance.now();
  let accumulator = 0;
  let throttleCommand = 0;
  world.state.screen = screen;
  function startFlight() {
    world.reset();
    screen = SCREEN_PLAY;
    world.state.screen = screen;
    throttleCommand = 0.24;
    accumulator = 0;
    audio.start();
    announce('Aurora Courier flight started. Three beacon gates, then runway 27 at Kanger Base.');
  }
  function handleEvents(events) {
    if (events & EVENT_GATE) audio.gate();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_VENT) audio.vent();
    if (events & EVENT_RAIDER_DOWN) audio.gate();
    if (events & EVENT_STALL) announce('Stall warning: lower the nose.');
    if (events & EVENT_WIN) {
      audio.win();
      if (world.state.score > best) { best = world.state.score; saveBest(best); }
      announce('Mission complete. Landing grade ' + world.state.landingGrade + '.');
    }
    if (events & EVENT_CRASH) { audio.crash(); announce(world.state.message); }
  }
  function frame(now) {
    const dt = Math.min(MAX_FRAME, Math.max(0, (now - last) / 1000));
    last = now;
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_WIN || screen === SCREEN_OVER) startFlight();
      else if (screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; world.state.screen = screen; }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED; world.state.screen = screen; announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY; world.state.screen = screen; announce('Resumed.');
      }
    }
    if (screen === SCREEN_PLAY) {
      throttleCommand = clamp(throttleCommand + input.throttleAxis() * dt * 0.8, 0, 1);
      if (actions & ACTION_FIRE) { if (world.playerFire()) audio.fire(); }
      if (actions & ACTION_VENT) world.playerVent();
      accumulator += dt;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        const events = world.step(STEP, { throttle: throttleCommand,
          pitch: input.pitchAxis(), roll: input.rollAxis() });
        handleEvents(events);
        accumulator -= STEP;
        if (world.state.screen !== SCREEN_PLAY) {
          screen = world.state.screen;
          if (screen === SCREEN_WIN && world.state.score > best) { best = world.state.score; saveBest(best); }
        }
      }
    } else {
      accumulator = 0;
    }
    audio.update(throttleCommand, world.state.plane.speed);
    renderer.draw(world.state, screen, best);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot === 'start' || shot === 'play' || shot === 'end' || shot === 'damage') runShot(shot);
else runGame();
