// Signed distance modelling + a surface-nets mesher.
// Everything here is deterministic and runs once per page (results are cached by the callers).

// ---------- small vector helpers (plain arrays, no allocation in hot paths where it matters) ----------
export const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
export const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const vscale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const vlen = a => Math.hypot(a[0], a[1], a[2]);
export const vnorm = a => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const vlerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- combinators ----------
export function smin(a, b, k) {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
export function smax(a, b, k) { return -smin(-a, -b, k); }

// ---------- primitives (p is [x,y,z] in the primitive's frame) ----------
export function sdSphere(x, y, z, r) { return Math.hypot(x, y, z) - r; }
export function sdEllipsoid(x, y, z, rx, ry, rz) {
  const k0 = Math.hypot(x / rx, y / ry, z / rz);
  const k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}
// round cone between a (radius ra) and b (radius rb)
export function sdRoundCone(px, py, pz, a, b, ra, rb) {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = ra - rb, a2 = l2 - rr * rr, il2 = 1 / l2;
  const pax = px - a[0], pay = py - a[1], paz = pz - a[2];
  const yv = pax * bax + pay * bay + paz * baz;
  const zv = yv - l2;
  const qx = pax * l2 - bax * yv, qy = pay * l2 - bay * yv, qz = paz * l2 - baz * yv;
  const x2 = qx * qx + qy * qy + qz * qz;
  const y2 = yv * yv * l2, z2 = zv * zv * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(zv) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - rb;
  if (Math.sign(yv) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - ra;
  return (Math.sqrt(x2 * a2 * il2) + yv * rr) * il2 - ra;
}
export function sdCapsule(px, py, pz, a, b, r) { return sdRoundCone(px, py, pz, a, b, r, r); }
export function sdRoundBox(x, y, z, bx, by, bz, r) {
  const qx = Math.abs(x) - bx + r, qy = Math.abs(y) - by + r, qz = Math.abs(z) - bz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
}

// ---------- deterministic value noise ----------
function hash3(x, y, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
    l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}
export function fbm3(x, y, z, oct = 3) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * noise3(x * f, y * f, z * f); f *= 2.03; a *= 0.5; }
  return s;
}

// ---------- 4x4 affine helpers (column-major like three.js Matrix4.elements) ----------
export function applyM(e, x, y, z) {
  return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
}
export function applyMDir(e, x, y, z) {
  return [e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z];
}

// ---------- mesher: sparse surface nets with projection onto the surface ----------
// f(x,y,z) -> signed distance (negative inside). Returns { positions, normals, indices }.
export function meshSDF(f, min, max, h, { coarse = 4, project = 1, keep = null, band = 1.2 } = {}) {
  const nx = Math.ceil((max[0] - min[0]) / h) + 1;
  const ny = Math.ceil((max[1] - min[1]) / h) + 1;
  const nz = Math.ceil((max[2] - min[2]) / h) + 1;
  const N = nx * ny * nz;
  const val = new Float32Array(N);
  const done = new Uint8Array(N);
  const idx = (i, j, k) => i + nx * (j + ny * k);
  const X = i => min[0] + i * h, Y = j => min[1] + j * h, Z = k => min[2] + k * h;

  // coarse pass
  const c = coarse;
  const cx = Math.ceil((nx - 1) / c) + 1, cy = Math.ceil((ny - 1) / c) + 1, cz = Math.ceil((nz - 1) / c) + 1;
  const cval = new Float32Array(cx * cy * cz);
  const cidx = (i, j, k) => i + cx * (j + cy * k);
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++)
    cval[cidx(i, j, k)] = f(X(Math.min(i * c, nx - 1)), Y(Math.min(j * c, ny - 1)), Z(Math.min(k * c, nz - 1)));
  const near = c * h * Math.sqrt(3) * band;
  for (let k = 0; k < cz - 1; k++) for (let j = 0; j < cy - 1; j++) for (let i = 0; i < cx - 1; i++) {
    let mn = Infinity;
    for (let d = 0; d < 8; d++) mn = Math.min(mn, Math.abs(cval[cidx(i + (d & 1), j + ((d >> 1) & 1), k + ((d >> 2) & 1))]));
    if (mn > near) continue;
    const i1 = Math.min((i + 1) * c, nx - 1), j1 = Math.min((j + 1) * c, ny - 1), k1 = Math.min((k + 1) * c, nz - 1);
    for (let kk = k * c; kk <= k1; kk++) for (let jj = j * c; jj <= j1; jj++) for (let ii = i * c; ii <= i1; ii++) {
      const id = idx(ii, jj, kk);
      if (done[id]) continue;
      done[id] = 1;
      val[id] = f(X(ii), Y(jj), Z(kk));
    }
  }
  // fill the rest with the coarse value (correct sign, far from the surface)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const id = idx(i, j, k);
    if (done[id]) continue;
    val[id] = cval[cidx(Math.round(i / c), Math.round(j / c), Math.round(k / c))];
  }
  // borders count as outside so the mesh is closed
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    if (i === 0 || j === 0 || k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1) val[idx(i, j, k)] = Math.max(val[idx(i, j, k)], h);

  // vertices, one per sign-changing cell
  const vmap = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cell = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
  const pos = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let neg = 0;
    for (let d = 0; d < 8; d++) { cv[d] = val[idx(i + (d & 1), j + ((d >> 1) & 1), k + ((d >> 2) & 1))]; if (cv[d] < 0) neg++; }
    if (neg === 0 || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) {
      const va = cv[a], vb = cv[b];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      sx += (a & 1) + (((b & 1) - (a & 1)) * t);
      sy += ((a >> 1) & 1) + ((((b >> 1) & 1) - ((a >> 1) & 1)) * t);
      sz += ((a >> 2) & 1) + ((((b >> 2) & 1) - ((a >> 2) & 1)) * t);
      n++;
    }
    vmap[cell(i, j, k)] = pos.length / 3;
    pos.push(X(i) + (sx / n) * h, Y(j) + (sy / n) * h, Z(k) + (sz / n) * h);
  }
  // quads across sign-changing edges
  const ind = [];
  const quad = (a, b, cc, d, flip) => {
    if (a < 0 || b < 0 || cc < 0 || d < 0) return;
    if (flip) { const t = b; b = d; d = t; }
    // split along the shorter diagonal
    const P = (q, o) => pos[q * 3 + o];
    const d1 = (P(a, 0) - P(cc, 0)) ** 2 + (P(a, 1) - P(cc, 1)) ** 2 + (P(a, 2) - P(cc, 2)) ** 2;
    const d2 = (P(b, 0) - P(d, 0)) ** 2 + (P(b, 1) - P(d, 1)) ** 2 + (P(b, 2) - P(d, 2)) ** 2;
    if (d1 <= d2) ind.push(a, b, cc, a, cc, d); else ind.push(a, b, d, b, cc, d);
  };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v0 = val[idx(i, j, k)];
    const inside = v0 < 0;
    if (i < nx - 1 && j > 0 && k > 0 && (val[idx(i + 1, j, k)] < 0) !== inside)
      quad(vmap[cell(i, j - 1, k - 1)], vmap[cell(i, j, k - 1)], vmap[cell(i, j, k)], vmap[cell(i, j - 1, k)], !inside);
    if (j < ny - 1 && i > 0 && k > 0 && (val[idx(i, j + 1, k)] < 0) !== inside)
      quad(vmap[cell(i - 1, j, k - 1)], vmap[cell(i - 1, j, k)], vmap[cell(i, j, k)], vmap[cell(i, j, k - 1)], !inside);
    if (k < nz - 1 && i > 0 && j > 0 && (val[idx(i, j, k + 1)] < 0) !== inside)
      quad(vmap[cell(i - 1, j - 1, k)], vmap[cell(i, j - 1, k)], vmap[cell(i, j, k)], vmap[cell(i - 1, j, k)], !inside);
  }

  // project onto the surface, normals from the gradient
  const nv = pos.length / 3;
  const P = new Float32Array(pos), Nn = new Float32Array(nv * 3);
  const e = h * 0.35;
  for (let q = 0; q < nv; q++) {
    let x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2];
    let gx = 0, gy = 0, gz = 0;
    for (let it = 0; it <= project; it++) {
      gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e);
      const g2 = gx * gx + gy * gy + gz * gz;
      if (it === project || g2 < 1e-12) break;
      const d = f(x, y, z);
      const s = d * (2 * e) / g2;          // gradient is (g / 2e)
      const step = Math.min(Math.abs(s * Math.sqrt(g2)), h * 0.75) / (Math.sqrt(g2) || 1) * Math.sign(s);
      x -= gx * step; y -= gy * step; z -= gz * step;
    }
    P[q * 3] = x; P[q * 3 + 1] = y; P[q * 3 + 2] = z;
    const gl = Math.hypot(gx, gy, gz) || 1;
    Nn[q * 3] = gx / gl; Nn[q * 3 + 1] = gy / gl; Nn[q * 3 + 2] = gz / gl;
  }
  let indices = ind;
  if (keep) { // drop triangles whose centroid fails keep(x,y,z)
    indices = [];
    for (let t = 0; t < ind.length; t += 3) {
      const a = ind[t], b = ind[t + 1], cc = ind[t + 2];
      const x = (P[a * 3] + P[b * 3] + P[cc * 3]) / 3, y = (P[a * 3 + 1] + P[b * 3 + 1] + P[cc * 3 + 1]) / 3, z = (P[a * 3 + 2] + P[b * 3 + 2] + P[cc * 3 + 2]) / 3;
      if (keep(x, y, z)) indices.push(a, b, cc);
    }
  }
  return { positions: P, normals: Nn, indices: new Uint32Array(indices) };
}
