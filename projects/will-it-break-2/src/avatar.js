// "Dash": an original blocky toy-avatar for Will It Break? Ep. 2+.
// Rounded-block body, glossy plastic, a printed face that swaps expressions.
// Same interface as human.js (root, j.{pelvis,spine,chest,neck,head,lSh,lEl,lWr,rSh,rEl,rWr,lHip,lKn,lAn,rHip,rKn,rAn},
// setPose, setMouth) plus setFace(name, {blink, look:[x,y]}), so ikArm and the pose helpers carry over.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const DASH = {
  upperArm: 0.27, lowerArm: 0.25,      // ikArm bone lengths
  hipY: 0.82,
};
const rb = (w, h, d, r, mat, seg = 4) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, r), mat);
const plastic = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.18, ...o });

// ---------------- printed face ----------------
// expressions: neutral, happy, grin, shock, wince, worried, smug, think
function drawFace(g, W, name, blink, look) {
  g.clearRect(0, 0, W, W);
  const ink = '#1d1a22', white = '#ffffff';
  const lx = look[0] * 10, ly = look[1] * 10;
  const eye = (cx, cy, open, squint = 0) => {
    const h = 74 * open, w = 52;
    if (open < 0.12) { // closed: a soft arc
      g.strokeStyle = ink; g.lineWidth = 11; g.lineCap = 'round';
      g.beginPath(); g.arc(cx, cy + 6, 26, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); return;
    }
    g.fillStyle = white; g.beginPath(); g.ellipse(cx, cy, w / 2 + 9, h / 2 + 9, 0, 0, 7); g.fill();
    g.fillStyle = ink; g.beginPath(); g.ellipse(cx + lx, cy + ly, w / 2 - 2, Math.max(4, h / 2 - 2), 0, 0, 7); g.fill();
    g.fillStyle = white; g.beginPath(); g.ellipse(cx + lx - 9, cy + ly - h * 0.2, 9, 11 * open, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(cx + lx + 9, cy + ly + h * 0.18, 4.5, 0, 7); g.fill();
    if (squint > 0) { g.fillStyle = '#f4c9a0'; g.fillRect(cx - 40, cy + h / 2 - squint * h * 0.6, 80, squint * h); }
  };
  const brow = (cx, cy, ang, lift = 0) => {
    g.save(); g.translate(cx, cy - lift); g.rotate(ang);
    g.fillStyle = ink; g.beginPath(); g.roundRect(-32, -8, 64, 16, 8); g.fill(); g.restore();
  };
  const L = W * 0.33, R = W * 0.67, EY = W * 0.42, BY = W * 0.27;
  const E = { neutral: [1, 0, 0, 0], happy: [0.9, 0, -0.12, 6], grin: [0.75, 0.25, -0.15, 8], shock: [1.25, 0, 0.0, 26],
    wince: [0.08, 0, 0.35, -6], worried: [1.0, 0, -0.35, 14], smug: [0.55, 0.3, 0.12, 0], think: [0.9, 0, 0.2, 4] }[name] || [1, 0, 0, 0];
  const open = E[0] * (1 - blink);
  eye(L, EY, open, E[1]); eye(R, EY, name === 'smug' ? open * 0.8 : open, E[1]);
  const tilt = E[2];
  brow(L, BY, name === 'worried' ? 0.35 : name === 'wince' ? 0.3 : -tilt * 0.6 + (name === 'think' ? -0.25 : 0), E[3]);
  brow(R, BY, name === 'worried' ? -0.35 : name === 'wince' ? -0.3 : tilt * 0.6, E[3] + (name === 'smug' ? 10 : 0));
  // mouth
  const MY = W * 0.7, MX = W * 0.5;
  g.fillStyle = ink; g.strokeStyle = ink; g.lineCap = 'round'; g.lineWidth = 12;
  if (name === 'happy') { g.beginPath(); g.arc(MX, MY - 26, 46, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke(); }
  else if (name === 'grin') {
    g.beginPath(); g.moveTo(MX - 66, MY - 14); g.quadraticCurveTo(MX, MY + 70, MX + 66, MY - 14); g.closePath(); g.fill();
    g.fillStyle = white; g.fillRect(MX - 50, MY - 12, 100, 14);
  } else if (name === 'shock') {
    g.beginPath(); g.ellipse(MX, MY + 6, 30, 42, 0, 0, 7); g.fill();
    g.fillStyle = '#e0566b'; g.beginPath(); g.ellipse(MX, MY + 30, 18, 12, 0, 0, 7); g.fill();
  } else if (name === 'wince') {
    g.beginPath(); g.moveTo(MX - 50, MY); for (let i = 1; i <= 6; i++) g.lineTo(MX - 50 + i * 16.6, MY + (i % 2 ? -12 : 8)); g.stroke();
  } else if (name === 'worried') { g.beginPath(); g.arc(MX, MY + 34, 36, 1.2 * Math.PI, 1.8 * Math.PI); g.stroke(); }
  else if (name === 'smug') { g.beginPath(); g.moveTo(MX - 36, MY + 4); g.quadraticCurveTo(MX + 10, MY + 20, MX + 46, MY - 14); g.stroke(); }
  else if (name === 'think') { g.beginPath(); g.moveTo(MX - 30, MY + 6); g.lineTo(MX + 30, MY - 2); g.stroke(); }
  else { g.beginPath(); g.moveTo(MX - 30, MY); g.quadraticCurveTo(MX, MY + 14, MX + 30, MY); g.stroke(); }
  // cheeks
  if (name === 'happy' || name === 'grin') { g.fillStyle = 'rgba(240,120,120,0.35)'; for (const cx of [W * 0.2, W * 0.8]) { g.beginPath(); g.ellipse(cx, W * 0.6, 34, 20, 0, 0, 7); g.fill(); } }
}

export function makeDash({ shirt = 0x2bb3a0, pants = 0x2c3e66, skin = 0xf4c9a0, hair = 0x4a2c1d, shoes = 0xf2f2f2, accent = 0xffc23d } = {}) {
  const M = {
    skin: plastic(skin), shirt: plastic(shirt), pants: plastic(pants, { roughness: 0.5, clearcoat: 0.3 }),
    hair: plastic(hair, { roughness: 0.45 }), shoe: plastic(shoes), sole: plastic(0x30343b, { roughness: 0.7 }), accent: plastic(accent),
  };
  const root = new THREE.Group();
  const pelvis = new THREE.Group(); pelvis.position.y = DASH.hipY; root.add(pelvis);
  const spine = new THREE.Group(); pelvis.add(spine);
  const chest = new THREE.Group(); chest.position.y = 0.2; spine.add(chest);
  const j = { root, pelvis, spine, chest };

  // torso: hips block (pants) + chest block (shirt) with a printed stripe
  const hips = rb(0.46, 0.2, 0.26, 0.06, M.pants); hips.position.y = 0.05; spine.add(hips);
  const belly = rb(0.47, 0.16, 0.27, 0.06, M.shirt); belly.position.y = 0.16; spine.add(belly);
  const torso = rb(0.5, 0.42, 0.28, 0.08, M.shirt); torso.position.y = 0.17; chest.add(torso);
  const stripe = rb(0.505, 0.06, 0.285, 0.02, M.accent, 2); stripe.position.y = 0.22; chest.add(stripe);

  // neck + head
  const neck = new THREE.Group(); neck.position.y = 0.39; chest.add(neck);
  const nk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.08, 20), M.skin); nk.position.y = 0.02; neck.add(nk);
  const head = new THREE.Group(); head.position.y = 0.06; neck.add(head);
  const skull = rb(0.4, 0.38, 0.36, 0.11, M.skin, 6); skull.position.y = 0.19; head.add(skull);
  // hair: a chunky block cap with a swept fringe
  // hair lives in its own group pivoting at the crown, so it can bounce with follow-through
  const hairG = new THREE.Group(); hairG.position.set(0, 0.3, -0.02); head.add(hairG);
  const cap = rb(0.42, 0.13, 0.38, 0.06, M.hair); cap.position.set(0, 0.06, 0.01); hairG.add(cap);
  const back = rb(0.42, 0.24, 0.1, 0.05, M.hair); back.position.set(0, -0.03, -0.13); hairG.add(back);
  const fringe = rb(0.24, 0.08, 0.1, 0.035, M.hair); fringe.position.set(0.08, 0.02, 0.17); fringe.rotation.z = -0.25; hairG.add(fringe);
  for (const s of [-1, 1]) { const sb = rb(0.06, 0.12, 0.12, 0.025, M.hair); sb.position.set(s * 0.2, -0.05, 0.04); hairG.add(sb); }
  // ears
  for (const s of [-1, 1]) { const e = rb(0.05, 0.09, 0.06, 0.02, M.skin); e.position.set(s * 0.21, 0.2, 0); head.add(e); }
  // face decal
  const FW = 512;
  const fc = document.createElement('canvas'); fc.width = fc.height = FW; const fg = fc.getContext('2d');
  const ftex = new THREE.CanvasTexture(fc); ftex.colorSpace = THREE.SRGBColorSpace; ftex.anisotropy = 8;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.33), new THREE.MeshPhysicalMaterial({ map: ftex, transparent: true, roughness: 0.4, clearcoat: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
  face.position.set(0, 0.18, 0.181); head.add(face);
  j.neck = neck; j.head = head; j.hair = hairG;

  // arms: shoulder ball, upper block, elbow, forearm block, mitt hand
  for (const s of [1, -1]) {
    const k = s > 0 ? 'l' : 'r';
    const sh = new THREE.Group(); sh.position.set(s * 0.32, 0.32, 0); chest.add(sh);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 16), M.shirt); sh.add(ball);
    const ua = rb(0.15, DASH.upperArm, 0.15, 0.05, M.shirt); ua.position.y = -DASH.upperArm / 2; sh.add(ua);
    const el = new THREE.Group(); el.position.y = -DASH.upperArm; sh.add(el);
    el.add(new THREE.Mesh(new THREE.SphereGeometry(0.068, 20, 14), M.skin));
    const fa = rb(0.13, DASH.lowerArm, 0.13, 0.045, M.skin); fa.position.y = -DASH.lowerArm / 2; el.add(fa);
    const wr = new THREE.Group(); wr.position.y = -DASH.lowerArm; el.add(wr);
    const hand = rb(0.13, 0.12, 0.11, 0.05, M.skin); hand.position.y = -0.05; wr.add(hand);
    const thumb = rb(0.045, 0.07, 0.05, 0.02, M.skin); thumb.position.set(s * -0.07, -0.03, 0.03); thumb.rotation.z = s * 0.4; wr.add(thumb);
    j[k + 'Sh'] = sh; j[k + 'El'] = el; j[k + 'Wr'] = wr;
    // legs
    const hip = new THREE.Group(); hip.position.set(s * 0.12, -0.02, 0); pelvis.add(hip);
    const th = rb(0.19, 0.4, 0.2, 0.06, M.pants); th.position.y = -0.2; hip.add(th);
    const kn = new THREE.Group(); kn.position.y = -0.4; hip.add(kn);
    const sn = rb(0.17, 0.36, 0.18, 0.055, M.pants); sn.position.y = -0.18; kn.add(sn);
    const an = new THREE.Group(); an.position.y = -0.36; kn.add(an);
    const shoe = rb(0.2, 0.1, 0.3, 0.045, M.shoe); shoe.position.set(0, -0.02, 0.045); an.add(shoe);
    const sole = rb(0.205, 0.035, 0.305, 0.015, M.sole, 2); sole.position.set(0, -0.065, 0.045); an.add(sole);
    j[k + 'Hip'] = hip; j[k + 'Kn'] = kn; j[k + 'An'] = an;
  }
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  face.castShadow = false;

  let state = '';
  const dash = {
    root, j, M,
    setPose(p = {}) {
      for (const k of ['pelvis', 'spine', 'chest', 'neck', 'head', 'lSh', 'lEl', 'lWr', 'rSh', 'rEl', 'rWr', 'lHip', 'lKn', 'lAn', 'rHip', 'rKn', 'rAn']) {
        const v = p[k] || [0, 0, 0];
        j[k].rotation.set(v[0], v[1], v[2], 'YXZ');
      }
      pelvis.position.y = DASH.hipY + (p.drop || 0);
      const hr = p.hair || [0, 0, 0]; hairG.rotation.set(hr[0], hr[1], hr[2]);
      const br = p.breath || 0; chest.scale.set(1 + br * 0.015, 1 + br * 0.01, 1 + br * 0.03);
      // squash & stretch on the whole body (scale y, compensate xz)
      const sq = p.squash || 0;
      root.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5);
    },
    setFace(name = 'neutral', { blink = 0, look = [0, 0] } = {}) {
      const key = `${name}|${blink.toFixed(2)}|${look[0].toFixed(2)},${look[1].toFixed(2)}`;
      if (key === state) return; state = key;
      drawFace(fg, FW, name, blink, look); ftex.needsUpdate = true;
    },
    setMouth(v) { dash.setFace(v > 0.5 ? 'shock' : 'neutral'); },
  };
  dash.setPose({}); dash.setFace('neutral');
  return dash;
}

// ---------------- motion helpers (work on any rig with the shared joint names) ----------------
// a walk cycle: phase in cycles, k = 0..1 amount. Returns the vertical bob for the pelvis.
export function walkPose(phase, k = 1, { stride = 0.55, armSwing = 0.55 } = {}) {
  const a = phase * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
  const knee = (x) => Math.max(0, Math.sin(x)) * 0.9;
  return {
    lHip: [-s * stride * k, 0, 0.03], rHip: [s * stride * k, 0, -0.03],
    lKn: [knee(a + Math.PI) * k, 0, 0], rKn: [knee(a) * k, 0, 0],
    lAn: [s * 0.25 * k, 0, 0], rAn: [-s * 0.25 * k, 0, 0],
    lSh: [s * armSwing * k, 0, 0.12], rSh: [-s * armSwing * k, 0, -0.12],
    lEl: [-0.35 - 0.2 * Math.max(0, s) * k, 0, 0], rEl: [-0.35 - 0.2 * Math.max(0, -s) * k, 0, 0],
    spine: [0.04 * k, c * 0.06 * k, 0], chest: [0, -c * 0.1 * k, s * 0.03 * k], head: [0, c * 0.06 * k, 0],
    drop: -Math.abs(c) * 0.035 * k,
  };
}
// a damped spring settle: value overshoots then settles to 0 after a stop at t=0
export const settle = (t, amp = 1, freq = 9, damp = 6) => t <= 0 ? 0 : amp * Math.exp(-t * damp) * Math.sin(t * freq);
