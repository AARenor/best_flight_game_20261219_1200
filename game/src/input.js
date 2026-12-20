// Keyboard actions are latched until the next animation frame.
export const CONFIRM = 1;
export const PAUSE = 2;
export const RESTART = 4;
export const DECOY = 8;

const HANDLED = new Set([
  'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyI', 'KeyK',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyF', 'Space', 'Enter', 'KeyE', 'KeyQ', 'KeyP', 'Escape', 'KeyR',
]);

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseActive = false;
  let mouseFire = false;
  window.addEventListener('keydown', (event) => {
    if (HANDLED.has(event.code)) event.preventDefault();
    held.add(event.code);
    if (event.repeat) return;
    if (event.code === 'Enter' || event.code === 'Space') actions |= CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= PAUSE;
    if (event.code === 'KeyR') actions |= RESTART;
    if (event.code === 'KeyQ') actions |= DECOY;
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => { held.clear(); mouseFire = false; mouseActive = false; });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = (event.clientX - rect.left) / rect.width * 2 - 1;
    mouseY = (event.clientY - rect.top) / rect.height * 2 - 1;
    mouseActive = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button === 0) { mouseFire = true; actions |= CONFIRM; }
  });
  window.addEventListener('pointerup', (event) => { if (event.button === 0) mouseFire = false; });
  canvas.addEventListener('pointerleave', () => { mouseActive = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  const axis = (positive, negative) => Number(positive.some((key) => held.has(key))) -
    Number(negative.some((key) => held.has(key)));
  function pointerAxis(value) {
    const magnitude = Math.abs(value);
    if (magnitude < 0.12) return 0;
    const scaled = Math.min(1, (magnitude - 0.12) / 0.88);
    return Math.sign(value) * scaled * scaled * (3 - 2 * scaled);
  }
  return {
    throttle() { return axis(['KeyW'], ['KeyS']); },
    roll() {
      const keys = axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']);
      return keys || (mouseActive ? pointerAxis(mouseX) : 0);
    },
    pitch() {
      const keys = axis(['KeyI', 'ArrowUp'], ['KeyK', 'ArrowDown']);
      return keys || (mouseActive ? pointerAxis(-mouseY) : 0);
    },
    fire() { return held.has('KeyF') || held.has('Space') || mouseFire; },
    recover() { return held.has('KeyE'); },
    resetSteering() { mouseActive = false; },
    takeActions() { const result = actions; actions = 0; return result; },
  };
}
