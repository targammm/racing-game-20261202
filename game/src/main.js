// Ember Ridge GP — boot, game loop, HUD and menus.
// Owns the race state machine (menu -> countdown -> racing -> finished),
// the camera, and the per-frame wiring between input, physics, AI,
// renderer and sound. The game itself lives in the modules it imports.

import { CARS, TOTAL_LAPS, BRAKE_WARN_DIST, SPEED_TO_KMH, COUNTDOWN_MS } from './config.js';
import { Track } from './track.js';
import { Car } from './car.js';
import { RivalDriver, separateCars } from './rivals.js';
import { drawWorld, drawMinimap, addSkid, addSmoke, clearEffects } from './render.js';
import { initInput, readDrive, startPressed } from './input.js';
import { unlockAudio, updateEngine, beep, setMuted, isMuted, stopEngine } from './audio.js';
import { stageShot } from './shots.js';
import { formatTime, clamp, makeRng } from './utils.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const hud = document.getElementById('hud');
const menuEl = document.getElementById('menu');
const resultsEl = document.getElementById('results');
const messageEl = document.getElementById('message');
const brakeEl = document.getElementById('hud-brake');
const minimapEl = document.getElementById('minimap');

const params = new URLSearchParams(location.search);
const shotKind = params.get('shot');
const seed = Number(params.get('seed') || 7);

const track = new Track();
const rng = makeRng(seed);

let race = null;
let selectedCar = 0;
let zoom = 1;

function buildRace() {
  const specs = [...CARS];
  const playerSpec = specs[selectedCar];
  const rivals = specs.filter((_, i) => i !== selectedCar).slice(0, 5);
  const cars = [];
  const drivers = [];
  const player = new Car(playerSpec, 0, track);
  cars.push(player);
  rivals.forEach((spec, i) => {
    const car = new Car(spec, i + 1, track);
    cars.push(car);
    drivers.push(new RivalDriver(car, (i % 2 === 0 ? -1 : 1) * (26 + i * 9), 0.88 + rng() * 0.14));
  });
  // Keep the drivers array aligned with cars: player has no AI driver.
  const aligned = [null, ...drivers];
  return {
    track,
    cars,
    drivers: aligned,
    player,
    state: 'menu',
    countdownT: COUNTDOWN_MS / 1000,
    raceTime: 0,
    message: '',
    frozen: false,
    finishedAt: null,
    results: [],
  };
}

function positions() {
  return [...race.cars].sort((a, b) => b.totalDistance - a.totalDistance);
}

function playerPosition() {
  return positions().indexOf(race.player) + 1;
}

function startCountdown() {
  race.state = 'countdown';
  race.countdownT = COUNTDOWN_MS / 1000;
  race.raceTime = 0;
  menuEl.classList.add('hidden');
  resultsEl.classList.add('hidden');
  hud.classList.remove('hidden');
  unlockAudio();
}

function showResults() {
  race.state = 'finished';
  const order = positions();
  const table = document.getElementById('results-table');
  table.innerHTML = order.map((car, i) => {
    const time = car.finishTime != null ? formatTime(car.finishTime) : `LAP ${Math.min(car.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`;
    const cls = car === race.player ? ' class="me"' : '';
    return `<div${cls}>${i + 1}. ${car.spec.name} — ${time}</div>`;
  }).join('');
  document.getElementById('results-title').textContent =
    playerPosition() === 1 ? 'YOU WIN THE RIDGE!' : `FINISH — P${playerPosition()}`;
  resultsEl.classList.remove('hidden');
  stopEngine();
}

function restart() {
  clearEffects();
  race = buildRace();
  startCountdown();
}

function stepRace(dt) {
  if (race.state === 'countdown') {
    const prev = Math.ceil(race.countdownT);
    race.countdownT -= dt;
    const now = Math.ceil(race.countdownT);
    if (now !== prev && now > 0) {
      messageEl.textContent = String(now);
      messageEl.classList.remove('small');
      beep(false);
    }
    if (race.countdownT <= 0) {
      race.state = 'racing';
      messageEl.textContent = 'GO!';
      beep(true);
      setTimeout(() => { if (race.state === 'racing') messageEl.textContent = ''; }, 700);
    }
    return;
  }
  if (race.state !== 'racing') return;
  race.raceTime += dt;
  // Player drive.
  const drive = readDrive();
  race.player.step(drive, dt);
  // Rivals.
  for (let i = 1; i < race.cars.length; i++) {
    race.drivers[i].step(track, race.player.totalDistance);
  }
  separateCars(race.cars);
  // Skid + smoke effects from every car.
  for (const car of race.cars) {
    if (car.skid > 0) addSkid(car.x - Math.cos(car.angle) * 10, car.y - Math.sin(car.angle) * 10, car.angle);
    if (car.drifting) addSmoke(car.x - Math.cos(car.angle) * 22, car.y - Math.sin(car.angle) * 22);
  }
  // Finish: player completes the final lap.
  if (!race.player.finished && race.player.lap > TOTAL_LAPS) {
    race.player.finished = true;
    race.player.finishTime = race.player.raceTime * 1000;
    race.finishedAt = race.raceTime;
  }
  // Rivals stamp their own finish times as they cross the line.
  for (const car of race.cars) {
    if (car !== race.player && car.finishTime == null && car.lap > TOTAL_LAPS) {
      car.finished = true;
      car.finishTime = car.raceTime * 1000;
    }
  }
  // Show the table 2.5 s after the player finishes, win or lose.
  if (race.finishedAt != null && race.raceTime - race.finishedAt > 2.5) {
    showResults();
  }
  updateEngine(race.player.speed, race.player.drifting, race.player.offTrack);
}

function updateHud() {
  const p = race.player;
  document.getElementById('hud-lap').textContent = `${Math.min(p.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`;
  document.getElementById('hud-pos').textContent = `P${playerPosition()}/${race.cars.length}`;
  document.getElementById('hud-speed').textContent = String(Math.round(Math.abs(p.speed) * SPEED_TO_KMH));
  document.getElementById('hud-time').textContent = formatTime(race.raceTime * 1000);
  document.getElementById('hud-best').textContent = formatTime(p.bestLap);
  const toBrake = track.distanceToBrakingZone(p.s);
  brakeEl.classList.toggle('on', toBrake < BRAKE_WARN_DIST && Math.abs(p.speed) > 380 && race.state === 'racing');
  drawMinimap(minimapEl, track, race.cars, p);
  if (race.state === 'racing' && p.lap === TOTAL_LAPS && !p.finished) {
    messageEl.textContent = 'FINAL LAP';
    messageEl.classList.add('small');
  } else if (race.state === 'racing' && messageEl.classList.contains('small') && messageEl.textContent === 'FINAL LAP') {
    messageEl.textContent = '';
    messageEl.classList.remove('small');
  }
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  zoom = Math.min(canvas.width / 1560, canvas.height / 900);
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!race) return;
  const dt = 1 / 60;
  if (!race.frozen) stepRace(dt);
  // Camera follows the player with a velocity look-ahead.
  const p = race.player;
  const viewW = canvas.width / zoom;
  const viewH = canvas.height / zoom;
  const lookX = Math.cos(p.angle) * clamp(p.speed, 0, 500) * 0.35;
  const lookY = Math.sin(p.angle) * clamp(p.speed, 0, 500) * 0.35;
  const camX = clamp(p.x + lookX - viewW / 2, -200, track.bounds.width - viewW + 200);
  const camY = clamp(p.y + lookY - viewH / 2, -200, track.bounds.height - viewH + 200);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(zoom, 0, 0, zoom, 0, 0);
  drawWorld(ctx, { w: viewW, h: viewH, camera: { x: camX, y: camY, w: viewW, h: viewH } }, race);
  if (race.state !== 'menu') updateHud();
  if (race.state === 'menu' && startPressed()) {
    startCountdown();
  }
}

function buildMenu() {
  const wrap = document.getElementById('cars');
  wrap.innerHTML = '';
  CARS.slice(0, 3).forEach((spec, i) => {
    const card = document.createElement('div');
    card.className = `car-card${i === selectedCar ? ' selected' : ''}`;
    card.tabIndex = 0;
    card.innerHTML = `<div class="car-swatch" style="background:${spec.color}"></div><h3>${spec.name}</h3><p>${spec.blurb}</p>`;
    const pick = () => {
      selectedCar = i;
      [...wrap.children].forEach((el, j) => el.classList.toggle('selected', j === i));
    };
    card.addEventListener('click', pick);
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') pick(); });
    wrap.appendChild(card);
  });
  document.getElementById('start-btn').addEventListener('click', () => {
    race = buildRace();
    startCountdown();
  });
  document.getElementById('again-btn').addEventListener('click', restart);
}

initInput(restart, () => setMuted(!isMuted()));
window.addEventListener('resize', resize);
resize();
buildMenu();
race = buildRace();

if (shotKind) {
  // Staged screenshot: skip the menu, freeze on the chosen moment.
  menuEl.classList.add('hidden');
  hud.classList.remove('hidden');
  race.state = 'racing';
  stageShot(race, shotKind);
  if (shotKind === 'start') {
    messageEl.textContent = '2';
  } else if (shotKind === 'finish') {
    showResults();
    // Keep the world rendering behind the results panel.
    race.state = 'finished';
    resultsEl.classList.remove('hidden');
  }
  updateHud();
}

requestAnimationFrame(frame);
