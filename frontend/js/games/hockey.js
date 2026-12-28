import { C, TAU, clamp, disc, text } from '../fx.js';

const GOALS = 7;
class Hockey {
  constructor(env) {
    this.env = env; this.score = [0, 0]; this.trail = []; this.flash = 0;
    this.layout();
    this.m = [this.mallet(.2), this.mallet(.8)];
    this.serve(Math.random() < .5 ? 0 : 1);
  }
  layout() {
    const { w, h } = this.env, top = 104, bottom = h - 64;
    this.x0 = w * .06; this.x1 = w * .94; this.y0 = top; this.y1 = bottom;
    this.r = Math.min(w, bottom - top) * .042; this.R = this.r * 1.75;
    this.gy0 = top + (bottom - top) * .3; this.gy1 = top + (bottom - top) * .7;
  }
  mallet(t) { const x = this.x0 + (this.x1 - this.x0) * t, y = (this.y0 + this.y1) / 2; return { x, y, vx: 0, vy: 0 }; }
  serve(side) { this.puck = { x: this.x0 + (this.x1 - this.x0) * (side ? .62 : .38), y: (this.y0 + this.y1) / 2, vx: 0, vy: 0 }; this.trail = []; this.stuck = 0; }
  resize() { this.layout(); this.m = [this.mallet(.2), this.mallet(.8)]; this.serve(1); }

  move(m, tx, ty, side, max, dt) {
    const mid = (this.x0 + this.x1) / 2, R = this.R;
    tx = clamp(tx, side ? mid + R : this.x0 + R, side ? this.x1 - R : mid - R); ty = clamp(ty, this.y0 + R, this.y1 - R);
    const d = Math.hypot(tx - m.x, ty - m.y), k = Math.min(1, max * dt / Math.max(d, 1e-6));
    m.sx = (tx - m.x) * k; m.sy = (ty - m.y) * k; m.vx = m.sx / dt; m.vy = m.sy / dt;
  }

  update(dt) {
    if (dt <= 0) return;
    const { env } = this, width = this.x1 - this.x0, mid = (this.x0 + this.x1) / 2, p = this.puck, mine = this.m[1], other = this.m[0];
    const right = env.hands.filter(h => h.palm.x >= mid).sort((a, b) => b.palm.x - a.palm.x)[0];
    const left = env.hands.filter(h => h.palm.x < mid).sort((a, b) => a.palm.x - b.palm.x)[0];
    const me = right || (left && env.hands.length === 1 && !this.duo ? left : null);
    if (left && right) this.duo = 3; else this.duo = Math.max(0, (this.duo || 0) - dt);
    this.move(mine, me ? me.palm.x : mine.x, me ? me.palm.y : mine.y, 1, width * 5, dt);
    if (this.duo && left) this.move(other, left.palm.x, left.palm.y, 0, width * 5, dt);
    else {
      const chase = p.x < mid && p.vx < width * .5, behind = p.x < other.x;
      const y = chase ? p.y : (this.y0 + this.y1) / 2 + (p.y - (this.y0 + this.y1) / 2) * .55;
      this.move(other, chase ? (behind ? this.x0 + this.R : p.x) : this.x0 + width * .12, y, 0, width * (.42 + .05 * this.score[1]), dt);
    }
    const steps = 6, s = dt / steps, top = width * 1.7;
    for (let i = 0; i < steps; i++) {
      for (const m of this.m) { m.x += m.sx / steps; m.y += m.sy / steps; }
      p.x += p.vx * s; p.y += p.vy * s;
      if (p.y < this.y0 + this.r || p.y > this.y1 - this.r) { p.vy *= -.92; p.y = clamp(p.y, this.y0 + this.r, this.y1 - this.r); this.knock(p.x, p.y); }
      const open = p.y > this.gy0 + this.r * .4 && p.y < this.gy1 - this.r * .4;
      if (!open && (p.x < this.x0 + this.r || p.x > this.x1 - this.r)) { p.vx *= -.92; p.x = clamp(p.x, this.x0 + this.r, this.x1 - this.r); this.knock(p.x, p.y); }
      if (p.x < this.x0 - this.r) return this.goal(1);
      if (p.x > this.x1 + this.r) return this.goal(0);
      for (const m of this.m) {
        let dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy);
        const min = this.r + this.R;
        if (d >= min) continue;
        if (d < 1e-3) { dx = 1; dy = 0; d = 1; }
        const nx = dx / d, ny = dy / d;
        p.x = m.x + nx * min; p.y = m.y + ny * min;
        const v = (p.vx - m.vx) * nx + (p.vy - m.vy) * ny;
        if (v < 0) { p.vx -= 1.85 * v * nx; p.vy -= 1.85 * v * ny; this.knock(p.x, p.y, -v > width * .3); }
      }
      const v = Math.hypot(p.vx, p.vy);
      if (v > top) { p.vx *= top / v; p.vy *= top / v; }
    }
    p.vx *= Math.exp(-.28 * dt); p.vy *= Math.exp(-.28 * dt);
    // A puck resting where nobody can reach it gets a new serve.
    this.stuck = Math.hypot(p.vx, p.vy) < 25 ? this.stuck + dt : 0;
    if (this.stuck > 5) this.serve(p.x > mid ? 0 : 1);
    this.trail.push({ x: p.x, y: p.y }); if (this.trail.length > 14) this.trail.shift();
    this.flash = Math.max(0, this.flash - dt);
    env.hud({ [this.duo ? 'Left' : 'Computer']: this.score[0], [this.duo ? 'Right' : 'You']: this.score[1] });
    env.hint(this.duo ? 'Two players: each hand controls its own half' : 'Your palm moves the right mallet. A second hand on the left makes it two players.');
  }
  knock(x, y, big) { this.env.fx.burst(x, y, big ? 18 : 6, { speed: big ? 420 : 200, color: C.sky }); if (performance.now() - (this.last || 0) > 50) { this.env.sfx.hit(); this.last = performance.now(); } }
  goal(who) {
    this.score[who]++; this.flash = 1.1; this.scorer = who;
    this.env.fx.burst(this.puck.x, this.puck.y, 80, { speed: 800, color: who ? C.sun : C.coral, drag: 1.5 });
    who || this.duo ? this.env.sfx.good() : this.env.sfx.bad();
    if (this.score[who] >= GOALS) {
      this.env.hud({ [this.duo ? 'Left' : 'Computer']: this.score[0], [this.duo ? 'Right' : 'You']: this.score[1] });
      this.env.finish({ title: this.duo ? `${who ? 'Right' : 'Left'} side wins` : who ? 'You win' : 'The computer wins', note: `Final score ${this.score[0]} to ${this.score[1]}` });
    }
    this.serve(who ? 0 : 1);
  }
  draw(g) {
    const { x0, x1, y0, y1, gy0, gy1 } = this, mid = (x0 + x1) / 2, my = (y0 + y1) / 2;
    g.fillStyle = '#1d3f73d0'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.strokeStyle = '#ffffff66'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(mid, y0); g.lineTo(mid, y1); g.moveTo(mid + this.R * 2.4, my); g.arc(mid, my, this.R * 2.4, 0, TAU); g.stroke();
    g.strokeStyle = C.chalk; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath();
    for (const [x, d] of [[x0, 1], [x1, -1]]) { g.moveTo(x, gy0); g.lineTo(x, y0); g.lineTo(x + d * (mid - x0), y0); g.moveTo(x, gy1); g.lineTo(x, y1); g.lineTo(x + d * (mid - x0), y1); }
    g.stroke();
    g.lineWidth = 10; g.strokeStyle = C.coral; g.beginPath(); g.moveTo(x0 - 8, gy0); g.lineTo(x0 - 8, gy1); g.stroke();
    g.strokeStyle = C.sun; g.beginPath(); g.moveTo(x1 + 8, gy0); g.lineTo(x1 + 8, gy1); g.stroke();
    this.trail.forEach((t, i) => { g.globalAlpha = i / this.trail.length * .35; disc(g, t.x, t.y, this.r * i / this.trail.length, C.chalk); }); g.globalAlpha = 1;
    disc(g, this.puck.x, this.puck.y, this.r, C.chalk); disc(g, this.puck.x, this.puck.y, this.r * .6, C.ink);
    this.m.forEach((m, i) => { const c = i ? C.sun : C.coral; disc(g, m.x + 5, m.y + 6, this.R, C.ink); disc(g, m.x, m.y, this.R, c); disc(g, m.x, m.y, this.R * .72, C.ink); disc(g, m.x, m.y, this.R * .42, c); });
    this.env.fx.draw(g);
    if (this.flash) { g.globalAlpha = Math.min(1, this.flash * 2); text(g, 'GOAL', mid, my, Math.min(180, (x1 - x0) * .16), this.scorer ? C.sun : C.coral); }
  }
}
export default { id: 'hockey', title: 'Air Hockey', blurb: 'Your palm is the mallet. One or two players.', bg: '#94c9ec', fg: '#1d1712', dim: 0.35,
  how: ['Move your palm on the right half to steer the yellow mallet.', 'First to 7 goals wins.', 'For two players, keep a second hand on the left half.'], create: env => new Hockey(env) };
