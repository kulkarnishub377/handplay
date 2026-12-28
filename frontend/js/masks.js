// Drawn masks that copy a real face. Units: half the face width is 1, 0,0 is the middle of the face.
import { INK } from './labels.js';
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const MASKS = [['fox', 'Fox'], ['oni', 'Oni'], ['cat', 'Cat'], ['robot', 'Robot'], ['devil', 'Devil'], ['hacker', 'Hacker']];
export const CALM = { yaw: 0, jaw: 0, brow: 0, frown: 0, smile: 0, blinkL: 0, blinkR: 0 };

// Position, tilt and size of a face from its tracked points, in screen pixels.
export function faceBox(face, at) {
  const o = face.oval.map(at), top = o[0], chin = o[18], h = Math.hypot(chin.x - top.x, chin.y - top.y);
  const jaw = clamp(face.jaw, 0, 1), u = h * .4 / (1 + jaw * .13);
  return { x: (top.x + chin.x) / 2, y: (top.y + chin.y) / 2, turn: Math.atan2(chin.y - top.y, chin.x - top.x) - TAU / 4, u };
}
function plate(g, fill, build, edge = .12) {   // black plate, then the colour plate slightly off
  g.beginPath(); build(g); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = g.fillStyle = INK.key; g.lineWidth = edge; g.stroke(); g.fill();
  g.save(); g.translate(.025, .02); g.beginPath(); build(g); g.fillStyle = fill; g.fill(); g.restore();
}
const circle2 = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = INK.paper; g.fill(); };
const shape = pts => g => { pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const oval = (x, y, a, b) => g => g.ellipse(x, y, Math.max(a, .001), Math.max(b, .001), 0, 0, TAU);

export function drawMask(g, kind, e) {
  const X = (x, depth = .3) => x * (1 - Math.abs(e.yaw) * .22) + e.yaw * depth;
  const jaw = clamp(e.jaw * 1.25, 0, 1), lid = b => 1 - clamp(b * 1.7 - .25, 0, .94), L = lid(e.blinkL), R = lid(e.blinkR);
  const lift = e.brow * .3 - e.frown * .3, grin = clamp(e.smile, 0, 1), chin = 1.28 + jaw * .34;
  const mouth = (wide, y, fangs, tongue = INK.vermilion) => {
    const open = .05 + jaw * .5, m = X(0, .42), up = grin * .2, path = q => { q.moveTo(m - wide, y - up); q.quadraticCurveTo(m, y + .12, m + wide, y - up); q.quadraticCurveTo(m, y + .16 + open * 2.1, m - wide, y - up); q.closePath(); };
    plate(g, INK.key, path, .09); g.save(); g.beginPath(); path(g); g.clip(); g.beginPath(); oval(m, y + .2 + open * 1.05, wide * .6, open * .55)(g); g.fillStyle = tongue; g.fill();
    if (fangs) for (const s of [-1, 1]) { g.beginPath(); shape([[m + s * wide * .75, y - .15], [m + s * wide * .3, y], [m + s * wide * .5, y + .12 + jaw * .16]])(g); g.fillStyle = INK.paper; g.fill(); } g.restore();
  };
  if (kind === 'fox') {
    for (const s of [-1, 1]) { plate(g, INK.paper, shape([[s * 1.02, -.55], [s * 1.12, -1.95], [s * .2, -1.12]])); g.beginPath(); shape([[s * .9, -.85], [s * 1, -1.6], [s * .45, -1.12]])(g); g.fillStyle = INK.vermilion; g.fill(); }
    plate(g, INK.paper, q => { q.moveTo(-1.1, -.55); q.quadraticCurveTo(-.7, -1.25, 0, -1.22); q.quadraticCurveTo(.7, -1.25, 1.1, -.55); q.quadraticCurveTo(1.12, .35, .45 + jaw * .1, chin - .16); q.quadraticCurveTo(0, chin + .12, -.45 - jaw * .1, chin - .16); q.quadraticCurveTo(-1.12, .35, -1.1, -.55); });
    g.fillStyle = INK.vermilion; for (const [x, r] of [[0, .13], [-.27, .08], [.27, .08]]) { g.beginPath(); oval(X(x), -.88 + Math.abs(x) * .3, r * .7, r * 1.6)(g); g.fill(); }
    for (const [s, o] of [[-1, L], [1, R]]) { const x = X(s * .48); plate(g, INK.mustard, q => { q.moveTo(x + s * .34, -.42 - lift * .6); q.quadraticCurveTo(x + s * .02, -.26 - .24 * o, x - s * .26, -.12); q.quadraticCurveTo(x + s * .1, -.2 + .16 * o, x + s * .34, -.42 - lift * .6); }, .1); if (o > .35) { g.fillStyle = INK.key; g.beginPath(); oval(x + e.yaw * .1, -.27, .05, .11 * o)(g); g.fill(); }
      g.strokeStyle = INK.vermilion; g.lineWidth = .075; g.lineCap = 'round'; for (const k of [0, 1, 2]) { g.beginPath(); g.moveTo(X(s * .55), .26 + k * .15); g.lineTo(X(s * .92, .15), .14 + k * .19); g.stroke(); } }
    mouth(.38, .72, true); plate(g, INK.key, oval(X(0, .5), .42, .17, .11), .02);
  } else if (kind === 'oni') {
    plate(g, INK.key, q => { q.moveTo(-1.25, .3); for (const [x, y] of [[-1.55, -.3], [-1.2, -.35], [-1.45, -1], [-1, -.95], [-.9, -1.5], [-.4, -1.2], [0, -1.62], [.4, -1.2], [.9, -1.5], [1, -.95], [1.45, -1], [1.2, -.35], [1.55, -.3], [1.25, .3]]) q.lineTo(x, y); q.closePath(); }, .04);
    for (const s of [-1, 1]) { plate(g, INK.mustard, q => { q.moveTo(s * .3, -.95); q.quadraticCurveTo(s * .5, -1.5, s * .95, -2); q.quadraticCurveTo(s * 1, -1.35, s * .8, -.85); q.closePath(); }); g.strokeStyle = INK.key; g.lineWidth = .06; g.beginPath(); g.moveTo(s * .48, -1.3); g.lineTo(s * .86, -1.18); g.moveTo(s * .62, -1.55); g.lineTo(s * .92, -1.48); g.stroke(); }
    plate(g, INK.vermilion, q => { q.moveTo(-1.08, -.6); q.quadraticCurveTo(0, -1.42, 1.08, -.6); q.quadraticCurveTo(1.22, .5, .72, chin - .12); q.quadraticCurveTo(0, chin + .16, -.72, chin - .12); q.quadraticCurveTo(-1.22, .5, -1.08, -.6); });
    for (const [s, o] of [[-1, L], [1, R]]) { const x = X(s * .47); plate(g, INK.paper, oval(x, -.2, .28, .23 * o + .02), .1); if (o > .3) { g.fillStyle = INK.key; g.beginPath(); oval(x + e.yaw * .12, -.19, .09, .1 * o)(g); g.fill(); } g.strokeStyle = INK.key; g.lineWidth = .2; g.lineCap = 'round'; g.beginPath(); g.moveTo(X(s * .82), -.66 - lift); g.lineTo(X(s * .2), -.43 - lift * .4 + e.frown * .1); g.stroke(); }
    plate(g, '#b52a10', oval(X(0, .5), .27, .27, .19), .09); mouth(.55, .7, false);
    for (const s of [-1, 1]) plate(g, INK.paper, shape([[X(s * .5, .42), .86 + jaw * .2 - grin * .1], [X(s * .24, .42), .92 + jaw * .32], [X(s * .4, .42), .48 - grin * .1]]), .07);
  } else if (kind === 'cat') {
    for (const s of [-1, 1]) { plate(g, INK.key, shape([[s * 1.12, -.35], [s * 1.08, -1.7], [s * .2, -1.08]])); g.beginPath(); shape([[s * .95, -.8], [s * .95, -1.38], [s * .5, -1.08]])(g); g.fillStyle = INK.pink; g.fill(); }
    const head = q => q.ellipse(0, .02 + jaw * .08, 1.2, 1.2 + jaw * .14, 0, 0, TAU); g.beginPath(); head(g); g.lineWidth = .2; g.strokeStyle = INK.paper; g.stroke(); g.fillStyle = INK.key; g.fill();
    for (const [s, o] of [[-1, L], [1, R]]) { const x = X(s * .5); g.fillStyle = INK.mustard; g.beginPath(); oval(x, -.22 - lift * .3, .33, .33 * o + .02)(g); g.fill(); if (o > .25) { g.fillStyle = INK.key; g.beginPath(); oval(x + e.yaw * .12, -.22 - lift * .3, .07 + e.brow * .15, .26 * o)(g); g.fill(); }
      g.strokeStyle = INK.paper; g.lineWidth = .045; for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(X(s * .5, .4), .5 + k * .1); g.lineTo(X(s * 1.5, .1), .42 + k * .24 - grin * .1); g.stroke(); } }
    g.fillStyle = INK.paper; for (const s of [-1, 1]) { g.beginPath(); oval(X(s * .22, .45), .56 - grin * .05, .3, .23)(g); g.fill(); } mouth(.25, .72, true, INK.pink); g.fillStyle = INK.pink; g.beginPath(); shape([[X(-.15, .5), .34], [X(.15, .5), .34], [X(0, .5), .5]])(g); g.fill();
  } else if (kind === 'devil') {
    for (const s of [-1, 1]) {
      plate(g, INK.key, q => { q.moveTo(s * .3, -1); q.bezierCurveTo(s * .7, -1.5, s * 1.75, -1.35, s * 1.3, -2.35); q.bezierCurveTo(s * 2.25, -1.4, s * 1.6, -.6, s * .85, -.62); q.closePath(); });
      g.strokeStyle = INK.paper; g.lineWidth = .05; g.lineCap = 'round'; for (const [x, y, a, b] of [[.72, -1.12, .82, -.82], [1.04, -1.24, 1.2, -.96], [1.33, -1.45, 1.56, -1.24]]) { g.beginPath(); g.moveTo(s * x, y); g.lineTo(s * a, b); g.stroke(); }
      plate(g, '#a3142a', shape([[s * .95, -.4], [s * 1.62, -.72], [s * 1, .22]]));
    }
    plate(g, '#a3142a', q => { q.moveTo(-1.06, -.6); q.quadraticCurveTo(0, -1.5, 1.06, -.6); q.quadraticCurveTo(1.12, .3, .5, chin - .25); q.lineTo(0, chin + .12); q.lineTo(-.5, chin - .25); q.quadraticCurveTo(-1.12, .3, -1.06, -.6); });
    g.fillStyle = INK.key; g.beginPath(); shape([[-.98, -.72], [-.6, -1.06], [0, -1.24], [.6, -1.06], [.98, -.72], [.5, -.86], [0, -.48], [-.5, -.86]])(g); g.fill();
    for (const [s, o] of [[-1, L], [1, R]]) { const x = X(s * .47); plate(g, INK.mustard, q => { q.moveTo(x + s * .4, -.42 - lift * .5); q.quadraticCurveTo(x, -.32 - .16 * o, x - s * .28, -.06); q.quadraticCurveTo(x + s * .18, -.1 + .16 * o, x + s * .4, -.42 - lift * .5); }, .1); if (o > .35) { g.fillStyle = INK.key; g.beginPath(); oval(x + e.yaw * .1, -.2, .04, .14 * o)(g); g.fill(); }
      g.strokeStyle = INK.key; g.lineWidth = .15; g.beginPath(); g.moveTo(X(s * .92), -.8 - lift); g.quadraticCurveTo(X(s * .5), -.55 - lift * .7, X(s * .16), -.24 + e.frown * .08); g.stroke();
      g.lineWidth = .06; g.beginPath(); g.moveTo(X(s * .86, .15), .1); g.lineTo(X(s * .5, .25), .4); g.stroke(); }
    plate(g, '#7d0c1e', shape([[X(0, .5), -.02], [X(.2, .48), .42], [X(-.2, .48), .42]]), .08); mouth(.5, .66, true);
    if (jaw > .2) plate(g, INK.pink, q => { const m = X(0, .45), y = .8 + jaw * .3, l = jaw * .75; q.moveTo(m - .13, y); q.lineTo(m - .1, y + l * .65); q.lineTo(m - .24, y + l); q.lineTo(m, y + l * .78); q.lineTo(m + .24, y + l); q.lineTo(m + .1, y + l * .65); q.lineTo(m + .13, y); q.closePath(); }, .07);
    else plate(g, INK.key, shape([[X(-.16, .3), chin - .28], [X(.16, .3), chin - .28], [X(0, .3), chin + .25]]), .03);
  } else if (kind === 'hacker') {
    plate(g, '#3a4048', q => { q.moveTo(-1.75, 1.95); q.bezierCurveTo(-1.75, .6, -1.5, -1.7, 0, -2.05); q.bezierCurveTo(1.5, -1.7, 1.75, .6, 1.75, 1.95); q.closePath(); }); g.fillStyle = INK.key; g.beginPath(); oval(0, .12, 1.26, 1.62)(g); g.fill();
    g.strokeStyle = INK.paper; g.lineWidth = .05; g.lineCap = 'round'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * .5, 1.62); g.quadraticCurveTo(s * .62, 1.8, s * .56, 1.95); g.stroke(); circle2(g, s * .56, 1.95, .08); }
    plate(g, INK.paper, q => { q.moveTo(-.96, -.65); q.quadraticCurveTo(0, -1.5, .96, -.65); q.quadraticCurveTo(1.02, .4, .5, chin - .25); q.quadraticCurveTo(0, chin + .12, -.5, chin - .25); q.quadraticCurveTo(-1.02, .4, -.96, -.65); }, .06);
    for (const [s, o] of [[-1, L], [1, R]]) { const x = X(s * .43); g.fillStyle = INK.pink; g.beginPath(); oval(X(s * .6, .2), .3 - grin * .08, .2, .15)(g); g.fill();
      g.fillStyle = INK.key; g.beginPath(); g.moveTo(x - .25, -.2); g.quadraticCurveTo(x, -.24 - .24 * o, x + .25, -.2); g.quadraticCurveTo(x, -.2 + .08 * o, x - .25, -.2); g.fill(); if (o > .35) { g.fillStyle = INK.leaf; g.beginPath(); oval(x + e.yaw * .1, -.24, .055, .055 * o)(g); g.fill(); }
      g.strokeStyle = INK.key; g.lineWidth = .085; g.beginPath(); g.moveTo(X(s * .78), -.42 - lift); g.quadraticCurveTo(X(s * .5), -.8 - lift, X(s * .16), -.46 - lift * .3 + e.frown * .1); g.stroke();
      g.beginPath(); g.moveTo(X(0, .4), .52); g.quadraticCurveTo(X(s * .3, .36), .44, X(s * .52, .3), .56); g.quadraticCurveTo(X(s * .68, .25), .56, X(s * .74, .22), .36 - grin * .1); g.quadraticCurveTo(X(s * .62, .28), .74, X(0, .4), .6); g.fillStyle = INK.key; g.fill(); }
    g.strokeStyle = INK.key; g.lineWidth = .06; g.beginPath(); g.moveTo(X(.05, .45), -.12); g.quadraticCurveTo(X(.2, .5), .24, X(-.02, .48), .3); g.stroke(); mouth(.34 + grin * .1, .74, false);
    g.fillStyle = INK.key; g.beginPath(); shape([[X(-.09, .35), chin - .32], [X(.09, .35), chin - .32], [X(0, .35), chin + .02]])(g); g.fill();
  } else {
    plate(g, INK.mustard, g2 => g2.rect(-.05, -1.95 - lift, .1, .8), .07); plate(g, INK.vermilion, oval(0, -1.95 - lift, .17, .17), .1);
    for (const s of [-1, 1]) plate(g, INK.mustard, q => q.rect(s > 0 ? 1.02 : -1.3, -.42, .28, .75)); plate(g, INK.ice, q => q.rect(-1.08, -1.22, 2.16, 2.2 + .16)); g.fillStyle = INK.key; g.fillRect(-.6, .95, 1.2, .3 + jaw * .34); plate(g, '#6fa9d2', q => q.rect(-.85, 1.12 + jaw * .34, 1.7, .32));
    plate(g, INK.key, q => q.rect(X(-.85, .12), -.62, 1.7 * (1 - Math.abs(e.yaw) * .15), .72), .04); for (const [s, o] of [[-1, L], [1, R]]) { const x = X(s * .42, .26), q = .24 + e.brow * .12; g.fillStyle = e.frown > .4 ? INK.vermilion : INK.mustard; g.fillRect(x - q, -.27 - q * o, q * 2, q * 2 * o + .03); }
    plate(g, INK.paper, q => q.rect(X(-.6, .2), .38, 1.2, .4), .09); const n = 7; for (let i = 0; i < n; i++) { const t = .05 + jaw * .16 * (.5 + .5 * Math.abs(Math.sin(i * 2.1 + e.jaw * 20))) + grin * .06; g.fillStyle = INK.vermilion; g.fillRect(X(-.52, .2) + i * .155, .58 - t, .1, t * 2); }
    g.fillStyle = INK.key; for (const s of [-1, 1]) for (const y of [-1.07, .98]) { g.beginPath(); oval(s * .93, y, .05, .05)(g); g.fill(); }
  }
}
