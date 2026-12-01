// Sets, props and effects for "Will It Break?": the tower facade, the street, the car, the penny,
// the golf ball, the bowling ball, force arrows, labels, crack decals, debris and dust.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, glowTexture } from './textures.js';
import { materials } from './materials.js';
import { makeHuman } from './human.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
function cnv(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, { repeat = [1, 1], srgb = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function noise(g, w, h, amt, seed, size = 1) {
  const r = rng(seed);
  for (let i = 0; i < w * h * 0.06 / size; i++) {
    const v = Math.floor(r() * 255);
    g.fillStyle = `rgba(${v},${v},${v},${amt * r()})`;
    g.fillRect(r() * w, r() * h, size * (1 + r() * 2), size * (1 + r() * 2));
  }
}
export function shadowAll(o) { o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; }

// ---------------- facade (art deco limestone + dark glass), one tile = 2 bays x 1 floor ----------------
// returns {color, bump, rough} for three motion-blur levels: blur 0 (sharp), 1, 2
const FAC = {};
function drawFacade(kind) {
  const W = 512, H = 512;
  const [c, g] = cnv(W, H);
  const stone = kind === 'color' ? '#d8ccb6' : kind === 'bump' ? '#b0b0b0' : '#d0d0d0';
  g.fillStyle = stone; g.fillRect(0, 0, W, H);
  if (kind === 'color') noise(g, W, H, 0.10, 4, 2);
  for (let b = 0; b < 2; b++) {
    const x0 = b * 256;
    // pilaster
    g.fillStyle = kind === 'color' ? '#e6dcc8' : kind === 'bump' ? '#e0e0e0' : '#c8c8c8';
    g.fillRect(x0, 0, 34, H);
    if (kind === 'color') { g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(x0 + 30, 0, 4, H); }
    // window pair
    for (const wx of [x0 + 58, x0 + 150]) {
      g.fillStyle = kind === 'color' ? '#9a8f7c' : kind === 'bump' ? '#404040' : '#b0b0b0';
      g.fillRect(wx - 6, 70, 96, 330);
      if (kind === 'color') {
        const gr = g.createLinearGradient(0, 76, 0, 394);
        gr.addColorStop(0, '#5f7f9f'); gr.addColorStop(0.55, '#2c3e52'); gr.addColorStop(1, '#1d2a38');
        g.fillStyle = gr; g.fillRect(wx, 76, 84, 318);
        g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(wx + 8, 80, 14, 300);
        g.fillStyle = '#7d7262'; g.fillRect(wx + 39, 76, 6, 318); g.fillRect(wx, 230, 84, 6);
      } else {
        g.fillStyle = kind === 'bump' ? '#202020' : '#141414'; g.fillRect(wx, 76, 84, 318);
        g.fillStyle = kind === 'bump' ? '#383838' : '#b0b0b0'; g.fillRect(wx + 39, 76, 6, 318); g.fillRect(wx, 230, 84, 6);
      }
    }
    // spandrel chevrons
    g.strokeStyle = kind === 'color' ? '#b9ab92' : kind === 'bump' ? '#8a8a8a' : '#d0d0d0'; g.lineWidth = 5;
    for (let k = 0; k < 3; k++) {
      g.beginPath(); g.moveTo(x0 + 70, 430 + k * 16); g.lineTo(x0 + 145, 412 + k * 16); g.lineTo(x0 + 220, 430 + k * 16); g.stroke();
    }
  }
  // floor band
  g.fillStyle = kind === 'color' ? '#cbbd a4'.replace(' ', '') : kind === 'bump' ? '#d8d8d8' : '#cccccc';
  g.fillRect(0, 492, W, 20);
  return c;
}
function blurV(src, px) {
  const [c, g] = cnv(src.width, src.height);
  const n = 16;
  // wrap-around vertical box blur by layering shifted copies
  for (let i = 0; i < n; i++) {
    const dy = Math.round((i / (n - 1) - 0.5) * px);
    g.globalAlpha = 1 / (i + 1);
    for (const o of [-src.height, 0, src.height]) g.drawImage(src, 0, dy + o);
  }
  return c;
}
export function facadeTextures(level = 0) {
  if (FAC[level]) return FAC[level];
  const blur = [0, 140, 420][level];
  const mk = (kind, srgb) => {
    let c = drawFacade(kind);
    if (blur) c = blurV(c, blur);
    return tex(c, { srgb });
  };
  FAC[level] = { color: mk('color', true), bump: mk('bump', false), rough: mk('rough', false) };
  return FAC[level];
}
// a scrolling facade wall: .scroll(metres fallen, metres moved this frame)
export function facadeWall(width = 40, height = 80, tileW = 4.8, tileH = 4.0) {
  const mats = [0, 1, 2].map(l => {
    const T = facadeTextures(l);
    const m = new THREE.MeshStandardMaterial({ map: T.color.clone(), bumpMap: T.bump.clone(), bumpScale: 3, roughnessMap: T.rough.clone(), roughness: 1, metalness: 0.0, envMapIntensity: 0.9 });
    for (const t of [m.map, m.bumpMap, m.roughnessMap]) { t.repeat.set(width / tileW, height / tileH); t.needsUpdate = true; }
    return m;
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mats[0]);
  mesh.receiveShadow = true;
  mesh.scroll = (fallen, perFrame = 0) => {
    const lvl = perFrame < 0.35 ? 0 : perFrame < 1.3 ? 1 : 2;
    mesh.material = mats[lvl];
    for (const t of [mesh.material.map, mesh.material.bumpMap, mesh.material.roughnessMap]) t.offset.y = -fallen / tileH;
  };
  return mesh;
}

// ---------------- ground textures ----------------
let _concrete, _asphalt, _deck;
export function concreteTex() {
  if (_concrete) return _concrete;
  const [c, g] = cnv(512);
  g.fillStyle = '#bdbab3'; g.fillRect(0, 0, 512, 512);
  noise(g, 512, 512, 0.16, 7, 1.5);
  const r = rng(12);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(90,85,80,${0.05 + r() * 0.06})`; g.beginPath(); g.arc(r() * 512, r() * 512, 3 + r() * 14, 0, 7); g.fill(); }
  g.fillStyle = '#8f8b84'; g.fillRect(0, 0, 512, 5); g.fillRect(0, 0, 5, 512);
  _concrete = c; return c;
}
export function asphaltTex() {
  if (_asphalt) return _asphalt;
  const [c, g] = cnv(512);
  g.fillStyle = '#3d3f44'; g.fillRect(0, 0, 512, 512);
  noise(g, 512, 512, 0.25, 9, 1);
  _asphalt = c; return c;
}
function deckTex() {
  if (_deck) return _deck;
  const [c, g] = cnv(512);
  g.fillStyle = '#c9c0b0'; g.fillRect(0, 0, 512, 512); noise(g, 512, 512, 0.12, 21, 2);
  g.fillStyle = '#a99f8e'; for (let i = 0; i < 4; i++) { g.fillRect(i * 128, 0, 3, 512); g.fillRect(0, i * 128, 512, 3); }
  _deck = c; return c;
}
const stdMat = (c, rep, o = {}) => new THREE.MeshStandardMaterial({ map: tex(c, { repeat: rep, srgb: true }), roughness: 0.9, ...o });

// ---------------- city far below (compressed, fogged) ----------------
export function cityBelow(scene, y0, { seed = 5, radius = 420, avoid = null } = {}) {
  const g = new THREE.Group(); g.position.y = y0;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.4, radius * 2.4), stdMat(asphaltTex(), [60, 60]));
  ground.rotation.x = -Math.PI / 2; g.add(ground);
  // blocks: 60 m grid with 16 m streets
  const T = facadeTextures(0);
  const mat = new THREE.MeshStandardMaterial({ map: T.color, roughness: 0.85 });
  const r = rng(seed);
  const cells = [];
  for (let x = -radius; x <= radius; x += 38) for (let z = -radius; z <= radius; z += 38) {
    if (Math.hypot(x, z) > radius) continue;
    if (avoid && avoid(x, z)) continue;
    cells.push([x, z]);
  }
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
  const inst = new THREE.InstancedMesh(box, mat, cells.length);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  cells.forEach(([x, z], i) => {
    const h = 12 + r() ** 2 * 70, w = 20 + r() * 10, d = 20 + r() * 10;
    m4.compose(V(x + (r() - .5) * 6, 0, z + (r() - .5) * 6), new THREE.Quaternion(), V(w, h, d));
    inst.setMatrixAt(i, m4);
    col.setHSL(0.08 + r() * 0.05, 0.12 + r() * 0.15, 0.55 + r() * 0.3); inst.setColorAt(i, col);
  });
  g.add(inst);
  // crosswalk-white street lines as thin strips
  scene.add(g);
  return g;
}

// ---------------- observation deck (tower top, local set) ----------------
export function deck(scene, { cityY = -150 } = {}) {
  const g = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), stdMat(deckTex(), [6, 2.5]));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -3); floor.receiveShadow = true; g.add(floor);
  const stone = new THREE.MeshStandardMaterial({ color: 0xd8ccb6, roughness: 0.8, map: tex(concreteTex(), { repeat: [4, 1], srgb: true }) });
  const par = new THREE.Mesh(new RoundedBoxGeometry(14, 1.08, 0.34, 3, 0.04), stone);
  par.position.set(0, 0.54, -0.17); g.add(par);
  const cap = new THREE.Mesh(new RoundedBoxGeometry(14, 0.08, 0.46, 3, 0.03), stone);
  cap.position.set(0, 1.1, -0.17); g.add(cap);
  shadowAll(g);
  // outer facade dropping away from the parapet
  const wall = facadeWall(40, 200);
  wall.position.set(0, 1.1 - 100, 0.005); g.add(wall);
  scene.add(g);
  cityBelow(scene, cityY, { avoid: (x, z) => Math.abs(x) < 40 && z < 30 && z > -60 });
  return g;
}

// ---------------- street set ----------------
// sidewalk z in [-3, 2.6], curb at 2.6..2.9, road beyond; tower base wall at z = -3
export function street(scene, { car = false, carX = 0, buildingsAcross = true, people = [] } = {}) {
  const g = new THREE.Group();
  const side = new THREE.Mesh(new THREE.PlaneGeometry(60, 5.6), stdMat(concreteTex(), [40, 3.73]));
  side.rotation.x = -Math.PI / 2; side.position.set(0, 0, -0.2); side.receiveShadow = true; g.add(side);
  side.name = 'sidewalk';
  const curbM = new THREE.MeshStandardMaterial({ color: 0xa9a59d, roughness: 0.85 });
  const curb = new THREE.Mesh(new THREE.BoxGeometry(60, 0.15, 0.3), curbM); curb.position.set(0, 0.0, 2.75); g.add(curb);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(60, 14), stdMat(asphaltTex(), [12, 3]));
  road.rotation.x = -Math.PI / 2; road.position.set(0, -0.12, 9.9); road.receiveShadow = true; g.add(road);
  const lineM = new THREE.MeshStandardMaterial({ color: 0xf2d24a, roughness: 0.7 });
  for (let x = -30; x < 30; x += 4) { const l = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.14), lineM); l.rotation.x = -Math.PI / 2; l.position.set(x, -0.115, 9.9); g.add(l); }
  // tower base
  const wall = facadeWall(60, 90); wall.position.set(0, 45, -3); g.add(wall);
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(60, 0.6, 0.2), new THREE.MeshStandardMaterial({ color: 0x8c8274, roughness: 0.6 }));
  plinth.position.set(0, 0.3, -2.9); g.add(plinth);
  // across the street
  if (buildingsAcross) {
    const r = rng(33);
    for (let x = -40; x < 40; x += 14) {
      const h = 25 + r() * 40;
      const b = facadeWall(13.6, h); b.rotation.y = Math.PI; b.position.set(x, h / 2, 17.5); g.add(b);
    }
    const far = new THREE.Mesh(new THREE.PlaneGeometry(200, 120), new THREE.MeshBasicMaterial({ color: 0xb7cbe0 }));
    far.position.set(0, 30, 60); far.rotation.y = Math.PI; g.add(far);
  }
  // lamp posts + hydrant
  const iron = new THREE.MeshStandardMaterial({ color: 0x253039, metalness: 0.6, roughness: 0.4 });
  for (const x of [-9, 7]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.6, 12), iron); p.position.set(x, 2.3, 2.2); g.add(p);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.0, 8), iron); arm.rotation.z = Math.PI / 2; arm.position.set(x + 0.45, 4.5, 2.2); g.add(arm);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.25, 0.25, 16), iron); head.position.set(x + 0.9, 4.42, 2.2); g.add(head);
  }
  const red = new THREE.MeshStandardMaterial({ color: 0xc8312b, roughness: 0.45, metalness: 0.2 });
  const hyd = new THREE.Group(); hyd.position.set(3.4, 0, 2.2);
  hyd.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.6, 16), red)).position.y = 0.3;
  hyd.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 10, 0, 7, 0, 1.6), red)).position.y = 0.6;
  const nub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 10), red); nub.rotation.z = Math.PI / 2; nub.position.y = 0.42; hyd.add(nub);
  g.add(hyd);
  shadowAll(g);
  side.castShadow = false; road.castShadow = false;
  let carObj = null;
  if (car) { carObj = makeCar(); carObj.position.set(carX, -0.12, 4.3); g.add(carObj); }
  scene.add(g);
  return { group: g, sidewalk: side, car: carObj };
}

// ---------------- car ----------------
export function makeCar(color = 0x2f7fd6) {
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.4, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x1a2a3a, metalness: 0.1, roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.78, envMapIntensity: 1.6 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.9 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 1, roughness: 0.15 });
  // car faces +x (front at +x)
  const body = new THREE.Mesh(new RoundedBoxGeometry(4.2, 0.75, 1.8, 4, 0.22), paint); body.position.y = 0.62; g.add(body);
  const cabin = new THREE.Mesh(new RoundedBoxGeometry(2.1, 0.62, 1.62, 4, 0.2), paint); cabin.position.set(-0.25, 1.22, 0); g.add(cabin);
  // windshield: tilted plane in front of the cabin
  const wsG = new THREE.PlaneGeometry(1.5, 0.78, 8, 8);
  const ws = new THREE.Mesh(wsG, glass);
  ws.position.set(0.98, 1.2, 0); ws.rotation.set(0, Math.PI / 2, 0); ws.rotateX(-0.95);
  g.add(ws); g.windshield = ws;
  const rearW = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.62), glass); rearW.position.set(-1.42, 1.2, 0); rearW.rotation.set(0, -Math.PI / 2, 0); rearW.rotateX(-0.8); g.add(rearW);
  for (const s of [1, -1]) {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.42), glass); sw.position.set(-0.25, 1.27, s * 0.815); if (s < 0) sw.rotation.y = Math.PI; g.add(sw);
    for (const x of [1.35, -1.3]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 24), tire); w.rotation.x = Math.PI / 2; w.position.set(x, 0.36, s * 0.84); g.add(w);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.27, 16), chrome); hub.rotation.x = Math.PI / 2; hub.position.copy(w.position); g.add(hub);
    }
  }
  const lightM = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff1c0, emissiveIntensity: 0.4 });
  for (const s of [1, -1]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 10), lightM); l.scale.set(0.4, 0.7, 1); l.position.set(2.08, 0.72, s * 0.62); g.add(l); }
  shadowAll(g); ws.castShadow = false;
  return g;
}

// ---------------- the three falling objects ----------------
let _penny;
export function penny() {
  const R = 0.0095, T = 0.00152;
  if (!_penny) {
    const [c, g] = cnv(512);
    const grad = g.createRadialGradient(220, 200, 20, 256, 256, 256);
    grad.addColorStop(0, '#f0a070'); grad.addColorStop(1, '#a8552c');
    g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = 'rgba(70,25,8,.55)'; g.lineWidth = 16; g.beginPath(); g.arc(256, 256, 236, 0, 7); g.stroke();
    g.fillStyle = 'rgba(70,25,8,.5)'; g.font = 'bold 54px Georgia, serif'; g.textAlign = 'center';
    g.fillText('ONE CENT', 256, 420);
    g.fillText('2026', 256, 140);
    g.lineWidth = 10; g.beginPath(); g.arc(256, 270, 92, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(206, 300); g.quadraticCurveTo(256, 190, 306, 300); g.stroke();
    _penny = tex(c, { srgb: true }); _penny.wrapS = _penny.wrapT = THREE.ClampToEdgeWrapping;
  }
  const faceM = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: _penny, bumpMap: _penny, bumpScale: 1.5, metalness: 1, roughness: 0.28, clearcoat: 0.4 });
  const edgeM = new THREE.MeshPhysicalMaterial({ color: 0xd07a48, metalness: 1, roughness: 0.3 });
  const geo = new THREE.CylinderGeometry(R, R, T, 48, 1);
  const m = new THREE.Mesh(geo, [edgeM, faceM, faceM]);
  m.castShadow = true;
  const g = new THREE.Group(); g.add(m); g.R = R; g.T = T;
  return g;
}
let _dimple;
export function golfBall() {
  const R = 0.02135;
  if (!_dimple) {
    const [c, g] = cnv(512, 256);
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 256);
    for (let y = 8; y < 256; y += 14) for (let x = (y / 14) % 2 * 7; x < 512; x += 14) {
      const gr = g.createRadialGradient(x, y, 0, x, y, 6.5); gr.addColorStop(0, '#9a9a9a'); gr.addColorStop(1, '#ffffff');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.fill();
    }
    _dimple = tex(c);
  }
  const m = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), new THREE.MeshPhysicalMaterial({ color: 0xfbfbf6, roughness: 0.35, clearcoat: 0.6, bumpMap: _dimple, bumpScale: 1.2 }));
  m.castShadow = true;
  const g = new THREE.Group(); g.add(m); g.R = R;
  return g;
}
let _bowl;
export function bowlingBall() {
  const R = 0.109;
  if (!_bowl) {
    const [c, g] = cnv(1024, 512);
    g.fillStyle = '#3a1f78'; g.fillRect(0, 0, 1024, 512);
    const r = rng(44);
    for (let i = 0; i < 220; i++) {
      g.strokeStyle = `rgba(${150 + r() * 90},${60 + r() * 80},${200 + r() * 55},${0.08 + r() * 0.18})`; g.lineWidth = 4 + r() * 22;
      g.beginPath(); let x = r() * 1024, y = r() * 512; g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (r() - .5) * 240; y += (r() - .5) * 120; g.quadraticCurveTo(x + (r() - .5) * 90, y + (r() - .5) * 90, x, y); }
      g.stroke();
    }
    _bowl = tex(c, { srgb: true });
  }
  const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 40), new THREE.MeshPhysicalMaterial({ map: _bowl, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, metalness: 0.05 }));
  const g = new THREE.Group(); g.add(ball);
  const hole = new THREE.MeshStandardMaterial({ color: 0x0a0612, roughness: 0.9 });
  for (const [a, b, rr] of [[0.25, 0.18, 0.012], [0.25, -0.18, 0.012], [-0.22, 0, 0.014]]) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 0.02, 20), hole);
    const n = V(Math.sin(a), Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b)).normalize();
    d.position.copy(n).multiplyScalar(R - 0.008); d.quaternion.setFromUnitVectors(V(0, 1, 0), n); g.add(d);
  }
  shadowAll(g); g.R = R;
  return g;
}

// ---------------- force arrow (points along +y; flip via .dir) ----------------
export function forceArrow(color) {
  const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.4 });
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20), m);
  const head = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 24), m);
  g.add(shaft, head);
  // set(len, width, up?) in world units
  g.set = (len, w, up = true) => {
    const hl = Math.min(len * 0.45, w * 3.2);
    const sl = Math.max(1e-4, len - hl);
    shaft.scale.set(w * 0.42, sl, w * 0.42); shaft.position.y = sl / 2;
    head.scale.set(w * 1.15, hl, w * 1.15); head.position.y = sl + hl / 2;
    g.rotation.z = up ? 0 : Math.PI;
    g.visible = len > 1e-4;
  };
  return g;
}

// ---------------- text label sprite ----------------
export function label(text, { color = '#ffffff', bg = 'rgba(20,24,32,0.82)', font = 'Cap', size = 64, w = 512, h = 128 } = {}) {
  const [c, g] = cnv(w, h);
  const draw = (txt) => {
    g.clearRect(0, 0, w, h);
    g.font = `700 ${size}px ${font}, sans-serif`;
    const tw = g.measureText(txt).width + size * 0.9;
    const x0 = (w - tw) / 2, r = h * 0.32;
    if (bg) {
      g.fillStyle = bg; g.beginPath(); g.roundRect(x0, h * 0.14, tw, h * 0.72, r); g.fill();
    }
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(txt, w / 2, h / 2 + 2);
    t.needsUpdate = true;
  };
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, toneMapped: false }));
  s.renderOrder = 20;
  s.aspect = w / h;
  s.setText = (txt) => { if (s.txt !== txt) { s.txt = txt; draw(txt); } };
  s.setH = (hh) => s.scale.set(hh * s.aspect, hh, 1);
  s.setText(text);
  return s;
}

// ---------------- crack decal (glass or concrete), grows with .grow(0..1) ----------------
export function crackDecal(size, { seed = 3, glass = false, branches = 11 } = {}) {
  const N = 1024;
  const [c, g] = cnv(N);
  const r = rng(seed);
  const paths = [];
  const branch = (x, y, a, len, w, depth, t0) => {
    const pts = [[x, y]]; let L = 0;
    const steps = 6 + Math.floor(r() * 5);
    for (let i = 0; i < steps; i++) {
      a += (r() - .5) * 0.7; const sl = len / steps * (0.6 + r() * 0.8);
      x += Math.cos(a) * sl; y += Math.sin(a) * sl; L += sl; pts.push([x, y]);
      if (depth < 2 && r() < 0.28) branch(x, y, a + (r() < .5 ? -1 : 1) * (0.5 + r() * 0.6), len * 0.45, w * 0.6, depth + 1, t0 + (i + 1) / steps * 0.5);
    }
    paths.push({ pts, w, t0, t1: t0 + 0.45 + depth * 0.15 });
  };
  for (let i = 0; i < branches; i++) branch(N / 2, N / 2, i / branches * Math.PI * 2 + r() * 0.4, N * (0.3 + r() * 0.17), glass ? 4 : 7, 0, r() * 0.15);
  const rings = glass ? [0.06, 0.13, 0.22].map(k => k * N) : [];
  const draw = (p) => {
    g.clearRect(0, 0, N, N);
    if (!glass && p > 0) { // crater dent
      const gr = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N * 0.11);
      gr.addColorStop(0, `rgba(40,36,32,${0.85 * Math.min(1, p * 4)})`); gr.addColorStop(0.7, `rgba(70,64,58,${0.5 * Math.min(1, p * 4)})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(N / 2, N / 2, N * 0.11, 0, 7); g.fill();
    }
    if (glass && p > 0) {
      g.fillStyle = `rgba(255,255,255,${0.55 * Math.min(1, p * 5)})`; g.beginPath(); g.arc(N / 2, N / 2, 14, 0, 7); g.fill();
    }
    for (const { pts, w, t0, t1 } of paths) {
      const k = Math.max(0, Math.min(1, (p - t0) / (t1 - t0))); if (k <= 0) continue;
      const n = Math.max(1, Math.floor(k * (pts.length - 1)));
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const [col, lw] of glass ? [['rgba(255,255,255,0.95)', w], ['rgba(170,210,255,0.35)', w * 3]] : [['rgba(30,26,22,0.95)', w], ['rgba(250,245,235,0.35)', w * 0.5]]) {
        g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(...pts[0]);
        for (let i = 1; i <= n; i++) g.lineTo(...pts[i]);
        const f = k * (pts.length - 1) - n; if (n < pts.length - 1 && f > 0) { const a = pts[n], b = pts[n + 1]; g.lineTo(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f); }
        g.stroke();
      }
    }
    if (glass) for (let i = 0; i < rings.length; i++) {
      const k = Math.max(0, Math.min(1, (p - 0.25 - i * 0.12) / 0.3)); if (k <= 0) continue;
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2.5; g.beginPath();
      const R = rings[i], segs = 40;
      for (let s = 0; s <= segs * k; s++) { const a = s / segs * Math.PI * 2; const rr = R * (0.85 + 0.3 * Math.sin(a * 7 + i)); const f = s === 0 ? 'moveTo' : 'lineTo'; g[f](N / 2 + Math.cos(a) * rr, N / 2 + Math.sin(a) * rr); }
      g.stroke();
    }
    t.needsUpdate = true;
  };
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: !glass }));
  mesh.renderOrder = 6;
  let last = -1;
  mesh.grow = (p) => { p = Math.max(0, Math.min(1, p)); const q = Math.round(p * 120) / 120; if (q !== last) { last = q; draw(q); } mesh.visible = q > 0; };
  mesh.grow(0);
  return mesh;
}

// ---------------- debris (deterministic ballistic chunks that bounce and settle) ----------------
export function debris(count, { seed = 8, size = 0.03, speed = 3, up = 0.8, color = 0xa9a49b, gravity = -9.8, shard = false } = {}) {
  const r = rng(seed);
  const g = new THREE.Group();
  const mat = shard
    ? new THREE.MeshPhysicalMaterial({ color: 0xdff0ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.7, clearcoat: 1, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ color, roughness: 0.95 });
  const geo = shard ? new THREE.ConeGeometry(1, 1.6, 3) : new THREE.DodecahedronGeometry(1, 0);
  const P = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geo, mat);
    const s = size * (0.35 + r() ** 2 * 1.3);
    m.scale.set(s * (0.7 + r() * 0.6), s * (0.5 + r() * 0.5), s * (0.7 + r() * 0.6));
    m.castShadow = true; g.add(m);
    const a = r() * Math.PI * 2, sp = speed * (0.3 + r() * 0.9);
    P.push({ m, v: V(Math.cos(a) * sp, up * speed * (0.4 + r() * 0.9), Math.sin(a) * sp), w: V(r() - .5, r() - .5, r() - .5).multiplyScalar(18), s });
  }
  g.update = (t) => {
    for (const p of P) {
      if (t <= 0) { p.m.visible = false; continue; }
      p.m.visible = true;
      // flight until it lands, then a damped hop, then rest (closed form, no state)
      const vy = p.v.y, tl = (vy + Math.sqrt(vy * vy)) / -gravity * 1.0; // time to come back to y=0
      let y, tt = t, k = 1, ox = 0, oz = 0;
      if (t < tl) { y = vy * t + 0.5 * gravity * t * t; }
      else {
        tt = t - tl; ox = p.v.x * tl; oz = p.v.z * tl; k = 0.3;
        const vy2 = vy * 0.3, tl2 = 2 * vy2 / -gravity;
        y = tt < tl2 ? vy2 * tt + 0.5 * gravity * tt * tt : 0;
        if (tt > tl2) { tt = tl2 + Math.min(0.4, tt - tl2) * 0.5; }
      }
      const tx = t < tl ? t : tt;
      p.m.position.set(ox + p.v.x * k * tx, Math.max(p.s * 0.5, y + p.s * 0.5), oz + p.v.z * k * tx);
      const spin = t < tl ? t : tl + Math.min(tt, 0.3);
      p.m.rotation.set(p.w.x * spin, p.w.y * spin, p.w.z * spin);
    }
  };
  g.update(-1);
  return g;
}

// ---------------- dust puffs ----------------
let _dust;
export function dust(count, { seed = 2, size = 0.6, spread = 1.5, rise = 0.6, life = 2.5, color = 0xcfc8bb } = {}) {
  if (!_dust) {
    const [c, g] = cnv(128);
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    _dust = new THREE.CanvasTexture(c);
  }
  const r = rng(seed);
  const g = new THREE.Group();
  const P = [];
  for (let i = 0; i < count; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: _dust, color, transparent: true, depthWrite: false, opacity: 0 }));
    g.add(s);
    const a = r() * Math.PI * 2;
    P.push({ s, d: V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(spread * (0.4 + r() * 0.8)), h: rise * (0.3 + r()), sz: size * (0.5 + r()), rot: r() * 6, delay: r() * 0.15 });
  }
  g.update = (t) => {
    for (const p of P) {
      const tt = t - p.delay;
      if (tt <= 0) { p.s.visible = false; continue; }
      p.s.visible = true;
      const k = 1 - Math.exp(-tt * 3.2);
      p.s.position.set(p.d.x * k, p.h * k + p.sz * 0.3, p.d.z * k);
      p.s.scale.setScalar(p.sz * (0.4 + k * 1.4));
      p.s.material.rotation = p.rot + tt * 0.3;
      p.s.material.opacity = 0.75 * Math.min(1, tt * 8) * Math.max(0, 1 - tt / life);
    }
  };
  g.update(-1);
  return g;
}

// ---------------- people in street clothes ----------------
export function person({ shirt = 0xe07a2f, pants = 0x2c4a7a, shoes = 0x2a2522, hair = null } = {}) {
  const h = makeHuman('casual');
  const M = materials();
  const shirtM = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.85, bumpMap: M.cloth.bumpMap, bumpScale: 1.2 });
  const pantsM = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.9, bumpMap: M.cloth.bumpMap, bumpScale: 1.5 });
  const shoeM = new THREE.MeshStandardMaterial({ color: shoes, roughness: 0.5 });
  const legRoots = [h.j.lHip, h.j.rHip];
  const ankles = [h.j.lAn, h.j.rAn];
  const under = (o, roots) => { for (let p = o; p; p = p.parent) if (roots.includes(p)) return true; return false; };
  h.root.traverse(o => {
    if (!o.isMesh) return;
    if (under(o, ankles)) {
      if (o.material === M.skin) {
        const g = o.geometry.parameters || {};
        if (g.radius !== undefined && g.radius < 0.012) o.visible = false; // toes
        else o.material = shoeM;
      } else if (o.material === M.cloth) o.material = pantsM;
      return;
    }
    if (o.material === M.cloth) o.material = under(o, legRoots) ? pantsM : shirtM;
  });
  if (hair) {
    const hm = M.hair.clone(); hm.color.set(hair);
    h.root.traverse(o => { if (o.isMesh && o.material === M.hair) o.material = hm; });
  }
  return h;
}
