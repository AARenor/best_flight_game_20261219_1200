// Flight units are metres and seconds; north is positive Z.
export const VIEW = { width: 1280, height: 720, fov: 720, camBack: 56, camUp: 24 };
export const STEP = 1 / 60;
export const LIMIT = 110;

export const FLIGHT = {
  maxSpeed: 165, stallSpeed: 54, maxFuel: 100, maxHull: 100,
  landingSpeed: 108, landingSink: 21, clearance: 3,
};

export const POD_LAYOUT = [
  { x: 0, y: 150, z: 520, rx: 95, ry: 65 },
  { x: -90, y: 175, z: 1120, rx: 95, ry: 65 },
  { x: 80, y: 145, z: 1720, rx: 95, ry: 65 },
];
export const RUNWAY = { x: 0, start: 3200, end: 4300, width: 220, y: 60, name: '07' };
export const DRONE = { maxHp: 100, interval: 0.7, range: 420 };
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO = 'ui-monospace, "SFMono-Regular", Consolas, monospace';
export const BEST_KEY = 'golden-hour-salvage-run.best';
