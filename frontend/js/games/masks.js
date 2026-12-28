import { C, rand, pick, clamp } from '../fx.js';
import { MASKS, faceBox, drawMask } from '../masks.js';

class Masks {
  constructor(env) { this.env = env; this.people = []; this.first = 0; this.tools(); env.hint('Pass your open hand across your face to change masks. Raise your brows, blink and open your mouth.'); }
  tools() { this.env.tools(MASKS.map(([, label], i) => ({ label, on: i === this.first, action: () => { this.first = i; if (this.people[0]) this.change(this.people[0], i); this.tools(); } }))); }
  change(p, to) {
    p.kind = to ?? (p.kind + 1) % MASKS.length; p.pop = 1; this.env.sfx.slice();
    for (let i = 0; i < 46; i++) this.env.fx.add({ kind: 'petal', x: p.box.x + rand(-1, 1) * p.box.u, y: p.box.y + rand(-1, 1) * p.box.u, vx: rand(-520, 520), vy: rand(-650, 150), g: 700, drag: 1, r: rand(7, 15), life: rand(.7, 1.5), color: pick([C.sun, C.coral, C.chalk, C.sky, C.rose]), spin: rand(-8, 8) });
    if (p === this.people[0] && this.first !== p.kind) { this.first = p.kind; this.tools(); }
  }
  update(dt) {
    const faces = this.env.face.map(f => ({ f, box: faceBox(f, this.env.at) })).sort((a, b) => b.box.u - a.box.u), k = 1 - Math.exp(-dt * 40), left = [...this.people], next = [];
    for (const { f, box } of faces) {
      let i = left.findIndex(p => Math.hypot(p.box.x - box.x, p.box.y - box.y) < box.u * 2.5);
      const p = i >= 0 ? left.splice(i, 1)[0] : { kind: next.length ? (this.first + next.length) % MASKS.length : this.first, box, e: { ...f }, pop: 1, covered: false };
      for (const key of ['x', 'y', 'u', 'turn']) p.box[key] += (box[key] - p.box[key]) * k;
      for (const key of ['yaw', 'jaw', 'brow', 'frown', 'smile', 'blinkL', 'blinkR']) p.e[key] += (f[key] - p.e[key]) * k;
      const near = Math.min(...this.env.hands.map(h => Math.hypot(h.palm.x - p.box.x, h.palm.y - p.box.y) / p.box.u), 9);
      if (!p.covered && near < .95) { p.covered = true; this.change(p); } else if (near > 1.7) p.covered = false;
      p.pop = clamp(p.pop - dt * 5, 0, 1); p.gone = 0; next.push(p);
    }
    // A hand in front of a face hides it from the model, so keep the mask for a moment.
    for (const p of left) { p.gone = (p.gone || 0) + dt; if (p.gone < .5) { if (!p.covered && this.env.hands.some(h => Math.hypot(h.palm.x - p.box.x, h.palm.y - p.box.y) < p.box.u * 1.2)) { p.covered = true; this.change(p); } next.push(p); } }
    this.people = next;
  }
  draw(g) {
    for (const p of [...this.people].reverse()) { const s = p.box.u * (1.06 + .25 * p.pop); g.save(); g.translate(p.box.x, p.box.y); g.rotate(p.box.turn); g.scale(s, s); drawMask(g, MASKS[p.kind][0], p.e); g.restore(); }
    this.env.fx.draw(g);
  }
}
export default { id: 'masks', title: 'Mask Theatre', blurb: 'Masks that blink, scowl and talk when you do.', bg: '#12877f', fg: '#ffffff', dim: .08, needs: ['face'], watch: 'face', create: env => new Masks(env) };
