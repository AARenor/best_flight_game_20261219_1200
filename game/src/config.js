// Every tuning number, colour and mission definition in one place.
// World axes: X east, Y up, Z north (forward). The camera chases the plane.

export const VIEW = { width: 1280, height: 720, fov: 900, camBack: 42, camUp: 14 };

export const STEP = 1 / 60;

export const PLANE = {
  maxThrust: 34,
  idleThrust: 4,
  drag: 0.0012,
  liftFactor: 1.8,
  gravity: 22,
  turnRate: 1.4,
  pitchRate: 1.1,
  rollRate: 2.8,
  stallSpeed: 38,
  maxSpeed: 160,
  minSpeed: 0,
  fuelBurnIdle: 0.15,
  fuelBurnFull: 1.8,
  maxFuel: 100,
  maxDamage: 100,
  crashSpeed: 55,
  radius: 3.5,
};

export const RING = { radius: 11, tube: 1.2, points: 100 };

export const DRONE = {
  speed: 55,
  fireInterval: 0.7,
  damageMin: 4,
  damageMax: 12,
  hitChance: 0.45,
  range: 220,
  radius: 2.5,
  maxHp: 60,
};

export const MISSION = {
  ringCount: 5,
  ringSpacing: 340,
  ringFirstZ: 420,
  runwayLength: 260,
  runwayWidth: 22,
  timeLimit: 120,
};

export const TERRAIN = {
  baseHeight: -8,
  peakHeight: 95,
  valleyDepth: -14,
  segmentLength: 60,
  seedOffset: 1337,
};

export const PALETTE = {
  skyTop: '#1a2a4a',
  skyMid: '#c96f4a',
  skyLow: '#f4a261',
  skyHorizon: '#ffe8c0',
  sun: '#fff4d6',
  mountainFar: '#5a4a6a',
  mountainMid: '#3d3050',
  mountainNear: '#241c38',
  ground: '#1a2e1a',
  groundAlt: '#224022',
  runway: '#2a2a30',
  runwayLine: '#e8e8f0',
  runwayEdge: '#c9a84c',
  ring: '#34e0c8',
  ringGlow: '#1a8a7a',
  ringPassed: '#2a5a4a',
  planeBody: '#d94f3d',
  planeWing: '#f0e8d8',
  planeDark: '#8a2a20',
  planeGlass: '#7ec8e3',
  drone: '#c03040',
  droneDark: '#601020',
  hud: '#34e0c8',
  hudDim: '#1a6a5a',
  hudWarn: '#ff5a3c',
  hudBg: '#0a1a1a',
  text: '#e8f4f0',
  textDim: '#7aa89a',
  panel: '#0d1f1f',
  panelEdge: '#1a3a3a',
  damage: '#ff5a3c',
  fuel: '#f4c04a',
  tracer: '#ffaa33',
  smoke: '#555566',
  fire: '#ff7733',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO = 'ui-monospace, "SF Mono", "Cascadia Code", monospace';

export const BEST_KEY = 'skyhauler.best';
