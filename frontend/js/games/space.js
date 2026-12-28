import { C, TAU, rand, clamp, disc, glow, text, pick } from '../fx.js';

const KINDS = {
  scout: { hp: 1, r: .026, speed: .17, pts: 10, color: C.sea },
  weaver: { hp: 2, r: .03, speed: .13, pts: 20, color: C.rose },
  gunner: { hp: 4, r: .038, speed: .08, pts: 40, color: C.coral },
};
class Space {
  constructor(env) {
    const { w, h } = env;
    this.env = env; this.u = Math.min(w, h * 1.4);
    this.ship = { x: w / 2, y: h * .75, tilt: 0, safe: 1.5 };
    this.stars = Array.from({ length: 120 }, () => ({ x: Math.random(), y: Math.random(), z: rand(.2, 1) }));
    this.shots = []; this.foes = []; this.drops = []; this.score = 0; this.lives = 3; this.energy = 1; this.time = 0; this.gun = 0; this.spread = 0; this.next = 1; this.wave = 1; this.banner = 1.6;
  }
  spawn() {
    const { w } = this.env, t = Math.random(), kind = this.wave >= 3 && t < .22 ? 'gunner' : this.wave >= 2 && t < .5 ? 'weaver' : 'scout', k = KINDS[kind];
    this.foes.push({ ...k, kind, r: k.r * this.u, x: rand(.1, .9) * w, y: -40, age: rand(0, 6), gun: rand(1, 2.2), hit: 0 });
  }
  update(dt) {
    const { env, ship, u } = this, { w, h } = env;
    this.time += dt; this.banner = Math.max(0, this.banner - dt);
    const wave = 1 + Math.floor(this.time / 20);
    if (wave > this.wave) { this.wave = wave; this.banner = 1.6; env.sfx.good(); }
    const hand = env.hands.find(x => x.id === this.pilot) || env.hands[0];
    this.pilot = hand?.id;
    this.shield = false;
    if (hand) {
      const k = 1 - Math.exp(-dt * 16);
      ship.x += (clamp(hand.palm.x, 30, w - 30) - ship.x) * k; ship.y += (clamp(hand.palm.y, 120, h - 60) - ship.y) * k;
      ship.tilt += (clamp(hand.roll, -50, 50) - ship.tilt) * k;
      const fist = hand.gesture === 'fist';
      if (!fist) this.empty = false; else if (this.energy <= 0) this.empty = true;
      this.shield = fist && !this.empty;
      if (!fist && (this.gun -= dt) <= 0) {
        this.gun = .15;
        for (const o of this.spread > 0 ? [-14, 0, 14] : [0]) {
          const a = (ship.tilt * .55 + o) * Math.PI / 180;
          this.shots.push({ x: ship.x + Math.sin(a) * u * .04, y: ship.y - u * .04, vx: Math.sin(a) * h * 1.35, vy: -Math.cos(a) * h * 1.35, mine: true });
        }
        env.sfx.laser();
      }
    }
    this.energy = clamp(this.energy + (this.shield ? -dt / 2.6 : dt / 7), 0, 1);
    this.spread = Math.max(0, this.spread - dt); ship.safe = Math.max(0, ship.safe - dt);
    if ((this.next -= dt) <= 0) { this.spawn(); this.next = Math.max(.32, 1.25 - this.wave * .13) * rand(.7, 1.3); }
    for (const s of this.stars) { s.y += dt * s.z * .25; if (s.y > 1) { s.y = 0; s.x = Math.random(); } }

    const shipR = this.shield ? u * .062 : u * .026;
    for (const f of this.foes) {
      f.age += dt; f.hit = Math.max(0, f.hit - dt);
      f.y += f.speed * h * (1 + this.wave * .06) * dt;
      if (f.kind === 'weaver') f.x = clamp(f.x + Math.cos(f.age * 3) * w * .22 * dt, f.r, w - f.r);
      if (f.kind === 'gunner' && f.y > 0 && (f.gun -= dt) <= 0) {
        f.gun = 1.9; const a = Math.atan2(ship.y - f.y, ship.x - f.x);
        this.shots.push({ x: f.x, y: f.y, vx: Math.cos(a) * h * .42, vy: Math.sin(a) * h * .42 });
      }
      if (f.y > h + f.r) f.dead = true;
      else if (Math.hypot(f.x - ship.x, f.y - ship.y) < f.r + shipR) { this.kill(f); if (!this.shield) this.hurt(); }
    }
    for (const s of this.shots) {
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.x < -20 || s.x > w + 20 || s.y < -20 || s.y > h + 20) { s.dead = true; continue; }
      if (s.mine) {
        const f = this.foes.find(q => !q.dead && Math.hypot(q.x - s.x, q.y - s.y) < q.r + 8);
        if (f) { s.dead = true; f.hit = .08; if (--f.hp <= 0) this.kill(f); }
      } else if (Math.hypot(s.x - ship.x, s.y - ship.y) < shipR + 6) {
        if (this.shield) { s.mine = true; s.vx *= -2; s.vy *= -2; env.sfx.hit(); } else { s.dead = true; this.hurt(); }
      }
    }
    for (const d of this.drops) {
      d.y += h * .16 * dt;
      if (d.y > h + 30) d.dead = true;
      else if (Math.hypot(d.x - ship.x, d.y - ship.y) < u * .055) {
        d.dead = true; env.sfx.good();
        if (d.kind === 'S') this.spread = 9; else if (d.kind === 'E') this.energy = 1; else this.lives = Math.min(5, this.lives + 1);
      }
    }
    for (const key of ['foes', 'shots', 'drops']) this[key] = this[key].filter(q => !q.dead);
    env.fx.add({ x: ship.x + rand(-5, 5), y: ship.y + u * .03, vx: rand(-20, 20), vy: 260, life: .3, r: rand(3, 7), color: C.sun });
    env.hud({ Score: this.score, Lives: this.lives, Wave: this.wave });
    if (this.lives <= 0) env.finish({ title: 'Ship destroyed', score: this.score, note: `You reached wave ${this.wave}.` });
  }
  kill(f) {
    if (f.dead) return;
    f.dead = true; this.score += f.pts;
    this.env.fx.burst(f.x, f.y, 28, { speed: 420, color: f.color, drag: 1.5 }); this.env.sfx.pop();
    if (Math.random() < .09) this.drops.push({ x: f.x, y: f.y, kind: pick(['S', 'S', 'E', '+']) });
  }
  hurt() {
    if (this.ship.safe > 0 || this.lives <= 0) return;
    this.lives--; this.ship.safe = 1.8;
    this.env.fx.burst(this.ship.x, this.ship.y, 60, { speed: 700, color: C.coral }); this.env.sfx.boom();
  }
  draw(g) {
    const { env, ship, u } = this, { w, h } = env;
    for (const s of this.stars) { g.globalAlpha = s.z; disc(g, s.x * w, s.y * h, s.z * 1.8, C.chalk); } g.globalAlpha = 1;
    env.fx.draw(g);
    for (const f of this.foes) {
      g.save(); g.translate(f.x, f.y); g.fillStyle = f.hit ? '#ffffff' : f.color; g.beginPath();
      if (f.kind === 'scout') { g.moveTo(0, f.r); g.lineTo(f.r, -f.r * .8); g.lineTo(0, -f.r * .3); g.lineTo(-f.r, -f.r * .8); }
      else if (f.kind === 'weaver') { g.moveTo(0, f.r); g.lineTo(f.r * 1.2, 0); g.lineTo(0, -f.r); g.lineTo(-f.r * 1.2, 0); }
      else for (let i = 0; i < 6; i++) g.lineTo(Math.cos(i / 6 * TAU) * f.r, Math.sin(i / 6 * TAU) * f.r);
      g.closePath(); g.fill(); disc(g, 0, 0, f.r * .3, C.ink); g.restore();
    }
    for (const s of this.shots) {
      const c = s.mine ? C.sun : C.coral;
      g.strokeStyle = c; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * .016, s.y - s.vy * .016); g.stroke();
    }
    for (const d of this.drops) { disc(g, d.x, d.y, 23, C.chalk); disc(g, d.x, d.y, 18, C.sea); text(g, d.kind, d.x, d.y + 1, 22, C.ink); }
    if (this.lives > 0 && (ship.safe === 0 || Math.sin(this.time * 30) > -.2)) {
      g.save(); g.translate(ship.x, ship.y); g.rotate(ship.tilt * Math.PI / 180 * .55); g.scale(u * .04, u * .04);
      g.fillStyle = C.chalk; g.beginPath(); g.moveTo(0, -1.1); g.lineTo(.35, .1); g.lineTo(1, .75); g.lineTo(.3, .6); g.lineTo(0, .85); g.lineTo(-.3, .6); g.lineTo(-1, .75); g.lineTo(-.35, .1); g.fill();
      disc(g, 0, -.15, .2, C.sky); g.restore();
    }
    if (this.shield) { glow(g, ship.x, ship.y, u * .1, C.sky, .5); g.strokeStyle = C.sky; g.lineWidth = 4; g.beginPath(); g.arc(ship.x, ship.y, u * .062, 0, TAU); g.stroke(); }
    g.fillStyle = C.line; g.fillRect(ship.x - 34, ship.y + u * .06, 68, 6); g.fillStyle = this.empty ? C.coral : C.sky; g.fillRect(ship.x - 34, ship.y + u * .06, 68 * this.energy, 6);
    if (this.banner) { g.globalAlpha = Math.min(1, this.banner); text(g, `Wave ${this.wave}`, w / 2, h * .36, 76); }
  }
}
export default { id: 'space', title: 'Space Shooter', blurb: 'Fly with your hand. Make a fist for the shield.', bg: '#1d1712', fg: '#ffffff', dim: 0.72,
  how: ['The ship follows your palm. Tilt your hand to aim the shots.', 'It fires by itself while your hand is open.', 'Make a fist for a shield that bounces shots back. It runs out, so save it.', 'Pickups: S for triple shot, E for shield energy, + for a life.'], create: env => new Space(env) };
