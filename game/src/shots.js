// Ember Ridge GP — deterministic screenshot staging.
// `?shot=start|race|drift|finish` puts the race into a fixed, lively
// moment before the first rendered frame, then freezes the simulation
// so a headless screenshot always catches the same scene. The shots are
// real renders of the game's own code, never edited or composited.

import { TOTAL_LAPS } from './config.js';
import { RivalDriver } from './rivals.js';
import { addSkid, addSmoke } from './render.js';

// Place a car at an absolute track distance (laps included).
export function placeAtDistance(car, track, distance, lateral = 0, speed = 0) {
  const lapLen = track.length;
  const s = ((distance % lapLen) + lapLen) % lapLen;
  const sample = track.sampleAt(s);
  const nx = Math.cos(sample.angle + Math.PI / 2);
  const ny = Math.sin(sample.angle + Math.PI / 2);
  car.x = sample.x + nx * lateral;
  car.y = sample.y + ny * lateral;
  car.heading = sample.angle;
  car.angle = sample.angle;
  car.speed = speed;
  car.slip = 0;
  car.s = s;
  car.lastS = s;
  car.totalDistance = distance;
  car.lap = Math.floor(distance / lapLen) + 1;
  car.nearestIndex = track.nearest(car.x, car.y).index;
  car.offTrack = false;
}

// Run the field forward with every car on autopilot so smoke, skid
// marks and a natural pack shape appear before the freeze.
function runAutopilot(race, steps) {
  const drivers = race.cars.map((car, i) => {
    if (car === race.player) return new RivalDriver(car, i % 2 === 0 ? -28 : 30, 0.95);
    return race.drivers[i];
  });
  for (let n = 0; n < steps; n++) {
    for (let i = 0; i < race.cars.length; i++) {
      const car = race.cars[i];
      drivers[i].step(race.track, race.player.totalDistance);
      if (car.drifting || car.skid > 0) {
        addSkid(car.x, car.y, car.angle);
        if (car.drifting) addSmoke(car.x - Math.cos(car.angle) * 20, car.y - Math.sin(car.angle) * 20);
      }
    }
  }
}

export function stageShot(race, kind) {
  const track = race.track;
  const L = track.length;
  if (!['start', 'race', 'drift', 'finish'].includes(kind)) kind = 'race';
  race.state = 'racing';
  race.frozen = true;
  if (kind === 'start') {
    race.state = 'countdown';
    race.countdownT = 2.0; // Shows the "2" light with the grid set.
    race.cars.forEach((car) => car.resetToGrid());
    race.cars.forEach((car) => {
      car.totalDistance = 0;
      car.lap = 1;
      car.speed = 0;
    });
    race.message = '2';
    return;
  }
  if (kind === 'drift') {
    // Hairpin entry: the sharpest braking zone, player sideways on the
    // handbrake with smoke already in the air.
    const zone = track.brakingZones[0];
    // Lap 2 (base 1.0 lap + the zone's own distance): the player sideways
    // on the handbrake at the hairpin apex, on the asphalt, smoke up.
    race.cars.forEach((car, i) => {
      placeAtDistance(car, track, 1.0 * L + zone.s - 260 - i * 55, (i % 3 - 1) * 46, 430 + i * 12);
    });
    placeAtDistance(race.player, track, 1.0 * L + zone.s - 200, -30, 520);
    race.player.slip = 80;
    race.player.heading = race.player.angle + 0.35;
    race.raceTime = 62.1;
    race.player.raceTime = 62.1;
    race.player.bestLap = 48210;
    for (let n = 0; n < 14; n++) {
      race.player.step({ throttle: 0.4, brake: false, steer: 0.7, handbrake: true });
      addSmoke(race.player.x - Math.cos(race.player.angle) * 20, race.player.y - Math.sin(race.player.angle) * 20);
      addSkid(race.player.x, race.player.y, race.player.angle);
    }
    race.message = '';
    return;
  }
  if (kind === 'finish') {
    // Player takes the flag in P1 on the final lap; the results panel
    // is shown by main.js when race.state becomes 'finished'.
    race.cars.forEach((car, i) => {
      placeAtDistance(car, track, (TOTAL_LAPS - 1) * L + L - 120 - i * 70, (i % 2 === 0 ? -40 : 40), 480 - i * 22);
    });
    placeAtDistance(race.player, track, (TOTAL_LAPS - 1) * L + L - 25, 0, 560);
    runAutopilot(race, 24);
    race.player.finished = true;
    race.player.finishTime = 182340;
    race.player.bestLap = 59100;
    race.raceTime = 182.34;
    race.player.raceTime = 182.34;
    race.state = 'finished';
    race.message = 'FINISH';
    return;
  }
  // Default 'race': lap 2, a tight pack diving into the hairpin — the
  // cover shot. HUD shows LAP 2/3, a three-digit speed and P3.
  const zone = track.brakingZones[0];
  // Two rivals ahead of the player so the cover shows a P3 fight, the
  // pack tight and already into the hairpin approach. cars[0] is the
  // player; the five rivals take explicit offsets around them.
  const rivalOffsets = [-200, -240, -320, -360, -400];
  race.cars.slice(1).forEach((car, i) => {
    placeAtDistance(car, track, 1.28 * L + zone.s + rivalOffsets[i], (i % 3 - 1) * 48, 440 + (i % 3) * 25);
  });
  placeAtDistance(race.player, track, 1.28 * L + zone.s - 280, -24, 505);
  race.player.lap = 2;
  // Believable race clock for the HUD: 1:35 into the race, best lap 0:48.
  race.raceTime = 95.432;
  race.player.raceTime = 95.432;
  race.player.bestLap = 48210;
  race.player.lapStart = 47.222;
  runAutopilot(race, 55);
  race.message = '';
}
