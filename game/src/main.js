// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps, and the renderer paints what is there. The game moves between five screens:
// title, play, paused, win and game over.
//
// ?seed=N fixes the terrain and ring layout. ?shot=start|play|end (with &seed=N) stages
// that scene instead of running the loop, paints it and sets window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CRASH, EVENT_HIT, EVENT_RING, EVENT_STALL, EVENT_WIN,
  SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_FIRE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, world.terrainHeightAt);
const input = createInput(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

let best = readBest();

function announce(text) {
  if (status) status.textContent = text;
}

function runShot(name) {
  const { screen, best: shotBest } = stageShot(name, world);
  renderer.draw(world.state, screen, shotBest);
  renderer.draw(world.state, screen, shotBest);
  window.__shotReady = true;
  announce('Screenshot scene: ' + name);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let last = performance.now();
  let accumulator = 0;

  function frame(now) {
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const actions = input.takeActions();

    if (actions & ACTION_CONFIRM) {
      audio.start();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
        world.reset();
        world.state.screen = SCREEN_PLAY;
        screen = SCREEN_PLAY;
        announce('Flying. Reach the rings and land back on the runway.');
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; announce('Paused.'); }
      else if (screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; announce('Resumed.'); }
    }
    if (actions & ACTION_FIRE && screen === SCREEN_PLAY) {
      if (world.playerFire()) audio.fire();
    }

    if (screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const controls = {
          throttle: input.throttleAxis() > 0 ? Math.min(1, world.state.plane.throttle + 0.05) : input.throttleAxis() < 0 ? Math.max(0, world.state.plane.throttle - 0.05) : world.state.plane.throttle,
          pitch: input.pitchAxis(),
          roll: input.rollAxis(),
        };
        const events = world.step(STEP, controls, false);
        if (events & EVENT_RING) audio.ring();
        if (events & EVENT_HIT) audio.hit();
        if (events & EVENT_STALL) audio.stall();
        if (events & EVENT_CRASH) { audio.crash(); screen = SCREEN_OVER; }
        if (events & EVENT_WIN) {
          audio.win();
          screen = SCREEN_WIN;
          if (world.state.score > best) { best = world.state.score; saveBest(best); }
        }
        if (world.state.screen === SCREEN_OVER) screen = SCREEN_OVER;
        if (world.state.screen === SCREEN_WIN) screen = SCREEN_WIN;
      }
      audio.update(world.state.plane.throttle, world.state.plane.speed, world.state.plane.stall, world.state.plane.damage);
    } else if (screen === SCREEN_TITLE) {
      // Idle backdrop: the world advances harmlessly behind the title panel
      accumulator += dt;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        world.step(STEP, { throttle: 0.1, pitch: 0, roll: 0 }, true);
      }
    }

    world.state.screen = screen;
    renderer.draw(world.state, screen, best);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
