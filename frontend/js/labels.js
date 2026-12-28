// The printed label art: flat inks, with the black plate slightly out of register.
import { poseHand } from './hands.js';

export const INK = { key: '#1d1712', paper: '#ffffff', vermilion: '#d8391a', mustard: '#f6b81a', green: '#0b6549', blue: '#2747b0', pink: '#f8a9be', ice: '#94c9ec', leaf: '#3aa35b' };
const TAU = Math.PI * 2;

function circle(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = fill; g.fill(); }
function poly(g, pts, fill) { g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fillStyle = fill; g.fill(); }
function line(g, pts, color, width) { g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x, y)); g.strokeStyle = color; g.lineWidth = width; g.lineCap = g.lineJoin = 'round'; g.stroke(); }

function silhouette(g, p, grow, color) {
  g.strokeStyle = g.fillStyle = color; g.lineCap = g.lineJoin = 'round';
  g.beginPath(); for (const i of [0, 1, 2, 5, 9, 13, 17]) g.lineTo(p[i].x, p[i].y); g.closePath(); g.lineWidth = .3 + grow; g.fill(); g.stroke();
  g.beginPath(); g.moveTo(p[0].x, p[0].y); g.lineTo(p[0].x, p[0].y + 3); g.lineWidth = .62 + grow; g.stroke();
  for (const c of [[17, 18, 19, 20], [13, 14, 15, 16], [9, 10, 11, 12], [5, 6, 7, 8]]) { g.beginPath(); for (const i of c) g.lineTo(p[i].x, p[i].y); g.lineWidth = .215 + grow; g.stroke(); }
  g.beginPath(); for (const i of [1, 2, 3, 4]) g.lineTo(p[i].x, p[i].y); g.lineWidth = .25 + grow; g.stroke();
}
// A solid drawn hand. x, y is the wrist; s is the palm length.
export function printHand(g, pose, x, y, s, { fill = INK.paper, turn = 0, flip = 1, key = INK.key, cuff = INK.vermilion } = {}) {
  const p = poseHand(pose), bent = i => !pose[i + 1];
  g.save(); g.translate(x, y); g.rotate(turn); g.scale(s * flip, s);
  silhouette(g, p, .11, key);
  g.translate(.035, .03);                       // the colour plate, a little off
  silhouette(g, p, 0, fill);
  if (cuff) { g.fillStyle = cuff; g.fillRect(-.4, .42, .8, 3); g.fillStyle = key; g.fillRect(-.43, .4, .86, .07); }
  g.translate(-.035, -.03);
  g.strokeStyle = key; g.lineWidth = .05; g.lineCap = 'round';
  [5, 9, 13, 17].forEach((k, i) => {
    if (bent(i)) { const q = p[k]; g.beginPath(); g.moveTo(q.x - .1, q.y - .19); g.quadraticCurveTo(q.x - .12, q.y + .26, q.x + .01, q.y + .27); g.quadraticCurveTo(q.x + .12, q.y + .26, q.x + .11, q.y - .14); g.stroke(); }
    else for (const j of [1, 2]) { const q = p[k + j]; g.beginPath(); g.moveTo(q.x - .06, q.y); g.lineTo(q.x + .05, q.y + .01); g.stroke(); }
  });
  if (!pose[0]) { g.beginPath(); g.moveTo(-.4, -.3); g.quadraticCurveTo(-.2, -.46, .06, -.58); g.stroke(); }
  else { g.beginPath(); g.moveTo(-.33, -.5); g.quadraticCurveTo(-.05, -.42, -.12, .02); g.stroke(); }
  g.restore();
}
function dots(g, x, y, w, h, gap, color, size) {
  g.fillStyle = color; g.beginPath();
  for (let r = 0, yy = y; yy < y + h; yy += gap * .87, r++) for (let xx = x + (r % 2) * gap / 2; xx < x + w; xx += gap) { const q = size(xx, yy) * gap; if (q > .3) { g.moveTo(xx + q, yy); g.arc(xx, yy, q, 0, TAU); } }
  g.fill();
}

const ART = {
  anime(g, w, h) {
    const x = w * .72, y = h * .54, R = w + h;
    for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + .07, t = i % 2 ? .055 : .085; poly(g, [[x, y], [x + Math.cos(a - t) * R, y + Math.sin(a - t) * R], [x + Math.cos(a + t) * R, y + Math.sin(a + t) * R]], INK.vermilion); }
    const star = (r, k, fill, o) => poly(g, Array.from({ length: 26 }, (_, i) => { const a = i / 26 * TAU, q = i % 2 ? r * k : r * (1 + .16 * Math.sin(i * 5)); return [x + o + Math.cos(a) * q * 1.25, y + o + Math.sin(a) * q]; }), fill);
    star(h * .58, .74, INK.key, 0); star(h * .535, .74, INK.mustard, h * .012);
    printHand(g, [0, 0, 0, 0, 0], x, h * .93, h * .5, { cuff: INK.blue });
  },
  fruit(g, w, h) {
    const slice = (x, y, r, a, open) => {
      g.save(); g.translate(x, y); g.rotate(a); const half = (q, c, o = 0) => { g.beginPath(); g.arc(o, o, q, 0, Math.PI); g.closePath(); g.fillStyle = c; g.fill(); };
      half(r * 1.05, INK.key); half(r * .98, INK.leaf, r * .015); half(r * .86, INK.paper); half(r * .76, open, r * .03);
      for (let i = 0; i < 5; i++) { const q = .35 + i * .61; g.save(); g.rotate(q); g.beginPath(); g.ellipse(r * .5, 0, r * .085, r * .045, 0, 0, TAU); g.fillStyle = INK.key; g.fill(); g.restore(); } g.restore();
    };
    const r = Math.min(w * .43, h * .23); slice(w * .6, h * .34, r, 2.72, '#ff7a5c'); slice(w * .66, h * .43, r, -.42, '#ff7a5c');
    line(g, [[-10, h * .56], [w * 1.05, h * .21]], INK.paper, Math.max(4, w * .025));
    for (const [x, y, q] of [[.2, .27, .03], [.12, .38, .02], [.88, .56, .028], [.3, .56, .018]]) circle(g, w * x, h * y, w * q, INK.mustard);
    printHand(g, [0, 1, 0, 0, 0], w * .72, h * .93, Math.min(w * .3, h * .16), { turn: -.5, cuff: INK.mustard });
  },
  synth(g, w, h) {
    const colors = [INK.mustard, INK.pink, INK.paper, INK.ice, INK.vermilion], hit = 2;
    colors.forEach((c, i) => { const x = w * (.14 + i * .18), pts = []; for (let y = h * .2; y <= h * .8; y += 4) pts.push([x + (i === hit ? Math.sin(y / h * 60) * w * .05 * Math.sin((y / h - .2) / .6 * Math.PI) : 0), y]); line(g, pts, INK.key, w * .05); g.save(); g.translate(w * .008, h * .003); line(g, pts, c, w * .026); g.restore(); circle(g, x, h * .8, w * .045, INK.key); circle(g, x + 1, h * .8 + 1, w * .028, c); });
    printHand(g, [1, 1, 0, 0, 1], w * .55, h * .72, Math.min(w * .36, h * .2), { turn: .16, cuff: INK.vermilion });
  },
  space(g, w, h) {
    for (let i = 0; i < 34; i++) { const x = (i * 71 % 97) / 97 * w, y = (i * 37 % 89) / 89 * h; if (y < h * .28 && x < w * .8) continue; circle(g, x, y, 1 + i % 3, INK.paper); }
    circle(g, w * .93, h * .76, h * .27, INK.vermilion); dots(g, w * .6, h * .45, w * .45, h * .6, h * .032, INK.key, (x, y) => Math.hypot(x - w * .93, y - h * .76) < h * .265 ? Math.max(0, (x - w * .82) / w) * 1.6 : 0);
    g.save(); g.translate(w * .5, h * .53); g.rotate(.45); const u = h * .2;
    poly(g, [[-.3 * u, .7 * u], [0, 1.75 * u], [.3 * u, .7 * u]], INK.mustard); poly(g, [[0, -1.25 * u], [.42 * u, 0], [1.05 * u, .85 * u], [0, .55 * u], [-1.05 * u, .85 * u], [-.42 * u, 0]], INK.paper); poly(g, [[0, -1.25 * u], [.42 * u, 0], [1.05 * u, .85 * u], [0, .55 * u]], INK.ice); circle(g, 0, -.1 * u, .19 * u, INK.key); g.restore();
  },
  rps(g, w, h) {
    const s = Math.min(h * .24, w * .165); printHand(g, [0, 0, 0, 0, 0], w * .2, h * .7, s, { turn: -.2, cuff: INK.green }); printHand(g, [1, 1, 1, 1, 1], w * .78, h * .7, s, { turn: .22, cuff: INK.blue, flip: -1 }); printHand(g, [0, 1, 1, 0, 0], w * .5, h * .72, s * 1.06, { cuff: INK.vermilion });
  },
  lab(g, w, h) {
    const x = w * .72, y = h * .97, R = h * .8; circle(g, x, y, R, INK.key); circle(g, x + 3, y + 3, R * .96, INK.mustard);
    for (let d = -90; d <= 90; d += 5) { const a = d * Math.PI / 180, k = d % 30 ? d % 10 ? .92 : .88 : .8; line(g, [[x + Math.sin(a) * R * .95, y - Math.cos(a) * R * .95], [x + Math.sin(a) * R * k, y - Math.cos(a) * R * k]], INK.key, d % 30 ? 2 : 4); }
    const a = .42; line(g, [[x, y], [x + Math.sin(a) * R * 1.12, y - Math.cos(a) * R * 1.12]], INK.vermilion, 6); printHand(g, [1, 1, 1, 1, 1], x, y, h * .33, { turn: a, cuff: null });
  },
  draw(g, w, h) {
    const pts = []; for (let t = 0; t <= 1; t += .008) pts.push([w * (.45 + .33 * t) + Math.sin(t * 21) * w * .07, h * (.56 - .13 * t) - Math.cos(t * 21) * h * .2]);
    line(g, pts, INK.vermilion, h * .062); const [x, y] = pts[pts.length - 1], s = h * .27;
    printHand(g, [0, 1, 0, 0, 0], x + s * 1.18, y + s * 1.42, s, { turn: -.42, fill: INK.pink, cuff: INK.blue });
  },
  hockey(g, w, h) {
    g.lineWidth = h * .025; g.strokeStyle = INK.paper; g.beginPath(); g.moveTo(w * .47, 0); g.lineTo(w * .47, h); g.moveTo(w * .47 + h * .27, h * .5); g.arc(w * .47, h * .5, h * .27, 0, TAU); g.stroke();
    for (let i = 0; i < 4; i++) line(g, [[w * (.14 + i * .025), h * (.43 + i * .07)], [w * (.29 + i * .012), h * (.45 + i * .055)]], INK.key, h * .018);
    const disc = (x, y, r, c) => { g.beginPath(); g.ellipse(x, y + r * .3, r, r * .8, 0, 0, TAU); g.fillStyle = INK.key; g.fill(); g.beginPath(); g.ellipse(x + 2, y + 2, r * .95, r * .75, 0, 0, TAU); g.fillStyle = c; g.fill(); };
    disc(w * .38, h * .55, h * .13, INK.vermilion); disc(w * .73, h * .55, h * .31, INK.mustard); disc(w * .73, h * .46, h * .16, INK.vermilion); printHand(g, [0, 0, 0, 0, 0], w * .755, h * .62, h * .3, { turn: -.35, cuff: INK.blue });
  },
};

export function paint(canvas, id) {
  const box = canvas.getBoundingClientRect(); if (box.width < 2) return;
  const k = Math.min(devicePixelRatio || 1, 2); canvas.width = box.width * k; canvas.height = box.height * k;
  const g = canvas.getContext('2d'); g.scale(k, k); ART[id](g, box.width, box.height);
}
