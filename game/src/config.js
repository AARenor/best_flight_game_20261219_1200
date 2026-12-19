// Aurora Courier: deterministic arctic night flight tuning and shared palette.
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
  startRunway: { start: -110, end: 220, width: 46, name: '27' },
  finishRunway: { start: 900, end: 1260, width: 54, name: '27' },
  timeLimit: 120,
};
export const RAIDER = {
  fireInterval: 0.7, range: 270, damageMin: 3, damageMax: 7,
  hitChance: 0.14, maxHp: 60, radius: 3,
};
export const PALETTE = {
  skyTop: '#050818', skyMid: '#0d1b3d', skyLow: '#1a2f5e', horizon: '#2d4a7a',
  auroraA: '#00ffaa', auroraB: '#aa00ff', auroraC: '#00ccff',
  star: '#ffffff', moon: '#fff8e0', moonGlow: '#fff8e022',
  farPeak: '#1a2440', midPeak: '#243358', nearPeak: '#2d4070',
  snow: '#d8e4f0', snowLight: '#f0f6ff', snowDark: '#a8bcd4', iceLine: '#c0d8f0',
  runway: '#1a2030', runwayEdge: '#ffaa33', runwayLine: '#ffeedd',
  gate: '#00ffcc', gateHot: '#ffcc00', gatePassed: '#448877',
  plane: '#ff6633', planeLight: '#ffaa66', planeDark: '#aa3311', wing: '#ffeedd',
  solar: '#1a3a5a', solarLight: '#44aaff', glass: '#aaddff',
  raider: '#ff3355', raiderDark: '#661122', hud: '#ffcc00', hudCool: '#00ffcc',
  text: '#ffffff', textDim: '#88aacc', panel: '#0a1428', panelEdge: '#2a4a7a',
  warning: '#ff4444', good: '#44ff88', tracer: '#ffffaa', smoke: '#8899aa',
  ice: '#aaddff', iceWarn: '#ff8844', medal: '#ffdd44',
};
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO = 'ui-monospace, "SF Mono", "Cascadia Code", monospace';
export const BEST_KEY = 'aurora-courier.best';
