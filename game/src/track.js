// Ember Ridge GP — the Cinder Loop circuit.
// A closed Catmull-Rom spline through the control points, sampled into a
// dense centerline. Everything else (physics, AI, minimap, screenshots)
// asks this module where the road is, how sharp it is ahead, and how far
// along it a car has travelled.

import { TRACK_POINTS, TRACK_WIDTH, WORLD } from './config.js';
import { angleDiff, catmullRom, clamp, wrapDistance } from './utils.js';

const SUBDIVISIONS = 32;

export class Track {
  constructor(points = TRACK_POINTS, width = TRACK_WIDTH) {
    this.width = width;
    this.halfWidth = width / 2;
    this.samples = [];
    this.length = 0;
    this.buildSamples(points);
    this.markBrakingZones();
  }

  buildSamples(points) {
    const n = points.length;
    let s = 0;
    let prev = null;
    for (let i = 0; i < n; i++) {
      const p0 = points[(i - 1 + n) % n];
      const p1 = points[i];
      const p2 = points[(i + 1) % n];
      const p3 = points[(i + 2) % n];
      for (let k = 0; k < SUBDIVISIONS; k++) {
        const t = k / SUBDIVISIONS;
        const [x, y] = catmullRom(p0, p1, p2, p3, t);
        if (prev) {
          s += Math.hypot(x - prev.x, y - prev.y);
        }
        this.samples.push({ x, y, s, angle: 0, curvature: 0 });
        prev = this.samples[this.samples.length - 1];
      }
    }
    // Close the loop: distance from the last sample back to the first.
    const first = this.samples[0];
    const last = this.samples[this.samples.length - 1];
    this.length = s + Math.hypot(first.x - last.x, first.y - last.y);
    const count = this.samples.length;
    for (let i = 0; i < count; i++) {
      const a = this.samples[(i - 1 + count) % count];
      const b = this.samples[i];
      const c = this.samples[(i + 1) % count];
      b.angle = Math.atan2(c.y - a.y, c.x - a.x);
      const ahead = Math.hypot(c.x - b.x, c.y - b.y) || 1;
      b.curvature = Math.abs(angleDiff(b.angle, Math.atan2(c.y - b.y, c.x - b.x))) / ahead;
    }
    // Recompute s so the final sample sits just before the loop closes.
    let acc = 0;
    for (let i = 0; i < count; i++) {
      const b = this.samples[i];
      const c = this.samples[(i + 1) % count];
      b.s = acc;
      acc += Math.hypot(c.x - b.x, c.y - b.y);
    }
  }

  // Sharp corners where braking early pays: the sample with the highest
  // curvature in each tight cluster, plus the distance before it.
  markBrakingZones() {
    this.brakingZones = [];
    const count = this.samples.length;
    for (let i = 0; i < count; i++) {
      const cur = this.samples[i].curvature;
      if (cur < 0.0016) continue;
      const prev = this.samples[(i - 1 + count) % count].curvature;
      const next = this.samples[(i + 1) % count].curvature;
      if (cur >= prev && cur >= next) {
        this.brakingZones.push({ s: this.samples[i].s, severity: cur });
      }
    }
    // Keep the five sharpest so the HUD warning stays meaningful.
    this.brakingZones.sort((a, b) => b.severity - a.severity);
    this.brakingZones = this.brakingZones.slice(0, 5);
  }

  sampleAt(s) {
    const d = wrapDistance(s, this.length);
    const count = this.samples.length;
    // Linear scan is fast enough at ~400 samples and keeps this simple.
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < count; i++) {
      const ds = Math.abs(this.samples[i].s - d);
      const wrapped = Math.min(ds, this.length - ds);
      if (wrapped < bestDist) {
        bestDist = wrapped;
        best = i;
      }
    }
    return this.samples[best];
  }

  // Nearest centerline sample to a world point. `hint` is the caller's
  // last index: search near it first, fall back to a full scan.
  nearest(x, y, hint = -1) {
    const count = this.samples.length;
    const consider = (i) => {
      const sm = this.samples[i];
      const dx = x - sm.x;
      const dy = y - sm.y;
      return { i, d2: dx * dx + dy * dy };
    };
    let best = { i: 0, d2: Infinity };
    if (hint >= 0) {
      for (let off = -48; off <= 48; off++) {
        const c = consider((hint + off + count) % count);
        if (c.d2 < best.d2) best = c;
      }
      // If the local window looks bad (teleport / respawn), scan all.
      if (best.d2 > (this.halfWidth + 260) ** 2) best = { i: 0, d2: Infinity };
      else return this.describe(best.i, x, y);
    }
    for (let i = 0; i < count; i++) {
      const c = consider(i);
      if (c.d2 < best.d2) best = c;
    }
    return this.describe(best.i, x, y);
  }

  describe(i, x, y) {
    const sm = this.samples[i];
    const nx = Math.cos(sm.angle + Math.PI / 2);
    const ny = Math.sin(sm.angle + Math.PI / 2);
    const lateral = (x - sm.x) * nx + (y - sm.y) * ny;
    return {
      index: i,
      s: sm.s,
      lateral,
      dist: Math.hypot(x - sm.x, y - sm.y),
      angle: sm.angle,
      curvature: sm.curvature,
      offTrack: Math.abs(lateral) > this.halfWidth,
    };
  }

  // Curvature a given distance ahead of `s` (max over the lookahead).
  curvatureAhead(s, lookahead) {
    const count = this.samples.length;
    const start = this.sampleAt(s);
    let worst = 0;
    let travelled = 0;
    let i = this.samples.indexOf(start);
    while (travelled < lookahead) {
      const sm = this.samples[i];
      if (sm.curvature > worst) worst = sm.curvature;
      i = (i + 1) % count;
      travelled += this.length / count;
    }
    return worst;
  }

  // Distance along the track to the next braking zone, or Infinity.
  distanceToBrakingZone(s) {
    let best = Infinity;
    for (const zone of this.brakingZones) {
      let d = zone.s - wrapDistance(s, this.length);
      if (d < 0) d += this.length;
      if (d < best) best = d;
    }
    return best;
  }

  // The start/finish line sits at s = 0: expose its sample for the renderer.
  get startLine() {
    return this.samples[0];
  }

  // Grid slot for a car at the start: two columns behind the line.
  gridPose(slot) {
    const col = slot % 2;
    const row = Math.floor(slot / 2);
    const s = -70 - row * 95;
    const lateral = col === 0 ? -42 : 42;
    const base = this.sampleAt(s);
    const nx = Math.cos(base.angle + Math.PI / 2);
    const ny = Math.sin(base.angle + Math.PI / 2);
    return {
      x: base.x + nx * lateral,
      y: base.y + ny * lateral,
      angle: base.angle,
      s: wrapDistance(s, this.length),
    };
  }

  // World bounds, for the camera clamp.
  get bounds() {
    return { width: WORLD.width, height: WORLD.height };
  }
}
