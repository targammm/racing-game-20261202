// Ember Ridge GP — tuning constants and the car roster.
// Every number here is original tuning for this game, not a copy of
// another racer's stats. Speeds are world px/s; the HUD shows km/h.

export const TRACK_NAME = 'Cinder Loop';
export const GAME_NAME = 'Ember Ridge GP';
export const TOTAL_LAPS = 3;
export const FIELD_SIZE = 6;

// Display scale: world px/s -> shown km/h.
export const SPEED_TO_KMH = 0.36;

// World size and track shape. The circuit is a closed loop with a west
// hairpin (brake early or run wide), an east S-curve and a long south
// straight where the start/finish line sits.
export const WORLD = { width: 3400, height: 2300 };
export const TRACK_WIDTH = 176;
export const TRACK_POINTS = [
  [500, 1800], [1200, 1860], [2000, 1800], [2700, 1660],
  [3060, 1300], [2960, 860], [2420, 600], [1900, 760],
  [1520, 460], [1000, 500], [600, 800], [440, 1260],
];

// Each car plays differently: top speed, acceleration, grip and drift.
// The player picks one; the five rivals take the rest plus two extras.
export const CARS = [
  {
    id: 'ember', name: 'EMBER', color: '#ff5a2a', dark: '#a32e10',
    topSpeed: 620, accel: 430, grip: 1.0, drift: 1.0,
    blurb: 'Balanced. Forgiving on the brakes, quick everywhere.',
  },
  {
    id: 'gale', name: 'GALE', color: '#2ab8ff', dark: '#0f6da8',
    topSpeed: 685, accel: 360, grip: 0.8, drift: 1.35,
    blurb: 'Fastest on the straight, loosest in the corners. Drift it.',
  },
  {
    id: 'boulder', name: 'BOULDER', color: '#ffd23a', dark: '#a88408',
    topSpeed: 575, accel: 490, grip: 1.2, drift: 0.7,
    blurb: 'Grips like a vice. Slowest top speed, earliest on the power.',
  },
  { id: 'violet', name: 'VIOLET', color: '#9b6bff', dark: '#5b34b8', topSpeed: 640, accel: 400, grip: 0.95, drift: 1.1, blurb: '' },
  { id: 'fern', name: 'FERN', color: '#37d67a', dark: '#157a3e', topSpeed: 600, accel: 450, grip: 1.05, drift: 0.9, blurb: '' },
  { id: 'magma', name: 'MAGMA', color: '#ff2a6b', dark: '#a3103f', topSpeed: 660, accel: 380, grip: 0.88, drift: 1.2, blurb: '' },
];

// AI rubber-banding: rivals behind the player gain a little top speed,
// rivals ahead lose a little, so the field stays close all race.
export const RUBBER_BAND = 0.09;
export const RUBBER_BAND_RANGE = 1400;

// How far before a sharp corner the BRAKE! warning lights up (world px).
export const BRAKE_WARN_DIST = 420;

// Countdown lights and race flow timing.
export const COUNTDOWN_MS = 3000;
export const FINISH_FREEZE_MS = 900;
