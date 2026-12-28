import { C, text } from '../fx.js';
import { T, TAU, rand, pick, clamp, hdr, own, halo, additive, shader, Sparks, Bits } from '../gl/kit.js';
import { Figure } from '../gl/rigs.js';

// Arm angles in degrees: 0 is straight down, 90 is out to the side, 180 is up. [right upper, right fore, left upper, left fore] as seen on screen.
const POSES = [['Aeroplane', 90, 90, 90, 90], ['Goalposts', 90, 180, 90, 180], ['Big Y', 140, 145, 140, 145], ['Hands on head', 105, 228, 105, 228], ['Scarecrow', 88, 5, 88, 5],
  ['Traffic stop', 90, 180, 90, 90], ['Archer', 90, 90, 90, 262], ['Robot', 90, 180, 88, 5], ['Lightning', 140, 145, 60, 50], ['Waving', 100, 170, 60, 50], ['Dab', 125, 130, 110, 255]];
const SECONDS = 60, NEAR = 24, BONES = [[11, 13], [13, 15], [12, 14], [14, 16]], V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Up = V(0, 1, 0);
const wrap = d => ((d + 540) % 360) - 180;
// A sleeve of light around a real arm.
const sleeve = () => { const m = own(new T.Mesh(new T.CylinderGeometry(.5, .5, 1, 28, 1, true), additive(shader({ side: T.DoubleSide, uniforms: { color: { value: hdr('#ff5a36', 2) }, k: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec2 vUv; varying vec3 n; void main() { vUv = uv; n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'varying vec2 vUv; varying vec3 n; uniform vec3 color; uniform float k, t; void main() { float e = pow(max(1. - abs(n.z), 0.), 1.6), run = pow(.5 + .5 * sin(vUv.y * 26. - t * 9.), 8.); float ends = smoothstep(0., .12, vUv.y) * smoothstep(1., .88, vUv.y); gl_FragColor = vec4(color * (e * 1.7 + run * .5 + .08), k * ends); }' })))); m.visible = false; m.renderOrder = 14; return m; };
class Pose {
  constructor(env) {
    Object.assign(this, { env, left: SECONDS, score: 0, done: 0, hold: 0, age: 0, off: [99, 99, 99, 99], target: POSES[0], t: 0, words: [], sink: [0, 0, 0, 0] }); const s = env.scene;
    this.figure = new Figure(6.2); this.figure.want = this.target.slice(1); s.add(this.figure.o); const wood = new T.MeshPhysicalMaterial({ color: '#4a2c19', roughness: .35, clearcoat: .8, clearcoatRoughness: .2 });
    this.base = own(new T.Mesh(new T.CylinderGeometry(1.5, 1.62, .34, 64), wood)); this.base.receiveShadow = this.base.castShadow = true; this.ring = own(new T.Mesh(new T.TorusGeometry(1.62, .05, 12, 80), new T.MeshBasicMaterial({ color: hdr('#ffc526', 3) }))); this.ring.rotation.x = Math.PI / 2; s.add(this.base, this.ring);
    this.spot = new T.SpotLight('#ffe2b0', 60, 20, .42, .7, 1.7); this.spot.castShadow = false; s.add(this.spot, this.spot.target); this.back = halo('#ffc526', 8, .2); s.add(this.back);
    this.arms = BONES.map(() => { const m = sleeve(); s.add(m); return m; }); this.dots = [0, 1, 2, 3].map(() => { const h = halo('#ffffff', .9, 1.4); h.visible = false; s.add(h); return h; }); this.sparks = new Sparks(s, 700); this.paper = new Bits(s, new T.PlaneGeometry(1, .6), new T.MeshPhysicalMaterial({ side: T.DoubleSide, roughness: .4, clearcoat: .6 }), 320);
  }
  update(dt) {
    const { env } = this, p = env.pose; this.left -= dt; this.age += dt; this.pts = p.length ? p.map(([x, y, v]) => ({ ...env.at([x, y]), v })) : null;
    this.hidden = !this.pts || [11, 12, 13, 14].some(i => this.pts[i].v < .4) || [15, 16].some(i => this.pts[i].v < .3);
    this.off = this.hidden ? [99, 99, 99, 99] : BONES.map(([a, b], i) => { const s = i < 2 ? 1 : -1, d = Math.atan2(s * (this.pts[b].x - this.pts[a].x), this.pts[b].y - this.pts[a].y) * 180 / Math.PI; return Math.abs(wrap(d - this.target[i + 1])); });
    this.hold = this.off.every(o => o < NEAR) ? this.hold + dt : Math.max(0, this.hold - dt * 2);
    if (this.hold > .5) {
      const won = 100 + Math.round(Math.max(0, 6 - this.age) * 20); this.done++; this.score += won; env.sfx.good(); env.stage.wave(env.w / 2, env.h * .45, .8, .8); env.stage.flash(.35, '#ffe9b0'); this.words.push({ s: `${this.target[0]} +${won}`, age: 0 });
      for (let i = 0; i < 130; i++) { const side = pick([-1, 1]); this.paper.add({ x: side * env.stage.wide * .52, y: rand(-4, 0), z: rand(-1, 2), vx: -side * rand(3, 13), vy: rand(5, 14), vz: rand(-1, 2), g: 9, drag: .9, sway: 1.4, size: rand(.12, .26), life: rand(1.6, 3), spin: rand(-12, 12), color: new T.Color(pick(['#ffc526', '#ff5a36', '#3fc98a', '#8fc8ff', '#ffabc0', '#ffffff'])) }); }
      const old = this.target; do this.target = pick(POSES); while (this.target === old); this.figure.want = this.target.slice(1); this.hold = 0; this.age = 0;
    }
    for (const w of this.words) w.age += dt; this.words = this.words.filter(w => w.age < 1.2); env.hud({ Score: this.score, Poses: this.done, Time: Math.ceil(Math.max(0, this.left)) }); env.hint(this.hidden ? 'Move back until both elbows and hands are in the picture' : '');
    if (this.left <= 0) env.finish({ title: 'Time is up', score: this.score, note: `Poses matched: ${this.done}` });
  }
  animate(dt) {
    this.t += dt; const { stage } = this.env, k = clamp(stage.wide / 17, .5, 1), x = -stage.wide / 2 + 2.9 * k, y = -4.05; this.spotAt = { x, y, k }; const f = this.figure; f.o.position.set(x, y + .34 * k, 0); f.o.scale.setScalar(k * .92); f.o.rotation.y = Math.sin(this.t * .8) * .16 + .1; f.update(dt);
    this.base.position.set(x, y + .1 * k, 0); this.base.scale.setScalar(k); this.ring.position.set(x, y + .22 * k, 0); this.ring.scale.setScalar(k * (1 + .06 * Math.sin(this.hold * TAU * 2))); this.spot.position.set(x + 1.5, 7, 6); this.spot.target.position.set(x, y + 3, 0); this.back.position.set(x, y + 3.4 * k, -2.4); this.back.scale.setScalar(8 * k);
    BONES.forEach(([a, b], i) => {
      const m = this.arms[i], dot = this.dots[i], on = this.pts && !this.hidden; m.visible = dot.visible = !!on; if (!on) return; const p = stage.at(this.pts[a].x, this.pts[a].y, .2), q = stage.at(this.pts[b].x, this.pts[b].y, .2), d = q.clone().sub(p), l = d.length(), good = this.off[i] < NEAR, u = m.material.uniforms, c = hdr(good ? '#37e08c' : '#ff4a2a', good ? 2.4 : 1.6);
      m.position.copy(p).add(q).multiplyScalar(.5); m.quaternion.setFromUnitVectors(Up, d.normalize()); m.scale.set(l * .44, l * 1.04, l * .44); u.color.value.lerp(c, .2); u.t.value = this.t; u.k.value = good ? 1 : .7; dot.position.copy(q); dot.material.uniforms.color.value.copy(c); dot.scale.setScalar(l * .7);
      if (good && Math.random() < dt * 30) { const e = p.clone().lerp(q, Math.random()); this.sparks.add({ x: e.x + rand(-.3, .3), y: e.y + rand(-.3, .3), z: .5, vy: rand(.6, 2), size: rand(.03, .09), life: rand(.3, .8), color: hdr('#4affa0', 4) }); }
    }); this.sparks.update(dt); this.paper.update(dt);
  }
  draw(g) {
    const { w, h, stage } = this.env, { x, k } = this.spotAt || { x: 0, k: 1 }, at = stage.toScreen(V(x, 6.55 * k - 3.6, 0)), size = clamp(w * .026, 20, 34); text(g, this.target[0], Math.max(at.x, size * 4), at.y, size, C.sun);
    if (this.hold) { g.strokeStyle = C.sea; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.arc(w / 2, h * .4, 60, -TAU / 4, -TAU / 4 + TAU * Math.min(1, this.hold / .5)); g.stroke(); }
    for (const q of this.words) { const s = Math.min(1, q.age * 8); g.save(); g.globalAlpha = Math.min(1, (1.2 - q.age) * 3); g.translate(w / 2, h * .22 - q.age * 30); g.scale(1.5 - .5 * s, 1.5 - .5 * s); text(g, q.s, 0, 0, Math.min(64, w * .055), C.sun); g.restore(); }
  }
}
export default { id: 'pose', title: 'Strike a Pose', blurb: 'Copy the wooden figure with both arms, fast.', bg: '#b9a5e2', fg: '#1d1712', dim: .12, needs: ['pose'], watch: 'pose', timed: true, assets: ['pose/mannequin'], create: env => new Pose(env) };
