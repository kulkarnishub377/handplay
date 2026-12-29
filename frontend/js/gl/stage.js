// The 3D stage: draws the camera picture and puts lit, shadowed 3D objects into it.
//
// World units: the screen is 10 units tall and the plane z = 0 lines up exactly with it,
// so stage.at(x, y) turns a hand position in pixels into a place in the 3D world.
import * as T from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { got } from './kit.js';

const FOV = 32, TALL = 10, DIST = TALL / 2 / Math.tan(FOV * Math.PI / 360);
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fragmentShader, uniforms, defines = {}) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, blending: T.NoBlending });

const DOWN = `varying vec2 vUv; uniform sampler2D src; uniform vec2 texel; uniform float first;
vec3 s(vec2 o) { vec3 c = texture2D(src, vUv + o * texel).rgb; return first > .5 ? min(max(c - .85, 0.) , vec3(24.)) : c; }
void main() {
  vec3 a = s(vec2(-1, -1)) + s(vec2(1, -1)) + s(vec2(-1, 1)) + s(vec2(1, 1));
  vec3 b = s(vec2(-2, 0)) + s(vec2(2, 0)) + s(vec2(0, -2)) + s(vec2(0, 2));
  vec3 d = s(vec2(-2, -2)) + s(vec2(2, -2)) + s(vec2(-2, 2)) + s(vec2(2, 2));
  gl_FragColor = vec4(a * .125 + b * .0625 + d * .03125 + s(vec2(0)) * .125, 1.);
}`;
const UP = `varying vec2 vUv; uniform sampler2D src, base; uniform vec2 texel; uniform float mixIn;
vec3 s(vec2 o) { return texture2D(src, vUv + o * texel).rgb; }
void main() {
  vec3 c = s(vec2(0)) * 4. + (s(vec2(-1, 0)) + s(vec2(1, 0)) + s(vec2(0, -1)) + s(vec2(0, 1))) * 2. + s(vec2(-1, -1)) + s(vec2(1, -1)) + s(vec2(-1, 1)) + s(vec2(1, 1));
  gl_FragColor = vec4(texture2D(base, vUv).rgb + c / 16. * mixIn, 1.);
}`;
// Camera picture, scene, bloom, shock waves and lens effects are put together here.
const FINAL = `varying vec2 vUv; uniform sampler2D cam, scene, bloom, wide; uniform vec4 rect; uniform vec2 size, camSize;
uniform float dim, bloomK, light, flash, vignette, hasCam, grain, time, split; uniform vec3 tint, flashColor; uniform vec4 waves[4]; uniform vec4 lens;
vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 toScreen(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(.0031308)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 aces(vec3 x) { x *= .82; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
vec3 photo(vec2 px) {   // Catmull-Rom: keeps the camera picture sharp when it is enlarged
  vec2 uv = (px - rect.xy) / rect.zw, p = uv * camSize, c = floor(p - .5) + .5, f = p - c, t = 1. / camSize;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2;
  vec2 p0 = (c - 1.) * t, p3 = (c + 2.) * t, p12 = (c + w2 / w12) * t;
  vec4 r = vec4(texture2D(cam, vec2(p12.x, p0.y)).rgb, 1.) * w12.x * w0.y + vec4(texture2D(cam, vec2(p0.x, p12.y)).rgb, 1.) * w0.x * w12.y + vec4(texture2D(cam, p12).rgb, 1.) * w12.x * w12.y
    + vec4(texture2D(cam, vec2(p3.x, p12.y)).rgb, 1.) * w3.x * w12.y + vec4(texture2D(cam, vec2(p12.x, p3.y)).rgb, 1.) * w12.x * w3.y;
  return clamp(r.rgb / r.a, 0., 1.);
}
void main() {
  vec2 px = vec2(vUv.x, 1. - vUv.y) * size, bend = vec2(0.);
  for (int i = 0; i < 4; i++) { vec2 d = px - waves[i].xy; float l = length(d) + .001, w = size.y * .07, k = (l - waves[i].z) / w; bend += d / l * exp(-k * k) * k * waves[i].w; }
  if (lens.z > 0.) { vec2 d = px - lens.xy; float l = length(d) / lens.z; if (l < 1.) bend -= d * (1. - l) * (1. - l) * lens.w; }
  vec2 q = px + bend, suv = vec2(q.x, size.y - q.y) / size;
  vec4 s = texture2D(scene, suv); vec3 glow = texture2D(bloom, vUv).rgb, room = texture2D(wide, vUv).rgb;
  vec3 c = vec3(0.);
  if (hasCam > .5) { c = photo(q); if (split > 0.) { vec2 e = (vUv - .5) * split * size.y * .02; c.r = photo(q + e).r; c.b = photo(q - e).b; } c = toLinear(c); }
  c *= (1. - dim) * tint * (1. - clamp(s.a, 0., 1.)) * (1. + room * light);
  vec3 lit = aces(s.rgb + glow * bloomK + flashColor * flash);
  vec3 o = 1. - (1. - min(c, 1.)) * (1. - lit);
  vec2 v = vUv - .5; o *= 1. - vignette * smoothstep(.25, .85, dot(v, v) * 1.9);
  o = toScreen(o); o += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) * grain;
  gl_FragColor = vec4(o, 1.);
}`;

export class Stage {
  constructor(canvas) {
    const r = this.renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
    r.autoClear = false; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.info.autoReset = false;
    this.camera = new T.PerspectiveCamera(FOV, 1, .1, 400); this.camera.position.z = DIST;
    this.cam = new T.Texture(); this.cam.minFilter = this.cam.magFilter = T.LinearFilter; this.cam.generateMipmaps = false; this.cam.flipY = false;
    this.black = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.flat = new T.Scene().add(this.quad); this.ortho = new T.Camera();
    this.down = pass(DOWN, { src: { value: null }, texel: { value: new T.Vector2() }, first: { value: 0 } });
    this.up = pass(UP, { src: { value: null }, base: { value: null }, texel: { value: new T.Vector2() }, mixIn: { value: .8 } });
    const u = this.u = { cam: { value: this.cam }, scene: { value: null }, bloom: { value: this.black }, wide: { value: this.black }, rect: { value: new T.Vector4() }, size: { value: new T.Vector2(1, 1) }, camSize: { value: new T.Vector2(1280, 720) },
      dim: { value: 0 }, bloomK: { value: .55 }, light: { value: 1.6 }, flash: { value: 0 }, vignette: { value: 0 }, hasCam: { value: 0 }, grain: { value: .012 }, time: { value: 0 }, split: { value: 0 },
      tint: { value: new T.Vector3(1, 1, 1) }, flashColor: { value: new T.Color(1, 1, 1) }, waves: { value: Array.from({ length: 4 }, () => new T.Vector4(0, 0, -1e4, 0)) }, lens: { value: new T.Vector4() } };
    this.final = pass(FINAL, u);
    this.quality = .8; this.slow = 0; this.quick = 0; this.waves = []; this.time = 0; this.room = { level: .5, color: new T.Color(1, 1, 1), side: 0 };
    this.probe = document.createElement('canvas'); this.probe.width = 16; this.probe.height = 9; this.probe2d = this.probe.getContext('2d', { willReadFrequently: true });
    this.reset();
  }

  // An empty scene with a photo-studio light set-up that follows the light in the room.
  reset() {
    this.scene?.traverse(o => { if (o.userData.own) { o.geometry?.dispose(); [].concat(o.material || []).forEach(m => m.dispose()); } if (o.isInstancedMesh) o.dispose(); if (o.isLight) o.dispose?.(); });
    const s = this.scene = new T.Scene();
    s.environment = this.env || null; s.environmentIntensity = .9;
    const key = this.key = new T.DirectionalLight(0xffffff, 2.6); key.position.set(-4, 8, 9); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0006; key.shadow.normalBias = .03; key.shadow.radius = 4;
    Object.assign(key.shadow.camera, { left: -10, right: 10, top: 7, bottom: -7, near: .5, far: 40 });
    s.add(key, key.target);
    this.camera.position.set(0, 0, DIST); this.camera.rotation.set(0, 0, 0); this.shakeBy = 0;
    this.follow = true; this.keyPower = 2.6; this.waves = [];
    Object.assign(this.u.lens.value, { x: 0, y: 0, z: 0, w: 0 }); this.u.flash.value = 0; this.u.vignette.value = 0; this.u.split.value = 0; this.u.bloomK.value = .55; this.u.light.value = 1.6; this.u.tint.value.set(1, 1, 1);
    this.used = false;
    return s;
  }

  resize(w, h, ratio) {
    ratio = Math.min(ratio, Math.max(1, 1080 / h));
    this.w = w; this.h = h; this.ratio = ratio;
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.u.size.value.set(w, h); this.targets();
  }
  targets() {
    this.target?.dispose(); this.mips?.forEach(m => { m[0].dispose(); m[1].dispose(); });
    // At most 720 lines of 3D. On a laptop the graphics chip and the processor share their power, so more
    // lines would slow the hand tracking down. The camera picture and the text stay sharp.
    const k = Math.min(this.ratio, 720 / this.h) * this.quality, w = Math.max(64, Math.round(this.w * k)), h = Math.max(64, Math.round(this.h * k));
    this.target = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: 4 });
    this.mips = Array.from({ length: 6 }, (_, i) => [0, 1].map(() => new T.WebGLRenderTarget(Math.max(4, w >> (i + 1)), Math.max(4, h >> (i + 1)), { type: T.HalfFloatType, depthBuffer: false })));
    this.u.scene.value = this.target.texture;
  }

  // ---- places ----
  get unit() { return this.h / TALL; }                       // pixels per world unit
  get wide() { return TALL * this.w / this.h; }              // world units across
  at(x, y, z = 0, out = new T.Vector3()) {                   // where a pixel is, on a plane at depth z
    const k = (DIST - z) / DIST / this.unit;
    return out.set((x - this.w / 2) * k, (this.h / 2 - y) * k, z);
  }
  toScreen(v) { const p = v.clone().project(this.camera); return { x: (p.x + 1) / 2 * this.w, y: (1 - p.y) / 2 * this.h }; }

  // ---- effects on the whole picture ----
  wave(x, y, power = 1, time = .7) { this.waves.push({ x, y, power, time, age: 0 }); if (this.waves.length > 4) this.waves.shift(); }
  shake(power) { this.shakeBy = Math.max(this.shakeBy || 0, power); }
  flash(power, color = 0xffffff) { this.u.flash.value = Math.max(this.u.flash.value, power); this.u.flashColor.value.set(color); }

  async light(url) {
    const hdr = await new HDRLoader().loadAsync(url), gen = this.pmrem ||= new T.PMREMGenerator(this.renderer);
    const map = gen.fromEquirectangular(hdr).texture; hdr.dispose();
    return map;
  }

  picture(frame) {
    if (!frame || frame === this.frame) return;
    if (this.cam.image && (this.cam.image.width !== frame.width || this.cam.image.height !== frame.height)) this.cam.dispose();
    this.frame = frame; this.cam.image = frame; this.cam.needsUpdate = true; this.u.hasCam.value = 1; this.u.camSize.value.set(frame.width, frame.height);
    if ((this.probeIn = (this.probeIn || 0) - 1) > 0) return;
    this.probeIn = 12;   // look at the light in the room a few times a second
    this.probe2d.drawImage(frame, 0, 0, 16, 9);
    const d = this.probe2d.getImageData(0, 0, 16, 9).data, c = [0, 0, 0]; let left = 0, right = 0;
    for (let i = 0; i < d.length; i += 4) { const l = d[i] + d[i + 1] + d[i + 2]; if ((i / 4) % 16 < 8) left += l; else right += l; for (let k = 0; k < 3; k++) c[k] += d[i + k]; }
    const sum = c[0] + c[1] + c[2] + 1, level = sum / (144 * 765);
    this.room.level += (level - this.room.level) * .3; this.room.side += ((right - left) / (right + left + 1) - this.room.side) * .3;
    this.room.color.lerp(new T.Color(c[0] / sum * 3, c[1] / sum * 3, c[2] / sum * 3).lerp(new T.Color(1, 1, 1), .45), .3);
  }

  draw(shader, target) { this.quad.material = shader; this.renderer.setRenderTarget(target); this.renderer.render(this.flat, this.ortho); }

  render(dt, rect, dim) {
    const { renderer: r, u, scene } = this; this.time += dt; r.info.reset();
    u.time.value = this.time % 10; u.rect.value.set(rect.x, rect.y, rect.w, rect.h); u.dim.value = dim;
    if (this.follow) {
      const k = Math.min(1.25, .45 + this.room.level * 1.4);
      this.key.intensity = this.keyPower * k; this.key.color.copy(this.room.color); this.key.position.x = -4 + Math.max(-9, Math.min(9, this.room.side * 26)) + 0; scene.environmentIntensity = .95 * k;
    }
    this.waves.forEach(w => { w.age += dt; }); this.waves = this.waves.filter(w => w.age < w.time);
    u.waves.value.forEach((v, i) => { const w = this.waves[i]; if (!w) return void v.set(0, 0, -1e4, 0); const t = w.age / w.time; v.set(w.x, w.y, Math.sqrt(t) * this.h * .9 * (.5 + w.power * .5), this.h * .035 * w.power * (1 - t) ** 2); });
    u.flash.value = Math.max(0, u.flash.value - dt * 4 * (.3 + u.flash.value));
    this.shakeBy = Math.max(0, (this.shakeBy || 0) - dt * 1.8);
    const s = this.shakeBy ** 2 * .35; this.camera.position.x = Math.sin(this.time * 61) * s; this.camera.position.y = Math.cos(this.time * 47) * s;
    r.setRenderTarget(this.target); r.setClearColor(0, 0); r.clear();
    if (this.used) {
      r.render(scene, this.camera);
      let src = this.target.texture;
      this.mips.forEach(([a], i) => { this.down.uniforms.src.value = src; this.down.uniforms.first.value = i ? 0 : 1; this.down.uniforms.texel.value.set(1 / (src.image?.width || a.width * 2), 1 / (src.image?.height || a.height * 2)); this.draw(this.down, a); src = a.texture; });
      for (let i = this.mips.length - 2; i >= 0; i--) { const [a, b] = this.mips[i]; this.up.uniforms.src.value = src; this.up.uniforms.base.value = a.texture; this.up.uniforms.texel.value.set(1 / this.mips[i + 1][0].width, 1 / this.mips[i + 1][0].height); this.draw(this.up, b); src = b.texture; }
      u.bloom.value = src; u.wide.value = this.mips[4][1].texture;
    } else u.bloom.value = u.wide.value = this.black;
    this.draw(this.final, null);
  }

  // Sends textures and shaders to the graphics chip before they are needed, so nothing stutters later.
  async warm(names) {
    const seen = new Set(), group = new T.Group();
    for (const name of names) { const v = got(name); if (v.isTexture) seen.add(v); else if (v.traverse) { const c = v.clone(true); group.add(c); c.traverse(o => { for (const m of [].concat(o.material || [])) for (const k in m) if (m[k]?.isTexture) seen.add(m[k]); }); } }
    let n = 0; for (const t of seen) { if (t.isRenderTargetTexture) continue; this.renderer.initTexture(t); if (!(++n % 6)) await new Promise(r => setTimeout(r)); }
    this.scene.environment = this.env || null; this.renderer.setRenderTarget(this.target);
    await this.renderer.compileAsync(group, this.camera, this.scene); this.props = group;
  }
  // Draws everything a game may show once, unseen, and waits until the graphics chip has finished.
  async ready(prime) {
    const { renderer: r, scene, camera, props } = this, gl = r.getContext(), old = new Set(scene.children), undo = prime?.();
    if (props) scene.add(props);
    for (const o of scene.children) if (!old.has(o)) o.traverse(q => { if (!q.isLight) q.layers.set(1); });   // the player's camera only sees layer 0
    try {
      r.setRenderTarget(this.target); await r.compileAsync(scene, camera);
      if (scene !== this.scene) return;
      camera.layers.enable(1); r.setRenderTarget(this.target); r.render(scene, camera);
    } finally { camera.layers.disable(1); if (props) scene.remove(props); this.props = null; undo?.(); }
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), end = performance.now() + 8000; gl.flush();
    while (gl.getSyncParameter(done, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() < end) await new Promise(k => setTimeout(k, 16));
    gl.deleteSync(done);
  }

  // Lowers the 3D resolution a little on slow graphics chips, and raises it again when there is room.
  // Slow hand tracking counts as well: it needs the same power.
  pace(ms, tracking = 0) {
    if (!this.used || ms > 200) return;
    this.mean = (this.mean || 16) + (ms - (this.mean || 16)) * .05;
    this.busy = (this.busy || 20) + (tracking - (this.busy || 20)) * .02;
    this.slow = this.mean > 24 || this.busy > 38 ? this.slow + ms : 0; this.quick = this.mean < 17.6 && this.busy < 24 ? this.quick + ms : 0;
    if (this.slow > 900 && this.quality > .5) { this.quality = Math.max(.5, this.quality * .82); this.limit = this.quality; this.slow = 0; this.mean = 17; this.busy = 28; this.targets(); }
    else if (this.quick > 9000 && this.quality < Math.min(1, (this.limit || 1) * 1.1)) { this.quality = Math.min(1, this.quality * 1.1); this.quick = 0; this.targets(); }
  }
}
