// The three locations and their props. Toy-block look: rounded boxes, saturated colours, soft shadows.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { plastic, glowMat, goldMat, silverMat, makeSlipper, makeCrowd } from './chars.js';

const rb = (w, h, d, r, mat, seg = 2) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, r), mat);
const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
const at = (m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; return m; };
const shadowAll = (g, cast = true) => { g.traverse(o => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = true; } }); return g; };
function canvasTex(w, h, draw, rep = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 8; return t;
}
let seed = 1; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function setSky(scene, top, mid, horizon) {
  const u = scene.userData.sky.material.uniforms; u.top.value.set(top); u.mid.value.set(mid); u.horizon.value.set(horizon); u.floorC.value.set(horizon);
}
// light presets for the practice montage and the rest
export const LIGHT = {
  day: { sun: [-4, 7, 5], i: 2.4, col: 0xfff3e6, hemi: 0.8, sky: [0x2b78d6, 0x5b9fea, 0x9fd0f6] },
  morning: { sun: [-7, 2.6, 3], i: 2.2, col: 0xffc7a0, hemi: 0.55, sky: [0x6e8fd0, 0xe7b6c5, 0xffd9b0] },
  noon: { sun: [-1, 9, 2], i: 2.9, col: 0xffffff, hemi: 0.9, sky: [0x1e6fd6, 0x4f9cf0, 0xb7defa] },
  sunset: { sun: [7, 1.8, 2.5], i: 2.4, col: 0xff9a52, hemi: 0.45, sky: [0x3b3a8a, 0xd8648a, 0xffb35c] },
};
export function applyLight(scene, name) {
  const L = LIGHT[name], key = scene.userData.key;
  key.position.set(...L.sun); key.intensity = L.i; key.color.set(L.col);
  scene.traverse(o => { if (o.isHemisphereLight) o.intensity = L.hemi; });
  setSky(scene, ...L.sky);
}

// ---------------- props ----------------
export function brick() { return shadowAll(rb(0.32, 0.13, 0.16, 0.02, plastic(0xc4553a, { roughness: 0.85, clearcoat: 0 }))); }
export function brickStack(rows = 3) {
  const g = new THREE.Group();
  for (let r = 0; r < rows; r++) for (let k = 0; k < 2 - (r % 2 ? 0 : 0); k++) g.add(at(brick(), (k - 0.5) * 0.34 + (r % 2) * 0.08, 0.065 + r * 0.135, 0));
  return g;
}
export function picketFence(len = 8, h = 1.1, col = 0xf4ead8) {
  const g = new THREE.Group(), m = plastic(col, { roughness: 0.8, clearcoat: 0 });
  for (let x = -len / 2; x <= len / 2; x += 0.24) g.add(at(rb(0.16, h, 0.05, 0.02, m), x, h / 2, 0));
  for (const y of [0.3, h - 0.25]) g.add(at(box(len, 0.08, 0.04, m), 0, y, -0.05));
  return shadowAll(g);
}
export function blockTree(s = 1, col = 0x4cae4c) {
  const g = new THREE.Group();
  g.add(at(rb(0.3 * s, 1.4 * s, 0.3 * s, 0.05, plastic(0x7a5232, { clearcoat: 0 })), 0, 0.7 * s, 0));
  const lm = plastic(col, { roughness: 0.7, clearcoat: 0.1 });
  for (const [x, y, z, w] of [[0, 1.8, 0, 1.3], [0.35, 1.5, 0.2, 0.8], [-0.35, 1.55, -0.15, 0.85], [0, 2.4, 0, 0.8]]) g.add(at(rb(w * s, w * s * 0.85, w * s, 0.12, lm, 3), x * s, y * s, z * s));
  return shadowAll(g);
}
export function slipperProp() { return makeSlipper(); }
export function medal(gold = true, scale = 1) {
  const g = new THREE.Group();
  const ribbon = new THREE.MeshStandardMaterial({ color: gold ? 0xd82b3b : 0x2b62d8, roughness: 0.6 });
  for (const s of [-1, 1]) { const r = box(0.07 * scale, 0.42 * scale, 0.01, ribbon); r.position.set(s * 0.06 * scale, 0.2 * scale, 0); r.rotation.z = -s * 0.25; g.add(r); }
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * scale, 0.11 * scale, 0.03 * scale, 36), gold ? goldMat() : silverMat());
  disc.rotation.x = Math.PI / 2; disc.position.y = -0.04 * scale; g.add(disc);
  const star = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * scale, 0.06 * scale, 0.035 * scale, 5), gold ? goldMat() : silverMat());
  star.rotation.x = Math.PI / 2; star.position.set(0, -0.04 * scale, 0.006 * scale); g.add(star);
  return shadowAll(g);
}
// big readable battery icon that drains (no text needed)
export function batteryIcon() {
  const g = new THREE.Group();
  const shell = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const frame = [box(0.9, 0.06, 0.04, shell), box(0.9, 0.06, 0.04, shell), box(0.06, 0.46, 0.04, shell), box(0.06, 0.46, 0.04, shell), box(0.07, 0.2, 0.04, shell)];
  frame[0].position.y = 0.2; frame[1].position.y = -0.2; frame[2].position.x = -0.42; frame[3].position.x = 0.42; frame[4].position.x = 0.49;
  frame.forEach(m => g.add(m));
  const back = box(0.84, 0.36, 0.02, new THREE.MeshBasicMaterial({ color: 0x1c1f2a, transparent: true, opacity: 0.75 })); back.position.z = -0.02; g.add(back);
  const fill = box(0.76, 0.3, 0.03, new THREE.MeshBasicMaterial({ color: 0x3bff6a })); g.add(fill);
  const bs = new THREE.Shape(); [[0.03, 0.13], [-0.06, -0.01], [0.0, -0.01], [-0.03, -0.13], [0.07, 0.03], [0.01, 0.03]].forEach(([x, y], i) => i ? bs.lineTo(x, y) : bs.moveTo(x, y));
  const bolt = new THREE.Mesh(new THREE.ShapeGeometry(bs), new THREE.MeshBasicMaterial({ color: 0xffffff })); bolt.position.z = 0.03; g.add(bolt);
  g.set = (v, flash = 0) => { // v = charge 0..1
    v = Math.max(0.03, Math.min(1, v));
    fill.scale.x = v; fill.position.x = -0.38 + 0.38 * v;
    fill.material.color.set(v > 0.5 ? 0x3bff6a : v > 0.2 ? 0xffc23b : 0xff3b3b);
    bolt.visible = v > 0.2; shell.color.set(flash > 0.5 ? 0xff5a5a : 0xffffff);
  };
  g.set(1); return g;
}

// cheap seated spectator for the back rows (box body, printed face, big shoes not visible)
const FACES = [];
function faceTex(i) {
  if (!FACES[i]) FACES[i] = canvasTex(64, 64, (g) => {
    g.fillStyle = '#1d1a22'; g.beginPath(); g.ellipse(21, 26, 6, 8, 0, 0, 7); g.ellipse(43, 26, 6, 8, 0, 0, 7); g.fill();
    g.lineWidth = 4; g.strokeStyle = '#1d1a22'; g.beginPath(); if (i % 2) g.arc(32, 36, 10, 0.2, 2.9); else g.ellipse(32, 44, 5, 7, 0, 0, 7); g.stroke();
  });
  return FACES[i];
}
export function miniFan(i, look = 0) {
  const g = new THREE.Group();
  const cols = [0xffd23f, 0x3fa9ff, 0x5ad25a, 0xff6b9a, 0xff9f1c, 0x9a5cff, 0xffffff, 0xe0413c];
  const skins = [0xf4c9a0, 0x8d5a3b, 0xc68b5e, 0xf1c27d, 0xe0ac7e];
  const body = rb(0.46, 0.5, 0.28, 0.07, plastic(cols[i % 8], { clearcoat: 0.2 })); body.position.y = 0.25; g.add(body);
  const head = rb(0.36, 0.34, 0.32, 0.1, plastic(skins[i % 5], { clearcoat: 0.2 })); head.position.y = 0.7; g.add(head);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: faceTex(i % 4 === 0 ? 1 : i % 2), transparent: true })); face.position.set(0, 0.7, 0.161); g.add(face);
  const hair = rb(0.38, 0.1, 0.34, 0.04, plastic([0x241a16, 0xf3d257, 0x6b3a1e, 0x111111, 0xd8602c][i % 5])); hair.position.y = 0.88; g.add(hair);
  for (const s of [-1, 1]) { const a = rb(0.12, 0.42, 0.12, 0.04, plastic(cols[i % 8])); a.position.set(s * 0.3, 0.3, 0); g.add(a); g.userData[s < 0 ? 'la' : 'ra'] = a; }
  g.userData.head = head; g.userData.face = face; g.userData.hair = hair;
  shadowAll(g, false);
  return g;
}

// ---------------- 1. town square ----------------
export function townSquare(scene) {
  applyLight(scene, 'day');
  const g = new THREE.Group(); scene.add(g);
  const tiles = canvasTex(512, 512, (c, w) => {
    c.fillStyle = '#e9d6b3'; c.fillRect(0, 0, w, w);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = 200 + ((x * 7 + y * 13) % 5) * 9; c.fillStyle = `rgb(${v + 30},${v + 10},${v - 30})`; c.fillRect(x * 64 + 3, y * 64 + 3, 58, 58); }
  }, [14, 14]);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.9 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
  // sneaker shop (centre back): big window, striped awning, glowing sneaker sign
  const shop = new THREE.Group(); shop.position.set(0, 0, -5.5); g.add(shop);
  shop.add(at(rb(6, 4.4, 1.2, 0.12, plastic(0x2a2d4a, { clearcoat: 0.2 })), 0, 2.2, 0));
  shop.add(at(box(4.6, 2.0, 0.05, new THREE.MeshPhysicalMaterial({ color: 0x9fd8ff, roughness: 0.05, metalness: 0.1, transmission: 0, emissive: 0x2a5c88, emissiveIntensity: 0.6 })), 0, 1.35, 0.62));
  for (let k = 0; k < 4; k++) { // shoes on display in the window
    const sh = at(rb(0.6, 0.28, 0.9, 0.12, glowMat([0x39ff8f, 0xff4fd8, 0x3bd5ff, 0xffe33b][k], 1.6)), -1.65 + k * 1.1, 0.75 + (k % 2) * 0.55, 0.45, 0.6);
    shop.add(sh);
  }
  const aw = new THREE.Group(); aw.position.set(0, 2.65, 0.95); aw.rotation.x = 0.45; shop.add(aw);
  for (let k = 0; k < 10; k++) aw.add(at(box(0.6, 0.06, 1.1, plastic(k % 2 ? 0xffffff : 0xff3b6b, { clearcoat: 0.2 })), -2.7 + k * 0.6, 0, 0));
  const sign = canvasTex(512, 160, (c, w, h) => {
    c.fillStyle = '#14162a'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#39ff8f'; c.lineWidth = 10; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(150, 110); c.lineTo(150, 60); c.quadraticCurveTo(200, 70, 230, 40); c.lineTo(300, 70); c.quadraticCurveTo(370, 80, 370, 110); c.closePath(); c.stroke();
    c.beginPath(); c.moveTo(140, 125); c.lineTo(380, 125); c.stroke();
  });
  shop.add(at(box(3.4, 1.0, 0.1, new THREE.MeshStandardMaterial({ map: sign, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 1.3 })), 0, 3.6, 0.66));
  // neighbours
  const bc = [0xffc23d, 0x5aa9ff, 0xff7a8a, 0x7cd67c, 0xb38cff, 0xff9f43];
  for (let k = 0; k < 6; k++) {
    const side = k < 3 ? -1 : 1, i = k % 3, w = 3.4 + (k % 2) * 0.6, h = 3.6 + ((k * 5) % 3) * 0.9;
    const b = new THREE.Group(); b.position.set(side * (5.4 + i * 3.6), 0, -5.8 + i * 0.4); g.add(b);
    b.add(at(rb(w, h, 2, 0.1, plastic(bc[k], { clearcoat: 0.15 })), 0, h / 2, 0));
    for (let r = 0; r < 2; r++) for (let q = 0; q < 2; q++) b.add(at(box(0.7, 0.8, 0.05, new THREE.MeshStandardMaterial({ color: 0xcfe9ff, emissive: 0x335577, emissiveIntensity: 0.3 })), (q - 0.5) * 1.4, h - 1.0 - r * 1.3, 1.01));
    b.add(at(box(w + 0.2, 0.25, 2.2, plastic(0xffffff, { clearcoat: 0.1 })), 0, h + 0.1, 0));
  }
  for (const [x, z] of [[-3.6, -3.2], [3.6, -3.2], [-7, -1], [7, -1]]) g.add(at(blockTree(0.9), x, 0, z));
  for (const x of [-2.3, 2.3]) { const lp = new THREE.Group(); lp.add(at(rb(0.12, 2.6, 0.12, 0.03, plastic(0x2a2d3a)), 0, 1.3, 0)); lp.add(at(rb(0.34, 0.34, 0.34, 0.08, glowMat(0xfff0c0, 0.8)), 0, 2.7, 0)); g.add(at(shadowAll(lp), x, 0, -3.6)); }
  // bunting across the square
  const fl = [0xff3b6b, 0xffd23f, 0x3fa9ff, 0x5ad25a];
  for (let k = 0; k < 18; k++) { const x = -6 + k * 0.7, y = 4.3 - Math.sin(k / 17 * Math.PI) * 0.6; const f = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 3), plastic(fl[k % 4], { clearcoat: 0 })); f.position.set(x, y, -3.2); f.rotation.z = Math.PI; g.add(f); }
  return g;
}

// ---------------- 2. backyard ----------------
export function backyard(scene, light = 'day') {
  applyLight(scene, light);
  const g = new THREE.Group(); scene.add(g);
  const grass = canvasTex(256, 256, (c, w) => {
    c.fillStyle = '#5cbf4e'; c.fillRect(0, 0, w, w);
    for (let k = 0; k < 900; k++) { c.fillStyle = R() > 0.5 ? '#67cc58' : '#52ae45'; c.fillRect(R() * w, R() * w, 3, 7); }
    c.fillStyle = 'rgba(255,255,255,0.05)'; for (let x = 0; x < w; x += 64) c.fillRect(x, 0, 32, w);
  }, [12, 12]);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: grass, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
  // back fence (the one he finally clears) runs along x at z = -2.2
  g.add(at(picketFence(16, 1.15), 0, 0, -2.2));
  // house wall on the left with a door and window
  const house = new THREE.Group(); house.position.set(-5.2, 0, 0); house.rotation.y = Math.PI / 2; g.add(house);
  house.add(at(rb(9, 3.6, 0.4, 0.06, plastic(0xffe6a8, { clearcoat: 0.1 })), 0, 1.8, 0));
  house.add(at(box(1.0, 2.0, 0.08, plastic(0x2f6bd8)), 1.5, 1.0, 0.22));
  house.add(at(box(1.3, 1.0, 0.06, new THREE.MeshStandardMaterial({ color: 0xcfe9ff, emissive: 0x335577, emissiveIntensity: 0.3 })), -1.5, 2.0, 0.22));
  // garden clutter: hose reel, pot plant, a cone, the brick pile
  g.add(at(shadowAll(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 20), plastic(0x2fbf6a))), -4.3, 0.3, -1.4));
  const pot = new THREE.Group(); pot.add(at(rb(0.5, 0.45, 0.5, 0.06, plastic(0xd8743a)), 0, 0.22, 0)); pot.add(at(rb(0.6, 0.5, 0.6, 0.18, plastic(0x3d9f3d)), 0, 0.7, 0)); g.add(at(shadowAll(pot), 3.6, 0, -1.4));
  const cone = shadowAll(new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 16), plastic(0xff7a1a))); g.add(at(cone, 2.4, 0.25, -1.2));
  const pile = brickStack(2); g.add(at(pile, -3.2, 0, -1.6, 0.4));
  for (const x of [-9, 7.5]) g.add(at(blockTree(1.1), x, 0, -4.5));
  // neighbouring rooftops beyond the fence
  for (let k = 0; k < 5; k++) { const b = new THREE.Group(); b.add(at(rb(3.2, 2.6, 2.4, 0.08, plastic([0xffc23d, 0x5aa9ff, 0xff7a8a, 0xb38cff, 0x7cd67c][k], { clearcoat: 0.1 })), 0, 1.3, 0)); b.add(at(box(3.6, 0.5, 2.8, plastic(0x8a3b2b)), 0, 2.85, 0)); g.add(at(b, -8 + k * 4, 0, -8.5 - (k % 2))); }
  return g;
}

// ---------------- 3. stadium high-jump ----------------
// Layout (fixed for every competition shot): run-up along +x towards the bar at x = 0 (bar spans z = -1.3..1.3,
// height BAR_H), landing mat beyond it (x 0.35..3.1). Stands behind (z = -7..-11), stadium wall ring radius 15.
// Podium at x = 6, z = -3.2. The slipper flies on towards +x and over the wall at x ≈ +15.
export const BAR_H = 2.3;
export function stadium(scene, { fans = true, race = false } = {}) {
  applyLight(scene, 'day');
  const g = new THREE.Group(); scene.add(g);
  const turf = canvasTex(512, 512, (c, w) => {
    for (let k = 0; k < 8; k++) { c.fillStyle = k % 2 ? '#4cb04a' : '#57bd52'; c.fillRect(0, k * 64, w, 64); }
    for (let k = 0; k < 600; k++) { c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(R() * w, R() * w, 2, 5); }
  }, [6, 6]);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(15, 64), new THREE.MeshStandardMaterial({ map: turf, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
  // run-up apron (orange track) along x
  const AL = race ? 25 : 14, AX = race ? -1 : -6, AW = race ? 4.0 : 3.4;
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(AL, AW), new THREE.MeshStandardMaterial({ color: 0xd8643a, roughness: 0.9 }));
  apron.rotation.x = -Math.PI / 2; apron.position.set(AX, 0.004, 0); apron.receiveShadow = true; g.add(apron);
  for (const z of race ? [-1.95, -1.3, -0.65, 0, 0.65, 1.3, 1.95] : [-1.0, 1.0]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(AL, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff })); l.rotation.x = -Math.PI / 2; l.position.set(AX, 0.006, z); g.add(l); }
  if (race) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.12, AW), new THREE.MeshBasicMaterial({ color: 0xffffff })); l.rotation.x = -Math.PI / 2; l.position.set(-10, 0.007, 0); g.add(l); }
  // uprights + bar
  const stripe = canvasTex(32, 256, (c, w, h) => { for (let k = 0; k < 8; k++) { c.fillStyle = k % 2 ? '#ffffff' : '#e8323c'; c.fillRect(0, k * h / 8, w, h / 8); } });
  if (!race) for (const z of [-1.35, 1.35]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, BAR_H + 0.6, 16), new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.4 }));
    p.position.set(0, (BAR_H + 0.6) / 2, z); g.add(p);
    g.add(at(box(0.5, 0.05, 0.5, plastic(0x2a2d3a)), 0, 0.025, z));
  }
  const barStripe = canvasTex(256, 16, (c, w, h) => { for (let k = 0; k < 10; k++) { c.fillStyle = k % 2 ? '#ffffff' : '#ffcf2a'; c.fillRect(k * w / 10, 0, w / 10, h); } });
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.8, 12), new THREE.MeshStandardMaterial({ map: barStripe, roughness: 0.3 }));
  bar.rotation.x = Math.PI / 2; bar.position.set(0, BAR_H, 0); if (!race) g.add(bar); g.userData.bar = bar;
  // landing mat
  const mat = new THREE.Group(); mat.position.set(1.75, 0, 0); if (!race) g.add(mat);
  mat.add(at(rb(2.8, 0.55, 3.2, 0.12, plastic(0x2a5fd8, { roughness: 0.7, clearcoat: 0.1 }), 3), 0, 0.275, 0));
  mat.add(at(box(2.82, 0.08, 3.22, plastic(0xffd23f, { clearcoat: 0 })), 0, 0.12, 0));
  g.userData.mat = mat;
  // stands: three tiers behind the field
  const st = new THREE.Group(); st.position.set(0, 0, -8); g.add(st);
  for (let r = 0; r < 4; r++) st.add(at(box(26, 0.6, 1.2, plastic([0xdde3ea, 0xc9d1da][r % 2], { clearcoat: 0 })), 0, 0.3 + r * 0.6, -r * 1.2));
  st.add(at(box(26, 0.6, 1.0, plastic(0x2a5fd8, { clearcoat: 0 })), 0, 0.3, 0.9)); // front wall of stands
  // banner boards along the front of the stands
  for (let k = 0; k < 8; k++) st.add(at(box(3.0, 0.5, 0.05, plastic([0xff3b6b, 0xffd23f, 0x3fa9ff, 0x5ad25a][k % 4], { clearcoat: 0 })), -10.5 + k * 3.0, 0.62, 1.42));
  g.userData.fans = [];
  if (fans) for (let r = 0; r < 4; r++) for (let k = 0; k < 18; k++) {
    if ((k * 7 + r * 3) % 5 === 0) continue;
    const f = miniFan(k * 4 + r, 0); f.position.set(-11 + k * 1.3 + (r % 2) * 0.5, 0.6 + r * 0.6, -8 - r * 1.2 + 0.1); st.parent.add(f); g.userData.fans.push(f);
  }
  // stadium wall: ring of colourful panels
  for (let k = 0; k < 40; k++) {
    const a = k / 40 * Math.PI * 2, x = Math.cos(a) * 15, z = Math.sin(a) * 15;
    if (z < -6 && Math.abs(x) < 13) continue; // stands take this part
    const p = rb(2.5, 3.4, 0.5, 0.08, plastic([0x2a5fd8, 0xffffff][k % 2], { clearcoat: 0.1 }));
    p.position.set(x, 1.7, z); p.rotation.y = -a + Math.PI / 2; p.lookAt(0, 1.7, 0); g.add(p);
  }
  // light towers
  for (const [x, z] of [[-13, -8], [13, -8], [13, 7]]) {
    const t = new THREE.Group(); t.add(at(rb(0.3, 9, 0.3, 0.05, plastic(0x9aa4b0)), 0, 4.5, 0)); t.add(at(rb(1.8, 1.0, 0.3, 0.06, glowMat(0xffffff, 1.2)), 0, 9.2, 0));
    t.lookAt(0, 0, 0); g.add(at(t, x, 0, z));
  }
  // podium (1st centre, 2nd left, 3rd right) with big numerals
  const pod = new THREE.Group(); pod.position.set(6, 0, -3.2); g.add(pod); g.userData.podium = pod;
  const num = (n, col) => canvasTex(128, 128, (c, w) => { c.fillStyle = col; c.fillRect(0, 0, w, w); c.fillStyle = '#ffffff'; c.font = '900 100px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, w / 2, w / 2 + 6); });
  for (const [x, h, n, col] of [[0, 1.0, '1', '#e8a800'], [-1.25, 0.7, '2', '#8a96a8'], [1.25, 0.45, '3', '#b86a3a']]) {
    const m = [plastic(0xffffff), plastic(0xffffff), plastic(0xffffff), plastic(0xffffff), new THREE.MeshStandardMaterial({ map: num(n, col), roughness: 0.5 }), plastic(0xffffff)];
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, h, 1.0), m); b.position.set(x, h / 2, 0); b.castShadow = b.receiveShadow = true; pod.add(b);
  }
  pod.add(at(box(4.2, 0.04, 1.6, plastic(0xd82b3b, { clearcoat: 0 })), 0, 0.02, 0.1)); // red carpet
  // the town beyond the wall (seen when the slipper leaves)
  for (let k = 0; k < 9; k++) { const b = new THREE.Group(), h = 3 + (k * 7 % 4) * 1.6;
    b.add(at(rb(3.2, h, 3, 0.08, plastic([0xffc23d, 0x5aa9ff, 0xff7a8a, 0xb38cff, 0x7cd67c, 0xff9f43][k % 6], { clearcoat: 0.1 })), 0, h / 2, 0));
    b.add(at(box(3.5, 0.4, 3.3, plastic(0xffffff)), 0, h + 0.2, 0)); g.add(at(b, 20 + (k % 3) * 4.5, 0, -8 + Math.floor(k / 3) * 6)); }
  for (const z of [-10, -3, 4]) g.add(at(blockTree(1.2), 24, 0, z));
  return g;
}
export { makeCrowd };
