// A living world for Ep. 2: clouds, trees in the wind, birds, traffic, passers-by, the cargo plane,
// a generic airliner and a better bush. Every animated piece has update(t) that depends only on t.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng } from './textures.js';
import { makeCar } from './city.js';
import { makeDash } from './avatar.js';
import { track, walkOn } from './motion.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const shadowAll = o => { o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };

// ---------------- clouds ----------------
let _cloudTex;
function cloudTex() {
  if (_cloudTex) return _cloudTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); const r = rng(3);
  for (let i = 0; i < 26; i++) {
    const x = 50 + r() * 156, y = 90 + r() * 90 - (Math.abs(x - 128) < 50 ? 30 : 0), rad = 26 + r() * 40;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  }
  // a soft grey underside
  const sh = g.createLinearGradient(0, 120, 0, 220); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(70,90,120,0.25)');
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = sh; g.fillRect(0, 0, 256, 256);
  _cloudTex = new THREE.CanvasTexture(c); _cloudTex.colorSpace = THREE.SRGBColorSpace;
  return _cloudTex;
}
// a field of cloud billboards: box [x0,x1] [y0,y1] [z0,z1]; drift = metres/s along +x; rise = metres/s along +y (for falls)
export function clouds(scene, { n = 40, box = [[-300, 300], [60, 120], [-400, 100]], size = [40, 90], drift = 2, seed = 1, opacity = 0.95 } = {}) {
  const r = rng(seed), g = new THREE.Group(), C = [];
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex(), transparent: true, depthWrite: false, opacity, fog: true }));
    const sz = size[0] + r() * (size[1] - size[0]);
    s.scale.set(sz * (1.4 + r() * 0.8), sz, 1); s.material.rotation = (r() - .5) * 0.2;
    const p = [box[0][0] + r() * (box[0][1] - box[0][0]), box[1][0] + r() * (box[1][1] - box[1][0]), box[2][0] + r() * (box[2][1] - box[2][0])];
    g.add(s); C.push({ s, p });
  }
  const W = box[0][1] - box[0][0];
  g.update = (t, rise = 0) => {
    for (const { s, p } of C) {
      let x = p[0] + drift * t; x = box[0][0] + (((x - box[0][0]) % W) + W) % W;
      s.position.set(x, p[1] + rise, p[2]);
    }
  };
  g.update(0); scene.add(g);
  return g;
}
// a sea of clouds seen from above: a big soft plane plus billboards
export function cloudSea(scene, y = -40) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); const r = rng(9);
  g.fillStyle = '#dfe9f5'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 400; i++) { const x = r() * 512, y2 = r() * 512, rad = 10 + r() * 40; const gr = g.createRadialGradient(x, y2, 0, x, y2, rad); gr.addColorStop(0, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y2, rad, 0, 7); g.fill(); }
  for (let i = 0; i < 160; i++) { const x = r() * 512, y2 = r() * 512, rad = 8 + r() * 30; const gr = g.createRadialGradient(x, y2, 0, x, y2, rad); gr.addColorStop(0, 'rgba(150,170,200,0.25)'); gr.addColorStop(1, 'rgba(150,170,200,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y2, rad, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ map: t, roughness: 1, fog: true }));
  m.rotation.x = -Math.PI / 2; m.position.y = y; scene.add(m);
  m.update = (tt, speed = 60) => { t.offset.x = (tt * speed) / 4000 * 6; };
  return m;
}

// ---------------- trees that sway ----------------
export function tree(seed = 1, h = 4) {
  const r = rng(seed), g = new THREE.Group();
  const bark = new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 0.9 });
  const leafCols = [0x4f9a43, 0x66b04f, 0x3f8538];
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, h * 0.55, 8), bark); trunk.position.y = h * 0.27; g.add(trunk);
  const crown = new THREE.Group(); crown.position.y = h * 0.55; g.add(crown);
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5 + r() * 0.5, 1), new THREE.MeshStandardMaterial({ color: leafCols[i % 3], roughness: 0.85, flatShading: true }));
    m.position.set((r() - .5) * 1.4, r() * 1.4, (r() - .5) * 1.4); crown.add(m);
  }
  shadowAll(g);
  const ph = r() * 6;
  g.update = (t, wind = 1) => {
    crown.rotation.z = (Math.sin(t * 1.3 + ph) * 0.03 + Math.sin(t * 3.1 + ph * 2) * 0.012) * wind;
    crown.rotation.x = Math.sin(t * 1.1 + ph * 1.7) * 0.02 * wind;
    crown.children.forEach((m, i) => { m.rotation.y = Math.sin(t * 2 + i) * 0.05 * wind; });
  };
  return g;
}

// ---------------- birds ----------------
export function birds(scene, { n = 7, start = V(-40, 22, -30), dir = V(1, 0.02, 0.1), speed = 9, seed = 4 } = {}) {
  const r = rng(seed), g = new THREE.Group(), B = [];
  const mat = new THREE.MeshStandardMaterial({ color: 0x2b2f38, roughness: 0.8, side: THREE.DoubleSide });
  for (let i = 0; i < n; i++) {
    const b = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), mat); body.scale.set(1.6, 0.7, 0.7); b.add(body);
    const wings = [];
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.18), mat); w.geometry.translate(0.25, 0, 0); const piv = new THREE.Group(); piv.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; piv.add(w); b.add(piv); wings.push([piv, s]); }
    g.add(b); B.push({ b, wings, off: V((r() - .5) * 2 - i * 0.9, (r() - .5) * 1.2, (i % 2 ? 1 : -1) * i * 0.6), ph: r() * 6 });
  }
  const d = dir.clone().normalize();
  g.update = (t) => {
    for (const { b, wings, off, ph } of B) {
      b.position.copy(start).addScaledVector(d, speed * t).add(off).add(V(0, Math.sin(t * 1.5 + ph) * 0.3, 0));
      b.lookAt(b.position.clone().add(d)); b.rotateY(-Math.PI / 2);
      const flap = Math.sin(t * 11 + ph) * 0.7;
      for (const [w, s] of wings) w.rotation.x = s * flap;
    }
  };
  g.update(0); scene.add(g);
  return g;
}

// ---------------- traffic on the road (z lane), wraps around ----------------
export function traffic(scene, { lanes = [[6.2, 1], [9.6, -1]], n = 4, speed = 9, span = 90, seed = 6 } = {}) {
  const r = rng(seed), cols = [0xe5443a, 0xf2c14e, 0x3f8cff, 0xf2f2f2, 0x2bb3a0, 0x8a5cd6], cars = [];
  for (const [z, dir] of lanes) for (let i = 0; i < n; i++) {
    const c = makeCar(cols[Math.floor(r() * cols.length)]); c.rotation.y = dir > 0 ? 0 : Math.PI; scene.add(c);
    cars.push({ c, z, dir, x0: -span / 2 + (i + r() * 0.5) * span / n, v: speed * (0.85 + r() * 0.3) });
  }
  return { update: (t) => { for (const k of cars) { let x = k.x0 + k.dir * k.v * t; x = -span / 2 + (((x + span / 2) % span) + span) % span; k.c.position.set(x, -0.12, k.z); } } };
}

// ---------------- passers-by: other avatars on planted-foot walks ----------------
export function passersby(scene, { paths = [[-12, 12, 1.6, 0.9], [14, -14, 0.4, 1.1], [-20, 6, 2.2, 1.0]], seed = 8 } = {}) {
  const palette = [[0xe5443a, 0x2c3e66, 0x2a1a10], [0x8a5cd6, 0x3a3a44, 0x111111], [0xf2c14e, 0x2f5d50, 0x6b3b1c], [0x3f8cff, 0x444444, 0xc9a26a]];
  const P = paths.map(([x0, x1, z, speed], i) => {
    const [shirt, pants, hair] = palette[(i + seed) % palette.length];
    const h = makeDash({ shirt, pants, hair, skin: [0xf4c9a0, 0xd9a27a, 0x8d5b3d, 0xf1d1b5][i % 4], accent: 0xffffff });
    scene.add(h.root);
    const len = Math.abs(x1 - x0), tr = track([[0, 0], [len / speed, len]]);
    return { h, x0, x1, z, tr, dir: Math.sign(x1 - x0), len, speed };
  });
  return {
    update: (t) => {
      for (const p of P) {
        const tt = (t % (p.len / p.speed));
        p.h.setPose(walkOn(p.tr, tt + 0.5));
        p.h.root.position.set(p.x0 + p.dir * p.tr.d(tt + 0.5), 0, p.z);
        p.h.root.rotation.y = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        p.h.setFace('neutral');
      }
    },
  };
}

// ---------------- cargo plane (generic, no markings) ----------------
const paint = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.4, metalness: 0.2, clearcoat: 0.5, ...o });
export function cargoPlane() {
  const g = new THREE.Group(), body = paint(0x9aa7b4), dark = paint(0x3b4652), glass = paint(0x1b2735, { roughness: 0.1 });
  // fuselage along +z (nose at +z)
  const fus = new THREE.Mesh(new THREE.CapsuleGeometry(2.0, 16, 12, 24), body); fus.rotation.x = Math.PI / 2; g.add(fus);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(2.0, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), body); nose.rotation.x = Math.PI / 2; nose.position.z = 8; g.add(nose);
  const cock = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.6, 1.4, 3, 0.2), glass); cock.position.set(0, 1.1, 9.0); cock.rotation.x = -0.35; g.add(cock);
  // high wing + 4 turboprops
  const wing = new THREE.Mesh(new RoundedBoxGeometry(34, 0.35, 3.6, 3, 0.15), body); wing.position.set(0, 1.9, 2); g.add(wing);
  const props = [];
  for (const x of [-11, -5.5, 5.5, 11]) {
    const n = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 3, 8, 16), dark); n.rotation.x = Math.PI / 2; n.position.set(x, 1.4, 3.6); g.add(n);
    const hub = new THREE.Group(); hub.position.set(x, 1.4, 5.8); g.add(hub);
    for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.4, 0.06), dark); b.rotation.z = k * Math.PI / 2; b.position.y = 0; hub.add(b); }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.25, 32), new THREE.MeshBasicMaterial({ color: 0x9aa7b4, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })); hub.add(disc);
    props.push(hub);
  }
  // tail: upswept with an open ramp at the back
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.0, 7, 24, 1, true), body); tail.rotation.x = Math.PI / 2 - 0.12; tail.position.set(0, 0.7, -11.5); g.add(tail);
  const fin = new THREE.Mesh(new RoundedBoxGeometry(0.35, 6, 4.2, 3, 0.15), body); fin.position.set(0, 4.5, -13.5); fin.rotation.x = -0.35; g.add(fin);
  const stab = new THREE.Mesh(new RoundedBoxGeometry(13, 0.3, 2.6, 3, 0.1), body); stab.position.set(0, 3.1, -14); g.add(stab);
  const ramp = new THREE.Mesh(new RoundedBoxGeometry(3.0, 0.2, 4.2, 2, 0.08), dark); ramp.position.set(0, -1.6, -12.6); ramp.rotation.x = 0.35; g.add(ramp);
  shadowAll(g);
  g.update = (t) => { props.forEach((p, i) => { p.rotation.z = t * 37 + i; }); g.rotation.z = Math.sin(t * 0.7) * 0.03; g.position.y = Math.sin(t * 1.1) * 0.25; };
  return g;
}
// the inside of the hold, looking aft out of the open ramp. Floor at y=0, ramp edge at z=-6.
export function cargoHold(scene) {
  const g = new THREE.Group();
  const wall = new THREE.MeshStandardMaterial({ color: 0x5f6b77, roughness: 0.7, side: THREE.BackSide });
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 12, 24, 1, true, 0, Math.PI * 2), wall);
  shell.rotation.x = Math.PI / 2; shell.position.set(0, 1.3, 0); g.add(shell);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 12), new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.6, metalness: 0.4 }));
  floor.rotation.x = -Math.PI / 2; g.add(floor);
  const rib = new THREE.MeshStandardMaterial({ color: 0x7c8894, roughness: 0.5, metalness: 0.5 });
  for (let z = -5; z <= 5; z += 1.2) { const r = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.05, 6, 32, Math.PI * 1.25), rib); r.position.set(0, 1.3, z); r.rotation.z = -Math.PI * 0.125 + Math.PI / 2 - Math.PI * 0.5; g.add(r); }
  for (const x of [-1.2, 1.2]) for (let z = -5; z < 5; z += 0.3) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.15), rib); d.position.set(x, 0.01, z); g.add(d); }
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 3.5), new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.6, metalness: 0.4 }));
  ramp.position.set(0, -0.15, -7.6); ramp.rotation.x = -0.12; g.add(ramp);
  // safety strap lines and a red light
  const strapM = new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.6 });
  for (const x of [-1.5, 1.5]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 10), strapM); s.position.set(x, 1.6, 0); g.add(s); }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff3b30 })); lamp.position.set(-1.4, 2.6, -4.6); g.add(lamp);
  const pl = new THREE.PointLight(0xff3b30, 0.6, 4); pl.position.copy(lamp.position); g.add(pl);
  g.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  scene.add(g);
  return g;
}

// ---------------- a generic airliner (no livery) ----------------
export function airliner() {
  const g = new THREE.Group(), w = paint(0xf3f5f7), grey = paint(0xb9c3cc), dark = paint(0x2d3640);
  const fus = new THREE.Mesh(new THREE.CapsuleGeometry(1.9, 30, 12, 24), w); fus.rotation.x = Math.PI / 2; g.add(fus);
  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(1.91, 30, 12, 24, 0), grey); belly.rotation.x = Math.PI / 2; belly.scale.set(1, 1, 0.5); belly.position.y = -0.95; g.add(belly);
  const wing = new THREE.Mesh(new RoundedBoxGeometry(34, 0.4, 5, 3, 0.15), grey); wing.position.set(0, -0.9, 1); wing.rotation.y = 0; g.add(wing);
  for (const x of [-7, 7]) { const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.9, 2.6, 8, 16), dark); e.rotation.x = Math.PI / 2; e.position.set(x, -1.9, 3); g.add(e); }
  const fin = new THREE.Mesh(new RoundedBoxGeometry(0.35, 7, 5, 3, 0.15), w); fin.position.set(0, 4.4, -15); fin.rotation.x = -0.4; g.add(fin);
  const stab = new THREE.Mesh(new RoundedBoxGeometry(12, 0.3, 3, 3, 0.1), grey); stab.position.set(0, 0.6, -16); g.add(stab);
  // window line
  const win = new THREE.MeshBasicMaterial({ color: 0x20303f });
  for (let z = -12; z < 12; z += 0.9) for (const s of [-1, 1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.42), win); q.position.set(s * 1.905, 0.5, z); q.rotation.y = s * Math.PI / 2; g.add(q); }
  shadowAll(g);
  return g;
}

// ---------------- a fuller bush (many small leaves on a few branches) ----------------
export function bush(seed = 7) {
  const r = rng(seed), g = new THREE.Group();
  const twig = new THREE.MeshStandardMaterial({ color: 0x6a4a30, roughness: 0.9 });
  const cols = [0x3f8a3a, 0x52a046, 0x2f7431, 0x66b552].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, side: THREE.DoubleSide }));
  const leafG = new THREE.CircleGeometry(0.045, 6); leafG.scale(1, 1.7, 1);
  const branches = [];
  for (let i = 0; i < 11; i++) {
    const br = new THREE.Group(); const a = i / 11 * Math.PI * 2 + r() * 0.4;
    br.rotation.set(Math.cos(a) * (0.5 + r() * 0.4), 0, Math.sin(a) * (0.5 + r() * 0.4)); g.add(br);
    const len = 0.6 + r() * 0.35;
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.018, len, 6), twig); stick.position.y = len / 2; br.add(stick);
    for (let k = 0; k < 70; k++) {
      const m = new THREE.Mesh(leafG, cols[Math.floor(r() * 4)]);
      const y = len * (0.3 + r() * 0.75), rad = 0.05 + r() * 0.22;
      const b = r() * Math.PI * 2; m.position.set(Math.cos(b) * rad, y, Math.sin(b) * rad);
      m.rotation.set(r() * 3, r() * 3, r() * 3); br.add(m);
    }
    branches.push({ br, ph: r() * 6, base: br.rotation.clone() });
  }
  shadowAll(g);
  // wind sway + a shove where something falls through (hitT in seconds, hitPos world)
  g.update = (t, hitT = 1e9, strength = 1) => {
    for (const { br, ph, base } of branches) {
      const shove = t > hitT ? Math.exp(-(t - hitT) * 5) * Math.sin((t - hitT) * 28 + ph) * 0.12 * strength : 0;
      br.rotation.x = base.x + Math.sin(t * 1.7 + ph) * 0.03 + shove;
      br.rotation.z = base.z + Math.cos(t * 1.3 + ph) * 0.03 + shove * 0.7;
    }
  };
  return g;
}

// floating dust/pollen motes in the light, drifting with the wind
export function motes(scene, { n = 80, box = [[-4, 4], [0.2, 3], [-3, 3]], seed = 3 } = {}) {
  const r = rng(seed), pos = new Float32Array(n * 3), base = [];
  for (let i = 0; i < n; i++) base.push([box[0][0] + r() * (box[0][1] - box[0][0]), box[1][0] + r() * (box[1][1] - box[1][0]), box[2][0] + r() * (box[2][1] - box[2][0]), r() * 6]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xfff6d8, size: 0.02, transparent: true, opacity: 0.7, depthWrite: false }));
  scene.add(pts);
  pts.update = (t) => { base.forEach(([x, y, z, p], i) => { pos[i * 3] = x + Math.sin(t * 0.4 + p) * 0.3 + t * 0.15; pos[i * 3 + 1] = y + Math.sin(t * 0.6 + p * 2) * 0.15; pos[i * 3 + 2] = z + Math.cos(t * 0.5 + p) * 0.2; }); geo.attributes.position.needsUpdate = true; };
  return pts;
}
