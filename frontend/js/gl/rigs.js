// Jointed models: the robot hand, the wooden figure and the bones of a hand.
import { T, cloneRig, got, clamp } from './kit.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const find = (root, name) => { let hit = null; root.traverse(o => { if (!hit && o.name === name) hit = o; }); return hit; };

// ---- robot hand ----
// Every part keeps its place in one shared frame, so a joint is a turn around a point in that frame.
const FINGERS = [
  [['polySurface1', [-.5, 2.4, 1.6]], ['polySurface28', [-1.5, 4.5, 3]], ['polySurface19', [-2.5, 5.95, 4]]],
  [['pCube19', [0, 7.5, 2.07]], ['pCube20', [-.25, 9.6, 2.2]], ['polySurface17', [-.8, 11.4, 2.35]]],
  [['pCube21', [0, 7.8, .6]], ['polySurface12', [-.3, 10, .65]], ['polySurface30', [-1, 12, .68]]],
  [['pCube22', [0, 7.7, -.98]], ['pCube23', [-.3, 9.7, -1]], ['polySurface31', [-.95, 11.45, -.98]]],
  [['pCube24', [0, 7.4, -2.4]], ['pCube25', [-.4, 9.25, -2.5]], ['polySurface32', [-1, 10.7, -2.55]]],
];
const THUMB = [V(-.5, .72, -.1).normalize(), V(-.35, .62, -.62).normalize()], Zed = V(0, 0, 1);
export const SIGNS = { fist: [1, 1, 1, 1, 1], open: [0, 0, 0, 0, 0], point: [1, 0, 1, 1, 1], peace: [1, 0, 0, 1, 1], three: [1, 0, 0, 0, 1], rock: [1, 0, 1, 1, 0], ok: [.62, .62, .06, .02, 0], gun: [0, 0, 1, 1, 1], call: [0, 1, 1, 1, 0], up: [0, 1, 1, 1, 1], curl: [0, .75, 0, 0, 0] };
export class RobotHand {
  constructor(size = 4) {
    const m = this.model = got('rps/hand').clone(true), box = new T.Box3().setFromObject(m), k = box.getSize(V()).y; m.position.copy(box.getCenter(V())).negate();
    this.o = new T.Group(); this.o.add(m); this.o.scale.setScalar(size / k); this.curl = [0, 0, 0, 0, 0]; this.speed = [0, 0, 0, 0, 0]; this.want = SIGNS.open;
    this.parts = FINGERS.map(f => f.map(([name, p]) => ({ o: find(m, name), p: V(...p) })));
  }
  pose(name) { this.want = SIGNS[name] || name; }
  update(dt, stiff = 160) {
    const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n;
    for (let i = 0; i < 5; i++) { for (let s = 0; s < n; s++) { this.speed[i] += ((this.want[i] - this.curl[i]) * stiff - this.speed[i] * 17) * h; this.curl[i] += this.speed[i] * h; } this.bend(i, clamp(this.curl[i], -.06, 1.06)); }
  }
  bend(i, c) {
    this.parts[i].forEach(({ o, p }, j) => { if (!o) return; if (i) o.quaternion.setFromAxisAngle(Zed, c * [1.32, 1.62, 1.05][j]); else o.quaternion.setFromAxisAngle(THUMB[Math.min(j, 1)], c * [.62, .55, .8][j]); o.position.copy(p).sub(p.clone().applyQuaternion(o.quaternion)); });
  }
}

// ---- wooden figure ----
export class Figure {
  constructor(size = 6) {
    const m = cloneRig(got('pose/mannequin')); this.o = new T.Group(); this.o.add(m); m.updateMatrixWorld(true); this.bones = {}; m.traverse(o => { if (o.isBone) this.bones[o.name.replace(/^mixamorig|_\d+$/g, '')] = o; if (o.isMesh) o.frustumCulled = false; });
    this.k = size / 15.7; m.scale.multiplyScalar(this.k); this.angles = [20, 15, 20, 15]; this.speed = [0, 0, 0, 0]; this.want = [...this.angles];
  }
  aim(from, to, dir) {   // turn a bone so that its child lies in a direction
    const a = this.bones[from], b = this.bones[to]; if (!a || !b) return; a.updateWorldMatrix(true, true); const now = b.getWorldPosition(V()).sub(a.getWorldPosition(V())).normalize(), turn = new T.Quaternion().setFromUnitVectors(now, dir), world = a.getWorldQuaternion(new T.Quaternion()).premultiply(turn); a.quaternion.copy(a.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(world)); a.updateWorldMatrix(false, true);
  }
  // Angles in degrees: 0 hangs down, 90 points out to the side, 180 points up.
  update(dt) {
    const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n, d = (deg, s) => V(s * Math.sin(deg * Math.PI / 180), -Math.cos(deg * Math.PI / 180), .12).normalize().applyQuaternion(this.o.quaternion);
    for (let i = 0; i < 4; i++) for (let s = 0; s < n; s++) { this.speed[i] += ((this.want[i] - this.angles[i]) * 95 - this.speed[i] * 12) * h; this.angles[i] += this.speed[i] * h; }
    const [a, b, c, e] = this.angles; this.aim('LeftArm', 'LeftForeArm', d(a, 1)); this.aim('LeftForeArm', 'LeftHand', d(b, 1)); this.aim('RightArm', 'RightForeArm', d(c, -1)); this.aim('RightForeArm', 'RightHand', d(e, -1));
  }
}

// ---- bones of a hand, laid along the 21 points of a tracked hand ----
const LINKS = [[1, 2, 0], [2, 3, 1], [3, 4, 2], ...[5, 9, 13, 17].flatMap(b => [[b, b + 1, 0], [b + 1, b + 2, 1], [b + 2, b + 3, 2]])];
let shapes = null;
function boneShapes() {
  if (shapes) return shapes; const root = got('lab/bones'), geometry = name => { let g = null; root.traverse(o => { if (!g && o.isMesh && o.name.startsWith(name)) g = o; }); return g; };
  const unit = mesh => { const g = mesh.geometry.clone(); g.computeBoundingBox(); const b = g.boundingBox, l = b.max.z - b.min.z; g.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, -b.min.z); g.scale(1 / l, 1 / l, 1 / l); return g; };
  return shapes = { parts: ['Pointer_phong1_0', 'FingerSeg2_phong1_0', 'FingerSeg3_phong1_0'].map(n => unit(geometry(n))), palm: geometry('Palm_phong1_0').geometry, material: geometry('Palm_phong1_0').material };
}
export class BoneHand {
  constructor(scene) {
    const { parts, palm, material } = boneShapes(), m = this.material = new T.MeshPhysicalMaterial({ map: material.map || null, normalMap: material.normalMap || null, color: '#c9bda4', roughness: .55, clearcoat: .3, clearcoatRoughness: .4, side: T.DoubleSide, envMapIntensity: .55 }); this.o = new T.Group(); scene.add(this.o);
    const mesh = g => { const q = new T.Mesh(g, m); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; q.matrixAutoUpdate = false; this.o.add(q); return q; };
    this.links = LINKS.map(([a, b, k]) => ({ a, b, k, m: mesh(parts[k]) })); this.palm = mesh(palm);
  }
  set(p) {
    const across = p[5].clone().sub(p[17]), up = p[9].clone().sub(p[0]), face = V().crossVectors(across, up).normalize();
    for (const { a, b, k, m } of this.links) { const z = p[b].clone().sub(p[a]), l = z.length() * (k === 2 ? 1.12 : 1.04), x = V().crossVectors(face, z).normalize(), y = V().crossVectors(z.normalize(), x), w = l * [1.02, 1.1, 1.05][k]; m.matrix.makeBasis(x.multiplyScalar(w), y.multiplyScalar(w), z.multiplyScalar(l)).setPosition(p[a]); }
    // The palm is one piece: stretch it so its knuckles and wrist meet the tracked points.
    const M0 = V(-16.8, 4, -2.9), M1 = V(-6.9, 4, -5.8), M2 = V(-12.6, 4, -20.2), basis = (i, q, w, n) => new T.Matrix4().makeBasis(i.clone().sub(w), q.clone().sub(w), n).setPosition(w), thick = p[5].distanceTo(p[17]) / 10.5;
    this.palm.matrix.copy(basis(p[5], p[17], p[0], face.clone().multiplyScalar(thick))).multiply(basis(M0, M1, M2, V(0, 1, 0)).invert()); this.o.visible = true;
  }
}
export function joints(env, hand) {   // the 21 points of a hand in the 3D world
  const { stage } = env, f = env.fit(), k = f.w / stage.unit; return hand.norm.map(([x, y, z]) => stage.at(f.x + x * f.w, f.y + y * f.h, 0).setZ(-z * k));
}
