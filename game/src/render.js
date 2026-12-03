// Ember Ridge GP — canvas renderer.
// Draws the world top-down: scrub ground, the asphalt loop with edge
// lines and red/white curbs, braking chevrons before the hairpins, the
// checkered start line, skid marks, drift smoke, the cars, speed lines
// and the minimap. Nothing here loads from the network.

import { TRACK_WIDTH } from './config.js';
import { makeRng, clamp } from './utils.js';

const skids = [];
const smokes = [];
let groundDots = null;

function buildGroundDots(track) {
  const rng = makeRng(20261202);
  groundDots = [];
  for (let i = 0; i < 900; i++) {
    groundDots.push({
      x: rng() * track.bounds.width,
      y: rng() * track.bounds.height,
      r: 2 + rng() * 7,
      shade: rng(),
    });
  }
}

export function addSkid(x, y, angle) {
  skids.push({ x, y, angle, life: 1 });
  if (skids.length > 420) skids.splice(0, skids.length - 420);
}

export function addSmoke(x, y) {
  smokes.push({ x, y, r: 6 + Math.random() * 6, life: 1 });
  if (smokes.length > 160) smokes.splice(0, smokes.length - 160);
}

export function clearEffects() {
  skids.length = 0;
  smokes.length = 0;
}

function drawGround(ctx, cam, track) {
  if (!groundDots) buildGroundDots(track);
  ctx.fillStyle = '#4a5a34';
  ctx.fillRect(cam.x - 40, cam.y - 40, cam.w + 80, cam.h + 80);
  for (const d of groundDots) {
    if (d.x < cam.x - 20 || d.x > cam.x + cam.w + 20 || d.y < cam.y - 20 || d.y > cam.y + cam.h + 20) continue;
    ctx.fillStyle = d.shade > 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,220,0.05)';
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // The ridge: a warm dirt ring outside the circuit.
  ctx.strokeStyle = 'rgba(120, 72, 32, 0.35)';
  ctx.lineWidth = 260;
  ctx.beginPath();
  const pts = track.samples;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.stroke();
}

function strokeCenterline(ctx, track, width, style) {
  const pts = track.samples;
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.stroke();
}

function drawTrack(ctx, track) {
  // Asphalt, then edge lines, then the centre dashes.
  strokeCenterline(ctx, track, TRACK_WIDTH, '#33363b');
  strokeCenterline(ctx, track, TRACK_WIDTH - 14, '#3d4046');
  strokeCenterline(ctx, track, TRACK_WIDTH - 22, '#43464c');
  ctx.setLineDash([26, 34]);
  strokeCenterline(ctx, track, 4, 'rgba(245, 241, 230, 0.55)');
  ctx.setLineDash([]);
  // White edge lines.
  const pts = track.samples;
  ctx.strokeStyle = 'rgba(245, 241, 230, 0.85)';
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= pts.length; i++) {
      const p = pts[i % pts.length];
      const nx = Math.cos(p.angle + Math.PI / 2) * side * (TRACK_WIDTH / 2 - 6);
      const ny = Math.sin(p.angle + Math.PI / 2) * side * (TRACK_WIDTH / 2 - 6);
      if (i === 0) ctx.moveTo(p.x + nx, p.y + ny);
      else ctx.lineTo(p.x + nx, p.y + ny);
    }
    ctx.closePath();
    ctx.stroke();
  }
  // Red/white curbs on the sharp corners.
  for (const zone of track.brakingZones) {
    const c = track.sampleAt(zone.s);
    for (let k = -3; k <= 3; k++) {
      const p = track.sampleAt(zone.s + k * 26);
      const nx = Math.cos(p.angle + Math.PI / 2);
      const ny = Math.sin(p.angle + Math.PI / 2);
      for (const side of [-1, 1]) {
        ctx.fillStyle = (k + (side > 0 ? 1 : 0)) % 2 === 0 ? '#e23b2e' : '#f5f1e6';
        ctx.save();
        ctx.translate(p.x + nx * side * (TRACK_WIDTH / 2 - 2), p.y + ny * side * (TRACK_WIDTH / 2 - 2));
        ctx.rotate(p.angle);
        ctx.fillRect(-13, -8, 26, 16);
        ctx.restore();
      }
    }
    // Yellow braking chevrons on the approach.
    const approach = track.sampleAt(zone.s - 300);
    ctx.save();
    ctx.translate(approach.x, approach.y);
    ctx.rotate(approach.angle);
    ctx.fillStyle = 'rgba(255, 210, 58, 0.9)';
    ctx.font = '900 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('>>>', 0, 0);
    ctx.restore();
  }
  // Checkered start/finish line.
  const line = track.startLine;
  ctx.save();
  ctx.translate(line.x, line.y);
  ctx.rotate(line.angle);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#f5f1e6';
      ctx.fillRect(-8 + r * 16, -TRACK_WIDTH / 2 + c * (TRACK_WIDTH / 8), 16, TRACK_WIDTH / 8);
    }
  }
  ctx.restore();
}

function drawCar(ctx, car, isPlayer) {
  const { length, width } = car.size;
  const spec = car.spec;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(4, 6, length / 2, width / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: nose tapers, rear carries the wing — silhouettes differ by car.
  const nose = spec.id === 'gale' ? 1.18 : spec.id === 'boulder' ? 0.92 : 1.0;
  const w = width * (spec.id === 'boulder' ? 1.12 : 1.0);
  ctx.fillStyle = spec.dark;
  ctx.beginPath();
  ctx.roundRect(-length / 2, -w / 2, length, w, 7);
  ctx.fill();
  ctx.fillStyle = spec.color;
  ctx.beginPath();
  ctx.moveTo(-length / 2 + 4, -w / 2 + 2);
  ctx.lineTo(length / 2 * nose - 6, -w / 2 + 5);
  ctx.lineTo(length / 2 * nose, 0);
  ctx.lineTo(length / 2 * nose - 6, w / 2 - 5);
  ctx.lineTo(-length / 2 + 4, w / 2 - 2);
  ctx.closePath();
  ctx.fill();
  // Cockpit + windshield.
  ctx.fillStyle = '#14181d';
  ctx.beginPath();
  ctx.roundRect(-6, -w / 2 + 5, 18, w - 10, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(180, 220, 255, 0.85)';
  ctx.beginPath();
  ctx.roundRect(8, -w / 2 + 6, 7, w - 12, 3);
  ctx.fill();
  // Rear wing.
  ctx.fillStyle = spec.dark;
  ctx.fillRect(-length / 2 - 2, -w / 2 - 2, 6, w + 4);
  // Wheels.
  ctx.fillStyle = '#0c0d0e';
  for (const [wx, wy] of [[-length / 2 + 8, -w / 2 - 2], [length / 2 - 12, -w / 2 - 2], [-length / 2 + 8, w / 2 - 4], [length / 2 - 12, w / 2 - 4]]) {
    ctx.fillRect(wx, wy, 12, 6);
  }
  // Player marker: white ring + number.
  ctx.restore();
  if (isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, length / 2 + 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawSpeedLines(ctx, cam, speed) {
  if (speed < 420) return;
  const alpha = clamp((speed - 420) / 260, 0, 0.5);
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
  ctx.lineWidth = 2;
  const rng = makeRng((Date.now() / 90) | 0);
  for (let i = 0; i < 14; i++) {
    const x = cam.x + rng() * cam.w;
    const y = cam.y + rng() * cam.h;
    const len = 30 + rng() * 60;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - len, y + len * 0.12);
    ctx.stroke();
  }
}

export function drawWorld(ctx, view, race) {
  const { track, cars, player } = race;
  const cam = view.camera;
  ctx.save();
  ctx.clearRect(0, 0, view.w, view.h);
  // Camera shake when the player scrapes the grass.
  let sx = 0;
  let sy = 0;
  if (player.offTrack && Math.abs(player.speed) > 150) {
    sx = (Math.random() - 0.5) * 7;
    sy = (Math.random() - 0.5) * 7;
  }
  ctx.translate(-cam.x + sx, -cam.y + sy);
  const visible = { x: cam.x - 60, y: cam.y - 60, w: cam.w + 120, h: cam.h + 120 };
  drawGround(ctx, visible, track);
  drawTrack(ctx, track);
  // Skid marks fade over a few seconds.
  for (const s of skids) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillStyle = `rgba(12, 12, 12, ${0.5 * s.life})`;
    ctx.fillRect(-16, -3, 32, 5);
    ctx.restore();
  }
  // Drift smoke puffs.
  for (const p of smokes) {
    ctx.fillStyle = `rgba(220, 220, 210, ${0.35 * p.life})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * (1.6 - p.life * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const car of cars) {
    if (car !== player) drawCar(ctx, car, false);
  }
  drawCar(ctx, player, true);
  drawSpeedLines(ctx, visible, Math.abs(player.speed));
  ctx.restore();
  // Fade old effects (called once per rendered frame).
  for (let i = skids.length - 1; i >= 0; i--) {
    skids[i].life -= 0.004;
    if (skids[i].life <= 0) skids.splice(i, 1);
  }
  for (let i = smokes.length - 1; i >= 0; i--) {
    smokes[i].life -= 0.02;
    smokes[i].r += 0.5;
    if (smokes[i].life <= 0) smokes.splice(i, 1);
  }
}

export function drawMinimap(canvas, track, cars, player) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const sx = W / track.bounds.width;
  const sy = H / track.bounds.height;
  const s = Math.min(sx, sy) * 0.92;
  const ox = (W - track.bounds.width * s) / 2;
  const oy = (H - track.bounds.height * s) / 2;
  ctx.strokeStyle = 'rgba(245,241,230,0.9)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    const x = ox + p.x * s;
    const y = oy + p.y * s;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.spec.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * s, oy + car.y * s, car === player ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car === player) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}
