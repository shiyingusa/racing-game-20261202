// Copper Canyon Rush — configuration: track shape, cars, race rules.
// Everything tunable lives here so the other modules stay small and focused.

export const GAME_NAME = 'Copper Canyon Rush';
export const TRACK_NAME = 'Copper Canyon Loop';
export const TOTAL_LAPS = 3;

// Canvas size the game is designed for (the page scales it to fit the window).
export const VIEW_W = 1280;
export const VIEW_H = 800;

// Physics tuning (world units are pixels, speeds are units per second).
export const PHYSICS = {
  engineAccel: 300,
  brakeAccel: 520,
  reverseAccel: 200,
  maxSpeed: 560,
  maxReverse: 150,
  offTrackMaxSpeed: 190,
  offTrackAccel: 120,
  drag: 0.35,
  rollingDrag: 0.12,
  steerRate: 2.9,
  steerGrip: 0.55,
  carRadius: 15,
};

// A closed loop of control points for the canyon circuit. The start/finish
// straight is the stretch between the first two points (top of the map).
// The loop mixes a fast sweeper, a tight hairpin, an S-curve and a long
// downhill straight so corners reward braking early.
export const TRACK_CONTROL_POINTS = [
  [430, 300],
  [760, 240],
  [1120, 230],
  [1500, 260],
  [1860, 360],
  [2140, 560],
  [2260, 860],
  [2140, 1140],
  [1880, 1330],
  [1520, 1400],
  [1230, 1280],
  [1080, 1500],
  [760, 1560],
  [460, 1400],
  [260, 1140],
  [190, 820],
  [230, 540],
];

// How wide the asphalt is, in world units.
export const TRACK_WIDTH = 118;

// Checkpoints: how many gates split the lap (the finish line is gate 0).
export const CHECKPOINT_COUNT = 10;

// The four cars on the grid. The player is always car 0.
export const CARS = [
  { name: 'You', short: 'YOU', number: 7, body: '#e8491d', trim: '#ffd23f', accent: '#ffffff' },
  { name: 'Sage', short: 'SAG', number: 12, body: '#0e9f8a', trim: '#e8fff8', accent: '#123f38' },
  { name: 'Rio', short: 'RIO', number: 23, body: '#f2b705', trim: '#2b2118', accent: '#ffffff' },
  { name: 'Nova', short: 'NOV', number: 88, body: '#7b4fd0', trim: '#ffd6ff', accent: '#ffffff' },
];

// Grid slots behind the start line, in track-length units back from the line.
export const GRID_OFFSETS = [0, -46, -92, -138];

// Race clock display.
export const COUNTDOWN_SECONDS = 3;

// Colours for the world painting (grass, sand, rock, asphalt).
export const WORLD = {
  grassLight: '#7fae4e',
  grassDark: '#6d9c42',
  sand: '#d9b06a',
  rock: '#9a7a5c',
  asphalt: '#3c4148',
  asphaltEdge: '#f4f1e6',
  kerbRed: '#d8442e',
  kerbWhite: '#f6f3e8',
  centreLine: '#ffd23f',
  startWhite: '#f8f8f8',
  startBlack: '#181818',
};
