import { HandFeed } from './hands.js';
import { drawHand, C, calm } from './fx.js';
import { sfx, muted, setMuted } from './audio.js';
import { Stage } from './gl/stage.js';
import { load, got, unload } from './gl/kit.js';
import { Guide } from './guide.js';
import { HOWTO } from './howto.js';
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
const LIGHT = 'light/studio.hdr';
const $ = id => document.getElementById(id);
const canvas = $('stage'), g = canvas.getContext('2d');
let W = 0, H = 0, mode = null, game = null, playing = false, paused = false, guide = null, best = {}, lost = 0, hudKey = '', session = 0;

let stage = null, broken = '';
try { stage = new Stage($('gl')); } catch (error) { console.error(error); broken = 'This browser cannot show 3D graphics. Turn on hardware acceleration (WebGL) in its settings, or use Chrome or Edge.'; }
$('gl').addEventListener('webglcontextlost', () => { broken = 'The graphics chip was reset. Reload this page.'; });

function resize() {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio);
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  stage?.resize(W, H, ratio);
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

// ---- menu: every label carries a picture that comes alive while you aim at it ----
const TIP = 'Point at a label and hold still, or pinch, to open it. A mouse works too.';
const COLS = 4, FRAMES = 16, labels = new Map();
function el(tag, content, cls) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (Array.isArray(content)) node.append(...content); else if (content) node.textContent = content;
  return node;
}
for (const m of MODES) {
  const label = el('button', '', 'label'), art = el('canvas'), score = el('em');
  label.type = 'button'; label.id = `label-${m.id}`; label.dataset.hand = '';
  label.style.cssText = `grid-area: ${m.id}; --bg: ${m.bg}; --fg: ${m.fg}`;
  label.append(art, el('strong', m.title), el('span', [score, m.blurb]), el('i'));
  label.onclick = () => { location.hash = m.id; };
  $('menu').append(label);
  const item = { m, label, score, art, g: art.getContext('2d'), still: new Image(), t: 0, n: -1, tilt: { x: 0, y: 0, wx: 0, wy: 0 } };
  item.still.src = `assets/covers/${m.id}.webp`; item.still.onload = () => { art.width = art.height = item.still.naturalWidth; item.g.drawImage(item.still, 0, 0); };
  label.onpointerenter = () => early(m);
  label.onpointermove = e => { if (e.pointerType === 'mouse') lean(item, e.clientX, e.clientY); };
  labels.set(m.id, item);
}
// Getting ready early: aiming at a label already loads its game, and on a quiet menu the files of all games are fetched.
const FILES = new URL('../assets/', import.meta.url).href, file = n => FILES + (/\.\w+$/.test(n) ? n : `${n}.glb`);
let soon = null;
function early(m) { if (stage && !broken && soon !== m) { soon = m; for (const n of [LIGHT, ...(m.assets || [])]) load(stage, n).catch(() => {}); } }
async function fetchAll() {
  for (const name of new Set([LIGHT, ...MODES.flatMap(m => m.assets || [])])) {
    while (mode || document.hidden) await new Promise(r => setTimeout(r, 1500));
    try { await (await fetch(file(name), { priority: 'low' })).arrayBuffer(); } catch { return; }
  }
}
function lean(item, x, y) { const r = item.label.getBoundingClientRect(); item.tilt.wx = (x - r.x) / r.width * 2 - 1; item.tilt.wy = (y - r.y) / r.height * 2 - 1; }
function covers(dt) {
  for (const c of labels.values()) {
    const live = !calm.matches && (c.label.matches(':hover') || c.label.classList.contains('aimed')), q = c.tilt;
    if (!live) { q.wx = q.wy = 0; if (c.n >= 0 && (c.t = 0, true)) { c.n = -1; c.film = null; c.g.clearRect(0, 0, c.art.width, c.art.height); c.g.drawImage(c.still, 0, 0, c.art.width, c.art.height); } }
    else {
      if (!c.film) { c.film = new Image(); c.film.src = `assets/covers/${c.m.id}-film.webp`; }
      if (c.film.complete && c.film.naturalWidth) { c.t += dt; const n = Math.floor(c.t * 14) % FRAMES, s = c.film.naturalWidth / COLS; if (n !== c.n) { c.n = n; c.g.clearRect(0, 0, c.art.width, c.art.height); c.g.drawImage(c.film, n % COLS * s, Math.floor(n / COLS) * s, s, s, 0, 0, c.art.width, c.art.height); } }
    }
    const k = 1 - Math.exp(-dt * 9), x = q.x + (q.wx - q.x) * k, y = q.y + (q.wy - q.y) * k;
    if (Math.abs(x - q.x) + Math.abs(y - q.y) > .0004) { q.x = x; q.y = y; c.label.style.setProperty('--x', x.toFixed(3)); c.label.style.setProperty('--y', y.toFixed(3)); }
  }
}
function showBest() { for (const [id, { score }] of labels) score.textContent = best[id] ? `Best score ${best[id]}` : ''; }
fetch('/api/scores').then(r => r.json()).then(data => { best = data; showBest(); }).catch(() => {});

// ---- dialogs ----
function dialog(title, body, buttons, { goal = '', cls = '' } = {}) {
  $('dialog').className = cls;
  $('dialog-title').textContent = title; $('dialog-goal').textContent = goal;
  $('dialog-art').src = `assets/covers/${mode.id}.webp`;
  $('dialog-body').replaceChildren(...body);
  $('dialog-buttons').replaceChildren(...buttons.map(([label, action]) => {
    const b = el('button', label);
    b.type = 'button'; b.dataset.hand = '';
    b.onclick = () => { close(); action(); };
    return b;
  }));
  $('dialog').hidden = false; $('dialog').scrollTop = 0;
  $('dialog-buttons').firstChild.focus({ preventScroll: true });
}
function close() { $('dialog').hidden = true; guide = null; }
function explain(buttons) {
  const info = HOWTO[mode.id];
  guide = new Guide(info);
  dialog(mode.title, guide.nodes, buttons, { goal: info.goal, cls: 'guide' });
}
function help() {
  if (!playing || paused) return;
  paused = true;
  explain([['Keep playing', () => { paused = false; }], ['Menu', goHome]]);
}

// ---- what every game can use ----
const env = {
  get w() { return W; }, get h() { return H; }, stage, get scene() { return stage.scene; },
  get hands() { return feed.list; }, get face() { return feed.face; }, get pose() { return feed.pose; }, get frame() { return feed.frame; },
  get mask() { return feed.maskCanvas; }, get personSeq() { return feed.maskSeq; },
  fit: () => feed.fit(W, H),
  at([x, y]) { const f = feed.fit(W, H); return { x: f.x + x * f.w, y: f.y + y * f.h }; },
  need: names => feed.need(names), sfx,
  hud(values) {
    const key = JSON.stringify(values);
    if (key === hudKey) return;
    const old = new Map([...$('hud').children].map(n => [n.firstChild.textContent, n]));
    hudKey = key;
    $('hud').replaceChildren(...Object.entries(values).map(([k, v]) => {
      const n = old.get(k) || el('div', [el('dt', k), el('dd')]), d = n.lastChild;
      if (d.textContent !== String(v)) { d.textContent = v; if (old.has(k) && !calm.matches && typeof v === 'number' && k !== 'Time') d.animate([{ transform: 'scale(1.35) rotate(-3deg)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,1.6,.4,1)' }); }
      return n;
    }));
  },
  tools(list) {
    $('tools').replaceChildren(...list.map(t => {
      const b = el('button', t.color || t.image ? '' : t.label, t.color ? 'swatch' : t.image ? 'thumb' : '');
      b.type = 'button'; b.dataset.hand = ''; b.title = t.label; b.ariaLabel = t.label;
      if (t.color) b.style.setProperty('--ink', t.color);
      if (t.image) b.style.backgroundImage = `url(${t.image})`;
      if ('on' in t) b.setAttribute('aria-pressed', t.on);
      b.onclick = t.action;
      return b;
    }));
  },
  hint(message) { if ($('hint').textContent !== message) $('hint').textContent = message; },
  // A small camera picture with your hands in it, for games that take place somewhere else.
  mirror(q) {
    if (!feed.frame) return;
    const w = Math.max(150, Math.min(290, W * .17)), h = Math.round(w * feed.frame.height / feed.frame.width), x = 0, y = H - h - 46;
    q.save(); q.beginPath(); q.rect(x, y, w, h); q.clip(); q.imageSmoothingQuality = 'high'; q.drawImage(feed.frame, x, y, w, h);
    for (const hand of feed.list) drawHand(q, hand.norm.map(p => ({ x: x + p[0] * w, y: y + p[1] * h })), { color: C.sun, width: 1.6, joints: false });
    q.restore();
  },
  async finish({ title, score, note }) {
    if (!playing) return;
    playing = false;
    const run = session, id = mode.id, body = [];
    if (score !== undefined) body.push(el('p', String(score), 'big'));
    if (note) body.push(el('p', note));
    const line = el('p', '');
    body.push(line);
    setTimeout(() => { if (run === session) dialog(title, body, [['Play again', () => { create(); start(); }], ['Menu', goHome]]); }, calm.matches ? 0 : 900);   // let the last explosion play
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
function clear() { $('hud').replaceChildren(); $('tools').replaceChildren(); env.hint(''); hudKey = ''; lost = 0; }
function leave() { session++; game?.dispose?.(); game = null; playing = paused = false; clear(); stage?.reset(); }
function create() {
  leave();
  stage.env = got(LIGHT); stage.reset();
  game = mode.create(env); stage.used = true;
}
function start() { playing = true; paused = false; }
function goHome() { if (location.hash) location.hash = ''; else route(); }

// Loads the models of a game while its rules are on screen, then gets the graphics chip ready.
async function prepare(m) {
  const run = session, names = [LIGHT, ...(m.assets || [])], button = $('dialog-buttons').firstChild, count = names.length; let done = 0;
  button.disabled = true; button.textContent = 'Loading';
  try {
    await Promise.all(names.map(n => load(stage, n).then(() => { if (run === session) button.style.setProperty('--load', (++done / count).toFixed(3)); })));
    if (run !== session) return;
    await document.fonts.load('40px Dela');
    unload(new Set(names));
    await stage.warm(m.assets || []);
    if (run !== session) return;
    const shown = guide; create(); guide = shown; const mine = session;
    await stage.ready(game.prime && (() => game.prime()));
    if (mine !== session) return;
    button.disabled = false; button.textContent = 'Start'; button.style.removeProperty('--load'); button.focus({ preventScroll: true });
  } catch (error) {
    console.error(error);
    if (mode === m && !playing) { button.disabled = false; button.textContent = 'Try again'; button.onclick = () => prepare(m); }
  }
}
function show(next) {
  leave(); close();
  mode = next;
  $('menu').hidden = !!mode; document.body.classList.toggle('menu', !mode); $('play').hidden = !mode;
  document.title = mode ? `${mode.title} | Handplay` : 'Handplay: hand gesture games for your webcam';
  feed.need(mode?.needs || []);
  if (!mode || !stage) return;
  $('dialog').style.cssText = `--bg: ${mode.bg}; --fg: ${mode.fg}`;
  explain([['Start', start], ['Menu', goHome]]);
  prepare(mode);
}
// The label you picked grows into the rules of its game.
function route() {
  const next = MODES.find(m => m.id === location.hash.slice(1)) || null, from = mode;
  if (!document.startViewTransition || calm.matches || document.hidden || (!next && !from)) return show(next);
  const label = labels.get((next || from).id).label, name = (node, on) => { node.style.viewTransitionName = on ? 'label' : ''; };
  name(next ? label : $('dialog-head'), true);
  document.startViewTransition(() => { name(label, false); show(next); name(next ? $('dialog-head') : label, true); }).finished.finally(() => { name(label, false); name($('dialog-head'), false); });
}
addEventListener('hashchange', route);
$('back').onclick = goHome; $('help').onclick = help;
$('full').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); };
addEventListener('keydown', e => { if (!mode || e.ctrlKey || e.metaKey) return; if (e.key === 'Escape' && !document.fullscreenElement) goHome(); else if (e.key === 'h' || e.key === '?') help(); });
const showMute = () => { $('mute').textContent = muted ? 'Sound off' : 'Sound on'; $('mute').setAttribute('aria-pressed', muted); };
$('mute').onclick = () => { setMuted(!muted); showMute(); };
showMute();

// ---- pressing buttons with a hand: hold for a moment, or pinch while in a menu ----
const pointers = new Map();
function point(dt) {
  const aimed = new Set(), menus = !playing || paused;
  for (const [id, p] of pointers) if (!feed.map.has(id)) { p.target?.style.setProperty('--fill', 0); p.ring.remove(); pointers.delete(id); }
  for (const hand of feed.list) {
    let p = pointers.get(hand.id);
    if (!p) { p = { ring: document.createElement('b'), time: 0, target: null, used: false, pinch: true }; $('cursors').append(p.ring); pointers.set(hand.id, p); }
    let { x, y } = hand.tip;
    if (menus) { x = W / 2 + (x - W / 2) * 1.15; y = H / 2 + (y - H / 2) * 1.15; }   // reach the edges comfortably
    const hit = document.elementFromPoint(x, y)?.closest('[data-hand]') || null, target = hit?.disabled ? null : hit;
    if (target !== p.target) { p.target?.style.setProperty('--fill', 0); p.target = target; p.time = 0; p.used = false; }
    const pinching = hand.pinch < (p.pinch ? .4 : .27);
    const pinched = menus && pinching && !p.pinch;
    p.pinch = pinching;
    if (target && !p.used) {
      aimed.add(target);
      p.time += dt;
      if (p.time > (menus ? 1 : 1.2) || pinched) { p.used = true; p.time = 0; sfx.click(); target.click(); }
    }
    if (target && !mode) { const item = labels.get(target.id.slice(6)); if (item) { lean(item, x, y); early(item.m); } }
    p.ring.style.display = target || menus ? '' : 'none';
    p.ring.style.transform = `translate(${x}px, ${y}px)`;
    p.ring.style.setProperty('--fill', Math.min(1, p.time));
    target?.style.setProperty('--fill', Math.min(1, p.time));
  }
  for (const node of document.querySelectorAll('.aimed')) if (!aimed.has(node)) node.classList.remove('aimed');
  for (const node of aimed) node.classList.add('aimed');
}

// ---- main loop ----
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const ms = now - last, dt = Math.min(ms / 1000, .05);
  last = now;
  feed.update(dt, W, H);
  g.clearRect(0, 0, W, H);
  const watch = mode?.watch || 'hands';
  lost = watch === 'none' || (watch === 'hands' ? feed.list : feed[watch]).length ? 0 : lost + dt;
  const waiting = playing && !paused && mode.timed && lost > .8;   // timed games pause when nobody is visible
  if (game) {
    if (playing && !paused && !waiting && !problem) game.update(dt);
    if (!paused) game.animate?.(dt);
  }
  if (stage && !broken) {
    stage.picture(feed.frame);
    let rect = env.fit();
    if (!mode) { const m = $('mirror').getBoundingClientRect(); rect = feed.fit(m.width, m.height); rect.x += m.x; rect.y += m.y; }
    stage.render(dt, rect, mode ? game?.dim ?? mode.dim : 0); stage.pace(ms, feed.info.ms);
    if (!mode) {
      const m = $('mirror').getBoundingClientRect();
      g.save(); g.beginPath(); g.rect(m.x, m.y, m.width, m.height); g.clip();
      for (const hand of feed.list) drawHand(g, hand.norm.map(p => ({ x: rect.x + p[0] * rect.w, y: rect.y + p[1] * rect.h })), { color: C.chalk, width: 3 });
      g.restore();
    }
  }
  if (game) { g.save(); game.draw(g); g.restore(); }
  if (!mode) covers(dt);
  guide?.update(dt, feed);
  const tip = broken || problem || TIP;
  if ($('tip').textContent !== tip) $('tip').textContent = tip;
  notice((mode && (broken || (guide ? '' : problem))) || (waiting ? `Paused. ${MISSING[watch]}` : ''));
  point(dt);
}
resize(); route(); requestAnimationFrame(loop);
if (stage) setTimeout(() => load(stage, LIGHT).then(fetchAll, () => {}), 1200);
