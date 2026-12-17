// The head sculpt: skull, face, eyelids, nose, lips and ears as one signed-distance field in head
// space (origin at the head joint, y up, z forward, metres). The head bone has no rotation in the
// bind pose, so head space is world space shifted by the head joint.
//
// Proportions follow adult landmarks: hairline .183, brow .131, eye line .111, nose base .066,
// mouth line .0462, chin bottom -.004; eyes 6.4 cm apart centre to centre, the gap between the inner corners
// about one eye wide (3 cm); ears from brow to nose base; 14 cm across the cheekbones, 12 across the jaw.
import { smin, smax, sdEllipsoid as E3, sdRoundCone as RC, sstep, clamp, noise3 } from './sdf.js';

export const EYE = { x: 0.0318, y: 0.111, z: 0.071, r: 0.0122 };
export const MOUTH_Y = 0.0462;
// the line between the lips (head space): a little lower toward the corners
export const slitY = (x) => MOUTH_Y - 0.0012 * (x / 0.024) ** 2;

const gauss = (t) => Math.exp(-t * t);
// ellipsoid at c with radii r, the point turned by ax about x and then ay about y
function E(x, y, z, c, r, ax = 0, ay = 0) {
  let px = x - c[0], py = y - c[1], pz = z - c[2];
  if (ay) { const cs = Math.cos(ay), sn = Math.sin(ay); const t = px * cs - pz * sn; pz = px * sn + pz * cs; px = t; }
  if (ax) { const cs = Math.cos(ax), sn = Math.sin(ax); const t = py * cs - pz * sn; pz = py * sn + pz * cs; py = t; }
  return E3(px, py, pz, r[0], r[1], r[2]);
}
// 2D ellipse (same bound as the 3D one)
function E2(u, v, a, b) {
  const k0 = Math.hypot(u / a, v / b), k1 = Math.hypot(u / (a * a), v / (b * b));
  return k1 < 1e-9 ? -Math.min(a, b) : k0 * (k0 - 1) / k1;
}
// a pair of mirrored features joined smoothly across the midline
const pair = (f, x, y, z, k) => smin(f(x, y, z), f(-x, y, z), k);

// ---------- skull (also what the hair, hood and helmet are fitted to) ----------
export function cranium(x, y, z) {
  const a = E3(x, y - 0.113, z + 0.012, 0.0745, 0.1, 0.095);      // braincase
  const b = E3(x, y - 0.098, z + 0.05, 0.068, 0.078, 0.064);      // occiput
  const f = E3(x, y - 0.15, z - 0.038, 0.062, 0.058, 0.056);      // forehead
  let d = smin(smin(a, b, 0.03), f, 0.03);
  d += 0.0018 * gauss((Math.abs(x) - 0.066) / 0.01) * gauss((y - 0.128) / 0.02) * sstep(0.0, 0.04, z);   // temples
  return d;
}

// ---------- eye opening: upper and lower lid margins (eye space, xs > 0 toward the ear) ----------
// Measured on the eyeball: a point is projected onto the eyeball sphere along the line from its centre,
// so the cut through the lids is a cone from the centre of the eye and the lid margins face the eye.
export function lidCurves(xs) {
  const hw = xs < 0 ? 0.0121 : 0.0112;              // the inner corner reaches further
  const u = clamp(xs / hw, -1, 1);
  const mid = -0.0003 + 0.001 * u;                  // outer corner sits a little higher
  const w = Math.max(0, 1 - u * u);
  const up = mid + 0.0053 * Math.pow(w, 0.5) * (1 - 0.14 * u);    // highest just inside the middle
  const lo = mid - 0.0044 * Math.pow(w, 0.7) * (1 + 0.1 * u);     // lowest just outside the middle
  return { hw, u, up, lo };
}

// ---------- the ear (one side, x >= 0) ----------
function earD(ax, y, z) {
  // ear frame: n out from the head, u forward, v up. Tilted back at the top, the back edge flared out.
  const n0 = ax - 0.0735, u0 = z + 0.013, v0 = y - 0.1;
  const tl = 0.24, ct = Math.cos(tl), st = Math.sin(tl);
  const u = u0 * ct + v0 * st, v = -u0 * st + v0 * ct;
  const n = n0 + u * 0.34;
  const up = E2(u, v - 0.006, 0.0168, 0.0252);
  const lobe = E2(u + 0.0016, v + 0.0168, 0.0102, 0.0124);
  const o = smin(up, lobe, 0.009);                                  // outline, negative inside
  const top = sstep(-0.02, -0.006, v);                              // 0 on the lobe, 1 above it
  let e = smax(o, Math.abs(n - 0.0082) - 0.0024, 0.0022);           // the pinna
  // helix: a rolled rim round the top and back, fading out on the lobe and where it enters the head at the front
  const front = sstep(0.004, 0.014, u) * sstep(0.004, 0.0, v);
  const rr = 0.0027 * top * (1 - front);
  if (rr > 0) e = smin(e, Math.hypot(o + 0.0024, n - 0.0102) - rr, 0.0018);
  // scapha: the groove inside the rim
  e = smax(e, -(Math.hypot(o + 0.0062, n - 0.0124) - 0.0019 * top * (1 - front)), 0.0014);
  // antihelix: a ridge inside the scapha, round the back of the bowl
  const ah = Math.hypot(o + 0.0098, n - 0.0103) - 0.0021 * sstep(-0.012, -0.004, v) * sstep(0.008, -0.002, u);
  e = smin(e, ah, 0.002);
  // concha: the bowl in front of the antihelix, opening into the head
  e = smax(e, -E3(u - 0.0032, v + 0.0035, n - 0.0128, 0.0074, 0.0098, 0.0072), 0.0022);
  // tragus, and the root joining the ear to the head
  e = smin(e, E3(u - 0.0106, v + 0.0035, n - 0.0088, 0.0028, 0.0042, 0.0034), 0.002);
  e = smin(e, E3(u - 0.004, v + 0.002, n - 0.002, 0.0105, 0.016, 0.0055), 0.004);
  return e;
}

// ---------- the whole head ----------
export function headSDF(x, y, z) {
  const ax = Math.abs(x);
  let d = cranium(x, y, z);

  // brow ridge (two arcs over the eyes, joined at the glabella)
  const brow = pair((x, y, z) => smin(
    RC(x, y, z, [0.004, 0.1285, 0.0862], [0.034, 0.1325, 0.0828], 0.0082, 0.008),
    RC(x, y, z, [0.034, 0.1325, 0.0828], [0.057, 0.1265, 0.066], 0.008, 0.006), 0.01), x, y, z, 0.012);
  // midface over the maxilla, cheekbones
  let f = E3(x, y - 0.078, z - 0.034, 0.054, 0.052, 0.062);
  f = smin(f, brow, 0.012);
  f = smin(f, E(ax, y, z, [0.046, 0.0965, 0.044], [0.015, 0.011, 0.025], 0.12, 0.78), 0.028);   // cheekbones, blended wide so they read as a plane, not a knob
  f = smin(f, E(ax, y, z, [0.038, 0.077, 0.068], [0.022, 0.022, 0.0158], 0, 0.35), 0.02);      // malar fat pad
  // mandible: ramus and body, the lower face, chin, the dental arch and the skin of the upper lip
  const G = [0.044, 0.035, -0.006], C = [0.013, 0.012, 0.071], T = [0.056, 0.082, -0.012];
  let jaw = smin(RC(ax, y, z, G, C, 0.0118, 0.0102), RC(ax, y, z, T, G, 0.0095, 0.0112), 0.014);
  jaw = smin(jaw, E3(x, y - 0.04, z - 0.03, 0.041, 0.043, 0.066), 0.024);   // soft, so the jaw edge is a curve, not a box               // lower face
  jaw = smin(jaw, E3(x, y - 0.0185, z - 0.083, 0.017, 0.016, 0.019), 0.022);     // chin: rounded, under the lower lip             // chin
  jaw = smin(jaw, E3(x, y - 0.052, z - 0.054, 0.033, 0.027, 0.044), 0.016);              // dental arch
  jaw = smin(jaw, E3(x, y - 0.0585, z - 0.0905, 0.0235, 0.0125, 0.0125), 0.012);         // upper lip skin
  f = smin(f, jaw, 0.02);
  // buccal fat: fills the hollow under the cheekbone so the cheek rolls smoothly into the jaw
  f = smin(f, E(ax, y, z, [0.046, 0.076, 0.044], [0.016, 0.02, 0.026], 0, 0.2), 0.016);
  f = smin(f, E(ax, y, z, [0.032, 0.06, 0.05], [0.016, 0.02, 0.026], 0, 0.25), 0.02);
  d = smin(d, f, 0.018);

  // the hollow between the bridge of the nose and the inner corner of each eye
  if (z > 0.07 && y > 0.088 && y < 0.13 && ax < 0.035) d = smax(d, -E(ax, y, z, [0.018, 0.1095, 0.0935], [0.0065, 0.011, 0.011], 0, -0.5), 0.008);
  // nose
  if (z > 0.07 && y > 0.05 && y < 0.13 && ax < 0.04) {
    let n = RC(x, y, z, [0, 0.112, 0.0888], [0, 0.0835, 0.1122], 0.0052, 0.0066);          // bridge
    n = smin(n, E(ax, y, z, [0.006, 0.093, 0.0955], [0.0056, 0.017, 0.011], -0.45, 0), 0.006);   // side walls
    n = smin(n, E3(x, y - 0.0748, z - 0.1165, 0.0072, 0.0079, 0.0084), 0.006);            // tip
    n = smin(n, pair((x, y, z) => E3(x - 0.0033, y - 0.0758, z - 0.1185, 0.0048, 0.0054, 0.0058), x, y, z, 0.004), 0.003);
    n = smin(n, E(ax, y, z, [0.0112, 0.0707, 0.1015], [0.0044, 0.0054, 0.0086], 0.1, 0.55), 0.006);   // alae: thin wings round the nostrils
    n = smin(n, RC(x, y, z, [0, 0.0688, 0.1135], [0, 0.0648, 0.1015], 0.003, 0.0028), 0.003);       // columella
    d = smin(d, n, 0.006);
    d = smax(d, -E(ax, y, z, [0.0057, 0.0653, 0.1055], [0.0027, 0.0013, 0.0048], 0.15, 0.3), 0.0014);  // nostrils
  }

  // lips, philtrum, mouth corners and the line between the lips
  if (z > 0.07 && y > 0.022 && y < 0.07 && ax < 0.04) {
    let lu = E(x, y, z, [0, 0.0505, 0.1005], [0.0245, 0.0052, 0.0075], -0.35);
    lu = smin(lu, E3(x, y - 0.0491, z - 0.1046, 0.0065, 0.0034, 0.0044), 0.003);          // tubercle
    const ll = E(x, y, z, [0, 0.0407, 0.0995], [0.0214, 0.0062, 0.0078], 0.3);
    d = smin(d, lu, 0.0065);
    d = smin(d, ll, 0.007);
    d = smin(d, pair((x, y, z) => RC(x, y, z, [0.0041, 0.0645, 0.1015], [0.0051, 0.0548, 0.1042], 0.0016, 0.0017), x, y, z, 0.003), 0.0028);
    d += 0.0008 * gauss((y - 0.0305) / 0.0035) * gauss(x / 0.016) * sstep(0.085, 0.097, z);   // under the lower lip
    d = smax(d, -E3(ax - 0.0252, y - 0.0459, z - 0.0905, 0.0014, 0.0016, 0.0026), 0.0016);    // corners
    const slit = E3(x, y - slitY(x), z - 0.105, 0.0248, 0.0011, 0.03);   // as thin as the mesh can carry
    const cav = E3(x, y - 0.045, z - 0.072, 0.022, 0.013, 0.03);
    d = Math.max(d, -Math.min(slit, cav));
  }
  // nasolabial fold: a soft crease from the side of the nose toward the corner of the mouth
  if (z > 0.07 && y > 0.035 && y < 0.08) {
    const t = clamp((0.069 - y) / 0.026), cx = 0.0185 + 0.0105 * t;
    d += 0.0007 * gauss((ax - cx) / 0.0028) * sstep(0.08, 0.095, z) * sstep(0.0, 0.2, t) * sstep(1.05, 0.7, t);
  }

  // eyes: the face is recessed round each eye, the lids are a mound over the eyeball, the opening
  // is cut through the mound and the eyeball sits in a hole behind it
  if (z > 0.035 && y > 0.085 && y < 0.14 && ax > 0.006 && ax < 0.06) {
    const ex = ax - EYE.x, ey = y - EYE.y, ez = z - EYE.z, xs = ex;
    d = smax(d, -E3(ex, ey - 0.0075, ez - 0.0075, 0.018, 0.0075, 0.011), 0.008);        // hollow under the brow
    d = smin(d, E3(ex, ey - 0.0004, ez + 0.0002, 0.0166, 0.0146, 0.0146), 0.0045);     // lids over the eyeball
    const r = Math.hypot(ex, ey, ez), sc = EYE.r / Math.max(r, 1e-6);
    const xp = xs * sc, yp = ey * sc;                                                   // on the eyeball
    const { hw, u, up, lo } = lidCurves(xp);
    const fu = Math.max(0, 1 - u * u) * sstep(0.0205, 0.0165, r);                      // only on the lids
    d += 0.0006 * gauss((yp - up - 0.004 - 0.001 * fu) / 0.0009) * fu * sstep(0.0, 0.006, ez);   // upper lid crease
    d += 0.0004 * gauss((yp - lo + 0.0046) / 0.0013) * fu * sstep(0.0, 0.006, ez);               // lower lid edge
    const open = Math.max(yp - up, lo - yp, Math.abs(xp) - hw) / sc;
    d = smax(d, -Math.max(open, -ez, r - 0.0185 - 0.0025 * sstep(0.0, -0.009, xs)), 0.0011);                             // rounded lid margins
    d = smin(d, E3(xs + 0.0145, ey + 0.0004, ez - 0.0042, 0.003, 0.0019, 0.003), 0.0012);      // caruncle: fills the inner corner beyond the eyeball
    d = Math.max(d, -(r - (EYE.r + 0.0003)));
  }

  // ears
  if (ax > 0.05 && y > 0.05 && y < 0.15 && z > -0.06 && z < 0.03) d = smin(d, earD(ax, y, z), 0.0045);
  return d;
}

// ---------- the hairline (head space): negative where hair grows ----------
const HL = [[0, 0.188], [0.32, 0.188], [0.56, 0.181], [0.74, 0.175], [0.92, 0.152], [1.1, 0.126], [1.27, 0.099], [1.42, 0.098], [1.62, 0.122], [2.1, 0.124], [2.5, 0.074], [Math.PI, 0.044]];
export function hairLineR(q) {
  const th = Math.abs(Math.atan2(q[0], q[2]));
  let i = 0; while (i < HL.length - 2 && th > HL[i + 1][0]) i++;
  const t = sstep(HL[i][0], HL[i + 1][0], th);
  let hl = HL[i][1] + (HL[i + 1][1] - HL[i][1]) * t;
  hl += 0.0014 * noise3(q[0] * 90, q[1] * 90, q[2] * 90);   // gently uneven; finer noise meshes as a ragged edge
  let R = hl - q[1];
  // the ear stays clear
  R = Math.max(R, 0.019 - Math.hypot((Math.abs(q[0]) - 0.075) * 0.8, (q[1] - 0.099) * 0.95, q[2] + 0.014));
  return R;
}

// ---------- eyebrows: centre line (x, y in head space, medial to lateral) and half height ----------
export const BROW = [[0.0115, 0.1255, 0.0042], [0.0215, 0.1292, 0.0039], [0.033, 0.1312, 0.0033], [0.0445, 0.1302, 0.0024], [0.0555, 0.1262, 0.0011]];
export function browAt(ax) {   // { y, h, t } at |x| = ax, t = 0 medial .. 1 lateral, or null outside
  if (ax < BROW[0][0] || ax > BROW[BROW.length - 1][0]) return null;
  let i = 0; while (ax > BROW[i + 1][0]) i++;
  const k = (ax - BROW[i][0]) / (BROW[i + 1][0] - BROW[i][0]), L = (a, b) => a + (b - a) * k;
  return { y: L(BROW[i][1], BROW[i + 1][1]), h: L(BROW[i][2], BROW[i + 1][2]), t: (ax - BROW[0][0]) / (BROW[BROW.length - 1][0] - BROW[0][0]) };
}

// ---------- skin colour masks of the face (head space q): see colorize() in body.js ----------
// returns [redness, lips, mouth inside, stubble, lid & brow shade, inner eye corner]
export function faceMasks(q) {
  const [x, y, z] = q, ax = Math.abs(x);
  const ex = ax - EYE.x, ey = y - EYE.y, ez = z - EYE.z, re = Math.hypot(ex, ey, ez);
  // redness: cheeks, nose tip and wings, ears, round the eyes
  const cheek = gauss((ax - 0.04) / 0.016) * gauss((y - 0.078) / 0.016) * sstep(0.05, 0.075, z);
  const nose = gauss(x / 0.012) * gauss((y - 0.074) / 0.011) * sstep(0.1, 0.116, z);
  const ear = sstep(0.07, 0.08, ax) * sstep(0.03, 0.0, z) * sstep(0.065, 0.08, y) * sstep(0.14, 0.125, y);
  const lidRed = sstep(0.019, 0.0145, re) * sstep(-0.006, 0.0, ez);
  const red = clamp(cheek * 0.12 + nose * 0.2 + ear * 0.2 + lidRed * 0.1);
  // lips: the vermilion between its borders (a cupid's bow on top) and the line where the lips meet
  let lip = 0;
  if (ax < 0.028 && z > 0.085) {
    const bow = 0.0533 + 0.0011 * gauss((ax - 0.0052) / 0.0035) - 0.0008 * gauss(ax / 0.0022);
    const yU = MOUTH_Y + (bow - MOUTH_Y) * Math.sqrt(Math.max(0, 1 - (ax / 0.0248) ** 2));
    const yL = MOUTH_Y - 0.0079 * Math.pow(Math.max(0, 1 - (ax / 0.0228) ** 2), 0.6);
    const inU = sstep(yU + 0.0006, yU - 0.0004, y) * sstep(MOUTH_Y - 0.003, MOUTH_Y - 0.001, y);
    const inL = sstep(yL - 0.0006, yL + 0.0004, y) * sstep(MOUTH_Y + 0.003, MOUTH_Y + 0.001, y);
    lip = Math.max(inU, inL) * sstep(0.088, 0.095, z);
  }
  let inMouth = sstep(0.099, 0.092, z) * sstep(0.024, 0.019, ax) * sstep(0.032, 0.037, y) * sstep(0.058, 0.054, y);
  // the walls cut by the line between the lips and the cavity behind it: wet and dark, not lip-red, as the jaw opens
  if (ax < 0.032 && y > 0.03 && y < 0.062 && z > 0.06) {
    const wall = Math.min(E3(x, y - slitY(x), z - 0.105, 0.0248, 0.0011, 0.03), E3(x, y - 0.045, z - 0.072, 0.022, 0.013, 0.03));
    inMouth = Math.max(inMouth, sstep(0.0007, 0.0001, wall));
  }
  // stubble: jaw, chin and upper lip; and short hair just under the hairline
  const jawZone = sstep(0.068, 0.052, y) * sstep(-0.03, 0.0, z) * sstep(-0.045, -0.015, y + 0.05 * sstep(0.02, 0.05, z));
  const upperLip = gauss(x / 0.023) * gauss((y - 0.058) / 0.0055) * sstep(0.085, 0.1, z);
  let stub = clamp(jawZone * 0.75 + upperLip * 0.7) * (1 - lip) * (1 - inMouth) * (0.85 + 0.15 * noise3(x * 1400, y * 1400, z * 1400));
  stub = Math.max(stub, sstep(0.004, -0.001, hairLineR(q)) * 0.45);   // a few short hairs just under the hairline, not a band
  // shade: the upper lid, a little under the eye, and the skin under the brow hairs
  let shade = sstep(0.0175, 0.0145, re) * sstep(0.0, 0.003, ey) * sstep(-0.004, 0.002, ez) * 0.3 + sstep(0.019, 0.0145, re) * sstep(0.0, -0.005, ey) * sstep(-0.004, 0.002, ez) * 0.15;
  if (re < 0.019 && ez > -0.004) {   // lash line: the dense roots darken the edge of both lids
    const sc = EYE.r / Math.max(re, 1e-6), lc = lidCurves(ex * sc), yp = ey * sc;
    const fu = Math.max(0, 1 - lc.u * lc.u);
    shade = Math.max(shade, (sstep(lc.up + 0.0016, lc.up + 0.0004, yp) * sstep(lc.up - 0.0004, lc.up, yp) * 0.75
      + sstep(lc.lo - 0.0012, lc.lo - 0.0003, yp) * sstep(lc.lo + 0.0004, lc.lo, yp) * 0.35) * Math.pow(fu, 0.3));
  }
  const b = browAt(ax);
  if (b) shade = Math.max(shade, sstep(b.h + 0.0012, b.h - 0.0006, Math.abs(y - b.y)) * sstep(0.06, 0.075, z) * 0.55);
  const corner = gauss((ex + 0.0142) / 0.0036) * gauss((ey + 0.0004) / 0.0024) * sstep(-0.002, 0.004, ez) * 0.55;
  return [red, lip, inMouth, stub, shade, corner];
}
