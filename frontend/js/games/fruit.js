import { C, TAU, rand, pick, disc, text, glow, drawHand } from '../fx.js';

const FRUITS = [
  { skin: '#3f9b46', rim: '#e9f5d0', flesh: '#ff5a5f', seed: '#2a1a1a' },
  { skin: '#ff9a2e', rim: '#fff0d0', flesh: '#ffbe55', seed: '#fff3d8' },
  { skin: '#8a6a3f', rim: '#d8eaa0', flesh: '#8fce3f', seed: '#26331a' },
  { skin: '#e8413c', rim: '#fff6e0', flesh: '#fff1c9', seed: '#5b3a22' },
  { skin: '#7e4aa8', rim: '#e6d2f5', flesh: '#c79be6', seed: '#4d2a6b' },
];

function flesh(g, f) {
  const { r, look } = f;
  disc(g, 0, 0, r * 1.06, C.ink); disc(g, 0, 0, r, look.skin); disc(g, 0, 0, r * .88, look.rim); disc(g, 0, 0, r * .78, look.flesh);
  for (let i = 0; i < 8; i++) disc(g, Math.cos(i / 8 * TAU + .3) * r * .45, Math.sin(i / 8 * TAU + .3) * r * .45, r * .06, look.seed);
}
function drawFruit(g, f) {
  g.save(); g.translate(f.x, f.y); g.rotate(f.a);
  if (f.bomb) {
    disc(g, 0, 0, f.r, '#0b0f15'); g.strokeStyle = C.coral; g.lineWidth = f.r * .12; g.stroke();
    g.strokeStyle = C.chalk; g.lineWidth = f.r * .1; g.beginPath(); g.moveTo(0, -f.r); g.quadraticCurveTo(f.r * .2, -f.r * 1.5, f.r * .6, -f.r * 1.45); g.stroke();
    text(g, '!', 0, f.r * .05, f.r * 1.2, C.coral);
    glow(g, f.r * .6, -f.r * 1.45, f.r * rand(.5, .9), C.sun);
  } else if (f.half) {
    g.beginPath(); g.arc(0, 0, f.r * 1.06, 0, Math.PI); g.closePath(); g.clip(); flesh(g, f);
  } else {
    const r = f.r;
    g.strokeStyle = C.ink; g.lineWidth = r * .15; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -r * .85); g.lineTo(r * .1, -r * 1.3); g.stroke();
    g.beginPath(); g.moveTo(r * .06, -r * 1.05); g.quadraticCurveTo(r * .5, -r * 1.6, r * .95, -r * 1.2); g.quadraticCurveTo(r * .5, -r * .9, r * .06, -r * 1.05); g.fillStyle = '#3aa35b'; g.fill(); g.lineWidth = r * .07; g.stroke();
    disc(g, 0, 0, r * 1.06, C.ink); disc(g, r * .03, r * .03, r * .95, f.look.skin);
    g.strokeStyle = f.look.rim; g.lineWidth = r * .12; g.beginPath(); g.arc(0, 0, r * .7, 3.4, 4.5); g.stroke(); g.beginPath(); g.arc(0, 0, r * .7, 4.8, 4.9); g.stroke();
  }
  g.restore();
}
function hitsLine(p, a, b, r) {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t) < r;
}

class Fruit {
  constructor(env) { this.env = env; this.items = []; this.words = []; this.trails = new Map(); this.score = 0; this.lives = 3; this.time = 0; this.next = .8; this.combo = new Map(); }

  launch() {
    const { w, h } = this.env, r = Math.min(w, h) * rand(.06, .078), grav = h * .85, x = rand(.15, .85) * w;
    this.items.push({ x, y: h + r, r, g: grav, vx: (w / 2 - x) * rand(.1, .5), vy: -Math.sqrt(2 * grav * h * rand(.6, .85)), a: rand(0, TAU), spin: rand(-3, 3),
      bomb: this.time > 6 && Math.random() < Math.min(.22, .1 + this.time * .001), look: pick(FRUITS) });
  }

  update(dt) {
    const { env } = this;
    this.time += dt;
    if ((this.next -= dt) <= 0) {
      const n = this.time < 9 ? 1 : Math.random() < Math.min(.6, this.time / 90) ? 3 : Math.random() < .4 ? 2 : 1;
      for (let i = 0; i < n; i++) this.launch();
      this.next = Math.max(.8, 1.9 - this.time * .012) * rand(.8, 1.2);
    }
    for (const hand of env.hands) {
      const trail = this.trails.get(hand.id) || [];
      trail.push({ x: hand.tip.x, y: hand.tip.y, t: this.time });
      this.trails.set(hand.id, trail);
      if (hand.speed > env.h * .55) for (const f of this.items) if (!f.half && !f.dead && hitsLine(f, hand.prevTip, hand.tip, f.r * 1.08)) this.cut(f, hand);
    }
    for (const [id, trail] of this.trails) {
      while (trail.length && this.time - trail[0].t > .16) trail.shift();
      if (!trail.length) this.trails.delete(id);
    }
    for (const [id, c] of this.combo) if (this.time - c.t > .28) {
      if (c.n >= 3) { this.score += c.n * 5; this.words.push({ x: c.x, y: c.y, s: `${c.n} in one swipe +${c.n * 5}`, age: 0, color: C.sun }); env.sfx.good(); }
      this.combo.delete(id);
    }
    for (const f of this.items) {
      f.vy += f.g * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.spin * dt;
      if (f.y > env.h + f.r * 2 && f.vy > 0) {
        if (!f.half && !f.bomb && !f.dead) { this.lives--; env.sfx.bad(); }
        f.dead = true;
      }
    }
    this.items = this.items.filter(f => !f.dead);
    for (const w of this.words) w.age += dt;
    this.words = this.words.filter(w => w.age < 1);
    env.hud({ Score: this.score, Lives: Math.max(0, this.lives) });
    if (this.lives <= 0) env.finish({ title: this.bombed ? 'You hit a bomb' : 'Too many got away', score: this.score });
  }

  cut(f, hand) {
    const { env } = this;
    f.dead = true;
    if (f.bomb) {
      env.fx.burst(f.x, f.y, 90, { speed: 900, color: C.coral, drag: 2 }); env.fx.burst(f.x, f.y, 50, { speed: 500, color: C.sun });
      env.sfx.boom(); this.bombed = true; this.lives = 0; return;
    }
    this.score += 10;
    const a = Math.atan2(hand.tip.y - hand.prevTip.y, hand.tip.x - hand.prevTip.x);
    for (const s of [0, 1]) {
      const side = a + (s ? Math.PI : 0) + Math.PI / 2;
      this.items.push({ ...f, dead: false, half: true, a: a + s * Math.PI, vx: f.vx + Math.cos(side) * 170, vy: f.vy * .5 + Math.sin(side) * 170, spin: s ? 2.5 : -2.5 });
    }
    env.fx.burst(f.x, f.y, 26, { speed: 480, color: f.look.flesh, g: 700 });
    env.sfx.slice();
    const c = this.combo.get(hand.id) || { n: 0 };
    this.combo.set(hand.id, { n: c.n + 1, t: this.time, x: f.x, y: f.y });
  }

  draw(g) {
    for (const f of this.items) drawFruit(g, f);
    this.env.fx.draw(g);
    for (const hand of this.env.hands) drawHand(g, hand.pts, { color: C.chalk, width: 2, alpha: .35, joints: false });
    for (const trail of this.trails.values()) for (let i = 1; i < trail.length; i++) {
      const k = i / trail.length;
      g.lineCap = 'round'; g.strokeStyle = C.sun; g.globalAlpha = .4; g.lineWidth = 22 * k;
      g.beginPath(); g.moveTo(trail[i - 1].x, trail[i - 1].y); g.lineTo(trail[i].x, trail[i].y); g.stroke();
      g.strokeStyle = '#ffffff'; g.globalAlpha = 1; g.lineWidth = 8 * k; g.stroke();
    }
    for (const w of this.words) { g.globalAlpha = 1 - w.age; text(g, w.s, w.x, w.y - w.age * 60, 34, w.color); }
  }
}
export default { id: 'fruit', title: 'Fruit Slice', blurb: 'Swipe fast through the fruit. Leave the bombs.', bg: '#d8391a', fg: '#ffffff', dim: 0.22,
  how: ['Your index fingertip is the blade. Swipe quickly to cut.', 'Cut three or more in one swipe for a bonus.', 'You lose a life for each fruit that falls. A bomb ends the game.'], create: env => new Fruit(env) };
