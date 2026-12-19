// Northstar Whiteout: daylight alpine flight, mission tuning and original palette.
// World axes: X east, Y up, Z north (forward); the renderer chases the rescue plane.
export const VIEW = { width: 1280, height: 720, fov: 1050, camBack: 58, camUp: 16 };
export const STEP = 1 / 60;

export const PLANE = {
  maxThrust: 38, idleThrust: 2, drag: 0.00105,
  liftFactor: 0.78, gravity: 12, turnRate: 1.5,
  pitchRate: 1.1, rollRate: 2.6, stallSpeed: 40,
  maxSpeed: 145, minSpeed: 0,
  fuelBurnIdle: 0.055, fuelBurnFull: 0.9,
  maxFuel: 100, maxDamage: 100, crashSpeed: 80, terrainDamage: 0.12, radius: 3.5,
};

export const RING = { radius: 26, tube: 1.6, points: 150 };
export const DRONE = {
  speed: 48, fireInterval: 0.7, damageMin: 2, damageMax: 5,
  hitChance: 0.10, range: 220, radius: 2.5, maxHp: 70,
};
export const MISSION = {
  ringCount: 3, ringSpacing: 220, ringFirstZ: 300,
  runwayLength: 340, runwayWidth: 42, timeLimit: 120,
};
export const WEATHER = { flareCount: 3, flareDuration: 4.5 };
export const TERRAIN = {
  baseHeight: -6, peakHeight: 74, valleyDepth: -4,
  segmentLength: 45, seedOffset: 7331,
};

export const PALETTE = {
  skyTop: '#5b9bd5', skyMid: '#8fc4e8', skyLow: '#d7ecf5', skyHorizon: '#f7f2d0',
  sun: '#fff7cf', mountainFar: '#a7b8c9', mountainMid: '#718da4', mountainNear: '#405d73',
  ground: '#d7e5e7', groundAlt: '#b7d2d5', groundLight: '#edf5ef',
  runway: '#38464d', runwayLine: '#fff4c2', runwayEdge: '#ffcc66',
  ring: '#ffd166', ringGlow: '#e76f51', ringPassed: '#7c9aa4',
  planeBody: '#e76f51', planeWing: '#f7f3e8', planeDark: '#9b3d32', planeGlass: '#bdefff',
  drone: '#d1495b', droneDark: '#6d213c',
  hud: '#ffd166', hudDim: '#8a6d3b', hudWarn: '#ff5d5d', hudBg: '#102a38',
  text: '#f7fbf5', textDim: '#b7d4d7', panel: '#102a38', panelEdge: '#3c6472',
  damage: '#ff5d5d', fuel: '#ff9f1c', tracer: '#fff3b0', smoke: '#d5e2e5', fire: '#ff7b42',
};
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO = 'ui-monospace, "SF Mono", "Cascadia Code", monospace';
export const BEST_KEY = 'northstar-rescue.best';
