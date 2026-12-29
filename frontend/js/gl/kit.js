// Shared 3D tools: loading models, glowing materials, particles, simulated fire and smoke, trails, lightning.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';

export { T, cloneRig };
export const TAU = Math.PI * 2;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = list => list[Math.floor(Math.random() * list.length)];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- files ----
const ROOT = new URL('../../assets/', import.meta.url).href;
const loader = new GLTFLoader(), pictures = new T.TextureLoader(), cache = new Map();
const remember = (key, make) => {
  if (!cache.has(key)) cache.set(key, make().then(v => { cache.get(key).value = v; return v; }, e => { cache.delete(key); throw e; }));
  return cache.get(key);
};
// Loads what a game lists: 'masks/fox' is a model, 'fx/boom.webp' a picture, 'light/night.hdr' a light set-up.
export function load(stage, name) {
  return remember(name, async () => {
    if (name.endsWith('.hdr')) return stage.light(ROOT + name);
    if (/\.(webp|png|jpg)$/.test(name)) { const t = await pictures.loadAsync(ROOT + name); t.colorSpace = name.startsWith('fx/') ? T.NoColorSpace : T.SRGBColorSpace; t.anisotropy = 4; return t; }
    const { scene } = await loader.loadAsync(`${ROOT}${name}.glb`);
    scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; const m = o.material; for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) m[k].anisotropy = 4; } });
    return scene;
  });
}
// Takes everything another game used off the graphics chip. The files stay in memory, so going back is quick.
export function unload(keep) {
  for (const [name, { value }] of cache) {
    if (!value || keep.has(name) || name.endsWith('.hdr')) continue;
    if (value.isTexture) value.dispose();
    value.traverse?.(o => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) for (const k in m) if (m[k]?.isTexture) m[k].dispose(); });
  }
}
export const got = name => { const v = cache.get(name)?.value; if (!v) throw new Error(`${name} was not loaded`); return v; };
export const model = name => got(name).clone(true);

// Light that adds to the picture instead of covering it.
export const additive = m => Object.assign(m, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.SrcAlphaFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor });
export const hdr = (color, power = 1) => new T.Color(color).multiplyScalar(power);

export const NOISE = `
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return v; }
vec3 burn(float t) { return vec3(1., .32, .07) * smoothstep(.02, .55, t) * 1.6 + vec3(1., .62, .2) * smoothstep(.35, .85, t) * 2.2 + vec3(1., .9, .7) * smoothstep(.75, 1., t) * 4.; }`;
export const shader = (o, extra = {}) => new T.ShaderMaterial({ ...o, fragmentShader: NOISE + o.fragmentShader, ...extra });
export const own = o => { o.userData.own = true; o.frustumCulled = false; return o; };

const V = new T.Vector3(), Q = new T.Quaternion(), M = new T.Matrix4(), S = new T.Vector3(), Zaxis = new T.Vector3(0, 0, 1);

// ---- sparks: small hot streaks that fly, fall and bounce light ----
export class Sparks {
  constructor(scene, max = 1400) {
    const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1)); g.instanceCount = 0;
    this.max = max; this.list = []; this.a = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.b = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.c = new T.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    for (const q of [this.a, this.b, this.c]) q.setUsage(T.DynamicDrawUsage);
    g.setAttribute('pa', this.a); g.setAttribute('pb', this.b); g.setAttribute('pc', this.c);
    this.mesh = own(new T.Mesh(g, additive(shader({
      vertexShader: `attribute vec4 pa, pb; attribute vec3 pc; varying vec2 vUv; varying vec3 col; varying float kind;
        void main() { vUv = uv; col = pc; kind = pb.w; vec4 p = modelViewMatrix * vec4(pa.xyz, 1.); vec3 v = (modelViewMatrix * vec4(pb.xyz, 0.)).xyz;
        float l = length(v.xy); vec2 d = l > .001 ? v.xy / l : vec2(0., 1.); float len = pa.w + l * .035;
        p.xy += d * position.y * len + vec2(-d.y, d.x) * position.x * pa.w; gl_Position = projectionMatrix * p; }`,
      fragmentShader: 'varying vec2 vUv; varying vec3 col; varying float kind; void main() { vec2 p = vUv * 2. - 1.; float r = dot(p, p); float a = exp(-r * 5.) * smoothstep(1., .6, r); gl_FragColor = vec4(col * (1. + 3. * exp(-r * 22.)), a); }' }))));
    this.mesh.renderOrder = 20; scene.add(this.mesh);
  }
  add(p) { if (this.list.length < this.max) this.list.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, size: .1, life: 1, age: 0, color: null, curl: 0, ...p }); }
  burst(at, n, { speed = 6, color = hdr('#ff9a3c', 4), flat = .6, ...rest } = {}) {
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = speed * Math.pow(Math.random(), .6), z = rand(-1, 1) * flat; this.add({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: z * v, size: rand(.05, .16), life: rand(.3, 1), color, ...rest }); }
  }
  update(dt) {
    let n = 0; const { a, b, c } = this;
    for (const p of this.list) {
      if ((p.age += dt) >= p.life) continue;
      p.vy -= p.g * dt; const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k;
      if (p.curl) { const s = Math.sin(p.curl * dt), q = Math.cos(p.curl * dt), vx = p.vx; p.vx = vx * q - p.vy * s; p.vy = vx * s + p.vy * q; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; this.list[n] = p;
      const t = 1 - p.age / p.life, f = Math.min(1, p.age * 20) * t * (2 - t);
      a.array.set([p.x, p.y, p.z, p.size * (.4 + .6 * t)], n * 4); b.array.set([p.vx, p.vy, p.vz, 0], n * 4); c.array.set([p.color.r * f, p.color.g * f, p.color.b * f], n * 3); n++;
    }
    this.list.length = n; this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0;
    for (const q of [a, b, c]) { q.clearUpdateRanges(); q.addUpdateRange(0, n * q.itemSize); q.needsUpdate = true; }
  }
}

// ---- flip-books: frames of a real fluid simulation, played back on soft cards ----
// red = light on the smoke, green = heat, alpha = density
const BOOKS = { boom: ['fx/boom.webp', 8, 6, 31], puff: ['fx/puff.webp', 8, 6, 48], fire: ['fx/fire.webp', 10, 4, 38] };
export class Book {
  constructor(scene, kind, max = 40) {
    const [file, cols, rows, frames] = BOOKS[kind]; this.frames = frames; this.list = []; this.max = max; this.loop = kind === 'fire';
    const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1)); g.instanceCount = 0;
    this.at = ['pa', 'pb', 'pc', 'pd'].map(name => { const q = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); q.setUsage(T.DynamicDrawUsage); g.setAttribute(name, q); return q; });
    this.mesh = own(new T.Mesh(g, shader({
      uniforms: { map: { value: got(file) }, grid: { value: new T.Vector2(cols, rows) }, count: { value: frames }, around: { value: new T.Color(1, 1, 1) } },
      vertexShader: `attribute vec4 pa, pb, pc, pd; varying vec2 vUv; varying vec4 info; varying vec4 heat;
        void main() { vUv = uv; info = pc; heat = pd; vec4 p = modelViewMatrix * vec4(pa.xyz, 1.); float c = cos(pb.z), s = sin(pb.z); vec2 q = position.xy * pb.xy; p.xy += vec2(q.x * c - q.y * s, q.x * s + q.y * c); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform sampler2D map; uniform vec2 grid; uniform float count; uniform vec3 around; varying vec2 vUv; varying vec4 info, heat;
        vec4 page(float i) { vec2 c = vec2(mod(i, grid.x), floor(i / grid.x)); vec2 q = clamp(vUv, .004, .996); return texture2D(map, vec2((c.x + q.x) / grid.x, 1. - (c.y + 1. - q.y) / grid.y)); }
        void main() { float f = info.x, i = floor(f); vec4 a = page(mod(i, count)), b = page(mod(i + 1., count)), t = mix(a, b, f - i); vec2 e = smoothstep(0., .16, min(vUv, 1. - vUv)); t *= smoothstep(.04, .3, max(t.a, t.g)) * e.x * e.y;
          vec3 smoke = info.yzw * around * (.18 + 1.15 * t.r); vec3 fire = burn(t.g) * heat.rgb;
          float al = t.a * heat.a, shine = max(t.g - .08, 0.);
          gl_FragColor = vec4(smoke * al + fire * shine * heat.a * 2.4, al * (1. - .75 * smoothstep(.1, .7, t.g))); }` },
      { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor })));
    this.mesh.renderOrder = 12; scene.add(this.mesh);
  }
  add(p) { if (this.list.length >= this.max) this.list.shift(); const q = { x: 0, y: 0, z: 0, vx: 0, vy: 0, w: 3, h: 3, grow: 0, turn: rand(0, TAU), spin: 0, time: 1.4, age: 0, tone: [.8, .78, .76], heat: [1, 1, 1], alpha: 1, start: 0, ...p }; this.list.push(q); return q; }
  update(dt) {
    let n = 0; const [a, b, c, d] = this.at;
    for (const p of this.list) {
      p.age += dt; if (!p.hold && p.age >= p.time) continue;
      this.list[n] = p; p.x += p.vx * dt; p.y += p.vy * dt; p.turn += p.spin * dt; if (p.age < 0) { a.array.set([0, 0, 999, 0], n * 4); n++; continue; }
      const t = p.hold ? 0 : p.age / p.time, f = p.hold ? p.start + p.age * (p.rate || 26) : t * (this.frames - 1.01), s = 1 + p.grow * t, fade = p.hold ? 1 : Math.min(1, (1 - t) * 4);
      a.array.set([p.x, p.y, p.z, 0], n * 4); b.array.set([p.w * s, p.h * s, p.turn, 0], n * 4); c.array.set([f, ...p.tone], n * 4); d.array.set([...p.heat, p.alpha * fade], n * 4); n++;
    }
    this.list.length = n; this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; for (const q of this.at) q.needsUpdate = true;
  }
}

// ---- soft glow card ----
export function halo(color, size, power = 1) {
  const m = own(new T.Mesh(new T.PlaneGeometry(1, 1), additive(shader({ uniforms: { color: { value: hdr(color, power) }, k: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.); p.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec2 vUv; uniform vec3 color; uniform float k; void main() { float r = length(vUv - .5) * 2.; float a = pow(max(1. - r, 0.), 2.6); gl_FragColor = vec4(color * k, a); }' }))));
  m.scale.setScalar(size); m.renderOrder = 15; return m;
}

// ---- a ribbon through moving points: blade trails, light painting, engine wakes ----
export class Ribbon {
  constructor(scene, max, material) {
    this.max = max; const g = new T.BufferGeometry(), idx = [];
    for (let i = 0; i < max - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(max * 6), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(max * 4), 2).setUsage(T.DynamicDrawUsage)); g.setIndex(idx);
    this.mesh = own(new T.Mesh(g, material)); this.mesh.renderOrder = 18; scene.add(this.mesh); this.set([]);
  }
  // edges: [[a, b], ...] pairs of points across the ribbon, oldest first
  set(edges) {
    const n = Math.min(edges.length, this.max), p = this.mesh.geometry.attributes.position, u = this.mesh.geometry.attributes.uv; edges = edges.slice(-n);
    for (let i = 0; i < n; i++) { const [a, b] = edges[i], t = n > 1 ? i / (n - 1) : 0; p.setXYZ(i * 2, a.x, a.y, a.z); p.setXYZ(i * 2 + 1, b.x, b.y, b.z); u.setXY(i * 2, t, 0); u.setXY(i * 2 + 1, t, 1); }
    this.mesh.geometry.setDrawRange(0, Math.max(0, n - 1) * 6); p.needsUpdate = u.needsUpdate = true; this.mesh.visible = n > 1;
  }
  line(points, width) {
    this.set(points.map((p, i) => { const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, w = (typeof width === 'function' ? width(i / Math.max(1, points.length - 1)) : width) / 2;
      return [{ x: p.x - dy / l * w, y: p.y + dx / l * w, z: p.z }, { x: p.x + dy / l * w, y: p.y - dx / l * w, z: p.z }]; }));
  }
}
export const trailMaterial = (color, power = 3) => additive(shader({ side: T.DoubleSide, uniforms: { color: { value: hdr(color, power) }, k: { value: 1 } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'varying vec2 vUv; uniform vec3 color; uniform float k; void main() { float e = 1. - abs(vUv.y * 2. - 1.); float a = pow(vUv.x, 2.2) * smoothstep(0., .5, e) * k; gl_FragColor = vec4(mix(color, vec3(max(color.r, max(color.g, color.b))), pow(e, 6.) * .8), a); }' }, {}));

// ---- lightning: branching bolts, redrawn many times a second ----
export class Bolts {
  constructor(scene, max = 60) {
    this.max = max * 26; const g = new T.BufferGeometry(); this.p = new T.BufferAttribute(new Float32Array(this.max * 4 * 3), 3).setUsage(T.DynamicDrawUsage); this.u = new T.BufferAttribute(new Float32Array(this.max * 4 * 3), 3).setUsage(T.DynamicDrawUsage); this.c = new T.BufferAttribute(new Float32Array(this.max * 4 * 3), 3).setUsage(T.DynamicDrawUsage);
    const idx = new Uint32Array(this.max * 6); for (let i = 0; i < this.max; i++) idx.set([0, 1, 2, 1, 3, 2].map(k => k + i * 4), i * 6);
    g.setAttribute('position', this.p); g.setAttribute('side', this.u); g.setAttribute('tone', this.c); g.setIndex(new T.BufferAttribute(idx, 1));
    this.mesh = own(new T.Mesh(g, additive(shader({ side: T.DoubleSide, vertexShader: 'attribute vec3 side, tone; varying vec3 s, col; void main() { s = side; col = tone; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec3 s, col; void main() { float d = abs(s.x); float core = smoothstep(.16, .02, d), glow = pow(1. - d, 3.); gl_FragColor = vec4(col * glow * .55 + vec3(6.) * core * s.y, 1.); }' }))));
    this.mesh.renderOrder = 19; scene.add(this.mesh); this.n = 0; this.live = [];
  }
  seg(a, b, w, c, core) {
    if (this.n >= this.max) return; const i = this.n++ * 4, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, x = -dy / l * w, y = dx / l * w, e = .12 * w / l;
    [[a, 1, -e], [a, -1, -e], [b, 1, 1 + e], [b, -1, 1 + e]].forEach(([q, s], k) => { this.p.setXYZ(i + k, q.x + x * s + (k < 2 ? -dx : dx) * e, q.y + y * s + (k < 2 ? -dy : dy) * e, q.z); this.u.setXYZ(i + k, s, core, 0); this.c.setXYZ(i + k, c.r, c.g, c.b); });
  }
  path(a, b, w, c, wild, depth) {
    const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); let pts = [a, b];
    for (let amp = len * wild, k = 0; k < (len > 2 ? 5 : 4); k++, amp *= .52) { const next = [pts[0]]; for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i]; next.push({ x: (p.x + q.x) / 2 + rand(-amp, amp), y: (p.y + q.y) / 2 + rand(-amp, amp), z: (p.z + q.z) / 2 + rand(-amp, amp) * .5 }, q); } pts = next; }
    for (let i = 1; i < pts.length; i++) {
      this.seg(pts[i - 1], pts[i], w * (depth ? 1 - i / pts.length * .7 : 1), c, depth ? .5 : 1);
      if (depth < 2 && Math.random() < .07) { const p = pts[i], k = len * rand(.15, .4), t = Math.atan2(b.y - a.y, b.x - a.x) + rand(-.9, .9); this.path(p, { x: p.x + Math.cos(t) * k, y: p.y + Math.sin(t) * k, z: p.z }, w * .5, c, wild * 1.2, depth + 1); }
    }
  }
  // Draw a bolt this frame.
  bolt(a, b, color, w = .22, wild = .14) { this.path(a, b, w, color, wild, 0); }
  // A bolt that stays and flickers for a moment.
  strike(a, b, color, w = .4, life = .35) { this.live.push({ a, b, color, w, life, age: 0 }); }
  update(dt) {
    for (const q of this.live) { q.age += dt; if (Math.random() < .8) this.bolt(q.a, q.b, q.color.clone().multiplyScalar(1 - q.age / q.life), q.w); } this.live = this.live.filter(q => q.age < q.life);
    for (const q of [this.p, this.u, this.c]) { q.clearUpdateRanges(); q.addUpdateRange(0, this.n * 12); q.needsUpdate = true; } this.mesh.geometry.setDrawRange(0, this.n * 6); this.mesh.visible = this.n > 0; this.n = 0;
  }
}

// ---- solid bits: juice, chips, petals. Lit and shadowed like everything else ----
export class Bits {
  constructor(scene, geometry, material, max = 260) {
    this.mesh = own(new T.InstancedMesh(geometry, material, max)); this.mesh.castShadow = true; this.mesh.count = 0; this.mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); this.list = []; this.max = max; scene.add(this.mesh);
  }
  add(p) { if (this.list.length >= this.max) this.list.shift(); this.list.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 9, drag: 0, size: .1, life: 1.4, age: 0, spin: rand(-9, 9), axis: new T.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), turn: rand(0, TAU), color: null, stretch: 0, sway: 0, ...p }); }
  update(dt) {
    let n = 0;
    for (const p of this.list) {
      if ((p.age += dt) >= p.life) continue; this.list[n] = p; const k = Math.exp(-p.drag * dt); p.vy -= p.g * dt; p.vx *= k; p.vy *= k; p.vz *= k; p.x += (p.vx + (p.sway ? Math.sin(p.age * 2.4 + p.turn) * p.sway : 0)) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.turn += p.spin * dt;
      const s = p.size * Math.min(1, (p.life - p.age) * 5);
      if (p.stretch) { V.set(p.vx, p.vy, p.vz); const v = V.length(), f = 1 + v * p.stretch; Q.setFromUnitVectors(Zaxis, V.normalize()); S.set(s / Math.sqrt(f), s / Math.sqrt(f), s * f); } else { Q.setFromAxisAngle(p.axis, p.turn); S.setScalar(s); }
      this.mesh.setMatrixAt(n, M.compose(V.set(p.x, p.y, p.z), Q, S)); if (p.color) this.mesh.setColorAt(n, p.color); n++;
    }
    this.list.length = n; this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
  }
}
export const dropMaterial = () => new T.MeshPhysicalMaterial({ roughness: .08, metalness: 0, clearcoat: 1, clearcoatRoughness: .05, transparent: true, opacity: .92 });
export const petalGeometry = () => { const g = new T.PlaneGeometry(1, 1.3, 5, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) / 1.3 + .5, w = Math.sin(Math.min(1, y * 1.05) * Math.PI * .92 + .12) * (y > .86 ? 1 - Math.max(0, .12 - Math.abs(x)) * 3 : 1); p.setXYZ(i, x * w, (y - .5) * 1.3 - (y > .9 && Math.abs(x) < .06 ? .1 : 0), (x * x * 1.1 + (y - .5) ** 2 * .6)); } g.computeVertexNormals(); return g; };

// The person in front of the camera hides whatever is behind them (needs the 'person' model).
export function personDepth(env) {
  const tex = new T.CanvasTexture(document.createElement('canvas')); tex.flipY = false; tex.generateMipmaps = false; tex.minFilter = T.LinearFilter;
  const m = own(new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ colorWrite: false, uniforms: { map: { value: tex } }, vertexShader: 'varying vec2 vUv; void main() { vUv = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vUv; uniform sampler2D map; void main() { float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (texture2D(map, vUv).a < .25 + .5 * n) discard; gl_FragColor = vec4(1.); }' })));
  m.renderOrder = -10; let seq = -1;
  m.update = () => {
    const p = env.mask; m.visible = !!p; if (!p) return; if (seq !== env.personSeq) { seq = env.personSeq; if (tex.image !== p) { tex.dispose(); tex.image = p; } tex.needsUpdate = true; }
    const f = env.fit(), a = env.stage.at(f.x, f.y), b = env.stage.at(f.x + f.w, f.y + f.h); m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, 0); m.scale.set(b.x - a.x, a.y - b.y, 1);
  };
  return m;
}
