// "In This Town, Everyone Rides an Electric Scooter" — every shot is a pure function of absolute time t,
// cut and timed from the measured voice (src/beats.json via src/cuts.js).
import * as THREE from 'three';
import { kf, lerp, smooth, easeOut, easeIn, easeInOut, range, clamp, V, cam, place, shake } from './anim.js';
import { makeCast, makeCrowd, RIG } from './chars.js';
import { stand, showOff, laugh, jump, hop, runPose, clap, lookUp, examine, nod, coach, awe, mix, grounded } from './acting.js';
import { townSquare, backyard, stadium, batteryIcon, applyLight } from './sets.js';
import { scooter, heatWaves, mug, powerStrip, cable, finishLine, speedLines, dustCloud, zzz } from './props.js';
import { blinkAt } from './motion.js';
import { timeline } from './cuts.js';

const BJ = await (await fetch('./src/beats.json')).json();
const { T, cuts } = timeline(BJ);
export const DURATION = 40.0;
export const CAPTIONS = [];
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
const kick = (t, beats, amp = 1) => { let s = 0; for (const b of beats) if (t > b) s += Math.exp(-(t - b) * 10) * Math.sin((t - b) * 42) * amp; return s; };
function aim(c, pos, look, t, { kickBeats = [], kickAmp = 0, hand = 1, fov } = {}) {
  const s = shake(t, hand), k = kick(t, kickBeats, kickAmp) * 0.035;
  if (fov) { c.fov = fov; c.updateProjectionMatrix(); }
  place(c, [pos[0] + s[0], pos[1] + s[1] + k, pos[2] + s[2]], [look[0], look[1] + k * 0.6, look[2]]);
}
const faceT = (ch, name, t, look = [0, 0], extra = []) => ch.setFace(name, { blink: blinkAt(t, extra), look });
const dofAt = (c, p, ap = 0.006, mb = 0.01) => ({ focus: c.position.distanceTo(p), aperture: ap, maxblur: mb });
const all = [0, 1, 2, 3, 4, 5];
const faceToward = (ch, x, z) => { ch.root.rotation.y = Math.atan2(x - ch.root.position.x, z - ch.root.position.z); };
function yard(makeStage, light = 'day') { const s = stage(makeStage, 5); backyard(s, light); shadowsAt(s, V(0, 0, 0), 4); return s; }

// ---------------- riding a scooter ----------------
const DECK = 0.165;
// stand on the deck, hands on the bars; lean = into acceleration, hair = wind
function ridePose(t, { lean = 0, wind = 0, wob = 0 } = {}) {
  return {
    lHip: [-0.18, 0, 0.04], rHip: [0.12, 0, -0.04], lKn: [0.12, 0, 0], rKn: [0.15, 0, 0],
    lSh: [-1.18, 0, 0.12], rSh: [-1.18, 0, -0.12], lEl: [-0.25, 0, 0], rEl: [-0.25, 0, 0],
    spine: [0.12 + lean, 0, Math.sin(t * 9) * 0.02 * wob], neck: [-0.1 - lean * 0.6, 0, 0], hair: [-0.6 * wind + Math.sin(t * 31) * 0.05 * wind, 0, 0],
    breath: Math.sin(t * 2.2) * 0.5,
  };
}
function rider(ch, sc, x, z, heading, t, opts = {}) {
  sc.position.set(x, 0, z); sc.rotation.y = heading;
  ch.root.position.set(x - Math.sin(heading) * 0.05, DECK, z - Math.cos(heading) * 0.05); ch.root.rotation.y = heading;
  ch.setPose(ridePose(t, opts));
}
// seated on Grandma's heated chair (scale 0.8 rig)
function sitPose(t, sip = 0) {
  return {
    lHip: [-1.45, 0, 0.1], rHip: [-1.45, 0, -0.1], lKn: [1.35, 0, 0], rKn: [1.35, 0, 0], lAn: [0.1, 0, 0], rAn: [0.1, 0, 0],
    spine: [-0.08, 0, 0], neck: [0.05, 0, 0], lSh: [-1.0, 0, 0.15], lEl: [-0.4, 0, 0],
    rSh: [lerp(-0.6, -1.55, sip), 0.2, -0.1], rEl: [lerp(-1.2, -1.75, sip), 0.5, 0], breath: Math.sin(t * 2),
  };
}

// ======================= 1. town square: everyone zips around on scooters =======================
const HERO0 = V(-1.75, 0, 1.45);
const LOOP = all.map(i => ({ r: 2.2 + (i % 3) * 0.55, w: (i % 2 ? 1 : -1) * (0.75 + i * 0.07), ph: i * 1.05, cx: 0.4, cz: -1.6 }));
function townRiders(scene) {
  const cols = [[0xff3b6b, 0xffb3c8], [0x1fb5ff, 0x8ff6ff], [0x8f5cff, 0xd7b8ff], [0x2fd27a, 0xb8ffd7], [0xffb21f, 0xfff0a8], [0xffffff, 0x9ff3ff]];
  return all.map(i => { const ch = makeCrowd(i), sc = scooter(...cols[i]); scene.add(ch.root, sc); return { ch, sc, L: LOOP[i] }; });
}
function driveLoop(R, t) {
  const { r, w, ph, cx, cz } = R.L, a = ph + t * w;
  const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r * 0.55;
  const dx = -Math.sin(a) * r * w, dz = Math.cos(a) * r * 0.55 * w;
  rider(R.ch, R.sc, x, z, Math.atan2(dx, dz), t, { lean: 0.08, wind: 0.6 });
  R.sc.rotation.z = -Math.sign(w) * 0.12; R.ch.root.rotation.z = -Math.sign(w) * 0.12; R.sc.spin(t * 22);
  faceT(R.ch, 'grin', t + ph, [0, 0]);
}
function town({ makeStage }) {
  const scene = stage(makeStage, 7); townSquare(scene); shadowsAt(scene, V(0, 0, -0.5), 7);
  const hero = makeCast('hero'); scene.add(hero.root); hero.root.position.copy(HERO0); hero.root.rotation.y = 0.55;
  const R = townRiders(scene); const c = cam(38);
  return { scene, camera: c, update(lt, t) {
    R.forEach(r => driveLoop(r, t));
    const look = smooth(range(t, 1.6, 2.6));
    hero.setPose({ ...stand(t), neck: [0.45 * look, Math.sin(t * 1.3) * 0.35 * (1 - look), 0], head: [0.2 * look, 0, 0], spine: [0.1 * look, 0, 0] });
    faceT(hero, look > 0.5 ? 'worried' : 'neutral', t, [Math.sin(t * 1.3) * 0.6 * (1 - look), lerp(0, 1, look)]);
    const pos = kf(t, [[0, [3.4, 1.7, 7.2]], [1.5, [2.8, 1.5, 6.0]], [CUT.town.end, [-1.3, 1.25, 4.7]]], easeInOut);
    const lk = kf(t, [[0, [0.4, 0.8, -1.4]], [1.45, [0.3, 0.8, -1.2]], [2.3, [-1.6, 0.85, 1.2]], [CUT.town.end, [-1.75, 0.95, 1.45]]], easeInOut);
    aim(c, pos, lk, t, { hand: 0.6 });
    return { bloom: 0.6 };
  } };
}
function feetCU({ makeStage }) {
  const scene = stage(makeStage, 4); townSquare(scene); shadowsAt(scene, V(-1, 0, 0.5), 4);
  const hero = makeCast('hero'); scene.add(hero.root); hero.root.position.copy(HERO0); hero.root.rotation.y = 0.55;
  const R = townRiders(scene); const c = cam(30);
  return { scene, camera: c, update(lt, t) {
    R.forEach(r => driveLoop(r, t));
    const w = Math.sin(lt * 9) * 0.12 * smooth(range(lt, 0.35, 0.5)) * (1 - smooth(range(lt, 0.8, 1.0)));
    hero.setPose({ ...stand(t), neck: [0.5, 0, 0], head: [0.25, 0, 0], spine: [0.1, 0, 0], lAn: [w, 0, 0], rAn: [-w * 0.6, 0, 0] });
    const k = easeOut(range(lt, 0, 1.0)), f = V(HERO0.x + 0.05, 0.09, HERO0.z + 0.12);
    aim(c, [f.x + lerp(0.75, 0.62, k), lerp(0.5, 0.42, k), f.z + lerp(1.35, 1.15, k)], [f.x, f.y + 0.03, f.z], t, { hand: 0.4 });
    return { bloom: 0.75, dof: dofAt(c, f, 0.01, 0.012) };
  } };
}

// ======================= 2. first attempts (H1): trips, wheezes, resolves =======================
function h1a({ makeStage }) {
  const scene = yard(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  hero.root.rotation.y = Math.PI / 2; const c = cam(38);
  const b = T.h1[0];
  return { scene, camera: c, update(lt, t) {
    const run = t > b ? 1 : 0, d = Math.max(0, t - b);
    const x = -0.9 + (t < b ? 0 : 3.2 * d - 1.5 * Math.max(0, d - 0.3) ** 2 * 3);
    const trip = smooth(range(t, b + 0.28, b + 0.5));
    let P = t < b ? mix(stand(t), { ...grounded({ lHip: [-0.6, 0, 0.05], rHip: [0.3, 0, -0.05], lKn: [0.9, 0, 0], rKn: [0.4, 0, 0], spine: [0.45, 0, 0], lSh: [0.6, 0, 0.2], rSh: [-0.6, 0, -0.2] }) }, smooth(range(t, b - 0.2, b)))
      : runPose(d * 3.2 / 1.4, 1);
    if (trip > 0) P = mix(P, { lHip: [-0.3, 0, 0.1], rHip: [0.5, 0, -0.1], lKn: [0.6, 0, 0], rKn: [1.2, 0, 0], lSh: [-2.6, 0, 0.6], rSh: [-2.6, 0, -0.6], spine: [0.1, 0, 0], neck: [-0.6, 0, 0], hair: [0.4, 0, 0] }, trip);
    hero.setPose(P);
    hero.root.position.set(Math.min(x, -0.9 + 1.1), trip * 0.22, 0);
    hero.root.rotation.set(0, Math.PI / 2, -trip * 1.42);   // pitches forward onto his face (character faces +x)
    faceT(hero, trip > 0.3 ? 'wince' : 'determined', t);
    aim(c, [0.2, 1.05, 4.6], [0.1, 0.85, 0], t, { kickBeats: [b + 0.5], kickAmp: 1.4 });
    return { bloom: 0.4 };
  } };
}
function h1b({ makeStage }) {
  const scene = yard(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  hero.root.rotation.y = 0.7; const c = cam(36);
  const b = T.h1[1];
  return { scene, camera: c, update(lt, t) {
    const heave = t > b ? Math.exp(-(t - b) * 6) : 0, pant = Math.abs(Math.sin(t * 9)) * 0.04;
    const P = grounded({ lHip: [-0.55, 0, 0.12], rHip: [-0.55, 0, -0.12], lKn: [0.55, 0, 0], rKn: [0.55, 0, 0], spine: [0.75 + pant + heave * 0.15, 0, 0], chest: [0.15, 0, 0], neck: [-0.75, 0, 0],
      lSh: [-0.75, 0, 0.18], rSh: [-0.75, 0, -0.18], lEl: [-0.25, 0, 0], rEl: [-0.25, 0, 0], breath: 2 + heave * 4, hair: [0.15 + heave * 0.3, 0, 0] });
    P.squash = -heave * 0.05;
    hero.setPose(P);
    faceT(hero, 'wince', t);
    aim(c, [-2.0, 1.05, 3.6], [0.05, 0.62, 0], t, { kickBeats: [b], kickAmp: 0.9 });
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
    hero.setPose(P); faceT(hero, 'determined', t, [0.25, 0.05]);
    const head = wpos(hero.j.head).add(V(0, 0.2, 0)), k = easeOut(range(lt, 0, 1.1));
    aim(c, [head.x + 1.0 - k * 0.1, head.y + 0.02, head.z + 1.3 - k * 0.15], [head.x, head.y - 0.08, head.z], t, { kickBeats: [b], kickAmp: 0.6 });
    return { bloom: 0.35, dof: dofAt(c, head, 0.01, 0.012) };
  } };
}

// ======================= 3. Kevin's sixty, Grandma's heated seat =======================
function kevin({ makeStage }) {
  const scene = stage(makeStage, 6); townSquare(scene); shadowsAt(scene, V(0, 0, 0), 5);
  const kev = makeCast('kevin', { rockets: false }); const sc = scooter(0x7b3fe0, 0x39ff8f); scene.add(kev.root, sc);
  const lines = speedLines(16); scene.add(lines); const dust = dustCloud(14); scene.add(dust);
  const go = T.sixty - 0.3, back = T.grandma - 0.55, c = cam(36);
  const spawns = Array.from({ length: 14 }, (_, k) => k < 8 ? [go + k * 0.02, -0.6 + k * 0.12, 0.1 * (k % 3), -2, 0.3 * (k % 3 - 1)] : [back + (k - 8) * 0.03, 1.5 - (k - 8) * 0.4, 0.1, 1.5, 0.2]);
  return { scene, camera: c, update(lt, t) {
    let x = -0.9, heading = Math.PI / 2, wind = 0, lean = 0;
    if (t > go && t < back) { const d = t - go; x = -0.9 + 30 * d * d / (d + 0.12); wind = 1; lean = 0.25; }
    else if (t >= back) { const d = t - back; x = 14 - 30 * d; heading = -Math.PI / 2; wind = 1; lean = 0.25; }
    const throttle = smooth(range(t, go - 0.6, go - 0.35));
    rider(kev, sc, x, 0, heading, t, { lean: lean - 0.05 * throttle, wind });
    sc.spin(x * 9);
    faceT(kev, t < go - 0.6 ? 'smug' : 'grin', t, [0.2, 0]);
    lines.position.set(0, 0, 0.2); lines.update(t, 1.4); lines.visible = (t > go && t < go + 0.6) || (t > back - 0.05 && t < back + 0.6);
    dust.update(t, spawns);
    const whip = smooth(range(t, go + 0.05, go + 0.25)) * (1 - smooth(range(t, back - 0.2, back + 0.25)));
    aim(c, [0.2 + whip * 0.8, 1.35, 5.0], [lerp(-0.6, 2.6, whip), 1.3, 0], t, { hand: 0.6 + whip * 2 });
    return { bloom: 0.55 };
  } };
}
function grandma({ makeStage }) {
  const scene = stage(makeStage, 5); townSquare(scene); shadowsAt(scene, V(0, 0, 0), 4);
  const g = makeCast('grandma'); const sc = scooter(0xff7ad9, 0xffd1f2, { seat: true }); scene.add(g.root, sc);
  const hw = heatWaves(5); scene.add(hw); const m = mug(); g.j.rWr.add(m); m.position.set(-0.02, -0.1, 0.06); m.rotation.x = Math.PI / 2;
  const c = cam(36);
  return { scene, camera: c, update(lt, t) {
    const x = -1.2 + lt * 0.42;
    sc.position.set(x, 0, 0); sc.rotation.y = Math.PI / 2; sc.spin(x * 9);
    const sip = smooth(range(t, T.heated + 0.1, T.heated + 0.45)) * (1 - smooth(range(t, T.heated + 1.1, T.heated + 1.4)));
    g.setPose(sitPose(t, sip)); g.root.position.set(x - 0.16, 0.66 - (RIG.hipY + 0.149) * 0.8 + 0.03, 0); g.root.rotation.y = Math.PI / 2;
    const glow = 1.3 + 0.4 * Math.sin(t * 6);
    sc.userData.coil.forEach(cl => cl.material.emissiveIntensity = 2.4 * glow);
    hw.position.set(x - 0.2, 0.8, 0.0); hw.update(t, c);
    faceT(g, sip > 0.4 ? 'proud' : 'happy', t, [0.3, 0]);
    const k = easeInOut(range(lt, 0, CUT.grandma.end - CUT.grandma.start));
    aim(c, [x + 0.55, 1.35, 3.6], [x + 0.15, 1.05, 0], t, { hand: 0.5 });
    return { bloom: 0.6 };
  } };
}

// ======================= 4. "I had two legs. So I trained." =======================
function legs({ makeStage }) {
  const scene = yard(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  const c = cam(36); const go = T.trained - 0.1;
  return { scene, camera: c, update(lt, t) {
    const lookDown = smooth(range(t, CUT.legs.start + 0.1, CUT.legs.start + 0.5)) * (1 - smooth(range(t, T.so - 0.35, T.so - 0.1)));
    const slap = Math.max(0, Math.sin(Math.PI * range(t, T.so - 0.95, T.so - 0.75)), Math.sin(Math.PI * range(t, T.so - 0.7, T.so - 0.5)));
    let P = { ...stand(t), neck: [0.5 * lookDown, 0, 0], head: [0.3 * lookDown, 0, 0], spine: [0.2 * lookDown, 0, 0] };
    if (slap > 0) { P.lSh = [-0.15, 0, 0.35 - slap * 0.2]; P.rSh = [-0.15, 0, -0.35 + slap * 0.2]; P.lEl = [-0.5 * slap, 0, 0]; P.rEl = [-0.5 * slap, 0, 0]; }
    if (t > T.so - 0.1) { const n = nod(t, T.so); P.neck = n.neck; P.head = n.head; }
    let x = 0, rot = 0.6;
    if (t > go) { const d = t - go; x = 3.4 * d - 1.2 * (1 - Math.exp(-d * 3)); P = mix(P, runPose(x / 1.4, 1), smooth(d / 0.2)); rot = lerp(0.6, Math.PI / 2, smooth(d / 0.2)); }
    hero.setPose(P); hero.root.position.set(x, 0, 0); hero.root.rotation.y = rot;
    faceT(hero, lookDown > 0.3 ? 'think' : t < T.so ? 'neutral' : 'determined', t, [0, lookDown > 0.3 ? 0.9 : 0]);
    const k = easeInOut(range(lt, 0, 3.4));
    aim(c, [lerp(0.1, 0.5, k), 1.15, lerp(3.6, 3.9, k)], [lerp(0, 0.35, k), 0.92, 0], t, { hand: 0.5 });
    return { bloom: 0.4 };
  } };
}

// ======================= 5. the running montage (H2): faster every cut =======================
function h2({ makeStage }, which) {
  const light = ['morning', 'noon', 'sunset'][which];
  const scene = yard(makeStage, light); const hero = makeCast('hero'); scene.add(hero.root);
  const cut = CUT['h2' + 'abc'[which]], beat = T.h2[which], v = [3.0, 4.6, 7.5][which];
  const dust = dustCloud(16); scene.add(dust); const lines = speedLines(14, 7 + which); scene.add(lines);
  const spawns = Array.from({ length: 16 }, (_, k) => { const tt = cut.start + k * 0.07; return [tt, (tt - beat) * v - 0.25, 0.1 * ((k % 3) - 1), -1.2, 0.2 * ((k % 3) - 1)]; });
  const c = cam(which === 2 ? 42 : 38);
  return { scene, camera: c, update(lt, t) {
    const x = (t - beat) * v;   // passes the camera's centre exactly on the exhalation
    const P = runPose((x + 20) / 1.6, 1); P.hair = [-0.3 - which * 0.15, 0, 0];
    hero.setPose(P); hero.root.position.set(x, Math.abs(Math.sin((x + 20) / 1.6 * Math.PI * 2)) * 0.05, 0); hero.root.rotation.y = Math.PI / 2;
    faceT(hero, 'determined', t);
    if (which > 0) dust.update(t, spawns); else dust.visible = false;
    lines.visible = which === 2; lines.position.set(x * 0.6, 0, 0); lines.update(t, 1.6);
    const cp = [[0.0, 1.05, 3.9], [0.0, 0.95, 4.2], [0.0, 0.55, 4.0]][which];
    aim(c, cp, [x * [0.35, 0.25, 0.5][which], [1.0, 0.95, 1.0][which], 0], t, { kickBeats: [beat], kickAmp: 0.8, hand: 0.6 + which * 0.6 });
    return { bloom: which === 2 ? 0.6 : 0.4 };
  } };
}

// ======================= 6. race day =======================
const START = -10, FINISH = 8, LANE = { hero: 1.15 };
const RIDERS = [['kevin', -1.45, [0x7b3fe0, 0x39ff8f]], ['grandma', -0.75, [0xff7ad9, 0xffd1f2]], ['c0', -0.05, [0xff3b6b, 0xffb3c8]], ['c2', 0.6, [0x2fd27a, 0xb8ffd7]]];
// the sprint: crouch start on the first exhalation, approaching top speed exponentially
const RACE = { t0: T.h3[0], v: 8.0, tau: 0.45 };
const raceX = t => t < RACE.t0 ? START - 0.35 : START - 0.35 + RACE.v * ((t - RACE.t0) - RACE.tau * (1 - Math.exp(-(t - RACE.t0) / RACE.tau)));
RACE.tf = (() => { for (let t = RACE.t0; t < 40; t += 1 / 600) if (raceX(t) >= FINISH) return t; })();
function heroRace(h, t) {
  let x = raceX(t), P;
  if (t < RACE.t0) { // set position on the line
    P = grounded({ lHip: [-1.2, 0, 0.1], rHip: [-0.2, 0, -0.1], lKn: [1.7, 0, 0], rKn: [1.9, 0, 0], spine: [1.0, 0, 0], neck: [-0.9, 0, 0], lSh: [-1.35, 0, 0.1], rSh: [-1.35, 0, -0.1], lEl: [0, 0, 0], rEl: [0, 0, 0] });
  } else if (t < RACE.tf) {
    P = runPose((x - START) / 1.9, 1); P.spine = [lerp(0.7, 0.22, smooth((t - RACE.t0) / 0.6)), 0, 0]; P.hair = [-0.7, 0, 0];
  } else { // through the tape, slowing, arms up
    const d = t - RACE.tf; x = FINISH + 2.6 * (1 - Math.exp(-d * 3));
    P = mix(runPose((x - START) / 1.9, Math.max(0, 1 - d * 1.5)), { ...stand(t), lSh: [-2.7, 0, 0.35], rSh: [-2.7, 0, -0.35], lEl: [-0.2, 0, 0], rEl: [-0.2, 0, 0] }, smooth(d / 0.6));
  }
  h.setPose(P); h.root.position.set(x, 0, LANE.hero); h.root.rotation.y = Math.PI / 2;
  return x;
}
function raceScene(makeStage, { riders = true, fans = true } = {}) {
  const scene = stage(makeStage, 9); stadium(scene, { race: true, fans }); shadowsAt(scene, V(-6, 0, 0), 8);
  const strip = powerStrip(3.4); strip.rotation.y = Math.PI / 2; strip.position.set(START - 1.6, 0, -0.45); scene.add(strip);
  const R = riders ? RIDERS.map(([who, z, col], i) => {
    const ch = who[0] === 'c' ? makeCrowd(+who[1]) : makeCast(who, { rockets: false });
    const sc = scooter(...col, { seat: who === 'grandma' }); sc.position.set(START + 0.2, 0, z); sc.rotation.y = Math.PI / 2;
    const bat = batteryIcon(); bat.scale.setScalar(0.5); bat.position.set(START + 0.3, 2.3, z); bat.rotation.y = 0.5; scene.add(ch.root, sc, bat);
    scene.add(cable(V(START - 1.6, 0.1, -0.45 + (i - 1.5) * 0.4), V(START - 0.25, 0.12, z)));
    return { ch, sc, bat, who, z };
  }) : [];
  const fin = finishLine(4.2); fin.position.set(FINISH, 0, 0); scene.add(fin);
  return { scene, R, fin };
}
// riders waiting at the plugged-in scooters
function waiting(R, t, mode, cam) {
  R.forEach((r, i) => {
    const { ch, who, z } = r;
    if (who === 'grandma') { ch.setPose(sitPose(t, 0)); ch.root.position.set(START + 0.04, 0.66 - (RIG.hipY + 0.149) * 0.8 + 0.03, z); ch.root.rotation.y = Math.PI / 2; faceT(ch, mode === 'bored' ? 'laugh' : 'happy', t + i); return; }
    ch.root.position.set(START - 0.6, 0, z + 0.2); ch.root.rotation.y = 1.0;
    let P = mode === 'bored' ? { ...stand(t + i), lSh: [-1.1, 0, 0.9], rSh: [-1.1, 0, -0.9], lEl: [-1.9, 0.5, 0], rEl: [-1.9, -0.5, 0] } : stand(t + i);
    if (who === 'kevin' && mode === 'bored') { P.rAn = [-0.35 * Math.max(0, Math.sin(t * 9)), 0, 0]; }
    if (who === 'kevin' && mode === 'smug') P = laugh(t);
    ch.setPose(P); faceT(ch, mode === 'bored' ? 'unimpressed' : who === 'kevin' && mode === 'smug' ? 'laugh' : 'smug', t + i);
  });
}
function plugged({ makeStage }) {
  const { scene, R } = raceScene(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  const c = cam(40);
  return { scene, camera: c, update(lt, t) {
    waiting(R, t, 'smug'); R.forEach((r, i) => r.bat.set(0.12 + lt * 0.01 + i * 0.02));
    heroRace(hero, CUT.stretch.start - 1);  hero.setPose(stand(t)); hero.root.position.set(START - 0.2, 0, LANE.hero); faceT(hero, 'neutral', t);
    const k = easeInOut(range(lt, 0, CUT.plugged.end - CUT.plugged.start));
    aim(c, [START + lerp(4.6, 3.8, k), lerp(2.7, 2.3, k), lerp(6.6, 5.8, k)], [START + lerp(-0.4, -0.1, k), 1.0, lerp(-0.4, -0.2, k)], t, { hand: 0.5 });
    return { bloom: 0.55 };
  } };
}
function stretchShot({ makeStage }) {
  const { scene, R } = raceScene(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  const c = cam(38);
  return { scene, camera: c, update(lt, t) {
    waiting(R, t, 'smug'); R.forEach((r, i) => r.bat.set(0.14 + i * 0.02));
    const lunge = smooth(range(lt, 0.05, 0.4)), wob = Math.sin(t * 5) * 0.05;
    const P = grounded({ lHip: [-1.1 * lunge, 0, 0.12], rHip: [0.65 * lunge, 0, -0.12], lKn: [1.25 * lunge, 0, 0], rKn: [0.1, 0, 0], lAn: [-0.3 * lunge, 0, 0], rAn: [0.7 * lunge, 0, 0],
      spine: [0.1 + wob, 0, 0], lSh: [-2.7 * lunge, 0, 0.25], rSh: [-2.7 * lunge, 0, -0.25], lEl: [-0.1, 0, 0], rEl: [-0.1, 0, 0], breath: 1 });
    hero.setPose(P); hero.root.position.set(START - 0.35, 0, LANE.hero); hero.root.rotation.y = Math.PI / 2;
    faceT(hero, 'determined', t);
    aim(c, [START + 0.9, 1.05, LANE.hero + 3.2], [START - 0.2, 0.75, LANE.hero - 0.6], t, { hand: 0.4 });
    return { bloom: 0.5 };
  } };
}
function h3a({ makeStage }) {
  const { scene, R } = raceScene(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  const c = cam(38);
  return { scene, camera: c, update(lt, t) {
    waiting(R, t, 'smug'); R.forEach((r, i) => r.bat.set(0.15 + i * 0.02));
    const x = heroRace(hero, t); faceT(hero, 'determined', t);
    aim(c, [START + 0.6 + Math.max(0, x - START) * 0.6, 0.85, LANE.hero + 3.4], [START + 0.3 + Math.max(0, x - START) * 0.85, 0.75, LANE.hero], t, { kickBeats: [T.h3[0]], kickAmp: 1.2 });
    return { bloom: 0.45 };
  } };
}
function h3b({ makeStage }) {
  const { scene } = raceScene(makeStage, { riders: false }); const hero = makeCast('hero'); scene.add(hero.root);
  const lines = speedLines(18, 5); scene.add(lines); const c = cam(38);
  return { scene, camera: c, update(lt, t) {
    const x = heroRace(hero, t); faceT(hero, 'determined', t);
    lines.position.set(x, 0, LANE.hero + 0.3); lines.update(t, 2.2);
    aim(c, [x + 0.4, 1.0, LANE.hero + 3.1], [x + 0.3, 0.95, LANE.hero], t, { kickBeats: [T.h3[1]], kickAmp: 0.8, hand: 1.6 });
    return { bloom: 0.45 };
  } };
}
function h3c({ makeStage }) {
  const { scene, fin } = raceScene(makeStage, { riders: false }); const hero = makeCast('hero'); scene.add(hero.root);
  const c = cam(44);
  return { scene, camera: c, update(lt, t) {
    const x = heroRace(hero, t); faceT(hero, 'determined', t); fin.snap(0);
    aim(c, [FINISH + 1.4, 0.45, LANE.hero - 0.15], [x, 1.05, LANE.hero], t, { kickBeats: [T.h3[2]], kickAmp: 0.9, hand: 0.8 });
    return { bloom: 0.45, dof: dofAt(c, V(x, 1, LANE.hero), 0.003, 0.008) };
  } };
}
function tape({ makeStage }) {
  const { scene, fin } = raceScene(makeStage, { riders: false }); const hero = makeCast('hero'); scene.add(hero.root);
  const c = cam(40);
  return { scene, camera: c, update(lt, t) {
    const x = heroRace(hero, t); faceT(hero, t > RACE.tf + 0.4 ? 'proud' : 'determined', t);
    fin.snap(easeOut(range(t, RACE.tf - 0.02, RACE.tf + 0.35)));
    const lx = x + lerp(0.9, -0.2, smooth(range(t, RACE.tf - 0.2, RACE.tf + 0.6)));
    aim(c, [lx - 1.3, 1.35, 6.4], [lx, 1.1, 0.6], t, { hand: 0.5 });
    return { bloom: 0.5 };
  } };
}
function charging({ makeStage }) {
  const { scene, R } = raceScene(makeStage); const z = zzz(); scene.add(z); const c = cam(38);
  return { scene, camera: c, update(lt, t) {
    waiting(R, t, 'bored'); R.forEach((r, i) => r.bat.set(0.17 + i * 0.02 + lt * 0.004));
    const g = R.find(r => r.who === 'grandma'); const hp = wpos(g.ch.j.head); z.position.copy(hp).add(V(0.1, 0.35, 0.1)); z.update(t, c);
    const k = easeOut(range(lt, 0, 2.6));
    aim(c, [START + lerp(4.2, 3.4, k), lerp(2.5, 2.2, k), lerp(5.6, 4.8, k)], [START - 0.1, 1.05, -0.4], t, { hand: 0.4 });
    return { bloom: 0.55 };
  } };
}

// ======================= 7. the secret =======================
function mayorScene(makeStage) {
  const { scene } = raceScene(makeStage, { riders: false });
  const hero = makeCast('hero'); scene.add(hero.root); hero.root.position.set(FINISH + 1.6, 0, 0.6); hero.root.rotation.y = -0.9;
  const mayor = makeCast('mayor'); scene.add(mayor.root); mayor.root.position.set(FINISH + 0.85, 0, 1.25); mayor.root.rotation.y = 2.25;
  return { scene, hero, mayor };
}
function secret({ makeStage }) {
  const { scene, hero, mayor } = mayorScene(makeStage); const c = cam(36);
  return { scene, camera: c, update(lt, t) {
    const lean = smooth(range(t, T.asked - 0.2, T.asked + 0.3));
    mayor.setPose({ ...stand(t), spine: [0.25 * lean, 0, 0], neck: [0.1, 0.3 * lean, 0], rSh: [-2.0 * lean, 0, -0.5], rEl: [-1.9 * lean, 0, 0] });
    faceT(mayor, 'think', t, [0.4, 0]);
    const w = smooth(range(t, CUT.secret.end - 0.5, CUT.secret.end - 0.1));
    hero.setPose({ ...stand(t), spine: [0.15 * w, 0, 0], lSh: [-1.9 * w, 0, 0.2], lEl: [-1.8 * w, 0.4, 0] }); faceT(hero, 'smug', t, [-0.4, 0]);
    const k = easeInOut(range(lt, 0, 2.1));
    aim(c, [FINISH + lerp(4.3, 3.9, k), 1.75, lerp(4.3, 3.9, k)], [FINISH + 1.22, 1.5, 0.92], t, { hand: 0.4 });
    return { bloom: 0.5 };
  } };
}
function legsCU({ makeStage }) {
  const { scene, hero, mayor } = mayorScene(makeStage); const c = cam(36);
  return { scene, camera: c, update(lt, t) {
    const down = smooth(range(t, T.legs + 0.05, T.legs + 0.45));
    mayor.setPose({ ...stand(t), neck: [0.55 * down, 0, 0], head: [0.25 * down, 0, 0], spine: [0.15 * down, 0, 0] });
    faceT(mayor, down > 0.5 ? 'think' : 'neutral', t, [0.3, down]);
    // calf raises: up on his toes, twice, proudly
    const raise = Math.max(0, Math.sin(Math.PI * range(t, T.legs + 0.2, T.legs + 0.55)), Math.sin(Math.PI * range(t, T.legs + 0.65, T.legs + 1.0)));
    hero.setPose({ ...stand(t), lAn: [0.55 * raise, 0, 0], rAn: [0.55 * raise, 0, 0], lSh: [0.35, 0, 0.75], rSh: [0.35, 0, -0.75], lEl: [-1.9, 0.3, 0], rEl: [-1.9, -0.3, 0], drop: 0.07 * raise });
    faceT(hero, 'smug', t, [0, 0]);
    const tilt = easeInOut(range(t, T.legs - 0.05, T.legs + 0.5));
    aim(c, [FINISH + lerp(3.9, 2.9, tilt), lerp(1.75, 0.75, tilt), lerp(3.9, 2.7, tilt)], [FINISH + lerp(1.22, 1.6, tilt), lerp(1.5, 0.4, tilt), lerp(0.92, 0.6, tilt)], t, { hand: 0.4 });
    return { bloom: 0.5 };
  } };
}

// ======================= 8. everyone wants the training program =======================
const STU = [[-1.5, 0, 'c0'], [-0.5, 0, 'kevin'], [0.5, 0, 'grandma'], [1.5, 0, 'c1'], [-1.0, -1.1, 'c2'], [0.0, -1.1, 'c3'], [1.0, -1.1, 'c4'], [2.0, -1.1, 'c5']];
function classScene(makeStage) {
  const s = stage(makeStage, 6); townSquare(s); shadowsAt(s, V(0, 0, 0.8), 5);
  const stu = STU.map(([x, z, who]) => { const ch = who[0] === 'c' ? makeCrowd(+who[1]) : makeCast(who, { rockets: false }); ch.root.position.set(x, 0, z); s.add(ch.root); ch.who = who; return ch; });
  // the scooters, parked in a row behind them
  for (let k = 0; k < 6; k++) { const sc = scooter([0x7b3fe0, 0xff7ad9, 0xff3b6b, 0x2fd27a, 0x1fb5ff, 0xffb21f][k], 0x9ff3ff, { seat: k === 1 }); sc.position.set(-2.4 + k * 0.95, 0, -2.6); sc.rotation.y = 0.25; s.add(sc); }
  const hero = makeCast('hero'); s.add(hero.root); hero.root.position.set(0.2, 0, 3.0); hero.root.rotation.y = Math.PI;
  return { s, stu, hero, gma: stu[2] };
}
function lineup({ makeStage }) {
  const { s: scene, stu, hero } = classScene(makeStage); hero.root.visible = false; const c = cam(38);
  return { scene, camera: c, update(lt, t) {
    stu.forEach((q, i) => { faceToward(q, 0.2, 3.0); q.setPose(awe(t + i * 0.3)); faceT(q, 'awe', t + i, [0, -0.15]); });
    const k = easeInOut(range(lt, 0, CUT.lineup.end - CUT.lineup.start));
    aim(c, [lerp(-2.0, 1.8, k), 1.35, 3.1], [lerp(-0.9, 0.8, k), 0.95, -0.3], t, { hand: 0.5 });
    return { bloom: 0.55 };
  } };
}
function coachShot({ makeStage }) {
  const { s: scene, stu, hero } = classScene(makeStage); const c = cam(34);
  return { scene, camera: c, update(lt, t) {
    stu.forEach((q, i) => { faceToward(q, 0.2, 3.0); q.setPose(awe(t + i * 0.3)); });
    const P = coach(t), n = nod(t, CUT.coach.start + 0.5); P.neck = n.neck; P.head = n.head;
    hero.setPose(P); faceT(hero, 'smug', t, [0, 0.1]);
    const k = easeOut(range(lt, 0, 1.3));
    aim(c, [lerp(0.0, 0.05, k), 2.55, lerp(-0.75, -0.45, k)], [0.2, 1.2, 3.0], t, { hand: 0.4 });
    return { bloom: 0.45 };
  } };
}
// high-knee jog in place on the beats; on the third, Grandma bolts out of town
const BOLT = T.h4[2] + 0.12;
function classShot({ makeStage }) {
  const { s: scene, stu, hero, gma } = classScene(makeStage); const dust = dustCloud(16); scene.add(dust); const lines = speedLines(12, 9); scene.add(lines);
  const g0 = gma.root.position.clone();
  const spawns = Array.from({ length: 16 }, (_, k) => [BOLT + 0.05 + k * 0.03, g0.x + 0.3 + k * 0.8, g0.z + 1.1 + 0.1 * (k % 3), -1, 0.3 * ((k % 3) - 1)]);
  const c = cam(42);
  const knee = (t, b) => { const u = range(t, b - 0.05, b + 0.35); return Math.sin(Math.PI * u); };
  return { scene, camera: c, update(lt, t) {
    stu.forEach((q, i) => {
      faceToward(q, 0.2, 3.0); let P = coach(t + i);
      for (const [k, b] of T.h4.entries()) { const kn = knee(t, b + (i % 3) * 0.02); if (kn > 0) { P = grounded({ ...P, [k % 2 ? 'rHip' : 'lHip']: [-1.3 * kn, 0, 0.05], [k % 2 ? 'rKn' : 'lKn']: [1.6 * kn, 0, 0], lSh: [k % 2 ? -0.8 * kn : 0.6 * kn, 0, 0.15], rSh: [k % 2 ? 0.6 * kn : -0.8 * kn, 0, -0.15], lEl: [-1.4, 0, 0], rEl: [-1.4, 0, 0] }); P.drop = 0; } }
      if (q === gma && t > BOLT) { const d = t - BOLT; q.root.rotation.y = lerp(0.6, Math.PI / 2, smooth(d / 0.15)); q.root.position.set(g0.x + 12 * d * d / (d + 0.15), 0, g0.z + 1.1 * smooth(d / 0.2)); P = runPose(d * 12 / 1.0, 1); P.spine = [0.45, 0, 0]; P.hair = [-1, 0, 0]; }
      q.setPose(P);
      const shocked = t > BOLT + 0.15 && q !== gma;
      if (shocked) { q.root.rotation.y = Math.atan2(6 - q.root.position.x, 0); }
      faceT(q, q === gma ? (t > BOLT ? 'determined' : 'determined') : shocked ? 'shock' : 'determined', t + i, [shocked ? 0.8 : 0, 0]);
    });
    dust.update(t, spawns); lines.visible = t > BOLT && t < BOLT + 0.5; lines.position.set(g0.x + 2, 0, g0.z + 1.1); lines.update(t, 2.4);
    let P = coach(t);
    for (const [k, b] of T.h4.entries()) { const kn = knee(t, b - 0.02); if (kn > 0 && t < BOLT) P = grounded({ ...P, [k % 2 ? 'rHip' : 'lHip']: [-1.3 * kn, 0, 0.05], [k % 2 ? 'rKn' : 'lKn']: [1.6 * kn, 0, 0], lSh: [-0.8 * kn, 0, 0.15], rSh: [-0.8 * kn, 0, -0.15] }); }
    hero.setPose(P); faceT(hero, t > BOLT + 0.2 ? 'shock' : 'determined', t, [t > BOLT + 0.2 ? -0.7 : 0, 0]);
    const k = easeInOut(range(lt, 0, 2.4));
    aim(c, [lerp(2.1, 1.9, k), 2.0, lerp(5.9, 5.4, k)], [lerp(0.55, 0.9, k), 1.05, lerp(0.2, 0.3, k)], t, { kickBeats: T.h4, kickAmp: 0.6 });
    return { bloom: 0.5 };
  } };
}
function unimpressed({ makeStage }) {
  const { s: scene, stu, hero, gma } = classScene(makeStage); gma.root.visible = false; const c = cam(30);
  return { scene, camera: c, update(lt, t) {
    stu.forEach((q, i) => { q.root.rotation.y = Math.PI / 2; q.setPose(stand(t + i)); });
    hero.setPose({ ...coach(t), neck: [0.05, -0.35, 0] }); faceT(hero, 'unimpressed', t, [-0.6, 0], [t - lt + 0.4]);
    const head = wpos(hero.j.head).add(V(0, 0.2, 0)), k = easeOut(range(lt, 0, 0.7));
    aim(c, [head.x - 0.3, head.y + 0.02, head.z - lerp(1.75, 1.45, k)], [head.x, head.y - 0.12, head.z], t, { hand: 0.3 });
    return { bloom: 0.4, dof: dofAt(c, head, 0.01, 0.012) };
  } };
}

const BUILD = {
  town, feetCU, h1a, h1b, h1c, kevin, grandma, legs,
  h2a: x => h2(x, 0), h2b: x => h2(x, 1), h2c: x => h2(x, 2),
  plugged, stretch: stretchShot, h3a, h3b, h3c, tape, charging, secret, legsCU,
  lineup, coach: coachShot, class: classShot, unimpressed,
};
const BLUR = { h1a: 2, kevin: 3, h2a: 2, h2b: 2, h2c: 3, h3a: 2, h3b: 3, h3c: 2, tape: 2, class: 2 };
export const SHOTS = cuts.map(c => ({ start: c.start, end: c.end, build: BUILD[c.id], blur: BLUR[c.id] || 1, id: c.id }));
export { T, RACE, cuts };
if (typeof window !== 'undefined') window.__race = RACE;
