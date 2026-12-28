import { C, clamp, disc, drawHand, text } from '../fx.js';
import { audio } from '../audio.js';

const NOTES = [0, 3, 5, 7, 10], NAMES = ['A', 'C', 'D', 'E', 'G'], COUNT = 15;
const SOUNDS = [['Soft', 'triangle'], ['Bright', 'sawtooth'], ['Retro', 'square']];
const COLORS = [C.sun, C.sea, C.coral, C.sky, C.rose];
class Synth {
  constructor(env) { this.env = env; this.sound = 0; this.voices = new Map(); this.strings = new Float32Array(COUNT); this.t = 0; this.tools(); }
  tools() { this.env.tools([{ label: `Sound: ${SOUNDS[this.sound][0]}`, action: () => { this.sound = (this.sound + 1) % 3; for (const v of this.voices.values()) v.osc.type = SOUNDS[this.sound][1]; this.tools(); } }]); }
  voice() {
    const { ctx, master } = audio(), osc = ctx.createOscillator(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain(), delay = ctx.createDelay(), echo = ctx.createGain();
    osc.type = SOUNDS[this.sound][1]; filter.Q.value = 4; gain.gain.value = 0; lfo.frequency.value = 5.5; depth.gain.value = 0; delay.delayTime.value = .27; echo.gain.value = .3;
    lfo.connect(depth).connect(osc.detune); osc.connect(filter).connect(gain); gain.connect(master); gain.connect(delay); delay.connect(echo); echo.connect(delay); echo.connect(master); osc.start(); lfo.start();
    return { ctx, osc, filter, gain, depth, lfo, echo, note: -1 };
  }
  stop(v) { const t = v.ctx.currentTime; v.gain.gain.setTargetAtTime(0, t, .06); v.osc.stop(t + .5); v.lfo.stop(t + .5); setTimeout(() => v.echo.disconnect(), 2500); }
  update(dt) {
    this.t += dt; const { w, h, hands } = this.env;
    for (const [id, v] of this.voices) if (!hands.some(q => q.id === id)) { this.stop(v); this.voices.delete(id); }
    for (const hand of hands) {
      let v = this.voices.get(hand.id); if (!v) this.voices.set(hand.id, v = this.voice());
      const t = v.ctx.currentTime, n = clamp(Math.floor((hand.tip.x / w - .06) / .88 * COUNT), 0, COUNT - 1), level = clamp(1.1 - hand.tip.y / h, .05, 1), on = hand.gesture !== 'fist';
      v.gain.gain.setTargetAtTime(on ? level * (this.sound ? .13 : .3) : 0, t, .04); v.filter.frequency.setTargetAtTime(300 + 4500 * level * level, t, .05); v.depth.gain.setTargetAtTime(clamp(Math.abs(hand.roll) - 12, 0, 50), t, .08);
      if (n !== v.note || on !== v.on) {
        v.osc.frequency.setTargetAtTime(110 * 2 ** (Math.floor(n / 5) + NOTES[n % 5] / 12), t, .012); v.note = n; v.on = on;
        if (on) { this.strings[n] = 1; this.env.fx.burst(this.x(n), hand.tip.y, 14, { speed: 260, color: COLORS[n % 5] }); }
      } else if (on) this.strings[n] = Math.max(this.strings[n], .45);
    }
    for (let i = 0; i < COUNT; i++) this.strings[i] *= Math.exp(-dt * 2.4);
    this.env.hint(audio().ctx.state === 'running' ? 'Left to right picks the note.  Higher is louder.  Tilt your hand for vibrato.  Fist is silence.' : 'Click the page once with the mouse to allow sound.');
  }
  x(i) { return this.env.w * (.06 + .88 * (i + .5) / COUNT); }
  draw(g) {
    const { h, hands } = this.env, y0 = 100, y1 = h - 120;
    for (let i = 0; i < COUNT; i++) {
      const x = this.x(i), v = this.strings[i], c = COLORS[i % 5]; g.strokeStyle = c; g.globalAlpha = .4 + .6 * v; g.lineWidth = 2 + v * 5; g.beginPath();
      for (let y = y0; y <= y1; y += 10) { const k = (y - y0) / (y1 - y0); g.lineTo(x + Math.sin(k * Math.PI) * Math.sin(this.t * 60 + k * 14) * v * 16, y); } g.stroke(); g.globalAlpha = 1;
      disc(g, x, y1 + 4, 17, C.ink); text(g, NAMES[i % 5], x, y1 + 5, 20, c);
    }
    for (const hand of hands) { const v = this.voices.get(hand.id); drawHand(g, hand.pts, { color: C.chalk, width: 2, alpha: .4, joints: false }); disc(g, hand.tip.x, hand.tip.y, v?.on ? 30 : 15, C.ink); disc(g, hand.tip.x + 2, hand.tip.y + 2, v?.on ? 24 : 10, v?.on ? COLORS[v.note % 5] : C.chalk); }
    this.env.fx.draw(g);
  }
  dispose() { for (const v of this.voices.values()) this.stop(v); this.voices.clear(); }
}
export default { id: 'synth', title: 'Air Strings', blurb: 'Play notes in the air with one or two hands.', bg: '#2747b0', fg: '#ffffff', dim: 0.4, create: env => new Synth(env) };
