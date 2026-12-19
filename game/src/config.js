// Flight dimensions are in world units; X is east, Y is up, and Z is north.
export const VIEW = { width: 1280, height: 720, fov: 1080, camBack: 62, camUp: 19 };
export const STEP = 1 / 60;

export const PLANE = {
  maxSpeed: 150,
  stallSpeed: 32,
  maxFuel: 100,
  maxHull: 100,
  maxThrust: 24,
  drag: 0.00155,
  turnRate: 1.04,
  pitchRate: 2.5,
  rollRate: 3,
  radius: 2.7,
  takeoffSpeed: 38,
  maxLandingSpeed: 92,
  maxLandingSink: 14,
};

export const MISSION = {
  timeLimit: 120,
  startRunway: { start: -110, end: 220, width: 54, name: '09' },
  finishRunway: { start: 930, end: 1260, width: 60, name: '27' },
  gauge: { x: 0, z: 360, y: 55, radius: 120 },
  pontoon: { x: 0, z: 650, y: 12, radius: 95 },
};

export const DRONE = {
  fireInterval: 0.7,
  maxHp: 60,
  range: 280,
  damageMin: 3,
  damageMax: 5,
  hitChance: 0.6,
};

export const PALETTE = {
  skyTop: '#78b9c9', skyMid: '#add6d7', skyLow: '#e5e6d3', horizon: '#f5e8ce',
  water: '#70aab1', waterLight: '#b5d5cd', waterDark: '#4d8189',
  marsh: '#a2a780', marshDark: '#77866d', mud: '#aaa484', sand: '#d8ccaa',
  runway: '#686a62', runwayEdge: '#e5d7b4', runwayLine: '#faf0d9',
  plane: '#f2e7d4', planeLight: '#fff8e9', planeDark: '#c36350', wing: '#eee1c9',
  glass: '#4c7b80', drone: '#d46954', droneDark: '#79483c',
  hud: '#f7d99c', hudCool: '#96d9cf', text: '#fff8e9', textDim: '#bfd4ca',
  panel: '#183d40', panelEdge: '#64958c', warning: '#fa8b65', good: '#a6ddb1',
  tracer: '#fff0b6', smoke: '#d4dfd5', medal: '#f5d080',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO = 'ui-monospace, "SF Mono", "Cascadia Code", monospace';
export const BEST_KEY = 'siltwing-floodline-dispatch.best';
