// Character motion that obeys the body: planted feet, weight shift, momentum, follow-through.
// Everything is a pure function of time, so any frame can be rendered on its own.
import { walkPose } from './avatar.js';

const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
// distance along a path from keys [[t, d], ...] with smooth speed changes (cubic Hermite with zero end slopes)
export function track(keys) {
  const at = (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 0; i < keys.length - 1; i++) {
      const [t0, d0] = keys[i], [t1, d1] = keys[i + 1];
      if (t <= t1) return d0 + (d1 - d0) * smooth((t - t0) / (t1 - t0));
    }
    return keys.at(-1)[1];
  };
  const h = 1 / 240;
  return {
    d: at,
    v: (t) => (at(t + h) - at(t - h)) / (2 * h),
    a: (t) => (at(t + h) - 2 * at(t) + at(t - h)) / (h * h),
  };
}

// A planted-foot walk driven by a track. A cycle (two steps) covers CYCLE metres, so the phase comes
// straight from the distance travelled: the feet move back exactly as fast as the body moves forward.
export const CYCLE = 1.16, V_WALK = 1.15;
export function walkOn(tr, t, extra = {}) {
  const d = tr.d(t), v = tr.v(t), a = tr.a(t);
  const k = Math.min(1, Math.abs(v) / V_WALK);
  const phase = d / CYCLE;
  const p = walkPose(phase, k, { stride: 0.38, armSwing: 0.45 });
  const ang = phase * Math.PI * 2;
  // weight shift: hips roll over the planted foot; chest counter-rolls
  p.pelvis = [0, Math.sin(ang) * 0.06 * k, Math.sin(ang) * 0.045 * k];
  // momentum: lean into acceleration, head and hair lag behind it
  const lean = Math.max(-0.25, Math.min(0.25, a * 0.05));
  p.spine = [(p.spine?.[0] || 0) + lean + 0.03 * k, p.spine?.[1] || 0, 0];
  p.neck = [-lean * 0.6, 0, 0];
  p.hair = [-lean * 0.5 + Math.cos(ang * 2) * 0.025 * k, 0, Math.sin(ang) * 0.02 * k];
  p.breath = Math.sin(t * 2.1) * (1 - k);
  return Object.assign(p, extra);
}

// standing idle: breathing, slow weight shift, tiny head drift
export function idle(t, extra = {}) {
  const s = Math.sin(t * 0.9), b = Math.sin(t * 2.1);
  const p = {
    lSh: [0.04, 0, 0.12 + b * 0.01], rSh: [0.04, 0, -0.12 - b * 0.01], lEl: [-0.22, 0, 0], rEl: [-0.22, 0, 0],
    lHip: [0, 0, 0.04 + s * 0.02], rHip: [0, 0, -0.04 + s * 0.02], lAn: [0, 0, -0.04 - s * 0.02], rAn: [0, 0, 0.04 - s * 0.02],
    pelvis: [0, 0, -s * 0.025], chest: [b * 0.012, 0, s * 0.02], head: [Math.sin(t * 0.7) * 0.03, Math.sin(t * 0.5) * 0.06, 0],
    breath: b, hair: [b * 0.01, 0, 0],
  };
  return Object.assign(p, extra);
}

// a damped spring response to an event at t0 (follow-through / overshoot)
export const spring = (t, t0, amp = 1, f = 10, damp = 6) => t <= t0 ? 0 : amp * Math.exp(-(t - t0) * damp) * Math.sin((t - t0) * f);
// deterministic blinks: a blink every ~3.2 s with jitter, plus forced ones
export function blinkAt(t, extra = []) {
  let b = 0;
  for (let k = 0; k < 40; k++) { const tb = 1.3 + k * 3.2 + Math.sin(k * 7.1) * 0.8; b = Math.max(b, 1 - Math.abs(t - tb) / 0.07); }
  for (const tb of extra) b = Math.max(b, 1 - Math.abs(t - tb) / 0.07);
  return Math.max(0, Math.min(1, b));
}
