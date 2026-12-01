// "In This Town, Everyone Has a Fancy Dog" — every shot is a pure function of absolute time t,
// cut and timed from the measured voice (src/beats.json via src/cuts.js).
import * as THREE from 'three';
import { kf, lerp, smooth, easeOut, easeIn, easeInOut, range, clamp, V, cam, place, shake } from './anim.js';
import { makeCast, makeCrowd, makeChar, CAST, RIG } from './chars.js';
import { stand, showOff, laugh, jump, hop, runPose, clap, lookUp, examine, nod, coach, awe, mix, grounded, walk } from './acting.js';
import { townSquare, backyard, stadium, medal, applyLight } from './sets.js';
import { dog, rock, leash, squirrel, ball, clipboard, glint } from './props.js';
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
function aim(c, pos, look, t, { kickBeats = [], kickAmp = 0, hand = 1 } = {}) {
  const s = shake(t, hand), k = kick(t, kickBeats, kickAmp) * 0.035;
  place(c, [pos[0] + s[0], pos[1] + s[1] + k, pos[2] + s[2]], [look[0], look[1] + k * 0.6, look[2]]);
}
const faceT = (ch, name, t, look = [0, 0], extra = []) => ch.setFace(name, { blink: blinkAt(t, extra), look });
const dofAt = (c, p, ap = 0.006, mb = 0.01) => ({ focus: c.position.distanceTo(p), aperture: ap, maxblur: mb });
const all = [0, 1, 2, 3, 4, 5];
const faceToward = (ch, x, z) => { ch.root.rotation.y = Math.atan2(x - ch.root.position.x, z - ch.root.position.z); };
function yard(makeStage, light = 'day') { const s = stage(makeStage, 5); backyard(s, light); shadowsAt(s, V(0, 0, 0), 4); return s; }
// hand holding a leash (right hand forward-low)
const LEASH_ARM = { rSh: [-0.55, 0, -0.2], rEl: [-0.35, 0, 0] };
const hand = ch => { ch.root.updateWorldMatrix(true, true); return wpos(ch.j.rWr).add(V(0, -0.06, 0)); };
const collar = d => { d.updateWorldMatrix(true, true); return wpos(d.userData.neck); };
const rockCollar = r => { r.updateWorldMatrix(true, true); return r.localToWorld(r.userData.collar.clone()); };
const DOGS = [
  { body: 0xf4f0ea, spots: true, collar: 0x2c6be0 },               // dalmatian-ish
  { body: 0xffb7d5, fluffy: true, collar: 0xff3b6b, size: 0.85 },  // pink poodle-ish
  { body: 0xd9a25f, collar: 0x5ad25a },                            // golden
  { body: 0x3a2a22, ear: 0xc27a3a, collar: 0xffd23f },             // chocolate
  { body: 0xc8c8cc, collar: 0x9a5cff, size: 1.15 },                // grey
  { body: 0xffffff, fluffy: true, collar: 0x3bd5ff, size: 0.8 },
];
const KEVDOG = { body: 0xe8c77a, shades: true, collar: 0x7b3fe0 };
const GMADOG = { body: 0xffffff, fluffy: true, size: 0.6, collar: 0xff4fd8 };

// ======================= 1. town square: fancy dogs =======================
const HERO0 = V(-1.75, 0, 1.45);
function townCast(scene) {
  const hero = makeCast('hero'); scene.add(hero.root); hero.root.position.copy(HERO0); hero.root.rotation.y = 0.55;
  const r = rock(); r.position.set(HERO0.x + 0.75, 0, HERO0.z + 0.35); r.rotation.y = 0.35; scene.add(r);
  const hl = leash(0xff7417); scene.add(hl);
  const crowd = all.map(i => {
    const ch = makeCrowd(i); ch.root.position.set(1.9 - i * 0.62, 0, 0.55 - i * 0.62); ch.root.rotation.y = 0.75; scene.add(ch.root);
    const d = dog(DOGS[i]); d.position.set(ch.root.position.x + 0.45, 0, ch.root.position.z + 0.35); d.rotation.y = 0.9; scene.add(d);
    const l = leash(DOGS[i].collar); scene.add(l);
    return { ch, d, l, i };
  });
  return { hero, r, hl, crowd };
}
function townUpdate(C, t) {
  C.crowd.forEach(({ ch, d, l, i }) => {
    const P = showOff(t, i); Object.assign(P, LEASH_ARM); ch.setPose(P); faceT(ch, i % 3 === 1 ? 'smug' : 'grin', t + i);
    d.pose({ sit: i % 2 ? 1 : 0, t: t + i, wag: 0.8, look: [Math.sin(t * 0.8 + i) * 0.3, -0.1] });
    l.set(hand(ch), collar(d), 0.35);
  });
}
function town({ makeStage }) {
  const scene = stage(makeStage, 7); townSquare(scene); shadowsAt(scene, V(0, 0, -0.5), 7);
  const C = townCast(scene); const c = cam(38);
  return { scene, camera: c, update(lt, t) {
    townUpdate(C, t);
    const look = smooth(range(t, 1.5, 2.5));
    C.hero.setPose({ ...stand(t), ...LEASH_ARM, rSh: [-0.35, 0, -0.35], neck: [0.4 * look, 0.5 * look, 0], head: [0.15 * look, 0, 0] });
    faceT(C.hero, look > 0.5 ? 'proud' : 'neutral', t, [0.5 * look, 0.6 * look]);
    C.r.look(-0.5, 0.2, t, 0); C.hl.set(hand(C.hero), rockCollar(C.r), 0.3);
    const pos = kf(t, [[0, [3.4, 1.6, 7.0]], [1.4, [2.8, 1.45, 5.9]], [CUT.town.end, [-1.0, 1.15, 4.7]]], easeInOut);
    const lk = kf(t, [[0, [0.2, 0.75, -0.8]], [1.35, [0.1, 0.75, -0.7]], [2.2, [-1.4, 0.75, 1.3]], [CUT.town.end, [-1.4, 0.8, 1.55]]], easeInOut);
    aim(c, pos, lk, t, { hand: 0.6 });
    return { bloom: 0.55 };
  } };
}
function rockCU({ makeStage }) {
  const scene = stage(makeStage, 4); townSquare(scene); shadowsAt(scene, V(-1, 0, 1), 4);
  const C = townCast(scene); const c = cam(32);
  return { scene, camera: c, update(lt, t) {
    townUpdate(C, t);
    C.hero.setPose({ ...stand(t), ...LEASH_ARM, rSh: [-0.35, 0, -0.35], neck: [0.4, 0.5, 0] });
    const j = t > T.except + 0.35 && t < T.except + 0.6 ? 1 : 0;
    C.r.look(0.6, 0.6, t, j * 0.6); C.hl.set(hand(C.hero), rockCollar(C.r), 0.3);
    const p = C.r.position.clone().add(V(0, 0.2, 0)), k = easeOut(range(lt, 0, 1.1));
    aim(c, [p.x + lerp(0.5, 0.35, k), 0.42, p.z + lerp(1.3, 1.0, k)], [p.x - 0.15, 0.2, p.z], t, { hand: 0.4 });
    return { bloom: 0.5, dof: dofAt(c, p, 0.01, 0.012) };
  } };
}

// ======================= 2. first attempts (H1) =======================
function h1a({ makeStage }) { // he throws the ball; the rock does not fetch
  const scene = yard(makeStage); const hero = makeCast('hero'); scene.add(hero.root); hero.root.rotation.y = 0.9;
  const r = rock(); r.position.set(0.55, 0, 0.45); r.rotation.y = -0.4; scene.add(r);
  const b = ball(); scene.add(b); const c = cam(38); const t0 = T.h1[0];
  return { scene, camera: c, update(lt, t) {
    const wind = smooth(range(t, t0 - 0.3, t0 - 0.05)), thr = smooth(range(t, t0 - 0.05, t0 + 0.1));
    hero.setPose({ ...stand(t), rSh: [lerp(lerp(0, 1.0, wind), -2.4, thr), 0, -0.2], rEl: [-0.3 * (1 - thr), 0, 0], spine: [lerp(-0.1 * wind, 0.15, thr), 0, 0] });
    faceT(hero, t > t0 + 0.35 ? 'worried' : 'determined', t, [0.4, 0.2]);
    const u = t - t0;
    if (u < 0) { hero.root.updateWorldMatrix(true, true); b.position.copy(wpos(hero.j.rWr)); }
    else b.position.set(0.1 + u * 4.5, Math.max(0.07, 1.6 + 3.0 * u - 6 * u * u), -u * 1.5);
    r.look(t > t0 + 0.1 ? 0.9 : 0, 0.3, t, t > t0 && t < t0 + 0.4 ? 0.4 : 0);
    aim(c, [-0.6, 1.25, 4.2], [0.6, 0.85, -0.2], t, { kickBeats: [t0], kickAmp: 0.8 });
    return { bloom: 0.4 };
  } };
}
function h1b({ makeStage }) { // he pulls the leash; the rock does not move; he lands on his bottom
  const scene = yard(makeStage); const hero = makeCast('hero'); scene.add(hero.root); hero.root.rotation.y = -Math.PI / 2;
  const r = rock(); r.position.set(-1.0, 0, 0); r.rotation.y = Math.PI / 2; scene.add(r); const l = leash(0xff7417); scene.add(l);
  const c = cam(36); const t0 = T.h1[1];
  return { scene, camera: c, update(lt, t) {
    const pull = smooth(range(t, t0 - 0.2, t0)), slip = smooth(range(t, t0 + 0.08, t0 + 0.3));
    let P = { ...stand(t), rSh: [-1.3, 0, -0.1], rEl: [-0.3 - pull * 0.4, 0, 0], lSh: [-1.3, 0, 0.1], lEl: [-0.4, 0, 0], spine: [-0.35 * pull, 0, 0], lHip: [-0.4 * pull, 0, 0.05], lKn: [0.3 * pull, 0, 0] };
    if (slip > 0) P = mix(P, { lHip: [-1.5, 0, 0.15], rHip: [-1.5, 0, -0.15], lKn: [0.2, 0, 0], rKn: [0.2, 0, 0], spine: [-0.25, 0, 0], lSh: [-1.0, 0, 0.4], rSh: [-1.0, 0, -0.4], hair: [0.4, 0, 0] }, slip);
    hero.setPose(P); hero.root.position.set(0.2, -slip * 0.5, 0);
    faceT(hero, slip > 0.3 ? 'wince' : 'determined', t);
    r.look(0.8, 0, t, 0); l.set(hand(hero), rockCollar(r), 0.02 + slip * 0.4);
    aim(c, [-0.3, 1.2, 4.8], [-0.2, 0.8, 0], t, { kickBeats: [t0 + 0.3], kickAmp: 1.1 });
    return { bloom: 0.4 };
  } };
}
function h1c({ makeStage }) { // kneeling eye-to-eye with the rock: determined
  const scene = yard(makeStage); const hero = makeCast('hero'); scene.add(hero.root);
  hero.root.position.set(0, 0, 0); hero.root.rotation.y = 0.9;
  const r = rock(); r.position.set(0.55, 0, 0.4); r.rotation.y = -2.1; scene.add(r);
  const c = cam(32); const b = T.h1[2];
  return { scene, camera: c, update(lt, t) {
    const ex = t > b ? Math.exp(-(t - b) * 5) : 0;
    const P = grounded({ lHip: [-1.4, 0, 0.1], rHip: [0.2, 0, -0.1], lKn: [1.5, 0, 0], rKn: [1.9, 0, 0], lAn: [0.1, 0, 0], rAn: [0.9, 0, 0], spine: [0.2, 0, 0], lSh: [-0.6, 0, 0.2], lEl: [-1.2, 0, 0], rSh: [0.2, 0, -0.2] });
    P.squash = -ex * 0.04; P.breath = ex * 3; P.hair = [ex * 0.3, 0, 0];
    hero.setPose(P); faceT(hero, 'determined', t, [0.6, 0.4]);
    r.look(-0.6, 0.6, t, ex * 0.6);
    const k = easeOut(range(lt, 0, 1.2));
    aim(c, [1.6 - k * 0.1, 1.0, 2.7 - k * 0.15], [0.3, 0.75, 0.2], t, { kickBeats: [b], kickAmp: 0.6 });
    return { bloom: 0.35, dof: dofAt(c, V(0.3, 0.6, 0.2), 0.006, 0.01) };
  } };
}

// ======================= 3. Kevin's sunglasses dog, Grandma's bodyguard =======================
function kevin({ makeStage }) {
  const scene = stage(makeStage, 5); townSquare(scene); shadowsAt(scene, V(0, 0, 0), 4);
  const kev = makeCast('kevin', { rockets: false }); scene.add(kev.root); const d = dog(KEVDOG); scene.add(d); const l = leash(0x7b3fe0); scene.add(l);
  const gl = glint(); scene.add(gl); const c = cam(34);
  return { scene, camera: c, update(lt, t) {
    // a slow, cool strut toward camera-left
    const x = 1.0 - lt * 0.55;
    const ph = (1.0 - x) / 0.7;
    d.position.set(x - 0.2, 0, 0.55); d.rotation.y = -Math.PI / 2 + 0.35; d.pose({ phase: ph, run: 0.55, t, wag: 0.4, look: [lerp(0, 0.9, smooth(range(t, T.sunglasses - 0.2, T.sunglasses + 0.1))), -0.05] });
    kev.root.position.set(x + 0.55, 0, -0.1); kev.root.rotation.y = -Math.PI / 2 + 0.4;
    const P = walk(ph * 0.8, 0.8); Object.assign(P, LEASH_ARM); kev.setPose(P); faceT(kev, 'smug', t, [-0.3, 0.2]);
    l.set(hand(kev), collar(d), 0.3);
    const gt = range(t, T.sunglasses + 0.12, T.sunglasses + 0.5); gl.visible = gt > 0 && gt < 1;
    if (d.userData.shades) { const p = wpos(d.userData.shades); gl.position.copy(p).add(V(0.05, 0.02, 0.08)); gl.quaternion.copy(c.quaternion); gl.scale.setScalar(Math.sin(Math.PI * gt) * 1.2 + 0.001); gl.rotation.z = gt * 2; }
    const k = easeInOut(range(lt, 0, CUT.kevin.end - CUT.kevin.start));
    const dp = d.position;
    aim(c, [dp.x - lerp(1.9, 1.5, k), lerp(0.85, 0.7, k), dp.z + lerp(1.9, 1.5, k)], [dp.x + 0.1, lerp(0.85, 0.7, k), dp.z - 0.1], t, { hand: 0.5 });
    return { bloom: 0.6 };
  } };
}
function grandma({ makeStage }) {
  const scene = stage(makeStage, 5); townSquare(scene); shadowsAt(scene, V(0, 0, 0), 4);
  const g = makeCast('grandma'); scene.add(g.root); g.root.position.set(-0.3, 0, 0.2); g.root.rotation.y = 0.35;
  const d = dog(GMADOG); d.position.set(0.25, 0, 0.75); d.rotation.y = 0.2; scene.add(d); const l = leash(0xff4fd8); scene.add(l);
  const bg = makeCast('bodyguard'); scene.add(bg.root); const c = cam(36);
  const step = T.bodyguard - 0.25;
  return { scene, camera: c, update(lt, t) {
    g.setPose({ ...stand(t), ...LEASH_ARM }); faceT(g, 'happy', t, [0.3, 0.3]);
    d.pose({ t, wag: 1, sit: 1, look: [0.2, -0.1], earUp: 0.3 }); l.set(hand(g), collar(d), 0.2);
    // the bodyguard scans, then steps between us and the dog, palm to the lens
    const s = smooth(range(t, step, step + 0.35));
    bg.root.position.set(lerp(0.75, 0.35, s), 0, lerp(-0.6, 1.55, s)); bg.root.rotation.y = lerp(-0.2 + Math.sin(t * 1.2) * 0.4, 0.1, s);
    bg.setPose({ ...stand(t), ...(s < 0.5 ? { lSh: [-0.9, 0, 0.6], rSh: [-0.9, 0, -0.6], lEl: [-1.7, -0.6, 0], rEl: [-1.7, 0.6, 0] } : { rSh: [-1.6, 0, -0.1], rEl: [-0.1, 0, 0], rWr: [-1.2, 0, 0] }) });
    faceT(bg, 'unimpressed', t);
    const k = easeInOut(range(lt, 0, 1.2));
    aim(c, [lerp(0.9, 0.6, k), 1.15, lerp(3.9, 3.5, k)], [0.15, lerp(0.9, 1.1, k), 0.2], t, { hand: 0.5 + s * 0.6 });
    return { bloom: 0.5 };
  } };
}

// ======================= 4. "I had a rock. So we trained." =======================
function rockTalk({ makeStage }) {
  const scene = yard(makeStage); const hero = makeCast('hero'); scene.add(hero.root); hero.root.rotation.y = 0.85;
  const r = rock(); r.position.set(0.6, 0, 0.45); r.rotation.y = -2.0; scene.add(r); const l = leash(0xff7417); scene.add(l);
  const c = cam(36);
  return { scene, camera: c, update(lt, t) {
    const down = smooth(range(lt, 0.1, 0.5));
    const P = { ...stand(t), ...LEASH_ARM, neck: [0.4 * down, 0.2, 0], head: [0.2 * down, 0, 0] };
    if (t > T.so - 0.1) { const n = nod(t, T.so); P.neck = [n.neck[0] + 0.3, 0.2, 0]; }
    hero.setPose(P); faceT(hero, t < T.so ? 'neutral' : 'determined', t, [0.4, 0.6]);
    const nodR = t > T.so + 0.1 && t < T.so + 0.6 ? Math.sin((t - T.so - 0.1) * 18) * 0.06 : 0;
    r.rotation.x = nodR; r.look(-0.5, 0.7, t, 0);
    l.set(hand(hero), rockCollar(r), 0.3);
    const k = easeInOut(range(lt, 0, 3.2));
    aim(c, [lerp(1.9, 1.6, k), lerp(1.3, 1.15, k), lerp(4.2, 3.6, k)], [0.3, lerp(0.95, 0.85, k), 0.2], t, { hand: 0.4 });
    return { bloom: 0.4 };
  } };
}

// ======================= 5. training montage (H2): sit, stay, roll over =======================
function h2({ makeStage }, which) {
  const light = ['morning', 'noon', 'sunset'][which];
  const scene = yard(makeStage, light); const hero = makeCast('hero'); scene.add(hero.root);
  const r = rock(); r.position.set(0.5, 0, 0.3); r.rotation.y = -1.6; scene.add(r);
  const beat = T.h2[which]; const c = cam(38);
  return { scene, camera: c, update(lt, t) {
    const u = t - beat;
    let P = stand(t), hx = -0.25, face = 'determined';
    if (which === 0) { // "sit": point down, the rock is already sitting. Treat!
      const pt = smooth(range(t, beat - 0.12, beat + 0.02));
      P = { ...P, rSh: [-1.0 * pt, 0, -0.1], rEl: [-0.1, 0, 0], spine: [0.15 * pt, 0, 0], neck: [0.35 * pt, 0, 0] };
      if (u > 0.3) { P.lSh = [-2.6, 0, 0.3]; face = 'happy'; }
    } else if (which === 1) { // "stay": palm out, he backs away; the rock stays
      const pt = smooth(range(t, beat - 0.12, beat));
      P = { ...walk(Math.max(0, u) * 1.6, u > 0 ? 0.8 : 0), rSh: [-1.5 * pt, 0, -0.1], rEl: [0, 0, 0], rWr: [-1.3 * pt, 0, 0] };
      hx = -0.25 - Math.max(0, u) * 0.9;
    } else { // "roll over": he heaves the rock over; its eyes spin
      const push = smooth(range(t, beat - 0.15, beat + 0.05));
      P = grounded({ lHip: [-0.8, 0, 0.12], rHip: [-0.3, 0, -0.12], lKn: [1.0, 0, 0], rKn: [0.5, 0, 0], spine: [0.7, 0, 0], lSh: [-1.3 - push * 0.3, 0, 0.15], rSh: [-1.3 - push * 0.3, 0, -0.15], lEl: [-0.4, 0, 0], rEl: [-0.4, 0, 0] });
      hx = -0.1 + push * 0.12;
      if (u > 0.4) { P = mix(P, { ...stand(t), lSh: [-2.7, 0, 0.3], rSh: [-2.7, 0, -0.3] }, smooth((u - 0.4) / 0.25)); face = 'grin'; }
      r.rotation.set(0, -1.6, 0); r.rotateX(Math.PI * easeInOut(range(t, beat, beat + 0.45)));
      r.position.y = 0.12 * Math.sin(Math.PI * range(t, beat, beat + 0.45));
    }
    hero.setPose(P); hero.root.position.set(hx, 0, 0); hero.root.rotation.y = Math.PI / 2;
    faceT(hero, face, t);
    r.look(which === 2 && u > 0 ? Math.sin(t * 20) : -0.8, which === 2 && u > 0 ? Math.cos(t * 20) : 0.2, t, which === 2 && u > 0 && u < 0.8 ? 0.8 : 0);
    const cp = [[0.4, 1.15, 4.0], [0.0, 1.2, 4.4], [0.5, 0.95, 3.8]][which];
    aim(c, cp, [which === 1 ? -0.5 : 0.15, 0.9, 0], t, { kickBeats: [beat], kickAmp: 0.8 });
    return { bloom: which === 2 ? 0.55 : 0.4 };
  } };
}

// ======================= 6. the dog show =======================
// owners on the field facing the stands-side camera (+z), dogs sitting in front of them; the hero and the rock at the end
const ROW = [['c0', -6.0], ['kevin', -4.5], ['grandma', -3.0], ['c1', -1.5], ['c2', 0.0], ['c3', 1.5]];
const HX = 3.2, ROWZ = -1.0;
const SQ = { t0: T.h3[1] - 0.25, x0: 9.0, xs: 1.0, flee: T.H(3).end + 0.05 };
// squirrel path: in from the right, stops facing the dogs, then bolts left with everyone behind it
const sqX = t => t < SQ.t0 ? SQ.x0 : t < SQ.t0 + 0.5 ? lerp(SQ.x0, SQ.xs, easeOut((t - SQ.t0) / 0.5)) : t < SQ.flee ? SQ.xs : SQ.xs - 7.5 * (t - SQ.flee);
function showScene(makeStage, { fans = true } = {}) {
  const scene = stage(makeStage, 9); stadium(scene, { race: true, fans }); shadowsAt(scene, V(-1.5, 0, 0), 8);
  const P = ROW.map(([who, x], i) => {
    const ch = who[0] === 'c' ? makeCrowd(+who[1]) : makeCast(who, { rockets: false }); ch.root.position.set(x, 0, ROWZ); scene.add(ch.root);
    const d = dog(who === 'kevin' ? KEVDOG : who === 'grandma' ? GMADOG : DOGS[+who[1]]); d.position.set(x + 0.15, 0, ROWZ + 0.75); scene.add(d);
    const l = leash(who === 'kevin' ? 0x7b3fe0 : who === 'grandma' ? 0xff4fd8 : DOGS[+who[1]].collar); scene.add(l);
    return { ch, d, l, who, x, i };
  });
  const bg = makeCast('bodyguard'); bg.root.position.set(-3.0, 0, ROWZ - 0.9); scene.add(bg.root);
  const hero = makeCast('hero'); hero.root.position.set(HX, 0, ROWZ); scene.add(hero.root);
  const r = rock(); r.position.set(HX + 0.15, 0, ROWZ + 0.75); scene.add(r); const hl = leash(0xff7417); scene.add(hl);
  const judge = makeCast('judge'); judge.root.position.set(-1.0, 0, 2.4); judge.root.rotation.y = Math.PI; scene.add(judge.root);
  const cb = clipboard(); judge.j.lWr.add(cb); cb.position.set(0, -0.12, 0.08); cb.rotation.x = -0.4;
  const sq = squirrel(); scene.add(sq);
  return { scene, P, bg, hero, r, hl, judge, sq };
}
function showUpdate(S, t, mode = {}) {
  const { laughing = 0, sitting = 1, look = 0, chase = false } = mode;
  S.P.forEach(({ ch, d, l, who, x, i }) => {
    let dx = x + 0.15, dz = ROWZ + 0.75, ox = x, oy = 0, flying = 0;
    const del = 0.12 + i * 0.07;
    if (chase && t > SQ.flee + del) { const u = t - SQ.flee - del; dx = Math.min(x + 0.15, sqX(t - del) + 0.9 + i * 0.25); dz = lerp(ROWZ + 0.75, 1.2 + (i % 3) * 0.4, smooth(u / 0.4)); ox = dx + 1.5; flying = smooth(u / 0.3); }
    d.position.set(dx, 0, dz);
    if (chase && t > SQ.flee + del) { d.rotation.y = -Math.PI / 2; d.pose({ phase: t * 4.5 + i, run: 1, t, wag: 1, earUp: 0.6 }); }
    else { d.rotation.y = lerp(0, Math.atan2(sqX(t) - dx, 1.0 - dz), look); d.pose({ sit: sitting, t: t + i, wag: 0.5 + look * 0.5, tremble: look, earUp: look, look: [0, -0.05] }); }
    ch.root.position.set(ox, flying * (who === 'kevin' ? 0.55 : 0.1), ROWZ + (dz - ROWZ - 0.75) * 0.9);
    ch.root.rotation.set(0, flying ? -Math.PI / 2 : 0, who === 'kevin' ? -flying * 1.35 : -flying * 0.35);
    let Pz = laughing > 0 ? mix(stand(t + i), laugh(t + i * 0.3), laughing) : stand(t + i);
    Object.assign(Pz, flying ? { rSh: [-1.6, 0, -0.1], rEl: [0, 0, 0], lSh: [-1.0, 0, 0.6], lHip: [0.3, 0, 0.2], rHip: [-0.4, 0, -0.2], hair: [0.6, 0, 0] } : laughing > 0.5 ? {} : LEASH_ARM);
    ch.setPose(Pz); faceT(ch, flying ? 'shock' : laughing > 0.4 ? 'laugh' : 'smug', t + i);
    l.set(hand(ch), collar(d), flying ? 0.02 : 0.3);
  });
}
function heroRock(S, t, face = 'determined', extra = {}) {
  S.hero.setPose({ ...stand(t), ...LEASH_ARM, ...extra }); faceT(S.hero, face, t);
  S.hl.set(hand(S.hero), rockCollar(S.r), 0.3);
}
function show({ makeStage }) {
  const S = showScene(makeStage); S.sq.visible = false; const c = cam(40);
  return { scene: S.scene, camera: c, update(lt, t) {
    showUpdate(S, t, {}); heroRock(S, t, 'proud'); S.r.look(0, -0.2, t);
    S.judge.setPose(stand(t)); S.bg.setPose({ ...stand(t), lSh: [-0.9, 0, 0.6], rSh: [-0.9, 0, -0.6], lEl: [-1.7, -0.6, 0], rEl: [-1.7, 0.6, 0] }); faceT(S.bg, 'unimpressed', t);
    const k = easeInOut(range(lt, 0, CUT.show.end - CUT.show.start));
    aim(c, [lerp(-3.5, -1.0, k), lerp(4.5, 2.6, k), lerp(10.0, 8.0, k)], [lerp(-1.5, -0.5, k), 0.7, ROWZ], t, { hand: 0.5 });
    return { bloom: 0.5 };
  } };
}
function laughShot({ makeStage }) {
  const S = showScene(makeStage); S.sq.visible = false; const c = cam(36);
  return { scene: S.scene, camera: c, update(lt, t) {
    const lg = smooth(range(t, T.laughed - 0.35, T.laughed - 0.1));
    showUpdate(S, t, { laughing: lg }); S.P.forEach(p => { const r0 = p.ch.root.rotation.y; faceToward(p.ch, HX, ROWZ + 1.5); p.ch.root.rotation.y = lerp(r0, p.ch.root.rotation.y, smooth(range(t, T.laughed - 0.45, T.laughed - 0.05))); });
    heroRock(S, t, 'neutral'); S.r.look(0, 0, t);
    S.judge.setPose(stand(t)); S.bg.setPose({ ...stand(t), lSh: [-0.9, 0, 0.6], rSh: [-0.9, 0, -0.6], lEl: [-1.7, -0.6, 0], rEl: [-1.7, 0.6, 0] }); faceT(S.bg, 'unimpressed', t);
    aim(c, [-2.2, 1.35, 2.6], [-4.0, 1.05, ROWZ], t, { hand: 0.6 });
    return { bloom: 0.5 };
  } };
}
function judgeShot({ makeStage }) {
  const S = showScene(makeStage); S.sq.visible = false; const c = cam(36);
  return { scene: S.scene, camera: c, update(lt, t) {
    showUpdate(S, t, { sitting: 1 }); heroRock(S, t, 'determined'); S.r.look(0, 0, t);
    const palm = smooth(range(t, T.stay - 0.2, T.stay));
    S.judge.setPose({ ...stand(t), rSh: [-1.55 * palm, 0, -0.1], rEl: [-0.05, 0, 0], rWr: [-1.4 * palm, 0, 0], lSh: [-0.6, 0, 0.1], lEl: [-1.3, 0, 0] });
    faceT(S.judge, palm > 0.5 ? 'determined' : 'think', t);
    S.bg.setPose({ ...stand(t), lSh: [-0.9, 0, 0.6], rSh: [-0.9, 0, -0.6], lEl: [-1.7, -0.6, 0], rEl: [-1.7, 0.6, 0] });
    const k = easeInOut(range(lt, 0, 2.4));
    // over the row of sitting dogs to the judge
    aim(c, [lerp(-0.4, -0.7, k), lerp(1.0, 1.25, k), lerp(-0.4, 0.0, k)], [-1.0, 1.55, 2.4], t, { hand: 0.4 });
    return { bloom: 0.45, dof: dofAt(c, V(-1, 1.55, 2.4), 0.003, 0.008) };
  } };
}
function h3a({ makeStage }) { // the dogs sit, trembling with the effort of staying
  const S = showScene(makeStage); S.sq.visible = false; const c = cam(36);
  return { scene: S.scene, camera: c, update(lt, t) {
    showUpdate(S, t, { sitting: 1 }); S.P.forEach(p => p.d.pose({ sit: 1, t: t + p.i, tremble: 2, wag: 1, earUp: 0.5 })); heroRock(S, t, 'determined'); S.r.look(0, 0, t);
    S.judge.setPose({ ...stand(t), rSh: [-1.55, 0, -0.1], rWr: [-1.4, 0, 0] });
    aim(c, [-2.0, 1.0, 2.6], [-4.0, 0.5, ROWZ + 0.6], t, { kickBeats: [T.h3[0]], kickAmp: 0.8 });
    return { bloom: 0.45 };
  } };
}
function h3b({ makeStage }) { // a squirrel arrives
  const S = showScene(makeStage); const c = cam(38);
  return { scene: S.scene, camera: c, update(lt, t) {
    showUpdate(S, t, { sitting: 1 }); heroRock(S, t, 'determined'); S.r.look(0.8, 0, t);
    const moving = t < SQ.t0 + 0.5;
    S.sq.position.set(sqX(t), 0, 1.0); S.sq.rotation.y = moving ? -Math.PI / 2 : -Math.PI / 2 + 0.9; S.sq.pose(t * 6, moving ? 1 : 0, moving ? 0 : 1, t);
    aim(c, [SQ.xs + 0.75, 0.32, 2.15], [SQ.xs + 0.2, 0.2, 1.0], t, { kickBeats: [T.h3[1]], kickAmp: 0.8 });
    return { bloom: 0.45, dof: dofAt(c, V(SQ.xs, 0.2, 1.0), 0.004, 0.008) };
  } };
}
function h3c({ makeStage }) { // every dog's head snaps to the squirrel; Kevin's shades slide down
  const S = showScene(makeStage); const c = cam(34);
  return { scene: S.scene, camera: c, update(lt, t) {
    const snap = smooth(range(t, T.h3[2] - 0.08, T.h3[2] + 0.05));
    showUpdate(S, t, { sitting: 1, look: snap }); heroRock(S, t, 'determined'); S.r.look(0, -0.2, t);
    S.sq.position.set(sqX(t), 0, 1.0); S.sq.rotation.y = -Math.PI / 2 + 0.9; S.sq.pose(0, 0, 1, t);
    const kd = S.P[1].d; if (kd.userData.shades) kd.userData.shades.position.y = 0.045 - 0.05 * snap;
    const p = kd.position;
    aim(c, [p.x + 1.0, 0.65, p.z + 1.3], [p.x + 0.1, 0.62, p.z], t, { kickBeats: [T.h3[2]], kickAmp: 0.8 });
    return { bloom: 0.45, dof: dofAt(c, V(p.x, 0.6, p.z), 0.006, 0.01) };
  } };
}
function chase({ makeStage }) {
  const S = showScene(makeStage); const c = cam(42);
  return { scene: S.scene, camera: c, update(lt, t) {
    showUpdate(S, t, { chase: true, sitting: 1 }); heroRock(S, t, 'proud'); S.r.look(-0.9, 0, t);
    S.sq.position.set(sqX(t), 0, 1.0 + Math.sin(t * 3) * 0.3); S.sq.rotation.y = -Math.PI / 2; S.sq.pose(t * 7, 1, 0, t);
    S.judge.setPose({ ...stand(t), neck: [0, 0.7, 0] }); faceT(S.judge, 'shock', t, [-0.8, 0]);
    S.bg.root.position.x = -3.0 - Math.max(0, t - SQ.flee - 0.4) * 5; S.bg.root.rotation.y = -Math.PI / 2; S.bg.setPose(runPose(t * 2.2, 1));
    const k = easeInOut(range(lt, 0, 2.4));
    const fx = Math.max(-9, Math.min(-0.5, sqX(t) + 3.5));
    aim(c, [fx + 3.2, 2.0, 8.0], [fx, 0.7, 0.2], t, { hand: 0.9 });
    return { bloom: 0.5 };
  } };
}
function stayed({ makeStage }) {
  const S = showScene(makeStage); S.sq.visible = false; const c = cam(32);
  S.P.forEach(p => { p.ch.root.visible = false; p.d.visible = false; p.l.visible = false; }); S.bg.root.visible = false;
  return { scene: S.scene, camera: c, update(lt, t) {
    heroRock(S, t, t > T.stayed ? 'proud' : 'neutral', { neck: [0.3, 0, 0] }); S.r.look(0, -0.1, t);
    S.judge.root.visible = false;
    const p = S.r.position.clone().add(V(0, 0.2, 0)), k = easeOut(range(lt, 0, 2.3));
    aim(c, [p.x + lerp(-0.6, -0.4, k), lerp(0.5, 0.45, k), p.z + lerp(2.4, 1.7, k)], [p.x + 0.25, lerp(0.55, 0.4, k), p.z], t, { hand: 0.3 });
    return { bloom: 0.45, dof: dofAt(c, p, 0.006, 0.01) };
  } };
}

// ======================= 7. gold =======================
const POD = V(6, 0, -3.2);
function podiumScene(makeStage) {
  const s = stage(makeStage, 5); stadium(s, { race: true }); shadowsAt(s, POD, 4);
  const hero = makeCast('hero'); s.add(hero.root); hero.root.position.set(POD.x - 0.2, 1.0, POD.z);
  const hm = medal(true, 0.75); hero.j.chest.add(hm); hm.position.set(0, 0.06, 0.16);
  const r = rock(); r.position.set(POD.x + 0.32, 1.0, POD.z + 0.12); s.add(r);
  const rm = medal(true, 0.62); r.add(rm); rm.position.set(0, 0.17, 0.2); rm.rotation.x = -0.25;
  const mayor = makeCast('mayor'); s.add(mayor.root); mayor.root.position.set(POD.x + 1.2, 0, POD.z + 0.9); mayor.root.rotation.y = -0.8;
  return { s, hero, r, mayor };
}
function gold({ makeStage }) {
  const { s: scene, hero, r, mayor } = podiumScene(makeStage); const c = cam(38);
  return { scene, camera: c, update(lt, t) {
    hero.setPose({ ...stand(t), lSh: [-2.6, 0, 0.3] }); faceT(hero, 'proud', t);
    r.look(0, -0.1, t); mayor.setPose(clap(t, 1.6)); faceT(mayor, 'proud', t);
    const k = easeInOut(range(lt, 0, 1.9));
    aim(c, [POD.x + lerp(0.6, 0.5, k), lerp(2.1, 1.95, k), POD.z + lerp(5.0, 4.2, k)], [POD.x + 0.3, 1.45, POD.z], t, { hand: 0.4 });
    return { bloom: 0.55 };
  } };
}
function blink({ makeStage }) { // the rock, unblinking; the hero blinks for both of them
  const { s: scene, hero, r, mayor } = podiumScene(makeStage); const c = cam(32);
  return { scene, camera: c, update(lt, t) {
    hero.setPose({ ...stand(t), neck: [0.25, -0.5, 0] }); faceT(hero, 'neutral', t, [0.7, 0.6], [T.blink + 0.1, T.blink + 0.45]);
    r.look(0, -0.1, t, 0); mayor.setPose(clap(t, 1.2));
    const p = r.position.clone().add(V(0, 0.22, 0)), k = easeInOut(range(lt, 0, 2.3));
    aim(c, [p.x + lerp(-0.3, -0.25, k), p.y + lerp(0.35, 0.25, k), p.z + lerp(2.1, 1.2, k)], [p.x - 0.1, p.y + lerp(0.25, 0.05, k), p.z], t, { hand: 0.3 });
    return { bloom: 0.5, dof: dofAt(c, p, 0.006, 0.01) };
  } };
}

// ======================= 8. now everyone wants a rock =======================
const STU = [[-1.5, 0, 'c0'], [-0.5, 0, 'grandma'], [0.5, 0, 'kevin'], [1.5, 0, 'c1'], [-1.0, -1.1, 'c2'], [0.0, -1.1, 'c3'], [1.0, -1.1, 'c4'], [2.0, -1.1, 'c5']];
function classScene(makeStage) {
  const s = yard(makeStage, 'day'); shadowsAt(s, V(0, 0, 0.8), 5);
  const stu = STU.map(([x, z, who]) => {
    const ch = who[0] === 'c' ? makeCrowd(+who[1]) : makeCast(who, { rockets: false }); ch.root.position.set(x, 0, z); s.add(ch.root); ch.who = who;
    const r = rock(); r.position.set(x + 0.15, 0, z + 0.55); r.scale.setScalar(0.85); s.add(r); ch.rock = r;
    const l = leash(0x8a8f99); s.add(l); ch.leash = l; return ch;
  });
  const kd = dog(KEVDOG); kd.position.set(1.05, 0, -0.45); kd.rotation.y = -0.3; s.add(kd);
  const hero = makeCast('hero'); s.add(hero.root); hero.root.position.set(0.2, 0, 3.0); hero.root.rotation.y = Math.PI;
  const hr = rock(); hr.position.set(-0.35, 0, 2.7); hr.rotation.y = Math.PI; s.add(hr);
  const sq = squirrel(); s.add(sq); sq.visible = false;
  return { s, stu, hero, hr, kd, sq, kev: stu[2] };
}
function stuUpdate(stu, t, poseFn) {
  stu.forEach((q, i) => { faceToward(q, 0.2, 3.0); const P = poseFn(q, i); Object.assign(P, LEASH_ARM); q.setPose(P); q.rock.look(0.1, 0.3, t); q.leash.set(hand(q), rockCollar(q.rock), 0.3); });
}
function lineup({ makeStage }) {
  const C = classScene(makeStage); C.hero.root.visible = false; C.hr.visible = false; const c = cam(38);
  return { scene: C.s, camera: c, update(lt, t) {
    stuUpdate(C.stu, t, (q, i) => awe(t + i * 0.3)); C.stu.forEach((q, i) => faceT(q, 'awe', t + i, [0, -0.15]));
    C.kd.pose({ sit: 1, t, wag: 0.1, look: [-0.5, 0] });
    const k = easeInOut(range(lt, 0, CUT.lineup.end - CUT.lineup.start));
    aim(c, [lerp(-2.0, 1.6, k), 1.3, 3.0], [lerp(-0.9, 0.7, k), 0.75, -0.2], t, { hand: 0.5 });
    return { bloom: 0.5 };
  } };
}
function coachShot({ makeStage }) {
  const C = classScene(makeStage); const c = cam(34);
  return { scene: C.s, camera: c, update(lt, t) {
    stuUpdate(C.stu, t, (q, i) => awe(t + i * 0.3)); C.kd.pose({ sit: 1, t, wag: 0.1 });
    const P = coach(t), n = nod(t, CUT.coach.start + 0.5); P.neck = n.neck; P.head = n.head;
    C.hero.setPose(P); faceT(C.hero, 'smug', t, [0, 0.1]); C.hr.look(0, 0, t);
    const k = easeOut(range(lt, 0, 1.3));
    aim(c, [lerp(0.0, 0.05, k), 2.45, lerp(-0.75, -0.45, k)], [0.0, 1.0, 3.0], t, { hand: 0.4 });
    return { bloom: 0.45 };
  } };
}
// "sit" on every exhalation; on the third, the squirrel steals Kevin's rock
const STEAL = T.h4[2] + 0.05;
function classShot({ makeStage }) {
  const C = classScene(makeStage); C.sq.visible = true; C.sq.scale.setScalar(1.5); const c = cam(46);
  const kr = C.kev.rock, k0 = kr.position.clone();
  return { scene: C.s, camera: c, update(lt, t) {
    const pt = b => Math.sin(Math.PI * range(t, b - 0.12, b + 0.3));
    stuUpdate(C.stu, t, (q, i) => { let P = coach(t + i); for (const b of T.h4) { const p = pt(b + (i % 3) * 0.02); if (p > 0) P = { ...P, lSh: [-1.0 * p, 0, 0.1], lEl: [-0.1, 0, 0], spine: [0.2 * p, 0, 0], neck: [0.3 * p, 0, 0] }; } return P; });
    // squirrel: dashes in, grabs Kevin's rock, dashes out
    const u = t - STEAL;
    const sx = u < 0 ? -5 : u < 0.35 ? lerp(-5, k0.x, u / 0.35) : u < 0.5 ? k0.x : k0.x - (u - 0.5) * 9;
    C.sq.position.set(sx, 0, k0.z + 0.15); C.sq.rotation.y = u < 0.35 ? Math.PI / 2 : -Math.PI / 2; C.sq.pose(t * 7, u > 0.35 && u < 0.5 ? 0 : 1, 0, t);
    if (u > 0.45) { kr.position.set(sx - 0.05, 0.05 + Math.abs(Math.sin(t * 20)) * 0.04, k0.z + 0.15); C.kev.leash.visible = u < 0.5; }
    else kr.position.copy(k0);
    const kv = C.kev;
    if (u > 0.55) { kv.root.rotation.y = -Math.PI / 2 - 0.3; kv.setPose({ ...stand(t), rSh: [-1.6, 0, -0.1], rEl: [0, 0, 0], lSh: [-0.4, 0, 0.6] }); faceT(kv, 'shock', t, [-0.8, 0]); }
    else faceT(kv, 'determined', t);
    C.kd.pose({ sit: u > 0.6 ? 0 : 1, run: u > 0.6 ? 1 : 0, phase: t * 4, t, earUp: u > 0.4 ? 1 : 0 });
    if (u > 0.6) { C.kd.rotation.y = -Math.PI / 2; C.kd.position.set(1.05 - (u - 0.6) * 6, 0, lerp(-0.45, 0.6, smooth((u - 0.6) / 0.3))); }
    let P = coach(t); for (const b of T.h4) { const p = pt(b - 0.02); if (p > 0) P = { ...P, rSh: [-1.0 * p, 0, -0.1], rEl: [-0.1, 0, 0], spine: [0.2 * p, 0, 0] }; }
    C.hero.setPose(P); faceT(C.hero, 'determined', t); C.hr.look(0, 0, t);
    C.stu.forEach((q, i) => { if (q !== kv) faceT(q, u > 0.6 ? 'shock' : 'determined', t + i, [u > 0.6 ? -0.7 : 0, 0]); });
    const k = easeInOut(range(lt, 0, 2.4));
    aim(c, [lerp(2.9, 2.7, k), 1.75, lerp(5.9, 5.6, k)], [lerp(0.05, 0.0, k), 0.75, lerp(1.2, 1.3, k)], t, { kickBeats: T.h4, kickAmp: 0.6 });
    return { bloom: 0.5 };
  } };
}
function unimpressed({ makeStage }) {
  const C = classScene(makeStage); const c = cam(32);
  return { scene: C.s, camera: c, update(lt, t) {
    stuUpdate(C.stu, t, (q, i) => stand(t + i)); C.kev.root.visible = false; C.kev.rock.visible = false; C.kev.leash.visible = false; C.kd.visible = false;
    C.hero.setPose({ ...coach(t), neck: [0.05, 0.3, 0] }); faceT(C.hero, 'unimpressed', t, [0.5, 0], [t - lt + 0.4]);
    C.hr.look(0.5, 0, t);
    const head = wpos(C.hero.j.head).add(V(0, 0.2, 0)), k = easeOut(range(lt, 0, 0.8));
    aim(c, [head.x - 0.3, head.y + 0.05, head.z - lerp(1.9, 1.6, k)], [head.x - 0.1, head.y - 0.12, head.z], t, { hand: 0.3 });
    return { bloom: 0.4, dof: dofAt(c, head, 0.006, 0.01) };
  } };
}

const BUILD = {
  town, rockCU, h1a, h1b, h1c, kevin, grandma, rockTalk,
  h2a: x => h2(x, 0), h2b: x => h2(x, 1), h2c: x => h2(x, 2),
  show, laugh: laughShot, judge: judgeShot, h3a, h3b, h3c, chase, stayed, gold, blink,
  lineup, coach: coachShot, class: classShot, unimpressed,
};
const BLUR = { h1a: 2, h1b: 2, h2c: 2, h3c: 2, chase: 2, class: 2 };
export const SHOTS = cuts.map(c => ({ start: c.start, end: c.end, build: BUILD[c.id], blur: BLUR[c.id] || 1, id: c.id }));
export { T, SQ, STEAL, cuts };
