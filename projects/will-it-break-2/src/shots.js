// Will It Break? Ep. 2: would your phone survive falling out of a plane?
// Every falling/bouncing/breaking object plays back baked Rapier physics (src/baked). Slow motion is only
// ever applied as a stated factor (tags come from the Remotion layer at the same beats).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { BEATS as B } from './beats.js';
import { kf, lerp, smooth, easeOut, easeIn, easeInOut, range, clamp, V, cam, place, shake, ikArm } from './anim.js';
import { street, crackDecal, debris, cityBelow } from './city.js';
import { makeDash, DASH } from './avatar.js';
import { track, walkOn, idle, spring, blinkAt } from './motion.js';
import { clouds, cloudSea, tree, birds, traffic, passersby, cargoPlane, cargoHold, airliner, bush, motes } from './world.js';
import { EGG, MELON, eggPieces, melonPieces } from './frag.js';
import { rng } from './textures.js';

const load = async n => (await fetch(`./src/baked/${n}.json`)).json();
const [PC, PB, PP, PF, EB, MB, RACE] = await Promise.all(['phone_concrete', 'phone_bush', 'phone_pocket', 'phone_fall', 'egg_break', 'melon_break', 'race'].map(load));

export const DURATION = B.end;
export const CAPTIONS = [];   // captions, tags and readouts are drawn by the Remotion layer
export const FADES = [];

const glide = t => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
function stage(makeStage, { fog = [0xb4d2f0, 40, 420], size = 3 } = {}) {
  const scene = makeStage({ shadowSize: size });
  scene.traverse(o => { if (o.isMesh && o.material?.isShadowMaterial) o.visible = false; });
  if (fog) scene.fog = new THREE.Fog(...fog);
  return scene;
}
function sunAt(scene, c, size = 3, dir = [-3, 6, 4]) {
  const k = scene.userData.key; k.target.position.copy(c); k.position.copy(c).add(V(...dir));
  const sc = k.shadow.camera; sc.left = sc.bottom = -size; sc.right = sc.top = size; sc.updateProjectionMatrix();
}
// ---- baked playback ----
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
function frameAt(d, tr) { const f = clamp(tr / d.rec, 0, d.frames.length - 1.001); const i = Math.floor(f); return [i, f - i]; }
function sample(d, tr, obj, off = V(0, 0, 0)) {
  const [i, u] = frameAt(d, tr), A = d.frames[i], Bf = d.frames[i + 1];
  obj.position.set(lerp(A[0], Bf[0], u) + off.x, lerp(A[1], Bf[1], u) + off.y, lerp(A[2], Bf[2], u) + off.z);
  _qa.set(A[3], A[4], A[5], A[6]); _qb.set(Bf[3], Bf[4], Bf[5], Bf[6]); obj.quaternion.copy(_qa).slerp(_qb, u);
  return d.speeds ? lerp(d.speeds[i], d.speeds[i + 1], u) : 0;
}
function samplePieces(d, tr, whole, pieces, off) {
  const [i, u] = frameAt(d, tr), A = d.frames[i], Bf = d.frames[i + 1];
  const broken = A.length > 1;
  whole.visible = !broken; pieces.forEach(p => p.visible = broken);
  const set = (obj, a, b) => { obj.position.set(lerp(a[0], b[0], u) + off.x, lerp(a[1], b[1], u) + off.y, lerp(a[2], b[2], u) + off.z); _qa.set(a[3], a[4], a[5], a[6]); _qb.set(b[3], b[4], b[5], b[6]); obj.quaternion.copy(_qa).slerp(_qb, u); };
  if (!broken) set(whole, A[0], Bf.length === 1 ? Bf[0] : A[0]);
  else pieces.forEach((p, k) => set(p, A[k], Bf.length > 1 ? Bf[k] : A[k]));
}
// pre-impact extrapolation of a bake's first frame back in time (straight line at the bake's start velocity)
function before(d, dtBack, vy, obj, off) { sample(d, 0, obj, off); obj.position.y += -vy * dtBack; }

// ---- props ----
function makePhone({ lit = 0.35 } = {}) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new RoundedBoxGeometry(0.0716, 0.0078, 0.1476, 4, 0.0035), new THREE.MeshPhysicalMaterial({ color: 0x2b3440, metalness: 0.6, roughness: 0.3, clearcoat: 1 })));
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 256, 512); gr.addColorStop(0, '#3a6df0'); gr.addColorStop(1, '#a34bd6');
  x.fillStyle = gr; x.fillRect(0, 0, 256, 512); x.fillStyle = 'rgba(255,255,255,.9)'; x.font = '600 64px sans-serif'; x.textAlign = 'center'; x.fillText('9:41', 128, 120);
  for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) { x.fillStyle = 'rgba(255,255,255,.28)'; x.beginPath(); x.roundRect(22 + q * 56, 200 + r * 64, 44, 44, 11); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.05, clearcoat: 1, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: lit, color: 0xffffff });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.142), mat); scr.rotation.x = -Math.PI / 2; scr.position.y = 0.004; g.add(scr);
  g.screenMat = mat;
  const bump = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.002, 0.03, 2, 0.006), new THREE.MeshPhysicalMaterial({ color: 0x1b2028, metalness: .5, roughness: .3 }));
  bump.position.set(-0.016, -0.0048, -0.052); g.add(bump);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
const vcolHull = (pc, outerCol, innerCol) => {
  const pts = pc.outer.concat(pc.inner).map(p => new THREE.Vector3(...p));
  const geo = new ConvexGeometry(pts);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const R = Math.max(...pc.outer.map(p => Math.hypot(...p)));
  // colour by how close a vertex is to the original surface: outer = skin/rind, inner = flesh
  const surf = pc.outer.map(p => new THREE.Vector3(...p));
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    let dmin = 1e9; for (const s of surf) dmin = Math.min(dmin, v.distanceToSquared(s));
    const k = clamp(Math.sqrt(dmin) / (R * 0.08));
    const c = outerCol.clone().lerp(innerCol, k); col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  return geo;
};
function makeEgg() {
  const whole = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshPhysicalMaterial({ color: 0xf3e6d3, roughness: 0.55, clearcoat: 0.2 }));
  whole.scale.set(...EGG.radii); whole.castShadow = true;
  const pieces = eggPieces().map(pc => { const m = new THREE.Mesh(vcolHull(pc, new THREE.Color(0xf3e6d3), new THREE.Color(0xfffbf2)), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5 })); m.castShadow = true; return m; });
  return { whole, pieces };
}
let _rindTex;
function makeMelon() {
  if (!_rindTex) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#2f6b2a'; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 16; i++) { g.fillStyle = '#9bcf6a'; g.beginPath(); const x = i * 32; g.moveTo(x, 0); for (let y = 0; y <= 256; y += 16) g.lineTo(x + 8 + Math.sin(y * 0.09 + i) * 5, y); g.lineTo(x + 3, 256); g.closePath(); g.fill(); }
    _rindTex = new THREE.CanvasTexture(c); _rindTex.colorSpace = THREE.SRGBColorSpace;
  }
  const whole = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshPhysicalMaterial({ map: _rindTex, roughness: 0.3, clearcoat: 0.6 }));
  whole.scale.set(...MELON.radii); whole.rotation.x = Math.PI / 2; whole.castShadow = true;
  const wg = new THREE.Group(); wg.add(whole);
  const pieces = melonPieces().map(pc => { const m = new THREE.Mesh(vcolHull(pc, new THREE.Color(0x2f6b2a), new THREE.Color(0xf0465a)), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.45, clearcoat: 0.4 })); m.castShadow = true; return m; });
  return { whole: wg, pieces };
}
// liquid splash: droplets (ballistic, stop on the ground) + a spreading puddle
function splash(scene, { n = 60, color = 0xf0465a, speed = 3, up = 1.2, size = 0.012, puddle = 0.5, puddleColor = color, seed = 2 } = {}) {
  const r = rng(seed), g = new THREE.Group(), D = [];
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.92 });
  const sg = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < n; i++) {
    const s = new THREE.Mesh(sg, m); const a = r() * Math.PI * 2, sp = speed * (0.3 + r());
    D.push({ s, v: V(Math.cos(a) * sp, up * speed * (0.2 + r() * 0.8), Math.sin(a) * sp), sz: size * (0.4 + r()) }); g.add(s);
  }
  const pc = document.createElement('canvas'); pc.width = pc.height = 256; const pg = pc.getContext('2d');
  pg.fillStyle = '#' + new THREE.Color(puddleColor).getHexString();
  for (let i = 0; i < 26; i++) { const a = r() * 7, rr = 30 + r() * 70; pg.beginPath(); pg.arc(128 + Math.cos(a) * rr * 0.6, 128 + Math.sin(a) * rr * 0.6, 12 + r() * 40, 0, 7); pg.fill(); }
  const pt = new THREE.CanvasTexture(pc); pt.colorSpace = THREE.SRGBColorSpace;
  const pud = new THREE.Mesh(new THREE.PlaneGeometry(puddle, puddle), new THREE.MeshPhysicalMaterial({ map: pt, transparent: true, roughness: 0.05, clearcoat: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  pud.rotation.x = -Math.PI / 2; pud.position.y = 0.002; g.add(pud);
  g.update = (t) => {
    pud.visible = t > 0; pud.scale.setScalar(0.15 + 0.85 * (1 - Math.exp(-Math.max(0, t) * 4)));
    for (const d of D) {
      if (t <= 0) { d.s.visible = false; continue; }
      d.s.visible = true;
      const tl = 2 * d.v.y / 9.81, tt = Math.min(t, tl);
      const slide = Math.max(0, t - tl), k = tt + (1 - Math.exp(-slide * 6)) / 6 * 0.3;
      d.s.position.set(d.v.x * k, Math.max(d.sz * 0.4, d.v.y * tt - 4.9 * tt * tt), d.v.z * k);
      const flat = t > tl ? 0.35 : 1; d.s.scale.set(d.sz * (t > tl ? 1.5 : 1), d.sz * flat, d.sz * (t > tl ? 1.5 : 1));
    }
  };
  g.update(-1); scene.add(g);
  return g;
}

// ---- a lively street around Dash ----
function liveStreet(scene, { trees = [-6, -1.5, 4.5, 9], people = true, cars = true, flock = true } = {}) {
  const st = street(scene, { buildingsAcross: true });
  const T = trees.map((x, i) => { const tr = tree(i + 3, 4 + (i % 2)); tr.position.set(x, 0, 2.15); scene.add(tr); return tr; });
  const tf = cars ? traffic(scene) : null;
  const pb = people ? passersby(scene, { paths: [[-14, 14, -1.9, 0.95], [16, -16, 1.95, 1.15], [-22, 8, -2.4, 1.0]] }) : null;
  const bd = flock ? birds(scene, { start: V(-30, 14, -10), dir: V(1, 0.03, 0.2), speed: 7 }) : null;
  const cl = clouds(scene, { n: 22, box: [[-250, 250], [70, 120], [-350, -120]], drift: 1.5, seed: 11 });
  const mo = motes(scene, { box: [[-3, 3], [0.3, 2.6], [-1, 3]] });
  return { st, update: (t) => { T.forEach(x => x.update(t)); tf?.update(t); pb?.update(t); bd?.update(t); cl.update(t); mo.update(t); } };
}
const wpos = (o, l = V(0, 0, 0)) => { o.updateMatrixWorld(true); return o.localToWorld(l.clone()); };
const grip = (h, side = 'r') => wpos(h.j[side + 'Wr'], V(0, -0.07, 0.05));

// ===================== S1a: the cargo plane over a sea of clouds =====================
function s1a({ makeStage }) {
  const scene = stage(makeStage, { fog: [0xcfe2f6, 120, 1600] });
  sunAt(scene, V(0, 0, 0), 25, [-30, 60, 40]);
  const sea = cloudSea(scene, -70);
  const cl = clouds(scene, { n: 30, box: [[-400, 400], [-60, -20], [-600, 200]], size: [60, 130], drift: 0, seed: 2 });
  const hi = clouds(scene, { n: 8, box: [[-300, 300], [30, 60], [-500, -100]], size: [50, 90], drift: 0, seed: 5, opacity: 0.6 });
  const plane = cargoPlane(); scene.add(plane);
  const c = cam(40); c.far = 2000;
  return {
    scene, camera: c,
    update(t) {
      plane.update(t);
      sea.update(t, 70); cl.position.z = -((t * 70) % 800) + 200; cl.update(0); hi.position.z = -(t * 70) % 600; hi.update(0);
      const k = glide(range(t, 0, 3.0));
      const s = shake(t, 0.8);
      place(c, [lerp(-95, -72, k) + s[0] * 8, lerp(22, 12, k) + s[1] * 8, lerp(80, 38, k)], [0, lerp(-1, 0.5, k), lerp(-1, -3, k)]);
      return { dof: { focus: 25, aperture: 0.0004, maxblur: 0.004 }, bloom: 0.45 };
    },
  };
}

// ===================== S1b + S3: Dash at the open ramp =====================
function holdScene(makeStage) {
  const scene = stage(makeStage, { fog: [0xcfe2f6, 60, 1400] });
  cargoHold(scene);
  sunAt(scene, V(0, 1, -5), 4, [-2, 6, -8]);
  const sea = cloudSea(scene, -140);
  const cl = clouds(scene, { n: 24, box: [[-300, 300], [-120, -60], [-700, -40]], size: [50, 110], drift: 0, seed: 7 });
  const dash = makeDash(); scene.add(dash.root);
  return { scene, sea, cl, dash };
}
function s1b({ makeStage }) {
  const { scene, sea, cl, dash } = holdScene(makeStage);
  dash.root.position.set(0.15, 0, -5.0); dash.root.rotation.y = Math.PI;
  const p = makePhone(); scene.add(p);
  const c = cam(42); c.far = 2000;
  const TS = B.phoneSlip - B.s1b;
  return {
    scene, camera: c,
    update(t) {
      sea.update(t + 3, 70); cl.position.z = -(((t + 3) * 70) % 700); cl.update(0);
      // wind from the ramp: hair streams, body braces; he holds the phone up for a picture
      const gust = Math.sin(t * 7) * 0.5 + Math.sin(t * 13.3) * 0.3;
      const oops = smooth(range(t, TS, TS + 0.25));
      const pose = idle(t, { hair: [-0.12 + gust * 0.05, 0, gust * 0.04], spine: [0.05 + oops * 0.15, 0, 0], neck: [0.1 + oops * 0.2, 0, 0] });
      dash.setPose(pose);
      const hand = V(0.34, 1.3, -5.42).add(V(0, 0.02 * Math.sin(t * 3), 0)).lerp(V(0.38, 1.05, -5.62), oops);
      ikArm(dash, 'r', hand, V(0.9, 0.9, -4.6), V(0, 0, -1), DASH.upperArm, DASH.lowerArm);
      dash.setFace(t < TS ? 'grin' : 'shock', { blink: blinkAt(t), look: t < TS ? [0.3, 0.5] : [0.2, -0.9] });
      // the phone: held, then wind + gravity take it out of the ramp (tumbling)
      const gp = grip(dash);
      if (t < TS) { p.position.copy(gp); p.rotation.set(Math.PI / 2 - 0.2, 0.3, 0); }
      else {
        const u = t - TS;
        p.position.copy(gp).add(V(0.15 * u, -4.9 * u * u, -2.2 * u - 6 * u * u));
        p.rotation.set(Math.PI / 2 - 0.2 + u * 9, 0.3 + u * 4, u * 6);
      }
      const k = glide(range(t, 0, 2.1));
      const s = shake(t * 2, 0.9);
      place(c, [lerp(2.5, 2.2, k) + s[0], lerp(1.45, 1.4, k) + s[1], lerp(-3.7, -4.2, k)], [lerp(0.0, 0.1, k), lerp(1.15, 1.2, k), -5.3]);
      return { dof: { focus: c.position.distanceTo(V(0.2, 1.3, -5.2)), aperture: 0.004, maxblur: 0.008 }, bloom: 0.55, exposure: 1.05 };
    },
  };
}
function s3({ makeStage }) {
  const { scene, sea, cl, dash } = holdScene(makeStage);
  dash.root.position.set(-0.2, 0, -4.7); dash.root.rotation.y = Math.PI;
  const egg = makeEgg(); scene.add(egg.whole);
  const mel = makeMelon(); scene.add(mel.whole);
  const c = cam(42); c.far = 2000;
  const TT = B.toss - B.s3;
  return {
    scene, camera: c,
    update(t) {
      sea.update(t + 13, 70); cl.position.z = -(((t + 13) * 70) % 700); cl.update(0);
      // anticipation (lean back), then a two-handed underhand toss with follow-through
      const wind = smooth(range(t, TT - 0.55, TT - 0.1)), thr = smooth(range(t, TT - 0.1, TT + 0.12)), fol = spring(t, TT + 0.1, 0.12, 11, 6);
      const pose = idle(t, { spine: [-0.15 * wind + 0.35 * thr + fol, 0, 0], neck: [0.1 * thr, 0, 0], drop: -0.05 * wind + 0.02 * thr, hair: [0.1 * thr - 0.05 * wind + fol * 0.5, 0, 0] });
      dash.setPose(pose);
      const front = wpos(dash.j.chest, V(0, -0.05, 0.45));
      const back = wpos(dash.j.chest, V(0, -0.35, 0.15));
      const handC = back.clone().lerp(front, thr).add(V(0, 0.25 * thr - 0.1 * wind, 0));
      ikArm(dash, 'r', handC.clone().add(V(-0.14, 0, 0)), wpos(dash.j.chest, V(-0.6, -0.3, -0.3)), V(0, 0, 1), DASH.upperArm, DASH.lowerArm);
      ikArm(dash, 'l', handC.clone().add(V(0.14, 0, 0)), wpos(dash.j.chest, V(0.6, -0.3, -0.3)), V(0, 0, 1), DASH.upperArm, DASH.lowerArm);
      dash.setFace(t < TT - 0.6 ? 'grin' : t < TT + 0.4 ? 'think' : 'grin', { blink: blinkAt(t + 13) });
      // the melon rides in his hands, then flies on a real ballistic arc (wind pushes it aft)
      const rel = handC.clone().add(V(0, 0.02, 0.08));
      const u = Math.max(0, t - TT - 0.05);
      const vel = V(0.3, 2.4, -3.0);
      mel.whole.position.copy(t < TT + 0.05 ? rel : rel.clone().add(vel.clone().multiplyScalar(u)).add(V(0, -4.9 * u * u, -3 * u * u)));
      mel.whole.rotation.set(Math.PI / 2 + u * 3, u * 1.5, 0);
      // the egg sits on the melon, then separates
      egg.whole.position.copy(mel.whole.position).add(V(0.02, MELON.radii[0] + EGG.radii[1] + u * 0.4, 0.0)).add(V(u * 0.3, u * 0.6, u * -0.5));
      egg.whole.rotation.set(u * 6, 0, u * 4);
      const k = glide(range(t, 0, 1.84));
      const s = shake(t * 2, 0.7);
      place(c, [lerp(2.55, 2.25, k) + s[0], lerp(1.4, 1.35, k) + s[1], lerp(-3.6, -4.0, k)], [lerp(-0.3, -0.2, k), 1.12, -5.2]);
      return { dof: { focus: c.position.distanceTo(V(-0.35, 1.1, -4.6)), aperture: 0.004, maxblur: 0.008 }, bloom: 0.5 };
    },
  };
}

// ===================== falling phone in open sky (S2, S7) =====================
function skyFall({ makeStage }, { tr0, camFn, ground = true, alt0 = 4877 }) {
  const scene = stage(makeStage, { fog: [0xbcd6f0, 60, 1500] });
  sunAt(scene, V(0, 0, 0), 0.4, [-1, 3, 2]);
  const p = makePhone(); scene.add(p);
  const cl = clouds(scene, { n: 90, box: [[-120, 120], [-420, 60], [-120, 120]], size: [25, 60], drift: 0, seed: 21, opacity: 0.85 });
  const city = ground ? cityBelow(scene, -2000, { seed: 9, radius: 900 }) : null;
  const c = cam(32); c.near = 0.01; c.far = 3000;
  return {
    scene, camera: c,
    update(t) {
      const tr = tr0 + t;
      sample(PF, tr, p);
      // the world rushes up past the phone: everything is placed relative to the phone's real fall
      const [i, u] = frameAt(PF, tr);
      const fallen = -lerp(PF.frames[i][1], PF.frames[i + 1][1], u);
      cl.update(0);
      if (city) city.position.y = -Math.max(400, alt0 * 0.3048 - fallen) * 0.6 + p.position.y;
      const cf = camFn(t, p.position);
      place(c, [cf.pos.x, cf.pos.y, cf.pos.z], [p.position.x, p.position.y, p.position.z]);
      return { dof: { focus: c.position.distanceTo(p.position), aperture: 0.02, maxblur: 0.012 }, bloom: 0.45 };
    },
  };
}
const s2 = (ctx) => skyFall(ctx, {
  tr0: 0.0,
  camFn: (t, P) => { const a = 0.6 + t * 0.18, R = lerp(0.42, 0.3, glide(range(t, 0, 8))); return { pos: P.clone().add(V(Math.sin(a) * R, 0.12 - t * 0.004, Math.cos(a) * R)) }; },
});
const s7 = (ctx) => skyFall(ctx, {
  tr0: 5.0,
  camFn: (t, P) => { const a = -0.8 + t * 0.32, R = lerp(0.26, 0.2, glide(range(t, 0, 6.6))); return { pos: P.clone().add(V(Math.sin(a) * R, lerp(0.09, -0.04, glide(range(t, 0, 6.6))), Math.cos(a) * R)) }; },
});

// ===================== breakables: fall in, then the baked break (S4 egg, S6 melon) =====================
function breakShot({ makeStage }, { def, data, make, TI, slow, splashOpts, camFn, preDur }) {
  const scene = stage(makeStage);
  const ws = liveStreet(scene, { people: true });
  sunAt(scene, V(0, 0, 0.8), 1.5);
  const o = make(); scene.add(o.whole); o.pieces.forEach(p => { scene.add(p); p.visible = false; });
  const OFF = V(0.3, 0, 0.9);
  const tb = data.tBreak;
  const sp = splash(scene, splashOpts); sp.position.copy(OFF);
  const c = cam(32); c.near = 0.005;
  return {
    scene, camera: c,
    update(t) {
      ws.update(t + TI);
      const lt = t - TI;                          // 0 at contact
      if (lt < 0) { samplePieces(data, tb - 0.002, o.whole, o.pieces, OFF); o.whole.position.y += def.vt * -lt; o.whole.rotateX(lt * 6); }
      else samplePieces(data, tb + lt / slow, o.whole, o.pieces, OFF);
      sp.update(lt / slow - 0.004);
      const cf = camFn(t, lt, o.whole.visible ? o.whole.position : OFF);
      const s = shake(t * 3, 0.3 + (lt > 0 ? 4 * Math.exp(-lt * 6) : 0));
      place(c, [cf.pos.x + s[0] * 0.3, cf.pos.y + s[1] * 0.3, cf.pos.z], [cf.look.x, cf.look.y, cf.look.z]);
      return { dof: { focus: c.position.distanceTo(OFF), aperture: cf.ap ?? 0.012, maxblur: 0.01 }, bloom: 0.45 };
    },
  };
}
const s4 = (ctx) => breakShot(ctx, {
  def: { vt: RACE.eggVt }, data: EB, make: makeEgg, TI: B.eggHit - B.s4, slow: 4,
  splashOpts: { n: 40, color: 0xf6c431, speed: 1.6, up: 0.6, size: 0.006, puddle: 0.28, puddleColor: 0xf7f1e1, seed: 3 },
  camFn: (t, lt, P) => {
    const ground = V(0.3, 0, 0.9);
    // ride down beside the egg, then settle low beside the impact
    const k = smooth(range(t, B.eggHit - B.s4 - 0.35, B.eggHit - B.s4 + 0.1));
    const ride = P.clone().add(V(0.35, 0.05, 0.45));
    const low = ground.clone().add(V(0.3, 0.09, 0.32 - 0.04 * glide(range(lt, 0, 1.1))));
    return { pos: ride.lerp(low, k), look: P.clone().lerp(ground.clone().add(V(0, 0.02, 0)), k) };
  },
});
const s6 = (ctx) => breakShot(ctx, {
  def: { vt: RACE.melVt }, data: MB, make: makeMelon, TI: B.melonHit - B.s6, slow: 4,
  splashOpts: { n: 220, color: 0xe8384f, speed: 4.6, up: 0.8, size: 0.0065, puddle: 1.4, puddleColor: 0xc92a42, seed: 6 },
  camFn: (t, lt, P) => {
    const ground = V(0.3, 0, 0.9);
    const k = smooth(range(t, B.melonHit - B.s6 - 0.2, B.melonHit - B.s6 + 0.05));
    const a = lerp(-0.4, 0.5, glide(range(lt, 0, 1.4)));
    const low = ground.clone().add(V(Math.sin(a) * 1.05, 0.3, Math.cos(a) * 1.05));
    const ride = P.clone().add(V(0.9, 0.6, 1.2));
    return { pos: ride.lerp(low, k), look: P.clone().lerp(ground.clone().add(V(0, 0.08, 0)), k), ap: 0.006 };
  },
});

// ===================== S5: the race: the melon falls away from the egg (2x speed) =====================
function s5({ makeStage }) {
  const scene = stage(makeStage, { fog: [0xbcd6f0, 60, 1500] });
  sunAt(scene, V(0, 0, 0), 1, [-1, 3, 2]);
  const egg = makeEgg(), mel = makeMelon(); scene.add(egg.whole, mel.whole);
  const cl = clouds(scene, { n: 90, box: [[-120, 120], [-420, 60], [-120, 120]], size: [25, 60], drift: 0, seed: 23, opacity: 0.85 });
  const c = cam(34); c.near = 0.02; c.far = 3000;
  const SPEED = 2;   // 2x real time (tagged)
  const yAt = (d, tr) => { const f = clamp(tr / RACE.rec, 0, d.y.length - 1.001), i = Math.floor(f); return lerp(d.y[i], d.y[i + 1], f - i); };
  return {
    scene, camera: c,
    update(t) {
      const tr = 0.6 + t * SPEED;
      const ye = yAt(RACE.egg, tr), ym = yAt(RACE.melon, tr);
      egg.whole.position.set(-0.45, ye, 0); egg.whole.rotation.set(tr * 2, 0, tr);
      mel.whole.position.set(0.3, ym, 0); mel.whole.rotation.set(Math.PI / 2 + tr * 0.8, tr * 0.3, 0);
      cl.update(0);
      // the camera falls with the melon; the egg drifts up out of frame
      const k = glide(range(t, 0, 3.7));
      place(c, [lerp(1.6, 1.3, k), ym + lerp(0.2, -0.6, k), lerp(2.8, 2.2, k)], [0, ym + lerp(0.4, 0.6, k), 0]);
      return { dof: { focus: c.position.distanceTo(mel.whole.position), aperture: 0.003, maxblur: 0.008 }, bloom: 0.4 };
    },
  };
}

// ===================== S8: phone on concrete (4x slow from contact) =====================
function phoneOnGround({ makeStage }, o) {
  const { data, TI, slow, crackAt = true, camFn, dashOpt = null } = o;
  const scene = stage(makeStage);
  const ws = liveStreet(scene);
  sunAt(scene, V(0, 0, 0.8), 1.2);
  const OFF = V(0.2, 0, 0.8);
  const p = makePhone(); scene.add(p);
  const crack = crackDecal(0.15, { seed: 21, glass: true, branches: 10 });
  crack.rotation.x = -Math.PI / 2; crack.position.set(0.008, 0.0042, 0.03); p.add(crack);
  const chips = debris(14, { seed: 4, size: 0.004, speed: 0.9, up: 0.6, shard: true, gravity: -9.8 }); scene.add(chips);
  const tc = data.contacts[0];
  const ci = Math.round(tc / data.rec);
  chips.position.set(data.frames[ci][0] + OFF.x, 0.004, data.frames[ci][2] + OFF.z);
  const extra = dashOpt ? dashOpt(scene) : null;
  const c = cam(o.fov || 30); c.near = 0.005;
  return {
    scene, camera: c,
    update(t) {
      ws.update(t + TI);
      const lt = t - TI;
      const tr = lt < 0 ? tc + lt : tc + lt / slow;
      if (tr < 0) { sample(data, 0, p, OFF); p.position.y -= tr * 13; }
      else sample(data, tr, p, OFF);
      crack.grow(crackAt && tr >= tc ? easeOut(range(tr - tc, 0, 0.05)) : 0);
      chips.update(tr - tc);
      extra?.update(t, lt, p, tr);
      const cf = camFn(t, lt, p.position, OFF);
      const s = shake(t * 2, 0.25 + (lt > 0 ? 3 * Math.exp(-lt * 8) : 0));
      place(c, [cf.pos.x + s[0] * 0.15, cf.pos.y + s[1] * 0.15, cf.pos.z], [cf.look.x, cf.look.y, cf.look.z]);
      return { dof: { focus: c.position.distanceTo(cf.look), aperture: cf.ap ?? 0.03, maxblur: 0.012 }, bloom: 0.4 };
    },
  };
}
const s8 = (ctx) => phoneOnGround(ctx, {
  data: PC, TI: B.concreteHit - B.s8, slow: 4,
  camFn: (t, lt, P, O) => {
    const k = glide(range(t, 0, 3.45));
    const lag = V(P.x, Math.max(0.004, P.y), P.z);
    return { pos: V(O.x + lerp(0.34, 0.24, k), Math.max(0.05, P.y * 0.4) + lerp(0.12, 0.07, k), O.z + lerp(0.4, 0.28, k)), look: lag };
  },
});

// ===================== S9: it slips out of his pocket (real time) =====================
const s9 = (ctx) => phoneOnGround(ctx, {
  data: PP, TI: B.pocketSlip - B.s9 + PP.contacts[0], slow: 1, fov: 42,
  dashOpt: (scene) => {
    const dash = makeDash(); scene.add(dash.root);
    const tr = track([[0, 0], [0.6, 0.0], [1.6, 0.9], [2.65, 1.35]]);
    return {
      update(t, lt, p, trP) {
        const T = t, TSL = B.pocketSlip - B.s9;
        const pose = walkOn(tr, T);
        // the stumble-stop and look back when he hears it
        const look = smooth(range(lt, 0.15, 0.5));
        pose.neck = [0.35 * look, 0.6 * look, 0]; pose.chest = [(pose.chest?.[0] || 0), 0.35 * look, 0];
        dash.setPose(pose);
        dash.root.position.set(0.24 - (tr.d(T) - tr.d(TSL)), 0, 0.97); dash.root.rotation.y = -Math.PI / 2;
        if (trP < 0) { p.position.copy(wpos(dash.j.pelvis, V(-0.15, -0.08, -0.06))); p.quaternion.setFromEuler(new THREE.Euler(0, -Math.PI / 2, Math.PI / 2)); }
        dash.setFace(lt < 0.2 ? 'neutral' : 'wince', { blink: blinkAt(T + 30) });
      },
    };
  },
  camFn: (t, lt, P, O) => {
    const k = glide(range(t, 0, 2.65));
    return { pos: V(O.x + lerp(0.4, 0.1, k), lerp(1.0, 0.85, k), O.z + lerp(3.3, 2.9, k)), look: V(O.x - lerp(0.2, 0.45, k), lerp(0.85, 0.65, k), O.z), ap: 0.003 };
  },
});

// ===================== S10: into the bush (4x slow from first twig) =====================
function s10({ makeStage }) {
  const scene = stage(makeStage);
  const ws = liveStreet(scene, { trees: [-6, 5, 9] });
  sunAt(scene, V(0, 0.4, 0.8), 1.6);
  const OFF = V(0, 0, 0.8);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.95, 40), new THREE.MeshStandardMaterial({ color: 0x5b4330, roughness: 1 }));
  soil.rotation.x = -Math.PI / 2; soil.position.set(OFF.x, 0.003, OFF.z); scene.add(soil);
  const bu = bush(7); bu.position.copy(OFF); scene.add(bu);
  const p = makePhone(); scene.add(p);
  const TI = B.bushHit - B.s10, slow = 4, tTop = 0.17;
  const c = cam(34);
  return {
    scene, camera: c,
    update(t) {
      ws.update(t + TI);
      const lt = t - TI;
      const tr = tTop + lt / slow;
      if (tr < 0) { sample(PB, 0, p, OFF); p.position.y -= tr * 13; } else sample(PB, tr, p, OFF);
      bu.update(TI + lt / slow, TI, 1.2);
      const k = glide(range(t, 0, 6.5));
      const look = V(OFF.x, lerp(1.5, 0.3, smooth(range(t, TI - 0.4, TI + 2.8))), OFF.z);
      place(c, [lerp(1.4, 0.9, k), lerp(1.05, 0.65, k), OFF.z + lerp(2.6, 1.35, k)], [look.x, look.y, look.z]);
      return { dof: { focus: c.position.distanceTo(look), aperture: 0.006, maxblur: 0.01 }, bloom: 0.35 };
    },
  };
}

// ===================== S11: a generic airliner high over Portland-like country =====================
function s11({ makeStage }) {
  const scene = stage(makeStage, { fog: [0xc9dcf0, 200, 3500] });
  sunAt(scene, V(0, 0, 0), 25, [-20, 50, 30]);
  const plane = airliner(); scene.add(plane);
  const city = cityBelow(scene, -900, { seed: 13, radius: 1600 });
  const cl = clouds(scene, { n: 40, box: [[-900, 900], [-500, -250], [-1500, 600]], size: [80, 180], drift: 0, seed: 9, opacity: 0.85 });
  const c = cam(38); c.far = 5000;
  return {
    scene, camera: c,
    update(t) {
      plane.position.set(0, Math.sin(t * 0.8) * 0.3, t * 4); plane.rotation.z = Math.sin(t * 0.6) * 0.02;
      city.position.z = -t * 60; cl.position.z = -t * 60; cl.update(0);
      const k = glide(range(t, 0, 5.05));
      place(c, [lerp(70, 45, k), lerp(-18, 6, k), plane.position.z + lerp(60, 15, k)], [0, 0, plane.position.z + lerp(0, -4, k)]);
      return { dof: { focus: 60, aperture: 0, maxblur: 0 }, bloom: 0.4 };
    },
  };
}

// ===================== S12: found under the bush, still working =====================
function s12({ makeStage }) {
  const scene = stage(makeStage);
  const ws = liveStreet(scene, { trees: [-6, 5, 9] });
  sunAt(scene, V(0, 0.5, 0.8), 2.2);
  const OFF = V(0, 0, 0.8);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.95, 40), new THREE.MeshStandardMaterial({ color: 0x5b4330, roughness: 1 }));
  soil.rotation.x = -Math.PI / 2; soil.position.set(OFF.x, 0.003, OFF.z); scene.add(soil);
  const bu = bush(7); bu.position.copy(OFF); scene.add(bu);
  const p = makePhone({ lit: 0.0 }); scene.add(p);
  const dash = makeDash(); scene.add(dash.root);
  const walk = track([[0, 0], [2.2, 1.6]]);
  const TP = B.pickUp - B.s12, TS = B.screenOn - B.s12;
  const restT = PB.frames.length * PB.rec - 0.01;
  const c = cam(42);
  return {
    scene, camera: c,
    update(t) {
      ws.update(t + 47);
      // walk in from the left, crouch, reach into the bush, stand with the phone
      const crouch = smooth(range(t, 2.1, 2.8)) * (1 - smooth(range(t, TP + 0.3, TP + 1.0)));
      const pose = t < 2.4 ? walkOn(walk, t) : idle(t);
      pose.drop = (pose.drop || 0) - 0.32 * crouch; pose.spine = [(pose.spine?.[0] || 0) + 0.55 * crouch, 0, 0];
      pose.lHip = [-1.0 * crouch, 0, 0.1]; pose.rHip = [-0.7 * crouch, 0, -0.1]; pose.lKn = [1.6 * crouch, 0, 0]; pose.rKn = [1.3 * crouch, 0, 0];
      pose.lAn = [-0.5 * crouch, 0, 0]; pose.rAn = [-0.5 * crouch, 0, 0];
      dash.setPose(pose);
      dash.root.position.set(-2.05 + Math.min(walk.d(t), 1.6), 0, OFF.z + 0.55); dash.root.rotation.y = Math.PI / 2 - 0.5 * smooth(range(t, 2.0, 2.6));
      const rest = V(); sample(PB, restT, p, OFF); rest.copy(p.position);
      const reach = smooth(range(t, 2.6, TP));
      const hand = rest.clone().add(V(0, 0.08 * (1 - reach), 0));
      const shoulder = wpos(dash.j.rSh);
      const target = t < 2.6 ? shoulder.clone().add(V(0.05, -0.5, 0.1)) : t < TP ? shoulder.clone().add(V(0.05, -0.5, 0.1)).lerp(hand, reach) : null;
      if (target) ikArm(dash, 'r', target, shoulder.clone().add(V(0.3, 0.2, -0.5)), V(0, 0, 1), DASH.upperArm, DASH.lowerArm);
      else { // holding it up at chest height, screen toward him
        const up = smooth(range(t, TP, TP + 0.8));
        const hold = rest.clone().lerp(wpos(dash.j.chest, V(0.05, 0.05, 0.4)), up);
        ikArm(dash, 'r', hold, shoulder.clone().add(V(0.3, -0.3, -0.4)), V(0, 0, 1), DASH.upperArm, DASH.lowerArm);
      }
      if (t >= TP) { p.position.copy(grip(dash)); p.quaternion.setFromEuler(new THREE.Euler(-0.9, dash.root.rotation.y, 0)); }
      p.screenMat.emissiveIntensity = t > TS ? 0.6 * smooth(range(t, TS, TS + 0.25)) : 0;
      p.screenMat.color.setScalar(t > TS ? 1 : 0.08);
      bu.update(t, t > 2.6 ? 2.6 : 1e9, 0.6);
      dash.setFace(t < TS ? (t < 2.6 ? 'neutral' : 'think') : 'grin', { blink: blinkAt(t + 47, [TS + 0.4]), look: t > 2.4 && t < TS ? [0.6, -0.6] : [0, 0] });
      const k = glide(range(t, 0, 6.1));
      const focusP = t < 2.4 ? dash.root.position.clone().add(V(0, 1.0, 0)) : V(OFF.x - 0.2, lerp(0.6, 1.1, smooth(range(t, TP, TS))), OFF.z + 0.3);
      place(c, [lerp(0.6, 0.35, k), lerp(1.35, 1.3, k), OFF.z + lerp(3.6, 2.8, k)], [lerp(-0.7, -0.35, k), lerp(0.9, 1.0, k), OFF.z + 0.3]);
      return { dof: { focus: c.position.distanceTo(focusP), aperture: 0.004, maxblur: 0.008 }, bloom: 0.45 };
    },
  };
}

// ===================== S13: under the split screen (simple, the inserts carry it) =====================
function s13({ makeStage }) {
  const scene = stage(makeStage);
  const ws = liveStreet(scene);
  sunAt(scene, V(0, 0, 0.8), 2);
  const c = cam(40);
  return { scene, camera: c, update(t) { ws.update(t + 53); place(c, [0.5, 1.6, 4.5], [0, 1.4, 0]); return { bloom: 0.35 }; } };
}

// ===================== S14: back in the pocket =====================
function s14({ makeStage }) {
  const scene = stage(makeStage);
  const ws = liveStreet(scene);
  sunAt(scene, V(0, 1, 0.8), 2.5);
  const dash = makeDash(); scene.add(dash.root);
  const p = makePhone(); scene.add(p);
  const walk = track([[0, 0], [1.4, 0], [3.05, 1.7]]);
  const TP = B.pocketIn - B.s14;
  const c = cam(34);
  return {
    scene, camera: c,
    update(t) {
      ws.update(t + 57);
      const pose = t < 1.4 ? idle(t) : walkOn(walk, t);
      const pat = spring(t, TP + 0.15, 0.12, 14, 7);
      dash.setPose(pose);
      dash.root.position.set(-walk.d(t), 0, 0.9); dash.root.rotation.y = t < 1.25 ? 0.2 : -Math.PI / 2 * smooth(range(t, 1.25, 1.6));
      const pocket = wpos(dash.j.pelvis, V(-0.17, -0.05, 0.12));
      const show = wpos(dash.j.chest, V(-0.05, 0.05, 0.38));
      const k = smooth(range(t, TP - 0.45, TP));
      const hand = t < TP + 0.4 ? show.clone().lerp(pocket.clone().add(V(0, 0.04 + pat * 0.2, 0)), k) : null;
      if (hand) ikArm(dash, 'r', hand, wpos(dash.j.rSh, V(-0.4, -0.2, -0.3)), V(0, 0, 1), DASH.upperArm, DASH.lowerArm);
      if (t < TP) { p.visible = true; p.position.copy(grip(dash)); p.quaternion.setFromEuler(new THREE.Euler(-0.9 + k * 1.2, dash.root.rotation.y, 0)); }
      else p.visible = false;
      dash.setFace(t < TP + 0.2 ? 'grin' : 'smug', { blink: blinkAt(t + 57) });
      const kc = glide(range(t, 0, 3.05));
      place(c, [lerp(0.4, 0.6, kc), lerp(1.4, 1.35, kc), 0.9 + lerp(3.0, 3.6, kc)], [lerp(0, -0.8, kc), 1.1, 0.9]);
      return { dof: { focus: c.position.distanceTo(dash.root.position.clone().add(V(0, 1, 0))), aperture: 0.004, maxblur: 0.008 }, bloom: 0.4 };
    },
  };
}

// ===================== inserts for the split screen (rendered separately) =====================
const insA = (ctx) => phoneOnGround(ctx, {
  data: PC, TI: 0.9, slow: 4,
  camFn: (t, lt, P, O) => ({ pos: V(P.x + 0.3, 0.12, P.z + 0.34), look: V(P.x, Math.max(0.004, P.y), P.z), ap: 0.02 }),
});
function insB({ makeStage }) {
  const scene = stage(makeStage);
  const ws = liveStreet(scene, { trees: [-6, 5, 9], people: false });
  sunAt(scene, V(0, 0.4, 0.8), 1.6);
  const OFF = V(0, 0, 0.8);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.95, 40), new THREE.MeshStandardMaterial({ color: 0x5b4330, roughness: 1 }));
  soil.rotation.x = -Math.PI / 2; soil.position.set(OFF.x, 0.003, OFF.z); scene.add(soil);
  const bu = bush(7); bu.position.copy(OFF); scene.add(bu);
  const p = makePhone(); scene.add(p);
  const c = cam(36); c.near = 0.42;
  return {
    scene, camera: c,
    update(t) {
      ws.update(t + 110);
      const lt = t - 0.6, tr = lt < 0 ? 0.17 + lt : 0.17 + lt / 4;
      if (tr < 0) { sample(PB, 0, p, OFF); p.position.y -= tr * 13; } else sample(PB, tr, p, OFF);
      bu.update(t, 0.6, 1.2);
      // track the phone down through the branches; the near plane cuts away the leaves
      // between lens and phone so the slowdown stays readable (a cutaway, like insA's close follow)
      const P = p.position, ly = Math.max(0.03, P.y);
      place(c, [P.x + 0.42, ly + 0.1, P.z + 0.5], [P.x, ly, P.z]);
      return { dof: { focus: 0.66, aperture: 0.004, maxblur: 0.006 }, bloom: 0.35 };
    },
  };
}

export const SHOTS = [
  { start: B.s1a, end: B.s1b, build: s1a, blur: 2 },
  { start: B.s1b, end: B.s2, build: s1b },
  { start: B.s2, end: B.s3, build: s2, blur: 2 },
  { start: B.s3, end: B.s4, build: s3, blur: 2 },
  { start: B.s4, end: B.s5, build: s4, blur: 2 },
  { start: B.s5, end: B.s6, build: s5, blur: 3 },
  { start: B.s6, end: B.s7, build: s6, blur: 2 },
  { start: B.s7, end: B.s8, build: s7, blur: 2 },
  { start: B.s8, end: B.s9, build: s8, blur: 2 },
  { start: B.s9, end: B.s10, build: s9, blur: 2 },
  { start: B.s10, end: B.s11, build: s10, blur: 2 },
  { start: B.s11, end: B.s12, build: s11 },
  { start: B.s12, end: B.s13, build: s12 },
  { start: B.s13, end: B.s14, build: s13 },
  { start: B.s14, end: B.end + 0.5, build: s14 },
  { start: B.insertA, end: B.insertA + B.insertLen + 0.5, build: insA, blur: 3 },
  { start: B.insertB, end: B.insertB + B.insertLen + 0.5, build: insB, blur: 2 },
];
