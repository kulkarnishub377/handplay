import { C, text } from '../fx.js';
import { T, rand, pick, clamp, hdr, halo, Sparks, Book, Bolts } from '../gl/kit.js';
import { RobotHand } from '../gl/rigs.js';

const SIGN = { rock: 'fist', paper: 'open', scissors: 'peace' }, BEATS = { rock: 'scissors', paper: 'rock', scissors: 'paper' }, READ = { fist: 'rock', open: 'paper', four: 'paper', peace: 'scissors' };
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
class RPS {
  constructor(env) {
    Object.assign(this, { env, you: 0, cpu: 0, streak: 0, score: 0, time: 0, hitBy: 0, dim: .25 }); const s = env.scene;
    this.robot = new RobotHand(6.4); s.add(this.robot.o); this.sparks = new Sparks(s, 900); this.smoke = new Book(s, 'puff', 30); this.bolts = new Bolts(s, 24); this.rim = new T.PointLight('#ff4a2a', 20, 16, 1.4); this.fill = new T.PointLight('#7fb8ff', 26, 18, 1.4); s.add(this.rim, this.fill); this.aura = halo('#ff5a36', 7, .5); s.add(this.aura); this.start();
  }
  start() { this.phase = 'count'; this.t = 0; this.beat = -1; this.yours = this.theirs = null; this.votes = {}; this.robot.pose('fist'); }
  update(dt) {
    const { env } = this; this.t += dt;
    if (this.phase === 'count') {
      const beat = Math.floor(this.t / .75); if (beat !== this.beat && beat < 3) { this.beat = beat; env.sfx.beat(); } if (this.t > 2.25) { this.phase = 'read'; this.t = 0; this.theirs = pick(Object.keys(SIGN)); this.robot.pose(SIGN[this.theirs]); env.sfx.servo(); }
    } else if (this.phase === 'read') {
      const move = READ[env.hands[0]?.raw]; if (move && this.t > .25) this.votes[move] = (this.votes[move] || 0) + dt;   // the first moments are ignored so the hand can finish changing shape
      if (this.t > .8) this.judge();
    } else {
      if (this.bolt > 0) { this.bolt -= dt; const h = env.hands[0]; if (h) { const a = env.stage.at(h.palm.x, h.palm.y, .3), b = this.robot.o.position.clone().add(V(rand(-1, 1), rand(-1.5, 1.5), .8)); if (this.won) { this.bolts.bolt(a, b, hdr('#ffc04a', 2.4), .3, .13); this.sparks.burst(b, 5, { speed: 7, color: hdr('#ffd27a', 7), life: .5, g: 9 }); } else { this.bolts.bolt(b, a, hdr('#ff4a2a', 2.4), .3, .13); this.sparks.burst(a, 4, { speed: 6, color: hdr('#ff7a4a', 6), life: .4, g: 9 }); } this.hitBy = 1; env.sfx.zap(); } }
      if (this.t > 2.4) { if (this.you >= 3 || this.cpu >= 3) { this.robot.pose(this.cpu >= 3 ? 'up' : 'open'); env.finish({ title: this.you >= 3 ? 'You win the match' : 'The robot wins', score: this.score, note: `Rounds: you ${this.you}, robot ${this.cpu}` }); } else this.start(); }
    }
    env.hud({ You: this.you, Robot: this.cpu, Score: this.score });
  }
  judge() {
    const top = Object.entries(this.votes).sort((a, b) => b[1] - a[1])[0]; this.phase = 'show'; this.t = 0; this.bolt = 0; const { env } = this;
    if (!top) { this.result = 'No clear move. Again.'; this.color = C.soft; return; } this.yours = top[0];
    if (this.yours === this.theirs) { this.result = 'Draw'; this.color = C.chalk; env.sfx.hit(); }
    else if (BEATS[this.yours] === this.theirs) { this.you++; this.score += 100 + 50 * this.streak++; this.result = `${this.yours} beats ${this.theirs}`; this.color = C.sun; this.won = true; this.bolt = .5; env.sfx.good(); env.stage.shake(.7); const q = env.stage.toScreen(this.robot.o.position); env.stage.wave(q.x, q.y, .9, .8); }
    else { this.cpu++; this.streak = 0; this.result = `${this.theirs} beats ${this.yours}`; this.color = C.coral; this.won = false; this.bolt = .4; env.sfx.bad(); env.stage.flash(.4, '#ff5a36'); }
    this.result = this.result[0].toUpperCase() + this.result.slice(1);
  }
  animate(dt) {
    this.time += dt; const { stage } = this.env, o = this.robot.o, narrow = stage.wide < 11, home = V(narrow ? -stage.wide * .2 : -stage.wide * .27, narrow ? 1 : -.4, 0); this.hitBy = Math.max(0, this.hitBy - dt * 1.6); const s = stage.wide < 11 ? .62 : 1; o.scale.setScalar(o.userData.k ||= o.scale.x).multiplyScalar(s);
    const pump = this.phase === 'count' ? Math.abs(Math.cos(clamp(this.t, 0, 2.25) / .75 * Math.PI)) : 0, idle = Math.sin(this.time * 1.3) * .06, k = 1 - Math.exp(-dt * 16); this.lift = (this.lift || 0) + (pump - (this.lift || 0)) * k;
    o.position.set(home.x + rand(-1, 1) * .16 * this.hitBy, home.y - .7 + this.lift * 1.5 + idle * 2, 0); this.turn = (this.turn ?? 1.7) + ((this.phase === 'count' ? 1.35 : 1.72) - (this.turn ?? 1.7)) * (1 - Math.exp(-dt * 9)); o.rotation.set(idle * .8, this.turn + idle, -.12 + (this.phase === 'count' ? -.3 * this.lift : 0) + rand(-.12, .12) * this.hitBy);
    this.robot.update(dt); this.rim.position.set(home.x - 3, home.y + 1, 3); this.fill.position.set(home.x + 3.4, home.y + 3, 3.4); this.aura.position.set(home.x, home.y, -2); this.aura.material.uniforms.k.value = .5 + .2 * Math.sin(this.time * 2) + this.hitBy;
    if (this.won && this.hitBy > .1 && Math.random() < dt * 24) this.smoke.add({ x: o.position.x + rand(-1, 1), y: o.position.y + rand(-1, 1.5), z: 1, vy: rand(.8, 2), vx: rand(-.4, .4), w: 2.2, h: 2.2, grow: .9, time: 1.2, alpha: .5, tone: [.35, .33, .32] }); if (Math.random() < dt * 1.5) this.sparks.burst(o.position.clone().add(V(rand(-1, 1), rand(-2, 2), .6)), 5, { speed: 3, color: hdr('#ffb04a', 6), life: .35, g: 8 });
    for (const q of [this.sparks, this.smoke, this.bolts]) q.update(dt);
  }
  draw(g) {
    const { w, h } = this.env, x = w * (w < h ? .5 : .62);
    if (this.phase === 'count') { const n = Math.max(1, 3 - Math.max(0, this.beat)), k = 1 - (this.t % .75) / .75; g.save(); g.translate(w * .5, h * .42); g.rotate(-.05); g.scale(1 + .5 * k ** 4, 1 + .5 * k ** 4); g.globalAlpha = Math.min(1, k * 3); text(g, String(n), 0, 0, Math.min(230, h * .3)); g.restore(); text(g, 'Make your hand ready', w / 2, h * .8, 30); }
    else if (this.phase === 'read') { const k = Math.min(1, this.t * 8); g.save(); g.translate(x, h * .2); g.scale(1.6 - .6 * k, 1.6 - .6 * k); text(g, 'Show!', 0, 0, Math.min(150, h * .2), C.sun); g.restore(); }
    else { const k = Math.min(1, this.t * 6); g.save(); g.translate(w / 2, h * .19); g.scale(.7 + .3 * k, .7 + .3 * k); g.globalAlpha = k; text(g, this.result, 0, 0, Math.min(72, w * .06), this.color); g.restore(); if (this.yours) { text(g, `Robot: ${this.theirs}`, w * .23, h * .9, 28); text(g, `You: ${this.yours}`, w * .77, h * .9, 28); } }
  }
}
export default { id: 'rps', title: 'Rock Paper Scissors', blurb: 'First to three rounds beats the robot hand.', bg: '#f6b81a', fg: '#1d1712', dim: .25, timed: true, assets: ['rps/hand', 'fx/puff.webp'], create: env => new RPS(env) };
