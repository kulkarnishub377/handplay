import { C, clamp, text } from '../fx.js';
import { T, TAU, rand, hdr, own, halo, additive, shader, Sparks, Bolts, got } from '../gl/kit.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const GOALS = 7, YOU = '#ffb21e', FOE = '#ff3d1f', V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
// Drawn once: the printed ice with its lines and hundreds of air holes.
function surface(aspect) {
  const c = document.createElement('canvas'), h = 1024, w = Math.round(h * aspect), g = c.getContext('2d'); c.width = w; c.height = h; const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, '#13233f'); q.addColorStop(.5, '#0d1a30'); q.addColorStop(1, '#13233f'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#e9f3ff'; g.lineWidth = 7; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, h * .17, 0, TAU); g.stroke(); g.fillStyle = '#e9f3ff'; g.beginPath(); g.arc(w / 2, h / 2, 13, 0, TAU); g.fill();
  for (const [x, col, a] of [[0, FOE, -TAU / 4], [w, YOU, TAU / 4]]) { g.fillStyle = col + '30'; g.strokeStyle = col; g.lineWidth = 8; g.beginPath(); g.arc(x, h / 2, h * .25, a, a + Math.PI); g.fill(); g.stroke(); }
  const holes = document.createElement('canvas'); holes.width = w; holes.height = h; const b = holes.getContext('2d'); b.fillStyle = '#808080'; b.fillRect(0, 0, w, h); for (let x = 22; x < w; x += 38) for (let y = 18; y < h; y += 38) { g.fillStyle = '#05080f'; g.beginPath(); g.arc(x, y, 3.4, 0, TAU); g.fill(); b.fillStyle = '#000'; b.beginPath(); b.arc(x, y, 4, 0, TAU); b.fill(); }
  const map = new T.CanvasTexture(c), bump = new T.CanvasTexture(holes); map.colorSpace = T.SRGBColorSpace; map.anisotropy = bump.anisotropy = 8; return { map, bump };
}
class Hockey {
  constructor(env) { Object.assign(this, { env, score: [0, 0], trail: [], flash: 0, t: 0, dim: 1 }); this.build(); this.m = [this.mallet(.2), this.mallet(.8)]; this.serve(Math.random() < .5 ? 0 : 1); }
  // The game is played flat in table units; the table lies tilted in the 3D scene.
  build() {
    const { scene: s, stage } = this.env, wide = stage.wide; this.X = Math.min(8.4, wide * .47); this.Y = 3.75; this.x0 = -this.X; this.x1 = this.X; this.y0 = -this.Y; this.y1 = this.Y; this.r = .33; this.R = .62; this.gy0 = -1.35; this.gy1 = 1.35;
    stage.follow = false; stage.key.intensity = 2.4; stage.key.position.set(-3, 5, 14); s.environment = got('light/night.hdr'); s.environmentIntensity = 1.1; stage.u.vignette.value = .8; stage.u.bloomK.value = .6;
    const t = this.table = new T.Group(); t.rotation.x = -.5; t.position.set(0, .15, -.6); s.add(t); const { map, bump } = surface(this.X / this.Y);
    const top = own(new T.Mesh(new T.PlaneGeometry(this.X * 2, this.Y * 2), new T.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 1, roughness: .2, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: .9 }))); top.receiveShadow = true; t.add(top);
    const metal = new T.MeshPhysicalMaterial({ color: '#c9ced6', metalness: 1, roughness: .24, clearcoat: .4 }), dark = new T.MeshPhysicalMaterial({ color: '#15110e', roughness: .3, clearcoat: 1 }), bar = (w, h, x, y, m = metal, z = .16, d = .5) => { const q = own(new T.Mesh(new RoundedBoxGeometry(w, h, d, 4, .1), m)); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; t.add(q); return q; }, side = this.Y - this.gy1;
    for (const y of [-1, 1]) { bar(this.X * 2 + 1.1, .42, 0, y * (this.Y + .21)); bar(this.X * 2 + 1.5, .5, 0, y * (this.Y + .62), dark, -.1, .9); for (const x of [-1, 1]) bar(.42, side + .1, x * (this.X + .21), y * (this.gy1 + side / 2)); }
    this.strips = [FOE, YOU].map((c, i) => { const m = own(new T.Mesh(new RoundedBoxGeometry(.12, this.gy1 * 2, .3, 3, .05), new T.MeshBasicMaterial({ color: hdr(c, 3) }))); m.position.set((i ? 1 : -1) * (this.X + .62), 0, -.05); t.add(m); const l = new T.PointLight(c, 9, 7, 1.6); l.position.set((i ? 1 : -1) * (this.X - .2), 0, .8); t.add(l); return { m, l, c }; });
    const puck = own(new T.Mesh(new T.LatheGeometry([[0, .13], [.2, .13], [.23, .11], [.3, .11], [.33, .08], [.33, -.02], [.3, -.05], [0, -.05]].map(([x, y]) => new T.Vector2(x, y)), 48), new T.MeshPhysicalMaterial({ color: '#f4f1ea', roughness: .16, clearcoat: 1, side: T.DoubleSide }))); puck.rotation.x = Math.PI / 2; puck.castShadow = true; const ring = own(new T.Mesh(new T.TorusGeometry(.265, .022, 10, 48), new T.MeshBasicMaterial({ color: hdr('#4fc3ff', 4) }))); ring.position.y = .12; ring.rotation.x = Math.PI / 2; puck.add(ring); this.puckO = puck; t.add(puck);
    const profile = [[0, .92], [.13, .9], [.2, .82], [.21, .7], [.17, .5], [.17, .3], [.24, .22], [.5, .2], [.58, .16], [.62, .08], [.62, -.02], [.56, -.06], [0, -.06]].map(([x, y]) => new T.Vector2(x, y));
    this.pads = [FOE, YOU].map(c => { const o = new T.Group(), b = own(new T.Mesh(new T.LatheGeometry(profile, 64), new T.MeshPhysicalMaterial({ color: c, roughness: .2, clearcoat: 1, clearcoatRoughness: .05, side: T.DoubleSide }))); b.rotation.x = Math.PI / 2; b.castShadow = b.receiveShadow = true; const f = own(new T.Mesh(new T.TorusGeometry(.6, .035, 10, 64), new T.MeshStandardMaterial({ color: '#1a1512', roughness: .7 }))); f.position.z = .02; o.add(b, f); t.add(o); return o; });
    this.sparks = new Sparks(t, 700); this.wake = halo('#4fc3ff', 1.4, .9); t.add(this.wake);
  }
  mallet(k) { return { x: this.x0 + (this.x1 - this.x0) * k, y: 0, vx: 0, vy: 0, sx: 0, sy: 0 }; }
  serve(side) { this.puck = { x: this.x0 + (this.x1 - this.x0) * (side ? .62 : .38), y: 0, vx: 0, vy: 0 }; this.trail = []; this.stuck = 0; this.drop = 1; }
  // where on the table a hand points: a ray from the eye through the palm
  aim(p) { const { stage } = this.env, a = stage.at(p.x, p.y), o = stage.camera.position, d = a.sub(o).normalize(), n = V(0, 0, 1).applyQuaternion(this.table.quaternion), t = this.table.position.clone().sub(o).dot(n) / d.dot(n); return this.table.worldToLocal(o.clone().addScaledVector(d, t)); }
  move(m, tx, ty, side, max, dt) {
    const R = this.R; tx = clamp(tx, side ? R : this.x0 + R, side ? this.x1 - R : -R); ty = clamp(ty, this.y0 + R, this.y1 - R); const d = Math.hypot(tx - m.x, ty - m.y), k = Math.min(1, max * dt / Math.max(d, 1e-6)); m.sx = (tx - m.x) * k; m.sy = (ty - m.y) * k; m.vx = m.sx / dt; m.vy = m.sy / dt;
  }
  update(dt) {
    if (dt <= 0) return; const { env } = this, width = this.x1 - this.x0, p = this.puck, mine = this.m[1], other = this.m[0], hands = env.hands.map(h => ({ h, at: this.aim(h.palm) }));
    const right = hands.filter(h => h.at.x >= 0).sort((a, b) => b.at.x - a.at.x)[0], left = hands.filter(h => h.at.x < 0).sort((a, b) => a.at.x - b.at.x)[0], me = right || (left && hands.length === 1 && !this.duo ? left : null);
    if (left && right) this.duo = 3; else this.duo = Math.max(0, (this.duo || 0) - dt); this.move(mine, me ? me.at.x : mine.x, me ? me.at.y : mine.y, 1, width * 5, dt);
    if (this.duo && left) this.move(other, left.at.x, left.at.y, 0, width * 5, dt);
    else { const chase = p.x < 0 && p.vx < width * .5, behind = p.x < other.x; this.move(other, chase ? (behind ? this.x0 + this.R : p.x) : this.x0 + width * .12, chase ? p.y : p.y * .55, 0, width * (.42 + .05 * this.score[1]), dt); }
    const steps = 6, s = dt / steps, top = width * 1.7; this.drop = Math.max(0, this.drop - dt * 2.4);
    for (let i = 0; i < steps; i++) {
      for (const m of this.m) { m.x += m.sx / steps; m.y += m.sy / steps; } p.x += p.vx * s; p.y += p.vy * s;
      if (p.y < this.y0 + this.r || p.y > this.y1 - this.r) { p.vy *= -.92; p.y = clamp(p.y, this.y0 + this.r, this.y1 - this.r); this.knock(p); }
      const open = p.y > this.gy0 + this.r * .4 && p.y < this.gy1 - this.r * .4; if (!open && (p.x < this.x0 + this.r || p.x > this.x1 - this.r)) { p.vx *= -.92; p.x = clamp(p.x, this.x0 + this.r, this.x1 - this.r); this.knock(p); }
      if (p.x < this.x0 - this.r) return this.goal(1); if (p.x > this.x1 + this.r) return this.goal(0);
      for (const m of this.m) { let dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy); const min = this.r + this.R; if (d >= min) continue; if (d < 1e-3) { dx = 1; dy = 0; d = 1; } const nx = dx / d, ny = dy / d; p.x = m.x + nx * min; p.y = m.y + ny * min; const v = (p.vx - m.vx) * nx + (p.vy - m.vy) * ny; if (v < 0) { p.vx -= 1.85 * v * nx; p.vy -= 1.85 * v * ny; this.knock(p, -v > width * .3); } }
      const v = Math.hypot(p.vx, p.vy); if (v > top) { p.vx *= top / v; p.vy *= top / v; }
    }
    p.vx *= Math.exp(-.28 * dt); p.vy *= Math.exp(-.28 * dt); this.stuck = Math.hypot(p.vx, p.vy) < .25 ? this.stuck + dt : 0; if (this.stuck > 5) this.serve(p.x > 0 ? 0 : 1); this.flash = Math.max(0, this.flash - dt);
    env.hud({ [this.duo ? 'Left' : 'Computer']: this.score[0], [this.duo ? 'Right' : 'You']: this.score[1] }); env.hint(this.duo ? 'Two players: each hand controls its own half' : 'Your palm moves the right mallet. A second hand on the left makes it two players.');
  }
  animate(dt) {
    this.t += dt; const p = this.puck, v = Math.hypot(p.vx, p.vy); this.puckO.position.set(p.x, p.y, .08 + this.drop ** 2 * 3); this.puckO.rotation.y += dt * v * .6; this.wake.position.set(p.x, p.y, .1); this.wake.scale.setScalar(1.3 + Math.min(2, v * .06)); if (v > 7) for (let i = 0; i < 2; i++) this.sparks.add({ x: p.x + rand(-.15, .15), y: p.y + rand(-.15, .15), z: .1, vx: -p.vx * .1, vy: -p.vy * .1, size: rand(.04, .12), life: .3, color: hdr('#4fc3ff', 3) });
    this.m.forEach((m, i) => { const o = this.pads[i]; o.position.set(m.x, m.y, .03); o.rotation.set(clamp(-m.vy * .008, -.16, .16), clamp(m.vx * .008, -.16, .16), 0); }); this.strips.forEach((q, i) => { const on = this.flash && this.scorer !== i ? .5 + .5 * Math.sin(this.t * 40) : 0; q.l.intensity = 9 + 70 * on; q.m.material.color.copy(hdr(q.c, 3 + 9 * on)); }); this.sparks.update(dt);
  }
  knock(p, big) { this.sparks.burst(V(p.x, p.y, .15), big ? 34 : 10, { speed: big ? 9 : 4, color: hdr('#8fdcff', 6), life: big ? .6 : .3, drag: 2 }); if (big) this.env.stage.shake(.3); if (performance.now() - (this.last || 0) > 50) { this.env.sfx.puck(big); this.last = performance.now(); } }
  goal(who) {
    const { env } = this; this.score[who]++; this.flash = 1.2; this.scorer = who; const at = V(this.puck.x, this.puck.y, .2); this.sparks.burst(at, 220, { speed: 14, color: hdr(who ? YOU : FOE, 7), drag: 1.6 }); const q = env.stage.toScreen(this.table.localToWorld(at)); env.stage.wave(q.x, q.y, .8, .8); env.stage.shake(.7); who || this.duo ? env.sfx.good() : env.sfx.bad();
    if (this.score[who] >= GOALS) { env.hud({ [this.duo ? 'Left' : 'Computer']: this.score[0], [this.duo ? 'Right' : 'You']: this.score[1] }); env.finish({ title: this.duo ? `${who ? 'Right' : 'Left'} side wins` : who ? 'You win' : 'The computer wins', note: `Final score ${this.score[0]} to ${this.score[1]}` }); }
    this.serve(who ? 0 : 1);
  }
  draw(g) { this.env.mirror(g); if (this.flash) { const { w, h } = this.env, k = Math.min(1, (1.2 - this.flash) * 7); g.globalAlpha = Math.min(1, this.flash * 2); g.translate(w / 2, h * .42); g.scale(1.6 - .6 * k, 1.6 - .6 * k); text(g, 'GOAL', 0, 0, Math.min(180, w * .14), this.scorer ? YOU : FOE); } }
}
export default { id: 'hockey', title: 'Air Hockey', blurb: 'Your palm is the mallet. One or two players.', bg: '#94c9ec', fg: '#1d1712', dim: 1, assets: ['light/night.hdr'],
  timed: true, create: env => new Hockey(env) };
