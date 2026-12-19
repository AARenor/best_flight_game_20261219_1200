// Keyboard and mouse input. Held keys give continuous controls (throttle, pitch, roll);
// one-shot presses (start, restart, pause, fire) are queued as bit flags and taken once
// by the loop, so a press between two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_FIRE = 4;

const THROTTLE_UP = new Set(['KeyW', 'ArrowUp']);
const THROTTLE_DN = new Set(['KeyS', 'ArrowDown']);
const PITCH_UP = new Set(['KeyI', 'ArrowUp']);
const PITCH_DN = new Set(['KeyK', 'ArrowDown']);
const ROLL_L = new Set(['KeyA', 'ArrowLeft', 'KeyJ']);
const ROLL_R = new Set(['KeyD', 'ArrowRight', 'KeyL']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const FIRE = new Set(['KeyF', 'KeyJ']);

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseActive = false;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (CONFIRM.has(event.code) || PAUSE.has(event.code) || FIRE.has(event.code)) event.preventDefault();
      return;
    }
    held.add(event.code);
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (FIRE.has(event.code)) actions |= ACTION_FIRE;
    if (THROTTLE_UP.has(event.code) || THROTTLE_DN.has(event.code) || ROLL_L.has(event.code) ||
        ROLL_R.has(event.code) || CONFIRM.has(event.code) || PAUSE.has(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => { held.delete(event.code); });
  window.addEventListener('blur', () => { held.clear(); mouseActive = false; });
  target.addEventListener('pointermove', (event) => {
    const rect = target.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouseY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    mouseActive = true;
  });
  target.addEventListener('pointerdown', () => { actions |= ACTION_CONFIRM; });
  target.addEventListener('pointerleave', () => { mouseActive = false; });

  return {
    throttleAxis() {
      return (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
    },
    pitchAxis() {
      let v = (held.has('KeyI') ? 1 : 0) - (held.has('KeyK') ? 1 : 0);
      if (mouseActive && v === 0) v = -mouseY * 0.8;
      return Math.max(-1, Math.min(1, v));
    },
    rollAxis() {
      let v = (held.has('KeyD') || held.has('ArrowRight') || held.has('KeyL') ? 1 : 0) -
              (held.has('KeyA') || held.has('ArrowLeft') || held.has('KeyJ') ? 1 : 0);
      if (mouseActive && v === 0) v = mouseX * 0.8;
      return Math.max(-1, Math.min(1, v));
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
