// Every sound is synthesised here, so the project needs no audio files.
let ctx = null, master = null, room = null, hiss = null;
export let muted = false;
try { muted = localStorage.getItem('handplay-muted') === '1'; } catch { /* storage may be off */ }

export function audio() {
  if (!ctx) {
    ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = muted ? 0 : .55;
    const squash = ctx.createDynamicsCompressor(); squash.threshold.value = -14; squash.ratio.value = 5; squash.release.value = .18; master.connect(squash).connect(ctx.destination);
    // a small hall, so sounds do not feel dry
    const n = Math.round(ctx.sampleRate * 1.9), echo = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); let low = 0; for (let i = 0; i < n; i++) { const t = i / n; low += (Math.random() * 2 - 1 - low) * (.75 - .6 * t); d[i] = low * (1 - t) ** 3.2; } }
    room = ctx.createConvolver(); room.buffer = echo; const wet = ctx.createGain(); wet.gain.value = .5; room.connect(wet).connect(master);
    hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return { ctx, master, room };
}
// Browsers only allow sound after one real click or key press.
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => audio(), { once: true });
const silent = () => muted || !ctx || ctx.state !== 'running';

export function setMuted(value) {
  muted = value;
  if (master) master.gain.setTargetAtTime(muted ? 0 : .55, ctx.currentTime, .02);
  try { localStorage.setItem('handplay-muted', muted ? '1' : '0'); } catch { /* fine */ }
}
function out(gain, time, { hold = 0, attack = .002, hall = 0, pan = 0, at = 0 } = {}) {
  const a = ctx.createGain(), p = ctx.createStereoPanner(), t = ctx.currentTime + at; p.pan.value = pan;
  a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(gain, t + attack); a.gain.setValueAtTime(gain, t + attack + hold); a.gain.exponentialRampToValueAtTime(.0001, t + attack + hold + time);
  a.connect(p).connect(master); if (hall) { const h = ctx.createGain(); h.gain.value = hall; p.connect(h).connect(room); } return a;
}
export function tone({ from = 440, to = from, time = .15, type = 'triangle', gain = .25, at = 0, ...rest }) {
  if (silent()) return;
  const o = ctx.createOscillator(), t = ctx.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t + time);
  o.connect(out(gain, time, { at, ...rest })); o.start(t); o.stop(t + time + (rest.hold || 0) + .05);
}
// Filtered noise that sweeps from one pitch to another: wind, blades, fire, explosions.
export function noise({ time = .3, from = 900, to = from, q = .7, type = 'lowpass', gain = .35, at = 0, ...rest }) {
  if (silent()) return;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), t = ctx.currentTime + at;
  s.buffer = hiss; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time);
  s.connect(f).connect(out(gain, time, { at, ...rest })); s.start(t, Math.random()); s.stop(t + time + (rest.hold || 0) + .05);
}
const r = (a, b) => a + Math.random() * (b - a);
let last = {};
const calm = (key, ms, play) => () => { const now = performance.now(); if (now - (last[key] || 0) < ms) return; last[key] = now; if (!silent()) play(); };

export const sfx = {
  click: () => { tone({ from: 520, to: 880, time: .09, gain: .2 }); noise({ time: .03, from: 5000, type: 'highpass', gain: .08 }); },
  swing: calm('swing', 170, () => noise({ time: .2, from: 500, to: 2800, q: 1.4, type: 'bandpass', gain: .4, attack: .06, pan: r(-.3, .3) })),
  slice: () => { noise({ time: .09, from: 7500, to: 2600, q: 2, type: 'bandpass', gain: .5, hall: .2 }); noise({ time: .16, from: 1300, to: 260, gain: .55, at: .02 }); tone({ from: r(2600, 3400), to: 2200, time: .22, type: 'sine', gain: .04, hall: .4 }); tone({ from: 210, to: 70, time: .1, type: 'sine', gain: .35, at: .015 }); },
  boom: calm('boom', 60, () => { noise({ time: 1.3, from: 2200, to: 60, gain: .95, hall: .5 }); noise({ time: .12, from: 6000, to: 900, gain: .5 }); tone({ from: 120, to: 28, time: .9, type: 'sine', gain: .9 }); noise({ time: .9, from: 300, to: 90, gain: .5, at: .12, hall: .5 }); }),
  pop: calm('pop', 35, () => { noise({ time: .4, from: 2600, to: 160, gain: .5, hall: .25, pan: r(-.4, .4) }); tone({ from: 190, to: 45, time: .22, type: 'sine', gain: .45 }); }),
  poof: calm('poof', 60, () => { noise({ time: .55, from: 1500, to: 240, q: .9, type: 'bandpass', gain: .8, attack: .02, hall: .4 }); tone({ from: 150, to: 60, time: .2, type: 'sine', gain: .3 }); }),
  laser: calm('laser', 60, () => { tone({ from: 1500, to: 230, time: .12, type: 'sawtooth', gain: .035 }); tone({ from: 760, to: 160, time: .11, type: 'square', gain: .025 }); }),
  hit: calm('hit', 30, () => { tone({ from: 1500, to: 1150, time: .11, type: 'sine', gain: .14, hall: .4 }); noise({ time: .05, from: 4200, type: 'highpass', gain: .16 }); }),
  puck: big => { if (silent()) return; tone({ from: big ? 1250 : 950, to: big ? 820 : 760, time: .07, type: 'triangle', gain: big ? .4 : .2, hall: .15 }); noise({ time: .045, from: 3200, to: 900, gain: big ? .6 : .28 }); tone({ from: 300, to: 140, time: .06, type: 'sine', gain: big ? .4 : .15 }); },
  zap: calm('zap', 90, () => { for (let i = 0; i < 4; i++) noise({ time: r(.03, .09), from: r(2500, 7500), q: 4, type: 'bandpass', gain: .3, at: i * r(.02, .05), pan: r(-.5, .5), hall: .3 }); tone({ from: 110, to: 95, time: .16, type: 'sawtooth', gain: .06 }); }),
  fire: calm('fire', 260, () => noise({ time: .55, from: 420, to: 900, q: .6, gain: .5, attack: .1, hall: .15 })),
  bite: () => { for (let i = 0; i < 3; i++) noise({ time: .05, from: r(1500, 3200), to: 700, q: 1.6, type: 'bandpass', gain: .5, at: i * .07 }); tone({ from: 420, to: 640, time: .1, gain: .12, at: .02 }); },
  servo: calm('servo', 120, () => { tone({ from: 260, to: 520, time: .16, type: 'sawtooth', gain: .035 }); noise({ time: .05, from: 1800, gain: .2, at: .15 }); }),
  good: () => [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone({ from: f, time: .42, type: 'sine', gain: .15, at: i * .075, hall: .6 })),
  bad: () => { tone({ from: 233, to: 116, time: .5, type: 'triangle', gain: .28, hall: .3 }); tone({ from: 220, to: 104, time: .5, type: 'triangle', gain: .2 }); },
  beat: () => { tone({ from: 180, to: 60, time: .16, type: 'sine', gain: .7 }); noise({ time: .04, from: 2600, gain: .2 }); },
};

// ---- plucked strings ----
// Karplus-Strong: a burst of noise runs round a delay line as long as one wave and is softened a little each time.
export function pluck(rate, freq, { time = 3.2, soft = .5, bright = .6, body = .25 } = {}) {
  const n = Math.round(rate * time), d = new Float32Array(n), period = rate / freq - soft, whole = Math.floor(period), frac = period - whole, line = new Float32Array(whole + 2), keep = Math.pow(.001, 1 / (freq * time * .92));
  let s = 0; for (let i = 0; i < whole; i++) { s += (Math.random() * 2 - 1 - s) * bright; line[i] = s - (i > whole * .13 ? line[i - Math.floor(whole * .13)] * .55 : 0); }
  let at = 0, was = 0, b1 = 0, b2 = 0, peak = .001; const w = 2 * Math.PI * 196 / rate, r2 = .985;
  for (let i = 0; i < n; i++) {
    const now = line[at], next = line[(at + 1) % whole], v = now + (next - now) * frac * 0; line[at] = keep * ((1 - soft) * v + soft * was); was = v; at = (at + 1) % whole;
    const b = v * .06 + 2 * r2 * Math.cos(w) * b1 - r2 * r2 * b2; b2 = b1; b1 = b; d[i] = v + b * body; peak = Math.max(peak, Math.abs(d[i]));
  }
  for (let i = 0; i < n; i++) d[i] *= .9 / peak * Math.min(1, i / 40) * Math.min(1, (n - i) / (rate * .3)); return d;
}
// A struck metal tongue: a few pure tones that die at different speeds.
export function tine(rate, freq, time = 2.4) {
  const n = Math.round(rate * time), d = new Float32Array(n), parts = [[1, 1, 2.2], [2.01, .22, 3.5], [5.42, .34, 11], [8.9, .12, 20]];
  for (let i = 0; i < n; i++) { const t = i / rate; let v = 0; for (const [m, a, k] of parts) if (freq * m < rate / 2.2) v += a * Math.exp(-t * k) * Math.sin(2 * Math.PI * freq * m * t); d[i] = v * .55 * Math.min(1, i / 60); } return d;
}
