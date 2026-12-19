// Tune the sortie, flight model and original sunset palette in one module.
// World axes: X east, Y up, Z north (forward); the renderer chases the courier.
export const VIEW = { width: 1280, height: 720, fov: 1000, camBack: 52, camUp: 13 };
export const STEP = 1 / 60;

export const PLANE = {
  maxThrust: 34, idleThrust: 5, drag: 0.0011,
  liftFactor: 0.72, gravity: 12, turnRate: 1.35,
  pitchRate: 1.05, rollRate: 2.4, stallSpeed: 28,
  maxSpeed: 135, minSpeed: 0,
  fuelBurnIdle: 0.06, fuelBurnFull: 0.72,
  maxFuel: 100, maxDamage: 100, crashSpeed: 82, radius: 3.5,
};

export const RING = { radius: 24, tube: 1.4, points: 125 };
export const DRONE = {
  speed: 45, fireInterval: 0.7, damageMin: 2, damageMax: 5,
  hitChance: 0.16, range: 210, radius: 2.5, maxHp: 60,
};
export const MISSION = {
  ringCount: 3, ringSpacing: 230, ringFirstZ: 330,
  runwayLength: 320, runwayWidth: 38, timeLimit: 120,
};
export const TERRAIN = {
  baseHeight: -8, peakHeight: 58, valleyDepth: -10,
  segmentLength: 50, seedOffset: 1337,
};

export const PALETTE = {
  skyTop: '#101a35', skyMid: '#59405f', skyLow: '#d66e52', skyHorizon: '#ffd58e',
  sun: '#fff1c7', mountainFar: '#76566f', mountainMid: '#493b58', mountainNear: '#252b43',
  ground: '#172d32', groundAlt: '#25454a', groundLight: '#386058',
  runway: '#20282d', runwayLine: '#f4e7c2', runwayEdge: '#e7b85c',
  ring: '#55f2d0', ringGlow: '#1b9e9b', ringPassed: '#41616a',
  planeBody: '#e65f45', planeWing: '#f4e7cf', planeDark: '#8e332d', planeGlass: '#8de1e7',
  drone: '#e34b5f', droneDark: '#651f38',
  hud: '#70f4d4', hudDim: '#397f7d', hudWarn: '#ff7066', hudBg: '#0b1c26',
  text: '#f3f5e9', textDim: '#9ab9b5', panel: '#0d2029', panelEdge: '#31515a',
  damage: '#ff7066', fuel: '#f6c85f', tracer: '#ffc05a', smoke: '#71808a', fire: '#ff8a4c',
};
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO = 'ui-monospace, "SF Mono", "Cascadia Code", monospace';
export const BEST_KEY = 'cinder-vector.best';
