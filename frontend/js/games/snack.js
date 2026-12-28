import { C, TAU, rand, pick, clamp, text, disc } from '../fx.js';
import { faceBox } from '../masks.js';
import { drawFood } from '../labels.js';

const FOODS = ['onigiri', 'sushi', 'dango', 'berry'], SECONDS = 60;
class Snack {
  constructor(env) { this.env = env; this.items = []; this.left = SECONDS; this.score = 0; this.run = 0; this.next = .5; this.hot = 0; this.words = []; }
  update(dt) {
    const { env } = this, face = [...env.face].sort((a, b) => faceBox(b, env.at).u - faceBox(a, env.at).u)[0], t = SECONDS - this.left;
    this.left -= dt; this.hot = Math.max(0, this.hot - dt);
    if (face) { const box = faceBox(face, env.at), [a, b] = [env.at(face.lips[0]), env.at(face.lips[1])]; this.mouth = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, u: box.u, open: face.jaw > .28, gap: Math.hypot(a.x - b.x, a.y - b.y) }; }
    if ((this.next -= dt) <= 0) {
      const r = clamp(Math.min(env.w, env.h) * .055, 30, 62), centre = this.mouth?.x ?? env.w / 2;
      this.items.push({ kind: t > 5 && Math.random() < .24 ? 'chilli' : pick(FOODS), x: clamp(centre + rand(-.27, .27) * env.w, r * 2, env.w - r * 2), y: -r, r, v: env.h * rand(.26, .36) * (1 + t / 70), a: rand(-.4, .4), spin: rand(-1.5, 1.5) });
      this.next = Math.max(.42, .95 - t * .008) * rand(.8, 1.2);
    }
    const m = this.mouth;
    for (const f of this.items) {
      f.y += f.v * dt; f.a += f.spin * dt;
      if (m?.open && Math.hypot(f.x - m.x, f.y - m.y) < m.u * .5 + f.r * .5) {
        f.dead = true;
        if (f.kind === 'chilli') { this.left -= 5; this.run = 0; this.hot = 1.3; env.sfx.bad(); this.words.push({ s: '5 seconds lost', x: m.x, y: m.y - m.u * 1.8, age: 0, color: C.coral }); }
        else { const p = 10 + Math.min(this.run++, 9) * 2; this.score += p; env.sfx.pop(); this.words.push({ s: `+${p}`, x: f.x, y: m.y - m.u, age: 0, color: C.sun }); env.fx.burst(m.x, m.y, 14, { speed: 300, color: C.chalk, g: 700 }); }
      } else if (f.y > env.h + f.r) { f.dead = true; if (f.kind !== 'chilli') this.run = 0; }
    }
    this.items = this.items.filter(f => !f.dead);
    if (this.hot && m) for (let i = 0; i < 5; i++) env.fx.add({ x: m.x + rand(-9, 9), y: m.y, vx: rand(-190, 190), vy: rand(150, 520), life: rand(.3, .6), r: rand(8, 22), color: pick([C.coral, C.sun, '#ff9a2e']) });
    for (const w of this.words) w.age += dt; this.words = this.words.filter(w => w.age < 1);
    env.hud({ Score: this.score, 'In a row': this.run, Time: Math.ceil(Math.max(0, this.left)) });
    if (this.left <= 0) env.finish({ title: 'All eaten', score: this.score });
  }
  draw(g) {
    const m = this.mouth;
    if (m) { g.lineWidth = 6; g.strokeStyle = C.ink; g.beginPath(); g.ellipse(m.x, m.y, m.u * .46, Math.max(m.gap * .75, m.u * .13), 0, 0, TAU); g.stroke(); g.lineWidth = 3; g.strokeStyle = m.open ? C.sun : C.chalk; g.stroke(); }
    for (const f of this.items) { g.save(); g.translate(f.x, f.y); g.rotate(f.a); g.scale(f.r, f.r); drawFood(g, f.kind); g.restore(); }
    this.env.fx.draw(g);
    for (const w of this.words) { g.globalAlpha = 1 - w.age; text(g, w.s, w.x, w.y - w.age * 70, 36, w.color); }
  }
}
export default { id: 'snack', title: 'Snack Catch', blurb: 'Eat falling food with your own mouth.', bg: '#f8a9be', fg: '#1d1712', dim: .12, needs: ['face'], watch: 'face',
  how: ['Move your head under the food and open your mouth.', 'Eat without missing any for bigger points.', 'Close your mouth for chillies. Each one costs 5 seconds.'], create: env => new Snack(env) };
