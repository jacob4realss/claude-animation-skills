// Episode props: blocky dogs, the pet rock with googly eyes, leashes, a squirrel, ball, clipboard.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { plastic } from './chars.js';

const rb = (w, h, d, r, mat, seg = 2) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, r), mat);
const at = (m, x, y, z, rx = 0, ry = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; };
const shadow = g => { g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; };
const ink = new THREE.MeshStandardMaterial({ color: 0x15131a, roughness: 0.3 });

// ---------------- dog ----------------
// faces +z. o: { body, ears, size, spots, fluffy, shades, tail }
export function dog(o = {}) {
  o = { body: 0xd9a25f, ear: null, size: 1, spots: false, fluffy: false, shades: false, collar: 0xe8323c, ...o };
  const g = new THREE.Group(); const B = new THREE.Group(); g.add(B); B.scale.setScalar(o.size);
  const M = plastic(o.body, { roughness: 0.6, clearcoat: 0.2 }), E = plastic(o.ear ?? new THREE.Color(o.body).multiplyScalar(0.7).getHex(), { roughness: 0.6 });
  const torso = new THREE.Group(); torso.position.y = 0.42; B.add(torso);
  torso.add(rb(0.34, 0.3, 0.62, 0.1, M, 3));
  if (o.fluffy) for (const [x, y, z] of [[0, 0.12, 0.2], [0, 0.12, -0.15], [0.12, 0.05, 0], [-0.12, 0.05, 0]]) torso.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), M), x, y, z));
  if (o.spots) for (const [x, y, z] of [[0.171, 0.05, 0.1], [-0.171, -0.02, -0.15], [0.171, -0.05, -0.18], [0.08, 0.151, 0.0]]) torso.add(at(rb(0.02, 0.1, 0.1, 0.01, ink), x, y, z, 0, 0, Math.abs(y) > 0.14 ? Math.PI / 2 : 0));
  const neck = new THREE.Group(); neck.position.set(0, 0.12, 0.28); torso.add(neck);
  neck.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 20), plastic(o.collar)), 0, 0.02, 0.02, Math.PI / 2 - 0.4, 0, 0));
  const head = new THREE.Group(); head.position.set(0, 0.14, 0.08); neck.add(head);
  head.add(rb(0.3, 0.28, 0.28, 0.09, M, 3));
  head.add(at(rb(0.18, 0.13, 0.16, 0.05, M), 0, -0.05, 0.18));
  head.add(at(rb(0.08, 0.06, 0.05, 0.02, ink), 0, -0.0, 0.265));
  const eyes = [];
  for (const s of [-1, 1]) {
    const ear = new THREE.Group(); ear.position.set(s * 0.15, 0.1, -0.02); head.add(ear);
    ear.add(at(rb(0.06, 0.2, 0.12, 0.03, E), s * 0.02, -0.08, 0)); ear.userData.s = s;
    eyes.push(at(new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), ink), s * 0.075, 0.04, 0.142));
    head.userData['ear' + (s > 0 ? 'L' : 'R')] = ear;
  }
  eyes.forEach(e => head.add(e));
  if (o.shades) {
    const sh = new THREE.Group(); sh.position.set(0, 0.045, 0.148); head.add(sh);
    for (const s of [-1, 1]) sh.add(at(rb(0.11, 0.075, 0.02, 0.02, ink), s * 0.07, 0, 0.005));
    sh.add(at(rb(0.3, 0.02, 0.02, 0.008, ink), 0, 0.03, 0));
    g.userData.shades = sh;
  }
  const legs = [];
  for (const [x, z] of [[0.11, 0.21], [-0.11, 0.21], [0.11, -0.21], [-0.11, -0.21]]) {
    const hip = new THREE.Group(); hip.position.set(x, -0.08, z); torso.add(hip);
    hip.add(at(rb(0.1, 0.36, 0.1, 0.035, M), 0, -0.17, 0)); hip.add(at(rb(0.11, 0.05, 0.14, 0.02, E), 0, -0.34, 0.02));
    legs.push(hip);
  }
  const tail = new THREE.Group(); tail.position.set(0, 0.1, -0.3); torso.add(tail);
  tail.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.24, 8), M), 0, 0.11, -0.02, -0.4, 0, 0));
  Object.assign(g.userData, { torso, neck, head, legs, tail, eyes });
  // gait: phase in cycles; run 0..1; sit 0..1; look = [yaw, pitch]; wag 0..1
  g.pose = ({ phase = 0, run = 0, sit = 0, look = [0, 0], wag = 0.5, t = 0, tremble = 0, earUp = 0 } = {}) => {
    const a = phase * Math.PI * 2, sw = run * 0.8;
    legs[0].rotation.x = Math.sin(a) * sw; legs[3].rotation.x = Math.sin(a) * sw;
    legs[1].rotation.x = -Math.sin(a) * sw; legs[2].rotation.x = -Math.sin(a) * sw;
    torso.position.y = 0.42 + Math.abs(Math.cos(a)) * 0.05 * run - sit * 0.17 + Math.sin(t * 40) * 0.005 * tremble;
    torso.rotation.x = -sit * 0.55 + Math.sin(a * 2) * 0.03 * run;
    if (sit > 0) { legs[2].rotation.x = -1.2 * sit; legs[3].rotation.x = -1.2 * sit; legs[0].rotation.x = 0.55 * sit; legs[1].rotation.x = 0.55 * sit; }
    neck.rotation.set(sit * 0.5 + look[1], look[0], 0);
    tail.rotation.set(sit * 0.6, 0, Math.sin(t * 18) * 0.6 * wag);
    for (const k of ['earL', 'earR']) { const e = head.userData[k]; e.rotation.z = e.userData.s * (0.15 + earUp * 0.9 + Math.abs(Math.cos(a)) * 0.2 * run); }
  };
  g.pose();
  return shadow(g);
}

// ---------------- the rock ----------------
export function rock() {
  const g = new THREE.Group();
  const geo = new THREE.DodecahedronGeometry(0.2, 1); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = 1 + 0.08 * Math.sin(x * 23 + y * 7) + 0.06 * Math.cos(z * 17 - x * 5); p.setXYZ(i, x * n * 1.15, y * n * 0.8, z * n); }
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x8d8f96, roughness: 0.95, flatShading: true }));
  body.position.y = 0.15; g.add(body);
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * 0.075, 0.22, 0.18); e.rotation.x = -0.15; g.add(e);
    e.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.02, 24), plastic(0xffffff)), 0, 0, 0, Math.PI / 2));
    const pupil = at(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.022, 18), ink), 0, -0.01, 0.004, Math.PI / 2); e.add(pupil);
    eyes.push(pupil);
  }
  // pupils roll loose like real googly eyes; look = [x, y] in -1..1
  g.look = (lx = 0, ly = -0.4, t = 0, jiggle = 0) => eyes.forEach((pp, k) => {
    const jx = Math.sin(t * 31 + k * 2) * jiggle, jy = Math.cos(t * 27 + k) * jiggle;
    pp.position.x = THREE.MathUtils.clamp(lx * 0.026 + jx * 0.02, -0.028, 0.028); pp.position.y = THREE.MathUtils.clamp(ly * 0.026 + jy * 0.02, -0.028, 0.028);
  });
  g.look();
  g.userData.collar = new THREE.Vector3(0, 0.3, -0.02);
  return shadow(g);
}

// ---------------- leash: a sagging tube rebuilt each frame ----------------
export function leash(color = 0xe8323c) {
  const mat = plastic(color, { roughness: 0.6 });
  const m = new THREE.Mesh(new THREE.BufferGeometry(), mat); m.castShadow = true;
  m.set = (a, b, slack = 0.25) => {
    const mid = a.clone().lerp(b, 0.5); mid.y -= slack * a.distanceTo(b) * 0.35;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    m.geometry.dispose(); m.geometry = new THREE.TubeGeometry(curve, 24, 0.012, 6);
  };
  return m;
}

// ---------------- squirrel ----------------
export function squirrel() {
  const g = new THREE.Group(); const B = new THREE.Group(); g.add(B);
  const M = plastic(0xa8622e, { roughness: 0.7 }), L = plastic(0xf0d2a8, { roughness: 0.7 });
  B.add(at(rb(0.14, 0.14, 0.24, 0.06, M, 3), 0, 0.12, 0));
  B.add(at(rb(0.1, 0.06, 0.16, 0.03, L), 0, 0.07, 0.02));
  const head = new THREE.Group(); head.position.set(0, 0.22, 0.12); B.add(head);
  head.add(rb(0.12, 0.11, 0.12, 0.05, M, 3));
  for (const s of [-1, 1]) { head.add(at(rb(0.03, 0.05, 0.02, 0.01, M), s * 0.04, 0.07, -0.02)); head.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), ink), s * 0.035, 0.015, 0.06)); }
  const tail = new THREE.Group(); tail.position.set(0, 0.16, -0.12); B.add(tail);
  for (let k = 0; k < 5; k++) tail.add(at(rb(0.11, 0.11, 0.09, 0.05, M, 3), 0, 0.05 + k * 0.07, -0.05 - Math.sin(k / 4 * Math.PI) * 0.1 + k * 0.02));
  const feet = [];
  for (const [x, z] of [[0.05, 0.08], [-0.05, 0.08], [0.05, -0.08], [-0.05, -0.08]]) { const f = at(rb(0.04, 0.08, 0.05, 0.015, M), x, 0.04, z); B.add(f); feet.push(f); }
  g.pose = (phase = 0, run = 1, perk = 0, t = 0) => {
    const a = phase * Math.PI * 2;
    B.position.y = Math.max(0, Math.sin(a)) * 0.08 * run; B.rotation.x = Math.cos(a) * 0.15 * run - perk * 0.6;
    tail.rotation.x = 0.2 + Math.sin(a) * 0.3 * run + perk * 0.4; head.rotation.x = perk * 0.5 + Math.sin(t * 9) * 0.05 * perk;
    feet.forEach((f, k) => f.position.y = 0.04 + Math.max(0, Math.sin(a + (k < 2 ? 0 : Math.PI))) * 0.04 * run);
  };
  g.pose(0, 0);
  return shadow(g);
}
export function ball() { return shadow(new THREE.Mesh(new THREE.SphereGeometry(0.07, 18, 12), plastic(0xd8f23c, { roughness: 0.6 }))); }
export function clipboard() {
  const g = new THREE.Group();
  g.add(rb(0.24, 0.32, 0.02, 0.01, plastic(0x8a5a32)));
  g.add(at(rb(0.2, 0.26, 0.005, 0.002, plastic(0xffffff)), 0, -0.01, 0.012));
  g.add(at(rb(0.1, 0.03, 0.03, 0.01, new THREE.MeshStandardMaterial({ color: 0xbfc5cc, metalness: 0.9, roughness: 0.3 })), 0, 0.15, 0.012));
  return shadow(g);
}
// sparkle sprite (sunglasses glint)
export function glint() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128); x.fillStyle = '#fff'; x.fillRect(61, 0, 6, 128); x.fillRect(0, 61, 128, 6);
  return new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, toneMapped: false }));
}
