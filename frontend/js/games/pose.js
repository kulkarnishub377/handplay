import { C, text, clamp, pick, disc } from '../fx.js';
import { figure } from '../labels.js';

// Arm angles in degrees: 0 is straight down, 90 is out to the side, 180 is up. [right upper, right fore, left upper, left fore] as seen on screen.
const POSES = [['Aeroplane', 90, 90, 90, 90], ['Goalposts', 90, 180, 90, 180], ['Big Y', 140, 145, 140, 145], ['Hands on head', 105, 228, 105, 228], ['Scarecrow', 88, 5, 88, 5],
  ['Traffic stop', 90, 180, 90, 90], ['Archer', 90, 90, 90, 262], ['Robot', 90, 180, 88, 5], ['Lightning', 140, 145, 60, 50], ['Waving', 100, 170, 60, 50], ['Dab', 125, 130, 110, 255]];
const SECONDS = 60, NEAR = 24, BONES = [[11, 13], [13, 15], [12, 14], [14, 16]];
const wrap = d => ((d + 540) % 360) - 180;
class Pose {
  constructor(env) { this.env = env; this.left = SECONDS; this.score = 0; this.done = 0; this.hold = 0; this.age = 0; this.off = [99, 99, 99, 99]; this.target = POSES[0]; }
  update(dt) {
    const { env } = this, p = env.pose;
    this.left -= dt; this.age += dt; this.pts = p.length ? p.map(([x, y, v]) => ({ ...env.at([x, y]), v })) : null;
    this.hidden = !this.pts || [11, 12, 13, 14].some(i => this.pts[i].v < .4) || [15, 16].some(i => this.pts[i].v < .3);
    if (this.pts && !this.hidden) this.off = BONES.map(([a, b], i) => { const s = i < 2 ? 1 : -1, d = Math.atan2(s * (this.pts[b].x - this.pts[a].x), this.pts[b].y - this.pts[a].y) * 180 / Math.PI; return Math.abs(wrap(d - this.target[i + 1])); });
    else this.off = [99, 99, 99, 99];
    this.hold = this.off.every(o => o < NEAR) ? this.hold + dt : Math.max(0, this.hold - dt * 2);
    if (this.hold > .5) {
      this.done++; this.score += 100 + Math.round(Math.max(0, 6 - this.age) * 20); env.sfx.good(); env.fx.burst(env.w / 2, env.h * .35, 90, { speed: 900, color: C.sun, g: 500 });
      const old = this.target; do this.target = pick(POSES); while (this.target === old); this.hold = 0; this.age = 0;
    }
    env.hud({ Score: this.score, Poses: this.done, Time: Math.ceil(Math.max(0, this.left)) });
    env.hint(this.hidden ? 'Move back until both elbows and hands are in the picture' : '');
    if (this.left <= 0) env.finish({ title: 'Time is up', score: this.score, note: `Poses matched: ${this.done}` });
  }
  draw(g) {
    const { w, h } = this.env, p = this.pts, s = clamp(Math.min(w * .2, h * .36), 130, 300);
    if (p && !this.hidden) BONES.forEach(([a, b], i) => { for (const [c, k] of [[C.ink, 26], [this.off[i] < NEAR ? C.sea : C.coral, 15]]) { g.strokeStyle = c; g.lineWidth = k; g.lineCap = 'round'; g.beginPath(); g.moveTo(p[a].x, p[a].y); g.lineTo(p[b].x, p[b].y); g.stroke(); } disc(g, p[b].x, p[b].y, 11, C.chalk); });
    const x = 0, y = h - s * 1.42 - 46; g.fillStyle = C.sun; g.fillRect(x, y, s * 1.5, s * 1.42); g.fillStyle = C.ink; g.fillRect(x, y + s * 1.42 - 14, s * 1.5 * clamp(this.hold / .5, 0, 1), 14);
    g.save(); g.beginPath(); g.rect(x, y, s * 1.5, s * 1.42); g.clip(); figure(g, x + s * .75, y + s * .86, s * .31, this.target.slice(1)); g.restore(); text(g, this.target[0], x + 16, y + 26, 25, C.ink, 'left');
    this.env.fx.draw(g);
  }
}
export default { id: 'pose', title: 'Strike a Pose', blurb: 'Copy the figure with both arms, fast.', bg: '#b9a5e2', fg: '#1d1712', dim: .15, needs: ['pose'], watch: 'pose',
  how: ['Sit or stand back so your elbows and hands are in the picture.', 'Copy the figure in the yellow box with both arms.', 'Green arms match. Hold still for half a second. Faster poses score more.'], create: env => new Pose(env) };
