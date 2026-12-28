import { C, TAU, text, clamp, rand } from '../fx.js';
import { T, own, shader, hdr, Sparks } from '../gl/kit.js';
import { BoneHand, joints } from '../gl/rigs.js';

const NAMES = ['thumb', 'index', 'middle', 'ring', 'pinky'], CHAIN = { thumb: [0, 1, 2, 3, 4], index: [0, 5, 6, 7, 8], middle: [0, 9, 10, 11, 12], ring: [0, 13, 14, 15, 16], pinky: [0, 17, 18, 19, 20] };
const LABEL = { none: 'no gesture', thumbs_up: 'thumbs up', thumbs_down: 'thumbs down', peace: 'two fingers', gun: 'thumb and index', call: 'call me', ok: 'OK' };
const SECONDS = 45, NEAR = 5, HINT = 'Hold up one or two hands. 180° means a joint is straight.', V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Up = V(0, 1, 0);
// The soft outline of the hand on the X-ray screen: dark blue inside, bright at the edge.
const FLESH = [[0, 1, .3], [1, 2, .27], [2, 3, .19], [3, 4, .165], [0, 5, .3], [0, 9, .31], [0, 13, .3], [0, 17, .27], [5, 9, .26], [9, 13, .26], [13, 17, .25], [5, 6, .19], [6, 7, .165], [7, 8, .145], [9, 10, .19], [10, 11, .165], [11, 12, .145], [13, 14, .18], [14, 15, .155], [15, 16, .14], [17, 18, .16], [18, 19, .14], [19, 20, .125]];
class Flesh {
  constructor(scene) {
    const make = (g, n, extra) => { const m = own(new T.InstancedMesh(g, shader({ uniforms: { t: { value: 0 } }, vertexShader: 'varying vec3 n, w; void main() { vec4 p = instanceMatrix * vec4(position, 1.); n = normalize(normalMatrix * mat3(instanceMatrix) * normal); w = p.xyz; gl_Position = projectionMatrix * modelViewMatrix * p; }',
      fragmentShader: 'varying vec3 n, w; uniform float t; void main() { float f = 1. - clamp(n.z, 0., 1.), rim = pow(f, 2.4); float scan = .5 + .5 * sin(w.y * 34.), sweep = exp(-pow((fract(t * .22) * 13. - 6.5 - w.y) * 1.7, 2.)); vec3 c = vec3(.012, .05, .11) + vec3(.1, .5, .95) * rim * 1.15 + vec3(.02, .07, .12) * scan + vec3(.15, .7, 1.) * sweep * .5; gl_FragColor = vec4(c, .8 + .2 * rim); }' }, extra), n)); m.renderOrder = extra.colorWrite === false ? -6 : -5; scene.add(m); return m; };
    // first only depth, then colour on the nearest surface, so the overlapping parts look like one body
    const ball = new T.SphereGeometry(1, 20, 14), tube = new T.CylinderGeometry(1, 1, 1, 20, 1, true); this.sets = [{ colorWrite: false }, { transparent: true, depthFunc: T.LessEqualDepth, depthWrite: false }].map(x => [make(ball, 21, x), make(tube, FLESH.length, x)]); this.o = new T.Object3D(); this.sets.flat().forEach(m => { m.position.z = -.02; });
  }
  set(p, t) {
    const k = p[0].distanceTo(p[9]) * .92, size = new Float32Array(21), o = this.o; for (const [a, b, r] of FLESH) { size[a] = Math.max(size[a], r * k); size[b] = Math.max(size[b], r * k * .97); }
    const back = q => q.clone().setZ(q.z - k * .32);
    for (const [ball, tube] of this.sets) { p.forEach((q, i) => { o.position.copy(back(q)); o.quaternion.identity(); o.scale.setScalar(size[i]); o.updateMatrix(); ball.setMatrixAt(i, o.matrix); }); FLESH.forEach(([a, b, r], i) => { const A = back(p[a]), B = back(p[b]), d = B.clone().sub(A), l = d.length(); o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(Up, d.normalize()); o.scale.set(r * k, l, r * k); o.updateMatrix(); tube.setMatrixAt(i, o.matrix); }); ball.instanceMatrix.needsUpdate = tube.instanceMatrix.needsUpdate = true; ball.material.uniforms.t.value = tube.material.uniforms.t.value = t; }
  }
  show(on) { this.sets.flat().forEach(m => { m.visible = on; }); }
}
class Lab {
  constructor(env) { this.env = env; this.t = 0; this.kits = [0, 1].map(() => ({ bones: new BoneHand(env.scene), flesh: new Flesh(env.scene) })); this.sparks = new Sparks(env.scene, 400); this.blue = new T.PointLight('#8fd0ff', 9, 20, 1.3); this.blue.position.set(0, 0, 6); env.scene.add(this.blue); env.stage.u.vignette.value = .6; env.stage.keyPower = 1.5; this.tools(); env.hint(HINT); }
  tools() { this.env.tools([{ label: this.run ? 'Stop challenge' : 'Tilt challenge', action: () => { this.run = this.run ? null : { left: SECONDS, hits: 0, hold: 0, target: 25 }; this.env.hud({}); this.tools(); this.env.hint(this.run ? 'Tilt your hand until the needle meets the yellow mark, and hold it' : HINT); } }]); }
  update(dt) {
    const r = this.run; if (!r) return; const hand = this.env.hands[0]; r.left -= dt; if (hand && Math.abs(hand.roll - r.target) < NEAR) r.hold += dt; else r.hold = Math.max(0, r.hold - dt * 2);
    if (r.hold > .5) { r.hits++; r.hold = 0; this.env.sfx.good(); const old = r.target; while (Math.abs(r.target - old) < 18) r.target = Math.round(rand(-55, 55)); this.sparks.burst(V(0, -2.6, 1), 90, { speed: 9, color: hdr('#ffc526', 5), drag: 2 }); this.env.stage.wave(this.env.w / 2, this.env.h * .8, .5, .7); }
    this.env.hud({ Matched: r.hits, Time: Math.ceil(Math.max(0, r.left)) }); if (r.left <= 0) { this.run = null; this.env.finish({ title: 'Time is up', score: r.hits, note: 'Angles matched in 45 seconds.' }); }
  }
  animate(dt) { this.t += dt; this.kits.forEach((k, i) => { const h = this.env.hands[i]; k.bones.o.visible = !!h; k.flesh.show(!!h); if (h) { const p = joints(this.env, h); k.bones.set(p); k.flesh.set(p, this.t); } }); this.sparks.update(dt); }
  arc(g, a, b, c, deg, size) {
    if (deg > 165) return;   // nearly straight: an arc there only adds clutter
    const s = Math.atan2(a.y - b.y, a.x - b.x), e = Math.atan2(c.y - b.y, c.x - b.x), d = ((e - s) % TAU + TAU) % TAU, r = clamp(size * .19, 12, 30), way = d > Math.PI; g.fillStyle = (deg > 150 ? C.sea : deg > 100 ? C.sun : C.coral); g.globalAlpha = .3; g.beginPath(); g.moveTo(b.x, b.y); g.arc(b.x, b.y, r, s, e, way); g.fill(); g.globalAlpha = 1; g.strokeStyle = g.fillStyle; g.lineWidth = 3; g.beginPath(); g.arc(b.x, b.y, r, s, e, way); g.stroke();
  }
  panel(g, hand, left) {
    const { h, w } = this.env, pw = Math.min(300, w * .32), x = left ? 0 : w - pw, y = 84, row = clamp((h - 350) / 5, 24, 40); g.fillStyle = '#ffffff'; g.fillRect(x, y, pw, 52); g.fillStyle = '#f2efe9'; g.fillRect(x, y + 52, pw, row * 5 + 26); g.fillStyle = C.ink; g.fillRect(x, y + 78 + row * 5, pw, 88);
    text(g, `${hand.label} hand`, x + 18, y + 27, 25, C.ink, 'left'); text(g, LABEL[hand.gesture] || hand.gesture, x + pw - 16, y + 27, 16, '#0b6549', 'right');
    NAMES.forEach((n, i) => {
      const yy = y + 66 + (i + .5) * row, deg = n === 'thumb' ? hand.angles[n][2] : hand.angles[n][1], bx = x + 82, bar = pw - 150, k = clamp((deg - 40) / 140, 0, 1); text(g, n[0].toUpperCase() + n.slice(1), x + 18, yy, 16, C.ink, 'left', 500); g.fillStyle = '#d8d2c8'; g.fillRect(bx, yy - 7, bar, 14); g.fillStyle = hand.fingers[i] ? '#0b8a5f' : '#d8391a'; g.fillRect(bx, yy - 7, bar * k, 14); g.fillStyle = C.ink; for (let d = 60; d < 180; d += 30) g.fillRect(bx + bar * (d - 40) / 140, yy - 7, 1.5, 5); text(g, `${Math.round(deg)}°`, x + pw - 14, yy, 18, C.ink, 'right');
    });
    ['roll', 'pitch', 'yaw'].forEach((n, i) => { const cx = x + pw * (i + .5) / 3, cy = y + 114 + row * 5; g.strokeStyle = '#6b5f54'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, 25, 0, TAU); g.stroke(); const a = hand[n] * Math.PI / 180 - TAU / 4; g.strokeStyle = C.sun; g.beginPath(); g.arc(cx, cy, 25, a - .35, a + .35); g.stroke(); text(g, `${Math.round(hand[n])}°`, cx, cy + 1, 17, C.chalk); text(g, n === 'roll' ? 'Tilt' : n === 'pitch' ? 'Lean' : 'Turn', cx, cy + 39, 14, C.soft, 'center', 500); });
  }
  dial(g) {
    const { w, h } = this.env, r = clamp(h * .24, 100, 210), cx = w / 2, cy = h - 74, hand = this.env.hands[0], run = this.run, rad = d => (d - 90) * Math.PI / 180, at = (deg, k) => ({ x: cx + Math.sin(deg * Math.PI / 180) * r * k, y: cy - Math.cos(deg * Math.PI / 180) * r * k });
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx, cy, r + 16, Math.PI, 0); g.fill(); g.fillStyle = '#f2efe9'; g.beginPath(); g.arc(cx, cy, r * .8, Math.PI, 0); g.fill(); g.strokeStyle = '#f6b81a'; g.lineWidth = r * .17; g.beginPath(); g.arc(cx, cy, r * .9, rad(run.target - NEAR), rad(run.target + NEAR)); g.stroke();
    g.strokeStyle = C.ink; for (let d = -90; d <= 90; d += 5) { const a = at(d, 1.03), b = at(d, d % 15 ? .97 : .88); g.lineWidth = d % 15 ? 1.5 : 3; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
    if (hand) { this.needle = (this.needle ?? 0) + (clamp(hand.roll, -90, 90) - (this.needle ?? 0)) * .4; const on = Math.abs(hand.roll - run.target) < NEAR, a = at(this.needle, .95), b = at(this.needle + 90, .045), c = at(this.needle - 90, .045); g.fillStyle = on ? '#0b8a5f' : '#d8391a'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c.x, c.y); g.fill(); }
    g.fillStyle = C.ink; g.beginPath(); g.arc(cx, cy, r * .13 + r * .5 * run.hold, 0, TAU); g.fill(); text(g, `${run.target}°`, cx, cy - r * .45, 40, C.ink);
  }
  draw(g) {
    const hands = this.env.hands; for (const hand of hands) for (const n of NAMES) { const c = CHAIN[n].map(i => hand.pts[i]); for (let i = 0; i < 3; i++) this.arc(g, c[i], c[i + 1], c[i + 2], hand.angles[n][i], hand.size); if (hand.size > 80) { const at = c[4], deg = `${Math.round(hand.angles[n][n === 'thumb' ? 2 : 1])}°`; text(g, deg, at.x + (at.x - c[3].x) * .9, at.y + (at.y - c[3].y) * .9 - 8, 24, C.chalk); } }
    const order = [...hands].sort((a, b) => a.palm.x - b.palm.x); order.forEach((hand, i) => this.panel(g, hand, order.length > 1 ? i === 0 : hand.palm.x > this.env.w / 2)); if (this.run) this.dial(g);
  }
}
export default { id: 'lab', title: 'Angle Lab', blurb: 'See your bones and the angle of every joint.', bg: '#0b6549', fg: '#ffffff', dim: .3, assets: ['lab/bones'], create: env => new Lab(env) };
