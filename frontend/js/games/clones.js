import { C, TAU, rand, disc, clamp } from '../fx.js';
import { dist } from '../hands.js';
import { INK, sky } from '../labels.js';

const SCENES = ['Your room', 'Sunset', 'Night'];
// Where each copy stands: sideways, up, size. Drawn back to front.
const SPOTS = [[-.4, .02, .62], [.4, .02, .62], [-.2, .03, .74], [.21, .03, .74], [-.52, .06, .84], [.53, .06, .84], [-.3, .1, .92], [.31, .1, .92]];
class Clones {
  constructor(env) { this.env = env; this.count = 6; this.scene = 0; this.echo = true; this.show = SPOTS.map(() => 0); this.on = false; this.history = []; this.held = 0; this.wait = 0; this.puffs = []; this.tools(); env.hint('Hold up two fingers to call your clones. Make a fist to send them away.'); }
  tools() {
    this.env.tools([{ label: `${this.count} clones`, action: () => { this.count = { 2: 4, 4: 6, 6: 8, 8: 2 }[this.count]; this.tools(); } },
      { label: this.echo ? 'Moving late' : 'In step', action: () => { this.echo = !this.echo; this.tools(); } },
      { label: `Scene: ${SCENES[this.scene]}`, action: () => { this.scene = (this.scene + 1) % 3; this.tools(); } },
      { label: this.on ? 'Dismiss' : 'Call', action: () => this.toggle(!this.on) }]);
  }
  toggle(on) { if (this.on === on) return; this.on = on; this.wait = 1; this.env.sfx.boom(); this.tools(); }
  place(i) {
    const { w, h } = this.env, [x, y, s] = SPOTS[SPOTS.length - this.count + i], f = this.env.fit();
    return { x: w / 2 + x * w * .8 - f.w * s / 2, y: h - f.h * s * (1 + y * .2), w: f.w * s, h: f.h * s };
  }
  update(dt) {
    const { env } = this;
    this.wait = Math.max(0, this.wait - dt);
    const [a, b] = env.hands, sign = env.hands.some(q => q.gesture === 'peace') || (a && b && a.gesture === 'point' && b.gesture === 'point' && dist(a.tip, b.tip) < a.size);
    this.held = sign && !this.on ? this.held + dt : env.hands.some(q => q.gesture === 'fist') && this.on ? this.held + dt : 0;
    if (this.held > .45 && !this.wait) { this.toggle(!this.on); this.held = 0; }
    if (env.person && env.person.seq !== this.seq) {
      this.seq = env.person.seq;
      const old = this.history.length > 40 ? this.history.shift() : document.createElement('canvas');
      old.width = 640; old.height = Math.round(640 * env.person.height / env.person.width);
      old.getContext('2d').drawImage(env.person, 0, 0, old.width, old.height); this.history.push(old);
    }
    for (let i = 0; i < SPOTS.length; i++) {
      const want = this.on && i < this.count, was = this.show[i];
      this.show[i] = clamp(was + (want ? dt * (1.2 + i * .25) : -dt * 4), 0, 1);
      if ((was <= 0 && this.show[i] > 0) || (was >= 1 && this.show[i] < 1)) { const p = this.place(Math.min(i, this.count - 1)); for (let n = 0; n < 12; n++) this.puffs.push({ x: p.x + p.w * rand(.35, .65), y: p.y + p.h * rand(.25, .9), r: p.h * rand(.08, .17), vx: rand(-90, 90), vy: rand(-90, 10), age: rand(-.1, 0) }); }
    }
    for (const p of this.puffs) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    this.puffs = this.puffs.filter(p => p.age < .7);
  }
  draw(g) {
    const { env } = this, { w, h } = env, f = env.fit();
    if (this.scene) sky(g, w, h, this.scene);
    for (let i = 0; i < this.count; i++) if (this.show[i] > .25 && this.history.length) {
      const p = this.place(i), late = this.echo ? (this.count - i) * 4 : 0;
      g.drawImage(this.history[Math.max(0, this.history.length - 1 - late)], p.x, p.y, p.w, p.h);
    }
    if (env.person && (this.on || this.scene || this.show.some(s => s > 0))) g.drawImage(env.person, f.x, f.y, f.w, f.h);
    for (const [o, c] of [[7, C.ink], [0, C.chalk]]) for (const p of this.puffs) if (p.age > 0) disc(g, p.x, p.y, (p.r + o) * Math.min(1, p.age * 9) * (1 - Math.max(0, p.age - .3) / .4), c);
    if (this.held) { const q = env.hands[0]; if (q) { g.strokeStyle = INK.mustard; g.lineWidth = 12; g.beginPath(); g.arc(q.tip.x, q.tip.y, 46, -TAU / 4, -TAU / 4 + TAU * this.held / .45); g.stroke(); } }
  }
}
export default { id: 'clones', title: 'Shadow Clones', blurb: 'Two fingers up, and the room fills with you.', bg: '#ef7f1a', fg: '#1d1712', dim: 0, needs: ['person'], watch: 'none', create: env => new Clones(env) };
