import FACE from '../gl/facemesh.js';
import { T, TAU, rand, pick, clamp, ease, got, model, hdr, own, halo, additive, shader, Sparks, Book, Bolts, Bits, petalGeometry, personDepth, NOISE } from '../gl/kit.js';

// size: mask size in face widths. x, y, z: where its middle sits, in face widths from the middle of the face. rx: lean.
// jaw: [height where the lower part begins, hinge height] in model units, for masks that can talk. eye: glow in the eye holes.
export const MASKS = [
  { id: 'devil', label: 'Devil', size: 1.86, y: .1, z: -.02, jaw: [-.23, -.05], eye: ['#ff3a10', 7], mood: 'fire' },
  { id: 'hannya', label: 'Hannya', size: 2.12, y: .17, z: .02, jaw: [-.2, 0], eye: ['#ffc94a', 4], mood: 'petals' },
  { id: 'hacker', label: 'Hacker', size: 1.62, y: -.02, z: 0, mood: 'code', emissive: 9 },
  { id: 'cyber', label: 'Cyber', size: 2.35, y: .32, z: .04, eye: ['#26f0ff', 8], mood: 'sparks', tint: '#1fd9ff' },
  { id: 'skull', label: 'Horned skull', size: 2.3, y: .06, z: .02, eye: ['#ff5a1e', 9], mood: 'smoke' },
  { id: 'fox', label: 'Fox', size: 1.95, y: .06, z: .12, mood: 'foxfire' },
  { id: 'cat', label: 'Cat', size: 1.45, y: .26, z: .06, mood: 'petals' },
  { id: 'tiger', label: 'Tiger', size: 2.15, y: .02, z: .1, jaw: [-.12, .02], mood: 'none' },
  { id: 'samurai', label: 'Samurai', size: 2.35, y: .3, z: -.1, eye: ['#ff2a1a', 5], mood: 'petals' },
  { id: 'carnival', label: 'Carnival', size: 1.55, y: 0, z: .12, mood: 'gold' },
  { id: 'temple', label: 'Temple guardian', size: 2.05, y: .12, z: .18, mood: 'gold' },
  { id: 'robot', label: 'Robot', size: 3.1, y: -.32, z: -.28, eye: ['#ffd21e', 5], mood: 'sparks' },
];
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), MESH = 478;

// Reads a tracked face as 3D: every point in world units, plus where it is, how it is turned and how wide it is.
export function face3d(face, env, out = {}) {
  const { stage } = env, f = env.fit(), m = face.mesh, p = out.points ||= new Float32Array(MESH * 3), a = V(), s = f.w / stage.unit;
  for (let i = 0; i < MESH; i++) { stage.at(f.x + m[i * 3] / 8192 * f.w, f.y + m[i * 3 + 1] / 8192 * f.h, 0, a); p[i * 3] = a.x; p[i * 3 + 1] = a.y; p[i * 3 + 2] = -m[i * 3 + 2] / 8192 * s; }
  const at = i => V(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), x = at(454).sub(at(234)).add(at(323).sub(at(93))).add(at(251).sub(at(21))), up = at(10).sub(at(152)).add(at(9).sub(at(164)));
  const wide = at(454).distanceTo(at(234)); x.normalize(); const z = x.clone().cross(up).normalize(), y = z.clone().cross(x);
  // the middle of the eyes and mouth corners barely moves when the jaw drops
  const mid = at(33).add(at(263)).multiplyScalar(.3).add(at(168).multiplyScalar(.2)).add(at(1).multiplyScalar(.2)).addScaledVector(y, -wide * .1);
  return Object.assign(out, { wide, mid, turn: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)), eyes: [at(33).add(at(133)).multiplyScalar(.5), at(263).add(at(362)).multiplyScalar(.5)], lips: at(13).add(at(14)).multiplyScalar(.5), gap: at(13).distanceTo(at(14)) });
}
// The real face as an invisible surface: it hides the back of the mask and catches the mask's shadow.
export class FaceSurface {
  constructor(scene) {
    const g = this.g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(MESH * 3), 3).setUsage(T.DynamicDrawUsage)); g.setIndex(FACE);
    this.solid = own(new T.Mesh(g, new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 6, polygonOffsetUnits: 6 }))); this.solid.renderOrder = -8;
    this.shade = own(new T.Mesh(g, new T.ShadowMaterial({ opacity: .55, side: T.DoubleSide }))); this.shade.receiveShadow = true; this.shade.renderOrder = -7; this.scene = scene; scene.add(this.solid, this.shade);
  }
  set(face, push = .03) { const p = this.g.attributes.position; p.array.set(face.points); for (let i = 2; i < p.array.length; i += 3) p.array[i] -= push * face.wide; p.needsUpdate = true; this.g.computeVertexNormals(); }
  show(v) { this.solid.visible = this.shade.visible = v; }
  dispose() { this.scene.remove(this.solid, this.shade); this.g.dispose(); }
}

// A mask material that can burn in and out, and drop its jaw.
function wearable(m, u, spec) {
  const n = m.clone(); n.envMapIntensity = 1.15; if (n.transparent && n.opacity > .95) { n.transparent = false; n.alphaTest = .4; }
  if (spec.emissive && n.emissiveMap) { n.emissive.set('#ffffff'); n.emissiveIntensity = spec.emissive; }
  n.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform vec4 uJaw;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vAt = position; { float k = smoothstep(uJaw.x + .035, uJaw.x - .05, position.y) * smoothstep(-.22, .0, position.z) * uJaw.w, c = cos(k), q = sin(k); vec2 d = vec2(position.y - uJaw.y, position.z + .12); transformed.y = uJaw.y + d.x * c - d.y * q; transformed.z = -.12 + d.x * q + d.y * c; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; uniform float uBurn, uCycle; uniform vec3 uEdge;${NOISE}`).replace('#include <map_fragment>', `#include <map_fragment>
      float bn = fbm(vAt * 7.) * .75 + noise(vAt * 40.) * .12 + (vAt.y + .5) * .22; if (bn < uBurn) discard; float hot = smoothstep(uBurn + .09, uBurn, bn) * step(.001, uBurn);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance = mix(totalEmissiveRadiance, totalEmissiveRadiance.brg, uCycle) + uEdge * hot * hot * 9.;');
  };
  n.customProgramCacheKey = () => 'wearable'; return n;
}
class Worn {
  constructor(env, kind) {
    this.env = env; this.spec = MASKS[kind]; const { spec } = this; this.u = { uBurn: { value: 1.1 }, uEdge: { value: new T.Color(spec.tint || (spec.mood === 'code' ? '#20ff7a' : '#ff7a22')) }, uJaw: { value: new T.Vector4(spec.jaw?.[0] ?? -9, spec.jaw?.[1] ?? 0, 0, 0) }, uCycle: { value: 0 } };
    this.o = new T.Group(); const m = this.m = model(`masks/${spec.id}`); m.traverse(q => { if (q.isMesh) q.material = wearable(q.material, this.u, spec); }); this.o.add(m); env.scene.add(this.o);
    this.eyes = spec.eye ? [0, 1].map(() => { const h = halo(spec.eye[0], .4, spec.eye[1]); env.scene.add(h); return h; }) : []; this.burn = 1.1; this.leaving = false;
  }
  place(face, e, dt, t) {
    const { spec, o } = this, w = face.wide; o.position.copy(face.mid).add(V(spec.x || 0, spec.y - .06, spec.z + .16).multiplyScalar(w).applyQuaternion(face.turn)); o.quaternion.copy(face.turn).multiply(new T.Quaternion().setFromEuler(new T.Euler((spec.rx || 0) - e.brow * .06 + e.frown * .05, 0, 0))); o.scale.setScalar(spec.size * w * (1 + e.smile * .015));
    this.burn += ((this.leaving ? 1.1 : -.02) - this.burn) * (1 - Math.exp(-dt * (this.leaving ? 6 : 3.4))); if (!this.leaving && this.burn < 0) this.burn = 0; this.u.uBurn.value = this.burn;
    this.u.uJaw.value.w = clamp(e.jaw, 0, 1) * .55; if (spec.emissive) this.u.uCycle.value = ease(.35, .75, e.brow + e.smile);
    this.eyes.forEach((h, i) => { const open = 1 - ease(.35, .7, i ? e.blinkR : e.blinkL); h.position.copy(face.eyes[i]).add(V(0, 0, .1 * w).applyQuaternion(face.turn)); h.scale.setScalar(w * (.3 + .25 * e.brow + .22 * e.frown)); h.material.uniforms.k.value = open * (.35 + .9 * e.brow + .9 * e.frown + .5 * e.jaw) * (1 - clamp(this.burn, 0, 1)) * (.85 + .15 * Math.sin(t * 17 + i)); });
    if (this.leaving && this.burn > 1.0) { this.dispose(); return false; } return true;
  }
  dispose() { this.env.scene.remove(this.o, ...this.eyes); this.m.traverse(q => { if (q.isMesh) q.material.dispose(); }); }
}

// Falling code behind the hacker mask, drawn from a sheet of characters.
function codeRain(env) {
  const c = document.createElement('canvas'), chars = '01アイウエオカキクケコサシスセソタチツテト{}<>/=$#*+ABCDEF0123456789XYZ:;?!%&[]'; c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.font = '700 50px Consolas, "Yu Gothic", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < 64; i++) g.fillText(chars[i % chars.length], i % 8 * 64 + 32, (i >> 3) * 64 + 34);
  const m = own(new T.Mesh(new T.PlaneGeometry(1, 1), additive(shader({ uniforms: { map: { value: new T.CanvasTexture(c) }, t: { value: 0 }, k: { value: 0 }, grid: { value: new T.Vector2() } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D map; uniform float t, k; uniform vec2 grid;
      float layer(vec2 uv, float s, out float head) { vec2 p = uv * grid * s, c = floor(p); float sp = 5. + 9. * hash(vec3(c.x, s, 1.)), off = hash(vec3(c.x, s, 2.)) * 60., len = 9. + 16. * hash(vec3(c.x, s, 3.)); float d = mod(c.y + t * sp + off, grid.y * s + len); float a = 1. - d / len; head = step(d, 1.); if (a < 0.) return 0.;
        float n = floor(hash(vec3(c, floor(t * (1. + 5. * hash(vec3(c, 4.)))))) * 63.99); vec2 q = fract(p); vec2 g = (vec2(mod(n, 8.), 7. - floor(n / 8.)) + q) / 8.; return texture2D(map, g).a * a * a; }
      void main() { float h1, h2; float a = layer(vUv, 1., h1), b = layer(vUv + .37, 1.9, h2) * .45; gl_FragColor = vec4(vec3(.05, 1., .32) * 1.7 + vec3(2.4) * (h1 * step(.2, a)), (a + b) * k); }` }))));
  m.renderOrder = -12; m.position.z = -4; const s = (15.9 + 4) / 15.9; m.fit = () => { m.scale.set(env.stage.wide * 1.27, 10 * 1.27, 1); m.material.uniforms.grid.value.set(Math.round(env.stage.wide * 2.9), 26); }; m.fit(); return m;
}

class Masks {
  constructor(env) {
    Object.assign(this, { env, people: [], first: 0, t: 0 }); const s = env.scene; this.sparks = new Sparks(s, 1200); this.fire = new Book(s, 'fire', 24); this.smoke = new Book(s, 'puff', 30); this.bolts = new Bolts(s, 16);
    this.petals = new Bits(s, petalGeometry(), new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .7 }), 160); this.gold = new Bits(s, new T.PlaneGeometry(1, .7), new T.MeshStandardMaterial({ color: '#f3b53a', metalness: 1, roughness: .22, side: T.DoubleSide }), 200);
    this.glow = new T.PointLight(0xff7a30, 0, 14, 1.7); s.add(this.glow); this.orbs = Array.from({ length: 5 }, () => { const h = halo('#58b6ff', 1.1, 5); h.visible = false; s.add(h); return h; }); env.stage.u.vignette.value = .55;
    this.tools(); env.hint('Pass your open hand across your face to change masks. Raise your brows, blink and open your mouth.');
  }
  // One of each mask stays around, unseen: without it the graphics chip would build the mask's shader again at every change.
  prime() { this.spare = MASKS.map((_, i) => new Worn(this.env, i)); return () => this.spare.forEach(w => this.env.scene.remove(w.o, ...w.eyes)); }
  dispose() { this.spare?.forEach(w => w.dispose()); }
  tools() { this.env.tools(MASKS.map((m, i) => ({ label: m.label, image: `assets/thumbs/mask-${m.id}.webp`, on: i === this.first, action: () => { this.first = i; if (this.people[0]) this.change(this.people[0], i); this.mood(); this.tools(); } }))); }
  mood() { this.env.need(MASKS[this.first].mood === 'code' ? ['face', 'person'] : ['face']); }
  change(p, to) {
    p.kind = to ?? (p.kind + 1) % MASKS.length; if (p.worn) { p.worn.leaving = true; p.old.push(p.worn); } p.worn = new Worn(this.env, p.kind); this.env.sfx.slice();
    const at = this.env.stage.toScreen(p.face.mid); this.env.stage.wave(at.x, at.y, .5, .55); this.sparks.burst(p.face.mid, 90, { speed: 6 * p.face.wide / 2.5, color: hdr(MASKS[p.kind].tint || '#ff9a3c', 5), drag: 2, g: -2 });
    if (p === this.people[0] && this.first !== p.kind) { this.first = p.kind; this.mood(); this.tools(); }
  }
  update(dt) {
    this.t += dt; const { env } = this, faces = env.face.filter(f => f.mesh).map(f => ({ f, at: face3d(f, env) })).sort((a, b) => b.at.wide - a.at.wide), k = 1 - Math.exp(-dt * 38), left = [...this.people], next = [];
    for (const { f, at } of faces) {
      const i = left.findIndex(p => p.face.mid.distanceTo(at.mid) < at.wide * 1.3); let p = i >= 0 ? left.splice(i, 1)[0] : null;
      if (!p) { p = { face: at, e: { ...f }, kind: next.length ? (this.first + next.length) % MASKS.length : this.first, old: [], surface: new FaceSurface(env.scene), covered: false }; p.worn = new Worn(env, p.kind); }
      else { const a = p.face, b = at; for (let j = 0; j < a.points.length; j++) a.points[j] += (b.points[j] - a.points[j]) * k; a.mid.lerp(b.mid, k); a.turn.slerp(b.turn, k); a.wide += (b.wide - a.wide) * k; a.eyes.forEach((e, j) => e.lerp(b.eyes[j], k)); a.lips.lerp(b.lips, k); }
      for (const key of ['jaw', 'brow', 'frown', 'smile', 'blinkL', 'blinkR']) p.e[key] += (f[key] - p.e[key]) * k;
      p.gone = 0; next.push(p);
    }
    // A hand in front of a face hides it from the model, so keep the mask for a moment.
    for (const p of left) { p.gone = (p.gone || 0) + dt; if (p.gone < .6) next.push(p); else { p.worn.dispose(); p.old.forEach(w => w.dispose()); p.surface.dispose(); } }
    this.people = next;
    for (const p of next) {
      const near = Math.min(...env.hands.map(h => { const q = env.stage.at(h.palm.x, h.palm.y); return Math.hypot(q.x - p.face.mid.x, q.y - p.face.mid.y) / p.face.wide; }), 9);
      if (!p.covered && near < .5) { p.covered = true; this.change(p); } else if (near > .95) p.covered = false;
      p.surface.set(p.face); p.old = p.old.filter(w => w.place(p.face, p.e, dt, this.t)); p.worn.place(p.face, p.e, dt, this.t); this.aura(p, dt);
    }
    if (!next.length) { this.glow.intensity = 0; this.orbs.forEach(o => { o.visible = false; }); }
    const code = next[0] && MASKS[next[0].kind].mood === 'code'; if (code && !this.rain) { this.rain = codeRain(env); this.person = personDepth(env); env.scene.add(this.rain, this.person); }
    if (this.rain) { const u = this.rain.material.uniforms; u.t.value = this.t; u.k.value += ((code ? .85 : 0) - u.k.value) * Math.min(1, dt * 3); this.person.update(); this.rain.visible = u.k.value > .01; }
    const glitch = code && Math.random() < dt * 1.2 ? 1 : 0; env.stage.u.split.value = Math.max(glitch, env.stage.u.split.value - dt * 5, code ? next[0].e.jaw * .5 : 0); this.dim = .1 + (code ? .28 : 0);
  }
  aura(p, dt) {
    const { face, e } = p, spec = MASKS[p.kind], w = face.wide, at = (x, y, z) => V(x * w, y * w, z * w).applyQuaternion(face.turn).add(face.mid), S = this.sparks, main = p === this.people[0];
    if (main) { this.glow.intensity += ((spec.mood === 'fire' ? 16 + 40 * e.jaw : spec.mood === 'code' ? 14 : spec.mood === 'foxfire' ? 22 : spec.mood === 'smoke' ? 16 : spec.tint ? 14 : 0) * w - this.glow.intensity) * .2; this.glow.color.set(spec.mood === 'code' ? '#25ff80' : spec.mood === 'foxfire' ? '#58b6ff' : spec.tint || '#ff7a30'); this.glow.position.copy(at(0, -.9, .9)); this.orbs.forEach((o, i) => { o.visible = spec.mood === 'foxfire'; if (!o.visible) return; const a = this.t * .9 + i / 5 * TAU, r = 1.05 + .12 * Math.sin(this.t * 2 + i * 2); o.position.copy(at(Math.cos(a) * r, .25 + Math.sin(this.t * 1.7 + i * 1.9) * .35, Math.sin(a) * .9)); o.scale.setScalar(w * (.42 + .08 * Math.sin(this.t * 9 + i * 3))); if (Math.random() < dt * 26) S.add({ ...o.position, vx: rand(-.3, .3), vy: rand(.6, 1.6), size: rand(.05, .16), life: rand(.3, .8), color: hdr('#4aa8ff', 5) }); }); }
    if (spec.mood === 'fire') {
      for (const s of [-1, 1]) if (Math.random() < dt * 9) { const q = at(s * rand(.5, .72), rand(.7, .95), -.1); this.fire.add({ x: q.x, y: q.y + w * .18, z: q.z - .3, w: w * .36, h: w * .75, turn: rand(-.2, .2), time: .55, start: 0, vy: 1.4, alpha: .8 }); }
      if (Math.random() < dt * 30) { const q = at(rand(-.8, .8), rand(-.6, .9), rand(-.3, .4)); S.add({ ...q, vx: rand(-.4, .4), vy: rand(1, 3), size: rand(.02, .06), life: rand(.6, 1.6), curl: rand(-2, 2), color: hdr('#ff8a30', rand(3, 9)) }); }
      if (e.jaw > .32) { const q = face.lips.clone().add(V(0, -.05 * w, .3 * w).applyQuaternion(face.turn)), d = V(0, -.35, 1).applyQuaternion(face.turn); for (let i = 0; i < 2; i++) this.fire.add({ x: q.x + rand(-.08, .08) * w, y: q.y, z: q.z + .3, vx: d.x * 7 + rand(-.8, .8), vy: d.y * 6 + rand(-.6, .4), w: w * .45, h: w * .8, grow: 2.2, turn: rand(0, TAU), time: rand(.35, .6), alpha: .75, heat: [1.3, 1.1, 1] }); S.burst(q, 3, { speed: 5, color: hdr('#ffa040', 7), life: .5 }); }
    } else if (spec.mood === 'smoke') { if (Math.random() < dt * 9) { const q = at(rand(-1, 1), rand(-.9, .1), -.5); this.smoke.add({ x: q.x, y: q.y, z: q.z, vy: rand(.4, 1), vx: rand(-.3, .3), w: w * 1.5, h: w * 1.5, grow: .6, time: rand(1.6, 2.6), alpha: .3, spin: rand(-.3, .3), tone: [.12, .11, .13] }); } }
    else if (spec.mood === 'sparks') { if (Math.random() < dt * (3 + 24 * e.brow)) { const s = pick([-1, 1]), a = at(s * .45, rand(.5, 1.3), .1); this.bolts.strike(a, a.clone().add(V(rand(-.8, .8), rand(-.2, .9), 0).multiplyScalar(w)), hdr(spec.tint || '#8fd0ff', 3), .13 * w, .14); } }
    else if (spec.mood === 'petals') { if (Math.random() < dt * 7) this.petals.add({ x: rand(-.6, .7) * this.env.stage.wide, y: 5.6, z: rand(-3, 3), vx: rand(-1.4, -.3), vy: rand(-1.4, -.7), g: 0, size: rand(.12, .26), life: 9, spin: rand(-3, 3), sway: 1.1, color: new T.Color(pick(['#ffb7cb', '#ff9dbb', '#ffe1ea'])) }); }
    else if (spec.mood === 'gold') { if (Math.random() < dt * 14) this.gold.add({ x: rand(-.5, .5) * this.env.stage.wide, y: 5.4, z: rand(-2, 3), vx: rand(-.4, .4), vy: rand(-1.6, -.6), g: 0, size: rand(.05, .13), life: 8, spin: rand(-7, 7), sway: .7 }); }
  }
  animate(dt) { for (const b of [this.sparks, this.fire, this.smoke, this.bolts, this.petals, this.gold]) b.update(dt); }
  draw() {}
}
export default { id: 'masks', title: 'Mask Theatre', blurb: 'Real carved masks that talk when you do.', bg: '#12877f', fg: '#ffffff', dim: .1, needs: ['face'], watch: 'face', assets: ['fx/fire.webp', 'fx/puff.webp', ...MASKS.map(m => `masks/${m.id}`)], create: env => new Masks(env) };
