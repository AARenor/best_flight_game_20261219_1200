// Solara Sunline Courier: deterministic desert flight tuning and shared palette.
// World axes are X east, Y up and Z north; the chase camera follows the courier.
export const VIEW = { width: 1280, height: 720, fov: 1080, camBack: 62, camUp: 19 };
export const STEP = 1 / 60;
export const PLANE = {
  maxThrust: 42, idleThrust: 3, drag: 0.00082, maxSpeed: 150,
  stallSpeed: 32, turnRate: 1.35, pitchRate: 1.05, rollRate: 2.5,
  maxBattery: 100, maxHeat: 100, maxHull: 100, radius: 3.5,
};
export const MISSION = {
  gateCount: 3, gateZ: [280, 520, 760], gateRadius: 35,
  startRunway: { start: -110, end: 220, width: 46, name: '09' },
  finishRunway: { start: 900, end: 1260, width: 54, name: '09' },
  timeLimit: 120,
};
export const RAIDER = {
  fireInterval: 0.7, range: 270, damageMin: 3, damageMax: 7,
  hitChance: 0.14, maxHp: 60, radius: 3,
};
export const PALETTE = {
  skyTop: '#203b59', skyMid: '#b86f68', skyLow: '#f4bd7d', horizon: '#ffe0a3',
  sun: '#fff2c2', farMesa: '#8c6270', midMesa: '#b66f5c', nearMesa: '#74454a',
  sand: '#d99a62', sandLight: '#f2c47f', sandDark: '#b97555', duneLine: '#f7d99a',
  runway: '#263b48', runwayEdge: '#ffd36a', runwayLine: '#fff1c7',
  gate: '#63f3d4', gateHot: '#ffd166', gatePassed: '#7ba99f',
  plane: '#f27b54', planeLight: '#ffd29a', planeDark: '#8e3f43', wing: '#f5e7c8',
  solar: '#245b78', solarLight: '#63c5d4', glass: '#b9f2ef',
  raider: '#ef5b67', raiderDark: '#571f38', hud: '#ffd166', hudCool: '#63f3d4',
  text: '#fff7e8', textDim: '#d5c5b2', panel: '#142b3a', panelEdge: '#52717a',
  warning: '#ff6b6b', good: '#8de2b0', tracer: '#fff0a6', smoke: '#d7b18e',
};
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO = 'ui-monospace, "SF Mono", "Cascadia Code", monospace';
export const BEST_KEY = 'solara-sunline.best';
