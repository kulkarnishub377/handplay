import { C, text } from '../fx.js';
import { T, TAU, rand, pick, clamp, model, hdr, halo, Sparks, Book, Bits } from '../gl/kit.js';
import { face3d } from './masks.js';

const FOODS = { donut: [1.7, '#c98a4a', '#f2a6c0'], nigiri: [1.7, '#fbf7ee', '#ef7a4a'], croissant: [2, '#d99a4a', '#f3cf8e'], berrycake: [2, '#5a2d1d', '#d2303c'], carrotcake: [2, '#b9743a', '#fff3dd'], cupcake: [1.6, '#8a5230', '#f6d7e2'], brioche: [1.8, '#dc9c4c', '#f6d9a0'], cake: [2, '#f5e3bf', '#e8455a'] };
const SECONDS = 60, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
class Snack {
  constructor(env) {
    Object.assign(this, { env, items: [], words: [], left: SECONDS, score: 0, run: 0, next: .5, hot: 0, chew: 0, bag: [] }); const s = env.scene;
    this.sparks = new Sparks(s, 700); this.fire = new Book(s, 'fire', 90); this.smoke = new Book(s, 'puff', 30); this.crumbs = new Bits(s, new T.DodecahedronGeometry(1, 0), new T.MeshStandardMaterial({ roughness: .85 }), 260);
    this.lamp = new T.PointLight('#ff8a3a', 0, 12, 1.4); this.glow = halo('#ffc869', 1, .7); s.add(this.lamp, this.glow); this.glow.visible = false;
  }
  drop() {
    const t = SECONDS - this.left, wide = this.env.stage.wide, chilli = t > 5 && Math.random() < .24; if (!this.bag.length) this.bag = Object.keys(FOODS).sort(() => Math.random() - .5);
    const name = chilli ? 'chilli' : this.bag.pop(), size = (chilli ? 1.8 : FOODS[name][0]) * clamp(wide / 15, .75, 1), o = new T.Group(); o.add(model(`snack/${name}`)); o.scale.setScalar(size); this.env.scene.add(o);
    const x = clamp((this.at?.lips.x ?? 0) + rand(-.27, .27) * wide, -wide / 2 + 1, wide / 2 - 1); this.items.push({ name, chilli, o, size, p: V(x, 5 + size, .9), v: rand(2.6, 3.6) * (1 + t / 70), spin: rand(-1.6, 1.6), tilt: rand(.25, .7), turn: rand(0, TAU), sway: rand(0, TAU) });
  }
  update(dt) {
    const { env } = this, t = SECONDS - this.left, faces = env.face.filter(f => f.mesh); this.left -= dt; this.hot = Math.max(0, this.hot - dt); this.chew = Math.max(0, this.chew - dt);
    let face = null, at = null; for (const f of faces) { const q = face3d(f, env); if (!at || q.wide > at.wide) { at = q; face = f; } } if (at) { this.at = at; this.open = face.jaw > .28; } const m = this.at;
    if ((this.next -= dt) <= 0) { this.drop(); this.next = Math.max(.42, .95 - t * .008) * rand(.8, 1.2); }
    let close = 0;
    for (const f of this.items) {
      f.turn += f.spin * dt; f.o.rotation.set(f.tilt, f.turn, Math.sin(f.turn * .7 + f.sway) * .25);
      if (f.eaten !== undefined) { f.eaten += dt / .17; const k = Math.min(1, f.eaten); f.p.lerp(m.lips, k * .7); f.o.position.copy(f.p); f.o.scale.setScalar(f.size * (1 - k * .8)); if (k === 1) f.dead = true; continue; }
      f.p.y -= f.v * dt; f.o.position.copy(f.p); if (!m) continue; const d = Math.hypot(f.p.x - m.lips.x, f.p.y - m.lips.y), reach = m.wide * .28 + f.size * .3; close = Math.max(close, 1 - d / (reach * 2.6));
      if (this.open && d < reach) {
        f.eaten = 0; const q = env.stage.toScreen(m.lips), y = q.y - m.wide * env.stage.unit * .8;
        if (f.chilli) { this.left -= 5; this.run = 0; this.hot = 1.7; env.sfx.bad(); env.sfx.fire(); env.stage.flash(.5, '#ff7a3a'); env.stage.shake(.5); this.words.push({ s: '5 seconds lost', x: q.x, y, age: 0, color: C.coral }); }
        else { const p = 10 + Math.min(this.run++, 9) * 2; this.score += p; this.chew = .7; this.color = FOODS[f.name].slice(1); env.sfx.bite(); this.words.push({ s: `+${p}`, x: q.x, y, age: 0, color: C.sun }); this.crumb(16, m, 4.5); if (this.run && this.run % 5 === 0) { env.sfx.good(); env.stage.wave(q.x, q.y, .35, .6); this.sparks.burst(m.lips, 60, { speed: 7, color: hdr('#ffc04a', 5), drag: 2 }); } }
      } else if (f.p.y < -5 - f.size) { f.dead = true; if (!f.chilli) this.run = 0; }
    }
    this.items = this.items.filter(f => { if (f.dead) env.scene.remove(f.o); return !f.dead; });
    if (this.chew && Math.random() < dt * 22) this.crumb(1, m, 1.4);
    this.glow.visible = !!m && close > 0; if (m) { this.glow.position.copy(m.lips).setZ(m.lips.z + .1); this.glow.scale.setScalar(m.wide * (.8 + (this.open ? .7 : 0)) * close + .01); this.lamp.position.copy(m.lips).setZ(m.lips.z + 1.6); }
    if (this.hot && m) {
      const k = Math.min(1, this.hot * 2), d = V(0, -.3, 1).applyQuaternion(m.turn), w = m.wide; env.sfx.fire();
      for (let i = 0; i < 2; i++) this.fire.add({ x: m.lips.x + rand(-.1, .1) * w, y: m.lips.y, z: m.lips.z + .4, vx: d.x * 9 + rand(-1.3, 1.3), vy: -3 + rand(-1.2, .8), w: w * .5, h: w * .9, grow: 3, turn: rand(0, TAU), time: rand(.4, .75), alpha: .85 * k, heat: [1.4, 1.15, 1] }); this.sparks.burst(m.lips, 4, { speed: 8, color: hdr('#ffa348', 8), life: .6, g: 4 });
      if (Math.random() < dt * 26) { const s = pick([-1, 1]), q = V(s * .56, .15, -.4).multiplyScalar(w).applyQuaternion(m.turn).add(m.mid); this.smoke.add({ x: q.x, y: q.y, z: q.z, vx: s * rand(2, 4), vy: rand(.4, 1.6), w: w * .5, h: w * .5, grow: 1.8, time: .8, alpha: .7, tone: [1.1, 1.1, 1.1] }); }
    }
    this.lamp.intensity += ((this.hot ? 60 + 20 * Math.random() : 0) - this.lamp.intensity) * .3; for (const w of this.words) w.age += dt; this.words = this.words.filter(w => w.age < 1);
    env.hud({ Score: this.score, 'In a row': this.run, Time: Math.ceil(Math.max(0, this.left)) }); if (this.left <= 0) env.finish({ title: 'All eaten', score: this.score });
  }
  crumb(n, m, speed) { for (let i = 0; i < n; i++) this.crumbs.add({ x: m.lips.x + rand(-.2, .2) * m.wide, y: m.lips.y, z: m.lips.z + .25, vx: rand(-1, 1) * speed, vy: rand(-.2, 1) * speed, vz: rand(.2, 1.4), g: 14, size: rand(.03, .11), life: 1.3, color: new T.Color(pick(this.color)) }); }
  animate(dt) { for (const q of [this.sparks, this.fire, this.smoke, this.crumbs]) q.update(dt); }
  draw(g) { for (const w of this.words) { const k = Math.min(1, w.age * 9); g.save(); g.globalAlpha = Math.min(1, (1 - w.age) * 2.5); g.translate(w.x, w.y - w.age * 70); g.scale(1.7 - .7 * k, 1.7 - .7 * k); text(g, w.s, 0, 0, 40, w.color); g.restore(); } }
}
export default { id: 'snack', title: 'Snack Catch', blurb: 'Eat falling food with your own mouth.', bg: '#f8a9be', fg: '#1d1712', dim: .08, needs: ['face'], watch: 'face', timed: true, assets: ['fx/fire.webp', 'fx/puff.webp', 'snack/chilli', ...Object.keys(FOODS).map(n => `snack/${n}`)], create: env => new Snack(env) };
