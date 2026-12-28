import { C, clamp, text } from '../fx.js';
import { audio, pluck, tine } from '../audio.js';
import { T, rand, got, hdr, own, halo, Sparks } from '../gl/kit.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TIPS } from '../hands.js';

const NOTES = [0, 3, 5, 7, 10], NAMES = ['A', 'C', 'D', 'E', 'G'], COUNT = 15, COLORS = ['#ffc526', '#3fc98a', '#ff5a36', '#8fc8ff', '#ffabc0'], SOUNDS = ['Guitar', 'Harp', 'Thumb piano'];
const freq = i => 110 * 2 ** (Math.floor(i / 5) + NOTES[i % 5] / 12), books = new Map();
function wood() {   // grain drawn once
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1024; c.height = 256; g.fillStyle = '#7a4320'; g.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 260; i++) { const y = rand(0, 256), a = rand(2, 9), p = rand(0, 9); g.strokeStyle = `rgba(${Math.random() < .6 ? '38,16,5' : '205,130,66'},${rand(.05, .24)})`; g.lineWidth = rand(.5, 3); g.beginPath(); for (let x = 0; x <= 1024; x += 24) g.lineTo(x, y + Math.sin(x * .006 + p) * a + Math.sin(x * .021 + p * 3) * a * .25); g.stroke(); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.anisotropy = 8; return t;
}
class Synth {
  constructor(env) {
    Object.assign(this, { env, sound: 0, t: 0, swing: new Float32Array(COUNT), sides: new Map(), playing: [], last: new Float32Array(COUNT).fill(-9) }); const { scene: s, stage } = env; s.environment = got('light/house.hdr'); s.environmentIntensity = 1.15; stage.follow = false; stage.key.intensity = 2.2; stage.u.bloomK.value = .6;
    const map = wood(), w = this.wide = Math.min(stage.wide * .94, 17.6), m = new T.MeshPhysicalMaterial({ map, bumpMap: map, bumpScale: .6, roughness: .38, clearcoat: .9, clearcoatRoughness: .16 }), brass = new T.MeshPhysicalMaterial({ color: '#e0b25a', metalness: 1, roughness: .22 }); this.top = 3.1; this.low = -2.75;
    for (const [y, h] of [[this.top + .42, .62], [this.low - .5, 1.15]]) { const b = own(new T.Mesh(new RoundedBoxGeometry(w, h, .9, 6, .2), m)); b.position.set(0, y - (h > .8 ? .1 : 0), -.5); b.castShadow = b.receiveShadow = true; s.add(b); } for (const x of [-1, 1]) { const b = own(new T.Mesh(new RoundedBoxGeometry(.5, 6.9, .7, 6, .2), m)); b.position.set(x * (w / 2 - .1), .15, -.55); b.castShadow = b.receiveShadow = true; s.add(b); }
    this.strings = Array.from({ length: COUNT }, (_, i) => {
      const x = this.x(i), r = .05 - i * .0022, u = { amp: { value: 0 }, time: { value: 0 }, mode: { value: 2 + (i % 3) } }, steel = i > 5, mat = new T.MeshPhysicalMaterial({ color: steel ? '#dfe5ea' : '#d69a4e', metalness: 1, roughness: .24, emissive: COLORS[i % 5], emissiveIntensity: 0 });
      mat.onBeforeCompile = q => { Object.assign(q.uniforms, u); q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nuniform float amp, time, mode;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat k = position.y / 5.85 + .5; transformed.x += amp * (sin(k * PI) * sin(time * 71.) + .35 * sin(k * PI * mode) * sin(time * 113.)); transformed.z += amp * .5 * sin(k * PI) * cos(time * 67.);'); };
      const o = own(new T.Mesh(new T.CylinderGeometry(r, r, this.top - this.low, 8, 48), mat)); o.position.set(x, (this.top + this.low) / 2, 0); o.castShadow = true; const pin = own(new T.Mesh(new T.CylinderGeometry(.11, .13, .5, 24), brass)); pin.rotation.x = Math.PI / 2; pin.position.set(x, this.top + .34, .05); pin.castShadow = true; const nut = pin.clone(); nut.position.y = this.low - .22; const gem = own(new T.Mesh(new T.SphereGeometry(.11, 20, 14), new T.MeshPhysicalMaterial({ color: COLORS[i % 5], roughness: .1, clearcoat: 1, emissive: COLORS[i % 5], emissiveIntensity: .25 }))); gem.position.set(x, this.low - .62, .02); s.add(o, pin, nut, gem); return { o, u, x, mat, gem };
    });
    this.sparks = new Sparks(s, 600); this.tips = Array.from({ length: 10 }, () => { const h = halo('#ffe0a0', .7, .9); h.visible = false; s.add(h); return h; }); this.lamp = new T.PointLight('#ffd9a0', 0, 9, 1.5); s.add(this.lamp); this.tools(); this.tune();
  }
  tools() { this.env.tools([{ label: `Sound: ${SOUNDS[this.sound]}`, action: () => { this.sound = (this.sound + 1) % 3; this.tools(); this.tune(); } }]); }
  // The notes are worked out one by one between frames, so nothing stutters.
  tune() {
    const kind = this.sound; if (books.has(kind)) return; const { ctx } = audio(), list = []; books.set(kind, list); let i = 0;
    const one = () => { if (i >= COUNT) return; const f = freq(i) * (kind === 2 ? 2 : 1), d = kind === 0 ? pluck(ctx.sampleRate, f, { time: 3.4 - i * .1, soft: .5, bright: .55, body: .5 }) : kind === 1 ? pluck(ctx.sampleRate, f, { time: 4, soft: .42, bright: .24, body: .15 }) : tine(ctx.sampleRate, f), b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.copyToChannel(d, 0); list[i++] = b; setTimeout(one, 4); }; one();
  }
  x(i) { return ((i + .5) / COUNT - .5) * (this.wide - 1.5); }
  play(i, power, hand, y) {
    const now = this.t; if (now - this.last[i] < .07) return; this.last[i] = now; const { ctx, master, room } = audio(), buffer = books.get(this.sound)?.[i], s = this.strings[i]; this.swing[i] = Math.min(1, .35 + power * .75); this.sparks.burst({ x: s.x, y, z: .1 }, 6 + Math.round(18 * power), { speed: 2 + 4 * power, color: hdr(COLORS[i % 5], 5), life: .5, drag: 2 }); this.lamp.position.set(s.x, y, 1.4); this.lamp.color.set(COLORS[i % 5]); this.lamp.intensity = 14 + 22 * power;
    if (!buffer || ctx.state !== 'running') return; const q = ctx.createBufferSource(), a = ctx.createGain(), p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(), wet = ctx.createGain(); q.buffer = buffer; a.gain.value = .22 + .5 * power; p.pan.value = s.x / this.wide * 1.3; f.type = 'lowpass'; f.frequency.value = 1400 + 9000 * power; wet.gain.value = .35; q.connect(f).connect(a).connect(p); p.connect(master); p.connect(wet).connect(room); q.start(); const v = { q, a, hand, i, at: now }; this.playing.push(v); q.onended = () => { this.playing = this.playing.filter(o => o !== v); }; const same = this.playing.filter(o => o.i === i && o !== v); for (const o of same) o.a.gain.setTargetAtTime(0, ctx.currentTime, .03);
  }
  update(dt) {
    this.t += dt; const { env } = this, { stage } = env, { ctx } = audio(), seen = new Set(); let n = 0, muted = false;
    for (const hand of env.hands) {
      if (hand.gesture === 'fist') { muted = true; continue; } const bend = Math.abs(hand.roll) > 14 ? Math.sin(this.t * 34) * clamp(Math.abs(hand.roll) - 14, 0, 40) * .9 + clamp(hand.roll, -50, 50) * 1.6 : 0; for (const v of this.playing) if (v.hand === hand.id) v.q.detune.setTargetAtTime(bend, ctx.currentTime, .03);
      TIPS.forEach((tip, f) => {
        if (!f || !(hand.fingers?.[f] || f === 1)) return; const p = stage.at(hand.pts[tip].x, hand.pts[tip].y), key = `${hand.id}-${f}`; seen.add(key); const old = this.sides.get(key), gap = (this.wide - 1.5) / COUNT, h = this.tips[n++]; if (h) { h.visible = true; h.position.copy(p).setZ(.15); } if (!old) { this.sides.set(key, { x: p.x, side: this.strings.map(s => Math.sign(p.x - s.x)) }); return; }
        const speed = Math.abs(p.x - old.x) / Math.max(dt, .001); old.x = p.x; this.strings.forEach((s, i) => { const d = p.x - s.x; if (Math.abs(d) < gap * .1) return; const side = Math.sign(d); if (side !== old.side[i]) { old.side[i] = side; if (p.y < this.top + .2 && p.y > this.low - .2) this.play(i, clamp(speed / 26, .08, 1), hand.id, p.y); } });
      });
    }
    for (; n < this.tips.length; n++) this.tips[n].visible = false; for (const key of this.sides.keys()) if (!seen.has(key)) this.sides.delete(key); if (muted) for (const v of this.playing) { v.a.gain.setTargetAtTime(0, ctx.currentTime, .05); this.swing[v.i] *= .7; }
    env.hint(ctx.state === 'running' ? 'Pass your fingers over the strings. Tilt your hand to bend the note. A fist stops the sound.' : 'Click the page once with the mouse to allow sound.');
  }
  animate(dt) { this.lamp.intensity *= Math.exp(-dt * 5); this.strings.forEach((s, i) => { const v = this.swing[i] *= Math.exp(-dt * (1.1 + i * .06)); s.u.amp.value = v * .17; s.u.time.value = this.t; s.mat.emissiveIntensity = v * 1.6; s.gem.material.emissiveIntensity = .25 + v * 5; }); this.sparks.update(dt); }
  draw(g) { const { stage } = this.env, size = clamp(this.env.w * .013, 13, 21); this.strings.forEach((s, i) => { const p = stage.toScreen(s.gem.position); text(g, NAMES[i % 5], p.x, p.y + stage.unit * .34, size, C.chalk); }); }
  dispose() { const { ctx } = audio(); for (const v of this.playing) { v.a.gain.setTargetAtTime(0, ctx.currentTime, .08); v.q.stop(ctx.currentTime + .6); } }
}
export default { id: 'synth', title: 'Air Strings', blurb: 'Pluck real-sounding strings in the air.', bg: '#2747b0', fg: '#ffffff', dim: .42, assets: ['light/house.hdr'], create: env => new Synth(env) };
