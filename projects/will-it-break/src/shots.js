import * as THREE from 'three';
import { BEATS as B } from './beats.js';
import { glowSprite, sparks, streak, rippleOverlay } from './props.js';
import { kf, lerp, smooth, easeOut, easeIn, easeInOut, range, clamp, V, cam, place, shake, ikArm } from './anim.js';
import {
  facadeWall, cityBelow, deck, street, penny, golfBall, bowlingBall, forceArrow, label,
  crackDecal, debris, dust, person, shadowAll,
} from './city.js';

export const DURATION = B.end;

// [start, text, end?]  (from captions.py, numbers written as numerals)
export const CAPTIONS = [
  [0.00, 'If you dropped'], [0.64, 'a penny off'], [1.28, 'the Empire State'], [2.32, 'Building'],
  [2.88, 'would it smash'], [3.76, 'the sidewalk?'], [4.96, 'Some people think'], [5.76, 'it would hit'],
  [6.32, 'like a bullet', 7.45], [8.00, 'But a penny'], [8.96, 'is light and flat'], [10.72, 'After about 50 feet'],
  [12.40, 'the air pushes'], [13.52, 'up as hard'], [14.24, 'as gravity pulls'], [15.36, 'down'],
  [16.00, 'so it stops'], [16.88, 'speeding up'], [17.92, 'It just flutters'], [19.12, 'down at around'],
  [19.88, '25 mph'], [21.44, 'On your head?'], [22.96, 'A sting'], [24.16, 'The sidewalk wins'],
  [25.76, 'A golf ball'], [26.96, 'is different'], [27.84, "It's small"], [28.80, 'heavy and round'],
  [30.24, 'so air barely'], [31.44, 'slows it'], [32.16, 'and it keeps'], [32.72, 'speeding up'],
  [33.68, "That's enough to crack"], [34.72, 'a windshield'], [36.48, 'Now'], [36.96, 'a bowling ball'],
  [38.48, 'Seven kilos'], [39.60, 'and almost no'], [40.40, 'drag for its'], [41.20, 'weight'],
  [41.84, 'By the bottom'], [42.72, "it's doing over"], [43.46, '140 mph'], [45.36, 'with the energy'],
  [46.16, 'of a car'], [46.80, 'hitting a wall', 47.95], [48.24, 'The concrete cracks'], [50.96, "So height isn't"],
  [52.16, 'what makes a fall'], [52.96, 'dangerous'], [53.76, 'Weight against air'], [55.12, 'is'],
  [55.68, 'The penny?'], [56.64, 'Safe'], [57.44, "Just don't try"], [58.32, 'the bowling ball', 59.55],
];
// [fadeInStart, fullStart, fullEnd, fadeOutEnd] to black
export const FADES = [[7.45, 7.72, 7.98, 8.2], [59.45, 59.75, 61, 62]];

// ---------------- helpers ----------------
const G = 9.81, MPH = 2.23694;
const glide = t => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
function stage(makeStage, { fog = null, shadowSize = 3 } = {}) {
  const scene = makeStage({ shadowSize });
  scene.traverse(o => { if (o.isMesh && o.material?.isShadowMaterial) o.visible = false; });
  if (fog) scene.fog = new THREE.Fog(fog[0], fog[1], fog[2]);
  return scene;
}
function sunAt(scene, center, size = 3, dir = [-3, 6, 4]) {
  const k = scene.userData.key;
  k.target.position.copy(center);
  k.position.copy(center).add(V(...dir));
  const c = k.shadow.camera; c.left = c.bottom = -size; c.right = c.top = size; c.updateProjectionMatrix();
}
// quadratic-drag fall: speed and distance after tau seconds for terminal speed vt
const fallV = (tau, vt) => vt * Math.tanh(G * Math.max(0, tau) / vt);
const fallS = (tau, vt) => vt * vt / G * Math.log(Math.cosh(G * Math.max(0, tau) / vt));

const STAND = {
  lSh: [0.05, 0, 0.16], rSh: [0.05, 0, -0.16], lEl: [-0.25, 0, 0], rEl: [-0.25, 0, 0],
  lHip: [0, 0, 0.07], rHip: [0, 0, -0.07], lAn: [0, 0, -0.07], rAn: [0, 0, 0.07],
};
const idle = (t, k = 1) => Math.sin(t * 1.6) * 0.012 * k;
function pose(h, t, extra = {}) {
  const p = { ...STAND, ...extra };
  const c = extra.chest || [0, 0, 0];
  p.chest = [c[0] + idle(t), c[1], c[2]];
  h.setPose(p);
}
const wpos = (o, local = V(0, 0, 0)) => { o.updateMatrixWorld(true); return o.localToWorld(local.clone()); };
// the point between thumb and fist where a held coin sits
const pinch = (h, side = 'r') => wpos(h.j[side + 'Wr'], V(side === 'r' ? 0.03 : -0.03, -0.07, 0.05));

// ---------------- the deck man (shots 1, 3a, 7a, 9) ----------------
function deckMan(scene) {
  const man = person({ shirt: 0xe07a2f, pants: 0x2c4a7a });
  man.root.position.set(0.15, 0, -0.62);
  scene.add(man.root);
  return man;
}
function reachOver(man, t, target, side = 'r') {
  pose(man, t, { chest: [0.18, -0.1, 0], spine: [0.12, 0, 0], neck: [0.15, -0.05, 0], head: [0.35, 0, 0] });
  ikArm(man, side, target, target.clone().add(V(side === 'r' ? -0.5 : 0.5, -0.4, -0.2)), V(0, 0, 1));
}

// ============ S1: hand with a penny over the edge, tilt down to the street ============
function s1({ makeStage }) {
  const scene = stage(makeStage, { fog: [0xa7c8ec, 60, 420] });
  deck(scene, { cityY: -150 });
  sunAt(scene, V(0, 1, 0), 2.5);
  const man = deckMan(scene);
  const p = penny(); scene.add(p);
  const glint = glowSprite(0xfff0d0, 0.02); scene.add(glint);
  const c = cam(34); c.near = 0.01; c.far = 900;
  const T1 = B.tiltDown - B.s1;
  return {
    scene, camera: c,
    update(t) {
      const fist = V(0.32 + Math.sin(t * 0.9) * 0.006, 1.32 + Math.sin(t * 1.3) * 0.004, 0.42);
      reachOver(man, t, fist);
      man.setMouth(0);
      const pp = pinch(man).add(V(0, 0.009, 0.006));
      p.position.copy(pp); p.rotation.set(Math.PI / 2 - 0.5, 0, 0.3 + Math.sin(t * 1.1) * 0.08);
      glint.position.copy(pp).add(V(0.004, 0.006, 0.005)); glint.visible = false;
      // over-the-shoulder push in, then crane out over the edge and tilt straight down
      const k1 = glide(range(t, 0, T1));
      const k2 = glide(range(t, T1 - 0.2, T1 + 1.0));
      const posA = pp.clone().add(V(lerp(0.17, 0.1, k1), lerp(0.1, 0.06, k1), lerp(-0.17, -0.1, k1)));
      const lookA = pp.clone().add(V(-0.005, -0.012, 0.02));
      const posB = V(0.35, 1.9, 0.9);
      const lookB = V(0.4, -150, 2.0);
      const pos = posA.clone().lerp(posB, k2);
      const dA = lookA.clone().sub(posA).normalize(), dB = lookB.clone().sub(posB).normalize();
      const qd = new THREE.Quaternion().setFromUnitVectors(dA, dB);
      const dir = dA.clone().applyQuaternion(new THREE.Quaternion().slerp(qd, k2));
      const look = pos.clone().addScaledVector(dir, 2);
      const s = shake(t, 0.8);
      place(c, [pos.x + s[0], pos.y + s[1], pos.z + s[2]], [look.x, look.y, look.z]);
      c.fov = lerp(34, 40, k2); c.updateProjectionMatrix();
      const focus = lerp(c.position.distanceTo(pp), 150, k2);
      return { dof: { focus, aperture: lerp(0.03, 0.0, k2), maxblur: 0.014 }, bloom: 0.45 };
    },
  };
}

// ============ S2: "hit like a bullet": a tracer screams down at the lens ============
function s2({ makeStage }) {
  const scene = stage(makeStage, { fog: [0xa7c8ec, 30, 300] });
  const st = street(scene);
  sunAt(scene, V(0, 0, 0), 4);
  const guy = person({ shirt: 0x47a86b, pants: 0x3a3a44, hair: 0x2a1a10 });
  guy.root.position.set(-0.1, 0, 0.6); guy.root.rotation.y = 0.1; scene.add(guy.root);
  const p = penny(); scene.add(p);
  const fire = glowSprite(0xff7a30, 0.4); scene.add(fire);
  const core = glowSprite(0xfff1c0, 0.15); scene.add(core);
  const tr = streak(0xffb070); scene.add(tr);
  const c = cam(50); c.far = 600;
  const TH = B.bulletHit - B.s2;
  const top = V(0.3, 140, -1.5), hit = V(-0.1, 1.9, 0.62);
  return {
    scene, camera: c,
    update(t) {
      // guy looks up, worried
      const look = smooth(range(t, 0.2, 1.0));
      pose(guy, t, { neck: [-0.35 * look, 0, 0], head: [-0.45 * look, 0.1, 0] });
      guy.setMouth(0.25 * look);
      const k = easeIn(range(t, 0.3, TH));
      const pos = top.clone().lerp(hit, k);
      p.position.copy(pos); p.rotation.set(t * 40, 0, t * 25);
      p.scale.setScalar(4);
      const dist = Math.max(1, c.position.distanceTo(pos));
      fire.position.copy(pos); fire.scale.setScalar(dist * 0.06); fire.material.opacity = 0.95 * range(t, 0.3, 0.6);
      core.position.copy(pos); core.scale.setScalar(dist * 0.025); core.material.opacity = fire.material.opacity;
      tr.set(pos.clone().add(V(0, dist * 0.5, 0)), pos, dist * 0.004, 0.75 * range(t, 0.3, 0.6));
      // low in front of him, looking steeply up the tower; jolts as it arrives
      const kc = glide(range(t, 0, TH));
      const s = shake(t * 3, 0.4 + 6 * easeIn(range(t, TH - 0.6, TH)));
      place(c, [0.15 + s[0], lerp(0.45, 0.55, kc) + s[1], lerp(1.4, 1.25, kc)], [0.0, lerp(10.5, 11.7, kc), lerp(-1.6, -1.75, kc)]);
      return { dof: { focus: 2.6, aperture: 0.002, maxblur: 0.008 }, bloom: 0.9, exposure: 1 + 0.4 * easeIn(range(t, TH - 0.3, TH)) };
    },
  };
}

// ============ S3a: "light and flat": macro on the coin, then it slips and falls away ============
function s3a({ makeStage }) {
  const scene = stage(makeStage, { fog: [0xa7c8ec, 60, 420] });
  deck(scene, { cityY: -150 });
  sunAt(scene, V(0, 1, 0), 2.5);
  const man = deckMan(scene);
  const p = penny(); scene.add(p);
  const glint = glowSprite(0xfff0d0, 0.015); scene.add(glint);
  const c = cam(30); c.near = 0.005; c.far = 900;
  const TR = B.pennyRelease - B.s3a;
  return {
    scene, camera: c,
    update(t) {
      const fist = V(0.32, 1.32, 0.42);
      reachOver(man, t + 5, fist);
      const pp = pinch(man);
      // before release: the coin turns to show how thin it is; after: free fall
      const tau = t - TR;
      const turn = kf(t, [[0, 0.3], [TR - 0.4, 1.35], [TR, 1.5]], easeInOut);
      if (tau < 0) { p.position.copy(pp); p.rotation.set(Math.PI / 2, 0, turn); }
      else {
        const d = 0.5 * G * tau * tau * 0.35;
        p.position.copy(pp).add(V(0.02 * tau, -d, 0.12 * tau));
        p.rotation.set(Math.PI / 2 + tau * 5, tau * 3, turn + tau * 7);
      }
      glint.position.copy(p.position).add(V(0.003, 0.004, 0.004)); glint.material.opacity = tau < 0 ? 0.6 : Math.max(0, 0.6 - tau);
      // macro orbit around the coin, then tilt to follow the drop
      const ko = glide(range(t, 0, TR));
      const ang = lerp(-0.9, 0.25, ko);
      const R = lerp(0.12, 0.085, ko);
      let pos = pp.clone().add(V(Math.sin(ang) * R, 0.025 - 0.01 * ko, Math.cos(ang) * R));
      let look = pp.clone();
      const kd = glide(range(tau, 0, 0.8));
      if (tau > 0) {
        pos = pos.clone().lerp(pp.clone().add(V(0.03, 0.18, 0.12)), kd);
        look = p.position.clone();
      }
      const s = shake(t, 0.25);
      place(c, [pos.x + s[0] * 0.15, pos.y + s[1] * 0.15, pos.z], [look.x, look.y, look.z]);
      return { dof: { focus: c.position.distanceTo(tau < 0 ? pp : p.position), aperture: 0.05, maxblur: 0.016 }, bloom: 0.5 };
    },
  };
}

// ============ falling rig: object near the facade, camera rides with it ============
// opts: obj, vt (terminal m/s), tau(t) real seconds of fall, arrows (bool), speedo (bool), wallZ, camFn(t, objPos) -> {pos, look, fov}
function fallRig({ makeStage }, o) {
  const scene = stage(makeStage, { fog: [0xa7c8ec, 25, 380] });
  const obj = o.obj; scene.add(obj);
  const wall = facadeWall(80, 160); wall.position.set(0, 0, o.wallZ); scene.add(wall);
  // neighbours on the far side so the frame isn't all sky when we look out
  const ground = cityBelow(scene, -200, { seed: 7, avoid: (x, z) => z < o.wallZ + 30 && Math.abs(x) < 60 });
  if (o.street) { // sidewalk + curb at the foot of the wall
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(80, 5), new THREE.MeshStandardMaterial({ color: 0xc2beb6, roughness: 0.9 }));
    sw.rotation.x = -Math.PI / 2; sw.position.set(0, 0.05, o.wallZ + 2.5); ground.add(sw);
    const cb = new THREE.Mesh(new THREE.BoxGeometry(80, 0.15, 0.3), new THREE.MeshStandardMaterial({ color: 0x9d998f })); cb.position.set(0, 0.08, o.wallZ + 5); ground.add(cb);
  }
  sunAt(scene, V(0, 0, 0), Math.max(0.5, obj.R * 8), [-2, 5, 4]);
  const gArrow = forceArrow(0xe5443a), aArrow = forceArrow(0x3f8cff);
  scene.add(gArrow, aArrow);
  const gLab = label('gravity', { size: 58, bg: 'rgba(229,68,58,0.92)' });
  const aLab = label('air', { size: 58, bg: 'rgba(63,140,255,0.92)' });
  const speedo = label('0 mph', { size: 72, bg: 'rgba(14,18,26,0.85)' });
  scene.add(gLab, aLab, speedo);
  const c = cam(o.fov || 32); c.near = Math.max(0.004, obj.R * 0.4); c.far = 900;
  return {
    scene, camera: c,
    update(t, T) {
      const tau = o.tau(t);
      const v = fallV(tau, o.vt);
      const s = fallS(tau, o.vt);
      const vis = o.scroll ? o.scroll(t) : s;
      const vNext = o.scroll ? (o.scroll(t + 1 / 30) - vis) : (fallS(o.tau(t + 1 / 30), o.vt) - s);
      wall.scroll(vis, Math.abs(vNext));
      ground.position.y = o.groundY ? o.groundY(t) : -200 + vis * 0.02;
      // object motion: wobble / flutter
      const ob = o.motion ? o.motion(t, tau) : { pos: V(0, 0, 0), rot: [0, 0, 0] };
      obj.position.copy(ob.pos); obj.rotation.set(...ob.rot);
      // arrows: gravity fixed, air grows with v^2
      const L = obj.R * (o.arrowK || 6), W = obj.R * 0.16;
      const ar = o.arrows ? o.arrows(t) : 0;
      const ratio = o.airRatio ? o.airRatio(t, v) : (v / o.vt) ** 2;
      const right = V(1, 0, 0).applyQuaternion(c.quaternion);
      gArrow.position.copy(obj.position).addScaledVector(right, obj.R * 1.6); gArrow.set(L * ar, W, false);
      aArrow.position.copy(obj.position).addScaledVector(right, -obj.R * 1.6); aArrow.set(L * ar * ratio, W, true);
      const lh = obj.R * 1.1 * ar;
      gLab.position.copy(gArrow.position).add(V(0, -L * ar - obj.R * 0.9, 0)); gLab.setH(lh); gLab.material.opacity = ar;
      aLab.position.copy(aArrow.position).add(V(0, L * ar * Math.max(ratio, 0.05) + obj.R * 0.9, 0)); aLab.setH(lh); aLab.material.opacity = ar * range(ratio, 0.02, 0.12);
      const so = o.speedo ? o.speedo(t) : 0;
      speedo.setText(`${Math.round(o.mph ? o.mph(t, v) : v * MPH)} mph`);
      speedo.position.copy(obj.position).add(V(0, obj.R * (o.speedoUp ?? 3.2), 0)).addScaledVector(right, obj.R * (o.speedoSide ?? 0.2)); speedo.setH(obj.R * (o.speedoH ?? 1.5) * so); speedo.material.opacity = so;
      const cf = o.camFn(t, obj.position);
      const sh = shake(t, cf.shake ?? 0.4);
      place(c, [cf.pos.x + sh[0] * obj.R * 4, cf.pos.y + sh[1] * obj.R * 4, cf.pos.z], [cf.look.x, cf.look.y, cf.look.z], cf.roll || 0);
      c.fov = cf.fov || o.fov || 32; c.updateProjectionMatrix();
      return { dof: { focus: c.position.distanceTo(obj.position), aperture: cf.aperture ?? 0.03, maxblur: 0.014 }, bloom: 0.45 };
    },
  };
}

// ============ S3b: penny falls, air pushes up until it matches gravity ============
const PENNY_VT = 11.2; // ~25 mph
function s3b(ctx) {
  const t0 = B.s3b - B.pennyRelease; // fall time already elapsed at the cut (shot time)
  const rate = 2.25 / (B.terminal - B.pennyRelease); // real seconds per shot second
  const p = penny();
  return fallRig(ctx, {
    obj: p, vt: PENNY_VT, wallZ: -5, fov: 30, arrowK: 3,
    tau: t => (t + t0) * rate,
    scroll: t => fallS((t + t0) * rate, PENNY_VT) * 1.6,
    motion: (t, tau) => ({ pos: V(Math.sin(t * 1.7) * 0.004, 0, 0), rot: [Math.PI / 2 + t * 3.1, t * 1.3, t * 4.2] }),
    arrows: t => smooth(range(t, 0.9, 1.5)),
    speedo: () => 0,
    camFn: (t, P) => {
      const k = glide(range(t, 0, 7.2));
      const a = lerp(-0.5, 0.35, k);
      const R = lerp(0.27, 0.23, k);
      return { pos: P.clone().add(V(Math.sin(a) * R, 0.03 - 0.015 * k, Math.cos(a) * R)), look: P.clone().add(V(0, -0.006, 0)), aperture: 0.025, shake: 0.6 };
    },
  });
}

// ============ S4: flutter at 25 mph ============
function s4(ctx) {
  const p = penny();
  const tA = B.s4 - B.pennyRelease, rate = 0.45;
  return fallRig(ctx, {
    obj: p, vt: PENNY_VT, wallZ: -5, fov: 30,
    tau: t => 2.4 + t * rate,
    scroll: t => (2.4 + t) * PENNY_VT * 0.55,
    motion: (t) => {
      // falling-leaf flutter: side to side, rocking on each swing
      const sw = Math.sin(t * 2.6);
      return { pos: V(sw * 0.05, Math.abs(Math.cos(t * 2.6)) * 0.012, Math.sin(t * 1.3) * 0.01), rot: [Math.PI / 2 + sw * 0.9, t * 0.6, Math.cos(t * 2.6) * 0.5] };
    },
    arrows: () => 0,
    speedo: t => smooth(range(t, B.label25 - B.s4 - 0.3, B.label25 - B.s4 + 0.2)),
    mph: () => 25,
    camFn: (t, P) => {
      const k = glide(range(t, 0, 3.5));
      return { pos: V(P.x * 0.6 + lerp(0.05, -0.03, k), P.y + lerp(0.05, 0.02, k), lerp(0.22, 0.17, k)), look: V(P.x * 0.85, P.y, P.z), aperture: 0.03, shake: 0.3 };
    },
  });
}

// ============ S5: bonk ============
function s5({ makeStage }) {
  const scene = stage(makeStage, { fog: [0xa7c8ec, 30, 300] });
  street(scene);
  sunAt(scene, V(0, 1, 0), 3);
  const guy = person({ shirt: 0x47a86b, pants: 0x3a3a44, hair: 0x2a1a10 });
  guy.root.position.set(0, 0, 0.4); guy.root.rotation.y = 0.25; scene.add(guy.root);
  const p = penny(); p.scale.setScalar(1.4); scene.add(p);
  const glint = glowSprite(0xfff0d0, 0.03); scene.add(glint);
  const star = sparks(26, { speed: 0.5, spread: 1.4, gravity: -0.6, life: 0.5, size: 0.025, seed: 4, dir: V(0, 1, 0.2), color: [1, 0.92, 0.6] });
  scene.add(star);
  const c = cam(30);
  const TB = B.bonk - B.s5;
  const W = 3.5; // slow-motion around the hit
  return {
    scene, camera: c,
    update(t) {
      const ow = smooth(range(t, TB + 0.05, TB + 0.5)) * (1 - smooth(range(t, TB + 1.6, TB + 2.3)));
      pose(guy, t, {
        neck: [-0.25 + 0.45 * ow, 0, 0], head: [-0.3 + 0.35 * ow, 0, 0.05 * ow],
        chest: [0.08 * ow, 0, 0], drop: -0.03 * ow,
      });
      guy.setMouth(0.15 + 0.75 * ow);
      {
        const hd = wpos(guy.j.head, V(0.02, 0.24, 0.02));
        const sh = wpos(guy.j.rSh);
        const arc = Math.sin(Math.PI * ow);
        ikArm(guy, 'r', hd.clone().add(V(-0.07, 0.0, -0.04)).lerp(sh.clone().add(V(-0.05, -0.55, 0.1)), 1 - ow).add(V(-0.28 * arc, 0, -0.12 * arc)), sh.clone().add(V(-0.7, 0.25, -0.25)), V(0, -1, 0));
      }
      const headTop = wpos(guy.j.head, V(0, 0.235, 0.0));
      // penny: comes in from above, hits the head, pops off spinning (slow around the hit)
      const lt = t - TB;
      const tt = lt < 0 ? lt * (lt < -0.6 ? 1 : 1) : lt / W * 1.6;
      if (lt < 0) {
        const fall = -lt * 6.5;
        p.position.copy(headTop).add(V(-0.12 * -lt, fall + 0.01, 0.05 * -lt));
        p.rotation.set(Math.PI / 2 + lt * 9, 0, lt * 6);
      } else {
        const u = tt;
        p.position.copy(headTop).add(V(0.35 * u, 0.01 + 1.2 * u - 2.4 * u * u, 0.15 * u));
        p.rotation.set(Math.PI / 2 + u * 14, u * 4, u * 9);
      }
      glint.position.copy(p.position); glint.material.opacity = 0.7;
      star.position.copy(headTop); star.update(lt * 0.6);
      // medium close, push in on the hit, small kick
      const k = glide(range(t, 0, TB + 0.3));
      const kick = Math.exp(-Math.max(0, lt) * 8) * (lt > 0 ? 1 : 0);
      const s = shake(t * 4, 0.4 + kick * 5);
      place(c, [lerp(0.55, 0.3, k) + s[0], lerp(1.7, 1.75, k) + s[1], lerp(2.6, 1.6, k)], [0.02, lerp(1.6, 1.68, k), 0.4]);
      return { dof: { focus: c.position.distanceTo(headTop), aperture: 0.01, maxblur: 0.01 }, bloom: 0.45 };
    },
  };
}

// ============ S6: the sidewalk wins: coin lands, bounces, rattles flat ============
function s6({ makeStage }) {
  const scene = stage(makeStage, { fog: [0xa7c8ec, 30, 300] });
  street(scene);
  sunAt(scene, V(0, 0, 0.5), 1.5);
  const guy = person({ shirt: 0x47a86b, pants: 0x3a3a44 });
  guy.root.position.set(-0.25, 0, 0.0); guy.root.rotation.y = 0.6; scene.add(guy.root);
  const p = penny(); scene.add(p);
  const c = cam(30); c.near = 0.005;
  const TL = B.pennyLand - B.s6;
  const spot = V(0.25, 0, 0.55);
  return {
    scene, camera: c,
    update(t) {
      pose(guy, t + 2, { neck: [0.3, 0, 0], head: [0.35, 0, 0] });
      guy.setMouth(0.3);
      const lt = t - TL;
      let y, rx, ry;
      if (lt < 0) { y = -lt * 7; rx = Math.PI / 2 + lt * 12; ry = 0; }
      else {
        // two bounces then an Euler's-disk rattle that dies out flat
        const b1 = 0.22, b2 = 0.12;
        if (lt < b1) { const u = lt / b1; y = 0.035 * 4 * u * (1 - u); }
        else if (lt < b1 + b2) { const u = (lt - b1) / b2; y = 0.012 * 4 * u * (1 - u); }
        else y = 0;
        const w = Math.max(0, lt - b1 - b2);
        const tilt = 0.5 * Math.exp(-w * 2.2);
        rx = tilt; ry = w * (6 + w * 14);
      }
      p.position.copy(spot).add(V(0, p.T / 2 + y + (lt >= 0 ? Math.sin(Math.min(0.5, 0.5 * Math.exp(-Math.max(0, lt - 0.34) * 2.2))) * p.R : 0), 0));
      p.rotation.set(0, 0, 0); p.rotateY(ry); p.rotateX(rx);
      const k = glide(range(t, 0, 1.6));
      place(c, [spot.x + lerp(0.16, 0.1, k), 0.025 + lerp(0.015, 0.0, k), spot.z + lerp(0.12, 0.09, k)], [spot.x, 0.006, spot.z]);
      return { dof: { focus: c.position.distanceTo(spot), aperture: 0.06, maxblur: 0.018 }, bloom: 0.4 };
    },
  };
}

// ============ S7a: golf ball on the ledge, nudged off ============
function s7a({ makeStage }) {
  const scene = stage(makeStage, { fog: [0xa7c8ec, 60, 420] });
  deck(scene, { cityY: -150 });
  sunAt(scene, V(0, 1, 0), 2.5);
  const man = deckMan(scene);
  const b = golfBall(); scene.add(b);
  const c = cam(30); c.near = 0.005; c.far = 900;
  const TP = B.golfPass - B.s7a;
  const start = V(0.25, 1.14 + b.R, -0.1), edge = V(0.25, 1.14 + b.R, 0.07);
  return {
    scene, camera: c,
    update(t) {
      // a finger-tip push rolls it over the edge
      const k = easeIn(range(t, 0.1, TP));
      const tau = t - TP;
      let pos;
      if (tau < 0) pos = start.clone().lerp(edge, k);
      else pos = edge.clone().add(V(0, -0.5 * G * tau * tau, 0.35 * tau));
      b.position.copy(pos); b.rotation.set((pos.z - start.z) / b.R + Math.max(0, tau) * 4, 0, 0);
      const hand = pos.clone().add(V(0.0, 0.03, -b.R - 0.05 + 0.04 * Math.max(0, 1 - range(t, 0, 0.2))));
      reachOver(man, t, tau < 0 ? hand : hand.clone().setY(1.2).setZ(0.05));
      // low on the ledge, tracking it to the edge, then tilt down after it
      const kc = glide(range(t, 0, TP));
      const kd = glide(range(tau, 0, 0.9));
      const base = V(lerp(0.55, 0.45, kc), 1.2, lerp(0.05, 0.18, kc));
      const pos2 = base.clone().lerp(V(0.35, 1.45, 0.35), kd);
      const look = (tau < 0 ? pos : edge.clone().lerp(pos, 0.7)).clone();
      place(c, [pos2.x, pos2.y, pos2.z], [look.x, look.y, look.z]);
      return { dof: { focus: c.position.distanceTo(pos), aperture: 0.03, maxblur: 0.014 }, bloom: 0.45 };
    },
  };
}

// ============ S7b: golf ball keeps speeding up ============
const GOLF_VT = 38; // ~85 mph
function s7b(ctx) {
  const b = golfBall();
  const T = B.s8 - B.s7b;
  return fallRig(ctx, {
    obj: b, vt: GOLF_VT, wallZ: -2.2, fov: 30, arrowK: 2.0,
    tau: t => 0.5 + t * 0.34,
    scroll: t => fallS(0.5 + t * 0.34, GOLF_VT) * 3.5,
    motion: (t) => ({ pos: V(0, 0, 0), rot: [t * 5, t * 2, 0] }),
    arrows: t => smooth(range(t, 1.9, 2.5)),
    speedo: t => smooth(range(t, 0.2, 0.7)), speedoUp: 2.6, speedoSide: 1.0, speedoH: 1.0,
    camFn: (t, P) => {
      // ride above and behind, slowly swinging under it
      const k = glide(range(t, 0, T));
      const a = lerp(0.9, -0.3, k);
      const R = lerp(0.52, 0.46, k);
      return { pos: P.clone().add(V(Math.sin(a) * R, lerp(0.28, 0.15, k), Math.cos(a) * R)), look: P.clone().add(V(0, -0.03, 0)), aperture: 0.02, shake: 0.9 + k };
    },
  });
}

// ============ S8: windshield crack ============
function s8({ makeStage }) {
  const scene = stage(makeStage, { fog: [0xa7c8ec, 30, 300] });
  const st = street(scene, { car: true, carX: 0 });
  const car = st.car;
  sunAt(scene, V(0, 1, 4.3), 3.5);
  const b = golfBall(); b.scale.setScalar(1.6); scene.add(b);
  const ws = car.windshield;
  scene.updateMatrixWorld(true);
  const hitP = ws.localToWorld(V(0.08, 0.1, 0));
  const n = V(0, 0, 1).transformDirection(ws.matrixWorld);
  const crack = crackDecal(1.1, { seed: 6, glass: true, branches: 13 });
  crack.position.copy(ws.worldToLocal(hitP.clone())).add(V(0, 0, 0.002)); ws.add(crack);
  const rip = rippleOverlay(ws);
  const shards = debris(26, { seed: 9, size: 0.012, speed: 1.4, up: 0.7, shard: true, gravity: -3 });
  shards.position.copy(hitP); scene.add(shards);
  const sp = sparks(60, { speed: 0.9, spread: 1.4, gravity: -1.5, life: 0.7, size: 0.02, seed: 7, dir: n, color: [0.8, 0.9, 1.0] });
  sp.position.copy(hitP); scene.add(sp);
  const bs = streak(0xffffff); scene.add(bs);
  const c = cam(34);
  const TH = B.glassHit - B.s8;
  const slow = 0.22;
  return {
    scene, camera: c,
    update(t) {
      const lt = t - TH;
      const u = lt < 0 ? lt : lt * slow; // slow motion after contact
      const R = b.R * 1.6;
      if (u < 0) b.position.copy(hitP).addScaledVector(n, R).add(V(0, -u * 18, 0));
      else b.position.copy(hitP).addScaledVector(n, R + u * 1.4).add(V(0.4 * u, 2.2 * u - 4.9 * u * u, 0));
      b.rotation.set(t * 6, 0, t * 3);
      bs.set(b.position.clone().add(V(0, 1.2, 0)), b.position, b.R * 1.2, u < 0 ? 0.35 : 0);
      crack.grow(lt < 0 ? 0 : easeOut(range(lt, 0, 1.4)));
      const ru = rip.material.uniforms;
      ru.uCenter.value.copy(ws.worldToLocal(hitP.clone()));
      ru.uAmp.value = lt > 0 ? Math.min(1, lt * 6) * (1 - smooth(range(lt, 1.2, 2.2))) : 0;
      ru.uRadius.value = lt > 0 ? 0.05 + easeOut(range(lt, 0, 1.2)) * 0.7 : 0;
      ru.uSpot.value = 0.05; ru.uRings.value = 60; ru.uTime.value = t;
      shards.update(u * 2.2); sp.update(u * 2);
      // close on the windshield from the hood; tiny push, kick on impact
      const k = glide(range(t, 0, 2.8));
      const kick = lt > 0 ? Math.exp(-lt * 6) : 0;
      const s = shake(t * 3, 0.3 + kick * 4);
      const cp = hitP.clone().add(V(lerp(2.3, 1.0, k), lerp(0.9, 0.3, k), lerp(1.6, 0.55, k)));
      place(c, [cp.x + s[0], cp.y + s[1], cp.z], [hitP.x, hitP.y + 0.05, hitP.z]);
      return { dof: { focus: c.position.distanceTo(hitP), aperture: 0.012, maxblur: 0.01 }, bloom: 0.6 + kick * 0.6 };
    },
  };
}

// ============ S9: the bowling ball on the ledge ============
function s9({ makeStage }) {
  const scene = stage(makeStage, { fog: [0xa7c8ec, 60, 420] });
  deck(scene, { cityY: -150 });
  sunAt(scene, V(0, 1, 0), 2.5);
  const man = deckMan(scene); man.root.position.x = 0.05;
  const b = bowlingBall(); scene.add(b);
  const gA = forceArrow(0xe5443a), aA = forceArrow(0x3f8cff); scene.add(gA, aA);
  const gL = label('gravity', { size: 58, bg: 'rgba(229,68,58,0.92)' }), aL = label('air', { size: 58, bg: 'rgba(63,140,255,0.92)' });
  scene.add(gL, aL);
  const c = cam(34); c.near = 0.01; c.far = 900;
  const TT = B.ballThud - B.s9, TR = B.rollOff - B.s9;
  const rest = V(0.2, 1.14 + 0.109, -0.12), edge = V(0.2, 1.14 + 0.109, 0.1);
  return {
    scene, camera: c,
    update(t) {
      // set down with a thud, then two hands shove it over
      let pos;
      const tau = t - TR;
      if (t < TT) pos = rest.clone().add(V(0, 0.12 * (1 - easeIn(range(t, 0, TT))), 0));
      else if (tau < 0) pos = rest.clone().lerp(edge, easeIn(range(t, TR - 1.2, TR)));
      else pos = edge.clone().add(V(0, -0.5 * G * tau * tau, 0.5 * tau));
      b.position.copy(pos); b.rotation.set((pos.z - rest.z) / b.R, 0.4, 0);
      const squash = t > TT ? Math.exp(-(t - TT) * 12) * 0.06 : 0;
      b.scale.set(1 + squash, 1 - squash, 1 + squash);
      const hold = tau < 0 ? pos : pos.clone().setY(1.25);
      pose(man, t, { chest: [0.25, 0, 0], spine: [0.15, 0, 0], neck: [0.1, 0, 0], head: [0.25, 0, 0] });
      ikArm(man, 'r', hold.clone().add(V(0.1, 0.02, -0.08)), V(0.6, 0.8, -1), V(1, 0, 0.3));
      ikArm(man, 'l', hold.clone().add(V(-0.1, 0.02, -0.08)), V(-0.4, 0.8, -1), V(-1, 0, 0.3));
      man.setMouth(0.1);
      // low hero angle, ominous push-in; follow it over the edge
      const k = glide(range(t, 0, TR));
      const kd = glide(range(tau, 0, 0.7));
      const cpos = V(lerp(1.25, 0.85, k), lerp(0.95, 1.05, k), lerp(1.05, 0.7, k)).lerp(V(0.55, 1.6, 0.6), kd);
      const look = edge.clone().lerp(pos, 0.6 * kd).add(V(0, 0.05 * (1 - kd), 0));
      if (tau < 0) look.copy(pos).add(V(0, 0.05, 0));
      const s = shake(t, 0.5 + (t > TT ? Math.exp(-(t - TT) * 6) * 6 : 0));
      place(c, [cpos.x + s[0], cpos.y + s[1], cpos.z + s[2]], [look.x, look.y, look.z]);
      // arrows while the narration says "almost no drag": huge gravity, tiny air (at 25 mph)
      const ar = smooth(range(t, 3.1, 3.6)) * (1 - smooth(range(t, TR - 0.4, TR)));
      const L = 0.26, W = 0.012;
      const rt = V(1, 0, 0).applyQuaternion(c.quaternion);
      gA.position.copy(pos).addScaledVector(rt, 0.15); gA.set(L * ar, W, false);
      aA.position.copy(pos).addScaledVector(rt, -0.15); aA.set(L * ar * 0.04, W, true);
      gL.position.copy(gA.position).add(V(0, -L * ar - 0.06, 0)); gL.setH(0.05 * ar); gL.material.opacity = ar;
      aL.position.copy(aA.position).add(V(0, 0.07, 0)); aL.setH(0.05 * ar); aL.material.opacity = ar;
      return { dof: { focus: c.position.distanceTo(pos), aperture: 0.008, maxblur: 0.01 }, bloom: 0.45 };
    },
  };
}

// ============ S10: bowling ball rides down, 140+ mph, the street rushes up ============
const BOWL_VT = 80;
function s10(ctx) {
  const b = bowlingBall();
  const T = B.s11 - B.s10;
  const tauAt = t => kf(t, [[0, 1.2], [B.label140 + 0.6 - B.s10, 8.6], [T, 10.2]], x => x);
  const H = 300;
  return fallRig(ctx, {
    obj: b, vt: BOWL_VT, wallZ: -1.3, fov: 36,
    tau: tauAt,
    scroll: t => fallS(1.2 + t * 1.3, BOWL_VT),
    groundY: t => -(H - H * easeIn(range(t, 0, T))) - 0.2,
    motion: (t) => ({ pos: V(0, 0, 0), rot: [t * 7, 0.3, t * 2] }),
    arrows: () => 0,
    speedo: t => smooth(range(t, 0.4, 0.9)) * (1 - smooth(range(t, T - 2.3, T - 1.8))),
    mph: (t, v) => Math.min(150, v * MPH), speedoUp: -1.9, speedoSide: 0.2, speedoH: 0.75, street: true,
    camFn: (t, P) => {
      // above and outside the ball looking down the facade; the street grows below
      const k = glide(range(t, 0, T));
      const kd = easeIn(range(t, T - 2.2, T));
      return { pos: P.clone().add(V(lerp(0.5, 0.3, k), lerp(1.2, 0.95, k), lerp(0.9, 0.6, k))), look: P.clone().add(V(0, lerp(-0.35, -2.5, kd), lerp(0, 0.6, kd))), fov: lerp(36, 46, k), aperture: 0.004, shake: 1.5 + 3 * k };
    },
  });
}

// ============ S11: impact: the concrete cracks ============
function s11({ makeStage }) {
  const scene = stage(makeStage, { fog: [0xa7c8ec, 30, 300] });
  const st = street(scene);
  sunAt(scene, V(0, 0, 0.5), 3);
  const b = bowlingBall(); scene.add(b);
  const P = V(0.1, 0, 0.4);
  const crack = crackDecal(2.4, { seed: 14, branches: 12 });
  crack.rotation.x = -Math.PI / 2; crack.position.copy(P).add(V(0, 0.003, 0)); scene.add(crack);
  const rip = rippleOverlay(st.sidewalk);
  const ch = debris(46, { seed: 3, size: 0.045, speed: 2.6, up: 1.0 }); ch.position.copy(P); scene.add(ch);
  const ds = dust(26, { seed: 6, size: 0.9, spread: 1.6, rise: 0.7 }); ds.position.copy(P); scene.add(ds);
  const sp = sparks(50, { speed: 1.6, spread: 1.2, gravity: -4, life: 0.5, size: 0.03, seed: 2, dir: V(0, 1, 0), color: [1, 0.85, 0.55] });
  sp.position.copy(P).add(V(0, 0.05, 0)); scene.add(sp);
  const bs = streak(0xf0e8ff); scene.add(bs);
  const c = cam(34);
  const TI = B.impact - B.s11;
  const slow = 0.18;
  return {
    scene, camera: c,
    update(t) {
      const lt = t - TI;
      const u = lt < 0 ? lt : lt * slow;
      if (u < 0) b.position.copy(P).add(V(0, b.R - u * 60, 0));
      else b.position.copy(P).add(V(0, b.R - Math.min(0.05, u * 3), 0));
      b.rotation.set(t * 5, 0.3, 0);
      bs.set(b.position.clone().add(V(0, 4, 0)), b.position, b.R * 0.8, u < 0 ? 0.4 : 0);
      crack.grow(lt < 0 ? 0 : easeOut(range(lt, 0, 1.5)));
      const ru = rip.material.uniforms;
      ru.uCenter.value.copy(st.sidewalk.worldToLocal(P.clone()));
      ru.uAmp.value = lt > 0 ? Math.min(1, lt * 5) * (1 - smooth(range(lt, 1.5, 2.6))) : 0;
      ru.uRadius.value = lt > 0 ? 0.1 + easeOut(range(lt, 0, 1.6)) * 1.6 : 0;
      ru.uSpot.value = 0.12; ru.uRings.value = 26; ru.uTime.value = t;
      ch.update(u * 2.4); ds.update(Math.max(-1, lt * 0.6)); sp.update(u * 2);
      // frozen-moment orbit around the impact
      const a = lerp(-0.9, 0.9, glide(range(t, 0, 3.2)));
      const R = lerp(1.6, 1.25, glide(range(t, 0, 3.2)));
      const kick = lt > 0 ? Math.exp(-lt * 5) : 0;
      const s = shake(t * 3, 0.3 + kick * 7);
      place(c, [P.x + Math.sin(a) * R + s[0], 0.42 + s[1], P.z + Math.cos(a) * R], [P.x, 0.12, P.z]);
      return { dof: { focus: c.position.distanceTo(P), aperture: 0.006, maxblur: 0.01 }, bloom: 0.5 + kick * 0.5 };
    },
  };
}

// ============ S12: weight against air: the three side by side ============
function s12({ makeStage }) {
  const scene = stage(makeStage, { fog: [0xa7c8ec, 30, 300] });
  street(scene);
  sunAt(scene, V(0, 0, 0.6), 1.5);
  const items = [
    { o: penny(), x: -0.17, air: 1.0, name: 'penny' },
    { o: golfBall(), x: -0.05, air: (11.2 / 38) ** 2, name: 'golf ball' },
    { o: bowlingBall(), x: 0.13, air: (11.2 / 80) ** 2, name: 'bowling ball' },
  ];
  const Z = 0.6;
  for (const it of items) {
    scene.add(it.o);
    it.o.position.set(it.x, it.o.R && it.name === 'penny' ? it.o.T / 2 : it.o.R, Z);
    it.g = forceArrow(0xe5443a); it.a = forceArrow(0x3f8cff); scene.add(it.g, it.a);
    it.l = label(it.name, { size: 54 }); scene.add(it.l);
  }
  const head = label('air vs. gravity at 25 mph', { size: 46, w: 1024, h: 128, bg: 'rgba(14,18,26,0.85)' }); scene.add(head);
  const c = cam(30);
  const T = B.s13 - B.s12;
  return {
    scene, camera: c,
    update(t) {
      items.forEach((it, i) => {
        const ar = smooth(range(t, 1.7 + i * 0.3, 2.2 + i * 0.3));
        const top = it.o.position.y + (it.name === 'penny' ? 0.02 : it.o.R) + 0.03;
        const L = 0.11, W = 0.005;
        it.g.position.set(it.x + 0.018, top + L * ar + 0.01, Z); it.g.set(L * ar, W, false);
        it.a.position.set(it.x - 0.018, top, Z); it.a.set(L * ar * it.air, W, true);
        it.l.position.set(it.x, -0.02, Z + 0.1); it.l.setH(0.03 * ar); it.l.material.opacity = ar;
      });
      const hk = smooth(range(t, 2.9, 3.3));
      head.position.set(0.0, 0.38, Z); head.setH(0.04 * hk); head.material.opacity = hk;
      if (items[2].o.children[0]) items[2].o.rotation.y = t * 0.2;
      items[1].o.rotation.y = t * 0.4;
      // start on the penny, pull back to the line-up
      const k = glide(range(t, 0, 3.6));
      place(c, [lerp(-0.12, 0.0, k), lerp(0.07, 0.36, k), lerp(Z + 0.2, Z + 1.55, k)], [lerp(-0.17, 0.0, k), lerp(0.02, 0.16, k), Z]);
      return { dof: { focus: c.position.distanceTo(V(lerp(-0.17, 0.0, k), 0.05, Z)), aperture: lerp(0.03, 0.006, k), maxblur: 0.012 }, bloom: 0.4 };
    },
  };
}

// ============ S13: "the penny? safe." then a shadow grows ============
function s13({ makeStage }) {
  const scene = stage(makeStage, { fog: [0xa7c8ec, 30, 300] });
  street(scene);
  sunAt(scene, V(0, 1, 0.4), 3, [-1, 8, 2]);
  const guy = person({ shirt: 0x47a86b, pants: 0x3a3a44, hair: 0x2a1a10 });
  guy.root.position.set(0, 0, 0.4); guy.root.rotation.y = 0.15; scene.add(guy.root);
  const p = penny(); p.scale.setScalar(1.5); scene.add(p);
  const shadowM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false, map: (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })() });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowM);
  shadow.rotation.x = -Math.PI / 2; shadow.position.set(0.05, 0.004, 0.45); shadow.renderOrder = 4; scene.add(shadow);
  const c = cam(32);
  const TF = B.finalPush - B.s13;
  return {
    scene, camera: c,
    update(t) {
      // flip and catch (0.2 -> 1.0), grin; then the shadow; he looks up
      const flip = range(t, 0.25, 1.05);
      const up = smooth(range(t, TF - 0.1, TF + 0.5));
      pose(guy, t, { neck: [-0.5 * up, 0, 0], head: [-0.55 * up, 0, 0], chest: [-0.05 * up, 0, 0] });
      guy.setMouth(lerp(0.12, 0.85, up));
      const handP = wpos(guy.j.chest, V(-0.12, 0.08 + 0.05 * Math.sin(Math.PI * smooth(range(t, 0.1, 0.35))), 0.42));
      ikArm(guy, 'r', handP, wpos(guy.j.chest, V(-0.6, -0.4, 0.2)), V(0, 1, 0));
      const pin = pinch(guy).add(V(0, 0.015, 0));
      if (flip > 0 && flip < 1) {
        p.position.copy(pin).add(V(0, 0.55 * 4 * flip * (1 - flip), 0));
        p.rotation.set(flip * Math.PI * 10, 0, 0);
      } else { p.position.copy(pin); p.rotation.set(0, 0, 0); }
      const sk = easeIn(range(t, TF - 0.3, TF + 1.6));
      shadow.scale.setScalar(0.05 + sk * 0.9); shadowM.opacity = 0.65 * smooth(range(t, TF - 0.3, TF + 0.4));
      // medium on him, then a fast push in to his face as he looks up
      const k = glide(range(t, 0, TF));
      const kp = easeIn(range(t, TF + 0.2, TF + 2.2)) * 0.9;
      const face = wpos(guy.j.head, V(0, 0.1, 0.05));
      const pos = V(lerp(0.45, 0.3, k), lerp(1.55, 1.6, k), lerp(2.2, 1.8, k)).lerp(face.clone().add(V(0.04, 0.22, 0.38)), kp);
      const look = V(0.0, lerp(1.45, 1.5, k), 0.4).lerp(face, kp);
      const s = shake(t * 2, 0.3 + kp * 2);
      place(c, [pos.x + s[0], pos.y + s[1], pos.z], [look.x, look.y, look.z]);
      return { dof: { focus: c.position.distanceTo(face), aperture: 0.008, maxblur: 0.01 }, bloom: 0.4, exposure: 1 - 0.25 * sk };
    },
  };
}

export const SHOTS = [
  { start: B.s1, end: B.s2, build: s1 },
  { start: B.s2, end: B.s3a, build: s2 },
  { start: B.s3a, end: B.s3b, build: s3a },
  { start: B.s3b, end: B.s4, build: s3b },
  { start: B.s4, end: B.s5, build: s4 },
  { start: B.s5, end: B.s6, build: s5 },
  { start: B.s6, end: B.s7a, build: s6 },
  { start: B.s7a, end: B.s7b, build: s7a },
  { start: B.s7b, end: B.s8, build: s7b },
  { start: B.s8, end: B.s9, build: s8 },
  { start: B.s9, end: B.s10, build: s9 },
  { start: B.s10, end: B.s11, build: s10 },
  { start: B.s11, end: B.s12, build: s11 },
  { start: B.s12, end: B.s13, build: s12 },
  { start: B.s13, end: B.end + 1, build: s13 },
];
