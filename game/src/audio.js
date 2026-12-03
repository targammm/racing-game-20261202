// Ember Ridge GP — synthesized sound, no audio assets.
// A tiny WebAudio engine: a sawtooth hum whose pitch follows speed, a
// filtered-noise skid, and a two-tone countdown beep. Created lazily on
// the first user gesture; silent until then (and in staged screenshots).

let ctx = null;
let engineOsc = null;
let engineGain = null;
let skidSrc = null;
let skidGain = null;
let muted = false;

function ensureContext() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 60;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  engineOsc.connect(filter);
  filter.connect(engineGain);
  engineGain.connect(ctx.destination);
  engineOsc.start();
  // Skid: looped white noise through a bandpass.
  const len = ctx.sampleRate;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  skidSrc = ctx.createBufferSource();
  skidSrc.buffer = buf;
  skidSrc.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1100;
  band.Q.value = 1.2;
  skidGain = ctx.createGain();
  skidGain.gain.value = 0;
  skidSrc.connect(band);
  band.connect(skidGain);
  skidGain.connect(ctx.destination);
  skidSrc.start();
  return ctx;
}

export function unlockAudio() {
  const c = ensureContext();
  if (c && c.state === 'suspended') void c.resume();
}

export function stopEngine() {
  if (engineGain) engineGain.gain.value = 0;
  if (skidGain) skidGain.gain.value = 0;
}

export function setMuted(m) {
  muted = m;
  if (engineGain) engineGain.gain.value = 0;
  if (skidGain) skidGain.gain.value = 0;
}

export function isMuted() {
  return muted;
}

// Call every frame with the player state; the hum follows the speed.
export function updateEngine(speed, drifting, offTrack) {
  if (!ctx || muted) return;
  const ratio = Math.min(1, Math.abs(speed) / 680);
  engineOsc.frequency.setTargetAtTime(55 + ratio * 165, ctx.currentTime, 0.06);
  engineGain.gain.setTargetAtTime(0.05 + ratio * 0.05, ctx.currentTime, 0.1);
  const skid = drifting || (offTrack && Math.abs(speed) > 200);
  skidGain.gain.setTargetAtTime(skid ? 0.06 : 0, ctx.currentTime, 0.08);
}

export function beep(final) {
  const c = ensureContext();
  if (!c || muted) return;
  const osc = c.createOscillator();
  osc.type = 'square';
  osc.frequency.value = final ? 880 : 440;
  const g = c.createGain();
  g.gain.setValueAtTime(0.12, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + (final ? 0.5 : 0.18));
  osc.connect(g);
  g.connect(c.destination);
  osc.start();
  osc.stop(c.currentTime + 0.55);
}
