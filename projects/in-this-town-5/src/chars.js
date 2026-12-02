// Original blocky toy avatars for "In This Town". One rig, dressed per character.
// Joint names match the Ep. 2 rig (root, j.{pelvis,spine,chest,neck,head,lSh,lEl,lWr,rSh,rEl,rWr,lHip,lKn,lAn,rHip,rKn,rAn}).
// Characters face +z; +x rotation on a hip swings that leg back, on the spine leans forward.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const RIG = { upperArm: 0.27, lowerArm: 0.25, hipY: 0.82, thigh: 0.4, shin: 0.36 };
const GEO = new Map();
const rbG = (w, h, d, r, seg) => { const k = [w, h, d, r, seg].join(); if (!GEO.has(k)) GEO.set(k, new RoundedBoxGeometry(w, h, d, seg, r)); return GEO.get(k); };
const rb = (w, h, d, r, mat, seg = 3) => new THREE.Mesh(rbG(w, h, d, r, seg), mat);
export const plastic = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2, ...o });
export const glowMat = (color, k = 2.2) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.3 });
export const goldMat = () => new THREE.MeshStandardMaterial({ color: 0xffc83a, metalness: 1, roughness: 0.22, emissive: 0x5a3a00, emissiveIntensity: 0.35 });
export const silverMat = () => new THREE.MeshStandardMaterial({ color: 0xdfe6ee, metalness: 1, roughness: 0.2, emissive: 0x303840, emissiveIntensity: 0.3 });

// ---------------- printed face ----------------
const INK = '#1d1a22';
function drawFace(g, W, name, blink, look, o) {
  g.clearRect(0, 0, W, W);
  const white = '#ffffff', lx = look[0] * 12, ly = look[1] * 12;
  const eye = (cx, cy, open, lid = 0) => {
    const h = 76 * open, w = 54;
    if (open < 0.12) { g.strokeStyle = INK; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy + 8, 26, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); return; }
    g.fillStyle = white; g.beginPath(); g.ellipse(cx, cy, w / 2 + 9, h / 2 + 9, 0, 0, 7); g.fill();
    g.fillStyle = INK; g.beginPath(); g.ellipse(cx + lx, cy + ly, w / 2 - 3, Math.max(4, h / 2 - 3), 0, 0, 7); g.fill();
    g.fillStyle = white; g.beginPath(); g.ellipse(cx + lx - 9, cy + ly - h * 0.2, 9, 11 * open, 0, 0, 7); g.fill();
    if (lid > 0) { // heavy upper lid (unimpressed / determined)
      g.fillStyle = o.skinHex; g.fillRect(cx - 46, cy - h / 2 - 14, 92, (h + 18) * lid);
      g.strokeStyle = INK; g.lineWidth = 10; g.beginPath(); g.moveTo(cx - 40, cy - h / 2 - 12 + (h + 18) * lid); g.lineTo(cx + 40, cy - h / 2 - 12 + (h + 18) * lid); g.stroke();
    }
  };
  const brow = (cx, cy, ang, lift = 0, thick = 17) => {
    g.save(); g.translate(cx, cy - lift); g.rotate(ang);
    g.fillStyle = o.browHex || INK; g.beginPath(); g.roundRect(-34, -thick / 2, 68, thick, 8); g.fill(); g.restore();
  };
  const L = W * 0.32, R = W * 0.68, EY = W * 0.42, BY = W * 0.25;
  // [eye open, lid, browL angle, browR angle, brow lift]
  const E = {
    neutral: [1, 0, 0, 0, 0], happy: [0.85, 0, 0.1, -0.1, 8], grin: [0.75, 0, 0.12, -0.12, 10], shock: [1.3, 0, 0, 0, 30],
    worried: [1, 0, 0.35, -0.35, 14], smug: [0.7, 0.3, -0.1, 0.25, 4], determined: [0.9, 0.28, 0.32, -0.32, -6],
    unimpressed: [0.85, 0.5, 0, 0, -2], laugh: [0, 0, 0.15, -0.15, 14], proud: [0, 0, 0.1, -0.1, 10], awe: [1.25, 0, -0.05, 0.05, 26],
    wince: [0.06, 0, 0.32, -0.32, -4], think: [0.9, 0, -0.25, 0.15, 6],
  }[name] || [1, 0, 0, 0, 0];
  const open = E[0] * (1 - blink);
  if (name === 'laugh' || name === 'proud') {
    g.strokeStyle = INK; g.lineWidth = 13; g.lineCap = 'round';
    for (const cx of [L, R]) { g.beginPath(); g.arc(cx, EY + 14, 28, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
  } else { eye(L, EY, open, E[1]); eye(R, EY, open, E[1]); }
  brow(L, BY, E[2], E[4]); brow(R, BY, E[3], E[4]);
  const MY = W * 0.72, MX = W * 0.5;
  g.fillStyle = INK; g.strokeStyle = INK; g.lineCap = 'round'; g.lineWidth = 13;
  if (name === 'happy' || name === 'proud') { g.beginPath(); g.arc(MX, MY - 28, 46, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke(); }
  else if (name === 'grin' || name === 'laugh') {
    const big = name === 'laugh' ? 1.25 : 1;
    g.beginPath(); g.moveTo(MX - 66 * big, MY - 16); g.quadraticCurveTo(MX, MY + 78 * big, MX + 66 * big, MY - 16); g.closePath(); g.fill();
    g.fillStyle = white; g.fillRect(MX - 50 * big, MY - 14, 100 * big, 14);
    if (name === 'laugh') { g.fillStyle = '#e0566b'; g.beginPath(); g.ellipse(MX, MY + 30, 26, 14, 0, 0, 7); g.fill(); }
  } else if (name === 'shock' || name === 'awe') {
    g.beginPath(); g.ellipse(MX, MY + 6, 30, 42, 0, 0, 7); g.fill();
    g.fillStyle = '#e0566b'; g.beginPath(); g.ellipse(MX, MY + 30, 18, 12, 0, 0, 7); g.fill();
  } else if (name === 'worried') { g.beginPath(); g.arc(MX, MY + 34, 36, 1.2 * Math.PI, 1.8 * Math.PI); g.stroke(); }
  else if (name === 'smug') { g.beginPath(); g.moveTo(MX - 36, MY + 4); g.quadraticCurveTo(MX + 10, MY + 20, MX + 46, MY - 14); g.stroke(); }
  else if (name === 'determined') { g.beginPath(); g.moveTo(MX - 34, MY + 4); g.lineTo(MX + 34, MY + 4); g.stroke(); }
  else if (name === 'unimpressed') { g.beginPath(); g.moveTo(MX - 30, MY + 6); g.lineTo(MX + 30, MY + 6); g.stroke(); }
  else if (name === 'wince') { g.beginPath(); g.moveTo(MX - 50, MY); for (let i = 1; i <= 6; i++) g.lineTo(MX - 50 + i * 16.6, MY + (i % 2 ? -12 : 8)); g.stroke(); }
  else if (name === 'think') { g.beginPath(); g.moveTo(MX - 30, MY + 6); g.lineTo(MX + 30, MY - 2); g.stroke(); }
  else { g.beginPath(); g.moveTo(MX - 30, MY); g.quadraticCurveTo(MX, MY + 14, MX + 30, MY); g.stroke(); }
  if (o.mustache) { // big bushy ceremonial mustache
    g.fillStyle = o.browHex || INK; g.beginPath();
    g.moveTo(MX, MY - 44); g.bezierCurveTo(MX - 40, MY - 66, MX - 110, MY - 50, MX - 128, MY - 10);
    g.bezierCurveTo(MX - 90, MY - 26, MX - 40, MY - 14, MX, MY - 26);
    g.bezierCurveTo(MX + 40, MY - 14, MX + 90, MY - 26, MX + 128, MY - 10);
    g.bezierCurveTo(MX + 110, MY - 50, MX + 40, MY - 66, MX, MY - 44); g.fill();
  }
  if (name === 'happy' || name === 'grin' || name === 'laugh' || name === 'proud') {
    g.fillStyle = 'rgba(240,120,120,0.35)'; for (const cx of [W * 0.18, W * 0.82]) { g.beginPath(); g.ellipse(cx, W * 0.6, 34, 20, 0, 0, 7); g.fill(); }
  }
}

// ---------------- footwear ----------------
export const SLIPPER_ORANGE = 0xff7417;
export function makeSlipper() {
  const g = new THREE.Group();
  const m = plastic(SLIPPER_ORANGE, { roughness: 0.75, clearcoat: 0.15 });
  const sole = rb(0.25, 0.06, 0.44, 0.025, plastic(0xffe2c2, { roughness: 0.8, clearcoat: 0 }), 2); sole.position.set(0, -0.075, 0.06); g.add(sole);
  const bed = rb(0.24, 0.05, 0.42, 0.03, m); bed.position.set(0, -0.035, 0.06); g.add(bed);
  const top = rb(0.27, 0.12, 0.22, 0.055, m, 4); top.position.set(0, 0.02, 0.15); g.add(top);   // fluffy toe band
  const puff = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), plastic(0xffa55c, { roughness: 0.9, clearcoat: 0 })); puff.position.set(0, 0.075, 0.2); g.add(puff);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
function makeSneaker(color, glow, big = 1) {
  const g = new THREE.Group();
  const base = rb(0.25 * big, 0.15 * big, 0.42 * big, 0.06 * big, plastic(color)); base.position.set(0, -0.005, 0.07); g.add(base);
  const toe = rb(0.24 * big, 0.08 * big, 0.14 * big, 0.04 * big, plastic(0xffffff)); toe.position.set(0, -0.03, 0.07 + 0.16 * big); g.add(toe);
  const sole = rb(0.265 * big, 0.06 * big, 0.44 * big, 0.025 * big, glowMat(glow, 2.6), 2); sole.position.set(0, -0.085 * big, 0.07); g.add(sole);
  const swoosh = rb(0.255 * big, 0.035 * big, 0.2 * big, 0.015, glowMat(glow, 2.0), 2); swoosh.position.set(0, 0.02 * big, 0.04); swoosh.rotation.x = 0.25; g.add(swoosh);
  for (let i = 0; i < 3; i++) { const l = rb(0.16 * big, 0.02, 0.025, 0.008, plastic(0xffffff), 1); l.position.set(0, 0.075 * big, 0.12 + i * 0.05 * big); g.add(l); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------------- hair ----------------
function hairStyle(style, M, hairG) {
  const add = (m, p, r = [0, 0, 0]) => { m.position.set(...p); m.rotation.set(...r); hairG.add(m); return m; };
  if (style !== 'cap') {
    add(rb(0.43, 0.13, 0.39, 0.06, M.hair), [0, 0.06, 0.0]);
    add(rb(0.43, 0.25, 0.1, 0.05, M.hair), [0, -0.04, -0.14]);
    for (const s of [-1, 1]) add(rb(0.06, 0.13, 0.13, 0.025, M.hair), [s * 0.205, -0.05, 0.03]);
  }
  if (style === 'messy') {
    const T = [[-0.12, 0.13, 0.12, 0.5, 0.2], [0.02, 0.15, 0.16, 0.35, -0.3], [0.14, 0.12, 0.1, 0.6, -0.5], [-0.06, 0.14, -0.05, -0.3, 0.4], [0.1, 0.13, -0.1, -0.4, -0.2], [0.13, 0.03, 0.19, 0.9, -0.4], [-0.1, 0.03, 0.19, 1.0, 0.3]];
    for (const [x, y, z, rx, rz] of T) add(rb(0.12, 0.11, 0.12, 0.03, M.hair), [x, y, z], [rx, 0.3 * x, rz]);
  } else if (style === 'spiky') {
    const cone = new THREE.ConeGeometry(0.06, 0.2, 4);
    const S = [[-0.13, 0.1, 0.1, 0.5, 0.4], [0, 0.13, 0.13, 0.6, 0], [0.13, 0.1, 0.1, 0.5, -0.4], [-0.08, 0.15, -0.04, -0.2, 0.3], [0.08, 0.15, -0.04, -0.2, -0.3], [0, 0.15, -0.14, -0.7, 0]];
    for (const [x, y, z, rx, rz] of S) add(new THREE.Mesh(cone, M.hair), [x, y + 0.06, z], [rx, 0, rz]);
  } else if (style === 'bun') {
    add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), M.hair), [0, 0.15, -0.12]);
  } else if (style === 'afro') {
    add(rb(0.52, 0.3, 0.48, 0.14, M.hair, 5), [0, 0.1, -0.02]);
  } else if (style === 'side') {
    add(rb(0.26, 0.08, 0.12, 0.035, M.hair), [0.08, 0.04, 0.17], [0, 0, -0.25]);
  } else if (style === 'cap') {
    const cm = plastic(M.capColor ?? 0xe0413c);
    add(rb(0.45, 0.15, 0.41, 0.07, cm), [0, 0.06, 0]);
    add(rb(0.4, 0.03, 0.2, 0.012, cm), [0, 0.0, 0.26], [-0.1, 0, 0]);
    for (const s of [-1, 1]) add(rb(0.06, 0.12, 0.12, 0.025, M.hair), [s * 0.205, -0.07, 0.0]);
  } else if (style === 'tail') {
    add(rb(0.12, 0.3, 0.12, 0.05, M.hair), [0, -0.12, -0.24], [0.4, 0, 0]);
  }
}

// ---------------- the character ----------------
export function makeChar(o = {}) {
  o = { shirt: 0x2bb3a0, pants: 0x2c3e66, skin: 0xf4c9a0, hair: 0x4a2c1d, hairStyle: 'side', shoe: 'sneaker', shoeColor: 0xffffff, glow: 0x55ffee,
    shorts: false, hood: false, stripe: null, glasses: false, mustache: false, chain: false, suit: false, scale: 1, bigShoe: 1.2, rockets: false, ...o };
  const M = { skin: plastic(o.skin), shirt: plastic(o.shirt, { roughness: 0.55, clearcoat: 0.3 }), pants: plastic(o.pants, { roughness: 0.55, clearcoat: 0.3 }), hair: plastic(o.hair, { roughness: 0.5 }), capColor: o.capColor };
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body); body.scale.setScalar(o.scale);
  const pelvis = new THREE.Group(); pelvis.position.y = RIG.hipY; body.add(pelvis);
  const spine = new THREE.Group(); pelvis.add(spine);
  const chest = new THREE.Group(); chest.position.y = 0.2; spine.add(chest);
  const j = { root, body, pelvis, spine, chest };
  const add = (p, m, pos, rot) => { m.position.set(...pos); if (rot) m.rotation.set(...rot); p.add(m); return m; };

  add(spine, rb(0.46, 0.2, 0.26, 0.06, M.pants), [0, 0.05, 0]);
  add(spine, rb(0.47, 0.16, 0.27, 0.06, M.shirt), [0, 0.16, 0]);
  add(chest, rb(0.5, 0.42, 0.28, 0.08, M.shirt), [0, 0.17, 0]);
  if (o.stripe != null) { const sm = plastic(o.stripe); add(chest, rb(0.505, 0.05, 0.285, 0.02, sm, 2), [0, 0.24, 0]); }
  if (o.hood) {
    add(chest, rb(0.4, 0.14, 0.14, 0.06, M.shirt), [0, 0.36, -0.14]);                    // hood bunched at the back
    add(chest, rb(0.3, 0.1, 0.02, 0.02, plastic(new THREE.Color(o.shirt).multiplyScalar(0.8).getHex())), [0, 0.04, 0.145]); // pouch pocket
    for (const s of [-1, 1]) add(chest, new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6), plastic(0xffffff)), [s * 0.05, 0.27, 0.145]);
  }
  if (o.suit) {
    add(chest, new THREE.Mesh(new THREE.CylinderGeometry(0.0, 0.11, 0.2, 3), plastic(0xffffff)), [0, 0.3, 0.13], [0, 0, Math.PI]);
    add(chest, rb(0.06, 0.2, 0.02, 0.01, plastic(0x7a1620)), [0, 0.2, 0.145]);
    for (const s of [-1, 1]) add(chest, rb(0.04, 0.04, 0.02, 0.015, goldMat()), [s * 0.12, 0.06, 0.145]);
  }
  if (o.chain) {
    const gm = goldMat();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.024, 8, 36, Math.PI * 1.2), gm);
    ring.rotation.set(-1.25, 0, Math.PI * 0.9 + 0.1); ring.position.set(0, 0.3, 0.06); chest.add(ring);
    for (let i = 0; i < 11; i++) { const a = Math.PI * (0.15 + i * 0.07); const lk = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.012, 6, 12), gm); lk.position.set(Math.cos(a) * 0.19, 0.38 - Math.sin(a) * 0.25, 0.15); lk.rotation.y = 0.3 * i; chest.add(lk); }
    const med = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.025, 28), gm); med.rotation.x = Math.PI / 2; med.position.set(0, 0.1, 0.16); chest.add(med);
  }
  // neck + head (head a touch oversized for the toy look)
  const neck = new THREE.Group(); neck.position.y = 0.39; chest.add(neck);
  add(neck, new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.08, 16), M.skin), [0, 0.02, 0]);
  const head = new THREE.Group(); head.position.y = 0.06; head.scale.setScalar(1.08); neck.add(head);
  add(head, rb(0.4, 0.38, 0.36, 0.11, M.skin, 5), [0, 0.19, 0]);
  for (const s of [-1, 1]) add(head, rb(0.05, 0.09, 0.06, 0.02, M.skin), [s * 0.21, 0.2, 0]);
  const hairG = new THREE.Group(); hairG.position.set(0, 0.3, -0.02); head.add(hairG); hairStyle(o.hairStyle, M, hairG);
  if (o.glasses) {
    const gm = new THREE.MeshStandardMaterial({ color: 0xb08a3a, metalness: 0.8, roughness: 0.3 });
    for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.011, 8, 28), gm); r.position.set(s * 0.065, 0.205, 0.19); head.add(r); }
    add(head, rb(0.04, 0.012, 0.012, 0.004, gm, 1), [0, 0.215, 0.19]);
  }
  if (o.shades) { // dark sunglasses (bodyguard)
    const sm = new THREE.MeshStandardMaterial({ color: 0x101014, metalness: 0.6, roughness: 0.15 });
    for (const s2 of [-1, 1]) add(head, rb(0.14, 0.085, 0.03, 0.025, sm, 2), [s2 * 0.08, 0.215, 0.195]);
    add(head, rb(0.36, 0.02, 0.02, 0.008, sm, 1), [0, 0.245, 0.195]);
  }
  const FW = 512, fc = document.createElement('canvas'); fc.width = fc.height = FW; const fg = fc.getContext('2d');
  const ftex = new THREE.CanvasTexture(fc); ftex.colorSpace = THREE.SRGBColorSpace; ftex.anisotropy = 8;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshPhysicalMaterial({ map: ftex, transparent: true, roughness: 0.4, clearcoat: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }));
  face.position.set(0, 0.18, 0.181); head.add(face);
  Object.assign(j, { neck, head, hair: hairG });
  const faceOpt = { skinHex: '#' + new THREE.Color(o.skin).getHexString(), browHex: o.browHex, mustache: o.mustache };

  // arms
  for (const s of [1, -1]) {
    const k = s > 0 ? 'l' : 'r';
    const sh = new THREE.Group(); sh.position.set(s * 0.32, 0.32, 0); chest.add(sh);
    sh.add(new THREE.Mesh(new THREE.SphereGeometry(0.085, 18, 12), M.shirt));
    add(sh, rb(0.15, RIG.upperArm, 0.15, 0.05, M.shirt), [0, -RIG.upperArm / 2, 0]);
    const el = new THREE.Group(); el.position.y = -RIG.upperArm; sh.add(el);
    el.add(new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 10), o.suit || o.hood ? M.shirt : M.skin));
    add(el, rb(0.13, RIG.lowerArm, 0.13, 0.045, o.suit || o.hood ? M.shirt : M.skin), [0, -RIG.lowerArm / 2, 0]);
    const wr = new THREE.Group(); wr.position.y = -RIG.lowerArm; el.add(wr);
    add(wr, rb(0.13, 0.12, 0.11, 0.05, M.skin), [0, -0.05, 0]);
    add(wr, rb(0.045, 0.07, 0.05, 0.02, M.skin), [s * -0.07, -0.03, 0.03], [0, 0, s * 0.4]);
    Object.assign(j, { [k + 'Sh']: sh, [k + 'El']: el, [k + 'Wr']: wr });
    // legs
    const hip = new THREE.Group(); hip.position.set(s * 0.12, -0.02, 0); pelvis.add(hip);
    add(hip, rb(0.19, o.shorts ? 0.26 : RIG.thigh, 0.2, 0.06, M.pants), [0, o.shorts ? -0.13 : -0.2, 0]);
    if (o.shorts) add(hip, rb(0.15, 0.16, 0.16, 0.05, M.skin), [0, -0.31, 0]);
    const kn = new THREE.Group(); kn.position.y = -RIG.thigh; hip.add(kn);
    add(kn, rb(0.17, RIG.shin, 0.18, 0.055, o.shorts ? M.skin : M.pants), [0, -RIG.shin / 2, 0]);
    const an = new THREE.Group(); an.position.y = -RIG.shin; kn.add(an);
    const sock = rb(0.17, 0.08, 0.26, 0.035, plastic(0xf3f3f3, { roughness: 0.9, clearcoat: 0 })); sock.position.set(0, -0.05, 0.05); an.add(sock);
    let shoe;
    if (o.shoe === 'slipper') { shoe = makeSlipper(); shoe.position.set(0, -0.02, 0); }
    else { shoe = makeSneaker(o.shoeColor, o.glow, o.bigShoe); shoe.position.set(0, 0.0, 0); }
    an.add(shoe);
    if (o.rockets) { // little rocket nozzles under the heel, firing straight down
      const r = new THREE.Group(); r.position.set(0, -0.12 * o.bigShoe, 0.02 * o.bigShoe); shoe.add(r);
      add(r, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.1, 14), new THREE.MeshStandardMaterial({ color: 0x9aa4b0, metalness: 0.9, roughness: 0.3 })), [0, 0, 0]);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.34, 14), new THREE.MeshBasicMaterial({ color: 0xff7a14, transparent: true, opacity: 0.95, toneMapped: false }));
      fl.rotation.x = Math.PI; fl.position.set(0, -0.21, 0); r.add(fl);
      const core = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.18, 10), new THREE.MeshBasicMaterial({ color: 0xfff3b0, toneMapped: false })); core.rotation.x = Math.PI; core.position.set(0, -0.13, 0); r.add(core);
      fl.geometry.translate(0, 0, 0);
      j[k + 'Flame'] = [fl, core];
    }
    Object.assign(j, { [k + 'Hip']: hip, [k + 'Kn']: kn, [k + 'An']: an, [k + 'Shoe']: shoe });
  }
  root.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  face.castShadow = false;
  // stand on the soles: lift the body by how far the footwear reaches below the ankle
  const ankleY = RIG.hipY - 0.02 - RIG.thigh - RIG.shin;
  const LIFT = (o.shoe === 'slipper' ? 0.125 : 0.115 * o.bigShoe + 0.005) - ankleY;

  let state = '';
  const c = {
    root, j, M, o,
    setPose(p = {}) {
      for (const k of ['pelvis', 'spine', 'chest', 'neck', 'head', 'lSh', 'lEl', 'lWr', 'rSh', 'rEl', 'rWr', 'lHip', 'lKn', 'lAn', 'rHip', 'rKn', 'rAn']) {
        const v = p[k] || [0, 0, 0]; j[k].rotation.set(v[0], v[1], v[2], 'YXZ');
      }
      pelvis.position.y = RIG.hipY + (p.drop || 0);
      const hr = p.hair || [0, 0, 0]; hairG.rotation.set(hr[0], hr[1], hr[2]);
      const br = p.breath || 0; chest.scale.set(1 + br * 0.015, 1 + br * 0.01, 1 + br * 0.03);
      const sq = p.squash || 0; body.scale.set(o.scale * (1 - sq * 0.5), o.scale * (1 + sq), o.scale * (1 - sq * 0.5));
      body.position.y = LIFT * o.scale;
    },
    setFace(name = 'neutral', { blink = 0, look = [0, 0] } = {}) {
      const key = `${name}|${blink.toFixed(2)}|${look[0].toFixed(2)},${look[1].toFixed(2)}`;
      if (key === state) return; state = key; drawFace(fg, FW, name, blink, look, faceOpt); ftex.needsUpdate = true;
    },
    setRockets(v) { for (const k of ['l', 'r']) for (const f of j[k + 'Flame'] || []) { f.visible = v > 0.02; f.scale.set(0.6 + 0.4 * v, Math.max(0.01, v), 0.6 + 0.4 * v); } },
  };
  c.setPose({}); c.setFace('neutral'); if (o.rockets) c.setRockets(0);
  return c;
}

// ---------------- cast ----------------
export const CAST = {
  hero: { shirt: 0x17b3a6, pants: 0x3a3d45, hair: 0x241a16, hairStyle: 'messy', shoe: 'slipper', shorts: true, hood: true },
  kevin: { shirt: 0x7b3fe0, pants: 0x6a32c8, hair: 0xf3d257, browHex: '#b98f1c', hairStyle: 'spiky', shoe: 'sneaker', shoeColor: 0x1b1b2a, glow: 0x39ff8f, bigShoe: 1.5, stripe: 0xffffff, rockets: true },
  grandma: { shirt: 0xf08bb6, pants: 0x8a6ccf, hair: 0xc9ccd3, browHex: '#8d8f96', hairStyle: 'bun', shoe: 'sneaker', shoeColor: 0xff7ad9, glow: 0x41f2ff, bigShoe: 1.6, glasses: true, scale: 0.8 },
  mayor: { shirt: 0xc8202b, pants: 0xb51c26, hair: 0x5b5d63, browHex: '#3d3f44', hairStyle: 'side', shoe: 'sneaker', shoeColor: 0x2a1a12, glow: 0xffc83a, bigShoe: 1.0, mustache: true, chain: true, suit: true, skin: 0xeab48c },
  bodyguard: { shirt: 0x15161c, pants: 0x15161c, hair: 0x111111, hairStyle: 'side', shoe: 'sneaker', shoeColor: 0x111111, glow: 0x333333, bigShoe: 1.0, suit: true, shades: true, scale: 1.22, skin: 0xc68b5e },
  judge: { shirt: 0x2e4a7a, pants: 0x3a3d45, hair: 0xd8d8d8, browHex: '#9a9a9a', hairStyle: 'side', shoe: 'sneaker', shoeColor: 0x2a1a12, glow: 0x553322, bigShoe: 1.0, suit: true, glasses: true, skin: 0xf1c27d },
  crowd: [
    { shirt: 0xffd23f, pants: 0x2c5fd6, hair: 0x2d1b10, hairStyle: 'afro', skin: 0x8d5a3b, shoeColor: 0xff3b6b, glow: 0xff3b6b, bigShoe: 1.5 },
    { shirt: 0x3fa9ff, pants: 0x1f2a44, hair: 0xd8602c, hairStyle: 'tail', shoeColor: 0xfff36b, glow: 0x9bff3b, bigShoe: 1.5 },
    { shirt: 0x5ad25a, pants: 0x30343c, hair: 0x111111, hairStyle: 'cap', capColor: 0x2c6be0, skin: 0xc68b5e, shoeColor: 0xff8a1f, glow: 0x3bd5ff, bigShoe: 1.55 },
    { shirt: 0xff6b9a, pants: 0x3b2c5e, hair: 0x6b3a1e, hairStyle: 'bun', shoeColor: 0x9a5cff, glow: 0xff52f0, bigShoe: 1.5 },
    { shirt: 0xffffff, pants: 0xd63a3a, hair: 0x1a1a1a, hairStyle: 'spiky', skin: 0xe0ac7e, shoeColor: 0x33e0c4, glow: 0x33e0c4, bigShoe: 1.55 },
    { shirt: 0xff9f1c, pants: 0x2e6b4a, hair: 0x9b9b9b, hairStyle: 'side', skin: 0xf1c27d, shoeColor: 0xe8e8ff, glow: 0xffe33b, bigShoe: 1.5 },
  ],
};
export const makeCast = (name, extra = {}) => makeChar({ ...CAST[name], ...extra });
export const makeCrowd = (i, extra = {}) => makeChar({ ...CAST.crowd[i % 6], ...extra });
