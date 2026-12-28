import { C, text } from '../fx.js';
import { T, TAU, rand, pick, clamp, got, model, hdr, own, halo, Sparks, Book, Ribbon, Bits, trailMaterial, dropMaterial } from '../gl/kit.js';

// size = longest side in world units (the screen is 10 tall), r = how much of that counts as the fruit
const KINDS = {
  watermelon: { size: 3, juice: '#e0202c', n: 60 }, pineapple: { size: 3.9, juice: '#f2c02a', r: .26, low: .9, n: 44 }, coconut: { size: 2, juice: '#f1efe8', n: 34 }, orange: { size: 1.75, juice: '#f98a16', n: 40 },
  apple: { size: 1.75, juice: '#f3e6b0', n: 26 }, pomegranate: { size: 1.9, juice: '#a80f22', n: 54 }, kiwi: { size: 1.6, juice: '#86b92f', n: 30 }, lemon: { size: 1.75, juice: '#f4dc4a', n: 34 },
  lime: { size: 1.55, juice: '#a6cc48', n: 30 }, avocado: { size: 1.9, juice: '#b9c95e', n: 16 }, pear: { size: 1.8, juice: '#efe4b4', n: 26 }, peach: { size: 1.6, juice: '#f7a23a', n: 34 }, mango: { size: 2, juice: '#fba81c', n: 36 },
};
const NAMES = Object.keys(KINDS), RING = 72, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Zee = V(0, 0, 1);

// Triangles of a fruit as plain arrays, ready to be cut.
const soup = new Map();
function triangles(name) {
  if (soup.has(name)) return soup.get(name);
  const parts = [];
  got(`fruit/${name}`).traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, n = g.attributes.position.count, data = new Float32Array(n * 8), { position: p, normal: q, uv } = g.attributes;
    for (let i = 0; i < n; i++) data.set([p.getX(i), p.getY(i), p.getZ(i), q.getX(i), q.getY(i), q.getZ(i), uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0], i * 8);
    parts.push({ data, material: o.material });
  });
  soup.set(name, parts);
  return parts;
}
const flesh = new Map();
function fleshMaterial(name) {
  if (!flesh.has(name)) { const map = got(`fruit/in-${name}.webp`); flesh.set(name, new T.MeshPhysicalMaterial({ map, color: '#d2d2d2', envMapIntensity: .6, bumpMap: map, bumpScale: 1.6, roughness: .42, clearcoat: .75, clearcoatRoughness: .22 })); }
  return flesh.get(name);
}
// Cuts the real mesh along a plane through it and closes both halves with a slice of flesh.
export function slice(name, normal, offset) {
  const { x: nx, y: ny, z: nz } = normal, sides = [[], []], rim = [];
  for (const { data, material } of triangles(name)) {
    const out = [[], []], P = [0, 1, 2].map(() => new Float32Array(8)), d = [0, 0, 0];
    for (let i = 0; i < data.length; i += 24) {
      for (let k = 0; k < 3; k++) { const j = i + k * 8; P[k] = data.subarray(j, j + 8); d[k] = data[j] * nx + data[j + 1] * ny + data[j + 2] * nz - offset; }
      const up = d.map(v => v >= 0), count = up[0] + up[1] + up[2];
      if (count === 3 || count === 0) { const o = out[count ? 0 : 1]; for (let k = 0; k < 24; k++) o.push(data[i + k]); continue; }
      const lone = up.findIndex(v => v === (count === 1)), a = P[lone], b = P[(lone + 1) % 3], c = P[(lone + 2) % 3], da = d[lone], cross = (q, dq) => { const t = da / (da - dq), r = new Array(8); for (let k = 0; k < 8; k++) r[k] = a[k] + (q[k] - a[k]) * t; return r; };
      const ab = cross(b, d[(lone + 1) % 3]), ac = cross(c, d[(lone + 2) % 3]), one = out[count === 1 ? 0 : 1], two = out[count === 1 ? 1 : 0];
      one.push(...a, ...ab, ...ac); two.push(...ab, ...b, ...c, ...ab, ...c, ...ac); rim.push(ab, ac);
    }
    out.forEach((list, s) => { if (list.length) sides[s].push([list, material]); });
  }
  if (rim.length < 6) return null;
  // the outline of the cut, as a distance for each direction around its middle
  const u = Math.abs(nz) < .9 ? V(0, 0, 1).cross(normal).normalize() : V(1, 0, 0).cross(normal).normalize(), v = normal.clone().cross(u), mid = V();
  for (const p of rim) mid.add(V(p[0], p[1], p[2])); mid.multiplyScalar(1 / rim.length);
  const far = new Float32Array(RING);
  for (const p of rim) { const w = V(p[0], p[1], p[2]).sub(mid), a = Math.atan2(w.dot(v), w.dot(u)), k = Math.round((a / TAU + 1) * RING) % RING; far[k] = Math.max(far[k], w.length()); }
  for (let k = 0; k < RING; k++) if (!far[k]) { let i = 1, j = 1; while (!far[(k - i + RING) % RING] && i < RING) i++; while (!far[(k + j) % RING] && j < RING) j++; far[k] = (far[(k - i + RING) % RING] * j + far[(k + j) % RING] * i) / (i + j) || .01; }
  const turn = rand(0, TAU), cap = s => {
    const n = s ? normal : normal.clone().negate(), pos = [mid.x, mid.y, mid.z], nor = [n.x, n.y, n.z], uv = [.5, .5], idx = [];
    for (let k = 0; k < RING; k++) { const a = k / RING * TAU, e = u.clone().multiplyScalar(Math.cos(a) * far[k]).addScaledVector(v, Math.sin(a) * far[k]).add(mid); pos.push(e.x, e.y, e.z); nor.push(n.x, n.y, n.z); uv.push(.5 + Math.cos(a + turn) * .497, .5 + Math.sin(a + turn) * .497); const i = k + 1, j = (k + 1) % RING + 1; idx.push(...(s ? [0, i, j] : [0, j, i])); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  };
  return sides.map((parts, s) => {
    const group = new T.Group();
    for (const [list, material] of parts) { const f = new Float32Array(list), ib = new T.InterleavedBuffer(f, 8), g = new T.BufferGeometry(); g.setAttribute('position', new T.InterleavedBufferAttribute(ib, 3, 0)); g.setAttribute('normal', new T.InterleavedBufferAttribute(ib, 3, 3)); g.setAttribute('uv', new T.InterleavedBufferAttribute(ib, 2, 6)); group.add(new T.Mesh(g, material)); }
    group.add(new T.Mesh(cap(s), fleshMaterial(name)));
    group.children.forEach(m => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; }); return group;
  });
}

class Fruit {
  constructor(env) {
    Object.assign(this, { env, items: [], words: [], blades: new Map(), score: 0, lives: 3, time: 0, next: .8, combo: new Map(), bag: [] });
    const s = env.scene; this.sparks = new Sparks(s); this.boom = new Book(s, 'boom', 10); this.mist = new Book(s, 'puff', 24);
    this.juice = new Bits(s, new T.IcosahedronGeometry(1, 2), dropMaterial(), 420); this.fuse = new T.PointLight(0xffa040, 0, 9, 1.6); s.add(this.fuse);
  }
  launch() {
    if (!this.bag.length) this.bag = [...NAMES].sort(() => Math.random() - .5);
    const bomb = this.time > 6 && Math.random() < Math.min(.22, .1 + this.time * .001), name = bomb ? 'bomb' : this.bag.pop(), k = bomb ? { size: 2.3 } : KINDS[name], wide = this.env.stage.wide, g = 8.6, x = rand(-.36, .36) * wide, z = rand(-1.2, .8);
    const o = new T.Group(); o.add(model(`fruit/${name}`)); o.scale.setScalar(k.size); o.quaternion.setFromEuler(new T.Euler(rand(-.5, .5), rand(0, TAU), rand(-.7, .7))); this.env.scene.add(o);
    this.items.push({ name, bomb, k, o, p: V(x, -5 - k.size * .6, z), v: V(-x * rand(.12, .42), Math.sqrt(2 * g * rand(6.4, 9.2)), 0), g, w: V(rand(-1.6, 1.6), rand(-1.6, 1.6), rand(-1.8, 1.8)), r: k.size * (k.r || .47) });
  }
  // the sword in a hand: which way it points and how it moved
  blade(hand, dt) {
    let b = this.blades.get(hand.id);
    if (!b) {
      const o = new T.Group(), m = model('fruit/katana'); m.position.y = .33; o.add(m); this.env.scene.add(o);
      m.traverse(q => { if (q.isMesh) { q.material = q.material.clone(); q.material.envMapIntensity = 1.8; } });
      b = { o, dir: null, trail: [], ribbon: new Ribbon(this.env.scene, 26, trailMaterial('#bfe4ff', 1.6)) }; this.blades.set(hand.id, b);
    }
    const [i, j] = hand.gesture === 'fist' || hand.gesture === 'thumbs_up' ? [17, 5] : [5, 8], a = Math.atan2(-(hand.pts[j].y - hand.pts[i].y), hand.pts[j].x - hand.pts[i].x);
    b.dir = b.dir === null ? a : b.dir + Math.atan2(Math.sin(a - b.dir), Math.cos(a - b.dir)) * (1 - Math.exp(-dt * 22));
    const grip = this.env.stage.at(hand.palm.x, hand.palm.y, .4), d = V(Math.cos(b.dir), Math.sin(b.dir), 0), L = 5.2, near = grip.clone().addScaledVector(d, L * .2), tip = grip.clone().addScaledVector(d, L * .83);
    b.o.position.copy(grip); b.o.rotation.set(0, 0, b.dir - Math.PI / 2); b.o.scale.setScalar(L);
    b.speed = b.tip && dt ? tip.distanceTo(b.tip) / dt : 0; b.lastNear = b.near || near; b.lastTip = b.tip || tip; b.near = near; b.tip = tip;
    b.trail.push([grip.clone().addScaledVector(d, L * .42), tip, this.time]); return b;
  }
  update(dt) {
    const { env } = this, { scene } = env;
    this.time += dt;
    if ((this.next -= dt) <= 0) { const n = this.time < 9 ? 1 : Math.random() < Math.min(.6, this.time / 90) ? 3 : Math.random() < .4 ? 2 : 1; for (let i = 0; i < n; i++) this.launch(); this.next = Math.max(.8, 1.9 - this.time * .012) * rand(.8, 1.2); }
    for (const [id, b] of this.blades) if (!env.hands.some(h => h.id === id)) { scene.remove(b.o, b.ribbon.mesh); this.blades.delete(id); }
    for (const hand of env.hands) {
      const b = this.blade(hand, dt);
      if (b.speed > 11) for (const f of [...this.items]) if (!f.half && !f.dead) {
        const ax = b.tip.x - b.near.x, ay = b.tip.y - b.near.y, t = clamp(((f.p.x - b.near.x) * ax + (f.p.y - b.near.y) * ay) / (ax * ax + ay * ay), 0, 1), now = b.near.clone().lerp(b.tip, t), was = b.lastNear.clone().lerp(b.lastTip, t), m = now.clone().sub(was), l = m.lengthSq(), k = l ? clamp(((f.p.x - was.x) * m.x + (f.p.y - was.y) * m.y) / l, 0, 1) : 0, hit = was.addScaledVector(m, k);
        if (Math.hypot(hit.x - f.p.x, hit.y - f.p.y) < f.r) this.cut(f, m.setZ(0).normalize(), hand, hit);
      }
      while (b.trail.length && this.time - b.trail[0][2] > .15) b.trail.shift();
      b.ribbon.set(b.speed > 7 ? b.trail : []);
    }
    for (const [id, c] of this.combo) if (this.time - c.t > .3) { if (c.n >= 3) { this.score += c.n * 5; this.words.push({ ...c, s: `${c.n} in one swipe +${c.n * 5}`, age: 0, color: C.sun }); env.sfx.good(); } this.combo.delete(id); }
    this.fuse.intensity = 0;
    for (const f of this.items) {
      f.v.y -= f.g * dt; f.p.addScaledVector(f.v, dt); f.o.position.copy(f.p); const w = f.w.length(); if (w) f.o.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(f.w.clone().divideScalar(w), w * dt));
      if (f.half && Math.random() < dt * 14 && f.p.y > -5) this.juice.add({ x: f.p.x + rand(-.4, .4), y: f.p.y, z: f.p.z, vx: f.v.x * .5, vy: f.v.y * .5, size: rand(.03, .07), stretch: .06, color: f.color });
      if (f.bomb) { const t = f.o.localToWorld(V(.12, .5, 0)); for (let i = 0; i < 3; i++) this.sparks.add({ x: t.x, y: t.y, z: t.z, vx: rand(-2.6, 2.6) + f.v.x, vy: rand(-1, 3.4) + f.v.y, vz: rand(-1, 1), g: 7, life: rand(.15, .5), size: rand(.03, .08), color: hdr('#ffb04a', rand(3, 9)) }); this.fuse.position.copy(t); this.fuse.intensity = rand(14, 30); }
      if (f.p.y < -5 - f.k.size && f.v.y < 0) { if (!f.half && !f.bomb && !f.dead) { this.lives--; env.sfx.bad(); } f.dead = true; }
    }
    this.items = this.items.filter(f => { if (f.dead) { scene.remove(f.o); if (f.half) f.o.traverse(m => m.geometry?.dispose()); } return !f.dead; });
    for (const w of this.words) w.age += dt; this.words = this.words.filter(w => w.age < 1);
    env.hud({ Score: this.score, Lives: Math.max(0, this.lives) });
    if (this.lives <= 0) env.finish({ title: this.bombed ? 'You hit a bomb' : 'Too many got away', score: this.score });
  }
  animate(dt) { this.sparks.update(dt); this.boom.update(dt); this.mist.update(dt); this.juice.update(dt); }
  cut(f, dir, hand, hit) {
    const { env } = this, { stage, scene } = env, at = stage.toScreen(f.p);
    f.dead = true;
    if (f.bomb) {
      this.boom.add({ x: f.p.x, y: f.p.y + .8, z: 1, w: 11, h: 11, time: 1.7, turn: 0, tone: [.32, .29, .27], heat: [1.5, 1.3, 1.1] }); this.sparks.burst(f.p, 260, { speed: 17, color: hdr('#ff8a2a', 7), drag: 1.8, g: 5 });
      stage.wave(at.x, at.y, 1.6, .9); stage.shake(1.4); stage.flash(1.4, '#ffd9a0'); env.sfx.boom(); this.bombed = true; this.lives = 0; return;
    }
    this.score += 10; const color = new T.Color(f.k.juice), n = V(-dir.y, dir.x, 0), q = f.o.quaternion.clone().invert(), local = n.clone().applyQuaternion(q).normalize(), off = clamp(hit.clone().sub(f.p).dot(n) / f.k.size, -.2, .2);
    const halves = slice(f.name, local, off) || [];
    halves.forEach((g, s) => {
      const side = s ? -1 : 1, o = new T.Group(); o.add(g); o.scale.setScalar(f.k.size); o.quaternion.copy(f.o.quaternion); scene.add(o);
      this.items.push({ name: f.name, k: f.k, o, half: true, color, g: 11, p: f.p.clone(), v: f.v.clone().multiplyScalar(.45).addScaledVector(n, side * rand(1.7, 2.6)).add(V(dir.x * 1.4, dir.y * 1.4 + 1.2, side * .5)), w: dir.clone().multiplyScalar(-side * rand(2, 3.4)).add(V(0, 0, rand(-1, 1))), r: 0 });
    });
    for (let i = 0; i < f.k.n; i++) { const v = rand(2, 13) * Math.random() ** .4, a = Math.atan2(dir.y, dir.x) + rand(-.75, .75) + (Math.random() < .3 ? Math.PI : 0); this.juice.add({ x: f.p.x + rand(-.4, .4), y: f.p.y + rand(-.4, .4), z: f.p.z + rand(0, .6), vx: Math.cos(a) * v, vy: Math.sin(a) * v + 1.5, vz: rand(-2, 3), drag: 1.1, g: 13, size: rand(.03, .13), stretch: .055, life: rand(.6, 1.5), color: color.clone().multiplyScalar(rand(.75, 1.1)) }); }
    this.mist.add({ x: f.p.x, y: f.p.y, z: f.p.z + .5, w: 2.4, h: 2.4, grow: .5, time: .5, tone: [color.r, color.g, color.b], alpha: .3 });
    env.sfx.slice(); const c = this.combo.get(hand.id) || { n: 0 }; this.combo.set(hand.id, { n: c.n + 1, t: this.time, x: at.x, y: at.y });
  }
  draw(g) { for (const w of this.words) { g.globalAlpha = 1 - w.age; text(g, w.s, w.x, w.y - w.age * 60, 34, w.color); } }
}
export default { id: 'fruit', title: 'Fruit Slice', blurb: 'Swipe through the fruit, not the bombs.', bg: '#d8391a', fg: '#ffffff', dim: 0.3,
  assets: ['fx/boom.webp', 'fx/puff.webp', 'fruit/bomb', 'fruit/katana', ...NAMES.flatMap(n => [`fruit/${n}`, `fruit/in-${n}.webp`])],
  timed: true, create: env => new Fruit(env) };
