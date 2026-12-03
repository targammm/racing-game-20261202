// Ember Ridge GP — car physics.
// Arcade handling on purpose: a speed scalar plus heading, with lateral
// slip for drifting, grip that bites back on tarmac and lets go on the
// grass, and a hard speed cap per car. One step is 1/60 s of race.

import { clamp, angleDiff } from './utils.js';

const STEP = 1 / 60;
const CAR_LENGTH = 46;
const CAR_WIDTH = 24;

export class Car {
  constructor(spec, slot, track) {
    this.spec = spec;
    this.track = track;
    this.slot = slot;
    this.resetToGrid();
    this.speed = 0;
    this.heading = this.angle;
    // Lateral slip velocity: what makes a drift look and feel like one.
    this.slip = 0;
    this.steer = 0;
    this.throttle = 0;
    this.braking = false;
    this.handbrake = false;
    this.drifting = false;
    this.offTrack = false;
    this.skid = 0;
    // Race progress.
    this.lap = 1;
    this.totalDistance = 0;
    this.lastS = this.s;
    this.finished = false;
    this.finishTime = null;
    this.lapStart = 0;
    this.bestLap = null;
    this.lastLap = null;
    this.raceTime = 0;
    this.nearestIndex = 0;
  }

  resetToGrid() {
    const pose = this.track.gridPose(this.slot);
    this.x = pose.x;
    this.y = pose.y;
    this.angle = pose.angle;
    this.s = pose.s;
  }

  // Arcade step. `drive` is { throttle 0..1, brake bool, steer -1..1,
  // handbrake bool }. Steering authority grows with speed, then falls
  // off near top speed so the car stays controllable.
  step(drive, dt = STEP) {
    this.throttle = drive.throttle;
    this.braking = drive.brake;
    this.handbrake = drive.handbrake;
    this.steer = drive.steer;

    const grip = this.offTrack ? this.spec.grip * 0.45 : this.spec.grip;
    const steerAuthority = clamp(Math.abs(this.speed) / 160, 0, 1) * (1 - clamp(Math.abs(this.speed) / this.spec.topSpeed, 0, 1) * 0.35);
    const steerRate = 2.6 * grip * steerAuthority;
    this.heading += this.steer * steerRate * dt * Math.sign(this.speed || 1);

    // Handbrake breaks rear grip: the car rotates faster and slides.
    const driftFactor = this.handbrake && Math.abs(this.speed) > 180 ? 1.9 : 1.0;
    const targetSlip = this.steer * Math.abs(this.speed) * 0.22 * this.spec.drift * driftFactor;
    this.slip += (targetSlip - this.slip) * Math.min(1, dt * (this.handbrake ? 9 : 5) * grip);
    this.drifting = Math.abs(this.slip) > 55 && Math.abs(this.speed) > 200;

    // Longitudinal: engine, brakes, drag, grass drag.
    if (this.throttle > 0) this.speed += this.spec.accel * this.throttle * dt;
    if (this.braking) this.speed -= 620 * dt;
    this.speed -= this.speed * 0.28 * dt; // drag
    if (this.offTrack) this.speed -= this.speed * 1.15 * dt; // grass eats speed
    if (this.handbrake) this.speed -= this.speed * 0.45 * dt;
    this.speed = clamp(this.speed, -90, this.spec.topSpeed);
    if (this.throttle <= 0 && !this.braking && Math.abs(this.speed) < 12) this.speed = 0;

    // Integrate: forward motion plus the sideways slide.
    const fx = Math.cos(this.heading);
    const fy = Math.sin(this.heading);
    const nx = -fy;
    const ny = fx;
    this.x += (fx * this.speed + nx * this.slip) * dt;
    this.y += (fy * this.speed + ny * this.slip) * dt;
    this.angle = this.heading;
    this.skid = this.drifting || (this.braking && Math.abs(this.speed) > 240) ? 1 : Math.max(0, this.skid - dt * 3);

    this.updateProgress(dt);
  }

  updateProgress(dt) {
    const near = this.track.nearest(this.x, this.y, this.nearestIndex);
    this.nearestIndex = near.index;
    this.offTrack = near.offTrack;
    // Unwrap the loop: a jump backwards across s = 0 is a lap line cross.
    let ds = near.s - this.lastS;
    const half = this.track.length / 2;
    if (ds < -half) ds += this.track.length;
    if (ds > half) ds -= this.track.length;
    this.totalDistance += Math.max(0, ds);
    this.s = near.s;
    this.lastS = near.s;
    this.raceTime += dt;
    // Lap counting: total distance over the loop length, starting behind
    // the line, so lap 1 ends at the first crossing of s = 0.
    const lapFloat = this.totalDistance / this.track.length;
    const lap = Math.floor(lapFloat) + 1;
    if (lap > this.lap) {
      this.lastLap = this.raceTime - this.lapStart;
      if (this.bestLap == null || this.lastLap < this.bestLap) this.bestLap = this.lastLap;
      this.lapStart = this.raceTime;
      this.lap = lap;
    }
  }

  get speedKmh() {
    return Math.abs(this.speed) * 0.36;
  }

  get size() {
    return { length: CAR_LENGTH, width: CAR_WIDTH };
  }
}
