// Pre-fractured pieces for breakable objects. Pure JS (no three.js) so the Node bake and the browser
// renderer build exactly the same pieces. A piece = { c: [x,y,z] centre, outer: [[x,y,z]...], inner: [[x,y,z]...] }
// with points relative to c. outer points lie on the object's surface, inner points inside it.

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// directions on a sphere: fibonacci lattice with jitter
function seeds(n, r) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + 0.5) / n * 2, rr = Math.sqrt(1 - y * y), a = i * 2.39996 + r() * 0.8;
    out.push(norm([Math.cos(a) * rr + (r() - .5) * .3, y + (r() - .5) * .3, Math.sin(a) * rr + (r() - .5) * .3]));
  }
  return out;
}
// dense surface sample directions
function dirs(n) { const out = []; for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 2, rr = Math.sqrt(1 - y * y), a = i * 2.39996; out.push([Math.cos(a) * rr, y, Math.sin(a) * rr]); } return out; }

// Ellipsoid radii [a,b,c]. shell: thickness as a fraction (egg) or null for solid chunks (melon).
export function fracture({ radii, pieces = 12, seed = 1, shell = null, samples = 900 }) {
  const r = rng(seed);
  const S = seeds(pieces, r);
  const D = dirs(samples);
  const groups = S.map(() => []);
  for (const d of D) {
    let best = 0, bd = -2;
    for (let i = 0; i < S.length; i++) { const k = dot(d, S[i]) + (r() - .5) * 0.04; if (k > bd) { bd = k; best = i; } }
    groups[best].push(d);
  }
  const out = [];
  groups.forEach((g, i) => {
    if (g.length < 4) return;
    const outer = g.map(d => [d[0] * radii[0], d[1] * radii[1], d[2] * radii[2]]);
    let inner;
    if (shell) inner = g.map(d => [d[0] * radii[0] * (1 - shell), d[1] * radii[1] * (1 - shell), d[2] * radii[2] * (1 - shell)]);
    else { // wedge toward a point near (not at) the centre, so chunks are fat wedges
      const s = S[i], k = 0.15 + r() * 0.2;
      inner = [[s[0] * radii[0] * k, s[1] * radii[1] * k, s[2] * radii[2] * k]];
      for (let q = 0; q < 6; q++) { const d = g[Math.floor(r() * g.length)]; const m = 0.35 + r() * 0.25; inner.push([d[0] * radii[0] * m, d[1] * radii[1] * m, d[2] * radii[2] * m]); }
    }
    const all = outer.concat(inner);
    const c = [0, 1, 2].map(a => all.reduce((s, p) => s + p[a], 0) / all.length);
    out.push({ c, outer: outer.map(p => p.map((x, a) => +(x - c[a]).toFixed(5))), inner: inner.map(p => p.map((x, a) => +(x - c[a]).toFixed(5))) });
  });
  return out;
}

export const EGG = { radii: [0.0215, 0.0285, 0.0215], mass: 0.06, cd: 0.5 };
export const MELON = { radii: [0.13, 0.13, 0.17], mass: 8.0, cd: 0.47 };
export const eggPieces = () => fracture({ radii: EGG.radii, pieces: 16, seed: 11, shell: 0.06, samples: 700 });
export const melonPieces = () => fracture({ radii: MELON.radii, pieces: 18, seed: 5, shell: null, samples: 1400 });
