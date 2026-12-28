import { C, TAU, rand, pick, clamp, calm, disc, glow, bolt, drawHand } from '../fx.js';
import { TIPS, dist } from '../hands.js';

const JP = 'Dela, "Yu Gothic UI", "Yu Gothic", Meiryo, "Hiragino Sans", "Noto Sans CJK JP", sans-serif';
const BLUE = '#49b8ff', FIRE = ['#ff5a2a', '#ff9a2e', '#ffd75a'], PETAL = ['#ffb7cd', '#ff9fb8', '#ffe0e8'];

class Anime {
  constructor(env) {
    this.env = env; this.state = new Map(); this.beams = []; this.words = []; this.t = 0; this.shake = 0; this.flash = 0; this.sphere = 0;
    env.hint('Hold a fist to charge, then open your hand to fire');
  }
  shout(s, x, y, color) { this.words.push({ s, x, y, color, age: 0, a: rand(-.2, .2) }); }

  update(dt) {
    const { env } = this, { fx, w, h, hands } = env;
    this.t += dt; this.shake = Math.max(0, this.shake - dt * 2); this.flash = Math.max(0, this.flash - dt * 2.5);
    if (Math.random() < dt * 5) fx.add({ kind: 'petal', x: rand(0, w * 1.2), y: -20, vx: rand(-90, -30), vy: rand(50, 110), r: rand(6, 11), life: 12, color: pick(PETAL), spin: rand(-2, 2), a: rand(0, TAU) });
    for (const id of this.state.keys()) if (!hands.some(q => q.id === id)) this.state.delete(id);

    const [a, b] = hands, both = a && b && [a, b].every(q => q.gesture === 'open' || q.gesture === 'four');
    if (both && dist(a.palm, b.palm) < (a.size + b.size) * 2.4) {
      this.sphere = Math.min(1, this.sphere + dt / 2);
      this.mid = { x: (a.palm.x + b.palm.x) / 2, y: (a.palm.y + b.palm.y) / 2 };
      this.suck(this.mid, 160 + 200 * this.sphere, BLUE, dt * 80);
    } else if (this.sphere > .6 && both) {   // pulling the hands apart throws the sphere
      this.boom(this.mid, BLUE, this.sphere); this.beam(this.mid, { x: 0, y: -1 }, BLUE, this.sphere * 1.6); this.sphere = 0;
    } else this.sphere = Math.max(0, this.sphere - dt * 2);

    for (const hand of hands) {
      const s = this.state.get(hand.id) || { charge: 0, was: '', idle: 0 }, z = hand.size;
      if (hand.gesture === 'fist') {
        const before = s.charge; s.charge = Math.min(1, s.charge + dt / 1.6); s.idle = 0;
        this.suck(hand.palm, z * 2.6, C.sun, dt * (40 + 90 * s.charge));
        if (before < 1 && s.charge === 1) { this.shout('全開', hand.palm.x, hand.palm.y - z * 1.8, C.sun); env.sfx.good(); }
      } else if (s.charge > 0) {
        s.idle += dt;
        if (hand.gesture === 'open' && s.charge > .3) {
          const up = { x: hand.pts[9].x - hand.pts[0].x, y: hand.pts[9].y - hand.pts[0].y }, l = Math.hypot(up.x, up.y) || 1;
          this.beam(hand.palm, { x: up.x / l, y: up.y / l }, s.charge > .95 ? BLUE : C.sun, s.charge, hand.id); this.boom(hand.palm, C.sun, s.charge); s.charge = 0;
        } else if (s.idle > .6) s.charge = 0;
      }
      if (hand.gesture === 'point') for (let i = 0; i < 4; i++) fx.add({ x: hand.tip.x, y: hand.tip.y, vx: rand(-160, 160), vy: rand(-160, 160), g: 350, life: rand(.3, .8), r: rand(1.5, 4), color: pick(FIRE) });
      if (hand.gesture === 'rock') for (const i of [8, 20]) for (let n = 0; n < 3; n++) fx.add({ x: hand.pts[i].x + rand(-z, z) * .1, y: hand.pts[i].y, vx: rand(-40, 40), vy: rand(-420, -150), life: rand(.3, .7), r: rand(.08, .2) * z, color: pick(FIRE) });
      if (hand.gesture === 'thumbs_up' && s.was !== 'thumbs_up') {
        this.shout('最高', hand.palm.x, hand.palm.y - z * 1.8, C.rose); env.sfx.good();
        for (let i = 0; i < 90; i++) { const q = rand(0, TAU), v = rand(100, 750); fx.add({ kind: 'petal', x: hand.palm.x, y: hand.palm.y, vx: Math.cos(q) * v, vy: Math.sin(q) * v, drag: 1.6, g: 120, life: rand(1.2, 2.8), r: rand(6, 14), color: pick(PETAL), spin: rand(-5, 5) }); }
      }
      s.was = hand.gesture; this.state.set(hand.id, s);
    }
    for (const q of this.beams) {
      q.age += dt; const hand = hands.find(o => o.id === q.id); if (hand) { q.x = hand.palm.x; q.y = hand.palm.y; }
      for (let i = 0; i < 4; i++) { const d = rand(0, h); fx.add({ kind: 'streak', x: q.x + q.d.x * d, y: q.y + q.d.y * d, vx: q.d.x * 900 + rand(-200, 200), vy: q.d.y * 900 + rand(-200, 200), life: .3, r: 3, color: q.color }); }
    }
    this.beams = this.beams.filter(q => q.age < q.life);
    for (const q of this.words) q.age += dt;
    this.words = this.words.filter(q => q.age < 1);
  }
  suck(p, r, color, n) {
    for (let i = 0; i < Math.floor(n + Math.random()); i++) { const a = rand(0, TAU), d = r * rand(.6, 1); this.env.fx.add({ kind: 'streak', x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, vx: -Math.cos(a) * d * 2.8, vy: -Math.sin(a) * d * 2.8, life: .33, r: 3, color }); }
  }
  beam(p, d, color, power, id) { this.beams.push({ x: p.x, y: p.y, d, color, power, id, age: 0, life: .5 + power * .7 }); }
  boom(p, color, power) {
    if (!calm.matches) { this.shake = power; this.flash = power * .5; }
    this.env.fx.burst(p.x, p.y, 90, { speed: 1100 * power, color, drag: 2, kind: 'streak' }); this.env.sfx.boom();
    this.shout(pick(['ドン!', 'ゴゴゴ', 'バーン!']), clamp(p.x + rand(-200, 200), 160, this.env.w - 160), clamp(p.y - 160, 120, this.env.h), C.chalk);
  }
  sigil(g, hand) {
    const { palm: p, size: z } = hand, base = hand.roll * Math.PI / 180;
    g.save(); g.translate(p.x, p.y); g.globalCompositeOperation = 'lighter'; g.strokeStyle = C.sun; g.lineJoin = 'round';
    for (const [r, n, dir, wide] of [[1.75, 24, .5, 3], [1.4, 4, -.8, 3], [1.4, 3, 1.1, 2], [.8, 6, -1.4, 2]]) {
      const turn = base + this.t * dir; g.lineWidth = wide;
      g.beginPath(); g.arc(0, 0, z * r, 0, TAU); g.stroke(); g.beginPath();
      if (n === 24) for (let i = 0; i < n; i++) { const a = turn + i / n * TAU, k = i % 3 ? .93 : .86; g.moveTo(Math.cos(a) * z * r, Math.sin(a) * z * r); g.lineTo(Math.cos(a) * z * r * k, Math.sin(a) * z * r * k); }
      else { for (let i = 0; i < n; i++) g.lineTo(Math.cos(turn + i / n * TAU) * z * r, Math.sin(turn + i / n * TAU) * z * r); g.closePath(); }
      g.stroke();
    }
    g.restore(); glow(g, p.x, p.y, z * 2, C.sun, .3);
  }
  speedLines(g, p, k) {
    const { w, h } = this.env, R = Math.hypot(w, h); g.save(); g.fillStyle = C.chalk; g.globalAlpha = .5 * k;
    for (let i = 0; i < 60; i++) { const a = i / 60 * TAU + (calm.matches ? 0 : rand(-.04, .04)), inner = R * (.34 + .12 * Math.sin(i * 7.3)), t = .008; g.beginPath(); g.moveTo(p.x + Math.cos(a) * inner, p.y + Math.sin(a) * inner); g.lineTo(p.x + Math.cos(a - t) * R, p.y + Math.sin(a - t) * R); g.lineTo(p.x + Math.cos(a + t) * R, p.y + Math.sin(a + t) * R); g.fill(); }
    g.restore();
  }
  draw(g) {
    const { env } = this, { w, h, hands } = env;
    if (this.shake) g.translate(rand(-1, 1) * 16 * this.shake, rand(-1, 1) * 16 * this.shake);
    for (const hand of hands) {
      const s = this.state.get(hand.id), z = hand.size, charge = s?.charge || 0;
      if (charge > .25) this.speedLines(g, hand.palm, charge);
      if (charge) { glow(g, hand.palm.x, hand.palm.y, z * (1.4 + charge * 1.8 + (calm.matches ? 0 : rand(0, .2))), charge > .95 ? BLUE : C.sun, .9); if (charge > .6) for (let i = 0; i < 2; i++) { const a = rand(0, TAU); bolt(g, hand.palm, { x: hand.palm.x + Math.cos(a) * z * 2, y: hand.palm.y + Math.sin(a) * z * 2 }, BLUE, 2, .3); } }
      if (hand.gesture === 'open' && this.sphere < .1) this.sigil(g, hand);
      if (hand.gesture === 'peace') { bolt(g, hand.pts[8], hand.pts[12], BLUE, 3, .5); bolt(g, hand.pts[8], hand.pts[12], BLUE, 2, .9); for (const i of [8, 12]) { glow(g, hand.pts[i].x, hand.pts[i].y, z * .5, BLUE); bolt(g, hand.pts[i], { x: hand.pts[i].x + rand(-1, 1) * z, y: hand.pts[i].y - rand(.4, 1.4) * z }, BLUE, 2, .3); } }
      drawHand(g, hand.pts, { color: charge > .95 || hand.gesture === 'peace' ? BLUE : C.sun, width: 3, alpha: .8 });
    }
    if (this.sphere > .03 && this.mid) {
      const r = 30 + 110 * this.sphere, m = this.mid; glow(g, m.x, m.y, r * 2.6, BLUE); disc(g, m.x, m.y, r * .75, '#e9f7ff');
      for (const hand of hands) for (const i of TIPS) if (Math.random() < .5) bolt(g, hand.pts[i], m, BLUE, 1.5, .2);
      env.hint(this.sphere > .6 ? 'Now pull your hands apart' : 'Keep both open hands close to grow the sphere');
    } else env.hint('Fist, then open: beam.  Two fingers: lightning.  Rock sign: fire.  Thumbs up: petals.  Two open hands close: sphere.');
    for (const q of this.beams) {
      const k = Math.min(1, q.age * 14) * Math.min(1, (q.life - q.age) * 5), L = Math.hypot(w, h), wide = (50 + 110 * q.power) * k;
      g.save(); g.globalCompositeOperation = 'lighter'; g.translate(q.x, q.y); g.rotate(Math.atan2(q.d.y, q.d.x));
      for (const [f, c, a] of [[1.7, q.color, .22], [1, q.color, .5], [.5, '#ffffff', .95]]) { const y = wide * f * (calm.matches ? 1 : rand(.92, 1.08)); g.fillStyle = c; g.globalAlpha = a; g.beginPath(); g.arc(0, 0, y / 2, Math.PI / 2, Math.PI * 1.5); g.lineTo(L, -y / 2); g.lineTo(L, y / 2); g.fill(); }
      g.restore();
    }
    env.fx.draw(g);
    for (const q of this.words) {
      const k = Math.min(1, q.age * 9); g.save(); g.translate(q.x, q.y); g.rotate(q.a); g.scale(1.7 - .7 * k, 1.7 - .7 * k); g.globalAlpha = Math.min(1, (1 - q.age) * 3);
      g.font = `400 ${Math.min(110, w * .09)}px ${JP}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = C.ink; g.strokeText(q.s, 0, 0); g.fillStyle = q.color; g.fillText(q.s, 0, 0); g.restore();
    }
    if (this.flash) { g.globalAlpha = this.flash; g.fillStyle = '#ffffff'; g.fillRect(-20, -20, w + 40, h + 40); }
  }
}
export default { id: 'anime', title: 'Anime Powers', blurb: 'Charge a fist, open it, and fire a beam.', bg: '#f8a9be', fg: '#1d1712', dim: 0.35, create: env => new Anime(env) };
