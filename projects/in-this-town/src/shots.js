// "In This Town, Everyone Buys Expensive Shoes" — every shot is a pure function of the absolute time t,
// cut and timed from the measured voice track (src/beats.json via src/cuts.js).
import * as THREE from 'three';
import { kf, lerp, smooth, easeOut, easeIn, easeInOut, range, clamp, V, cam, place, shake } from './anim.js';
import { makeCast, makeCrowd, makeSlipper, RIG } from './chars.js';
import { stand, showOff, laugh, jump, hop, runPose, clap, lookUp, examine, nod, coach, awe, mix, grounded } from './acting.js';
import { townSquare, backyard, stadium, brick, brickStack, medal, batteryIcon, applyLight, BAR_H } from './sets.js';
import { blinkAt } from './motion.js';
import { timeline } from './cuts.js';

const BJ = await (await fetch('./src/beats.json')).json();
const { T, cuts } = timeline(BJ);
export const DURATION = 40.0;
export const CAPTIONS = [];  // captions are drawn by the Remotion layer
export const FADES = [];
const CUT = Object.fromEntries(cuts.map(c => [c.id, c]));

// ---------------- shared helpers ----------------
function stage(makeStage, size = 6) {
  const s = makeStage({ shadowSize: size });
  s.traverse(o => { if (o.isMesh && o.material?.isShadowMaterial) o.visible = false; });
  return s;
}
function shadowsAt(scene, c, size = 5) {
  const k = scene.userData.key, d = k.position.clone().sub(k.target.position).normalize().multiplyScalar(12);
  k.target.position.copy(c); k.position.copy(c).add(d);
  const sc = k.shadow.camera; sc.left = sc.bottom = -size; sc.right = sc.top = size; sc.far = 40; sc.updateProjectionMatrix();
}
const wpos = (o) => { o.updateWorldMatrix(true, false); return new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); };
// camera punch synced to the exhalations
const kick = (t, beats, amp = 1) => { let s = 0; for (const b of beats) if (t > b) s += Math.exp(-(t - b) * 10) * Math.sin((t - b) * 42) * amp; return s; };
function aim(c, pos, look, t, { kickBeats = [], kickAmp = 0, hand = 1, fov } = {}) {
  const s = shake(t, hand), k = kick(t, kickBeats, kickAmp) * 0.035;
  if (fov) { c.fov = fov; c.updateProjectionMatrix(); }
  place(c, [pos[0] + s[0], pos[1] + s[1] + k, pos[2] + s[2]], [look[0], look[1] + k * 0.6, look[2]]);
}
const faceT = (ch, name, t, look = [0, 0], extra = []) => ch.setFace(name, { blink: blinkAt(t, extra), look });
function setGlow(ch, k) {
  if (!ch._glow) { ch._glow = []; for (const s of [ch.j.lShoe, ch.j.rShoe]) s.traverse(o => { if (o.isMesh && o.material.emissiveIntensity > 1.5) ch._glow.push([o.material, o.material.emissiveIntensity]); }); }
  for (const [m, base] of ch._glow) m.emissiveIntensity = base * k;
}
const dofAt = (c, p, ap = 0.006, mb = 0.01) => ({ focus: c.position.distanceTo(p), aperture: ap, maxblur: mb });
const all = [0, 1, 2, 3, 4, 5];

// the big jump: takeoff on the first exhalation, a slow-motion hang over the bar (cartoon physics),
// real time again for the landing. tau(t) = jump-clock seconds.
const J = { t0: T.h3[0], TP: 1.35, H: 2.25, x0: -1.2, x1: 1.8, s0: T.h3[1] - 0.22, s1: T.H(3).end + 0.12, slow: 0.33 };
const TAU = (() => { const tab = [], dt = 1 / 600; let tau = 0;
  for (let t = J.t0; t <= 41; t += dt) { tab.push(tau); const r = 1 - (1 - J.slow) * (smooth((t - J.s0) / 0.15) - smooth((t - J.s1) / 0.15)); tau += r * dt; } return tab; })();
const tau = t => t <= J.t0 ? t - J.t0 : TAU[Math.min(TAU.length - 1, Math.round((t - J.t0) * 600))];
J.tl = (() => { for (let t = J.t0; t < 41; t += 1 / 600) if (tau(t) >= J.TP) return t; })();   // touchdown on the mat
const RUN = { tA: CUT.run.start - 1.7, v: 0 };
RUN.v = (J.x0 - -8.5) / (J.t0 - CUT.run.start);
const MAT_TOP = 0.55;
// hero during the competition (run-up, jump, landing on the mat, victory)
function heroComp(h, t) {
  let x, y = 0, pose, squash = 0, rz = 0;
  const runX = t => J.x0 - RUN.v * (J.t0 - t);
  if (t < CUT.run.start) { // waiting at the start of the run-up, bouncing on his toes
    x = runX(CUT.run.start); pose = grounded({ ...stand(t), lKn: [0.12 + Math.abs(Math.sin(t * 6)) * 0.12, 0, 0], rKn: [0.12 + Math.abs(Math.sin(t * 6 + 1.5)) * 0.12, 0, 0], lSh: [0.1, 0, 0.3], rSh: [0.1, 0, -0.3] });
  } else if (t < J.t0) {
    x = runX(t);
    const base = runPose((x + 8.5) / 1.7);
    const jp = jump(t, { t0: J.t0, T: 1, H: 0, base, crouch: 0.2 });
    pose = jp.pose; squash = jp.squash;
  } else {
    const ta = tau(t), u = clamp(ta / J.TP);
    if (ta < J.TP) {
      x = lerp(J.x0, J.x1, u); y = 4 * J.H * u * (1 - u) + MAT_TOP * u * u;
      const jp = jump(J.t0 + u * 0.9, { t0: J.t0, T: 0.9, H: 0, tuck: 1 }); pose = jp.pose; squash = jp.squash;
      rz = Math.sin(Math.PI * u) * 0.35; // lays back a little over the bar
    } else {
      x = J.x1; const r = t - J.tl;
      const jp = jump(J.t0 + 0.9 + r, { t0: J.t0, T: 0.9, H: 0, tuck: 1, rec: 0.5 }); pose = jp.pose; squash = jp.squash;
      y = MAT_TOP - 0.07 * Math.exp(-r * 6) * Math.sin(Math.min(Math.PI, r * 14)) ;
      if (r > 0.55) { const k = smooth((r - 0.55) / 0.35); pose = mix(pose, { ...stand(t), rSh: [-2.6, 0, -0.35], rEl: [-0.2, 0, 0], lSh: [-0.3, 0, 0.5] }, k); } // fist up
    }
  }
  h.setPose(pose); h.root.position.set(x, y, 0); h.root.rotation.set(0, Math.PI / 2, rz);
  return { x, y };
}
const slipLost = t => t >= J.t0 && tau(t) >= tau(T.h3[2]);
// the escaped slipper: slides off on the third exhalation, then flies (cartoon gravity) over the stadium wall
const SLIP = { g: 4.0 };
function slipperInit(scene) {
  if (SLIP.p0) return;
  const h = makeCast('hero'); scene.add(h.root);
  heroComp(h, T.h3[2]); h.root.updateWorldMatrix(true, true);
  SLIP.p0 = wpos(h.j.rShoe); SLIP.q0 = new THREE.Quaternion(); h.j.rShoe.getWorldQuaternion(SLIP.q0);
  SLIP.fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(SLIP.q0);
  scene.remove(h.root);
  SLIP.tau0 = tau(T.h3[2]);
  SLIP.p1 = SLIP.p0.clone().addScaledVector(SLIP.fwd, 0.2);
  const sWall = tau(T.stadium - 0.1) - SLIP.tau0 - 0.12;
  SLIP.vx = (15.3 - SLIP.p1.x) / sWall;
  SLIP.vy = (5.8 - SLIP.p1.y + 0.5 * SLIP.g * sWall * sWall) / sWall;
}
function slipperAt(s, t) { // positions the loose slipper prop; returns false while still on the foot
  const d = tau(t) - SLIP.tau0;
  if (t < J.t0 || d < 0) { s.visible = false; return false; }
  s.visible = true;
  if (d < 0.12) { const k = d / 0.12; s.position.copy(SLIP.p0).addScaledVector(SLIP.fwd, 0.2 * k * k); s.quaternion.copy(SLIP.q0); s.rotateX(-0.6 * k); return true; }
  const e = d - 0.12;
  s.position.set(SLIP.p1.x + SLIP.vx * e, SLIP.p1.y + SLIP.vy * e - 0.5 * SLIP.g * e * e, SLIP.p1.z - 0.25 * e);
  s.quaternion.copy(SLIP.q0); s.rotateX(-0.6 - e * 7.5); s.rotateZ(e * 2.2);
  return true;
}

// spectators on the field behind the run-up (fixed layout for every competition shot)
const FIELD = { kevin: [-3.6, -2.3], grandma: [-4.35, -2.45], crowd: [[-6.3, -2.7], [-5.6, -3.1], [-5.0, -2.6], [-2.85, -2.75], [-2.2, -3.15], [-1.55, -2.7]] };
function fieldPeople(scene, extra = {}) {
  const kev = makeCast('kevin', extra.kevin), gma = makeCast('grandma', extra.grandma), cr = all.map(i => makeCrowd(i, extra.crowd));
  kev.root.position.set(FIELD.kevin[0], 0, FIELD.kevin[1]); gma.root.position.set(FIELD.grandma[0], 0, FIELD.grandma[1]);
  cr.forEach((c, i) => c.root.position.set(FIELD.crowd[i][0], 0, FIELD.crowd[i][1]));
  [kev, gma, ...cr].forEach(c => scene.add(c.root));
  return { kev, gma, cr, everyone: [kev, gma, ...cr] };
}
const faceToward = (ch, x, z) => { ch.root.rotation.y = Math.atan2(x - ch.root.position.x, z - ch.root.position.z); };

// ======================= 1. town square =======================
const HERO0 = V(-1.75, 0, 1.45);
function crowdRow(scene) { // six show-offs in a row that recedes from camera-right towards the shop
  return all.map(i => { const c = makeCrowd(i); c.root.position.set(1.9 - i * 0.62, 0, 0.55 - i * 0.62); c.root.rotation.y = 0.75; scene.add(c.root); return c; });
}
function town({ makeStage }) {
  const scene = stage(makeStage, 7); townSquare(scene); shadowsAt(scene, V(0, 0, -0.5), 7);
  const hero = makeCast('hero'); scene.add(hero.root); hero.root.position.set(HERO0.x, 0, HERO0.z); hero.root.rotation.y = 0.55;
  const cr = crowdRow(scene);
  const c = cam(38);
  return { scene, camera: c, update(lt, t) {
    cr.forEach((k, i) => { const P = showOff(t, i); P.drop += Math.abs(Math.sin(t * 3.1 + i * 1.7)) * 0.0; k.setPose(P); faceT(k, i % 3 === 1 ? 'smug' : 'grin', t + i, [0, -0.1]); });
    const look = smooth(range(t, 1.2, 2.6));
    hero.setPose({ ...stand(t), neck: [0.45 * look + 0.05, 0, 0], head: [0.25 * look, 0, 0], spine: [0.1 * look, 0, 0], lSh: [0.05, 0, 0.1], rSh: [0.05, 0, -0.1] });
    faceT(hero, look > 0.5 ? 'worried' : 'neutral', t, [0.1, lerp(0, 1, look)]);
    // slow push on the show-offs, pan across to the outsider, push in on him
    const k = easeInOut(range(t, 1.35, CUT.town.end));
    const pos = kf(t, [[0, [3.3, 1.4, 5.9]], [1.5, [2.7, 1.3, 5.0]], [CUT.town.end, [-1.3, 1.25, 4.7]]], easeInOut);
    const lk = kf(t, [[0, [0.55, 0.95, -0.75]], [1.45, [0.45, 0.9, -0.7]], [2.3, [-1.6, 0.85, 1.2]], [CUT.town.end, [-1.75, 0.95, 1.45]]], easeInOut);
    aim(c, pos, lk, t, { hand: 0.6 });
    return { bloom: 0.55, dof: dofAt(c, V(HERO0.x, 0.7, HERO0.z), 0.0015 * k, 0.006) };
  } };
}
function slipperCU({ makeStage }) {
  const scene = stage(makeStage, 4); townSquare(scene); shadowsAt(scene, V(2, 0, 0.5), 3);
  const hero = makeCast('hero'); scene.add(hero.root); hero.root.position.set(HERO0.x, 0, HERO0.z); hero.root.rotation.y = 0.55;
  const cr = crowdRow(scene);
  const c = cam(30);
  return { scene, camera: c, update(lt, t) {
    cr.forEach((k, i) => k.setPose(showOff(t, i)));
    const w = Math.sin(lt * 9) * 0.12 * smooth(range(lt, 0.35, 0.5)) * (1 - smooth(range(lt, 0.8, 1.0)));
    hero.setPose({ ...stand(t), neck: [0.5, 0, 0], head: [0.25, 0, 0], spine: [0.1, 0, 0], lAn: [w, 0, 0], rAn: [-w * 0.6, 0, 0] });
    const k = easeOut(range(lt, 0, 1.0));
    const f = V(HERO0.x + 0.05, 0.09, HERO0.z + 0.12);
    aim(c, [f.x + lerp(0.75, 0.62, k), lerp(0.5, 0.42, k), f.z + lerp(1.35, 1.15, k)], [f.x, f.y + 0.03, f.z], t, { hand: 0.4 });
    return { bloom: 0.75, dof: dofAt(c, f, 0.01, 0.012) };
  } };
}

// ======================= 2. backyard: first attempts (H1) =======================
function yard(makeStage, light = 'day') { const s = stage(makeStage, 5); backyard(s, light); shadowsAt(s, V(0, 0, 0), 4); return s; }
function h1a({ makeStage }) {
  const scene = yard(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  hero.root.rotation.y = 0.6; const c = cam(38);
  return { scene, camera: c, update(lt, t) {
    const jp = jump(t, { t0: T.h1[0], T: 0.22, H: 0.04, crouch: 0.2, tuck: 0.15, rec: 0.35 });
    hero.setPose(jp.pose); hero.root.position.set(0, jp.y, 0);
    faceT(hero, jp.phase === 'ground' && t > T.h1[0] ? 'worried' : 'determined', t, [0.2, 0.3]);
    aim(c, [2.3, 1.05, 3.7], [0, 0.72, 0], t, { kickBeats: [T.h1[0]], kickAmp: 0.8 });
    return { bloom: 0.4 };
  } };
}
function h1b({ makeStage }) {
  const scene = yard(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  hero.root.rotation.y = 0.9; const c = cam(36);
  return { scene, camera: c, update(lt, t) {
    const t0 = T.h1[1], jp = jump(t, { t0, T: 0.5, H: 0.36, crouch: 0.22, tuck: 0.8, rec: 0.5 });
    const u = clamp((t - t0) / 0.5), land = t - t0 - 0.5;
    const wob = land > 0 ? Math.exp(-land * 4) * Math.sin(land * 16) : 0;
    const P = jp.pose;
    if (land > 0) { P.lSh = [-2.2 + Math.sin(land * 22) * 0.6, 0, 1.2]; P.rSh = [-1.0 + Math.cos(land * 20) * 0.7, 0, -1.3]; P.rHip = [-0.6, 0, -0.3]; P.rKn = [0.9, 0, 0]; }
    hero.setPose(P);
    hero.root.position.set(lerp(-0.25, 0.35, u) + (land > 0 ? 0.05 * Math.sin(land * 7) : 0), jp.y, lerp(0, 0.15, u));
    hero.root.rotation.set(0, 0.9, wob * 0.28 + (land > 0 ? 0.08 : 0));
    faceT(hero, land > 0.02 ? 'wince' : 'determined', t, [0, 0.2]);
    aim(c, [-2.6, 1.1, 4.0], [hero.root.position.x + 0.1, 1.0, hero.root.position.z], t, { kickBeats: [t0], kickAmp: 1.0 });
    return { bloom: 0.4 };
  } };
}
function h1c({ makeStage }) {
  const scene = yard(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  hero.root.position.set(0.35, 0, 0.15); hero.root.rotation.y = 0.75; const c = cam(30);
  return { scene, camera: c, update(lt, t) {
    const b = T.h1[2], ex = t > b ? Math.exp(-(t - b) * 5) : 0;
    const crouch = smooth(range(t, b + 0.45, CUT.h1c.end));
    const P = { ...stand(t), spine: [0.08 + crouch * 0.3, 0, 0], neck: [-0.1 - crouch * 0.2, 0, 0], lSh: [0.2 + crouch * 0.6, 0, 0.2], rSh: [0.2 + crouch * 0.6, 0, -0.2], lEl: [-0.8, 0, 0], rEl: [-0.8, 0, 0] };
    P.lHip = [-0.5 * crouch, 0, 0.06]; P.rHip = [-0.5 * crouch, 0, -0.06]; P.lKn = [0.9 * crouch, 0, 0]; P.rKn = [0.9 * crouch, 0, 0];
    grounded(P); P.squash = -ex * 0.05; P.breath = ex * 3; P.hair = [ex * 0.3, 0, 0];
    hero.setPose(P);
    faceT(hero, 'determined', t, [0.25, 0.05]);
    const head = wpos(hero.j.head).add(V(0, 0.2, 0));
    const k = easeOut(range(lt, 0, 1.1));
    aim(c, [head.x + 1.0 - k * 0.1, head.y + 0.02, head.z + 1.3 - k * 0.15], [head.x, head.y - 0.08, head.z], t, { kickBeats: [b], kickAmp: 0.6 });
    return { bloom: 0.35, dof: dofAt(c, head, 0.01, 0.012) };
  } };
}

// ======================= 3. Kevin's rockets, Grandma's subscription =======================
function kevin({ makeStage }) {
  const scene = stage(makeStage, 4); townSquare(scene); shadowsAt(scene, V(0, 0, 0), 3);
  const kev = makeCast('kevin'); scene.add(kev.root); kev.root.rotation.y = 0.2; const c = cam(36);
  const ign = T.boosters - 0.55;
  return { scene, camera: c, update(lt, t) {
    const click = smooth(range(t, ign - 0.5, ign - 0.3)) - smooth(range(t, ign - 0.25, ign - 0.05));
    const fly = smooth(range(t, ign + 0.05, ign + 0.6)), wob = fly * (0.5 + 0.5 * smooth(range(t, ign + 0.6, ign + 1.4)));
    const P = fly > 0 ? { ...stand(t), lSh: [-0.3 + Math.sin(t * 13) * 1.2 * wob, 0, 1.0 + Math.sin(t * 9) * 0.3], rSh: [-0.3 - Math.sin(t * 12) * 1.2 * wob, 0, -1.0 - Math.cos(t * 8) * 0.3], lEl: [-0.3, 0, 0], rEl: [-0.3, 0, 0],
      lHip: [-0.15 * Math.sin(t * 10) * wob, 0, 0.06], rHip: [0.15 * Math.sin(t * 10) * wob, 0, -0.06], lKn: [0.2, 0, 0], rKn: [0.2, 0, 0], lAn: [-0.2 * fly, 0, 0], rAn: [-0.2 * fly, 0, 0] }
      : { ...stand(t), lHip: [0, 0, 0.04 - click * 0.12], rHip: [0, 0, -0.04 + click * 0.12], lSh: [0.1, 0, 0.6 * click + 0.15], rSh: [0.1, 0, -0.6 * click - 0.15], lAn: [click * 0.4, 0, 0], rAn: [click * 0.4, 0, 0] };
    kev.setPose(P);
    kev.setRockets(fly * (0.85 + 0.15 * Math.sin(t * 47) + 0.1 * Math.sin(t * 31)));
    kev.root.position.set(Math.sin(t * 2.3) * 0.04 * wob, fly * 0.38 + Math.sin(t * 7) * 0.03 * wob, 0);
    kev.root.rotation.set(Math.sin(t * 5.1) * 0.06 * wob, 0.2 + Math.sin(t * 3.3) * 0.12 * wob, Math.sin(t * 6.3) * 0.11 * wob);
    faceT(kev, t < ign ? 'smug' : t < ign + 0.7 ? 'grin' : 'worried', t, [0, fly > 0.5 ? 0.6 : 0]);
    const k = easeInOut(range(lt, 0, CUT.kevin.end - CUT.kevin.start));
    aim(c, [lerp(0.75, 0.6, k), lerp(0.95, 0.7, k), lerp(4.9, 4.4, k)], [0, lerp(1.1, 1.3, k), 0], t, { hand: 0.6 });
    return { bloom: 0.6 };
  } };
}
function grandma({ makeStage }) {
  const scene = stage(makeStage, 4); townSquare(scene); shadowsAt(scene, V(0, 0, 0), 3);
  const g = makeCast('grandma'); scene.add(g.root); g.root.rotation.y = 0.25;
  const bat = batteryIcon(); scene.add(bat); bat.position.set(0.12, 1.72, 0.15); bat.rotation.y = 0.15;
  const c = cam(36);
  const tap1 = CUT.grandma.start + 0.35, tap2 = tap1 + 0.3, on = tap2 + 0.15, drain0 = T.subscription - 0.05, drain1 = drain0 + 0.45;
  return { scene, camera: c, update(lt, t) {
    const tap = Math.max(Math.sin(Math.PI * range(t, tap1 - 0.12, tap1 + 0.12)), Math.sin(Math.PI * range(t, tap2 - 0.12, tap2 + 0.12)));
    const P = { ...stand(t), rHip: [-0.25 * tap, 0, -0.06], rKn: [0.25 * tap, 0, 0], rAn: [0.5 * tap, 0, 0], neck: [0.35, 0, 0], head: [0.1, 0, 0] };
    const dead = smooth(range(t, drain1, drain1 + 0.15));
    if (t > on) { P.neck = [lerp(0.25, -0.05, smooth(range(t, on, on + 0.4))), 0, 0]; }
    if (dead > 0) { P.lSh = [-0.6 * dead, 0, 0.5 * dead]; P.rSh = [-0.6 * dead, 0, -0.5 * dead]; P.lEl = [-1.6 * dead, 0, 0]; P.rEl = [-1.6 * dead, 0, 0]; P.neck = [0.3 * dead, 0, 0]; }
    g.setPose(P);
    const charge = t < drain0 ? 1 : 1 - easeIn(range(t, drain0, drain1)) * 0.97;
    setGlow(g, t < on ? 1 : t < drain1 ? 1.8 * (0.4 + 0.6 * charge) : lerp(0.25, 0.02, dead));
    const pop = easeOut(range(t, on, on + 0.25)) * (1 + 0.15 * Math.sin(range(t, on, on + 0.4) * Math.PI));
    bat.visible = t > on; bat.scale.setScalar(Math.max(0.001, pop) * 0.75);
    bat.set(charge, t > drain1 ? (Math.sin(t * 22) > 0 ? 1 : 0) : 0);
    faceT(g, t < on ? 'think' : t < drain1 ? 'happy' : 'shock', t, [t > on && t < drain1 ? 0.6 : 0, t < on ? 0.8 : -0.2]);
    const k = easeInOut(range(lt, 0, CUT.grandma.end - CUT.grandma.start));
    aim(c, [lerp(0.7, 0.55, k), lerp(1.15, 1.1, k), lerp(4.0, 3.6, k)], [0.1, lerp(1.0, 1.02, k), 0], t, { hand: 0.6 });
    return { bloom: 0.65 };
  } };
}

// ======================= 4. "I had slippers. So I practiced." =======================
function examineShot({ makeStage }) {
  const scene = yard(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  const b = brick(); b.rotation.y = Math.PI / 2; b.position.set(0.25, 0.065, 0); scene.add(b);
  const c = cam(36);
  const t0 = T.practiced + 0.22;
  return { scene, camera: c, update(lt, t) {
    const ex = smooth(range(t, CUT.examine.start + 0.1, CUT.examine.start + 0.5)) * (1 - smooth(range(t, T.so - 0.4, T.so - 0.1)));
    let P = examine(t, ex);
    if (t > T.so - 0.1) P = { ...nod(t, T.so), lSh: [0.05, 0, 0.18], rSh: [0.05, 0, -0.18] };
    const jp = jump(t, { t0, T: 0.46, H: 0.3, crouch: 0.22, tuck: 0.7, base: P });
    hero.setPose(jp.pose);
    const u = clamp((t - t0) / 0.46);
    hero.root.position.set(lerp(-0.45, 0.85, smooth(u)), jp.y, 0);
    hero.root.rotation.y = lerp(0.9, Math.PI / 2, smooth(range(t, T.so, T.so + 0.4)));
    faceT(hero, ex > 0.3 ? 'think' : t < T.so ? 'neutral' : 'determined', t, [0, ex > 0.3 ? 0.9 : 0]);
    const k = easeInOut(range(lt, 0, 3.2));
    aim(c, [lerp(0.3, 0.9, k), lerp(1.15, 1.05, k), lerp(4.0, 4.4, k)], [lerp(-0.4, 0.2, k), 0.9, 0], t, { kickBeats: [t0], kickAmp: 0.4 });
    return { bloom: 0.4 };
  } };
}

// ======================= 5. the practice montage (H2): morning brick, noon stack, sunset fence =======================
// path runs toward -z; the camera sits off to the side so he moves left-to-right on screen
function hurdle(hero, t, { tA, t0, zA, z0, z1, T: air, H, base = 1 }) {
  let z, P, y = 0, sq = 0;
  if (t < t0) { z = lerp(zA, z0, (t - tA) / (t0 - tA)); }
  else { z = lerp(z0, z1, clamp((t - t0) / air)); if (t > t0 + air) z = z1 - (1 - Math.exp(-(t - t0 - air) * 6)) * 0.15; }
  const runK = 0.75 * base;
  const jp = jump(t, { t0, T: air, H, crouch: 0.2, base: runPose((zA - z) / 1.4, runK), tuck: 1 });
  P = jp.pose; y = jp.y; sq = jp.squash;
  if (jp.phase === 'ground' && t > t0) P = mix(P, { ...stand(t), rSh: [-2.5, 0, -0.3], lSh: [0.3, 0, 0.4] }, smooth(range(t, t0 + air + 0.25, t0 + air + 0.55)));
  P.squash = (P.squash || 0) + sq;
  hero.setPose(P); hero.root.position.set(0, y, z); hero.root.rotation.y = Math.PI;
  return { z, y, phase: jp.phase };
}
function h2({ makeStage }, which) {
  const light = ['morning', 'noon', 'sunset'][which];
  const scene = yard(makeStage, light); const hero = makeCast('hero'); scene.add(hero.root);
  const cut = CUT['h2' + 'abc'[which]], beat = T.h2[which];
  if (which === 0) { const b = brick(); b.position.set(0, 0.065, -0.6); scene.add(b); }
  if (which === 1) { const s = brickStack(3); s.position.set(0, 0, -0.6); scene.add(s); }
  const c = cam(which === 2 ? 44 : 38);
  const cfg = [{ zA: 0.9, z0: -0.15, z1: -1.05, T: 0.46, H: 0.32 }, { zA: 0.9, z0: -0.05, z1: -1.2, T: 0.55, H: 0.62 }, { zA: 0.6, z0: -1.45, z1: -3.05, T: 0.74, H: 1.25 }][which];
  return { scene, camera: c, update(lt, t) {
    const s = hurdle(hero, t, { tA: cut.start - 0.05, t0: beat, ...cfg });
    faceT(hero, s.phase === 'ground' && t > beat ? 'happy' : 'determined', t, [0, 0]);
    const cp = [[4.1, 1.45, 3.2], [4.2, 1.5, 3.0], [3.7, 0.5, 0.9]][which], lk = [[0, 1.3, -0.45], [0, 1.4, -0.5], [0, 1.15, -2.0]][which];
    const k = smooth(range(lt, 0, cut.end - cut.start));
    aim(c, [cp[0] - k * 0.2, cp[1], cp[2] - k * 0.4], [lk[0], lk[1] + (which === 2 ? s.y * 0.3 : 0), lk[2] - k * 0.3], t, { kickBeats: [beat], kickAmp: 0.9 });
    return { bloom: which === 2 ? 0.6 : 0.4 };
  } };
}

// ======================= 6. competition day =======================
function comp(makeStage) { const s = stage(makeStage, 9); stadium(s); shadowsAt(s, V(-2, 0, -1), 9); return s; }
function reveal({ makeStage }) {
  const scene = comp(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  const F = fieldPeople(scene); const c = cam(40);
  return { scene, camera: c, update(lt, t) {
    heroComp(hero, t); faceT(hero, 'determined', t);
    F.everyone.forEach((p, i) => { faceToward(p, hero.root.position.x, 0); p.setPose(i > 1 ? showOff(t, i) : stand(t + i)); faceT(p, i === 0 ? 'smug' : 'grin', t + i); });
    const k = easeInOut(range(lt, 0, CUT.reveal.end - CUT.reveal.start));
    aim(c, [lerp(3.5, 0.2, k), lerp(9.0, 2.6, k), lerp(15.0, 9.4, k)], [lerp(-1.5, -3.6, k), lerp(0.2, 1.2, k), lerp(-3, -1.2, k)], t, { hand: 0.5 });
    return { bloom: 0.45 };
  } };
}
function laughShot({ makeStage }) {
  const scene = comp(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  const F = fieldPeople(scene); const c = cam(34);
  return { scene, camera: c, update(lt, t) {
    heroComp(hero, t); faceT(hero, 'neutral', t, [0.5, 0]);
    const lg = smooth(range(t, T.laughed - 0.45, T.laughed - 0.2));
    F.everyone.forEach((p, i) => {
      faceToward(p, hero.root.position.x, 0.4);
      const L = laugh(t * (1 + i * 0.07) + i);
      if (i > 0) { L.rSh = [0.1, 0, -0.3]; L.rEl = [-1.8, -0.5, 0]; }  // the others hold their bellies
      p.setPose(i === 0 ? mix(stand(t), laugh(t), Math.max(lg, smooth(range(t, CUT.laugh.start, CUT.laugh.start + 0.3)))) : mix(stand(t + i), L, lg));
      faceT(p, (i === 0 ? smooth(range(t, CUT.laugh.start, CUT.laugh.start + 0.3)) : lg) > 0.4 ? 'laugh' : 'smug', t + i);
    });
    // over the hero's slippers (foreground) onto Kevin pointing and laughing
    const kv = F.kev.root.position;
    aim(c, [-6.1, 1.1, 0.2], [kv.x - 0.2, 1.15, kv.z], t, { hand: 0.7 });
    return { bloom: 0.45, dof: dofAt(c, V(kv.x, 1.2, kv.z), 0.004, 0.01) };
  } };
}
function runShot({ makeStage }) {
  const scene = comp(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  const F = fieldPeople(scene); const c = cam(40);
  return { scene, camera: c, update(lt, t) {
    const p = heroComp(hero, t); faceT(hero, 'determined', t);
    F.everyone.forEach((q, i) => { faceToward(q, p.x, 0); q.setPose(i === 0 ? laugh(t) : stand(t + i)); faceT(q, i === 0 ? 'laugh' : 'smug', t + i); });
    aim(c, [p.x + 1.3, 1.05, 4.7], [p.x + 0.9, 0.95, 0], t, { hand: 1.4 });
    return { bloom: 0.45 };
  } };
}
function lookupShot({ makeStage }) {
  const scene = comp(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  const F = fieldPeople(scene); const c = cam(38);
  return { scene, camera: c, update(lt, t) {
    const p = heroComp(hero, t);
    const up = smooth(range(t, CUT.lookup.start + 0.05, CUT.lookup.end + 0.2));
    F.everyone.forEach((q, i) => { faceToward(q, p.x + 1, 0); const P = lookUp(t + i, up * 0.8); q.setPose(i === 0 ? mix(laugh(t), P, smooth(range(t, CUT.lookup.start, CUT.lookup.start + 0.25))) : P); faceT(q, up > 0.3 ? 'awe' : 'neutral', t + i, [0.4, -up]); });
    aim(c, [-4.0, 1.2, 0.9], [-4.3, 1.55, -2.6], t, { hand: 0.6 });
    return { bloom: 0.45, dof: dofAt(c, V(-4, 1.5, -2.5), 0.003, 0.008) };
  } };
}
function h3a({ makeStage }) {
  const scene = comp(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  const F = fieldPeople(scene); const c = cam(40);
  return { scene, camera: c, update(lt, t) {
    const p = heroComp(hero, t); faceT(hero, 'determined', t);
    F.everyone.forEach((q, i) => { faceToward(q, p.x, 0); q.setPose(lookUp(t + i, 0.8)); faceT(q, 'awe', t + i, [0.3, -1]); });
    aim(c, [-1.05, 0.85 + p.y * 0.55, 5.2], [-0.75, 0.95 + p.y * 0.85, 0], t, { kickBeats: [T.h3[0]], kickAmp: 1.2 });
    return { bloom: 0.45 };
  } };
}
function h3b({ makeStage }) {
  const scene = comp(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  fieldPeople(scene).everyone.forEach((q, i) => { faceToward(q, 0, 0); q.setPose(lookUp(i, 1)); q.setFace('awe', { look: [0.3, -1] }); });
  const c = cam(46);
  return { scene, camera: c, update(lt, t) {
    const p = heroComp(hero, t); faceT(hero, 'determined', t, [0.3, 0.6]);
    aim(c, [-0.55, 0.45, 3.5], [0.25, 2.55 + (p.y - 2.6) * 0.4, 0], t, { kickBeats: [T.h3[1]], kickAmp: 0.8 });
    return { bloom: 0.5 };
  } };
}
function h3c({ makeStage }) {
  const scene = comp(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  slipperInit(scene); const s = makeSlipper(); scene.add(s); const c = cam(34);
  return { scene, camera: c, update(lt, t) {
    heroComp(hero, t); const off = slipperAt(s, t); hero.j.rShoe.visible = !off;
    faceT(hero, 'determined', t);
    hero.root.updateWorldMatrix(true, true);
    const f = wpos(hero.j.rAn);
    aim(c, [f.x + 0.3, f.y + 0.25, f.z + 1.7], [f.x + 0.2, f.y + 0.05, f.z], t, { kickBeats: [T.h3[2]], kickAmp: 0.5, hand: 0.4 });
    return { bloom: 0.5, dof: dofAt(c, f, 0.01, 0.012) };
  } };
}
function landing({ makeStage }) {
  const scene = comp(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  const F = fieldPeople(scene); slipperInit(scene); const s = makeSlipper(); scene.add(s);
  const mat = scene.children.find(o => o.userData.mat)?.userData.mat;
  const c = cam(42);
  return { scene, camera: c, update(lt, t) {
    const p = heroComp(hero, t); slipperAt(s, t); hero.j.rShoe.visible = false;
    const r = t - J.tl; if (mat) mat.scale.y = 1 - (r > 0 ? 0.12 * Math.exp(-r * 6) * Math.abs(Math.cos(r * 10)) : 0);
    faceT(hero, r > 0.6 ? 'proud' : 'determined', t);
    F.everyone.forEach((q, i) => { faceToward(q, p.x, 0); q.setPose(lookUp(t + i, r > 0 ? 0.2 : 0.7)); faceT(q, 'shock', t + i, [0.4, r > 0 ? 0 : -0.8]); });
    aim(c, [0.6, 1.9, 9.6], [0.9, 1.55, 0], t, { hand: 0.5 });
    return { bloom: 0.45 };
  } };
}
function flight({ makeStage }) {
  const scene = comp(makeStage); slipperInit(scene); const s = makeSlipper(); scene.add(s); s.scale.setScalar(1.15);
  const c = cam(40); c.far = 400;
  return { scene, camera: c, update(lt, t) {
    slipperAt(s, t); const p = s.position;
    const k = smooth(range(lt, 0, 1.8));
    aim(c, [p.x - lerp(2.4, 3.6, k), p.y - 0.5, p.z + lerp(3.2, 4.4, k)], [p.x + 0.4, p.y + 0.1, p.z], t, { hand: 1.0 });
    return { bloom: 0.45, dof: dofAt(c, p, 0.004, 0.01) };
  } };
}
function stunned({ makeStage }) {
  const scene = comp(makeStage); const F = fieldPeople(scene); const c = cam(36);
  return { scene, camera: c, update(lt, t) {
    F.everyone.forEach((q, i) => { q.root.rotation.y = Math.PI / 2 - 0.55; const P = lookUp(0.3 + i * 0.1, 0.9); P.lSh = [-0.8, 0, 0.5]; P.rSh = [-0.8, 0, -0.5]; P.lEl = [-1.2, 0, 0]; P.rEl = [-1.2, 0, 0]; q.setPose(P); faceT(q, i % 2 ? 'shock' : 'awe', t + i, [0.6, -0.8]); });
    const k = easeOut(range(lt, 0, 1.2));
    aim(c, [lerp(-2.6, -2.9, k), 1.45, lerp(1.9, 1.4, k)], [-3.95, 1.5, -2.5], t, { hand: 0.3 });
    return { bloom: 0.45 };
  } };
}

// ======================= 7. the ceremony =======================
const POD = V(6, 0, -3.2);
function podiumScene(makeStage) {
  const s = stage(makeStage, 5); stadium(s); shadowsAt(s, POD, 4);
  const hero = makeCast('hero'); s.add(hero.root); hero.root.position.set(POD.x - 1.25, 0.7, POD.z); hero.j.rShoe.visible = false;
  const sm = medal(false, 0.75); hero.j.chest.add(sm); sm.position.set(0, 0.06, 0.16);
  const slip = makeSlipper(); s.add(slip); slip.position.set(POD.x + 0.05, 1.0 + 0.135, POD.z + 0.02); slip.rotation.y = -0.55;
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.6), new THREE.MeshPhysicalMaterial({ color: 0xc81e3a, roughness: 0.7, sheen: 1 })); cushion.position.set(POD.x, 1.025, POD.z + 0.1); s.add(cushion);
  const gm = medal(true, 1.6); s.add(gm); gm.position.set(POD.x - 0.27, 1.0 + 0.2, POD.z + 0.33); gm.rotation.set(-1.05, 0.35, 0.15);
  const mayor = makeCast('mayor'); s.add(mayor.root); mayor.root.position.set(POD.x + 0.95, 0, POD.z + 0.8); mayor.root.rotation.y = -0.9;
  return { s, hero, mayor, gm };
}
function silver({ makeStage }) {
  const { s: scene, hero, mayor } = podiumScene(makeStage); const c = cam(34);
  return { scene, camera: c, update(lt, t) {
    const side = smooth(range(t, CUT.silver.start + 1.1, CUT.silver.start + 1.4));
    hero.setPose({ ...stand(t), neck: [0, -0.5 * side, 0], head: [0, -0.15 * side, 0] });
    faceT(hero, side > 0.5 ? 'unimpressed' : 'proud', t, [-0.9 * side, 0]);
    mayor.setPose(clap(t, 1.6)); faceT(mayor, 'proud', t);
    const k = easeInOut(range(lt, 0, 2));
    aim(c, [POD.x - 1.05, lerp(1.75, 1.85, k), POD.z + lerp(3.6, 3.1, k)], [POD.x - 1.22, 1.55, POD.z], t, { hand: 0.5 });
    return { bloom: 0.5, dof: dofAt(c, V(POD.x - 1.25, 1.6, POD.z), 0.003, 0.008) };
  } };
}
function reveal1st({ makeStage }) {
  const { s: scene, hero, mayor, gm } = podiumScene(makeStage); const c = cam(40);
  const star = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false,
    map: (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,240,180,0.7)'); gr.addColorStop(1, 'rgba(255,220,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff'; g.fillRect(60, 0, 8, 128); g.fillRect(0, 60, 128, 8); const t = new THREE.CanvasTexture(cv); return t; })() }));
  scene.add(star);
  return { scene, camera: c, update(lt, t) {
    hero.setPose({ ...stand(t), neck: [0, -0.5, 0], head: [0, -0.15, 0] }); faceT(hero, 'unimpressed', t, [-0.9, 0]);
    mayor.setPose(clap(t, 1.3, { neck: [0.1, 0, 0] })); faceT(mayor, 'proud', t);
    const k = easeInOut(range(lt, 0.1, CUT.reveal1st.end - CUT.reveal1st.start));
    aim(c, [POD.x + lerp(0.6, 0.3, k), lerp(2.3, 1.95, k), POD.z + lerp(4.6, 3.0, k)], [POD.x + lerp(0.4, 0.15, k), lerp(1.05, 1.1, k), POD.z + 0.2], t, { hand: 0.4 });
    const g = Math.max(Math.sin(Math.PI * range(t, CUT.reveal1st.start + 0.05, CUT.reveal1st.start + 0.45)), Math.sin(Math.PI * range(t, T.gold - 0.05, T.gold + 0.35)));
    star.visible = g > 0.01; star.position.copy(gm.position).add(V(0.12, -0.1, 0.12)); star.quaternion.copy(c.quaternion); star.scale.setScalar(0.3 + g * 1.4); star.rotation.z = t * 2;
    return { bloom: 0.6 };
  } };
}

// ======================= 8. everyone wants the training program =======================
const STU = [[-1.5, 0, 'c0'], [-0.5, 0, 'grandma'], [0.5, 0, 'kevin'], [1.5, 0, 'c1'], [-1.0, -1.1, 'c2'], [0.0, -1.1, 'c3'], [1.0, -1.1, 'c4'], [2.0, -1.1, 'c5']];
function classScene(makeStage) {
  const s = yard(makeStage, 'day'); shadowsAt(s, V(0, 0, 0.8), 5);
  const slip = { shoe: 'slipper', rockets: false };
  const stu = STU.map(([x, z, who]) => { const ch = who[0] === 'c' ? makeCrowd(+who[1], slip) : makeCast(who, slip); ch.root.position.set(x, 0, z); s.add(ch.root); ch.who = who; return ch; });
  const hero = makeCast('hero'); s.add(hero.root); hero.root.position.set(0.2, 0, 3.0); hero.root.rotation.y = Math.PI; hero.j.rShoe.visible = false;
  const sm = medal(false, 0.75); hero.j.chest.add(sm); sm.position.set(0, 0.06, 0.16);
  return { s, stu, hero, kev: stu[2] };
}
function lineup({ makeStage }) {
  const { s: scene, stu, hero } = classScene(makeStage); const c = cam(38); hero.root.visible = false;
  return { scene, camera: c, update(lt, t) {
    stu.forEach((q, i) => { faceToward(q, 0.2, 3.0); q.setPose(awe(t + i * 0.3)); faceT(q, 'awe', t + i, [0, -0.15]); });
    hero.setPose(coach(t)); faceT(hero, 'smug', t);
    const k = easeInOut(range(lt, 0, CUT.lineup.end - CUT.lineup.start));
    aim(c, [lerp(-2.0, 1.8, k), 1.35, 3.1], [lerp(-0.9, 0.8, k), 0.95, -0.3], t, { hand: 0.5 });
    return { bloom: 0.55, dof: dofAt(c, V(lerp(-1, 0.9, k), 1, 0), 0.002, 0.006) };
  } };
}
function coachShot({ makeStage }) {
  const { s: scene, stu, hero } = classScene(makeStage); const c = cam(34);
  return { scene, camera: c, update(lt, t) {
    stu.forEach((q, i) => { faceToward(q, 0.2, 3.0); q.setPose(awe(t + i * 0.3)); });
    const P = coach(t); const n = nod(t, CUT.coach.start + 0.55); P.neck = n.neck; P.head = n.head;
    hero.setPose(P); faceT(hero, 'smug', t, [0, 0.1]);
    const k = easeOut(range(lt, 0, 1.4));
    aim(c, [lerp(0.0, 0.05, k), 2.55, lerp(-0.75, -0.45, k)], [0.2, 1.2, 3.0], t, { hand: 0.4 });
    return { bloom: 0.45, dof: dofAt(c, V(0.2, 1.4, 3.0), 0.004, 0.008) };
  } };
}
function classShot({ makeStage }) {
  const { s: scene, stu, hero, kev } = classScene(makeStage); const c = cam(42);
  const ks = [makeSlipper(), makeSlipper()]; ks.forEach(s => scene.add(s));
  const b3 = T.h4[2], launch = b3 + 0.1, hits = [b3 + 0.52, b3 + 0.6];
  return { scene, camera: c, update(lt, t) {
    stu.forEach((q, i) => {
      faceToward(q, 0.2, 3.0);
      let P = coach(t + i), y = 0;
      for (const b of T.h4) { const d = (i * 37 % 7) * 0.012; const hp = hop(t, b + d); if (Math.abs(t - b - d) < 0.7) { P = hp.pose; y = hp.y; } }
      if (q === kev && t > hits[0]) { const r = t - hits[0]; P = { ...stand(t), neck: [-0.35 * Math.exp(-r * 4), 0, 0], head: [-0.2 * Math.exp(-r * 4), 0, 0], lSh: [-0.6, 0, 0.6], rSh: [-0.6, 0, -0.6] }; y = 0; }
      q.setPose(P); q.root.position.y = y;
      faceT(q, q === kev && t > hits[0] - 0.02 ? 'wince' : 'determined', t + i, [0, -0.1]);
    });
    // the coach leads: three tiny hops on the beats
    let P = coach(t), y = 0;
    for (const b of T.h4) { const hp = hop(t, b - 0.02, 0.14); if (Math.abs(t - b) < 0.7) { P = hp.pose; y = hp.y; } }
    hero.setPose(P); hero.root.position.y = y; faceT(hero, 'determined', t);
    // Kevin's slippers: kicked off on the third hop, up, and down onto his face
    kev.root.updateWorldMatrix(true, true);
    const face = wpos(kev.j.head).add(V(0, 0.2, 0)).add(new THREE.Vector3(0, 0, 0.24).applyAxisAngle(V(0, 1, 0), kev.root.rotation.y));
    ks.forEach((s, k) => {
      const shoe = kev.j[k ? 'rShoe' : 'lShoe'];
      const t1 = launch + k * 0.05, t2 = hits[k];
      if (t < t1) { s.visible = false; shoe.visible = true; return; }
      shoe.visible = false; s.visible = true;
      const foot = V(kev.root.position.x + (k ? -0.12 : 0.12), 0.1, kev.root.position.z);
      if (t < t2) { const u = (t - t1) / (t2 - t1); s.position.lerpVectors(foot, face, u); s.position.y += Math.sin(Math.PI * u) * 1.1; s.rotation.set(-u * 8, 0.3 * k, u * 2); }
      else { const r = t - t2; s.position.copy(face).add(V((k ? -0.06 : 0.06), 0.05 - Math.min(r, 0.4) * 1.5 - (r > 0.4 ? (r - 0.4) * 2 : 0), 0.05 + r * 0.2)); s.position.y = Math.max(0.08, s.position.y); s.rotation.set(-Math.PI / 2 - 0.2 + r * 3, 0.3 * k, 0.4); }
    });
    const k = easeInOut(range(lt, 0, 2.4));
    aim(c, [lerp(1.35, 1.2, k), 1.95, lerp(5.6, 5.2, k)], [lerp(0.35, 0.4, k), 0.95, lerp(0.2, 0.3, k)], t, { kickBeats: T.h4, kickAmp: 0.6 });
    return { bloom: 0.45 };
  } };
}
function unimpressed({ makeStage }) {
  const { s: scene, stu, hero } = classScene(makeStage); const c = cam(30);
  return { scene, camera: c, update(lt, t) {
    stu.forEach((q, i) => { faceToward(q, 0.2, 3.0); q.setPose(stand(t + i)); });
    hero.setPose({ ...coach(t), neck: [0.05, 0.12, 0] }); faceT(hero, 'unimpressed', t, [-0.3, 0], [t - lt + 0.45]);
    const head = wpos(hero.j.head).add(V(0, 0.2, 0));
    const k = easeOut(range(lt, 0, 0.8));
    aim(c, [head.x - 0.3, head.y + 0.02, head.z - lerp(1.75, 1.45, k)], [head.x, head.y - 0.12, head.z], t, { hand: 0.3 });
    return { bloom: 0.4, dof: dofAt(c, head, 0.01, 0.012) };
  } };
}

const BUILD = {
  town, slipperCU, h1a, h1b, h1c, kevin, grandma, examine: examineShot,
  h2a: x => h2(x, 0), h2b: x => h2(x, 1), h2c: x => h2(x, 2),
  reveal, laugh: laughShot, run: runShot, lookup: lookupShot, h3a, h3b, h3c, landing, flight, stunned,
  silver, reveal1st, lineup, coach: coachShot, class: classShot, unimpressed,
};
const BLUR = { h1b: 2, h2a: 2, h2b: 2, h2c: 3, run: 2, h3a: 3, h3b: 2, h3c: 2, landing: 2, flight: 3, class: 2 };
// main.js calls update(t - start, t)
export const SHOTS = cuts.map(c => ({ start: c.start, end: c.end, build: BUILD[c.id], blur: BLUR[c.id] || 1, id: c.id }));
export { T, J, cuts };
