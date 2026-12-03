// Ember Ridge GP — rival drivers.
// Each AI follows the racing line with its own lateral offset and its own
// braking point, and rubber-bands gently to the player so the field
// stays close for the whole race instead of spreading out.

import { RUBBER_BAND, RUBBER_BAND_RANGE } from './config.js';
import { clamp, angleDiff } from './utils.js';

export class RivalDriver {
  constructor(car, lineOffset, skill) {
    this.car = car;
    // Racing-line offset: negative hugs the inside of right-handers.
    this.lineOffset = lineOffset;
    // 0.85 (cautious) .. 1.05 (quick): braking point + top-speed nerve.
    this.skill = skill;
    this.targetSpeed = 0;
  }

  // One AI step. Returns nothing; drives the car directly.
  step(track, playerDistance) {
    const car = this.car;
    const lookAhead = 240 + Math.abs(car.speed) * 0.55;
    const ahead = track.sampleAt(car.s + lookAhead);
    const corner = track.curvatureAhead(car.s, lookAhead + 260);
    // Target speed: slow for the corner ahead, flat out on the straight.
    // Sharp corner (curvature ~0.004) -> ~300 px/s; gentle -> top speed.
    const cornerSpeed = 300 + Math.max(0, (0.004 - corner)) * 90000;
    let want = Math.min(car.spec.topSpeed, cornerSpeed * this.skill);
    // Rubber-band: close the gap to the player, never run away with it.
    const gap = playerDistance - car.totalDistance;
    const band = clamp(gap / RUBBER_BAND_RANGE, -1, 1) * RUBBER_BAND;
    want *= 1 + band;

    // Steer toward a point ahead on the line, offset to this driver's lane.
    const target = track.sampleAt(car.s + 130);
    const nx = Math.cos(target.angle + Math.PI / 2);
    const ny = Math.sin(target.angle + Math.PI / 2);
    const tx = target.x + nx * this.lineOffset;
    const ty = target.y + ny * this.lineOffset;
    const desired = Math.atan2(ty - car.y, tx - car.x);
    let steer = clamp(angleDiff(car.heading, desired) * 2.2, -1, 1);

    // A stuck rival (spun against a wall) reverses out briefly.
    if (Math.abs(car.speed) < 25 && car.throttle > 0.5) {
      this.stuckTime = (this.stuckTime || 0) + 1 / 60;
    } else {
      this.stuckTime = 0;
    }
    let throttle = 1;
    let brake = false;
    if (this.stuckTime > 1.2) {
      throttle = 0;
      steer = -steer;
      // Reverse out: negative speed moves the car backwards along its
      // heading until it is free, then the normal line takes over.
      car.speed = -60;
    }
    if (car.speed > want) {
      brake = car.speed - want > 60;
      throttle = brake ? 0 : 0.25;
    }
    this.targetSpeed = want;
    car.step({ throttle, brake, steer, handbrake: false });
  }
}

// Simple circle-vs-circle separation so cars bump instead of overlapping.
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = 44;
      if (d2 > 0.01 && d2 < min * min) {
        const d = Math.sqrt(d2);
        const push = (min - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        // A bump scrubs a little speed off both cars.
        a.speed *= 0.985;
        b.speed *= 0.985;
      }
    }
  }
}
