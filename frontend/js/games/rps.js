import { C, text, drawHand, pick, disc, TAU } from '../fx.js';
import { printHand } from '../labels.js';

const POSE = { rock: [0, 0, 0, 0, 0], paper: [1, 1, 1, 1, 1], scissors: [0, 1, 1, 0, 0] };
const BEATS = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
const READ = { fist: 'rock', open: 'paper', four: 'paper', peace: 'scissors' };
class RPS {
  constructor(env) { this.env = env; this.you = 0; this.cpu = 0; this.streak = 0; this.score = 0; this.start(); }
  start() { this.phase = 'count'; this.t = 0; this.beat = -1; this.yours = this.theirs = null; this.votes = {}; }
  update(dt) {
    const { env } = this;
    this.t += dt;
    if (this.phase === 'count') {
      const beat = Math.floor(this.t / .75);
      if (beat !== this.beat && beat < 3) { this.beat = beat; env.sfx.beat(); }
      if (this.t > 2.25) { this.phase = 'read'; this.t = 0; }
    } else if (this.phase === 'read') {
      const move = READ[env.hands[0]?.raw];
      // The first moments are ignored so the hand can finish changing shape.
      if (move && this.t > .25) this.votes[move] = (this.votes[move] || 0) + dt;
      if (this.t > .8) this.judge();
    } else if (this.t > 2.2) {
      if (this.you >= 3 || this.cpu >= 3) env.finish({ title: this.you >= 3 ? 'You win the match' : 'The computer wins', score: this.score, note: `Rounds: you ${this.you}, computer ${this.cpu}` });
      else this.start();
    }
    env.hud({ You: this.you, Computer: this.cpu, Score: this.score });
  }
  judge() {
    const top = Object.entries(this.votes).sort((a, b) => b[1] - a[1])[0];
    this.phase = 'show'; this.t = 0;
    if (!top) { this.result = 'No clear move. Try again.'; this.color = C.soft; return; }
    this.yours = top[0]; this.theirs = pick(Object.keys(POSE));
    if (this.yours === this.theirs) { this.result = 'Draw'; this.color = C.chalk; }
    else if (BEATS[this.yours] === this.theirs) {
      this.you++; this.score += 100 + 50 * this.streak++; this.result = 'You win the round'; this.color = C.sun; this.env.sfx.good();
      this.env.fx.burst(this.env.w * .5, this.env.h * .45, 70, { speed: 700, color: C.sun, g: 500 });
    } else { this.cpu++; this.streak = 0; this.result = 'Computer wins the round'; this.color = C.coral; this.env.sfx.bad(); }
  }
  draw(g) {
    const { w, h } = this.env, s = Math.min(w * .15, h * .185);
    for (const hand of this.env.hands) drawHand(g, hand.pts, { color: C.sun, width: 3, alpha: this.phase === 'show' ? .25 : .9 });
    const show = (pose, x, color, label) => { g.save(); g.beginPath(); g.rect(x - s * 1.4, 0, s * 2.8, h * .72); g.clip(); printHand(g, pose, x, h * .62, s, { cuff: color }); g.restore(); text(g, label, x, h * .77, 30); };
    if (this.phase === 'count') {
      const k = 1 - (this.t % .75) / .75;
      disc(g, w / 2, h * .45, 90 + 40 * k, C.ink + 'cc'); g.strokeStyle = C.sea; g.lineWidth = 10; g.beginPath(); g.arc(w / 2, h * .45, 90 + 40 * k, -TAU / 4, -TAU / 4 + TAU * k); g.stroke();
      text(g, String(Math.max(1, 3 - this.beat)), w / 2, h * .45 + 5, 120); text(g, 'Get ready', w / 2, h * .74, 34, C.chalk);
    } else if (this.phase === 'read') text(g, 'Show!', w / 2, h * .45, 150, C.sun);
    else {
      if (this.yours) { show(POSE[this.theirs], w * .3, C.coral, `Computer: ${this.theirs}`); show(POSE[this.yours], w * .7, C.sun, `You: ${this.yours}`); }
      text(g, this.result, w / 2, h * .17, Math.min(62, w * .07), this.color);
    }
    this.env.fx.draw(g);
  }
}
export default { id: 'rps', title: 'Rock Paper Scissors', blurb: 'First to three rounds against the computer.', bg: '#f6b81a', fg: '#1d1712', dim: 0.2,
  how: ['Wait for the count, then hold your move when you see "Show!".', 'Fist is rock, open hand is paper, two fingers is scissors.', 'The computer picks at random. Winning streaks score more.'], create: env => new RPS(env) };
