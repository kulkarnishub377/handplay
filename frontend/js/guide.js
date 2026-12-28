// The "How to play" cards: a moving picture for each move, and a tick when the camera sees you do it.
import { calm } from './fx.js';

const any = test => f => f.list.some(test);
const is = (...names) => any(h => names.includes(h.gesture));
export const SEEN = {
  open: is('open', 'four'), fist: is('fist'), point: is('point'), peace: is('peace'), three: is('three'), rock: is('rock'), ok: is('ok', 'pinch'), gun: is('gun'), call: is('call'), up: is('thumbs_up'), down: is('thumbs_down'),
  tilt: any(h => Math.abs(h.roll) > 25), move: any(h => h.gesture === 'open' && h.speed > 250), swipe: any(h => h.speed > 1100), curl: any(h => h.fingers?.some(Boolean) && h.fingers.some(x => !x)),
  two: f => f.list.length > 1, twofists: f => f.list.filter(h => h.gesture === 'fist').length > 1, cross: f => f.list.length > 1 && f.list.every(h => h.gesture === 'point'),
  mouth: f => f.face.some(x => x.jaw > .28), shut: f => f.face.some(x => x.jaw < .1), head: f => f.face.some(x => Math.abs(x.yaw) > .25), hold: is('point'),
  arms: f => f.pose.length > 16 && Math.abs(f.pose[13][1] - f.pose[11][1]) < .14 && Math.abs(f.pose[14][1] - f.pose[12][1]) < .14,
};
const COLS = 4, ROWS = 3, FRAMES = COLS * ROWS, pictures = new Map();
const sheet = name => { if (!pictures.has(name)) { const i = new Image(); i.src = `assets/moves/${name}.webp`; pictures.set(name, i); } return pictures.get(name); };

export class Guide {
  constructor(info) {
    this.t = 0; this.cards = []; this.before = {};
    const make = (tag, text, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
    const list = make('ul', '', 'moves'); list.style.setProperty('--n', info.moves.length);
    for (const [pic, title, what] of info.moves) {
      const li = make('li'), c = make('canvas'); c.width = c.height = 200; c.setAttribute('aria-hidden', 'true'); li.append(c, make('strong', title), make('span', what)); list.append(li); this.cards.push({ li, g: c.getContext('2d'), pic, image: sheet(pic), n: -1 });
    }
    const side = make('div', '', 'rules');
    if (info.score.length) { const dl = make('dl'); for (const [k, v] of info.score) { const d = make('div'); d.append(make('dt', k), make('dd', v)); dl.append(d); } side.append(dl); }
    for (const t of info.tips) side.append(make('p', t));
    this.nodes = [list, side];
  }
  update(dt, feed) {
    this.t += dt;
    for (const c of this.cards) {
      const n = calm.matches ? 6 : Math.floor(this.t * 9) % FRAMES;
      if (n !== c.n && c.image.complete && c.image.naturalWidth) { const s = c.image.naturalWidth / COLS; c.n = n; c.g.clearRect(0, 0, 200, 200); c.g.drawImage(c.image, n % COLS * s, Math.floor(n / COLS) * s, s, s, 0, 0, 200, 200); }
      if (!c.done && this.seen(c.pic, feed)) { c.done = true; c.li.classList.add('done'); }
    }
  }
  seen(pic, feed) {
    if (pic === 'release') { const now = SEEN.fist(feed), was = this.before.fist; if (now) this.before.fist = this.t; return !now && was !== undefined && this.t - was < .6 && SEEN.open(feed); }
    if (pic === 'wipe') return feed.face.length > 0 && feed.list.some(h => { const o = feed.face[0].oval?.[0], c = feed.face[0].oval?.[18]; return o && c && Math.hypot(h.norm[9][0] - (o[0] + c[0]) / 2, h.norm[9][1] - (o[1] + c[1]) / 2) < .14; });
    return !!SEEN[pic]?.(feed);
  }
}
