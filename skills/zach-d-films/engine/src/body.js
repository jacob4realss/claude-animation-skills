// The human body: a rig template, an anatomical signed-distance sculpt bound to it, skin weights,
// skin colour and clothing. Geometry is generated once per page with the surface-nets mesher and cached.
import * as THREE from 'three';
import {
  smin, smax, sdSphere, sdEllipsoid, sdRoundCone, sdRoundBox, fbm3, noise3, sstep, clamp,
  meshSDF, applyM, applyMDir, vsub, vadd, vscale, vnorm, vcross, vdot, vlen, vlerp,
} from './sdf.js';

// ======================================================================================
// Rig template. Same joint names and (almost) the same offsets as the original cartoon rig, so
// every pose, IK call and prop attachment in shots.js keeps working.
// ======================================================================================
export const SIDES = [['l', 1], ['r', -1]];
export const FINGERS = [
  // name, knuckle z, knuckle y, fan angle, phalanx lengths, radius
  ['index', 0.0262, -0.087, 0.06, [0.042, 0.026, 0.021], 0.0086],
  ['middle', 0.0085, -0.091, 0.0, [0.047, 0.029, 0.022], 0.0088],
  ['ring', -0.0093, -0.088, -0.06, [0.044, 0.027, 0.021], 0.0083],
  ['pinky', -0.0262, -0.081, -0.13, [0.034, 0.021, 0.019], 0.0073],
];
// thumb chain in wrist space for the left hand (x is mirrored for the right): CMC, MCP, IP, tip
const THUMB = [[-0.006, -0.018, 0.022], [-0.014, -0.047, 0.041], [-0.017, -0.07, 0.051], [-0.018, -0.09, 0.056]];
const THUMB_R = [0.0135, 0.0112, 0.0096, 0.0084];
export const EYE = { x: 0.0318, y: 0.111, z: 0.071, r: 0.0122 };
export const JAW_PIVOT = [0, 0.083, 0.004];

// bones: [name, parent, offset]
export function rigTemplate() {
  const B = [
    ['pelvis', null, [0, 0.95, 0]], ['spine', 'pelvis', [0, 0, 0]], ['chest', 'spine', [0, 0.2, 0]],
    ['neck', 'chest', [0, 0.36, 0]], ['head', 'neck', [0, 0.072, 0]], ['jaw', 'head', JAW_PIVOT],
  ];
  for (const [k, s] of SIDES) {
    B.push(['lid' + k, 'head', [s * EYE.x, EYE.y, EYE.z]], ['eye' + k, 'head', [s * EYE.x, EYE.y, EYE.z]], ['brow' + k, 'head', [s * 0.036, 0.131, 0.088]]);
    B.push([k + 'Sh', 'chest', [s * 0.192, 0.26, -0.005]], [k + 'El', k + 'Sh', [0, -0.3, 0]], [k + 'Wr', k + 'El', [0, -0.27, 0]]);
    for (const [fn, fz, fy, fa, L] of FINGERS) {
      const d = [0, -Math.cos(fa), Math.sin(fa)];
      B.push([k + fn + 0, k + 'Wr', [0, fy, fz]], [k + fn + 1, k + fn + 0, vscale(d, L[0])], [k + fn + 2, k + fn + 1, vscale(d, L[1])]);
    }
    const T = THUMB.map(p => [s * p[0], p[1], p[2]]);
    B.push([k + 'thumb0', k + 'Wr', T[0]], [k + 'thumb1', k + 'thumb0', vsub(T[1], T[0])], [k + 'thumb2', k + 'thumb1', vsub(T[2], T[1])]);
    B.push([k + 'Hip', 'pelvis', [s * 0.095, -0.06, 0]], [k + 'Kn', k + 'Hip', [0, -0.44, 0]], [k + 'An', k + 'Kn', [0, -0.39, 0]]);
  }
  return B;
}
// arms out a little and thighs apart in the pose the mesh is sculpted in
export const BIND = { lSh: [0, 0, 0.3], rSh: [0, 0, -0.3], lHip: [0, 0, 0.045], rHip: [0, 0, -0.045] };

// world (character-space) matrices of every bone in the bind pose
let _bind = null;
export function bindPose() {
  if (_bind) return _bind;
  const root = new THREE.Group();
  const bones = {};
  for (const [n, p, o] of rigTemplate()) {
    const b = new THREE.Bone(); b.name = n; b.position.set(...o);
    if (BIND[n]) b.rotation.set(...BIND[n], 'YXZ');
    (p ? bones[p] : root).add(b); bones[n] = b;
  }
  root.updateMatrixWorld(true);
  const M = {}, Inv = {}, P = {};
  for (const n in bones) {
    M[n] = bones[n].matrixWorld.elements.slice();
    Inv[n] = new THREE.Matrix4().copy(bones[n].matrixWorld).invert().elements.slice();
    P[n] = [M[n][12], M[n][13], M[n][14]];
  }
  _bind = { M, Inv, P };
  return _bind;
}
const L2W = (bone, p) => applyM(bindPose().M[bone], p[0], p[1], p[2]);
const W2L = (bone, x, y, z) => applyM(bindPose().Inv[bone], x, y, z);
const DIR = (bone, d) => applyMDir(bindPose().M[bone], d[0], d[1], d[2]);

// ======================================================================================
// Primitives: each belongs to a bone and is evaluated in world (bind) space
// ======================================================================================
function P_cone(bone, a, b, ra, rb, tag) {
  const A = L2W(bone, a), Bp = L2W(bone, b);
  return { bone, tag, d: (x, y, z) => sdRoundCone(x, y, z, A, Bp, ra, rb) };
}
function P_ell(bone, c, r, tag, rot = null) {
  const inv = bindPose().Inv[bone];
  let R = null;
  if (rot) { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot, 'YXZ')).invert(); R = m.elements; }
  return {
    bone, tag, d: (x, y, z) => {
      let q = applyM(inv, x, y, z); q = [q[0] - c[0], q[1] - c[1], q[2] - c[2]];
      if (R) q = applyMDir(R, q[0], q[1], q[2]);
      return sdEllipsoid(q[0], q[1], q[2], r[0], r[1], r[2]);
    },
  };
}
function P_box(bone, c, half, rr, tag) {
  const inv = bindPose().Inv[bone];
  return { bone, tag, d: (x, y, z) => { const q = applyM(inv, x, y, z); return sdRoundBox(q[0] - c[0], q[1] - c[1], q[2] - c[2], half[0], half[1], half[2], rr); } };
}

// ---------- torso: elliptic lathe with an anatomical profile ----------
// y, half width, half depth, centre z
const TORSO = [
  [0.78, 0.142, 0.094, -0.008], [0.86, 0.162, 0.106, -0.014], [0.94, 0.156, 0.101, -0.009], [1.02, 0.14, 0.092, 0.0],
  [1.10, 0.147, 0.095, 0.004], [1.20, 0.163, 0.102, 0.004], [1.30, 0.165, 0.103, 0.0], [1.38, 0.156, 0.093, -0.008],
  [1.44, 0.12, 0.078, -0.015], [1.485, 0.075, 0.064, -0.017], [1.52, 0.05, 0.05, -0.016], [1.56, 0.04, 0.04, -0.015], [1.6, 0.035, 0.035, -0.015],
];
function torsoAt(y) {
  const K = TORSO;
  if (y <= K[0][0]) return K[0];
  if (y >= K[K.length - 1][0]) return K[K.length - 1];
  let i = 0; while (y > K[i + 1][0]) i++;
  const t = (y - K[i][0]) / (K[i + 1][0] - K[i][0]);
  // Catmull-Rom through the keys so the outline has no kinks
  const k0 = K[Math.max(0, i - 1)], k1 = K[i], k2 = K[i + 1], k3 = K[Math.min(K.length - 1, i + 2)];
  const cr = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  return [y, cr(k0[1], k1[1], k2[1], k3[1]), cr(k0[2], k1[2], k2[2], k3[2]), cr(k0[3], k1[3], k2[3], k3[3])];
}
function torsoD(x, y, z) {
  const [, hw, hd, zc] = torsoAt(y);
  // slightly squarer than an ellipse (superellipse, n=2.4)
  const ax = Math.abs(x) / hw, az = Math.abs(z - zc) / hd, n = 2.4;
  const r = Math.pow(Math.pow(ax, n) + Math.pow(az, n), 1 / n);
  let d = (r - 1) * Math.min(hw, hd) * 0.95;
  // the top tapers inside the neck and is rounded off, so it leaves no crease around the neck
  d = smax(Math.max(d, TORSO[0][0] - y), y - 1.55, 0.02);
  return d;
}

// ---------- hand (wrist space); curls: {index:[a,b,c], ..., thumb:[a,b,c]} rotations toward the palm ----------
export function handFrames(s, curls = null) {
  // positions of every finger joint in wrist space, after curling
  const n = [-s, 0, 0]; // palm normal
  const out = {};
  const rot = (v, axis, ang) => { // Rodrigues
    const c = Math.cos(ang), si = Math.sin(ang), k = axis, d = vdot(k, v);
    return vadd(vadd(vscale(v, c), vscale(vcross(k, v), si)), vscale(k, d * (1 - c)));
  };
  for (const [fn, fz, fy, fa, L, r] of FINGERS) {
    let d = [0, -Math.cos(fa), Math.sin(fa)];
    const axis = vnorm(vcross(d, n));
    const cu = curls?.[fn] || [0, 0, 0];
    const pts = [[0, fy, fz]];
    let dir = d;
    for (let i = 0; i < 3; i++) { dir = rot(dir, axis, cu[i]); pts.push(vadd(pts[i], vscale(dir, L[i]))); }
    out[fn] = { pts, r, axis };
  }
  const T = THUMB.map(p => [s * p[0], p[1], p[2]]);
  const tAxis = vnorm(vcross(vnorm(vsub(T[3], T[0])), vnorm([-s, 0, -0.55])));
  const cu = curls?.thumb || [0, 0, 0];
  const tp = [T[0]];
  let dirs = [vsub(T[1], T[0]), vsub(T[2], T[1]), vsub(T[3], T[2])];
  let acc = 0;
  for (let i = 0; i < 3; i++) { acc += cu[i]; tp.push(vadd(tp[i], rot(dirs[i], tAxis, acc))); }
  out.thumb = { pts: tp, r: THUMB_R, axis: tAxis };
  return out;
}
// primitives of a hand in an arbitrary frame (toW maps wrist-space points to world)
export function handPrims(k, s, bonesFor = true, curls = null) {
  const F = handFrames(s, curls);
  const prims = [];
  const W = k + 'Wr';
  // palm
  prims.push({ bone: W, tag: 'palm', d: (x, y, z) => sdRoundBox(x + s * 0.0015, y + 0.047, z - 0.0005, 0.0118, 0.042, 0.0365, 0.0105) });
  prims.push({ bone: W, tag: 'palm', d: (x, y, z) => sdEllipsoid(x + s * 0.008, y + 0.032, z - 0.02, 0.0125, 0.024, 0.017) });   // thenar
  prims.push({ bone: W, tag: 'palm', d: (x, y, z) => sdEllipsoid(x + s * 0.0065, y + 0.052, z + 0.025, 0.0105, 0.03, 0.0125) }); // hypothenar
  for (const [fn, , , , L, r] of FINGERS) {
    const { pts } = F[fn];
    const rad = [r, r * 0.93, r * 0.86, r * 0.8];
    for (let i = 0; i < 3; i++) {
      const a = pts[i], b = pts[i + 1];
      const bone = bonesFor ? k + fn + i : W;
      prims.push({ bone, tag: 'finger', fn, seg: i, d: (x, y, z) => sdRoundCone(x, y, z, a, b, rad[i], rad[i + 1]) });
    }
    // knuckle bump on the back of the hand
    const kp = vadd(pts[0], [s * 0.0045, 0.004, 0]);
    prims.push({ bone: W, tag: 'palm', d: (x, y, z) => sdSphere(x - kp[0], y - kp[1], z - kp[2], r * 0.95) });
  }
  const tp = F.thumb.pts;
  for (let i = 0; i < 3; i++) {
    const a = tp[i], b = tp[i + 1], ra = THUMB_R[i], rb = THUMB_R[i + 1];
    prims.push({ bone: bonesFor ? k + 'thumb' + i : W, tag: 'finger', fn: 'thumb', seg: i, d: (x, y, z) => sdRoundCone(x, y, z, a, b, ra, rb) });
  }
  return { prims, F };
}
// evaluate a hand: palm + fingers (fingers kept apart: plain min between them, smooth to the palm)
export function handEval(H, x, y, z) {
  let palm = Infinity, fing = Infinity, best = null, bd = Infinity;
  for (const p of H.prims) {
    const d = p.d(x, y, z);
    if (p.tag === 'palm') palm = smin(palm, d, 0.008); else fing = Math.min(fing, d);
    if (d < bd) { bd = d; best = p; }
  }
  return { d: smin(palm, fing, 0.0075), best };
}

// ======================================================================================
// The body sculpt (bind pose, character space)
// ======================================================================================
let _body = null;
export function body() {
  if (_body) return _body;
  const BP = bindPose();
  const parts = { torso: [], neck: [], head: [], arm: {}, hand: {}, leg: {} };
  // torso extras (chest bone frame is identity rotation, so world == bind offsets)
  const T = parts.torso;
  T.push({ bone: 'torso', tag: 'torso', d: torsoD });
  for (const s of [1, -1]) {
    const ell = (c, r, rot) => { const m = rot ? new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).invert().elements : null; return (x, y, z) => { let q = [x - c[0], y - c[1], z - c[2]]; if (m) q = applyMDir(m, ...q); return sdEllipsoid(q[0], q[1], q[2], ...r); }; };
    T.push({ bone: 'torso', tag: 'pec', d: ell([s * 0.07, 1.262, 0.074], [0.066, 0.046, 0.03], [0.1, 0, s * -0.15]) });
    T.push({ bone: 'torso', tag: 'glute', d: ell([s * 0.068, 0.865, -0.07], [0.083, 0.088, 0.062]) });
    T.push({ bone: 'torso', tag: 'scap', d: ell([s * 0.088, 1.33, -0.075], [0.06, 0.075, 0.032], [0, 0, s * 0.2]) });
    T.push({ bone: 'torso', tag: 'trap', d: (x, y, z) => sdRoundCone(x, y, z, [s * 0.035, 1.5, -0.035], [s * 0.155, 1.44, -0.022], 0.031, 0.027) });
    T.push({ bone: 'torso', tag: 'lat', d: ell([s * 0.125, 1.25, -0.03], [0.046, 0.1, 0.066]) });
    T.push({ bone: 'torso', tag: 'clav', d: (x, y, z) => sdRoundCone(x, y, z, [s * 0.018, 1.462, 0.058], [s * 0.165, 1.452, 0.018], 0.0125, 0.012) });
    T.push({ bone: 'torso', tag: 'abs', d: ell([s * 0.033, 1.08, 0.07], [0.042, 0.08, 0.026]) });
  }
  // neck
  parts.neck.push(P_cone('neck', [0, -0.07, -0.006], [0, 0.11, -0.018], 0.062, 0.056, 'neck'));
  for (const s of [1, -1]) parts.neck.push(P_cone('neck', [s * 0.046, 0.115, -0.01], [s * 0.012, -0.045, 0.045], 0.0125, 0.013, 'scm'));
  // arms
  for (const [k, s] of SIDES) {
    const A = [];
    A.push(P_ell(k + 'Sh', [s * 0.008, -0.035, 0.0], [0.05, 0.074, 0.054], 'delt'));
    A.push(P_cone(k + 'Sh', [0, -0.03, 0], [0, -0.29, -0.004], 0.045, 0.036, 'uarm'));
    A.push(P_ell(k + 'Sh', [0, -0.15, 0.014], [0.033, 0.072, 0.031], 'bicep'));
    A.push(P_ell(k + 'Sh', [0, -0.13, -0.014], [0.037, 0.082, 0.033], 'tricep'));
    A.push(P_ell(k + 'Sh', [0, -0.3, -0.008], [0.036, 0.035, 0.035], 'elbow'));
    A.push(P_cone(k + 'El', [0, -0.01, 0], [0, -0.2, 0], 0.04, 0.03, 'farm'));
    A.push(P_ell(k + 'El', [s * 0.004, -0.07, 0.006], [0.043, 0.085, 0.041], 'farm'));
    A.push(P_ell(k + 'El', [0, -0.245, 0], [0.019, 0.032, 0.0275], 'wrist'));
    parts.arm[k] = A;
    // hand in wrist space
    const W = k + 'Wr';
    parts.hand[k] = handPrims(k, s, true);
    parts.hand[k].inv = BP.Inv[W];
    // leg
    const Lg = [];
    Lg.push(P_cone(k + 'Hip', [0, 0.01, -0.005], [0, -0.41, 0.0], 0.088, 0.05, 'thigh'));
    Lg.push(P_ell(k + 'Hip', [s * 0.008, -0.19, 0.022], [0.072, 0.16, 0.064], 'quad'));
    Lg.push(P_ell(k + 'Hip', [0, -0.2, -0.02], [0.068, 0.16, 0.06], 'ham'));
    Lg.push(P_ell(k + 'Kn', [0, 0.0, 0.006], [0.05, 0.05, 0.05], 'knee'));
    Lg.push(P_ell(k + 'Kn', [0, 0.0, 0.043], [0.024, 0.03, 0.015], 'knee'));
    Lg.push(P_cone(k + 'Kn', [0, -0.02, 0], [0, -0.37, -0.004], 0.047, 0.03, 'shin'));
    Lg.push(P_ell(k + 'Kn', [-s * 0.004, -0.12, -0.022], [0.048, 0.1, 0.047], 'calf'));
    Lg.push(P_ell(k + 'An', [0, 0.0, 0.0], [0.031, 0.03, 0.03], 'ankle'));
    Lg.push(P_ell(k + 'An', [0, -0.022, -0.028], [0.031, 0.028, 0.038], 'heel'));
    Lg.push(P_box(k + 'An', [s * 0.004, -0.03, 0.065], [0.039, 0.021, 0.085], 0.019, 'foot'));
    Lg.push(P_box(k + 'An', [s * 0.008, -0.039, 0.15], [0.044, 0.012, 0.036], 0.011, 'toe'));
    parts.leg[k] = Lg;
  }
  // head (head bone space)
  const Hd = parts.head;
  const he = (c, r, tag = 'head', rot) => P_ell('head', c, r, tag, rot);
  Hd.cran = [
    he([0, 0.112, -0.006], [0.0752, 0.096, 0.1]),        // braincase
    he([0, 0.1, -0.05], [0.068, 0.075, 0.066]),          // occiput
    he([0, 0.148, 0.038], [0.062, 0.05, 0.056]),         // forehead
  ];
  Hd.face = [
    he([0, 0.086, 0.03], [0.06, 0.058, 0.066]),          // midface
    he([0, 0.051, 0.054], [0.04, 0.034, 0.049], 'jawm'),  // muzzle under the lips
    he([0, 0.026, 0.036], [0.045, 0.034, 0.055], 'jawm'), // mandible body
    he([0, 0.007, 0.08], [0.021, 0.019, 0.014], 'chin'),
    P_cone('head', [-0.041, 0.1305, 0.083], [0.041, 0.1305, 0.083], 0.0105, 0.0105, 'brow'),
    he([0, 0.126, 0.091], [0.015, 0.0105, 0.0095], 'brow'),
  ];
  for (const s of [1, -1]) {
    Hd.face.push(P_cone('head', [s * 0.0465, 0.03, -0.012], [s * 0.0145, -0.001, 0.08], 0.0135, 0.012, 'jawm'));  // jaw line
    Hd.face.push(he([s * 0.0455, 0.034, -0.01], [0.015, 0.021, 0.019], 'jawm'));                                       // jaw angle
    Hd.face.push(he([s * 0.053, 0.099, 0.051], [0.019, 0.0105, 0.023], 'cheekbone'));
    Hd.face.push(he([s * 0.034, 0.07, 0.066], [0.018, 0.018, 0.018], 'cheek'));
  }
  Hd.nose = [
    P_cone('head', [0, 0.121, 0.0925], [0, 0.0855, 0.1115], 0.0074, 0.0092, 'nose'),
    he([0, 0.0795, 0.1125], [0.0102, 0.0096, 0.0102], 'nose'),
    he([0.0112, 0.0738, 0.1025], [0.0076, 0.0072, 0.0082], 'nose'), he([-0.0112, 0.0738, 0.1025], [0.0076, 0.0072, 0.0082], 'nose'),
    he([0, 0.0712, 0.106], [0.0045, 0.005, 0.007], 'nose'),
  ];
  Hd.nostril = [he([0.0058, 0.0686, 0.1005], [0.0028, 0.0016, 0.0042], 'nostril', [1.15, 0, 0]), he([-0.0058, 0.0686, 0.1005], [0.0028, 0.0016, 0.0042], 'nostril', [1.15, 0, 0])];
  Hd.lips = [he([0, 0.0512, 0.0998], [0.0228, 0.0058, 0.0088], 'lipU', [-0.25, 0, 0]), he([0, 0.0407, 0.0982], [0.0198, 0.0068, 0.0088], 'lipL', [0.25, 0, 0])];
  Hd.ears = [];
  for (const s of [1, -1]) {
    const c = [s * 0.0735, 0.097, -0.014];
    Hd.ears.push({ s, out: he(c, [0.0085, 0.0285, 0.0172], 'ear', [-0.18, s * 0.12, 0]), cup: he([s * 0.0795, 0.095, -0.012], [0.0055, 0.0175, 0.0105], 'ear', [-0.18, s * 0.12, 0]) });
  }
  const HInv = BP.Inv.head;

  // ---- head evaluation in head space (q = head-local point)
  function headLocal(x, y, z) {
    const q = applyM(HInv, x, y, z); return q;
  }
  const eyeC = s => [s * EYE.x, EYE.y, EYE.z];
  function headD(x, y, z) {
    let d = Infinity;
    for (const p of Hd.cran) d = smin(d, p.d(x, y, z), 0.03);
    let f = Infinity;
    for (const p of Hd.face) f = smin(f, p.d(x, y, z), 0.022);
    d = smin(d, f, 0.03);
    let n = Infinity; for (const p of Hd.nose) n = smin(n, p.d(x, y, z), 0.007);
    d = smin(d, n, 0.008);
    for (const p of Hd.nostril) d = smax(d, -p.d(x, y, z), 0.0025);
    let lp = smin(Hd.lips[0].d(x, y, z), Hd.lips[1].d(x, y, z), 0.003);
    d = smin(d, lp, 0.0055);
    for (const e of Hd.ears) { const ear = smax(e.out.d(x, y, z), -e.cup.d(x, y, z), 0.003); d = smin(d, ear, 0.0045); }
    const q = headLocal(x, y, z);
    // eyes: socket, lids, eyeball hole
    for (const s of [1, -1]) {
      const c = eyeC(s);
      const ex = q[0] - c[0], ey = q[1] - c[1], ez = q[2] - c[2];
      const socket = sdEllipsoid(ex, ey + 0.0005, ez - 0.012, 0.0185, 0.0128, 0.0125);
      d = smax(d, -socket, 0.004);
      const r = Math.hypot(ex, ey, ez);
      const shell = Math.abs(r - (EYE.r + 0.0021)) - 0.0017;
      // almond opening seen from the front: outer corner a little higher, upper lid over the top of the iris
      const xs = s * ex;
      const hw = 0.0128;
      const u = clamp(xs / hw, -1, 1);
      const mid = -0.0002 + 0.001 * xs / hw;
      const halfH = 0.0052 * Math.pow(Math.max(0, 1 - u * u), 0.62);
      const open = Math.max(Math.abs(ey - mid) - halfH, Math.abs(xs) - hw);
      let lid = Math.max(shell, -open, -(ez + 0.004));
      lid = Math.max(lid, sdEllipsoid(ex, ey, ez - 0.006, 0.02, 0.016, 0.02));
      d = smin(d, lid, 0.003);
      d = Math.max(d, -(r - (EYE.r + 0.0004)));
    }
    // mouth slit + cavity
    {
      const mx = q[0], my = q[1] - 0.0462, mz = q[2];
      const slit = sdEllipsoid(mx, my, mz - 0.098, 0.0242, 0.00125, 0.03);
      const cav = sdEllipsoid(mx, q[1] - 0.045, mz - 0.07, 0.0215, 0.0135, 0.029);
      d = Math.max(d, -Math.min(slit, cav));
    }
    return d;
  }

  // ---- hand evaluation in world
  function handD(k, x, y, z) {
    const H = parts.hand[k];
    const q = applyM(H.inv, x, y, z);
    return handEval(H, q[0], q[1], q[2]);
  }

  // ---- full body, evaluated group by group; a group whose bounding sphere is too far away to matter is skipped
  const groupMin = (arr, x, y, z, k) => { let d = Infinity; for (const p of arr) d = smin(d, p.d(x, y, z), k); return d; };
  const groupNear = (arr, x, y, z, st) => { for (const p of arr) { const d = p.d(x, y, z); if (d < st.bd) { st.bd = d; st.best = p; } } };
  const BPp = BP.P;
  const mid = (a, b) => vscale(vadd(a, b), 0.5);
  const G = [
    { c: [0, 1.15, 0], r: 0.45, k: 0, ev: (x, y, z) => groupMin(T, x, y, z, 0.028), nr: (x, y, z, st) => groupNear(T, x, y, z, st) },
    { c: vadd(BPp.neck, [0, 0.02, 0]), r: 0.16, k: 0.03, ev: (x, y, z) => groupMin(parts.neck, x, y, z, 0.012), nr: (x, y, z, st) => groupNear(parts.neck, x, y, z, st) },
  ];
  for (const [k] of SIDES) {
    G.push({ c: mid(BPp[k + 'Sh'], BPp[k + 'Wr']), r: 0.42, k: 0.022, ev: (x, y, z) => groupMin(parts.arm[k], x, y, z, 0.02), nr: (x, y, z, st) => groupNear(parts.arm[k], x, y, z, st) });
    G.push({ c: mid(BPp[k + 'Hip'], BPp[k + 'An']), r: 0.6, k: 0.04, ev: (x, y, z) => groupMin(parts.leg[k], x, y, z, 0.018), nr: (x, y, z, st) => groupNear(parts.leg[k], x, y, z, st) });
  }
  for (const [k] of SIDES) {
    const H = parts.hand[k];
    const hit = q => q[1] < 0.03 && q[1] > -0.2 && Math.abs(q[0]) < 0.08 && Math.abs(q[2]) < 0.12;
    G.push({
      c: L2W(k + 'Wr', [0, -0.085, 0.01]), r: 0.16, k: 0.014,
      ev: (x, y, z) => { const q = applyM(H.inv, x, y, z); return hit(q) ? handEval(H, q[0], q[1], q[2]).d : Infinity; },
      nr: (x, y, z, st) => { const q = applyM(H.inv, x, y, z); if (!hit(q)) return; const r = handEval(H, q[0], q[1], q[2]); if (r.d < st.bd + 0.004) { st.bd = r.d; st.best = r.best; } },
    });
  }
  const headHit = q => q[1] > -0.12 && q[1] < 0.25 && Math.abs(q[0]) < 0.14 && q[2] > -0.16 && q[2] < 0.17;
  G.push({
    c: L2W('head', [0, 0.1, 0.0]), r: 0.24, k: 0.018,
    // the head's blend into the neck fades out smoothly downwards: a hard cut-off left a ring
    ev: (x, y, z) => { const q = headLocal(x, y, z); if (!headHit(q)) return Infinity; const t = Math.max(0, -0.045 - q[1]); return headD(x, y, z) + 2.2 * t; },
    nr: (x, y, z, st) => { if (!headHit(headLocal(x, y, z))) return; const hd = headD(x, y, z); if (hd < st.bd) { st.bd = hd; st.best = { bone: 'head', tag: 'head' }; } },
  });
  const lb = (g, x, y, z) => Math.hypot(x - g.c[0], y - g.c[1], z - g.c[2]) - g.r;
  function evalBody(x, y, z) {
    let d = Infinity;
    for (const g of G) {
      if (lb(g, x, y, z) > d + g.k) continue;
      const v = g.ev(x, y, z);
      d = d === Infinity ? v : smin(d, v, g.k);
    }
    return d;
  }
  // nearest primitive (for weights / regions). Torso resolves its bone by height.
  function nearest(x, y, z) {
    const st = { bd: Infinity, best: null };
    for (const g of G) { if (lb(g, x, y, z) > st.bd) continue; g.nr(x, y, z, st); }
    const best = st.best;
    let bone = best.bone;
    if (bone === 'torso') bone = y < 0.95 ? 'pelvis' : y < 1.15 ? 'spine' : 'chest';
    return { bone, tag: best.tag, prim: best, d: st.bd };
  }
  _body = { evalBody, headD, handD, nearest, parts, headLocal };
  return _body;
}

// ======================================================================================
// Skin weights
// ======================================================================================
const PARENT = Object.fromEntries(rigTemplate().map(([n, p]) => [n, p]));
const CHILDREN = {};
for (const [n, p] of rigTemplate()) if (p) (CHILDREN[p] ||= []).push(n);
// joint blend settings: axial half width r, influence radius R
const JOINT = n => {
  if (n === 'spine') return [0.07, 0.4];
  if (n === 'chest') return [0.085, 0.4];
  if (n === 'neck') return [0.05, 0.16];
  if (n === 'head') return [0.03, 0.12];
  if (/Sh$/.test(n)) return [0.06, 0.12];
  if (/El$/.test(n)) return [0.045, 0.08];
  if (/Wr$/.test(n)) return [0.03, 0.06];
  if (/Hip$/.test(n)) return [0.07, 0.17];
  if (/Kn$/.test(n)) return [0.055, 0.09];
  if (/An$/.test(n)) return [0.035, 0.07];
  if (/thumb0$/.test(n)) return [0.012, 0.03];
  return [0.007, 0.02]; // finger joints
};
// bones that are skinned through the joint chain (eye, lid, brow and jaw are handled separately)
const CHAIN_SKIP = n => /^(lid|eye|brow)/.test(n) || n === 'jaw';
let _axis = null;
// the next bone along a chain (Sh->El->Wr, Hip->Kn->An, finger 0->1->2)
function chainChild(n) {
  let m;
  if ((m = n.match(/^([lr])(Sh|El|Hip|Kn)$/))) return m[1] + { Sh: 'El', El: 'Wr', Hip: 'Kn', Kn: 'An' }[m[2]];
  if ((m = n.match(/^([lr](?:index|middle|ring|pinky|thumb))([01])$/))) return m[1] + (+m[2] + 1);
  return null;
}
function jointAxis(n) {
  _axis ||= {};
  if (_axis[n]) return _axis[n];
  const P = bindPose().P;
  let a;
  if (n === 'spine' || n === 'chest' || n === 'neck' || n === 'head') a = [0, 1, 0];
  else if (chainChild(n)) a = vnorm(vsub(P[chainChild(n)], P[n]));
  else if (/(index|middle|ring|pinky|thumb)2$/.test(n)) a = vnorm(vsub(P[n], P[PARENT[n]]));
  else a = vnorm(DIR(n, [0, -1, 0]));   // wrist, ankle
  return (_axis[n] = a);
}

export function skinWeights(x, y, z, near) {
  const P = bindPose().P;
  const B = near.bone;
  const w = new Map();
  const add = (b, v) => { if (v > 1e-4) w.set(b, (w.get(b) || 0) + v); };
  // candidate joints: B itself (blend to parent) and B's chain children (blend to child)
  let best = null, bestK = Infinity;
  const consider = (C) => {
    if (!PARENT[C] || CHAIN_SKIP(C)) return;
    const [r, R] = JOINT(C);
    const J = P[C];
    const dist = Math.hypot(x - J[0], y - J[1], z - J[2]);
    if (dist > R) return;
    const s = vdot([x - J[0], y - J[1], z - J[2]], jointAxis(C));
    const k = Math.abs(s) / r;
    if (k < bestK) { bestK = k; best = { C, s, r, fall: sstep(R, R * 0.6, dist) }; }
  };
  if (B !== 'pelvis') consider(B);
  for (const c of CHILDREN[B] || []) consider(c);
  if (best && bestK < 1) {
    const { C, s, r, fall } = best;
    const P_ = PARENT[C];
    const wc = sstep(-r, r, s);
    if (B === C) { const v = 1 - (1 - wc) * fall; add(C, v); add(P_, 1 - v); }
    else { const v = wc * fall; add(C, v); add(B, 1 - v); }
  } else add(B, 1);
  // face: jaw, eyelids
  const hw = w.get('head') || 0;
  if (hw > 0) {
    const q = body().headLocal(x, y, z);
    // jaw: everything under the mouth line, sharp at the lips and softer toward the corners and cheeks
    const ax = Math.abs(q[0]);
    const band = 0.0005 + 0.012 * sstep(0.02, 0.034, ax);
    const lineY = 0.0462 - 0.004 * sstep(0.022, 0.05, ax);
    let wj = sstep(lineY + band, lineY - band, q[1]);
    wj *= sstep(-0.035, 0.005, q[2]);
    if (wj > 0) { w.set('head', hw * (1 - wj)); add('jaw', hw * wj); }
    for (const [k, s] of SIDES) {
      const ex = q[0] - s * EYE.x, ey = q[1] - EYE.y, ez = q[2] - EYE.z;
      const r = Math.hypot(ex, ey, ez);
      const wl = sstep(EYE.r + 0.0062, EYE.r + 0.0035, r) * sstep(-0.0005, 0.0035, ey) * sstep(-0.006, 0.0, ez);
      const h = w.get('head') || 0;
      if (wl > 0 && h > 0) { w.set('head', h * (1 - wl)); add('lid' + k, h * wl); }
    }
  }
  // top 4, normalised
  const arr = [...w.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = arr.reduce((a, b) => a + b[1], 0) || 1;
  return arr.map(([b, v]) => [b, v / sum]);
}

// ======================================================================================
// Skin colour (linear RGB)
// ======================================================================================
// hairline in head space: negative where hair grows
const HL = [[0, 0.156], [0.35, 0.159], [0.62, 0.146], [0.95, 0.121], [1.22, 0.086], [1.42, 0.09], [1.62, 0.125], [2.15, 0.125], [2.5, 0.072], [Math.PI, 0.042]];
export function hairLineR(q) {
  const th = Math.abs(Math.atan2(q[0], q[2] - 0.0));
  let i = 0; while (i < HL.length - 2 && th > HL[i + 1][0]) i++;
  const t = sstep(HL[i][0], HL[i + 1][0], th);
  let hl = HL[i][1] + (HL[i + 1][1] - HL[i][1]) * t;
  hl += 0.003 * noise3(q[0] * 260, q[1] * 260, q[2] * 260);            // an uneven edge
  let R = hl - q[1];
  for (const s of [1, -1]) R = Math.max(R, 0.02 - Math.hypot((q[0] - s * 0.0745) * 0.8, q[1] - 0.098, q[2] + 0.014));
  return R;
}

// per-vertex masks the skin colour is mixed from (look-independent, so they can be cached):
// [mottle, redness, lips, mouth inside, stubble zone, lid shade, inner eye corner]
export function skinMasks(x, y, z, near) {
  const m = [fbm3(x * 60, y * 60, z * 60, 3), 0, 0, 0, 0, 0, 0];
  const B = near.bone;
  // the face masks are worked out from head-space position alone (never from which bone is nearest,
  // which flips sharply), and fade out smoothly down the neck
  const q = body().headLocal(x, y, z);
  if (y > 1.3 && Math.abs(x) < 0.16 && !(near.tag === 'finger' || near.tag === 'palm')) {
    const ax = Math.abs(q[0]);
    const cheek = Math.exp(-(((ax - 0.042) / 0.018) ** 2 + ((q[1] - 0.07) / 0.02) ** 2)) * sstep(0.04, 0.07, q[2]);
    const nose = Math.exp(-((q[0] / 0.012) ** 2 + ((q[1] - 0.08) / 0.013) ** 2)) * sstep(0.1, 0.118, q[2]);
    const ear = sstep(0.068, 0.08, ax) * sstep(0.02, -0.01, q[2]) * sstep(0.06, 0.08, q[1]) * sstep(0.14, 0.12, q[1]);
    m[1] = clamp(cheek * 0.1 + nose * 0.16 + ear * 0.18);
    const lipU = Math.max(0, 1 - Math.hypot(q[0] / 0.025, (q[1] - 0.0515) / 0.0085, (q[2] - 0.0965) / 0.013));
    const lipL = Math.max(0, 1 - Math.hypot(q[0] / 0.022, (q[1] - 0.0405) / 0.0095, (q[2] - 0.0945) / 0.013));
    const lipK = sstep(0.0, 0.25, Math.max(lipU, lipL)) * sstep(0.07, 0.085, q[2]);
    m[2] = lipK;
    const inMouth = sstep(0.093, 0.085, q[2]) * sstep(0.03, 0.02, ax) * sstep(0.025, 0.035, q[1]) * sstep(0.066, 0.058, q[1]);
    m[3] = inMouth;
    const jawZone = sstep(0.066, 0.05, q[1]) * sstep(-0.03, 0.0, q[2]) * (1 - lipK) * (1 - inMouth) * sstep(-0.045, -0.015, q[1] + 0.05 * sstep(0.02, 0.05, q[2]));
    const upperLip = Math.exp(-((q[0] / 0.024) ** 2 + ((q[1] - 0.06) / 0.006) ** 2)) * sstep(0.08, 0.1, q[2]) * (1 - lipK);
    m[4] = clamp(jawZone * 0.75 + upperLip * 0.7) * (0.85 + 0.15 * noise3(x * 1400, y * 1400, z * 1400));
    const hr = hairLineR(q);   // fine hair and scalp showing just under the hairline
    m[4] = Math.max(m[4], sstep(0.009, -0.002, hr) * 0.9);
    for (const s of [1, -1]) {
      const ex = q[0] - s * EYE.x, ey = q[1] - EYE.y, ez = q[2] - EYE.z;
      const r = Math.hypot(ex, ey, ez);
      m[5] = Math.max(m[5], sstep(0.019, 0.0145, r) * sstep(-0.008, 0.0, ez) * 0.22);
      m[6] = Math.max(m[6], Math.exp(-((((s * ex) + 0.0135) / 0.003) ** 2) - (ey / 0.003) ** 2) * sstep(-0.004, 0.004, ez) * 0.3);
    }
  }
  if (near.tag === 'finger' || near.tag === 'palm') m[1] = Math.max(m[1], near.prim && near.prim.seg === 2 ? 0.2 : 0.1);
  return m;
}
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }; // Color() turns an sRGB hex into linear
export const SKIN_TONES = { light: 0xe6b9a1, medium: 0xcf9f86, tan: 0xb4805f, brown: 0x8c5d42, dark: 0x5f3d2b };
// linear RGB of one vertex from its masks and a look { tone, stubble, lips }
export function colorize(m, { tone = SKIN_TONES.medium, stubble = 0.5, lips = 0xa9605a } = {}, out = [0, 0, 0]) {
  const base = lin(tone), red = lin(0xc4685a), dark = lin(0x6b4a3c), lipC = lin(lips), cav = lin(0x4a1414), stub = lin(0x2e2620), pink = lin(0xc77070);
  for (let i = 0; i < 3; i++) {
    let c = base[i] * (1 + m[0] * 0.06);
    c += (red[i] - c) * m[1];
    c += (lipC[i] - c) * m[2] * 0.85;
    c += (cav[i] - c) * m[3];
    const st = clamp(m[4] * stubble);
    c += ((c + (stub[i] - c) * 0.55) - c) * st;
    c += ((c + (dark[i] - c) * 0.35) - c) * m[5];
    c += (pink[i] - c) * m[6];
    out[i] = c;
  }
  return out;
}
