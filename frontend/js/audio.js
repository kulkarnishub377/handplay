// Small synthesised sounds, so the project needs no audio files.
let ctx = null, master = null;
export let muted = false;
try { muted = localStorage.getItem('handplay-muted') === '1'; } catch { /* storage may be off */ }

export function audio() {
  if (!ctx) {
    ctx = new AudioContext(); master = ctx.createGain();
    master.gain.value = muted ? 0 : .5; master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return { ctx, master };
}
// Browsers only allow sound after one real click or key press.
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => audio(), { once: true });

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : .5;
  try { localStorage.setItem('handplay-muted', muted ? '1' : '0'); } catch { /* fine */ }
}

export function tone({ from = 440, to = from, time = .15, type = 'triangle', gain = .25 }) {
  if (muted || !ctx || ctx.state !== 'running') return;
  const o = ctx.createOscillator(), a = ctx.createGain(), t = ctx.currentTime;
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t + time);
  a.gain.setValueAtTime(gain, t); a.gain.exponentialRampToValueAtTime(.001, t + time);
  o.connect(a).connect(master); o.start(t); o.stop(t + time);
}

export function noise({ time = .3, cutoff = 900, gain = .35 }) {
  if (muted || !ctx || ctx.state !== 'running') return;
  const n = Math.ceil(ctx.sampleRate * time), buffer = ctx.createBuffer(1, n, ctx.sampleRate), d = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), a = ctx.createGain();
  s.buffer = buffer; f.frequency.value = cutoff; a.gain.value = gain;
  s.connect(f).connect(a).connect(master); s.start();
}

export const sfx = {
  click: () => tone({ from: 520, to: 780, time: .08 }),
  slice: () => { noise({ time: .12, cutoff: 5000, gain: .25 }); tone({ from: 900, to: 300, time: .1, gain: .1 }); },
  boom: () => { noise({ time: .55, cutoff: 500, gain: .7 }); tone({ from: 130, to: 35, time: .5, type: 'sine', gain: .5 }); },
  pop: () => { noise({ time: .15, cutoff: 1400, gain: .3 }); tone({ from: 300, to: 90, time: .15, gain: .2 }); },
  laser: () => tone({ from: 1100, to: 350, time: .07, type: 'square', gain: .035 }),
  hit: () => tone({ from: 700, to: 500, time: .06, gain: .25 }),
  good: () => [523, 659, 784].forEach((f, i) => setTimeout(() => tone({ from: f, time: .16, gain: .18 }), i * 70)),
  bad: () => tone({ from: 260, to: 110, time: .35, type: 'sawtooth', gain: .12 }),
  beat: () => tone({ from: 440, time: .1, gain: .2 }),
};
