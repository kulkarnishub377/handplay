import { C, disc, drawHand, TAU } from '../fx.js';
import { dist } from '../hands.js';

const COLORS = [['Chalk', C.chalk], ['Yellow', C.sun], ['Red', C.coral], ['Green', C.sea], ['Blue', C.sky], ['Pink', C.rose]];
class Draw {
  constructor(env) {
    this.env = env; this.color = C.sun; this.wide = 10; this.pens = new Map(); this.paper = document.createElement('canvas'); this.resize(); this.tools();
    env.hint('One finger draws.  Two fingers move without drawing.  Fist erases.');
  }
  resize() {
    const old = this.paper, next = document.createElement('canvas'); next.width = this.env.w; next.height = this.env.h;
    if (old.width && old.height) next.getContext('2d').drawImage(old, 0, 0, next.width, next.height);
    this.paper = next; this.ink = next.getContext('2d'); this.ink.lineCap = this.ink.lineJoin = 'round'; this.pens.clear();
  }
  tools() {
    this.env.tools([...COLORS.map(([label, color]) => ({ label, color, on: this.color === color, action: () => { this.color = color; this.tools(); } })),
      { label: `Brush ${this.wide}`, action: () => { this.wide = { 5: 10, 10: 22, 22: 5 }[this.wide]; this.tools(); } },
      { label: 'Clear', action: () => this.ink.clearRect(0, 0, this.paper.width, this.paper.height) }, { label: 'Save', action: () => this.save() }]);
  }
  save() {
    const out = document.createElement('canvas'); out.width = this.paper.width; out.height = this.paper.height; const q = out.getContext('2d');
    q.fillStyle = C.ink; q.fillRect(0, 0, out.width, out.height); q.drawImage(this.paper, 0, 0);
    out.toBlob(blob => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'handplay-drawing.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); });
  }
  update() {
    for (const id of this.pens.keys()) if (!this.env.hands.some(h => h.id === id)) this.pens.delete(id);
    for (const hand of this.env.hands) {
      const p = { x: hand.tip.x, y: hand.tip.y }, old = this.pens.get(hand.id), ink = this.ink;
      const overButtons = document.elementFromPoint(p.x, p.y)?.closest('[data-hand]');
      if ((hand.gesture === 'point' || hand.gesture === 'gun') && !overButtons) {
        ink.globalCompositeOperation = 'source-over'; ink.strokeStyle = this.color; ink.lineWidth = this.wide;
        if (!old) this.pens.set(hand.id, { ...p, mx: p.x, my: p.y });
        else if (dist(p, old) > 1.5) { const mx = (old.x + p.x) / 2, my = (old.y + p.y) / 2; ink.beginPath(); ink.moveTo(old.mx, old.my); ink.quadraticCurveTo(old.x, old.y, mx, my); ink.stroke(); this.pens.set(hand.id, { ...p, mx, my }); }
      } else {
        this.pens.delete(hand.id);
        if (hand.gesture === 'fist') { ink.globalCompositeOperation = 'destination-out'; disc(ink, hand.palm.x, hand.palm.y, hand.size * .7, '#000'); }
      }
    }
  }
  draw(g) {
    g.drawImage(this.paper, 0, 0, this.env.w, this.env.h);
    for (const hand of this.env.hands) {
      drawHand(g, hand.pts, { color: C.chalk, width: 2, alpha: .3, joints: false });
      if (hand.gesture === 'fist') { g.strokeStyle = C.coral; g.lineWidth = 3; g.beginPath(); g.arc(hand.palm.x, hand.palm.y, hand.size * .7, 0, TAU); g.stroke(); }
      else disc(g, hand.tip.x, hand.tip.y, this.wide / 2 + 4, this.color);
    }
  }
}
export default { id: 'draw', title: 'Air Draw', blurb: 'Paint with one finger, erase with a fist.', bg: '#ffffff', fg: '#1d1712', dim: 0.4, create: env => new Draw(env) };
