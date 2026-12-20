// Flight units are metres and seconds; north is positive Z.
export const VIEW = { width: 1280, height: 720, fov: 720, camBack: 56, camUp: 24 };
export const STEP = 1 / 60;
export const LIMIT = 110;

export const FLIGHT = {
  maxSpeed: 165, stallSpeed: 54, maxFuel: 100, maxHull: 100,
  landingSpeed: 108, landingSink: 21, clearance: 3,
};

export const GATE_LAYOUT = [
  { x: 0, y: 108, z: 430, rx: 100, ry: 72 },
  { x: -35, y: 122, z: 860, rx: 100, ry: 72 },
  { x: 35, y: 105, z: 1290, rx: 105, ry: 76 },
];

export const RUNWAY = { x: 0, start: 2550, end: 3210, width: 154, name: '04' };
export const RAIDER = { maxHp: 100, interval: 0.7, range: 420 };
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO = 'ui-monospace, "SFMono-Regular", Consolas, monospace';
export const BEST_KEY = 'nightglass-storm-interceptor.best';
