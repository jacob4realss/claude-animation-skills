// Builds the meshes of a person from the sculpt in body.js: skin, clothes, hair, brows, eyes and teeth.
// Each is generated once per page and cached; makeHuman() only wraps them in skinned meshes.
import * as THREE from 'three';
import { meshSDF, applyM, sstep, smin, smax, fbm3, noise3, sdRoundCone, sdEllipsoid, sdRoundBox, clamp } from './sdf.js';
import { body, bindPose, rigTemplate, skinWeights, skinMasks, colorize, hairLineR, SIDES, EYE, handPrims, handEval } from './body.js';
import { headSDF, lidCurves, BROW, browAt, slitY } from './face.js';

export const BONE_NAMES = rigTemplate().map(b => b[0]);
const BONE_INDEX = Object.fromEntries(BONE_NAMES.map((n, i) => [n, i]));

// grid sizes (metres). Smaller is finer and slower to build.
const RES = { body: 0.0055, head: 0.001, hand: 0.0015, cloth: 0.0055, hair: 0.002 };

// Geometry cache. The build tool (tools/build_people.mjs) fills it ahead of time and writes it to
// assets/people; the page loads that with loadPeople(), so a render never waits for the sculpting.
export const cache = new Map();
const once = (key, f) => { if (!cache.has(key)) cache.set(key, f()); return cache.get(key); };
const ATTRS = { position: 3, normal: 3, skinIndex: 4, skinWeight: 4, ao: 1, mask: 7, uv: 2 };
// serialise every cached BufferGeometry into one binary blob + a JSON index
export function packCache() {
  const index = {}, chunks = [];
  let off = 0;
  const seen = new Map();
  const put = (arr) => {
    if (seen.has(arr)) return seen.get(arr); const b = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); off += pad; } chunks.push(b.slice()); const o = off; off += b.byteLength; seen.set(arr, o); return o; };
  for (const [key, g] of cache) {
    if (!g || !g.isBufferGeometry) continue;
    const e = { attrs: {} };
    for (const n in g.attributes) { const a = g.attributes[n]; e.attrs[n] = { type: a.array.constructor.name, size: a.itemSize, count: a.array.length, off: put(a.array) }; }
    e.index = { count: g.index.array.length, off: put(g.index.array) };
    index[key] = e;
  }
  const bin = new Uint8Array(off); let o = 0; for (const c of chunks) { bin.set(c, o); o += c.byteLength; }
  return { index, bin };
}
const TYPES = { Float32Array, Uint16Array, Uint32Array };
export function unpackCache(index, buf) {
  for (const key in index) {
    const e = index[key], g = new THREE.BufferGeometry();
    for (const n in e.attrs) { const a = e.attrs[n]; const arr = new TYPES[a.type](buf, a.off, a.count); g.setAttribute(n, n === 'skinIndex' ? new THREE.Uint16BufferAttribute(arr, a.size) : new THREE.BufferAttribute(arr, a.size)); }
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, e.index.off, e.index.count), 1));
    cache.set(key, g);
  }
}
// in the page: load the prebuilt people if they are there (falls back to building them, slowly)
export async function loadPeople(base = './assets/people/') {
  try {
    const r = await fetch(base + 'index.json'); if (!r.ok) return false;
    const idx = await r.json();
    const b = await fetch(base + 'people.bin'); if (!b.ok) return false;
    unpackCache(idx.geometries, await b.arrayBuffer());
    return true;
  } catch (e) { return false; }
}

// world AABB of a box given in a bone's bind space
function boneBox(bone, min, max, pad = 0) {
  const M = bindPose().M[bone];
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < 8; i++) {
    const p = applyM(M, i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]);
    for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); }
  }
  return [lo, hi];
}
const local = (bone, x, y, z) => applyM(bindPose().Inv[bone], x, y, z);

// ---------- regions: which part of the body a garment covers (negative = covered) ----------
const isHand = b => /Wr$|thumb|index|middle|ring|pinky/.test(b);
const isHead = b => b === 'head' || b === 'jaw' || /^(lid|eye|brow)/.test(b);
// round crew neck.
// It is a cone opening upwards, so it cuts the neck, shoulders and chest at a steep angle all the
// way round (a straight cylinder grazes the front of the neck and leaves a ragged sliver). Where it
// meets the body gives the neckline: ~1.44 at the front, ~1.46 at the back, ~1.49 on the shoulders.
const neckHole = (x, y, z) => (Math.hypot(x, z * 1.12) - (0.078 + (y - 1.44))) * 0.7071;
export const REGION = {
  shirt(x, y, z, near) {
    const b = near.bone;
    if (isHand(b) || isHead(b) || /Kn$|An$/.test(b)) return 1;
    if (/El$/.test(b)) return -(local(b, x, y, z)[1] + 0.236);
    return Math.max(0.905 - y, -neckHole(x, y, z), y - 1.5);   // never above the collar (chin, skull)
  },
  cowl(x, y, z, near) {
    const b = near.bone;
    if (isHand(b) || isHead(b) || /El$|Kn$|An$/.test(b)) return 1;
    return Math.max(1.335 - y + 0.03 * sstep(-0.05, 0.08, z), Math.hypot(x, z * 1.2) - 0.235, y - 1.525);
  },
  pants(x, y, z, near) {
    const b = near.bone;
    if (isHand(b) || isHead(b) || /An$|El$/.test(b) || b === 'neck' || /Sh$/.test(b)) return 1;
    if (/Kn$/.test(b)) return -(local(b, x, y, z)[1] + 0.372);
    return y - 1.0;
  },
  shoes(x, y, z, near) {
    const b = near.bone;
    if (/An$/.test(b)) return local(b, x, y, z)[1] - 0.026;
    if (/Kn$/.test(b)) return local(b, x, y, z)[1] + 0.39 - 0.026;
    return 1;
  },
  gloves(x, y, z, near) {
    const b = near.bone;
    if (isHand(b)) return -1;
    if (/El$/.test(b)) return -(local(b, x, y, z)[1] + 0.205);
    return 1;
  },
};
// garment surface offsets from the skin, and how much they wrinkle
const GARMENT = {
  shirt: { off: 0.0078, wr: 0.0021, hem: 0.0075 },
  pants: { off: 0.0048, wr: 0.0016 },
  shoes: { off: 0.0085, wr: 0 },
  gloves: { off: 0.0028, wr: 0 },
  cowl: { off: 0.011, wr: 0.0026, hem: 0.008 },   // the archer's hood falls onto this: neck and shoulders
};

// ---------- vertex attributes: weights, skin masks, ambient occlusion ----------
function finish(mesh, { masks = false, aoField = null } = {}) {
  const B = body();
  const P = mesh.positions, N = mesh.normals, n = P.length / 3;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), ao = new Float32Array(n), mk = masks ? new Float32Array(n * 7) : null;
  const f = aoField || ((x, y, z) => B.evalBody(x, y, z));
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const near = B.nearest(x, y, z);
    const w = skinWeights(x, y, z, near);
    for (let j = 0; j < 4; j++) { si[i * 4 + j] = w[j] ? BONE_INDEX[w[j][0]] : 0; sw[i * 4 + j] = w[j] ? w[j][1] : 0; }
    if (mk) mk.set(skinMasks(x, y, z, near), i * 7);
    const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
    const d0 = f(x, y, z);
    let occ = 0;
    for (let k = 1; k <= 4; k++) {
      const h = 0.009 * k;
      occ += (h - (f(x + nx * h, y + ny * h, z + nz * h) - d0)) / (1 << k);
    }
    ao[i] = clamp(1 - occ * 9.0, 0.35, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('ao', new THREE.BufferAttribute(ao, 1));
  if (mk) g.setAttribute('mask', new THREE.BufferAttribute(mk, 7));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
  return g;
}
// vertex colours: AO for clothes, AO x skin tone mix for skin (cheap, done per look)
export function withColors(geo, look = null) {
  const g = new THREE.BufferGeometry();
  for (const n of ['position', 'normal', 'skinIndex', 'skinWeight', 'uv']) if (geo.attributes[n]) g.setAttribute(n, geo.attributes[n]);
  if (geo.attributes.mask) {   // inside the mouth: no pores (the walls stretch when it opens)
    const mk = geo.attributes.mask.array, n = mk.length / 7, sm = new Float32Array(n);
    for (let i = 0; i < n; i++) sm[i] = mk[i * 7 + 3];
    g.setAttribute('skSmooth', new THREE.BufferAttribute(sm, 1));
  }
  g.setIndex(geo.index);
  const ao = geo.attributes.ao.array, n = ao.length, col = new Float32Array(n * 3);
  const mk = geo.attributes.mask?.array, c = [1, 1, 1], m = new Array(7);
  for (let i = 0; i < n; i++) {
    if (mk && look) { for (let k = 0; k < 7; k++) m[k] = mk[i * 7 + k]; colorize(m, look, c); }
    col[i * 3] = c[0] * ao[i]; col[i * 3 + 1] = c[1] * ao[i]; col[i * 3 + 2] = c[2] * ao[i];
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (!g.attributes.uv) { // box-projected uv so textured materials (steel) still get their detail
    const P = geo.attributes.position.array, N = geo.attributes.normal.array, uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const ax = Math.abs(N[i * 3]), ay = Math.abs(N[i * 3 + 1]), az = Math.abs(N[i * 3 + 2]);
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      const [u, v] = ax > ay && ax > az ? [z, y] : ay > az ? [x, z] : [x, y];
      uv[i * 2] = u * 1.5; uv[i * 2 + 1] = v * 1.5;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  return g;
}
function merge(geos) {
  const attrs = Object.keys(geos[0].attributes);
  let nv = 0, ni = 0;
  for (const g of geos) { nv += g.attributes.position.count; ni += g.index.count; }
  const out = new THREE.BufferGeometry();
  for (const a of attrs) {
    const s = geos[0].attributes[a].itemSize, Arr = geos[0].attributes[a].array.constructor;
    const arr = new Arr(nv * s); let o = 0;
    for (const g of geos) { arr.set(g.attributes[a].array, o); o += g.attributes[a].array.length; }
    out.setAttribute(a, a === 'skinIndex' ? new THREE.Uint16BufferAttribute(arr, 4) : new THREE.BufferAttribute(arr, s));
  }
  const idx = new Uint32Array(ni); let o = 0, base = 0;
  for (const g of geos) { const I = g.index.array; for (let i = 0; i < I.length; i++) idx[o++] = I[i] + base; base += g.attributes.position.count; }
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

// ---------- skin ----------
const HEAD_CUT = 1.5;            // world y between the body mesh and the finer head mesh
// The fine head mesh takes the whole neck, down to where the shirt covers it, so the seam
// between the two meshes is hidden under the collar instead of ringing the bare neck.
// The seam follows the shirt's neck hole, ~2 cm under the collar, where the skin is culled anyway.
const NECK_BASE = 1.38, NECK_UNDER = 0.02;
const headPart = (x, y, z, grow = 0) => y > HEAD_CUT - grow || (y > NECK_BASE - grow && neckHole(x, y, z) < NECK_UNDER + grow);
const WRIST_CUT = -0.004;        // wrist-space y between the arm and the finer hand mesh
function skinParts() {
  return once('skinParts', () => {
    const B = body();
    const wristY = (k, x, y, z) => local(k + 'Wr', x, y, z)[1];
    const inHandZone = (k, x, y, z) => { const q = local(k + 'Wr', x, y, z); return q[1] < 0.03 && Math.abs(q[0]) < 0.09 && Math.abs(q[2]) < 0.13 && q[1] > -0.22; };
    const bodyM = meshSDF((x, y, z) => B.evalBody(x, y, z), [-0.47, -0.012, -0.2], [0.47, HEAD_CUT + 0.03, 0.24], RES.body, {
      keep: (x, y, z) => !headPart(x, y, z, -0.006) && SIDES.every(([k]) => !inHandZone(k, x, y, z) || wristY(k, x, y, z) > WRIST_CUT - 0.006),
    });
    const headM = meshSDF((x, y, z) => B.evalBody(x, y, z), [-0.16, NECK_BASE - 0.02, -0.14], [0.16, 1.84, 0.155], RES.head, {
      keep: (x, y, z) => headPart(x, y, z, 0.006),
    });
    const hands = SIDES.map(([k]) => {
      const [lo, hi] = boneBox(k + 'Wr', [-0.04, -0.2, -0.06], [0.04, 0.02, 0.085], 0.004);
      return meshSDF((x, y, z) => B.evalBody(x, y, z), lo, hi, RES.hand, {
        keep: (x, y, z) => wristY(k, x, y, z) < WRIST_CUT + 0.006,
      });
    });
    const head = finish(headM, { masks: true });
    closeLips(head);
    return {
      body: finish(bodyM, { masks: true }), head,
      hands: hands.map(h => finish(h, { masks: true })),
    };
  });
}
// The mesh needs a gap between the lips (so the jaw can open them), wider than a mesh cell. Once the
// weights are worked out, the lip surfaces either side of it are drawn together so a closed mouth
// looks closed; the jaw still pulls them apart.
function closeLips(g) {
  const P = g.attributes.position.array, H = bindPose().P.head;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i] - H[0], y = P[i + 1] - H[1], z = P[i + 2] - H[2], ax = Math.abs(x);
    if (ax > 0.027 || z < 0.075) continue;
    const d = y - slitY(x), t = Math.abs(d);
    if (t > 0.0035) continue;
    const w = (1 - clamp((t - 0.0013) / 0.0022)) * sstep(0.078, 0.088, z) * sstep(0.027, 0.023, ax);
    P[i + 1] = H[1] + slitY(x) + Math.sign(d) * Math.max(0.0001, t - 0.00095 * w);
  }
}
// the skin with everything a set of garments covers taken away
export function skinGeometry(garments, { head = true } = {}) {
  return once('skin:' + garments.join() + (head ? '' : ':nohead'), () => {
    const S = skinParts();
    const g = merge([S.body, ...(head ? [S.head] : []), ...S.hands]);
    if (!garments.length) return g;
    const B = body();
    const P = g.attributes.position.array, I = g.index.array, out = [];
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      let covered = true;
      for (const v of [a, b, c]) {
        const x = P[v], y = P[v + 1], z = P[v + 2];
        const near = B.nearest(x, y, z);
        if (!garments.some(n => REGION[n](x, y, z, near) < -0.006)) { covered = false; break; }
      }
      if (!covered) out.push(I[t], I[t + 1], I[t + 2]);
    }
    const g2 = new THREE.BufferGeometry();
    for (const n in g.attributes) g2.setAttribute(n, g.attributes[n]);
    g2.setIndex(new THREE.BufferAttribute(new Uint32Array(out), 1));
    return g2;
  });
}

// ---------- clothes ----------
function wrinkles(x, y, z, near) {
  const b = near.bone;
  let w = fbm3(x * 55, y * 22, z * 55, 3) * 0.7 + fbm3(x * 140, y * 60, z * 140, 2) * 0.3;
  // bunching rings near elbows and knees, along the sleeve towards the wrist
  if (/El$|Sh$|Kn$|Hip$/.test(b)) {
    const ly = local(b, x, y, z)[1];
    const ring = Math.sin(ly * 230 + noise3(x * 40, y * 40, z * 40) * 3);
    const at = /El$/.test(b) ? sstep(-0.05, 0.0, ly) * 0.6 + sstep(-0.17, -0.235, ly) : /Sh$/.test(b) ? sstep(-0.22, -0.3, ly) : /Kn$/.test(b) ? sstep(-0.28, -0.37, ly) + sstep(-0.05, 0.02, ly) * 0.5 : sstep(-0.35, -0.44, ly) * 0.6;
    w = w * (1 - 0.5 * at) + ring * at * 0.9;
  }
  return w;
}
export function garmentD(name, { plate = false } = {}) {
  const B = body(), G = plate ? { ...GARMENT[name], wr: 0 } : GARMENT[name];   // plate: smooth steel, no folds
  return (x, y, z) => {
    const d = B.evalBody(x, y, z);
    if (d > 0.06) return d - G.off;
    const near = B.nearest(x, y, z);
    let s = d - G.off;
    if (G.wr) s -= G.wr * (0.5 + 0.5 * wrinkles(x, y, z, near));
    if (name === 'cowl') s -= 0.024 * sstep(1.48, 1.41, y);   // lies over the tunic below the neck
    if (name === 'pants') { // a little looser at the hem
      if (/Kn$/.test(near.bone)) s -= 0.006 * sstep(-0.26, -0.37, local(near.bone, x, y, z)[1]);
    }
    if (name === 'shoes') {
      s = Math.max(s, -y);                       // flat sole on the ground
      if (/An$/.test(near.bone)) { const q = local(near.bone, x, y, z); s -= 0.004 * sstep(0.0, -0.05, q[1]) * sstep(0.12, 0.2, q[2]); } // toe box
    }
    const R = REGION[name](x, y, z, near);
    return smax(s, R, G.hem || 0.004);   // a rounded hem rather than a sharp cut
  };
}
export function garmentGeometry(name, { plate = false } = {}) {
  return once('garment:' + name + (plate ? ':plate' : ''), () => {
    const f = garmentD(name, { plate });
    let lo = [-0.48, -0.005, -0.21], hi = [0.48, 1.53, 0.25];
    if (name === 'shoes') { lo = [-0.24, -0.005, -0.12]; hi = [0.24, 0.13, 0.25]; }
    if (name === 'gloves') { const a = boneBox('lWr', [-0.05, -0.21, -0.07], [0.05, 0.05, 0.09]), b = boneBox('rWr', [-0.05, -0.21, -0.07], [0.05, 0.05, 0.09]); lo = a[0].map((v, i) => Math.min(v, b[0][i])); hi = a[1].map((v, i) => Math.max(v, b[1][i])); }
    if (name === 'pants') hi = [0.3, 1.06, 0.2];
    if (name === 'cowl') { lo = [-0.3, 1.25, -0.2]; hi = [0.3, 1.56, 0.22]; }
    const m = meshSDF(f, lo, hi, name === 'gloves' ? RES.hand * 1.4 : name === 'shoes' ? 0.0035 : RES.cloth);
    return finish(m, { aoField: f });
  });
}

// ---------- the shooter's right hand and forearm round a pistol grip (rigid, right-wrist space) ----------
// part 'skin': hand + forearm (cut just inside the cuff); 'sleeve': the shirt cuff and sleeve over the forearm.
// Both carry 'mask' and 'ao' so withColors() can colour them for any look.
export function gunHandGeometry(part = 'skin') {
  return once('gunhand:' + part, () => {
    const B = body(), M = bindPose().M.rWr;
    const k = (a, b, g) => a + (b - a) * g;
    const g = 0.86;   // the grip is thicker than a sword handle: fingers not quite closed
    const curls = {
      index: [0.14, 0.16, 0.1],                                  // straight along the frame, off the trigger
      middle: [k(0.22, 1.5, g), k(0.25, 1.65, g), k(0.14, 0.95, g)],
      ring: [k(0.27, 1.55, g), k(0.28, 1.65, g), k(0.16, 0.95, g)],
      pinky: [k(0.32, 1.6, g), k(0.3, 1.6, g), k(0.18, 0.95, g)],
      thumb: [0.42, 0.3, 0.25],
    };
    const Hc = handPrims('r', -1, false, curls);
    const arm = B.parts.arm.r;
    const armD = (x, y, z) => { const w = applyM(M, x, y, z); let d = Infinity; for (const p of arm) d = smin(d, p.d(w[0], w[1], w[2]), 0.02); return d; };
    const skinD = (x, y, z) => smax(smin(armD(x, y, z), handEval(Hc, x, y, z).d, 0.014), y - 0.46, 0.01);
    const sleeveD = (x, y, z) => {
      let d = armD(x, y, z) - 0.011 - 0.0022 * (0.5 + 0.5 * fbm3(x * 30, y * 9, z * 30, 3));
      d = smax(d, 0.07 - y, 0.007);                                // cuff
      return smax(d, y - 0.5, 0.01);
    };
    const build = (f, h, keep) => {
      const m = meshSDF(f, [-0.07, -0.135, -0.075], [0.075, 0.52, 0.11], h, keep ? { keep } : {});
      const P = m.positions, N = m.normals, n = P.length / 3, ao = new Float32Array(n), mk = new Float32Array(n * 7);
      for (let i = 0; i < n; i++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
        const w = applyM(M, x, y, z);
        mk.set(skinMasks(w[0], w[1], w[2], B.nearest(w[0], w[1], w[2])), i * 7);
        const d0 = f(x, y, z); let occ = 0;
        for (let j = 1; j <= 4; j++) { const s = 0.006 * j; occ += (s - (f(x + N[i * 3] * s, y + N[i * 3 + 1] * s, z + N[i * 3 + 2] * s) - d0)) / (1 << j); }
        ao[i] = clamp(1 - occ * 9.0, 0.35, 1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      geo.setAttribute('ao', new THREE.BufferAttribute(ao, 1));
      geo.setAttribute('mask', new THREE.BufferAttribute(mk, 7));
      geo.setIndex(new THREE.BufferAttribute(m.indices, 1));
      return geo;
    };
    return part === 'skin' ? build(skinD, RES.hand * 1.15, (x, y, z) => y < 0.095) : build(sleeveD, 0.0035);
  });
}

// ---------- the knight's armet (rigid, head space): dome and keeled visor in one shell, an eye
// slit and breaths cut through it, a groove where the visor meets the skull, a low comb, and a
// flared guard over the neck. Carries 'ao' so withColors() can shade it. ----------
export function helmetGeometry() {
  return once('helmet', () => {
    const outerD = (x, y, z) => {
      const dome = sdEllipsoid(x, y - 0.118, z + 0.008, 0.098, 0.113, 0.122);
      let visor = sdEllipsoid(x, y - 0.066, z - 0.03, 0.09, 0.108, 0.117);
      visor -= 0.014 * Math.max(0, 1 - Math.abs(x) / 0.045) ** 2 * sstep(0.03, 0.1, z);   // keel down the front
      let o = smin(dome, visor, 0.035);
      o = smin(o, sdEllipsoid(x, y - 0.212, z + 0.012, 0.0055, 0.034, 0.112), 0.008);   // comb
      o = smin(o, sdRoundCone(x, y, z, [0, 0.005, -0.012], [0, -0.088, -0.014], 0.084, 0.106), 0.03);  // neck guard
      o += 0.0011 * Math.exp(-(((y - 0.134 - 0.03 * Math.max(0, -z) / 0.12) / 0.0034) ** 2));       // visor seam
      return o;
    };
    const f = (x, y, z) => {
      const o = outerD(x, y, z);
      let d = Math.max(o, -(o + 0.0055));                                          // 5.5 mm plate
      const slit = Math.max(Math.abs(y - 0.113) - 0.0058, Math.abs(x) - 0.07, 0.03 - z);
      d = smax(d, -slit, 0.002);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {                    // breaths, wearer's right
        const hole = Math.max(Math.hypot(x + 0.03 + i * 0.012, y - 0.036 - j * 0.012) - 0.0028, -z);
        d = smax(d, -hole, 0.0008);
      }
      return smax(d, -0.094 - y, 0.004);
    };
    const m = meshSDF(f, [-0.13, -0.11, -0.16], [0.13, 0.27, 0.19], 0.0017);
    return rigidGeometry(m, f);
  });
}
// a rigid mesh with baked AO (no skinning)
function rigidGeometry(m, f) {
  const P = m.positions, N = m.normals, n = P.length / 3, ao = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const d0 = f(x, y, z); let occ = 0;
    for (let j = 1; j <= 4; j++) { const s = 0.006 * j; occ += (s - (f(x + N[i * 3] * s, y + N[i * 3 + 1] * s, z + N[i * 3 + 2] * s) - d0)) / (1 << j); }
    ao[i] = clamp(1 - occ * 9.0, 0.35, 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  geo.setAttribute('ao', new THREE.BufferAttribute(ao, 1));
  geo.setIndex(new THREE.BufferAttribute(m.indices, 1));
  return geo;
}

// ---------- archer's hood (rigid, head space): a cloth shell over skull and hair, an oval face
// opening, and a cowl that falls to the shoulders ----------
export function hoodGeometry() {
  return once('hood', () => {
    const f = (x, y, z) => {
      const c0 = sdEllipsoid(x, y - 0.112, z + 0.006, 0.0752, 0.096, 0.1);
      const c1 = sdEllipsoid(x, y - 0.1, z + 0.05, 0.068, 0.075, 0.066);
      const skull = smin(c0, c1, 0.03) - 0.021;                       // clears the hair
      const peak = sdEllipsoid(x, y - 0.17, z + 0.06, 0.04, 0.05, 0.06) - 0.012;  // soft point at the back
      const cowl = sdRoundCone(x, y, z, [0, 0.03, -0.022], [0, -0.1, -0.012], 0.084, 0.112);
      let o = smin(smin(skull, peak, 0.04), cowl, 0.05);
      o += 0.0016 * fbm3(x * 40, y * 25, z * 40, 3);                // folds in the cloth
      let d = Math.max(o, -(o + 0.009));                               // a 9 mm shell
      const face = sdEllipsoid(x, y - 0.062, z - 0.125, 0.07, 0.1, 0.11);
      d = smax(d, -face, 0.012);                                       // face opening, rolled edge
      d = smax(d, -0.104 - y, 0.008);                                  // hem over the cowl
      return d;
    };
    const m = meshSDF(f, [-0.16, -0.14, -0.16], [0.16, 0.27, 0.17], 0.0025);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
    g.setIndex(new THREE.BufferAttribute(m.indices, 1));
    return g;
  });
}

// ---------- hair, brows and lashes (rigid, in bone space) ----------
// The hair is a shell over the head's own surface. Its thickness runs below zero just outside the
// hairline, so the shell sinks under the skin there: the hairline is where they cross, with no ledge.
export function hairGeometry(style = 'short') {
  return once('hair:' + style, () => {
    const f = (x, y, z) => { // head space
      const R = hairLineR([x, y, z]);
      if (R > 0.006) return Math.max(0.0005, R - 0.004);
      // the shell rises steeply at the hairline (a thin wedge meshes as a jagged edge), then thickens over the crown
      const edge = sstep(-0.0008, 0.011, -R), inside = sstep(-0.001, 0.016, -R);
      const top = sstep(0.13, 0.2, y) * sstep(-0.09, 0.05, z);
      let thick = -0.0014 + 0.0036 * edge + inside * 0.0105 * top;   // thin at the sides and hairline, fuller on top
      thick += inside * (0.0006 * fbm3(x * 32, y * 32, z * 32, 3) + 0.0002 * noise3(x * 650, y * 260, z * 90));   // locks, and grooves combed back
      thick -= 0.0024 * Math.exp(-(((x - 0.026) / 0.0045) ** 2)) * top;                                            // side parting
      const h = headSDF(x, y, z);
      return Math.max(h - thick, R - 0.004, -0.02 - h);   // a shell: nothing deep inside the head
    };
    const m = meshSDF(f, [-0.1, 0.02, -0.14], [0.1, 0.235, 0.13], 0.0014);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
    // uv: u across the head, v front-to-back around it (strands run along v)
    const n = m.positions.length / 3, uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = m.positions[i * 3], y = m.positions[i * 3 + 1], z = m.positions[i * 3 + 2];
      uv[i * 2] = x * 6 + 0.5; uv[i * 2 + 1] = Math.atan2(y - 0.09, z + 0.01) / Math.PI;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(m.indices, 1));
    return g;
  });
}
// small deterministic random numbers
function prng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function headNormal(x, y, z) { const e = 0.0002; return nrm([headSDF(x + e, y, z) - headSDF(x - e, y, z), headSDF(x, y + e, z) - headSDF(x, y - e, z), headSDF(x, y, z + e) - headSDF(x, y, z - e)]); }
// hairs as thin tapered ribbons: each { pts: [[x,y,z]..], w0, w1, side: [x,y,z] (width direction), n: normal, tone }
function strandGeometry(strands, origin) {
  const pos = [], nor = [], col = [], idx = [];
  for (const h of strands) {
    const base = pos.length / 3, K = h.pts.length - 1;
    for (let k = 0; k <= K; k++) {
      const w = (h.w0 + (h.w1 - h.w0) * (k / K)) / 2, p = h.pts[k];
      for (const sg of [-1, 1]) {
        pos.push(p[0] + h.side[0] * w * sg - origin[0], p[1] + h.side[1] * w * sg - origin[1], p[2] + h.side[2] * w * sg - origin[2]);
        nor.push(...h.n); col.push(h.tone, h.tone, h.tone);
      }
      if (k < K) { const a = base + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  return g;
}
// eyebrow: ~240 hairs rooted on the brow ridge along BROW. Inner hairs grow upward, the rest sweep
// out toward the temple, upper and lower rows lean toward the middle; they lie close to the skin.
export function browGeometry(s) {
  return once('brow' + s, () => {
    const rnd = prng(s > 0 ? 101 : 202), strands = [];
    const x0 = BROW[0][0], x1 = BROW[BROW.length - 1][0];
    for (let i = 0; i < 520; i++) {
      const ax = x0 + (x1 - x0) * Math.pow(rnd(), 1.12);
      const b = browAt(ax); if (!b) continue;
      const v = rnd() * 2 - 1, y = b.y + v * b.h * 0.95, x = s * ax;
      let z = 0.14; for (let j = 0; j < 400; j++) { const d = headSDF(x, y, z); if (d < 0.00004) break; z -= Math.max(0.00004, d * 0.9); }
      const n = headNormal(x, y, z);
      const a = 1.3 * (1 - sstep(0.0, 0.32, b.t)) + 0.22 * sstep(0.0, 0.32, b.t) - 0.42 * sstep(0.55, 1.0, b.t) - v * 0.32 + (rnd() - 0.5) * 0.35;
      const d2 = [s * Math.cos(a), Math.sin(a), 0];
      const t = nrm([d2[0] - n[0] * dt(d2, n), d2[1] - n[1] * dt(d2, n), d2[2] - n[2] * dt(d2, n)]);
      const len = (0.0042 + 0.0028 * rnd()) * (1 - 0.3 * sstep(0.7, 1.0, b.t)) * (1 - 0.25 * Math.abs(v));
      const pts = [[x - n[0] * 0.0001, y - n[1] * 0.0001, z - n[2] * 0.0001]];
      for (let k = 1; k <= 4; k++) {
        const lift = 0.3 - 0.06 * k;                         // leaves the skin, then bends back toward it
        const dk = nrm([t[0] + n[0] * lift, t[1] + n[1] * lift, t[2] + n[2] * lift]);
        const p = pts[k - 1]; pts.push([p[0] + dk[0] * len / 4, p[1] + dk[1] * len / 4, p[2] + dk[2] * len / 4]);
      }
      strands.push({ pts, w0: 0.0003, w1: 0.00006, side: nrm(crs(t, n)), n, tone: 0.7 + 0.5 * rnd() });
    }
    return strandGeometry(strands, [s * 0.036, 0.131, 0.088]);
  });
}
// eyelashes, in eye space (origin at the eye centre). Upper lashes ride on the lid bone and curl up;
// lower ones are shorter and point down. Each root sits on the front edge of the lid margin.
export function lashGeometry(s, upper) {
  return once('lash' + s + (upper ? 'u' : 'l'), () => {
    const rnd = prng((s > 0 ? 7 : 9) + (upper ? 0 : 100)), strands = [], N = upper ? 64 : 30, R = EYE.r;
    for (let i = 0; i < N; i++) {
      const u = -0.93 + 1.86 * (i + 0.2 + 0.6 * rnd()) / N;
      const hw = u < 0 ? lidCurves(-1).hw : lidCurves(1).hw, xp = u * hw;
      const c = lidCurves(xp), yp = upper ? c.up + 0.00035 : c.lo - 0.00035;
      const e = nrm([xp, yp, Math.sqrt(Math.max(1e-8, R * R - xp * xp - yp * yp))]);
      const H = r => headSDF(s * (EYE.x + e[0] * r), EYE.y + e[1] * r, EYE.z + e[2] * r);
      let r = R + 0.0004; while (r < R + 0.006 && H(r) < 0) r += 0.00005;
      const root = [s * e[0] * (r - 0.0003), e[1] * (r - 0.0003), e[2] * (r - 0.0003)];
      const out = [s * e[0], e[1], e[2]], up = [0, upper ? 1 : -1, 0], lat = [s * Math.max(0, u) * 0.5, 0, 0];
      const len = (upper ? 0.0068 * (1 - 0.45 * u * u) : 0.0032 * (1 - 0.5 * u * u)) * (0.85 + 0.3 * rnd());
      const pts = [root];
      for (let k = 1; k <= 5; k++) {
        const curl = (upper ? -0.12 : 0.15) + (upper ? 0.12 : 0.08) * k;  // out from the lid, then curling up
        const dk = nrm([out[0] + up[0] * curl + lat[0], out[1] + up[1] * curl, out[2] + up[2] * curl]);
        const p = pts[k - 1]; pts.push([p[0] + dk[0] * len / 5, p[1] + dk[1] * len / 5, p[2] + dk[2] * len / 5]);
      }
      const d0 = nrm([pts[1][0] - root[0], pts[1][1] - root[1], pts[1][2] - root[2]]), side = nrm(crs(d0, out));
      strands.push({ pts, w0: upper ? 0.0002 : 0.00014, w1: 0.00004, side, n: nrm(crs(side, d0)), tone: 0.8 + 0.3 * rnd() });
    }
    return strandGeometry(strands, [0, 0, 0]);
  });
}

// The closing eyelid, in eye space (origin at the eye centre): a thin shell just over the eyeball whose
// lower edge follows the upper lid margin. At rest it lies hidden inside the upper lid; the lid bone
// turns it down over the eye to blink (with the upper lashes). The skin itself never deforms.
export const BLINK_CLOSED = 0.78;   // radians of lid-bone turn that close the eye
export function blinkLidGeometry(s) {
  return once('blinklid' + s, () => {
    const R = EYE.r, Rs = R + 0.0009, C = 44, Rw = 14, cover = 1.05;
    const pos = [], nor = [], idx = [], mk = [], ao = [];
    const x0 = -lidCurves(-1).hw * 1.12, x1 = lidCurves(1).hw * 1.12;   // a little past the corners, tucked into them
    for (let i = 0; i <= C; i++) {
      const xp = x0 + (x1 - x0) * (i / C), c = lidCurves(xp);
      const zp = Math.sqrt(Math.max(1e-9, R * R - xp * xp - c.up * c.up));
      const phi0 = Math.atan2(c.up, zp) + 0.03;               // just inside the lid margin
      // skin exit radius along a ray from the eye centre (the lid's outer surface there)
      const out = phi => {
        let inside = false;
        for (let r = R; r < R + 0.008; r += 0.00005) {
          const rr = Math.sqrt(Math.max(1e-9, r * r - xp * xp));
          const d = headSDF(s * (EYE.x + xp * r / R), EYE.y + rr * Math.sin(phi), EYE.z + rr * Math.cos(phi));
          if (d < 0) inside = true; else if (inside) return r;
        }
        return R + 0.003;
      };
      // as thick as the lid margin, so the closed lid sits flush with the skin around it
      const rMargin = out(phi0);
      for (let j = 0; j <= Rw; j++) {
        const a = cover * (j / Rw), phi = phi0 + a;
        let rad = Math.max(Rs, rMargin - 0.0003);                // flush with the lid skin, clears the cornea
        if (j > 0) rad = Math.min(rad, out(phi) - 0.0004);   // stays under the skin at rest
        const x = xp * rad / R, rho = Math.sqrt(Math.max(1e-9, rad * rad - x * x));
        const p = [s * x, rho * Math.sin(phi), rho * Math.cos(phi)], l = Math.hypot(...p);
        pos.push(...p); nor.push(p[0] / l, p[1] / l, p[2] / l);
        mk.push(0, 0.1, 0, 0, 0, 0.3, 0); ao.push(0.85 + 0.15 * (j / Rw));
      }
    }
    for (let i = 0; i < C; i++) for (let j = 0; j < Rw; j++) {
      const a = i * (Rw + 1) + j, b = a + Rw + 1;
      if (s > 0) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
    g.setAttribute('mask', new THREE.BufferAttribute(new Float32Array(mk), 7));
    g.setAttribute('ao', new THREE.BufferAttribute(new Float32Array(ao), 1));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
    g.computeVertexNormals();
    return g;
  });
}

// ---------- eyes and teeth ----------
function eyeTexture(irisHex) {
  return once('eyeTex' + irisHex, () => {
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    // equirect: v (rows) = polar angle from the front pole
    const img = g.createImageData(S, S), D = img.data;
    const ir = new THREE.Color(irisHex);
    const irisRGB = [ir.r * 255, ir.g * 255, ir.b * 255].map(v => Math.pow(v / 255, 1 / 2.2) * 255);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const th = (y / S) * Math.PI, ph = (x / S) * Math.PI * 2;
      const r = th / 0.56;                   // 1 at the iris edge (12.6 mm across)
      let col;
      if (r < 0.42) col = [8, 6, 6];
      else if (r < 1) {
        const fib = 0.75 + 0.25 * Math.sin(ph * 60 + Math.sin(ph * 7) * 3) * (0.6 + 0.4 * Math.sin(r * 18));
        const ring = r > 0.88 ? 0.55 : r < 0.52 ? 1.25 : 1;
        col = irisRGB.map(v => Math.min(255, v * fib * ring));
      } else {
        const vein = Math.max(0, Math.sin(ph * 9 + th * 14) * Math.sin(ph * 23 - th * 9)) ** 6 * 70 * sstep(1.5, 3.2, r);
        const shade = 236 - 34 * sstep(1.2, 4.2, r);
        col = [shade, shade - 8 - vein * 0.8, shade - 14 - vein];
      }
      const o = (y * S + x) * 4; D[o] = col[0]; D[o + 1] = col[1]; D[o + 2] = col[2]; D[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  });
}
export function eyeball(irisHex = 0x5a3b22) {
  const g = new THREE.Group();
  const geo = once('eyeGeo', () => { const s = new THREE.SphereGeometry(EYE.r, 48, 32); s.rotateX(Math.PI / 2); return s; });
  const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: eyeTexture(irisHex), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.35 }));   // less sky in the eye: it washed the iris out
  g.add(m);
  // cornea bulge: a clear cap that catches the highlights
  const cg = once('corneaGeo', () => { const s = new THREE.SphereGeometry(EYE.r * 0.62, 32, 16, 0, Math.PI * 2, 0, 1.0); s.rotateX(Math.PI / 2); s.translate(0, 0, EYE.r * 0.52); return s; });
  const cornea = new THREE.Mesh(cg, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.06, roughness: 0.0, clearcoat: 1, clearcoatRoughness: 0, depthWrite: false, envMapIntensity: 0.5 }));
  g.add(cornea);
  return g;
}
// Teeth: each one a rounded crown set along the dental arch (local space: arch centre at z .06,
// y 0 at the middle of the crowns; upper crowns hang down from the gum, lower ones stand up).
// Widths are adult crown widths: incisors, canine, premolars, first molar.
const TEETH = {
  upper: { R: 0.0262, w: [0.0043, 0.0033, 0.0038, 0.0035, 0.0034, 0.005], h: [0.0049, 0.0042, 0.0052, 0.0042, 0.004, 0.0036], t: 0.0032 },
  lower: { R: 0.0232, w: [0.0027, 0.003, 0.0034, 0.0035, 0.0035, 0.0055], h: [0.0043, 0.0042, 0.0048, 0.0041, 0.0039, 0.0035], t: 0.003 },
};
function toothLayout(lower) {
  const T = lower ? TEETH.lower : TEETH.upper, out = [];
  let sArc = 0;
  for (let i = 0; i < T.w.length; i++) {
    const c = sArc + T.w[i]; sArc = c + T.w[i];
    const a = c / T.R;
    for (const sg of [1, -1]) out.push({ a: sg * a, w: T.w[i] * 0.9, h: T.h[i], t: T.t * (i > 2 ? 1.35 : 1), front: i < 3, R: T.R - (i > 2 ? 0.0012 * (i - 2) : 0) });
  }
  return out;
}
export function teeth(lower) {
  return once('teeth' + lower, () => {
    const L = toothLayout(lower), sg = lower ? -1 : 1;
    const f = (x, y, z) => {
      let d = Infinity;
      for (const q of L) {
        const ca = Math.cos(q.a), sa = Math.sin(q.a);
        const px = x - q.R * sa, pz = z - (0.06 + q.R * ca);
        const u = px * ca - pz * sa, w = px * sa + pz * ca;
        const yy = y * sg;                                    // + toward the gum
        const neck = 1 - 0.22 * sstep(0.0, q.h, yy);          // crowns narrow toward the gum
        // incisors and canines thin to a biting edge; the face toward the lips bulges a little
        const th = q.front ? q.t * (0.42 + 0.58 * sstep(-q.h, q.h * 0.5, yy)) : q.t;
        const t = sdRoundBox(u / neck, yy, w + q.t - th + 0.0004 * (u / q.w) ** 2, q.w, q.h, th, Math.min(th, 0.0014)) * neck;
        d = Math.min(d, t);
      }
      return d;
    };
    const m = meshSDF(f, [-0.042, -0.009, 0.02], [0.042, 0.009, 0.1], 0.0004, { coarse: 3 });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
    g.setIndex(new THREE.BufferAttribute(m.indices, 1));
    return g;
  });
}
// the gum along the arch, scalloped round the necks of the teeth (same space as teeth())
export function gums(lower) {
  return once('gums' + lower, () => {
    const L = toothLayout(lower), T = lower ? TEETH.lower : TEETH.upper, sg = lower ? -1 : 1;
    const f = (x, y, z) => {
      const yy = y * sg, rr = Math.hypot(x, z - 0.06), a = Math.atan2(x, z - 0.06);
      let edge = 0.0048;                                      // gum line, lowest between the teeth
      for (const q of L) edge = Math.min(edge, 0.0048 - 0.0016 * Math.exp(-(((a - q.a) * q.R / q.w) ** 2)) + 0.0);
      const band = smax(smax(Math.abs(rr - T.R + 0.0004) - T.t - 0.0012, edge - 0.0006 - yy, 0.0015), Math.max(yy - 0.0095, Math.abs(a) - 1.45), 0.002);
      return band - 0.0008;
    };
    const m = meshSDF(f, [-0.045, -0.012, 0.015], [0.045, 0.012, 0.1], 0.0005, { coarse: 3 });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
    g.setIndex(new THREE.BufferAttribute(m.indices, 1));
    return g;
  });
}
