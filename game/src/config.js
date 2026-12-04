// Tuning, palette and the seven sites of the Veridia system. One place holds
// every number a designer would reach for, so balance lives here and nowhere
// else. Distances are world units; the camera shows about 1280x800 of them.
export const VIEW_W = 1280;
export const VIEW_H = 800;

export const MISSION_SECONDS = 360; // six-minute flare window
export const COMPLETE_BONUS = 200;
export const FUEL_MAX = 100;
export const FUEL_BURN = 1.0; // per second of thrust
export const FUEL_SALVAGE = 15; // fuel recovered when a survey finishes
export const HULL_MAX = 100;
export const ASTEROID_HIT = 8;
export const THRUST = 900; // acceleration, world units / s^2
export const MAX_SPEED = 700;
export const DRAG = 0.55; // velocity retained per second with no thrust
export const BRAKE = 3.2; // extra damping while SPACE is held
export const SCAN_RANGE = 650; // from a site's edge
export const SCAN_SECONDS = 1.5;
export const SURVEY_RANGE = 120; // from a site's edge
export const SURVEY_SECONDS = 2.5;
export const REFUEL_RATE = 30; // fuel per second while docked

export const PALETTE = {
  bg: '#05070f',
  panel: 'rgba(8, 14, 28, 0.82)',
  panelEdge: '#2a3f66',
  text: '#dfe9ff',
  dim: '#8fa3c8',
  gold: '#ffd166',
  cyan: '#6ee7ff',
  green: '#7dff9e',
  red: '#ff6b6b',
  amber: '#ffb454',
};

export const SITES = [
  {
    id: 'haven', name: 'Haven Station', kind: 'station', x: 0, y: 0, radius: 150,
    resource: 'Home port', value: 0, color: '#9db8e8', chartable: false,
    blurb: 'Home port. Dock here to refuel.',
  },
  {
    id: 'pyra', name: 'Pyra', kind: 'molten', x: -2600, y: -1900, radius: 220,
    resource: 'Magma crystal', value: 215, color: '#ff7a3c', chartable: true,
    blurb: 'A molten world, cracked with lava.',
  },
  {
    id: 'glaciem', name: 'Glaciem', kind: 'ice', x: 2400, y: -1700, radius: 180,
    resource: 'Frost shard', value: 240, color: '#aee6ff', chartable: true,
    blurb: 'An ice moon under a pale sun.',
  },
  {
    id: 'thalassa', name: 'Thalassa', kind: 'ocean', x: -2300, y: 2100, radius: 240,
    resource: 'Abyssal pearl', value: 280, color: '#3fa7ff', chartable: true,
    blurb: 'An ocean world; something glints below.',
  },
  {
    id: 'belt', name: 'The Shattered Belt', kind: 'belt', x: 2800, y: 600, radius: 320,
    resource: 'Starmetal', value: 340, color: '#c9a86a', chartable: true,
    blurb: 'An asteroid field, rich and rough on hulls.',
  },
  {
    id: 'kestrel', name: 'Derelict Kestrel', kind: 'derelict', x: 3400, y: 2600, radius: 150,
    resource: 'Ancient relic', value: 465, color: '#c77dff', chartable: true,
    blurb: 'A dead ship, older than the charts.',
  },
  {
    id: 'anomaly', name: 'The Anomaly', kind: 'anomaly', x: -3400, y: -2600, radius: 160,
    resource: 'Void signal', value: 600, color: '#ff5df2', chartable: true,
    hidden: true, blurb: 'A signal that should not exist.',
  },
];

export const SITE_COUNT = SITES.filter((s) => s.chartable).length; // 6
