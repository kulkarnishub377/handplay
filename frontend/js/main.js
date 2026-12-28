import { HandFeed } from './hands.js';
import { Particles, drawHand, C } from './fx.js';
import { paint } from './labels.js';
import { sfx, muted, setMuted } from './audio.js';
import fruit from './games/fruit.js';
import hockey from './games/hockey.js';
import space from './games/space.js';
import rps from './games/rps.js';
import anime from './games/anime.js';
import lab from './games/lab.js';
import draw from './games/draw.js';
import synth from './games/synth.js';
import clones from './games/clones.js';
import masks from './games/masks.js';
import snack from './games/snack.js';
import poseGame from './games/pose.js';

const MODES = [clones, anime, masks, fruit, space, rps, snack, poseGame, hockey, lab, draw, synth];
const MISSING = { hands: 'Show your hand to the camera.', face: 'Show your face to the camera.', pose: 'Step into the picture.' };
const $ = id => document.getElementById(id);
const canvas = $('stage'), g = canvas.getContext('2d');
let W = 0, H = 0, mode = null, game = null, playing = false, best = {}, lost = 0, hudKey = '', session = 0;

function resize() {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio);
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  game?.resize?.();
}
addEventListener('resize', resize);

// ---- connection status ----
let problem = 'Connecting to the camera';
const feed = new HandFeed(s => {
  problem = s.status !== 'ok' ? s.message : !s.tracking ? 'Loading hand tracking' : mode?.needs && s.demo ? 'This one needs a real webcam. Start the app without --demo.' : s.problem || '';
  if (s.status === 'ok') {
    const line = `${s.w}×${s.h}, ${s.fps.toFixed(0)} frames/s, tracking ${s.ms.toFixed(0)} ms, hands: ${s.hands.length}${s.demo ? ', demo' : ''}`;
    if ($('stats').textContent !== line) $('stats').textContent = line;
  } else $('stats').textContent = 'No camera picture';
});
function notice(message) {
  $('notice').hidden = !message;
  if (message && $('notice').textContent !== message) $('notice').textContent = message;
}

// ---- menu ----
const TIP = 'Point at a label and hold still, or pinch, to open it. A mouse works too.';
const labels = new Map();
for (const m of MODES) {
  const label = document.createElement('button'), art = document.createElement('canvas');
  const name = document.createElement('strong'), blurb = document.createElement('span'), score = document.createElement('em');
  label.type = 'button'; label.className = 'label'; label.dataset.hand = '';
  label.style.cssText = `grid-area: ${m.id}; --bg: ${m.bg}; --fg: ${m.fg}`;
  name.textContent = m.title;
  blurb.append(score, m.blurb);
  label.append(art, name, blurb, document.createElement('i'));
  label.onclick = () => { location.hash = m.id; };
  new ResizeObserver(() => paint(art, m.id)).observe(label);
  $('menu').append(label);
  labels.set(m.id, score);
}
function showBest() {
  for (const [id, node] of labels) node.textContent = best[id] ? `Best score ${best[id]}` : '';
}
fetch('/api/scores').then(r => r.json()).then(data => { best = data; showBest(); }).catch(() => {});

// ---- dialogs ----
function dialog(title, body, buttons) {
  $('dialog-title').textContent = title;
  $('dialog-body').replaceChildren(...body);
  $('dialog-buttons').replaceChildren(...buttons.map(([label, action]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.hand = ''; b.textContent = label;
    b.onclick = () => { $('dialog').hidden = true; action(); };
    return b;
  }));
  $('dialog').hidden = false;
  paint($('dialog-head').firstChild, mode.id);
  $('dialog-buttons').firstChild.focus({ preventScroll: true });
}
function el(tag, content, cls) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (Array.isArray(content)) node.append(...content); else node.textContent = content;
  return node;
}

// ---- what every game can use ----
const env = {
  get w() { return W; }, get h() { return H; },
  get hands() { return feed.list; }, get face() { return feed.face; }, get pose() { return feed.pose; }, get person() { return feed.person; },
  fit: () => feed.fit(W, H),
  at([x, y]) { const f = feed.fit(W, H); return { x: f.x + x * f.w, y: f.y + y * f.h }; },
  fx: new Particles(), sfx,
  hud(values) {
    const key = JSON.stringify(values);
    if (key === hudKey) return;
    hudKey = key;
    $('hud').replaceChildren(...Object.entries(values).map(([k, v]) => el('div', [el('dt', k), el('dd', String(v))])));
  },
  tools(list) {
    $('tools').replaceChildren(...list.map(t => {
      const b = el('button', t.color ? '' : t.label, t.color ? 'swatch' : '');
      b.type = 'button'; b.dataset.hand = ''; b.title = t.label; b.ariaLabel = t.label;
      if (t.color) b.style.setProperty('--ink', t.color);
      if ('on' in t) b.setAttribute('aria-pressed', t.on);
      b.onclick = t.action;
      return b;
    }));
  },
  hint(message) { if ($('hint').textContent !== message) $('hint').textContent = message; },
  async finish({ title, score, note }) {
    if (!playing) return;
    playing = false;
    const run = session, id = mode.id, body = [];
    if (score !== undefined) body.push(el('p', String(score), 'big'));
    if (note) body.push(el('p', note));
    const line = el('p', '');
    body.push(line);
    dialog(title, body, [['Play again', () => begin()], ['Menu', goHome]]);
    if (score === undefined) return;
    try {
      const reply = await fetch('/api/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ game: id, score }) });
      if (!reply.ok) throw new Error(reply.status);
      const result = await reply.json();
      best[id] = result.best; showBest();
      if (run === session) line.textContent = result.record ? 'New best score.' : `Best score: ${result.best}`;
      if (result.record && run === session) sfx.good();
    } catch { line.textContent = 'The score could not be saved.'; }
  },
};

// ---- moving between screens ----
function begin() {
  session++;
  game?.dispose?.();
  env.fx.items = []; hudKey = ''; lost = 0;
  $('hud').replaceChildren(); $('tools').replaceChildren(); env.hint('');
  game = mode.create(env);
  playing = true;
}
function goHome() { if (location.hash) location.hash = ''; else route(); }
function route() {
  session++;
  game?.dispose?.();
  game = null; playing = false; env.fx.items = [];
  mode = MODES.find(m => m.id === location.hash.slice(1)) || null;
  $('dialog').hidden = true;
  $('menu').hidden = !!mode; document.body.classList.toggle('menu', !mode); $('play').hidden = !mode;
  document.title = mode ? `${mode.title} | Handplay` : 'Handplay';
  feed.need(mode?.needs || []);
  if (!mode) return;
  $('dialog').style.cssText = `--bg: ${mode.bg}; --fg: ${mode.fg}`;
  $('hud').replaceChildren(); $('tools').replaceChildren(); env.hint(''); hudKey = '';
  if (mode.how) dialog(mode.title, [el('ul', mode.how.map(h => el('li', h)))], [['Start', begin], ['Menu', goHome]]);
  else begin();
}
addEventListener('hashchange', route);
$('back').onclick = goHome;
addEventListener('keydown', e => { if (e.key === 'Escape' && mode) goHome(); });
const showMute = () => { $('mute').textContent = muted ? 'Sound off' : 'Sound on'; $('mute').setAttribute('aria-pressed', muted); };
$('mute').onclick = () => { setMuted(!muted); showMute(); };
showMute();

// ---- pressing buttons with a hand: hold for a moment, or pinch while in a menu ----
const pointers = new Map();
function point(dt) {
  const aimed = new Set(), menus = !playing;
  for (const [id, p] of pointers) if (!feed.map.has(id)) { p.ring.remove(); pointers.delete(id); }
  for (const hand of feed.list) {
    let p = pointers.get(hand.id);
    if (!p) { p = { ring: document.createElement('b'), time: 0, target: null, used: false, pinch: true }; $('cursors').append(p.ring); pointers.set(hand.id, p); }
    let { x, y } = hand.tip;
    if (menus) { x = W / 2 + (x - W / 2) * 1.15; y = H / 2 + (y - H / 2) * 1.15; }   // reach the edges comfortably
    const target = document.elementFromPoint(x, y)?.closest('[data-hand]') || null;
    if (target !== p.target) { p.target?.style.setProperty('--fill', 0); p.target = target; p.time = 0; p.used = false; }
    const pinching = hand.pinch < (p.pinch ? .4 : .27);
    const pinched = menus && pinching && !p.pinch;
    p.pinch = pinching;
    if (target && !p.used) {
      aimed.add(target);
      p.time += dt;
      if (p.time > (menus ? 1 : 1.2) || pinched) { p.used = true; p.time = 0; sfx.click(); target.click(); }
    }
    p.ring.style.display = target || menus ? '' : 'none';
    p.ring.style.transform = `translate(${x}px, ${y}px)`;
    p.ring.style.setProperty('--fill', Math.min(1, p.time));
    target?.style.setProperty('--fill', Math.min(1, p.time));
  }
  for (const node of document.querySelectorAll('.aimed')) if (!aimed.has(node)) node.classList.remove('aimed');
  for (const node of aimed) node.classList.add('aimed');
}

// ---- main loop ----
// Draws the camera picture so it covers a box. Returns where the full picture lies.
function photo(x, y, w, h, dim) {
  const f = feed.fit(w, h);
  f.x += x; f.y += y;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.imageSmoothingQuality = 'high';
  if (feed.frame) g.drawImage(feed.frame, f.x, f.y, f.w, f.h);
  g.globalAlpha = dim; g.fillStyle = C.ink; g.fillRect(x, y, w, h);
  g.restore();
  return f;
}
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - last) / 1000, .05);
  last = now;
  feed.update(dt, W, H);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.fillStyle = C.ink; g.fillRect(0, 0, W, H);
  if (mode) photo(0, 0, W, H, mode.dim);
  else {
    const m = $('mirror').getBoundingClientRect(), f = photo(m.x, m.y, m.width, m.height, 0);
    g.save(); g.beginPath(); g.rect(m.x, m.y, m.width, m.height); g.clip();
    for (const hand of feed.list) drawHand(g, hand.norm.map(p => ({ x: f.x + p[0] * f.w, y: f.y + p[1] * f.h })), { color: C.chalk, width: 3.5 });
    g.restore();
  }

  const watch = mode?.watch || 'hands';
  lost = watch === 'none' || (watch === 'hands' ? feed.list : feed[watch]).length ? 0 : lost + dt;
  const waiting = playing && mode.how && lost > .8;   // timed games pause when no hand is visible
  if (game) {
    if (playing && !waiting && !problem) game.update(dt);
    env.fx.update(dt);
    g.save(); game.draw(g); g.restore();
  }
  const tip = problem || TIP;
  if ($('tip').textContent !== tip) $('tip').textContent = tip;
  notice((mode && problem) || (waiting ? `Paused. ${MISSING[watch]}` : ''));
  point(dt);
}
resize(); route(); requestAnimationFrame(loop);
document.fonts.load('40px Dela'); document.fonts.load('700 18px Zen');
