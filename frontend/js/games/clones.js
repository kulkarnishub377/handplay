import { C, TAU, clamp } from '../fx.js';
import { dist } from '../hands.js';
import { T, rand, got, own, shader, hdr, Book, Sparks } from '../gl/kit.js';

const SCENES = [['Your room'], ['City at night', 'clones/city.webp', [.86, .9, 1.12], .3], ['Temple garden', 'clones/garden.webp', [1.05, 1.02, .94], .42], ['Neon studio', 'clones/studio.webp', [1.1, .92, 1.12], .45]];
// Where each copy stands: sideways, depth. The furthest are drawn first.
const SPOTS = [[-.34, -9], [.34, -9], [-.13, -6.4], [.15, -6.4], [-.44, -4.4], [.45, -4.4], [-.24, -2.3], [.26, -2.3]], KEEP = 44;
const TONE = `vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 undo(vec3 y) { y = min(y, vec3(.94)); vec3 a = 2.43 * y - 2.51, b = .59 * y - .03, c = .14 * y; return (-b - sqrt(max(b * b - 4. * a * c, 0.))) / (2. * a) / .82; }`;   // photos should look the same after the film curve of the 3D scene
const flat = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const over = { transparent: true, depthWrite: false, depthTest: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor };
const card = () => own(new T.Mesh(new T.PlaneGeometry(1, 1), shader({ uniforms: { map: { value: null }, tint: { value: new T.Vector3(1, 1, 1) }, show: { value: 0 }, fog: { value: 0 }, haze: { value: new T.Vector3() }, seed: { value: Math.random() * 50 }, t: { value: 0 } }, vertexShader: flat, fragmentShader: `${TONE} varying vec2 vUv; uniform sampler2D map; uniform vec3 tint, haze; uniform float show, fog, seed, t;
  void main() { vec2 q = vUv; float shade = 0.; for (int i = 0; i < 6; i++) { float a = float(i) * 1.047; shade += texture2D(map, q + vec2(cos(a), sin(a)) * .016 + vec2(-.008, .006)).a; } shade = shade / 6. * .5;
    vec4 c = texture2D(map, q); float n = fbm(vec3(q * 7., seed)), cut = smoothstep(n - .12, n + .12, show * 1.35 - .15), edge = cut * (1. - cut) * 4. * step(.01, show) * step(show, .99); vec3 rgb = c.a > .003 ? c.rgb / c.a : vec3(0.); rgb = undo(toLinear(rgb) * tint); rgb = mix(rgb, haze, fog); float a = c.a * cut; gl_FragColor = vec4(rgb * a + vec3(1., .62, .25) * edge * c.a * 2.5, a + shade * (1. - a) * cut); }` }, over)));
class Clones {
  constructor(env) {
    Object.assign(this, { env, count: 6, scene: 0, echo: true, on: false, held: 0, wait: 0, t: 0, at: -1, seq: 0, taken: 0, dim: 0 }); const { stage, scene: s } = env; stage.u.bloomK.value = .3; stage.follow = false;
    this.shots = Array.from({ length: KEEP }, () => new T.WebGLRenderTarget(640, 360, { depthBuffer: false })); this.mask = new T.CanvasTexture(document.createElement('canvas')); Object.assign(this.mask, { flipY: false, generateMipmaps: false, minFilter: T.LinearFilter });
    this.cutter = shader({ uniforms: { cam: { value: stage.cam }, mask: { value: this.mask } }, vertexShader: 'varying vec2 vUv; void main() { vUv = vec2(uv.x, 1. - uv.y); gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 vUv; uniform sampler2D cam, mask; void main() { float a = smoothstep(.12, .9, texture2D(mask, vUv).a); gl_FragColor = vec4(texture2D(cam, vUv).rgb * a, a); }' }, { depthTest: false, depthWrite: false, blending: T.NoBlending });
    this.back = own(new T.Mesh(new T.PlaneGeometry(1, 1), shader({ uniforms: { map: { value: null }, k: { value: 0 }, gain: { value: 1 }, move: { value: new T.Vector2() } }, vertexShader: flat, fragmentShader: `${TONE} varying vec2 vUv; uniform sampler2D map; uniform float k, gain; uniform vec2 move; void main() { vec3 c = texture2D(map, (vUv - .5) * .94 + .5 + move).rgb; gl_FragColor = vec4(undo(c * gain * 2.) * k, k); }` }, over))); this.back.renderOrder = -20; this.back.position.z = -16; s.add(this.back);
    this.cards = SPOTS.map((_, i) => { const c = card(); c.renderOrder = -10 + i; c.visible = false; s.add(c); return c; }); this.me = card(); this.me.renderOrder = 4; s.add(this.me); this.smoke = new Book(s, 'puff', 90); this.smoke.mesh.material.depthTest = false; this.sparks = new Sparks(s, 500); this.show = SPOTS.map(() => 0); this.tools(); env.hint('Hold up two fingers to call your clones. Make a fist to send them away.');
  }
  tools() {
    this.env.tools([{ label: `${this.count} clones`, action: () => { this.count = { 2: 4, 4: 6, 6: 8, 8: 2 }[this.count]; this.tools(); } }, { label: this.echo ? 'Moving late' : 'In step', action: () => { this.echo = !this.echo; this.tools(); } },
      { label: SCENES[this.scene][0], action: () => { this.scene = (this.scene + 1) % SCENES.length; this.tools(); } }, { label: this.on ? 'Dismiss' : 'Call', action: () => this.toggle(!this.on) }]);
  }
  toggle(on) { if (this.on === on) return; this.on = on; this.wait = 1; this.env.sfx.poof(); this.env.stage.shake(.35); this.tools(); }
  // The same rectangle as the camera picture, further away and moved sideways.
  place(o, x, z) { const { stage } = this.env, f = this.env.fit(), w = f.w / stage.unit, h = f.h / stage.unit, k = (15.9 - z) / 15.9, tall = 1 + z * .012; o.position.set(x * stage.wide * k * .92, -5 * k + h / 2 + (5 - h / 2) * 1 + (k - 1) * 2.1, z); o.scale.set(w * tall, h * tall, 1); }
  update(dt) {
    const { env } = this, { stage } = env; this.t += dt; this.wait = Math.max(0, this.wait - dt); const [a, b] = env.hands, sign = env.hands.some(q => q.gesture === 'peace') || (a && b && a.gesture === 'point' && b.gesture === 'point' && dist(a.tip, b.tip) < a.size);
    this.held = sign && !this.on ? this.held + dt : env.hands.some(q => q.gesture === 'fist') && this.on ? this.held + dt : 0; if (this.held > .45 && !this.wait) { this.toggle(!this.on); this.held = 0; }
    if (env.mask && env.personSeq !== this.seq) { this.seq = env.personSeq; stage.picture(env.frame); if (this.mask.image !== env.mask) { this.mask.dispose(); this.mask.image = env.mask; } this.mask.needsUpdate = true; this.at = (this.at + 1) % KEEP; this.taken = Math.min(KEEP, this.taken + 1); stage.draw(this.cutter, this.shots[this.at]); }
    const [, file, tint = [1, 1, 1], gain = 1] = SCENES[this.scene], bu = this.back.material.uniforms, shot = late => this.shots[(this.at - Math.min(late, this.taken - 1) + KEEP * 2) % KEEP].texture; if (file) { bu.map.value = got(file); bu.gain.value = gain; } bu.k.value = clamp(bu.k.value + (file ? dt : -dt) * 3, 0, 1); this.back.visible = bu.k.value > 0; const kb = (15.9 + 16) / 15.9, bw = Math.max(stage.wide, 17.8) * kb; this.back.scale.set(bw, bw * .5625, 1); const head = env.hands[0]?.palm.x ?? env.w / 2; bu.move.value.x += ((head / env.w - .5) * .025 - bu.move.value.x) * .04;
    for (let i = 0; i < SPOTS.length; i++) {
      const c = this.cards[i], u = c.material.uniforms, slot = i - (SPOTS.length - this.count), want = this.on && slot >= 0, was = this.show[i]; this.show[i] = clamp(was + (want ? dt * (1.5 + (i % 4) * .35) : -dt * 3.4), 0, 1); const [x, z] = SPOTS[i]; this.place(c, x, z); c.visible = this.show[i] > 0 && this.taken > 0; u.show.value = this.show[i]; u.t.value = this.t; u.tint.value.set(...tint).multiplyScalar(1 + z * .022); u.fog.value = -z * .016; u.haze.value.set(.1, .1, .13); if (c.visible) u.map.value = shot(this.echo ? (SPOTS.length - i) * 4 : 0);
      if ((was <= 0 && this.show[i] > 0) || (was >= 1 && this.show[i] < 1)) this.puff(c, 9);
    }
    this.place(this.me, 0, 0); this.me.visible = this.taken > 0 && (this.back.visible || this.show.some(s => s > 0)); const mu = this.me.material.uniforms; mu.show.value = 1; mu.tint.value.set(...tint); if (this.taken) mu.map.value = shot(0);
  }
  puff(c, n) { const { x, y, z } = c.position, h = c.scale.y; for (let i = 0; i < n; i++) this.smoke.add({ x: x + rand(-.13, .13) * h, y: y + rand(-.42, .16) * h, z: z + .1, vx: rand(-2.4, 2.4), vy: rand(-.2, 1.8), w: h * rand(.34, .56), h: h * rand(.34, .56), grow: .9, time: rand(.9, 1.7), age: -rand(0, .1), spin: rand(-.5, .5), alpha: .95, tone: [1.15, 1.12, 1.1] }); this.sparks.burst({ x, y, z: z + .4 }, 14, { speed: 6, color: hdr('#ffc06a', 5), life: .7, drag: 2 }); }
  animate(dt) { this.smoke.update(dt); this.sparks.update(dt); }
  draw(g) { if (this.held) { const q = this.env.hands[0]; if (q) { g.lineCap = 'round'; for (const [c, w] of [[C.ink, 16], [C.sun, 9]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(q.tip.x, q.tip.y, 46, -TAU / 4, -TAU / 4 + TAU * this.held / .45); g.stroke(); } } } }
  dispose() { this.shots.forEach(s => s.dispose()); this.mask.dispose(); }
}
export default { id: 'clones', title: 'Shadow Clones', blurb: 'Two fingers up, and the room fills with you.', bg: '#ef7f1a', fg: '#1d1712', dim: 0, needs: ['person'], watch: 'none', assets: ['fx/puff.webp', ...SCENES.slice(1).map(s => s[1])], create: env => new Clones(env) };
