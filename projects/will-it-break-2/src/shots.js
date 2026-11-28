// Ep. 2 approval tests: (A) old character vs the new one, (B) baked phone-on-concrete, (C) baked phone-into-bush.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { kf, lerp, smooth, easeOut, easeIn, easeInOut, range, clamp, V, cam, place, shake } from './anim.js';
import { street, person, crackDecal, debris, label } from './city.js';
import { makeDash, walkPose, settle } from './avatar.js';
import { glowSprite } from './props.js';

const PC = await (await fetch('./src/baked/phone_concrete.json')).json();
const PB = await (await fetch('./src/baked/phone_bush.json')).json();

export const DURATION = 11.0;
export const CAPTIONS = [];          // captions/tags come from the Remotion layer
export const FADES = [];

const glide = t => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
function stage(makeStage, { fog = [0xa7c8ec, 30, 300] } = {}) {
  const scene = makeStage({ shadowSize: 3 });
  scene.traverse(o => { if (o.isMesh && o.material?.isShadowMaterial) o.visible = false; });
  scene.fog = new THREE.Fog(...fog);
  return scene;
}
function sunAt(scene, c, size = 3, dir = [-3, 6, 4]) {
  const k = scene.userData.key; k.target.position.copy(c); k.position.copy(c).add(V(...dir));
  const sc = k.shadow.camera; sc.left = sc.bottom = -size; sc.right = sc.top = size; sc.updateProjectionMatrix();
}
// baked sampler: position lerp + quaternion slerp at real time tr
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
function sample(d, tr, obj) {
  const f = clamp(tr / d.rec, 0, d.frames.length - 1.001), i = Math.floor(f), u = f - i;
  const A = d.frames[i], Bf = d.frames[i + 1];
  obj.position.set(lerp(A[0], Bf[0], u), lerp(A[1], Bf[1], u), lerp(A[2], Bf[2], u));
  _qa.set(A[3], A[4], A[5], A[6]); _qb.set(Bf[3], Bf[4], Bf[5], Bf[6]);
  obj.quaternion.copy(_qa).slerp(_qb, u);
  return lerp(d.speeds[i], d.speeds[i + 1], u);
}
// a phone that matches the baked box: x width, y thickness (screen on +y), z length
function makePhone() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.0716, 0.0078, 0.1476, 4, 0.0035),
    new THREE.MeshPhysicalMaterial({ color: 0x2b3440, metalness: 0.6, roughness: 0.3, clearcoat: 1 }));
  g.add(body);
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 256, 512); gr.addColorStop(0, '#3a6df0'); gr.addColorStop(1, '#a34bd6');
  x.fillStyle = gr; x.fillRect(0, 0, 256, 512);
  x.fillStyle = 'rgba(255,255,255,.85)'; x.font = '600 64px sans-serif'; x.textAlign = 'center'; x.fillText('9:41', 128, 120);
  for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) { x.fillStyle = 'rgba(255,255,255,.28)'; x.beginPath(); x.roundRect(22 + q * 56, 200 + r * 64, 44, 44, 11); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.142), new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.05, clearcoat: 1, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35 }));
  scr.rotation.x = -Math.PI / 2; scr.position.y = 0.0040; g.add(scr); g.screen = scr;
  const bump = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.002, 0.03, 2, 0.006), new THREE.MeshPhysicalMaterial({ color: 0x1b2028, metalness: .5, roughness: .3 }));
  bump.position.set(-0.016, -0.0048, -0.052); g.add(bump);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ============ A: old vs new character: walk in, stop, look up, react ============
function shotA({ makeStage }) {
  const scene = stage(makeStage);
  street(scene, { buildingsAcross: false });
  sunAt(scene, V(0, 1, 0), 3);
  const dash = makeDash();
  scene.add(dash.root);
  const c = cam(38);
  const STOP = 1.8, LOOK = 2.2, REACT = 2.75;
  return {
    scene, camera: c,
    update(t) {
      for (const [h, x, isDash] of [[dash, 0, true]]) {
        const w = 1 - smooth(range(t, STOP - 0.35, STOP + 0.05));   // walk amount eases out into the stop
        const dist = kf(t, [[0, 0], [STOP, 1.55]], x => x - x * x * x * 0.25 * (x > 0.7 ? 1 : 0));
        const p = walkPose(t * 1.45, w);
        const st = settle(t - STOP, 0.12, 10, 5);                      // overshoot after stopping
        const look = smooth(range(t, LOOK, LOOK + 0.35));
        const r = smooth(range(t, REACT, REACT + 0.18)), rel = smooth(range(t, REACT + 0.9, REACT + 1.4));
        const react = r * (1 - rel * 0.6);
        p.spine = [(p.spine?.[0] || 0) + st - 0.12 * react, p.spine?.[1] || 0, 0];
        p.neck = [-0.35 * look + 0.15 * react, 0, 0];
        p.head = [(p.head?.[0] || 0) - 0.3 * look, p.head?.[1] || 0, 0];
        // arms fly up on the shock, with follow-through
        const up = react + settle(t - REACT - 0.18, 0.25 * r, 12, 6);
        p.lSh = [lerp(p.lSh[0], -2.4, up), 0, lerp(p.lSh[2], 0.5, up)]; p.rSh = [lerp(p.rSh[0], -2.4, up), 0, lerp(p.rSh[2], -0.5, up)];
        p.lEl = [lerp(p.lEl[0], -0.6, up), 0, 0]; p.rEl = [lerp(p.rEl[0], -0.6, up), 0, 0];
        // a little hop back with squash on take-off and landing
        const hopT = t - REACT, hop = hopT > 0 && hopT < 0.36 ? 4 * (hopT / 0.36) * (1 - hopT / 0.36) * 0.12 : 0;
        p.drop = (p.drop || 0) + hop - 0.06 * Math.exp(-Math.abs(hopT - 0.36) * 14) * (hopT > 0 ? 1 : 0);
        if (isDash) p.squash = -0.06 * Math.exp(-Math.abs(hopT) * 18) * (hopT > -0.1 ? 1 : 0) + 0.05 * Math.exp(-Math.abs(hopT - 0.36) * 16);
        h.setPose(p);
        h.root.position.set(x, 0, -1.3 + dist - 0.12 * r * (hopT < 0.36 ? hopT / 0.36 : 1));
        h.root.rotation.y = 0;
        if (isDash) {
          const blink = Math.max(0, 1 - Math.abs(t - 1.0) / 0.06) + Math.max(0, 1 - Math.abs(t - 3.9) / 0.06);
          const name = t < LOOK ? 'happy' : t < REACT ? 'worried' : 'shock';
          dash.setFace(name, { blink: Math.min(1, blink), look: [0, t > LOOK ? -0.9 : 0] });
        } else h.setMouth(0.15 + 0.7 * react);
      }
      const k = glide(range(t, 0, 4.5));
      const s = shake(t, 0.4);
      const z = dash.root.position.z;
      place(c, [0.25 + s[0], lerp(1.2, 1.25, k) + s[1], z + lerp(3.6, 2.9, k)], [0, lerp(0.95, 1.05, k), z]);
      return { dof: { focus: 3.2, aperture: 0.002, maxblur: 0.006 }, bloom: 0.35 };
    },
  };
}

// ============ B: baked phone onto concrete, 4x slow motion, screen cracks on first contact ============
function shotB({ makeStage }) {
  const scene = stage(makeStage);
  street(scene, { buildingsAcross: false });
  sunAt(scene, V(0, 0, 0), 1.2);
  const p = makePhone(); scene.add(p);
  const crack = crackDecal(0.15, { seed: 21, glass: true, branches: 9 });
  crack.rotation.x = -Math.PI / 2; crack.position.set(0.01, 0.0042, 0.03); p.add(crack);
  const chips = debris(14, { seed: 4, size: 0.004, speed: 0.9, up: 0.6, shard: true, gravity: -9.8 });
  scene.add(chips);
  const c = cam(30); c.near = 0.005;
  const SLOW = 4, tc = PB && PC.contacts[0];
  return {
    scene, camera: c,
    update(t) {
      const tr = t / SLOW + 0.16;
      sample(PC, tr, p);
      crack.grow(tr < tc ? 0 : easeOut(range(tr - tc, 0, 0.05)));
      chips.position.set(PC.frames[Math.round(tc / PC.rec)][0], 0.004, PC.frames[Math.round(tc / PC.rec)][2]);
      chips.update((tr - tc));
      // low ground-level camera that eases after the phone
      const P = p.position;
      const k = glide(range(t, 0, 3.5));
      const s = shake(t, 0.2 + (tr > tc ? 2.5 * Math.exp(-(tr - tc) * 30) : 0));
      const lag = V(0, 0, 0); sample(PC, Math.max(0, tr - 0.06), { position: lag, quaternion: new THREE.Quaternion() });
      place(c, [lag.x + lerp(0.3, 0.22, k) + s[0] * 0.2, Math.max(0.05, lag.y * 0.5) + lerp(0.12, 0.07, k) + s[1] * 0.2, lag.z + lerp(0.36, 0.26, k)], [P.x, Math.max(0.004, P.y), P.z]);
      return { dof: { focus: c.position.distanceTo(P), aperture: 0.03, maxblur: 0.012 }, bloom: 0.4 };
    },
  };
}

// ============ C: baked phone into a bush, 3x slow motion ============
function makeBush() {
  const g = new THREE.Group();
  const leaf = new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 0.85, flatShading: true });
  const leaf2 = new THREE.MeshStandardMaterial({ color: 0x5aa84a, roughness: 0.85, flatShading: true });
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2, rr = 0.2 + r() * 0.42, y = 0.18 + r() * 0.62;
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09 + r() * 0.09, 0), r() < 0.5 ? leaf : leaf2);
    m.position.set(Math.cos(a) * rr * (1 - (y - 0.45) ** 2 * 1.2), y, Math.sin(a) * rr * 0.8);
    m.rotation.set(r() * 3, r() * 3, r() * 3); g.add(m);
  }
  const twig = new THREE.MeshStandardMaterial({ color: 0x6a4a30, roughness: 0.9 });
  for (let i = 0; i < 9; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 0.7, 6), twig); t.position.set((r() - .5) * 0.3, 0.32, (r() - .5) * 0.3); t.rotation.set((r() - .5) * 0.9, 0, (r() - .5) * 0.9); g.add(t); }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
function shotC({ makeStage }) {
  const scene = stage(makeStage);
  street(scene, { buildingsAcross: false });
  sunAt(scene, V(0, 0.4, 0), 1.5);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), new THREE.MeshStandardMaterial({ color: 0x5b4330, roughness: 1 }));
  soil.rotation.x = -Math.PI / 2; soil.position.y = 0.002; scene.add(soil);
  const bush = makeBush(); scene.add(bush);
  const p = makePhone(); scene.add(p);
  const c = cam(34);
  const SLOW = 3;
  return {
    scene, camera: c,
    update(t) {
      const tr = t / SLOW;
      sample(PB, tr, p);
      // leaves rustle where the phone passes (a damped shove, driven only by tr)
      const hit = clamp((tr - 0.18) / 0.1);
      bush.children.forEach((m, i) => { if (i < 46) m.position.y += 0; });
      bush.rotation.z = 0.04 * Math.sin((tr - 0.2) * 40) * Math.exp(-Math.max(0, tr - 0.2) * 6) * hit;
      bush.rotation.x = 0.03 * Math.sin((tr - 0.2) * 34) * Math.exp(-Math.max(0, tr - 0.2) * 6) * hit;
      const P = p.position;
      const k = glide(range(t, 0, 3));
      place(c, [lerp(1.3, 1.05, k), lerp(1.3, 0.75, k), lerp(1.6, 1.2, k)], [0, lerp(0.9, 0.35, k), 0]);
      return { dof: { focus: c.position.distanceTo(V(0, 0.4, 0)), aperture: 0.004, maxblur: 0.008 }, bloom: 0.35 };
    },
  };
}

export const SHOTS = [
  { start: 0, end: 4.5, build: shotA },
  { start: 4.5, end: 8.0, build: shotB, blur: 4 },
  { start: 8.0, end: DURATION + 1, build: shotC, blur: 2 },
];
