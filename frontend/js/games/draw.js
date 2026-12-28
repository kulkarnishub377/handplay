import { T, rand, clamp, hdr, own, halo, shader, Sparks } from '../gl/kit.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const COLORS = [['White', '#ffffff'], ['Yellow', '#ffc51e'], ['Red', '#f0341a'], ['Green', '#12b26c'], ['Blue', '#2a7bff'], ['Violet', '#8a4bff'], ['Pink', '#ff7fae'], ['Black', '#17120e']];
const BRUSHES = ['Neon', 'Oil', 'Ink'], PAPERS = ['Room', 'Paper', 'Night'], SIZES = { Thin: .13, Medium: .3, Thick: .62 }, MAX = 4000, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
// Paint is kept in two pictures: colour, and what the surface is like (height, glow, wetness).
const STAMP = `layout(location = 0) out vec4 paint; layout(location = 1) out vec4 body; in vec2 vUv; in vec4 look; in vec4 tone; uniform float wipe;
void main() { vec2 p = vUv * 2. - 1.; float r = length(p), a, h = 0., glow = 0., wet = 0.; vec3 c = tone.rgb;
  if (wipe > .5) { a = smoothstep(1., .72, r); paint = body = vec4(a); return; }
  if (look.x < .5) { a = smoothstep(1., 0., r); a = pow(a, 1.5) * .5 + smoothstep(.42, .26, r); a = min(a, 1.) * tone.a; glow = 1.; c = mix(c, vec3(1.), smoothstep(.34, .08, r) * .85); }
  else if (look.x < 1.5) { float y = p.y * 11. + look.y, hair = noise(vec3(y, look.z * .5, look.y)) * .65 + noise(vec3(y * 2.7, look.z * 1.4, 3.)) * .35; float edge = smoothstep(1., .82, r + (hair - .5) * .3); a = edge * smoothstep(.22, .44, hair + .42 * (1. - r)); h = hair * (1. - r * r * .55); c *= .8 + .42 * hair; c += (noise(vec3(y * 1.3, look.z * .2, 8.)) - .5) * .1; wet = 1.; a *= tone.a; }
  else { float n = fbm(vec3(p * 2.2 + look.y, look.z * .1)); float e = r + (n - .5) * .55; a = smoothstep(.95, .78, e); float rim = smoothstep(.55, .84, e) * a; a *= (.13 + .22 * rim) * tone.a; wet = .25; c *= 1. - .35 * rim; }
  paint = vec4(c * a, a); body = vec4(h * a, glow * a, wet * a, a); }`;
const LOOK = `varying vec2 vUv; uniform sampler2D paint, body; uniform vec2 texel; uniform vec3 sun; uniform float paper, t;
void main() { vec4 p = texture2D(paint, vUv), b = texture2D(body, vUv); float grain = fbm(vec3(vUv / texel * .16, 2.)) * .6 + noise(vec3(vUv / texel * .7, 5.)) * .4; vec3 sheet = paper < .5 ? vec3(0.) : paper < 1.5 ? vec3(.93, .905, .85) * (.93 + .1 * grain) : vec3(.012, .011, .02); float under = paper < .5 ? 0. : 1.;
  float hx = texture2D(body, vUv + vec2(texel.x * 1.6, 0.)).r - texture2D(body, vUv - vec2(texel.x * 1.6, 0.)).r, hy = texture2D(body, vUv + vec2(0., texel.y * 1.6)).r - texture2D(body, vUv - vec2(0., texel.y * 1.6)).r;
  vec3 n = normalize(vec3(-hx * 2.3, -hy * 2.3, 1.)), v = normalize(vec3((.5 - vUv) * vec2(.9, .6), 1.)), l = normalize(sun), hv = normalize(l + v); vec3 c = p.a > .001 ? p.rgb / p.a : vec3(0.); c = pow(c, vec3(2.2)); float ga = p.a > .001 ? clamp(b.g / p.a, 0., 1.) : 0., wet = p.a > .001 ? clamp(b.b / p.a, 0., 1.) : 0.;
  float diff = .42 + .75 * max(dot(n, l), 0.), spec = pow(max(dot(n, hv), 0.), 70.) * 1.6 + pow(max(dot(n, normalize(vec3(-.6, .2, .9) + v)), 0.), 26.) * .22; vec3 oil = c * diff + spec * wet; vec3 neon = c * 3.4 + c * c * 3.; vec3 o = mix(oil, neon, ga);
  float lift = max(texture2D(paint, vUv + vec2(-4., 5.) * texel).a * texture2D(body, vUv + vec2(-4., 5.) * texel).b, 0.) * (1. - p.a) * .55; vec3 back = mix(vec3(0.), sheet * (1. - lift), under); float ba = max(under, lift);
  if (paper > .5 && paper < 1.5) { back *= mix(vec3(1.), c, 0.); o = mix(o, c * .9, ga * .6); }
  gl_FragColor = vec4(o * p.a + back * (1. - p.a), p.a + ba * (1. - p.a)); }`;
class Draw {
  constructor(env) {
    Object.assign(this, { env, color: COLORS[1][1], size: 'Medium', kind: 0, paper: 0, pens: new Map(), strokes: [], tips: new Map(), t: 0, dim: .35 }); const s = env.scene; env.stage.u.bloomK.value = .85;
    const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2, 2)); this.at = ['pa', 'look0', 'tone0'].map(n => { const q = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(n, q); return q; }); g.instanceCount = 0;
    const vertexShader = 'in vec4 pa, look0, tone0; out vec2 vUv; out vec4 look, tone; uniform vec2 room; void main() { vUv = uv; look = look0; tone = tone0; float c = cos(pa.w), s = sin(pa.w); vec2 q = position.xy * pa.z * vec2(look0.x > .5 && look0.x < 1.5 ? .55 : 1., 1.); gl_Position = vec4((pa.xy + vec2(q.x * c - q.y * s, q.x * s + q.y * c)) / room, 0., 1.); }', room = { value: new T.Vector2() }; this.room = room;
    const make = (wipe, more) => shader({ glslVersion: T.GLSL3, vertexShader, fragmentShader: STAMP, uniforms: { wipe: { value: wipe }, room } }, { depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, ...more });
    this.pen = make(0, {}); this.cloth = make(1, { blendSrc: T.ZeroFactor }); this.mesh = new T.Mesh(g, this.pen); this.mesh.frustumCulled = false; this.stamps = new T.Scene().add(this.mesh); this.eye = new T.Camera();
    this.sheet = own(new T.Mesh(new T.PlaneGeometry(1, 1), shader({ uniforms: { paint: { value: null }, body: { value: null }, texel: { value: new T.Vector2() }, sun: { value: V(-.5, .62, .6) }, paper: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: LOOK }, { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor }))); this.sheet.renderOrder = -4; s.add(this.sheet);
    this.sparks = new Sparks(s, 500); this.resize(); this.tools(); env.hint('One finger paints. Two fingers lift the brush. A fist wipes.');
  }
  resize() {
    const { stage } = this.env, k = Math.min(1440 / stage.h, stage.ratio), w = Math.round(stage.w * k), h = Math.round(stage.h * k); this.layer?.dispose(); this.layer = new T.WebGLRenderTarget(w, h, { count: 2, depthBuffer: false, type: T.HalfFloatType }); const u = this.sheet.material.uniforms; u.paint.value = this.layer.textures[0]; u.body.value = this.layer.textures[1]; u.texel.value.set(1 / w, 1 / h); this.room.value.set(stage.wide / 2, 5); this.sheet.scale.set(stage.wide, 10, 1); this.replay();
  }
  tools() {
    const next = (list, now) => list[(list.indexOf(now) + 1) % list.length], again = () => this.tools(), sizes = Object.keys(SIZES);
    this.env.tools([...COLORS.map(([label, color]) => ({ label, color, on: this.color === color, action: () => { this.color = color; again(); } })), { label: `Brush: ${BRUSHES[this.kind]}`, action: () => { this.kind = (this.kind + 1) % 3; again(); } }, { label: this.size, action: () => { this.size = next(sizes, this.size); again(); } }, { label: `On: ${PAPERS[this.paper]}`, action: () => { this.paper = (this.paper + 1) % 3; this.sheet.material.uniforms.paper.value = this.paper; again(); } },
      { label: 'Undo', action: () => { this.strokes.pop(); this.pens.clear(); this.replay(); } }, { label: 'Clear', action: () => { this.strokes = []; this.pens.clear(); this.replay(); } }, { label: 'Save', action: () => this.save() }]);
  }
  // ---- putting paint on ----
  stamp(list, wipe) {
    const r = this.env.stage.renderer, old = r.getRenderTarget(), [a, b, c] = this.at; this.mesh.material = wipe ? this.cloth : this.pen; r.setRenderTarget(this.layer);
    for (let i = 0; i < list.length; i += MAX) { const part = list.slice(i, i + MAX); part.forEach((q, k) => { a.array.set([q.x, q.y, q.r, q.a], k * 4); b.array.set([q.kind, q.seed, q.run, 0], k * 4); c.array.set([q.c.r, q.c.g, q.c.b, q.k], k * 4); }); for (const q of this.at) q.needsUpdate = true; this.mesh.geometry.instanceCount = part.length; r.render(this.stamps, this.eye); } r.setRenderTarget(old);
  }
  replay() { const r = this.env.stage.renderer, old = r.getRenderTarget(); r.setRenderTarget(this.layer); r.setClearColor(0, 0); r.clear(); r.setRenderTarget(old); for (const s of this.strokes) this.stamp(s.list, s.wipe); }
  add(stroke, list) { if (!list.length) return; stroke.list.push(...list); this.stamp(list, stroke.wipe); }
  color3() { const c = new T.Color(this.color); return c.convertLinearToSRGB(); }
  save() {
    const { stage } = this.env; for (const q of this.tips.values()) q.o.visible = false; stage.render(0, this.env.fit(), 1);   // saved without the camera picture
    stage.renderer.domElement.toBlob(blob => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'handplay-drawing.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }); stage.flash(.8); this.env.sfx.click();
  }
  // a real brush and sponge that follow the hand
  tool(hand) {
    let q = this.tips.get(hand.id); if (q) return q; const o = new T.Group(), turned = (pts, m) => { const g = own(new T.Mesh(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 40), m)); g.castShadow = true; return g; }, brush = new T.Group(), tip = new T.MeshPhysicalMaterial({ roughness: .3, clearcoat: 1 });
    brush.add(turned([[0, 0], [.02, .05], [.075, .22], [.1, .42], [.085, .56]], tip), turned([[.085, .54], [.1, .58], [.1, .66], [.093, .68], [.1, .7], [.092, .98]], new T.MeshPhysicalMaterial({ color: '#d9dde3', metalness: 1, roughness: .2 })), turned([[.092, .97], [.12, 1.15], [.135, 1.5], [.1, 2.3], [.06, 3.3], [.05, 3.42], [0, 3.46]], new T.MeshPhysicalMaterial({ color: '#8c2f16', roughness: .25, clearcoat: 1, clearcoatRoughness: .08 })));
    const sponge = own(new T.Mesh(new RoundedBoxGeometry(1.7, 1.05, .6, 5, .16), new T.MeshStandardMaterial({ color: '#f7cf4b', roughness: 1 }))); sponge.castShadow = true; const h = halo('#ffffff', .8, .8); o.add(brush, sponge, h); this.env.scene.add(o); q = { o, brush, sponge, tip, h, lean: V(.4, 1, .5) }; this.tips.set(hand.id, q); return q;
  }
  update(dt) {
    const { env } = this, { stage } = env; this.t += dt; for (const id of this.pens.keys()) if (!env.hands.some(h => h.id === id)) this.pens.delete(id); for (const [id, q] of this.tips) if (!env.hands.some(h => h.id === id)) { env.scene.remove(q.o); this.tips.delete(id); this.smooth.delete(id); }
    for (const hand of env.hands) {
      const fist = hand.gesture === 'fist';
      const paints = hand.gesture === 'point' || hand.gesture === 'gun', q = this.tool(hand), at = fist ? hand.palm : hand.tip, raw = stage.at(at.x, at.y), p = (this.smooth ||= new Map()).get(hand.id)?.lerp(raw, 1 - Math.exp(-dt * 26)) || raw, busy = document.elementFromPoint(at.x, at.y)?.closest('[data-hand]'), base = hand.pts[5], d = V(base.x - hand.tip.x, hand.tip.y - base.y, 0).normalize().add(V(.25, .1, .55)).normalize();
      this.smooth.set(hand.id, p); q.lean.lerp(d, 1 - Math.exp(-dt * 14)).normalize(); q.o.visible = !busy; q.o.position.copy(p).setZ(paints ? .02 : .35); q.brush.visible = !fist; q.sponge.visible = fist; q.brush.quaternion.setFromUnitVectors(V(0, 1, 0), q.lean); q.brush.scale.setScalar(.8 + SIZES[this.size] * 1.1); q.sponge.rotation.z = Math.sin(this.t * 14) * .12 - hand.roll * Math.PI / 180; q.sponge.scale.setScalar(hand.size / stage.unit * .75); const neon = this.kind === 0; q.tip.color.set(this.color); q.tip.emissive.set(neon ? this.color : '#000'); q.tip.emissiveIntensity = neon ? 2.4 : 0; q.h.visible = neon && !fist; q.h.material.uniforms.color.value.copy(hdr(this.color, 1.4));
      if ((!paints && !fist) || busy) { this.pens.delete(hand.id); continue; }
      let s = this.pens.get(hand.id); if (!s || s.stroke.wipe !== fist) { s = { stroke: { list: [], wipe: fist }, x: p.x, y: p.y, lx: p.x, ly: p.y, run: 0, wide: 1, seed: rand(0, 90), a: 0 }; this.strokes.push(s.stroke); this.pens.set(hand.id, s); if (this.strokes.length > 400) this.strokes.shift(); }
      const mx = (s.lx + p.x) / 2, my = (s.ly + p.y) / 2, len = Math.hypot(mx - s.x, my - s.y), speed = len / Math.max(dt, .001), r = fist ? hand.size / stage.unit * .8 : SIZES[this.size] * [.95, 1, 1.25][this.kind]; s.wide += (clamp(1.35 - speed * .035, .5, 1.35) - s.wide) * .18; if (len < .012 && s.stroke.list.length) { s.lx = p.x; s.ly = p.y; continue; }
      const step = fist ? r * .25 : r * [.12, .1, .22][this.kind], n = Math.max(1, Math.min(160, Math.ceil(len / step))), list = [], c = fist ? new T.Color(0, 0, 0) : this.color3(); if (len > .02) { const a = Math.atan2(my - s.y, mx - s.x); s.a += Math.atan2(Math.sin(a - s.a), Math.cos(a - s.a)) * .6; }
      for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t, x = u * u * s.x + 2 * u * t * s.lx + t * t * mx, y = u * u * s.y + 2 * u * t * s.ly + t * t * my; s.run += len / n; list.push({ x, y, r: r * (fist ? 1 : s.wide), a: s.a, kind: this.kind, seed: s.seed, run: s.run, c, k: this.kind === 0 ? .55 : 1 }); }
      this.add(s.stroke, list); s.x = mx; s.y = my; s.lx = p.x; s.ly = p.y; if (neon && !fist) for (let i = 0; i < 2; i++) this.sparks.add({ x: p.x, y: p.y, z: .1, vx: rand(-2, 2), vy: rand(-2, 2), g: 4, size: rand(.02, .07), life: rand(.2, .6), color: hdr(this.color, 4) });
    }
  }
  animate(dt) { this.sparks.update(dt); this.dim = this.paper ? 1 : .35; }
  draw() {}
  dispose() { this.layer.dispose(); }
}
export default { id: 'draw', title: 'Air Draw', blurb: 'Paint with light, oil or ink in the air.', bg: '#ffffff', fg: '#1d1712', dim: .35, create: env => new Draw(env) };
