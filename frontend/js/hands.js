// Receives camera frames + hand data from Python and turns them into smooth screen positions.
export const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
export const TIPS = [4, 8, 12, 16, 20];
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class HandFeed {
  constructor(onStatus) {
    this.onStatus = onStatus;
    this.map = new Map();
    this.list = [];
    this.frame = null;
    this.info = {};
    this.decoding = false;
    this.face = []; this.pose = []; this.person = null; this.needs = [];
    this.connect();
    // Hidden page: disconnect, so Python turns the camera off.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.ws?.close(); else this.connect();
    });
  }

  connect() {
    if (document.hidden || (this.ws && this.ws.readyState < 2)) return;
    clearTimeout(this.retry);
    const ws = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => this.need(this.needs);
    ws.onmessage = e => this.receive(e.data);
    ws.onclose = () => {
      if (ws !== this.ws || document.hidden) return;
      this.onStatus({ status: 'offline', message: 'The Python server is not running. Start it with start.bat or python run.py.' });
      this.retry = setTimeout(() => this.connect(), 1500);
    };
  }

  // Asks Python to run the extra AI models a game uses.
  need(names) {
    this.needs = names; this.face = []; this.pose = []; this.person = null;
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ need: names }));
  }

  async receive(buffer) {
    const size = new DataView(buffer).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
    this.onStatus(head);
    if (head.status !== 'ok' || this.decoding) return;
    this.decoding = true;
    try {
      const picture = await createImageBitmap(new Blob([new Uint8Array(buffer, 4 + size, head.jpeg)], { type: 'image/jpeg' }));
      const mask = buffer.byteLength > 4 + size + head.jpeg && this.needs.includes('person')
        ? await createImageBitmap(new Blob([new Uint8Array(buffer, 4 + size + head.jpeg)], { type: 'image/jpeg' })) : null;
      if (mask) this.cutOut(picture, mask, head.seq);
      this.face = this.needs.includes('face') && head.face || []; this.pose = this.needs.includes('pose') && head.pose || [];
      this.frame?.close();
      this.frame = picture;
      this.ingest(head);
    } catch (error) {
      console.warn('Skipped a damaged frame', error);
    } finally { this.decoding = false; }
  }

  // The mask arrives as a grey picture: turn grey into transparency and keep only the person.
  cutOut(picture, mask, seq) {
    const m = this.maskCanvas ||= document.createElement('canvas'), q = m.getContext('2d', { willReadFrequently: true });
    if (m.width !== mask.width || m.height !== mask.height) { m.width = mask.width; m.height = mask.height; }
    q.drawImage(mask, 0, 0); mask.close();
    const data = q.getImageData(0, 0, m.width, m.height), d = data.data;
    for (let i = 0; i < d.length; i += 4) d[i + 3] = d[i];
    q.putImageData(data, 0, 0);
    const c = this.cut ||= document.createElement('canvas'), g = c.getContext('2d');
    if (c.width !== picture.width || c.height !== picture.height) { c.width = picture.width; c.height = picture.height; }
    g.globalCompositeOperation = 'copy'; g.drawImage(m, 0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-in'; g.drawImage(picture, 0, 0);
    c.seq = seq; this.person = c;
  }

  ingest(head) {
    this.info = head;
    const now = performance.now();
    for (const h of head.hands) {
      let hand = this.map.get(h.id);
      if (!hand) {
        hand = { id: h.id, norm: h.pts.map(p => [...p]), gesture: h.gesture, candidate: h.gesture, count: 0, fresh: true };
        this.map.set(h.id, hand);
      }
      const { pts, gesture, ...rest } = h;
      Object.assign(hand, rest, { target: pts, raw: gesture, seen: now });
      // A gesture must hold for 3 frames before it counts, which removes flicker.
      hand.count = gesture === hand.candidate ? hand.count + 1 : 1;
      hand.candidate = gesture;
      if (hand.count >= 3) hand.gesture = gesture;
    }
  }

  // Where the camera picture sits when it covers the whole window.
  fit(W, H) {
    const w = this.info.w || 16, h = this.info.h || 9, s = Math.max(W / w, H / h);
    return { x: (W - w * s) / 2, y: (H - h * s) / 2, w: w * s, h: h * s };
  }

  update(dt, W, H) {
    const now = performance.now(), f = this.fit(W, H), k = 1 - Math.exp(-dt * 45);
    for (const [id, hand] of this.map) {
      if (now - hand.seen > 220) { this.map.delete(id); continue; }
      hand.norm.forEach((p, i) => { for (let a = 0; a < 3; a++) p[a] += (hand.target[i][a] - p[a]) * k; });
      const old = hand.pts;
      hand.pts = hand.norm.map(p => ({ x: f.x + p[0] * f.w, y: f.y + p[1] * f.h, z: p[2] }));
      const palm = { x: 0, y: 0 };
      for (const i of [0, 5, 9, 13, 17]) { palm.x += hand.pts[i].x / 5; palm.y += hand.pts[i].y / 5; }
      hand.prevTip = old ? old[8] : hand.pts[8];
      hand.tip = hand.pts[8];
      hand.palm = palm;
      hand.size = Math.max(dist(hand.pts[0], hand.pts[9]), dist(hand.pts[5], hand.pts[17]), 20);
      hand.speed = dt > 0 ? dist(hand.tip, hand.prevTip) / dt : 0;
    }
    this.list = [...this.map.values()];
  }
}

// A drawn hand in palm-length units, wrist at 0,0. Used for card icons and the computer's hand.
export function poseHand(up) {
  const p = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
  p[1] = { x: -.25, y: -.2 }; p[2] = { x: -.45, y: -.42 };
  p[3] = up[0] ? { x: -.65, y: -.65 } : { x: -.3, y: -.62 };
  p[4] = up[0] ? { x: -.83, y: -.86 } : { x: -.04, y: -.7 };
  const base = { 5: [-.3, -.95, .85], 9: [-.08, -1, .95], 13: [.13, -.94, .88], 17: [.33, -.82, .68] };
  Object.entries(base).forEach(([key, [x, y, len]], i) => {
    const k = +key, lean = x * .35;
    p[k] = { x, y };
    (up[i + 1] ? [.45, .75, 1] : [.2, .06, -.12]).forEach((t, j) => { p[k + 1 + j] = { x: x + lean * len * t, y: y - len * t }; });
  });
  return p;
}
