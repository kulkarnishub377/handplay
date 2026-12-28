import { C, TAU, FONT, text, drawHand, disc, clamp, rand } from '../fx.js';

const NAMES = ['thumb', 'index', 'middle', 'ring', 'pinky'];
const CHAIN = { thumb: [0, 1, 2, 3, 4], index: [0, 5, 6, 7, 8], middle: [0, 9, 10, 11, 12], ring: [0, 13, 14, 15, 16], pinky: [0, 17, 18, 19, 20] };
const LABEL = { none: 'no gesture', thumbs_up: 'thumbs up', thumbs_down: 'thumbs down', peace: 'two fingers', gun: 'thumb and index', call: 'call me', ok: 'OK' };
const SECONDS = 45, NEAR = 5;
class Lab {
  constructor(env) { this.env = env; this.tools(); env.hint('Hold up one or two hands. 180° means a joint is straight.'); }
  tools() { this.env.tools([{ label: this.run ? 'Stop challenge' : 'Tilt challenge', action: () => { this.run = this.run ? null : { left: SECONDS, hits: 0, hold: 0, target: 25 }; this.env.hud({}); this.tools(); this.env.hint(this.run ? 'Tilt your hand until the needle meets the yellow mark, and hold it' : 'Hold up one or two hands. 180° means a joint is straight.'); } }]); }
  update(dt) {
    const r = this.run; if (!r) return;
    const hand = this.env.hands[0];
    r.left -= dt;
    if (hand && Math.abs(hand.roll - r.target) < NEAR) r.hold += dt; else r.hold = Math.max(0, r.hold - dt * 2);
    if (r.hold > .5) {
      r.hits++; r.hold = 0; this.env.sfx.good(); const old = r.target;
      while (Math.abs(r.target - old) < 18) r.target = Math.round(rand(-55, 55));
      this.env.fx.burst(this.env.w / 2, this.env.h - 150, 40, { color: C.sun, speed: 450 });
    }
    this.env.hud({ Matched: r.hits, Time: Math.ceil(Math.max(0, r.left)) });
    if (r.left <= 0) { this.run = null; this.env.finish({ title: 'Time is up', score: r.hits, note: 'Angles matched in 45 seconds.' }); }
  }
  arc(g, a, b, c, deg, size) {
    if (deg > 165) return;   // nearly straight: an arc there only adds clutter
    const s = Math.atan2(a.y - b.y, a.x - b.x), e = Math.atan2(c.y - b.y, c.x - b.x), d = ((e - s) % TAU + TAU) % TAU, r = clamp(size * .16, 10, 24);
    g.strokeStyle = deg > 150 ? C.sea : deg > 100 ? C.sun : C.coral; g.lineWidth = 4; g.beginPath(); g.arc(b.x, b.y, r, s, e, d > Math.PI); g.stroke();
  }
  panel(g, hand, left) {
    const { h, w } = this.env, pw = Math.min(290, w * .3), x = left ? 16 : w - pw - 16, y = 96, row = clamp((h - 330) / 5, 26, 44);
    g.fillStyle = '#1d1712d9'; g.fillRect(x, y, pw, row * 5 + 150);
    text(g, `${hand.label} hand`, x + 18, y + 28, 24, C.chalk, 'left'); text(g, LABEL[hand.gesture] || hand.gesture, x + pw - 18, y + 28, 18, C.sun, 'right');
    NAMES.forEach((n, i) => {
      const yy = y + 66 + i * row, deg = n === 'thumb' ? hand.angles[n][2] : hand.angles[n][1], bar = pw - 160;
      text(g, n, x + 18, yy, 17, C.chalk, 'left', 400); g.fillStyle = C.line; g.fillRect(x + 82, yy - 4, bar, 8);
      g.fillStyle = hand.fingers[i] ? C.sea : C.coral; g.fillRect(x + 82, yy - 4, bar * clamp((deg - 40) / 140, 0, 1), 8); text(g, `${Math.round(deg)}°`, x + pw - 18, yy, 18, C.chalk, 'right');
    });
    ['roll', 'pitch', 'yaw'].forEach((n, i) => { const cx = x + pw * (i + .5) / 3, yy = y + 66 + row * 5; text(g, n === 'roll' ? 'tilt' : n === 'pitch' ? 'lean' : 'turn', cx, yy + 8, 15, C.soft, 'center', 400); text(g, `${Math.round(hand[n])}°`, cx, yy + 36, 26); });
  }
  dial(g) {
    const { w, h } = this.env, r = clamp(h * .22, 90, 190), cx = w / 2, cy = h - 112, hand = this.env.hands[0], run = this.run;
    const at = (deg, k) => ({ x: cx + Math.sin(deg * Math.PI / 180) * r * k, y: cy - Math.cos(deg * Math.PI / 180) * r * k });
    g.fillStyle = '#1d1712cc'; g.beginPath(); g.arc(cx, cy, r + 14, Math.PI, 0); g.fill();
    g.strokeStyle = C.sun; g.lineWidth = 16; g.beginPath(); g.arc(cx, cy, r * .9, (run.target - NEAR - 90) * Math.PI / 180, (run.target + NEAR - 90) * Math.PI / 180); g.stroke();
    g.lineWidth = 2; g.strokeStyle = C.soft; g.beginPath(); for (let d = -90; d <= 90; d += 10) { const a = at(d, 1), b = at(d, d % 30 ? .95 : .88); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); } g.stroke();
    if (hand) { const a = at(clamp(hand.roll, -90, 90), .84), on = Math.abs(hand.roll - run.target) < NEAR; g.strokeStyle = on ? C.sea : C.chalk; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(a.x, a.y); g.stroke(); }
    disc(g, cx, cy, 14 + 22 * run.hold, C.sea); text(g, `Target ${run.target}°`, cx, cy - r * .42, 26, C.sun);
  }
  draw(g) {
    const hands = this.env.hands;
    for (const hand of hands) {
      drawHand(g, hand.pts, { color: C.chalk, width: 3, alpha: .8 });
      const near = hand.size > 80;
      for (const n of NAMES) {
        const c = CHAIN[n].map(i => hand.pts[i]);
        for (let i = 0; i < 3; i++) this.arc(g, c[i], c[i + 1], c[i + 2], hand.angles[n][i], hand.size);
        if (!near) continue;
        const at = n === 'thumb' ? 3 : 2, deg = `${Math.round(hand.angles[n][n === 'thumb' ? 2 : 1])}°`; g.font = `600 17px ${FONT}`; const tw = g.measureText(deg).width;
        g.fillStyle = '#1d1712d0'; g.fillRect(c[at].x + 14, c[at].y - 12, tw + 10, 24); text(g, deg, c[at].x + 19, c[at].y + 1, 17, C.chalk, 'left');
      }
      const a = hand.pts[0]; g.setLineDash([6, 6]); g.strokeStyle = C.soft; g.lineWidth = 2; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(a.x, a.y - hand.size * 1.5); g.stroke(); g.setLineDash([]);
    }
    const order = [...hands].sort((a, b) => a.palm.x - b.palm.x); order.forEach((hand, i) => this.panel(g, hand, order.length > 1 ? i === 0 : hand.palm.x > this.env.w / 2));
    if (this.run) this.dial(g); this.env.fx.draw(g);
  }
}
export default { id: 'lab', title: 'Angle Lab', blurb: 'See every joint angle live, and test your aim.', bg: '#0b6549', fg: '#ffffff', dim: 0.25, create: env => new Lab(env) };
