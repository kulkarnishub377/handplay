// Receives camera frames + hand data from Python and turns them into smooth screen positions.
export const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
export const TIPS = [4, 8, 12, 16, 20];
const LOST = 300;   // ms without a sighting before a hand is gone
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class HandFeed {
  constructor(onStatus) {
    this.onStatus = onStatus;
    this.map = new Map();
    this.list = [];
    this.frame = null;
    this.info = {};
    this.decoding = false;
    this.face = []; this.pose = []; this.maskCanvas = null; this.maskSeq = 0; this.needs = [];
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
    this.needs = names; this.face = []; this.pose = []; this.maskCanvas = null;
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ need: names }));
  }

  async receive(buffer) {
    const size = new DataView(buffer).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
    this.onStatus(head);
    if (head.status !== 'ok') return;
    this.waiting = { head, buffer, size };   // while a picture is decoding, the newest frame waits here
    if (this.decoding) return;
    this.decoding = true;
    while (this.waiting) {
      const next = this.waiting; this.waiting = null;
      try { await this.show(next); } catch (error) { console.warn('Skipped a damaged frame', error); }
    }
    this.decoding = false;
  }

  async show({ head, buffer, size }) {
    const picture = await createImageBitmap(new Blob([new Uint8Array(buffer, 4 + size, head.jpeg)], { type: 'image/jpeg' }));
    const mask = buffer.byteLength > 4 + size + head.jpeg && this.needs.includes('person')
      ? await createImageBitmap(new Blob([new Uint8Array(buffer, 4 + size + head.jpeg)], { type: 'image/jpeg' })) : null;
    if (mask) this.cutOut(mask, head.seq);
    // No value means that this model skipped the frame, so the last result stays.
    if (head.face && this.needs.includes('face')) this.face = head.face;
    if (head.pose && this.needs.includes('pose')) this.pose = head.pose;
    this.frame?.close();
    this.frame = picture;
    this.ingest(head);
  }

  // The mask arrives as a grey picture: turn grey into transparency, so only the person is solid.
  cutOut(mask, seq) {
    const m = this.maskCanvas ||= document.createElement('canvas'), q = m.getContext('2d', { willReadFrequently: true });
    if (m.width !== mask.width || m.height !== mask.height) { m.width = mask.width; m.height = mask.height; }
    q.drawImage(mask, 0, 0); mask.close();
    const data = q.getImageData(0, 0, m.width, m.height), d = data.data;
    for (let i = 0; i < d.length; i += 4) d[i + 3] = d[i];
    q.putImageData(data, 0, 0);
    this.maskSeq = seq;
  }

  ingest(head) {
    this.info = head;
    const now = performance.now();
    for (const h of head.hands) {
      let hand = this.map.get(h.id);
      if (!hand) {
        hand = { id: h.id, norm: h.pts.map(p => [...p]), gesture: h.gesture, candidate: h.gesture, count: 0, vx: 0, vy: 0 };
        this.map.set(h.id, hand);
      }
      const [x, y] = h.pts[9], gap = head.t - hand.at;
      if (gap > 0) { hand.vx = (x - hand.x) / Math.max(gap, .02); hand.vy = (y - hand.y) / Math.max(gap, .02); }
      hand.x = x; hand.y = y; hand.at = head.t;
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
    const now = performance.now(), f = this.fit(W, H), k = 1 - Math.exp(-dt * 60);
    for (const [id, hand] of this.map) {
      const late = now - hand.seen;
      if (late > LOST) { this.map.delete(id); continue; }
      // A very fast hand can be too blurred for a frame or two: let it glide on instead of stopping dead.
      if (late > 60 && late < 180) {
        const go = dt * (180 - late) / 120;
        for (const p of hand.target) { p[0] += hand.vx * go; p[1] += hand.vy * go; }
      }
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
