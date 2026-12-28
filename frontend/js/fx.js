// Shared drawing helpers and particles.
import { BONES, TIPS } from './hands.js';

export const C = { ink: '#1d1712', line: '#6b5f54', chalk: '#ffffff', soft: '#e0d8cf', sun: '#ffc526', coral: '#ff5a36', sea: '#3fc98a', sky: '#8fc8ff', rose: '#ffabc0' };
export const DISPLAY = 'Dela, "Arial Black", sans-serif';
export const TAU = Math.PI * 2;
export const FONT = 'Zen, "Segoe UI", sans-serif';
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = list => list[Math.floor(Math.random() * list.length)];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function text(g, str, x, y, size, color = C.chalk, align = 'center', weight = 700) {
  g.font = size >= 24 ? `400 ${size}px ${DISPLAY}` : `${weight} ${size}px ${FONT}`;
  g.textAlign = align; g.textBaseline = 'middle';
  if (size >= 24 && color !== C.ink) { g.strokeStyle = C.ink; g.lineJoin = 'round'; g.lineWidth = size * .16; g.strokeText(str, x, y); }
  g.fillStyle = color;
  g.fillText(str, x, y);
}

export function disc(g, x, y, r, color) {
  g.fillStyle = color; g.beginPath(); g.arc(x, y, Math.max(r, 0), 0, TAU); g.fill();
}

export function glow(g, x, y, r, color, alpha = 1) {
  if (r <= 0) return;
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color); grad.addColorStop(1, color + '00');
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha;
  g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
}

export function drawHand(g, pts, { color = C.sun, width = 4, alpha = 1, joints = true } = {}) {
  g.save();
  g.globalAlpha = alpha; g.lineCap = g.lineJoin = 'round';
  const path = new Path2D();
  for (const [a, b] of BONES) { path.moveTo(pts[a].x, pts[a].y); path.lineTo(pts[b].x, pts[b].y); }
  g.strokeStyle = C.ink; g.lineWidth = width * 2.6; g.stroke(path);
  g.strokeStyle = color; g.lineWidth = width; g.stroke(path);
  if (joints) pts.forEach((p, i) => disc(g, p.x, p.y, TIPS.includes(i) ? width * 1.7 : width * .95, C.chalk));
  g.restore();
}

export function bolt(g, a, b, color, width = 3, wild = .16) {
  const len = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(3, Math.round(len / 22));
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(a.x, a.y);
  for (let i = 1; i < n; i++) {
    const t = i / n, off = rand(-1, 1) * len * wild * Math.sin(t * Math.PI);
    g.lineTo(a.x + (b.x - a.x) * t - (b.y - a.y) / len * off, a.y + (b.y - a.y) * t + (b.x - a.x) / len * off);
  }
  g.lineTo(b.x, b.y);
  g.strokeStyle = color; g.globalAlpha = .35; g.lineWidth = width * 4; g.stroke();
  g.strokeStyle = '#ffffff'; g.globalAlpha = 1; g.lineWidth = width; g.stroke();
  g.restore();
}

export class Particles {
  constructor(max = 900) { this.items = []; this.max = max; }
  add(p) {
    if (this.items.length >= this.max) return;
    this.items.push({ vx: 0, vy: 0, g: 0, drag: 0, r: 4, life: 1, age: 0, color: C.sun, spin: 0, a: 0, kind: 'dot', ...p });
  }
  burst(x, y, n, opts = {}) {
    const { speed = 300, ...rest } = opts;
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), v = rand(.15, 1) * speed;
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(.35, .9), r: rand(2, 6), ...rest });
    }
  }
  update(dt) {
    for (const p of this.items) {
      p.age += dt; p.vy += p.g * dt;
      const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.spin * dt;
    }
    this.items = this.items.filter(p => p.age < p.life);
  }
  draw(g) {
    g.save();
    for (const p of this.items) {
      const t = 1 - p.age / p.life;
      g.globalAlpha = Math.min(1, t * 1.6);
      if (p.kind === 'petal') {
        g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.scale(1, .55 + .4 * Math.sin(p.a * 2));
        g.fillStyle = p.color; g.beginPath(); g.moveTo(0, -p.r);
        g.quadraticCurveTo(p.r, 0, 0, p.r); g.quadraticCurveTo(-p.r, 0, 0, -p.r); g.fill(); g.restore();
      } else if (p.kind === 'streak') {
        g.strokeStyle = p.color; g.lineWidth = p.r; g.lineCap = 'round';
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * .04, p.y - p.vy * .04); g.stroke();
      } else disc(g, p.x, p.y, p.r * t, p.color);
    }
    g.restore();
  }
}
