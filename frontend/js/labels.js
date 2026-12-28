// The printed label art: flat inks, with the black plate slightly out of register.
import { poseHand } from './hands.js';
import { drawMask, CALM } from './masks.js';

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
    const colors = [INK.mustard, INK.pink, INK.paper, INK.ice, INK.vermilion], hit = 2, top = h * (h < w * 1.7 ? .33 : .2);
    colors.forEach((c, i) => { const x = w * (.14 + i * .18), pts = []; for (let y = top; y <= h * .8; y += 4) pts.push([x + (i === hit ? Math.sin(y / h * 60) * w * .05 * Math.sin((y / h - .2) / .6 * Math.PI) : 0), y]); line(g, pts, INK.key, w * .05); g.save(); g.translate(w * .008, h * .003); line(g, pts, c, w * .026); g.restore(); circle(g, x, h * .8, w * .045, INK.key); circle(g, x + 1, h * .8 + 1, w * .028, c); });
    printHand(g, [1, 1, 0, 0, 1], w * .55, h * .72, Math.min(w * .36, h * .2), { turn: .16, cuff: INK.vermilion });
  },
  space(g, w, h) {
    for (let i = 0; i < 34; i++) { const x = (i * 71 % 97) / 97 * w, y = (i * 37 % 89) / 89 * h; if (y < h * .28 && x < w * .8) continue; circle(g, x, y, 1 + i % 3, INK.paper); }
    circle(g, w * .93, h * .76, h * .27, INK.vermilion); dots(g, w * .6, h * .45, w * .45, h * .6, h * .032, INK.key, (x, y) => Math.hypot(x - w * .93, y - h * .76) < h * .265 ? Math.max(0, (x - w * .82) / w) * 1.6 : 0);
    g.save(); g.translate(w * .5, h * .53); g.rotate(.45); const u = Math.min(h * .2, w * .26);
    poly(g, [[-.3 * u, .7 * u], [0, 1.75 * u], [.3 * u, .7 * u]], INK.mustard); poly(g, [[0, -1.25 * u], [.42 * u, 0], [1.05 * u, .85 * u], [0, .55 * u], [-1.05 * u, .85 * u], [-.42 * u, 0]], INK.paper); poly(g, [[0, -1.25 * u], [.42 * u, 0], [1.05 * u, .85 * u], [0, .55 * u]], INK.ice); circle(g, 0, -.1 * u, .19 * u, INK.key); g.restore();
  },
  rps(g, w, h) {
    if (w < h) {   // tall label: one above two
      const t = w * .19; printHand(g, [0, 1, 1, 0, 0], w * .5, h * .67, t, { cuff: INK.vermilion }); printHand(g, [0, 0, 0, 0, 0], w * .2, h * .74, t, { turn: -.15, cuff: INK.green }); printHand(g, [1, 1, 1, 1, 1], w * .79, h * .74, t, { turn: .15, cuff: INK.blue, flip: -1 }); return;
    }
    const s = Math.min(h * .24, w * .165); printHand(g, [0, 0, 0, 0, 0], w * .2, h * .7, s, { turn: -.2, cuff: INK.green }); printHand(g, [1, 1, 1, 1, 1], w * .78, h * .7, s, { turn: .22, cuff: INK.blue, flip: -1 }); printHand(g, [0, 1, 1, 0, 0], w * .5, h * .72, s * 1.06, { cuff: INK.vermilion });
  },
  lab(g, w, h) {
    const tall = w < h, x = w * (tall ? .5 : .72), y = h * (tall ? .8 : .97), R = tall ? w * .62 : h * .8; circle(g, x, y, R, INK.key); circle(g, x + 3, y + 3, R * .96, INK.mustard);
    for (let d = -90; d <= 90; d += 5) { const a = d * Math.PI / 180, k = d % 30 ? d % 10 ? .92 : .88 : .8; line(g, [[x + Math.sin(a) * R * .95, y - Math.cos(a) * R * .95], [x + Math.sin(a) * R * k, y - Math.cos(a) * R * k]], INK.key, d % 30 ? 2 : 4); }
    const a = .42; line(g, [[x, y], [x + Math.sin(a) * R * 1.12, y - Math.cos(a) * R * 1.12]], INK.vermilion, 6); printHand(g, [1, 1, 1, 1, 1], x, y, R * .41, { turn: a, cuff: null });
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

// ---- drawings shared with the games ----
export function sky(g, w, h, kind) {
  if (kind === 1) {
    g.fillStyle = INK.mustard; g.fillRect(0, 0, w, h); circle(g, w / 2, h * .5, h * .36, INK.vermilion);
    for (let i = 0; i < 4; i++) { g.fillStyle = INK.mustard; g.fillRect(0, h * (.52 + i * .07), w, h * (.008 + i * .007)); }
    poly(g, [[0, h * .82], [w * .2, h * .6], [w * .36, h * .76], [w * .55, h * .64], [w * .78, h * .8], [w, h * .58], [w, h], [0, h]], INK.key);
  } else {
    g.fillStyle = INK.blue; g.fillRect(0, 0, w, h); circle(g, w * .78, h * .25, h * .13, INK.paper); circle(g, w * .8, h * .23, h * .115, INK.blue);
    for (let i = 0; i < 50; i++) circle(g, (i * 71 % 97) / 97 * w, (i * 37 % 89) / 89 * h * .7, 1 + i % 3, INK.paper);
    for (let i = 0; i < 9; i++) { const x = i * w / 9, t = h * (.55 + (i * 5 % 7) * .045); g.fillStyle = INK.key; g.fillRect(x, t, w / 9 + 1, h); g.fillStyle = INK.mustard; for (let k = 0; k < 8; k++) if ((i * 3 + k * 5) % 4) g.fillRect(x + w * (.018 + k % 2 * .04), t + h * (.04 + Math.floor(k / 2) * .07), w * .018, h * .03); }
  }
}
// Food, drawn inside a circle of radius 1.
export function drawFood(g, kind) {
  g.lineJoin = g.lineCap = 'round';
  const both = (fill, build, edge = .16) => { g.beginPath(); build(); g.strokeStyle = INK.key; g.lineWidth = edge; g.stroke(); g.fillStyle = fill; g.fill(); };
  if (kind === 'onigiri') { both(INK.paper, () => { g.moveTo(0, -.8); g.lineTo(.82, .62); g.lineTo(-.82, .62); g.closePath(); }, .5); g.beginPath(); g.moveTo(0, -.8); g.lineTo(.82, .62); g.lineTo(-.82, .62); g.closePath(); g.strokeStyle = INK.paper; g.lineWidth = .32; g.stroke(); g.fillStyle = INK.green; g.fillRect(-.38, .18, .76, .6); }
  else if (kind === 'sushi') { both(INK.paper, () => g.ellipse(0, .28, .88, .42, 0, 0, TAU)); both('#ff7a5c', () => { g.moveTo(-1, .12); g.quadraticCurveTo(-.7, -.6, 0, -.55); g.quadraticCurveTo(.8, -.6, 1, .12); g.quadraticCurveTo(0, -.12, -1, .12); }); g.strokeStyle = INK.paper; g.lineWidth = .09; for (const x of [-.5, -.05, .4]) { g.beginPath(); g.moveTo(x, -.4); g.lineTo(x + .14, -.08); g.stroke(); } }
  else if (kind === 'dango') { g.strokeStyle = INK.key; g.lineWidth = .16; g.beginPath(); g.moveTo(0, -1.1); g.lineTo(0, 1.25); g.stroke(); [[-.68, INK.pink], [0, INK.paper], [.68, INK.leaf]].forEach(([y, c]) => both(c, () => g.arc(0, y, .4, 0, TAU))); }
  else if (kind === 'berry') { both(INK.vermilion, () => { g.moveTo(0, .95); g.bezierCurveTo(-1.3, .1, -.9, -.75, 0, -.5); g.bezierCurveTo(.9, -.75, 1.3, .1, 0, .95); }); both(INK.leaf, () => { g.moveTo(-.6, -.62); g.lineTo(0, -.25); g.lineTo(.6, -.62); g.lineTo(.12, -.66); g.lineTo(0, -1); g.lineTo(-.12, -.66); g.closePath(); }, .1); for (const [x, y] of [[-.35, 0], [.05, .1], [.42, -.02], [-.15, .45], [.22, .5]]) circle(g, x, y, .06, INK.mustard); }
  else { both(INK.vermilion, () => { g.moveTo(-.3, -.55); g.quadraticCurveTo(-.45, .5, .75, .95); g.quadraticCurveTo(.5, .2, .35, -.55); g.closePath(); }); both(INK.leaf, () => { g.ellipse(.03, -.6, .4, .18, 0, 0, TAU); }, .12); g.strokeStyle = INK.key; g.lineWidth = .14; g.beginPath(); g.moveTo(.03, -.75); g.quadraticCurveTo(.05, -1.05, -.2, -1.1); g.stroke(); }
}
// A person from the waist up. arms: angles from straight down, [right upper, right fore, left upper, left fore].
export function figure(g, x, y, s, arms, shirt = INK.vermilion) {
  g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = g.lineJoin = 'round';
  const limb = (grow, c1, c2) => { for (const [side, a, b] of [[1, arms[0], arms[1]], [-1, arms[2], arms[3]]]) { const p = Math.PI / 180, sx = side * .5, ex = sx + side * Math.sin(a * p) * .72, ey = Math.cos(a * p) * .72, hx = ex + side * Math.sin(b * p) * .68, hy = ey + Math.cos(b * p) * .68;
    for (const [q, c, r] of [[[[ex, ey], [hx, hy]], c2, .24], [[[sx, 0], [ex, ey]], c1, .32]]) line(g, q, c, r + grow); circle(g, hx, hy, .17 + grow / 2, c2); } };
  const body = (grow, c, skin) => { poly(g, [[-.5, 0], [.5, 0], [.42, 2.4], [-.42, 2.4]], c); line(g, [[-.5, 0], [.5, 0], [.42, 2.4], [-.42, 2.4], [-.5, 0]], c, .3 + grow); circle(g, 0, -.72, .42 + grow / 2, skin); };
  body(.16, INK.key, INK.key); limb(.16, INK.key, INK.key); g.translate(.03, .025); body(0, shirt, INK.paper); limb(0, shirt, INK.paper); g.fillStyle = INK.key; g.beginPath(); g.arc(0, -.78, .43, Math.PI, 0); g.fill(); g.restore();
}
function bust(g, x, y, s, fill, line2 = INK.key) {
  for (const [o, c, d] of [[.1, INK.key, 0], [0, fill, .03]]) { g.save(); g.translate(x + d * s, y + d * s); g.scale(s, s); g.lineJoin = 'round'; g.fillStyle = g.strokeStyle = c; g.lineWidth = o * 2 + .01; g.beginPath(); g.arc(0, -1, .5, 0, TAU); g.moveTo(-1.05, 1); g.quadraticCurveTo(-1.05, -.25, -.25, -.35); g.lineTo(.25, -.35); g.quadraticCurveTo(1.05, -.25, 1.05, 1); g.closePath(); g.fill(); g.stroke(); g.restore(); }
  g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = line2; g.fillRect(-.52, -1.3, 1.08, .2); g.beginPath(); g.arc(-.17, -.96, .055, 0, TAU); g.arc(.23, -.96, .055, 0, TAU); g.fill(); g.restore();
}
Object.assign(ART, {
  clones(g, w, h) {
    const s = h * .3, x = w * .62; for (const [cx, cy, r] of [[.38, .82, .2], [.9, .8, .24], [.72, .3, .12], [.5, .4, .1]]) { circle(g, w * cx, h * cy, h * r + 4, INK.key); circle(g, w * cx + 2, h * cy + 2, h * r, INK.paper); }
    bust(g, x - s * 1.5, h * .75, s * .72, INK.ice); bust(g, x + s * 1.6, h * .75, s * .72, INK.pink); bust(g, x - s * .8, h * .82, s * .86, INK.mustard); bust(g, x + s * .85, h * .82, s * .86, INK.leaf); bust(g, x, h * .95, s, INK.paper, INK.vermilion);
    printHand(g, [0, 1, 1, 0, 0], x + s * .1, h * 1.02, s * .5, { fill: INK.paper, cuff: INK.vermilion });
  },
  masks(g, w, h) {
    const u = h * .245, put = (k, x, y, s, a, e) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); drawMask(g, k, { ...CALM, ...e }); g.restore(); };
    put('cat', w * .44, h * .62, u * .72, -.2, { smile: .6 }); put('oni', w * .87, h * .6, u * .78, .16, { jaw: .5, frown: .6 }); put('fox', w * .65, h * .62, u, -.03, { jaw: .3, blinkR: 1 });
  },
  snack(g, w, h) {
    const x = w * .5, y = h * .67, r = Math.min(w * .42, h * .25); circle(g, x, y, r * 1.06, INK.key); circle(g, x + 2, y + 2, r, INK.mustard); g.beginPath(); g.ellipse(x, y + r * .22, r * .52, r * .5, 0, 0, TAU); g.fillStyle = INK.key; g.fill(); g.save(); g.clip(); circle(g, x, y + r * .72, r * .4, INK.vermilion); g.fillStyle = INK.paper; g.fillRect(x - r * .32, y - r * .34, r * .64, r * .2); g.restore();
    for (const s of [-1, 1]) { circle(g, x + s * r * .42, y - r * .45, r * .13, INK.key); }
    [['onigiri', .5, .37, .2, .25], ['berry', .2, .33, .13, -.3], ['chilli', .83, .4, .14, .3]].forEach(([k, fx, fy, q, a]) => { g.save(); g.translate(w * fx, h * fy); g.rotate(a); g.scale(r * q * 2, r * q * 2); drawFood(g, k); g.restore(); });
  },
  pose(g, w, h) { const s = Math.min(w * .3, h * .2); figure(g, w * .5, h * .65, s, [90, 180, 140, 145]); },
});
