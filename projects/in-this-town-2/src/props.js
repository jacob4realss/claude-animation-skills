// Episode props: electric scooters, the heated seat, charging gear, finish tape, speed lines, dust.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { plastic, glowMat } from './chars.js';

const rb = (w, h, d, r, mat, seg = 2) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, r), mat);
const at = (m, x, y, z, rx = 0, ry = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; };
const shadow = g => { g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; };

// scooter: deck along +z (rider faces +z), stem at the front. Returns group with .spin(t) for the wheels.
export function scooter(color = 0x1fb5ff, light = 0x8ff6ff, { seat = false } = {}) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x2a2e38, metalness: 0.7, roughness: 0.35 });
  g.add(at(rb(0.26, 0.07, 0.95, 0.03, plastic(color)), 0, 0.13, 0));
  g.add(at(rb(0.27, 0.025, 0.9, 0.01, glowMat(light, 2.2)), 0, 0.09, 0));          // under-glow strip
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.05, 12), metal); stem.position.set(0, 0.66, 0.46); stem.rotation.x = -0.12; g.add(stem);
  g.add(at(rb(0.62, 0.05, 0.06, 0.02, metal), 0, 1.18, 0.53));
  for (const s of [-1, 1]) g.add(at(rb(0.12, 0.07, 0.08, 0.03, plastic(0x18181f)), s * 0.3, 1.18, 0.53));
  g.add(at(rb(0.16, 0.12, 0.08, 0.04, glowMat(0xfff6d0, 2.4)), 0, 1.02, 0.54));       // headlight
  const wheels = [];
  for (const z of [-0.42, 0.46]) {
    const w = new THREE.Group(); w.position.set(0, 0.1, z); g.add(w);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 24), plastic(0x15151a, { roughness: 0.8 })); tire.rotation.z = Math.PI / 2; w.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 12), glowMat(light, 1.6)); hub.rotation.z = Math.PI / 2; w.add(hub);
    wheels.push(w);
  }
  if (seat) { // Grandma's heated armchair seat
    const s = new THREE.Group(); s.position.set(0, 0.17, -0.18); g.add(s);
    s.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 10), metal), 0, 0.2, 0));
    s.add(at(rb(0.5, 0.12, 0.44, 0.05, plastic(0xb0365a, { roughness: 0.8, clearcoat: 0 })), 0, 0.44, 0));
    s.add(at(rb(0.5, 0.5, 0.1, 0.05, plastic(0xb0365a, { roughness: 0.8, clearcoat: 0 })), 0, 0.72, -0.2));
    for (const x of [-1, 1]) s.add(at(rb(0.08, 0.16, 0.4, 0.03, plastic(0xb0365a)), x * 0.27, 0.55, 0));
    const coil = []; for (let k = 0; k < 4; k++) { const c = rb(0.4, 0.02, 0.02, 0.008, glowMat(0xff5a1f, 2.4), 1); c.position.set(0, 0.51, -0.14 + k * 0.09); s.add(c); coil.push(c); }
    g.userData.coil = coil; g.userData.seat = s;
  }
  g.spin = (a) => wheels.forEach(w => w.rotation.x = a);
  return shadow(g);
}
// rising heat shimmer above the seat: wavy orange lines that drift up and fade
export function heatWaves(n = 5) {
  const g = new THREE.Group(), items = [];
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256; const x = cv.getContext('2d');
  x.strokeStyle = 'rgba(255,140,60,0.95)'; x.lineWidth = 9; x.lineCap = 'round'; x.beginPath();
  for (let y = 10; y < 246; y++) { const px = 32 + Math.sin(y / 22) * 16; y === 10 ? x.moveTo(px, y) : x.lineTo(px, y); } x.stroke();
  const tex = new THREE.CanvasTexture(cv);
  for (let k = 0; k < n; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.4), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); g.add(m); items.push(m); }
  g.update = (t, cam) => items.forEach((m, k) => { const u = ((t * 0.7 + k / n) % 1); m.position.set((k - (n - 1) / 2) * 0.12, u * 0.6, 0); m.material.opacity = Math.sin(Math.PI * u) * 0.9; if (cam) m.quaternion.copy(cam.quaternion); });
  return g;
}
export function mug() {
  const g = new THREE.Group();
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 16), plastic(0xffffff)), 0, 0, 0));
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.01, 16), plastic(0x6b3a1e)), 0, 0.046, 0));
  g.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 8, 16), plastic(0xffffff)), 0.055, 0, 0, 0, 0, 0));
  return g;
}
// charging station: a big power strip with cables running to each scooter
export function powerStrip(len = 5) {
  const g = new THREE.Group();
  g.add(at(rb(len, 0.12, 0.3, 0.04, plastic(0xf2f2f2)), 0, 0.06, 0));
  for (let k = 0; k < 6; k++) g.add(at(rb(0.2, 0.02, 0.14, 0.01, plastic(0x2a2d3a)), -len / 2 + 0.4 + k * (len - 0.8) / 5, 0.125, 0));
  g.add(at(rb(0.18, 0.03, 0.14, 0.01, glowMat(0xff3b3b, 2)), len / 2 - 0.2, 0.13, 0));
  return shadow(g);
}
export function cable(a, b, color = 0x22252e) {
  const mid = a.clone().lerp(b, 0.5); mid.y = Math.min(a.y, b.y) - 0.02;
  const curve = new THREE.CatmullRomCurve3([a, a.clone().lerp(mid, 0.5).setY(0.02), mid.setY(0.015), b.clone().lerp(mid, 0.5).setY(0.02), b]);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 30, 0.018, 6), plastic(color, { roughness: 0.7 }));
}
// finish line: posts, a banner and a tape that snaps in two
export function finishLine(width = 3.4) {
  const g = new THREE.Group();
  const post = plastic(0xffffff);
  for (const s of [-1, 1]) g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 12), post), 0, 1.3, s * width / 2));
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64; const x = cv.getContext('2d');
  for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * 16, j * 16, 16, 16); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.4, width), new THREE.MeshStandardMaterial({ map: tex })), 0, 2.45, 0));
  const line = new THREE.Mesh(new THREE.PlaneGeometry(0.25, width), new THREE.MeshStandardMaterial({ map: tex })); line.rotation.x = -Math.PI / 2; line.position.y = 0.008; g.add(line);
  const tapeM = new THREE.MeshStandardMaterial({ color: 0xff2d55, side: THREE.DoubleSide, roughness: 0.5 });
  const halves = [-1, 1].map(s => { const h = new THREE.Group(); h.position.set(0, 1.05, s * width / 2); const m = new THREE.Mesh(new THREE.PlaneGeometry(0.06, width / 2), tapeM); m.rotation.y = Math.PI / 2; m.rotation.z = Math.PI / 2; m.position.z = -s * width / 4; h.add(m); g.add(h); return h; });
  g.snap = (u) => halves.forEach((h, k) => { const s = k ? 1 : -1; h.rotation.x = s * (-Math.PI * 0.45) * u; h.rotation.y = 0.4 * u * s; h.position.y = 1.05 - 0.3 * u; });
  g.snap(0);
  return shadow(g);
}
// speed lines: thin bright streaks around a point, scrolled along -dir
export function speedLines(n = 14, seed = 3) {
  const g = new THREE.Group(), items = []; let s = seed;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < n; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.9 + R() * 0.8, 0.012, 0.012), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, toneMapped: false })); m.userData = { y: 0.2 + R() * 1.8, z: -0.6 + R() * 1.4, ph: R() }; g.add(m); items.push(m); }
  g.update = (t, speed = 1) => items.forEach(m => { const u = ((t * speed * 1.6 + m.userData.ph) % 1); m.position.set(1.8 - u * 3.6, m.userData.y, m.userData.z); m.material.opacity = Math.sin(Math.PI * u) * 0.8; });
  return g;
}
// dust puffs kicked up behind a runner: puff(i) spawns at times
export function dustCloud(n = 16) {
  const g = new THREE.Group(), items = [];
  const mat = new THREE.MeshStandardMaterial({ color: 0xe8d9bf, transparent: true, opacity: 0.8, roughness: 1, depthWrite: false });
  for (let k = 0; k < n; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), mat.clone()); g.add(m); items.push(m); }
  // spawn(k) = [time, x, z, vx, vz]
  g.update = (t, spawns) => items.forEach((m, k) => {
    const sp = spawns[k]; if (!sp || t < sp[0]) { m.visible = false; return; }
    const a = t - sp[0]; m.visible = a < 1.4;
    m.position.set(sp[1] + sp[3] * (1 - Math.exp(-a * 3)) / 3, 0.12 + a * 0.35, sp[2] + sp[4] * (1 - Math.exp(-a * 3)) / 3);
    m.scale.setScalar(0.6 + a * 2.2); m.material.opacity = Math.max(0, 0.75 * (1 - a / 1.4));
  });
  return g;
}
// "Z" sprites for a snoozing Grandma
export function zzz() {
  const g = new THREE.Group(), items = [];
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
  x.font = '900 110px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 12; x.strokeStyle = '#1d1a22'; x.strokeText('Z', 64, 68); x.fillStyle = '#ffffff'; x.fillText('Z', 64, 68);
  const tex = new THREE.CanvasTexture(cv);
  for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.18), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); g.add(m); items.push(m); }
  g.update = (t, cam) => items.forEach((m, k) => { const u = (t * 0.45 + k / 3) % 1; m.position.set(u * 0.35, u * 0.55, 0); m.scale.setScalar(0.6 + u * 0.9); m.material.opacity = Math.sin(Math.PI * u); if (cam) m.quaternion.copy(cam.quaternion); });
  return g;
}
