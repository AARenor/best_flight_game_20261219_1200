// Keyboard and pointer controls. Held axes are continuous; actions are latched
// so a press between animation frames is never lost.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_FIRE = 4;
export const ACTION_FLARE = 8;
const CONTROLS = new Set(['KeyW','KeyS','KeyI','KeyK','KeyA','KeyD','KeyJ','KeyL',
  'ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Enter','KeyP','Escape','KeyF','KeyE']);

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseActive = false;
  window.addEventListener('keydown', (event) => {
    if (CONTROLS.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM;
    else if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    else if (event.code === 'KeyF') actions |= ACTION_FIRE;
    else if (event.code === 'KeyE') actions |= ACTION_FLARE;
  });
  window.addEventListener('keyup', (event) => { held.delete(event.code); });
  window.addEventListener('blur', () => { held.clear(); mouseActive = false; });
  target.addEventListener('pointermove', (event) => {
    const rect = target.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouseY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    mouseActive = true;
  });
  target.addEventListener('pointerdown', (event) => {
    if (event.button === 2) actions |= ACTION_FLARE;
    else if (event.button === 0) actions |= ACTION_CONFIRM | ACTION_FIRE;
  });
  target.addEventListener('contextmenu', (event) => { event.preventDefault(); });
  target.addEventListener('pointerleave', () => { mouseActive = false; });
  const axis = (positive, negative) => (positive.some((k) => held.has(k)) ? 1 : 0) -
    (negative.some((k) => held.has(k)) ? 1 : 0);
  const pointerAxis = (value) => {
    const deadzone = 0.08;
    const magnitude = Math.abs(value);
    if (magnitude <= deadzone) return 0;
    const scaled = (magnitude - deadzone) / (1 - deadzone);
    return Math.sign(value) * scaled * scaled * (3 - 2 * scaled);
  };
  return {
    throttleAxis() { return axis(['KeyW'], ['KeyS']); },
    pitchAxis() {
      let value = axis(['KeyI', 'ArrowUp'], ['KeyK', 'ArrowDown']);
      if (mouseActive && value === 0) value = pointerAxis(-mouseY);
      return Math.max(-1, Math.min(1, value));
    },
    rollAxis() {
      let value = axis(['KeyD', 'ArrowRight', 'KeyL'], ['KeyA', 'ArrowLeft', 'KeyJ']);
      if (mouseActive && value === 0) value = pointerAxis(mouseX);
      return Math.max(-1, Math.min(1, value));
    },
    takeActions() { const taken = actions; actions = 0; return taken; },
  };
}
