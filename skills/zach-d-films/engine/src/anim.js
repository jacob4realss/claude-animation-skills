import * as THREE from 'three';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const easeOut = t => 1 - (1 - clamp(t)) ** 3;
export const easeIn = t => clamp(t) ** 3;
export const easeInOut = t => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
export const range = (t, a, b) => clamp((t - a) / (b - a));

// ---- Motion (motion.dev) ----
// index.html loads Motion's browser build (window.Motion). Its animate() runs on the wall clock, which
// a frame-by-frame renderer can't use, so we take Motion's spring physics and easing curves and sample
// them at the shot time t: every frame stays a pure function of t, and frames can render in any order.
const motion = () => {
  const M = globalThis.Motion;
  if (!M) throw new Error('Motion is not loaded: index.html must load node_modules/motion/dist/motion.js');
  return M;
};
const _springs = new Map();
// value of a Motion spring t seconds after it starts. { from, to, velocity (units/s), stiffness,
// damping, mass } or { from, to, velocity, duration | visualDuration (s), bounce }. Before t = 0: from.
// No rest snapping, so the tail of the settle never jumps.
export function spring(t, { from = 0, to = 1, ...o } = {}) {
  if (t <= 0) return from;
  const key = JSON.stringify([from, to, o]);
  let g = _springs.get(key);
  if (!g) {
    const opts = { keyframes: [from, to], restDelta: 1e-7, restSpeed: 1e-7, ...o };
    if (opts.duration != null) opts.duration *= 1000;            // Motion takes ms here
    g = motion().spring(opts); _springs.set(key, g);
  }
  return g.next(t * 1000).value;
}
// a jolt: starts at 0 with the given velocity and rings back to 0 (recoil, impact shudder)
export const kick = (t, velocity = 1, { stiffness = 300, damping = 16, mass = 1 } = {}) => spring(t, { from: 0, to: 0, velocity, stiffness, damping, mass });
// cubic-bezier easing, as in CSS / Motion
export const bezier = (x1, y1, x2, y2) => { const f = motion().cubicBezier(x1, y1, x2, y2); return t => f(clamp(t)); };
// Motion's named curves (lazy, so this module also loads where Motion isn't there)
export const EASE = {
  get strike() { return bezier(0.55, 0, 0.95, 0.55); },        // gathers speed right up to the hit
  get settle() { return bezier(0.16, 1, 0.3, 1); },            // fast start, long soft landing
  get glide() { return bezier(0.65, 0, 0.35, 1); },            // camera moves: gentle in and out
  get backOut() { const f = motion().backOut; return t => f(clamp(t)); },
  get anticipate() { const f = motion().anticipate; return t => f(clamp(t)); },
};

// keyframes: [[time, value(number|array)], ...]
// ease: a function (each segment eased on its own: it comes to rest at every key), an array of
// functions (one per segment), or 'spline' (the default): a monotone cubic through the keys, so the
// motion carries its speed through every key and never overshoots one (a repeated value holds still).
export function kf(t, keys, ease = 'spline') {
  if (t <= keys[0][0]) return keys[0][1];
  if (t >= keys[keys.length - 1][0]) return keys[keys.length - 1][1];
  let i = 0; while (t > keys[i + 1][0]) i++;
  const [t0, v0] = keys[i], [t1, v1] = keys[i + 1];
  if (ease !== 'spline') {
    const e = Array.isArray(ease) ? ease[i] : ease;
    const k = e((t - t0) / (t1 - t0));
    return Array.isArray(v0) ? v0.map((x, j) => lerp(x, v1[j], k)) : lerp(v0, v1, k);
  }
  const one = (get) => monotone(t, keys, i, get);
  return Array.isArray(v0) ? v0.map((_, j) => one(v => v[j])) : one(v => v);
}
// Fritsch-Carlson monotone cubic Hermite on segment i
function monotone(t, keys, i, get) {
  const n = keys.length;
  const x = k => keys[k][0], y = k => get(keys[k][1]);
  const d = k => (y(k + 1) - y(k)) / (x(k + 1) - x(k));        // secant of segment k
  const slope = k => {
    if (k === 0 || k === n - 1) return 0;                       // start and end at rest
    const a = d(k - 1), b = d(k);
    if (a * b <= 0) return 0;                                   // a turning point: stop there
    const w1 = 2 * (x(k + 1) - x(k)) + (x(k) - x(k - 1)), w2 = (x(k + 1) - x(k)) + 2 * (x(k) - x(k - 1));
    return (w1 + w2) / (w1 / a + w2 / b);
  };
  const h = x(i + 1) - x(i), s = (t - x(i)) / h;
  const m0 = slope(i) * h, m1 = slope(i + 1) * h;
  const s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * y(i) + (s3 - 2 * s2 + s) * m0 + (-2 * s3 + 3 * s2) * y(i + 1) + (s3 - s2) * m1;
}

export const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function cam(fov = 35) {
  const c = new THREE.PerspectiveCamera(fov, 720 / 1280, 0.005, 300);
  return c;
}
export function place(c, pos, look, roll = 0) {
  c.position.set(...pos);
  c.up.set(Math.sin(roll), Math.cos(roll), 0);
  c.lookAt(...look);
}
// subtle handheld drift
export function shake(t, amp = 1, seed = 0) {
  const f = (a, b, c) => Math.sin(t * a + seed) * 0.5 + Math.sin(t * b + seed * 2.3) * 0.3 + Math.sin(t * c + seed * 4.1) * 0.2;
  return [f(1.3, 2.9, 5.1) * 0.006 * amp, f(1.7, 3.3, 4.7) * 0.006 * amp, f(0.9, 2.1, 6.3) * 0.004 * amp];
}

// ---- IK helpers ----
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _pq = new THREE.Quaternion();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
// orient group so local -Y points along dir (world), local +Z as close as possible to hint (world)
export function aimNegY(group, dir, hint) {
  _y.copy(dir).normalize().negate();
  _z.copy(hint).addScaledVector(_y, -hint.dot(_y));
  if (_z.lengthSq() < 1e-8) _z.set(0, 0, 1).addScaledVector(_y, -_y.z);
  _z.normalize();
  _x.crossVectors(_y, _z).normalize();
  _m.makeBasis(_x, _y, _z);
  _q.setFromRotationMatrix(_m);
  group.parent.getWorldQuaternion(_pq);
  group.quaternion.copy(_pq.invert().multiply(_q));
  group.updateMatrixWorld(true);
}

// two-bone arm IK: target is the fist centre (world). pole = where the elbow should point. hint = desired fist +Z (world)
export function ikArm(h, side, target, pole, hint, a = 0.3, b = 0.335) {
  const sh = h.j[side + 'Sh'], el = h.j[side + 'El'], wr = h.j[side + 'Wr'];
  h.root.updateMatrixWorld(true);
  const S = sh.getWorldPosition(new THREE.Vector3());
  const D = target.clone().sub(S);
  const d = Math.min(D.length(), a + b - 1e-3);
  const dir = D.normalize();
  const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  const p = pole.clone().sub(S); p.addScaledVector(dir, -p.dot(dir)).normalize();
  const E = S.clone().addScaledVector(dir, a * cosA).addScaledVector(p, a * sinA);
  aimNegY(sh, E.clone().sub(S), hint);
  const T = S.clone().addScaledVector(dir, d);
  aimNegY(el, T.clone().sub(E), hint);
  wr.rotation.set(0, 0, 0); wr.updateMatrixWorld(true);
}
