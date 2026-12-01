// Poses and moves for the blocky cast. Pure functions of time; they return pose objects for setPose,
// plus where the body is (y lift, squash) so shots can place the root.
import { RIG } from './chars.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const mix = (A, B, k) => { const o = {}; for (const key of new Set([...Object.keys(A), ...Object.keys(B)])) {
  const a = A[key] ?? (Array.isArray(B[key]) ? [0, 0, 0] : 0), b = B[key] ?? (Array.isArray(A[key]) ? [0, 0, 0] : 0);
  o[key] = Array.isArray(a) ? a.map((x, i) => lerp(x, b[i], k)) : lerp(a, b, k); } return o; };
export { mix };

// pelvis drop that keeps the feet on the floor for given hip/knee bends
export const legDrop = (hip, knee) => RIG.thigh * Math.cos(hip) + RIG.shin * Math.cos(hip + knee) - (RIG.thigh + RIG.shin);
export function grounded(p) {
  const d = Math.min(legDrop(p.lHip?.[0] || 0, p.lKn?.[0] || 0), legDrop(p.rHip?.[0] || 0, p.rKn?.[0] || 0));
  p.drop = (p.drop || 0) + d; return p;
}

export function stand(t = 0, extra = {}) {
  const s = Math.sin(t * 0.9), b = Math.sin(t * 2.2);
  return Object.assign({
    lSh: [0.04, 0, 0.14 + b * 0.01], rSh: [0.04, 0, -0.14 - b * 0.01], lEl: [-0.2, 0, 0], rEl: [-0.2, 0, 0],
    lHip: [0, 0, 0.04 + s * 0.015], rHip: [0, 0, -0.04 + s * 0.015], pelvis: [0, 0, -s * 0.02],
    chest: [b * 0.012, 0, s * 0.015], head: [Math.sin(t * 0.7) * 0.025, Math.sin(t * 0.5) * 0.05, 0], breath: b, hair: [b * 0.01, 0, 0],
  }, extra);
}
// proud chest-out pose (crowd showing off): hands on hips, one foot forward to show the shoe
export function showOff(t, i = 0) {
  const b = Math.sin(t * 2.4 + i);
  return grounded({
    lSh: [0.1, 0, 0.75], rSh: [0.1, 0, -0.75], lEl: [-1.9, 0.3, 0], rEl: [-1.9, -0.3, 0], lWr: [0, 0, 0], rWr: [0, 0, 0],
    lHip: [-0.45, 0, 0.08], lKn: [0.12, 0, 0], lAn: [-0.25, 0, 0], rHip: [0.05, 0, -0.05],
    spine: [-0.08, 0, 0], chest: [-0.06 + b * 0.015, 0, 0], neck: [-0.1, 0, 0], head: [-0.06, Math.sin(t * 0.8 + i) * 0.12, 0], breath: b,
  });
}
export function runPose(phase, k = 1) {
  const a = phase * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
  const knee = x => Math.max(0, Math.sin(x)) * 1.5 + 0.25;
  return {
    lHip: [-s * 0.85 * k - 0.15 * k, 0, 0.03], rHip: [s * 0.85 * k - 0.15 * k, 0, -0.03],
    lKn: [knee(a + Math.PI) * k, 0, 0], rKn: [knee(a) * k, 0, 0], lAn: [s * 0.3 * k, 0, 0], rAn: [-s * 0.3 * k, 0, 0],
    lSh: [s * 1.0 * k, 0, 0.12], rSh: [-s * 1.0 * k, 0, -0.12], lEl: [-1.4 * k, 0, 0], rEl: [-1.4 * k, 0, 0],
    spine: [0.22 * k, c * 0.08 * k, 0], chest: [0, -c * 0.16 * k, 0], neck: [-0.15 * k, 0, 0], head: [0, c * 0.05 * k, 0],
    drop: -0.06 * k + Math.abs(c) * 0.05 * k, hair: [-0.25 * k + Math.abs(c) * 0.08, 0, 0],
  };
}

// A jump: crouch (anticipation) from t0-crouch, takeoff at t0, airborne for T s with peak lift H (pelvis),
// compressed landing, recovery. Returns { pose, y, squash, u (0..1 airborne), phase }.
const CROUCH = grounded({ lHip: [-1.0, 0, 0.06], rHip: [-1.0, 0, -0.06], lKn: [1.75, 0, 0], rKn: [1.75, 0, 0], lAn: [-0.6, 0, 0], rAn: [-0.6, 0, 0],
  spine: [0.55, 0, 0], neck: [-0.35, 0, 0], lSh: [0.9, 0, 0.25], rSh: [0.9, 0, -0.25], lEl: [-0.3, 0, 0], rEl: [-0.3, 0, 0], hair: [0.1, 0, 0] });
const LAUNCH = { lHip: [0.15, 0, 0.05], rHip: [0.15, 0, -0.05], lAn: [0.6, 0, 0], rAn: [0.6, 0, 0], spine: [-0.05, 0, 0],
  lSh: [-2.7, 0, 0.3], rSh: [-2.7, 0, -0.3], lEl: [-0.15, 0, 0], rEl: [-0.15, 0, 0], neck: [-0.15, 0, 0], hair: [0.35, 0, 0] };
const TUCK = { lHip: [-1.5, 0, 0.12], rHip: [-1.3, 0, -0.12], lKn: [2.0, 0, 0], rKn: [1.9, 0, 0], lAn: [0.2, 0, 0], rAn: [0.2, 0, 0],
  spine: [0.15, 0, 0], lSh: [-1.6, 0, 0.9], rSh: [-1.6, 0, -0.9], lEl: [-0.5, 0, 0], rEl: [-0.5, 0, 0], neck: [-0.1, 0, 0], hair: [-0.2, 0, 0] };
const REACH = { lHip: [-0.7, 0, 0.08], rHip: [-0.7, 0, -0.08], lKn: [0.5, 0, 0], rKn: [0.5, 0, 0], lAn: [-0.2, 0, 0], rAn: [-0.2, 0, 0],
  spine: [0.2, 0, 0], lSh: [-1.2, 0, 0.9], rSh: [-1.2, 0, -0.9], lEl: [-0.2, 0, 0], rEl: [-0.2, 0, 0], hair: [-0.35, 0, 0] };
const LAND = grounded({ lHip: [-1.1, 0, 0.1], rHip: [-1.1, 0, -0.1], lKn: [1.9, 0, 0], rKn: [1.9, 0, 0], lAn: [-0.7, 0, 0], rAn: [-0.7, 0, 0],
  spine: [0.65, 0, 0], neck: [-0.4, 0, 0], lSh: [-0.9, 0, 0.8], rSh: [-0.9, 0, -0.8], lEl: [-0.4, 0, 0], rEl: [-0.4, 0, 0], hair: [0.5, 0, 0] });

export function jump(t, { t0, T = 0.6, H = 0.5, crouch = 0.24, base = null, tuck = 1, rec = 0.45 }) {
  const B = base || stand(t);
  let pose, y = 0, squash = 0, u = 0, phase = 'ground';
  if (t < t0 - crouch) pose = B;
  else if (t < t0) { const k = sm((t - (t0 - crouch)) / crouch); pose = mix(B, CROUCH, k); squash = 0.07 * k; phase = 'crouch'; }
  else if (t < t0 + T) {
    u = (t - t0) / T; y = 4 * H * u * (1 - u); phase = 'air';
    const kl = sm(u / 0.18), kt = sm((u - 0.12) / 0.3) * tuck, kr = sm((u - 0.62) / 0.33);
    pose = mix(mix(mix(CROUCH, LAUNCH, kl), TUCK, kt), REACH, kr);
    squash = u < 0.2 ? -0.09 * Math.sin(Math.PI * u / 0.2) : 0;
    pose.drop = lerp(CROUCH.drop, 0, kl);
  } else {
    const r = (t - t0 - T) / rec; phase = r < 1 ? 'land' : 'ground';
    const k = r < 0.25 ? sm(r / 0.25) : 1 - sm((r - 0.25) / 0.75);
    pose = mix(mix(REACH, LAND, sm(r / 0.18)), B, sm((r - 0.3) / 0.7));
    squash = 0.12 * k * Math.exp(-r * 2);
    pose.drop = lerp(lerp(-0.05, LAND.drop, sm(r / 0.18)), B.drop || 0, sm((r - 0.3) / 0.7));
  }
  return { pose, y, squash, u, phase };
}

// a hop in place: tiny "practice jump" (used by the coach and the class)
export const hop = (t, t0, H = 0.18) => jump(t, { t0, T: 0.36, H, crouch: 0.16, tuck: 0.35, rec: 0.3 });

export function laugh(t, extra = {}) { // pointing laugh, bouncing
  const b = Math.abs(Math.sin(t * 11)) ;
  return grounded(Object.assign({
    rSh: [-1.45, -0.15, -0.1], rEl: [-0.08, 0, 0], lSh: [0.25, 0, 0.5], lEl: [-1.9, 0.6, 0],
    spine: [-0.18 - b * 0.06, 0, 0], chest: [-0.1 - b * 0.05, 0, 0], neck: [-0.2 - b * 0.08, 0, 0], head: [-0.05, 0.1, 0],
    lHip: [0.03, 0, 0.06], rHip: [0.03, 0, -0.06], lKn: [0.1, 0, 0], rKn: [0.1, 0, 0], drop: -b * 0.02, breath: b * 2, hair: [b * 0.06, 0, 0],
  }, extra));
}
export function clap(t, rate = 5, extra = {}) {
  const c = (Math.sin(t * rate * Math.PI * 2) + 1) / 2;
  return grounded(Object.assign({
    lSh: [-1.15, 0.0, 0.0 + c * 0.45], rSh: [-1.15, 0.0, -0.0 - c * 0.45], lEl: [-1.0, -0.7, 0], rEl: [-1.0, 0.7, 0],
    spine: [0.05, 0, 0], neck: [0, 0, 0], head: [0.02, 0, 0], breath: Math.sin(t * 2),
  }, extra));
}
export function lookUp(t, k = 1, extra = {}) {
  return Object.assign(stand(t), { neck: [-0.45 * k, 0, 0], head: [-0.25 * k, 0, 0], spine: [-0.12 * k, 0, 0], lSh: [0.1, 0, 0.25 * k], rSh: [0.1, 0, -0.25 * k] }, extra);
}
export function examine(t, k = 1) { // looks down at his slippers, lifts one foot to inspect it
  const B = stand(t);
  const P = grounded({ ...B, neck: [0.45, 0, 0], head: [0.35, 0, 0], spine: [0.35, 0, 0], lSh: [0.25, 0, 0.3], rSh: [0.25, 0, -0.3], lEl: [-0.5, 0, 0], rEl: [-0.5, 0, 0],
    rHip: [-0.55, 0, -0.06], rKn: [0.9, 0, 0], rAn: [-0.35, 0, 0], lKn: [0.15, 0, 0] });
  P.drop = legDrop(0, 0.15);
  return mix(B, P, k);
}
export function nod(t, t0, extra = {}) { // two firm nods starting at t0
  const u = t - t0; const n = u > 0 && u < 0.7 ? Math.sin(u / 0.7 * Math.PI * 2) * 0.32 * (1 - u / 0.9) : 0;
  return { ...stand(t), neck: [Math.max(0, n), 0, 0], head: [Math.max(0, n) * 0.5, 0, 0], ...extra };
}
export function coach(t, extra = {}) { // hands-behind-back, chin up: the legendary coach stance
  return grounded(Object.assign(stand(t), { lSh: [0.55, 0, 0.25], rSh: [0.55, 0, -0.25], lEl: [-0.9, 0, 0], rEl: [-0.9, 0, 0], spine: [-0.05, 0, 0], neck: [-0.12, 0, 0], lHip: [0, 0, 0.12], rHip: [0, 0, -0.12] }, extra));
}
export function awe(t, extra = {}) { // admiring: hands clasped at chest, leaning in
  return grounded(Object.assign(stand(t), { lSh: [-0.9, 0, 0.1], rSh: [-0.9, 0, -0.1], lEl: [-1.6, -0.6, 0], rEl: [-1.6, 0.6, 0], spine: [0.12, 0, 0], neck: [-0.05, 0, 0] }, extra));
}
export function walk(phase, k = 1) {
  const a = phase * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
  return {
    lHip: [-s * 0.45 * k, 0, 0.03], rHip: [s * 0.45 * k, 0, -0.03], lKn: [Math.max(0, Math.sin(a + Math.PI)) * 0.9 * k, 0, 0], rKn: [Math.max(0, s) * 0.9 * k, 0, 0],
    lSh: [s * 0.5 * k, 0, 0.12], rSh: [-s * 0.5 * k, 0, -0.12], lEl: [-0.35, 0, 0], rEl: [-0.35, 0, 0],
    spine: [0.04 * k, c * 0.06 * k, 0], chest: [0, -c * 0.1 * k, 0], pelvis: [0, s * 0.06 * k, s * 0.04 * k], drop: -Math.abs(c) * 0.035 * k,
  };
}
