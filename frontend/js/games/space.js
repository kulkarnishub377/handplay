import { C, text, clamp } from '../fx.js';
import { T, TAU, rand, pick, got, model, hdr, own, halo, additive, shader, Sparks, Book, Bolts } from '../gl/kit.js';

const KINDS = {
  scout: { hp: 1, r: .55, size: 1.5, speed: 1.75, pts: 10, down: true }, weaver: { hp: 2, r: .6, size: 1.45, speed: 1.35, pts: 20, down: true },
  gunner: { hp: 4, r: .8, size: 2.3, speed: .85, pts: 40, down: true }, rock: { hp: 3, r: .75, size: 1.9, speed: 1.1, pts: 15 }, boss: { hp: 70, r: 1.7, size: 5.2, speed: .5, pts: 500, down: true },
};
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), POWER = { S: ['#ffb640', 'Triple shot'], E: ['#39c4ff', 'Shield full'], '+': ['#59e38a', 'Extra life'] };
const UPWARD = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(V(-1), V(0, 0, 1), V(0, 1))), DOWNWARD = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(V(1), V(0, 0, 1), V(0, -1)));

// Glowing laser bolts.
class Lasers {
  constructor(scene) { const g = new T.CapsuleGeometry(.05, .62, 4, 10); this.mesh = own(new T.InstancedMesh(g, additive(new T.MeshBasicMaterial({ toneMapped: false })), 220)); this.mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(660).fill(1), 3); this.mesh.renderOrder = 16; scene.add(this.mesh); this.o = new T.Object3D(); }
  draw(shots) { shots = shots.slice(0, 220); shots.forEach((s, i) => { this.o.position.copy(s.p); this.o.rotation.z = Math.atan2(s.v.y, s.v.x) - Math.PI / 2; this.o.scale.setScalar(s.mine ? 1 : 1.35); this.o.updateMatrix(); this.mesh.setMatrixAt(i, this.o.matrix); this.mesh.setColorAt(i, s.color); }); this.mesh.count = shots.length; this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor.needsUpdate = true; }
}
class Space {
  constructor(env) {
    Object.assign(this, { env, shots: [], foes: [], drops: [], words: [], score: 0, lives: 3, energy: 1, time: 0, gun: 0, spread: 0, next: 1, wave: 1, banner: 1.8, dim: 1 }); const { scene: s, stage } = env, wide = stage.wide;
    stage.follow = false; stage.key.intensity = 4.2; stage.key.color.set('#fff1dc'); stage.key.position.set(-9, 6, 7); s.environment = got('light/night.hdr'); s.environmentIntensity = .55; stage.u.bloomK.value = .7; stage.u.vignette.value = .7;
    // a real nebula photograph, a real star layer in front of it and the Earth
    const sky = own(new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: got('space/nebula.webp'), color: '#8d8aa0', depthWrite: false }))); sky.position.z = -90; sky.renderOrder = -30; const k = (15.9 + 90) / 15.9 * 1.12; sky.scale.set(Math.max(wide, 17.3) * k, Math.max(wide, 17.3) * k * .5786, 1); this.sky = sky;
    const n = 1500, pos = new Float32Array(n * 3), size = new Float32Array(n); for (let i = 0; i < n; i++) { pos.set([rand(-60, 60), rand(-34, 34), rand(-80, -8)], i * 3); size[i] = rand(.5, 1) ** 4 * 3.4 + .5; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('size', new T.BufferAttribute(size, 1));
    this.stars = own(new T.Points(g, additive(shader({ uniforms: { t: { value: 0 }, px: { value: 1 } }, vertexShader: 'attribute float size; uniform float t, px; varying float b; varying vec3 c; void main() { vec3 p = position; p.y = mod(p.y - t * (1.6 + 26. / (6. - p.z)) + 34., 68.) - 34.; b = .55 + .45 * sin(t * 3. + p.x * 9.); c = mix(vec3(.7, .82, 1.), vec3(1., .86, .7), fract(p.x * 7.3)); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); gl_PointSize = size * px; }', fragmentShader: 'varying float b; varying vec3 c; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * 2.2 * b, pow(max(1. - r, 0.), 2.)); }' })))); this.stars.renderOrder = -29; s.add(sky, this.stars);
    const earth = this.earth = own(new T.Mesh(new T.SphereGeometry(13, 72, 48), new T.MeshStandardMaterial({ map: got('space/earth.webp'), roughness: .72, envMapIntensity: .15 }))); earth.position.set(wide * .62, -19, -26); earth.rotation.set(.35, 2.4, .3); earth.receiveShadow = false;
    const air = own(new T.Mesh(new T.SphereGeometry(13.45, 72, 48), additive(shader({ side: T.BackSide, vertexShader: 'varying vec3 n, v, w; void main() { n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); v = normalize(-p.xyz); w = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 n, v, w; void main() { float f = clamp(-dot(n, v), 0., 1.); float a = smoothstep(0., .34, f) * smoothstep(.62, .2, f); float sun = clamp(dot(w, normalize(vec3(-.7, .5, .55))) * .8 + .45, 0., 1.); gl_FragColor = vec4(vec3(.22, .52, 1.) * 2.6, a * sun); }' })))); air.position.copy(earth.position); s.add(earth, air);
    this.sparks = new Sparks(s, 1600); this.boom = new Book(s, 'boom', 14); this.smoke = new Book(s, 'puff', 30); this.lasers = new Lasers(s); this.bolts = new Bolts(s, 10); this.lamp = new T.PointLight(0xffaa66, 0, 16, 1.5); s.add(this.lamp);
    const o = new T.Group(), m = model('space/ship'); m.quaternion.copy(UPWARD); o.add(m); o.scale.setScalar(2.5); s.add(o); this.jets = [-1, 1].map(x => { const h = halo('#4ab2ff', 1, 6); h.position.set(x * .085, -.44, 0); o.add(h); return h; }); this.ship = { o, p: V(0, -2.6), v: V(), tilt: 0, safe: 1.5 };
    this.bubble = own(new T.Mesh(new T.IcosahedronGeometry(1, 5), additive(shader({ uniforms: { t: { value: 0 }, k: { value: 0 }, hit: { value: 0 } }, vertexShader: 'varying vec3 n, p; void main() { n = normalize(normalMatrix * normal); p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec3 n, p; uniform float t, k, hit; float hex(vec2 q) { q = abs(q); return max(dot(q, vec2(.5, .8660254)), q.x); } void main() { float f = pow(1. - clamp(n.z, 0., 1.), 2.4); vec2 q = p.xy * 5.5 / (.6 + p.z * .4 + .4), r = vec2(1., 1.7320508), a = mod(q, r) - r * .5, b = mod(q - r * .5, r) - r * .5; vec2 g = dot(a, a) < dot(b, b) ? a : b; float e = smoothstep(.4, .5, hex(g)); float pulse = .5 + .5 * sin(length(p.xy) * 9. - t * 8.); gl_FragColor = vec4(vec3(.25, .7, 1.) * (f * 2.6 + e * (.35 + .8 * pulse) * (f + .25) + hit * 2.), k * (.15 + f)); }' })))); this.bubble.visible = false; s.add(this.bubble);
  }
  spawn(kind) {
    const wide = this.env.stage.wide, t = Math.random(); kind ||= this.wave >= 3 && t < .2 ? 'gunner' : this.wave >= 2 && t < .45 ? 'weaver' : t < .68 ? 'scout' : 'rock';
    const k = KINDS[kind], o = new T.Group(), m = model(`space/${kind === 'rock' ? pick(['rock1', 'rock2', 'rock3']) : kind}`); if (k.down) m.quaternion.copy(DOWNWARD); o.add(m); const size = k.size * (kind === 'rock' ? rand(.7, 1.3) : 1); o.scale.setScalar(size); this.env.scene.add(o);
    this.foes.push({ ...k, kind, o, r: k.r * size / k.size, full: k.hp, p: V(kind === 'boss' ? 0 : rand(-.43, .43) * wide, 6.4 + (kind === 'boss' ? 1.4 : 0), rand(-.4, .2)), age: rand(0, 6), gun: rand(1, 2.2), hit: 0, spin: V(rand(-1, 1), rand(-1, 1), rand(-1, 1)), drift: rand(-.5, .5) });
  }
  fire(p, v, mine) { this.shots.push({ p: p.clone(), v, mine, color: mine ? hdr('#59c8ff', 5) : hdr('#ff4a2a', 6) }); }
  update(dt) {
    const { env, ship } = this, { stage, sfx } = env, W = stage.wide / 2; this.time += dt; this.banner = Math.max(0, this.banner - dt);
    const wave = 1 + Math.floor(this.time / 20); if (wave > this.wave) { this.wave = wave; this.banner = 1.8; sfx.good(); if (wave % 4 === 0) this.spawn('boss'); }
    const hand = env.hands.find(x => x.id === this.pilot) || env.hands[0]; this.pilot = hand?.id; this.shield = false; const old = ship.p.clone();
    if (hand) {
      const k = 1 - Math.exp(-dt * 16), t = stage.at(hand.palm.x, hand.palm.y); ship.p.x += (clamp(t.x, -W + .7, W - .7) - ship.p.x) * k; ship.p.y += (clamp(t.y, -4.2, 3.4) - ship.p.y) * k; ship.tilt += (clamp(hand.roll, -50, 50) - ship.tilt) * k;
      const fist = hand.gesture === 'fist'; if (!fist) this.empty = false; else if (this.energy <= 0) this.empty = true; this.shield = fist && !this.empty;
      if (!fist && (this.gun -= dt) <= 0) { this.gun = .13; for (const o of this.spread > 0 ? [-13, 0, 13] : [0]) { const a = (ship.tilt * .55 + o) * Math.PI / 180; for (const x of o ? [0] : [-.42, .42]) this.fire(ship.p.clone().add(V(Math.cos(a) * x + Math.sin(a) * .9, Math.cos(a) * .9 - Math.sin(a) * x, 0)), V(Math.sin(a) * 19, Math.cos(a) * 19), true); } this.flare = 1; sfx.laser(); }
    }
    ship.v.lerp(ship.p.clone().sub(old).divideScalar(Math.max(dt, .001)), 1 - Math.exp(-dt * 9)); ship.o.position.copy(ship.p); ship.o.rotation.set(-.32 - ship.v.y * .018, clamp(ship.v.x * .075, -.95, .95) + ship.tilt * .008, -ship.tilt * Math.PI / 180 * .55); ship.o.visible = this.lives > 0 && (ship.safe === 0 || Math.sin(this.time * 34) > -.3);
    const thrust = 1 + Math.max(0, ship.v.y) * .1; this.jets.forEach(h => { h.scale.set(.13, (.42 + .1 * Math.random()) * thrust, 1); }); for (let i = 0; i < 2; i++) this.sparks.add({ x: ship.p.x + rand(-.25, .25), y: ship.p.y - 1.15, z: -.1, vx: rand(-.4, .4), vy: rand(-9, -5), size: rand(.03, .09), life: .28, color: hdr('#5ab8ff', 5) });
    this.energy = clamp(this.energy + (this.shield ? -dt / 2.6 : dt / 7), 0, 1); this.spread = Math.max(0, this.spread - dt); ship.safe = Math.max(0, ship.safe - dt); const B = this.bubble, u = B.material.uniforms; u.t.value = this.time; u.k.value += ((this.shield ? 1 : 0) - u.k.value) * Math.min(1, dt * 14); u.hit.value *= Math.exp(-dt * 7); B.visible = u.k.value > .02; B.position.copy(ship.p); B.scale.setScalar(1.75 * (.8 + .2 * u.k.value));
    if ((this.next -= dt) <= 0) { this.spawn(); this.next = Math.max(.36, 1.3 - this.wave * .13) * rand(.7, 1.3) * (this.foes.some(f => f.kind === 'boss') ? 2.4 : 1); }
    const R = this.shield ? 1.6 : .62;
    for (const f of this.foes) {
      f.age += dt; f.hit = Math.max(0, f.hit - dt); f.o.position.copy(f.p); if (f.kind === 'boss') { f.p.y += (2.9 - f.p.y) * dt * .8; f.p.x = Math.sin(f.age * .5) * W * .55; } else f.p.y -= f.speed * (1 + this.wave * .06) * dt;
      if (f.kind === 'rock') { f.o.rotation.x += f.spin.x * dt; f.o.rotation.y += f.spin.y * dt; f.p.x += f.drift * dt; } else { const sway = f.kind === 'weaver' ? Math.cos(f.age * 3) * 2.6 : f.kind === 'boss' ? Math.cos(f.age * .5) * 1.4 : Math.sin(f.age * 1.7) * .5; if (f.kind === 'weaver') f.p.x = clamp(f.p.x + sway * dt, -W + .6, W - .6); f.o.rotation.set(.38, sway * .16, sway * .05); if (f.kind === 'weaver') f.o.children[0].rotateZ(dt * 2.5); if (Math.random() < .4) this.sparks.add({ x: f.p.x + rand(-.1, .1), y: f.p.y + f.r * .95, z: -.2, vy: rand(2, 5), size: rand(.03, .08), life: .22, color: hdr('#ff6a3a', 5) }); }
      if (f.hit) f.o.scale.setScalar((f.kind === 'boss' ? 5.2 : f.r / f.r * f.o.scale.x));
      if ((f.kind === 'gunner' || f.kind === 'boss') && f.p.y < 5 && (f.gun -= dt) <= 0) { f.gun = f.kind === 'boss' ? .85 : 1.9; const a = Math.atan2(ship.p.y - f.p.y, ship.p.x - f.p.x); for (const o of f.kind === 'boss' ? [-.42, -.21, 0, .21, .42] : [0]) this.fire(f.p.clone().add(V(Math.cos(a + o), Math.sin(a + o)).multiplyScalar(f.r)), V(Math.cos(a + o) * 5, Math.sin(a + o) * 5), false); sfx.laser(); }
      if (f.p.y < -6.5) f.dead = true; else if (Math.hypot(f.p.x - ship.p.x, f.p.y - ship.p.y) < f.r + R) { if (f.kind !== 'boss') this.kill(f); if (!this.shield) this.hurt(); else { u.hit.value = 1; if (f.kind === 'boss') ship.p.y -= 1; } }
    }
    for (const s of this.shots) {
      s.p.addScaledVector(s.v, dt); if (Math.abs(s.p.x) > W + 1 || Math.abs(s.p.y) > 6) { s.dead = true; continue; }
      if (s.mine) { const f = this.foes.find(q => !q.dead && Math.hypot(q.p.x - s.p.x, q.p.y - s.p.y) < q.r + .12); if (f) { s.dead = true; f.hit = .08; this.sparks.burst(s.p, 9, { speed: 6, color: hdr('#8fd8ff', 6), life: .25 }); if (--f.hp <= 0) this.kill(f); } }
      else if (Math.hypot(s.p.x - ship.p.x, s.p.y - ship.p.y) < R) { if (this.shield) { s.mine = true; s.v.multiplyScalar(-2.2); s.color = hdr('#59c8ff', 6); u.hit.value = 1; sfx.hit(); } else { s.dead = true; this.hurt(); } }
    }
    for (const d of this.drops) { d.p.y -= 1.6 * dt; d.o.position.copy(d.p); d.o.rotation.set(this.time * 1.3, this.time * 2, 0); d.h.position.copy(d.p); if (d.p.y < -6) d.dead = true; else if (d.p.distanceTo(ship.p) < 1.15) { d.dead = true; sfx.good(); this.sparks.burst(d.p, 50, { speed: 8, color: hdr(POWER[d.kind][0], 6), drag: 2 }); this.words.push({ s: POWER[d.kind][1], ...stage.toScreen(d.p), age: 0 }); if (d.kind === 'S') this.spread = 9; else if (d.kind === 'E') this.energy = 1; else this.lives = Math.min(5, this.lives + 1); } }
    this.foes = this.foes.filter(f => { if (f.dead) env.scene.remove(f.o); return !f.dead; }); this.drops = this.drops.filter(d => { if (d.dead) env.scene.remove(d.o, d.h); return !d.dead; }); this.shots = this.shots.filter(q => !q.dead); for (const w of this.words) w.age += dt; this.words = this.words.filter(w => w.age < 1);
    env.hud({ Score: this.score, Lives: this.lives, Wave: this.wave }); if (this.lives <= 0) env.finish({ title: 'Ship destroyed', score: this.score, note: `You reached wave ${this.wave}.` });
  }
  animate(dt) {
    this.clock = (this.clock || 0) + dt; this.stars.material.uniforms.t.value = this.clock; this.stars.material.uniforms.px.value = this.env.stage.target.height / 1080 * 1.6; this.earth.rotation.y += dt * .012; this.sky.position.y = Math.sin(this.clock * .03) * 1.4; this.sky.position.x = -this.ship.p.x * .5; this.lasers.draw(this.shots);
    this.flare = Math.max(0, (this.flare || 0) - dt * 12); this.lamp.userData.k = Math.max(0, (this.lamp.userData.k || 0) - dt * 3); this.lamp.intensity = this.lamp.userData.k ** 2 * 90; for (const b of [this.sparks, this.boom, this.smoke, this.bolts]) b.update(dt);
  }
  explode(p, r) { const { stage, sfx } = this.env, q = stage.toScreen(p); this.boom.add({ x: p.x, y: p.y + r * .5, z: .6, w: r * 5.4, h: r * 5.4, time: .95, tone: [.3, .28, .27], heat: [1.3, 1.1, 1] }); this.sparks.burst(p, 40 + 60 * r, { speed: 7 + 5 * r, color: hdr('#ff9a40', 6), drag: 1.8 }); stage.wave(q.x, q.y, .22 * r + .1, .5); stage.shake(.3 * r); this.lamp.position.copy(p).setZ(2.5); this.lamp.userData.k = 1; if (r > 1) sfx.boom(); else sfx.pop(); }
  kill(f) {
    if (f.dead) return; f.dead = true; this.score += f.pts; this.explode(f.p, f.r * 1.15); if (f.kind === 'boss') { for (let i = 0; i < 6; i++) this.explode(f.p.clone().add(V(rand(-2, 2), rand(-1.4, 1.4))), rand(.8, 1.6)); this.env.stage.flash(1, '#ffe0b0'); this.words.push({ s: 'Flagship down +500', x: this.env.w / 2, y: this.env.h * .4, age: 0 }); }
    if (Math.random() < .1 || f.kind === 'boss') { const kind = pick(['S', 'S', 'E', '+']), o = new T.Mesh(new T.IcosahedronGeometry(.34, 0), new T.MeshPhysicalMaterial({ color: POWER[kind][0], metalness: .1, roughness: .05, clearcoat: 1, emissive: POWER[kind][0], emissiveIntensity: 1.2, flatShading: true })), h = halo(POWER[kind][0], 1.7, 1.6); own(o); this.env.scene.add(o, h); this.drops.push({ o, h, p: f.p.clone().setZ(0), kind }); }
  }
  hurt() { if (this.ship.safe > 0 || this.lives <= 0) return; this.lives--; this.ship.safe = 1.8; this.explode(this.ship.p, 1.3); this.env.stage.flash(.5, '#ff6a4a'); this.env.stage.u.split.value = 1.2; if (!this.lives) this.explode(this.ship.p, 2.2); }
  draw(g) {
    const { env, ship } = this, { w, h, stage } = env, p = stage.toScreen(ship.p); stage.u.split.value *= .92; env.mirror(g);
    if (this.lives > 0) { const y = p.y + stage.unit * 1.5; g.fillStyle = '#ffffff30'; g.fillRect(p.x - 38, y, 76, 4); g.fillStyle = this.empty ? C.coral : '#7fd4ff'; g.fillRect(p.x - 38, y, 76 * this.energy, 4); }
    const boss = this.foes.find(f => f.kind === 'boss'); if (boss) { const b = Math.min(520, w * .5); g.fillStyle = '#ffffff30'; g.fillRect((w - b) / 2, 88, b, 7); g.fillStyle = C.coral; g.fillRect((w - b) / 2, 88, b * boss.hp / boss.full, 7); }
    for (const q of this.words) { g.globalAlpha = 1 - q.age; text(g, q.s, q.x, q.y - q.age * 60, 28); } if (this.banner) { g.globalAlpha = Math.min(1, this.banner) * Math.min(1, (1.8 - this.banner) * 5); text(g, this.wave % 4 === 0 ? 'Flagship ahead' : `Wave ${this.wave}`, w / 2, h * .36, 76); }
  }
}
export default { id: 'space', title: 'Space Shooter', blurb: 'Fly by hand. A fist is your shield.', bg: '#1d1712', fg: '#ffffff', dim: 1, assets: ['light/night.hdr', 'fx/boom.webp', 'fx/puff.webp', 'space/nebula.webp', 'space/earth.webp', ...['ship', 'scout', 'weaver', 'gunner', 'boss', 'rock1', 'rock2', 'rock3'].map(n => `space/${n}`)],
  timed: true, create: env => new Space(env) };
