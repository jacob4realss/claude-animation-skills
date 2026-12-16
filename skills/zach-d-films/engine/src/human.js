import * as THREE from 'three';
import { materials } from './materials.js';
import { rng } from './textures.js';
import { rigTemplate, BIND, SIDES, JAW_PIVOT, SKIN_TONES, handFrames } from './body.js';
import { skinGeometry, garmentGeometry, hairGeometry, browGeometry, lashGeometry, eyeball, teeth, gums, blinkLidGeometry, BLINK_CLOSED, withColors, hoodGeometry, helmetGeometry } from './bodymesh.js';
import { EYE } from './face.js';
export { SKIN_TONES };

// ---------- torso profile (radius by height in spine space) ----------
const KEYS = [
  [-0.16, 0.150], [-0.08, 0.165], [0.0, 0.160], [0.10, 0.148], [0.20, 0.160],
  [0.30, 0.178], [0.40, 0.188], [0.46, 0.180], [0.51, 0.150], [0.55, 0.100], [0.58, 0.055],
];
export function torsoR(y) {
  if (y <= KEYS[0][0]) return KEYS[0][1];
  for (let i = 0; i < KEYS.length - 1; i++) {
    const [y0, r0] = KEYS[i], [y1, r1] = KEYS[i + 1];
    if (y <= y1) {
      const t = (y - y0) / (y1 - y0);
      const s = t * t * (3 - 2 * t);
      return r0 + (r1 - r0) * s;
    }
  }
  return KEYS[KEYS.length - 1][1];
}
export const TORSO_SX = 1.13, TORSO_SZ = 0.66;

// Lathe shell following the torso. offset(y) can be number or function.
export function torsoShell(y0, y1, offset, { ridge = 0, segs = 72, rows = 40, flare = 0 } = {}) {
  const pts = [];
  for (let i = 0; i <= rows; i++) {
    const y = y0 + (y1 - y0) * (i / rows);
    const off = typeof offset === 'function' ? offset(y) : offset;
    const f = flare ? flare * Math.max(0, (y0 + 0.12 - y) / 0.12) ** 2 : 0;
    pts.push(new THREE.Vector2(torsoR(y) + off + f, y));
  }
  const g = new THREE.LatheGeometry(pts, segs, Math.PI, Math.PI * 2);
  g.scale(TORSO_SX, 1, TORSO_SZ);
  if (ridge) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
      if (z > 0) {
        const k = Math.exp(-((x / 0.045) ** 2)) * Math.min(1, z / 0.08);
        const yk = Math.min(1, Math.max(0, (y - y0) / 0.1)) * Math.min(1, Math.max(0, (y1 - y) / 0.08));
        p.setZ(i, z + ridge * k * yk);
      }
    }
  }
  g.computeVertexNormals();
  return g;
}

// thick rim along the edge of a shell at height y
function rim(y, offset, tube, mat) {
  const r = torsoR(y) + offset;
  const g = new THREE.TorusGeometry(r, tube, 8, 72);
  g.rotateX(Math.PI / 2);
  g.scale(TORSO_SX, 1, TORSO_SZ);
  const m = new THREE.Mesh(g, mat);
  m.position.y = y;
  return m;
}

function cap(r, len, mat, seg = 20) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 8, seg), mat);
  m.position.y = -len / 2;
  m.castShadow = m.receiveShadow = true;
  return m;
}
function sph(r, mat, pos = [0, 0, 0], scl = [1, 1, 1], seg = 32) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)), mat);
  m.position.set(...pos); m.scale.set(...scl);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function shadowAll(o) { o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); }

// ---------- head ----------
// ---------- helmet and hood (worn over the head bone) ----------
function helmetGroup(M) {
  const head = new THREE.Group();
  const h = new THREE.Mesh(withColors(helmetGeometry()), M.steel); head.add(h);
  // the dark inside, seen through the eye slit and breaths
  const inside = sph(0.09, new THREE.MeshBasicMaterial({ color: 0x050505 }), [0, 0.1, 0.012], [0.92, 1.05, 1.18], 24);
  head.add(inside);
  shadowAll(head);
  inside.castShadow = false;
  return head;
}
function hoodMesh(mat) {
  const hd = new THREE.Mesh(hoodGeometry(), mat);
  hd.castShadow = hd.receiveShadow = true;
  return hd;
}

// ---------- materials of the person ----------
const LOOK = { tone: SKIN_TONES.medium, stubble: 0.55, lips: 0xa9605a, hair: 0x2b1a10, iris: 0x5a3b22 };
let _hairTex = null;
function hairTexture() {
  if (_hairTex) return _hairTex;
  const W = 256, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
  const r = rng(77);
  for (let i = 0; i < 2600; i++) { // strands run along v
    const x = r() * W, y = r() * H, len = 40 + r() * 160, v = 60 + r() * 150;
    g.strokeStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.35})`; g.lineWidth = 0.6 + r() * 1.2;
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + (r() - 0.5) * 6, y + len * 0.33, x + (r() - 0.5) * 6, y + len * 0.66, x + (r() - 0.5) * 8, y + len); g.stroke();
  }
  _hairTex = new THREE.CanvasTexture(c); _hairTex.wrapS = _hairTex.wrapT = THREE.RepeatWrapping; _hairTex.repeat.set(4, 3); _hairTex.anisotropy = 8;
  return _hairTex;
}
// the skin shader every person uses (vertex colours carry tone, blush, lips, AO)
export function skinMaterial() {
  const skin = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.52, metalness: 0,
    sheen: 0.35, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xff9a80),
    clearcoat: 0.08, clearcoatRoughness: 0.45, specularIntensity: 0.55,
  });
  // Skin detail in the shader: pores and fine bumps from 3D noise on the bind-pose position (so they
  // stick to the skin as it moves), faded out as they get smaller than a pixel so wide shots stay clean.
  // Plus a cheap subsurface look: soften the light terminator and let a little warm light through.
  skin.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSkinPos;\nattribute float skSmooth;\nvarying float vSkSmooth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkinPos = position; vSkSmooth = skSmooth;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vSkinPos;
varying float vSkSmooth;
float skHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float skNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(skHash(i), skHash(i + vec3(1,0,0)), f.x), mix(skHash(i + vec3(0,1,0)), skHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(skHash(i + vec3(0,0,1)), skHash(i + vec3(1,0,1)), f.x), mix(skHash(i + vec3(0,1,1)), skHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float skHeight(vec3 p, float px) {
  float pores = (1.0 - skNoise(p * 1700.0)) * 0.00007 * (1.0 - smoothstep(0.00012, 0.00035, px));
  float fine = (skNoise(p * 420.0) + 0.5 * skNoise(p * 840.0)) * 0.00011 * (1.0 - smoothstep(0.0005, 0.0014, px));
  return (pores + fine) * (1.0 - vSkSmooth);
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  float px = length(fwidth(vSkinPos));
  float h = skHeight(vSkinPos, px);
  vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp);
  float hx = dFdx(h), hy = dFdy(h);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2));
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= 0.88 + 0.24 * skNoise(vSkinPos * 60.0);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.10, 0.025, 0.012);
      // inside the mouth: no sheen or shine
      reflectedLight.directSpecular *= 1.0 - 0.85 * vSkSmooth; reflectedLight.indirectSpecular *= 1.0 - 0.85 * vSkSmooth;
      #ifdef USE_SHEEN
      sheenSpecularDirect *= 1.0 - vSkSmooth; sheenSpecularIndirect *= 1.0 - vSkSmooth;
      #endif`);
  };
  return skin;
}
function personMaterials(look) {
  const skin = skinMaterial();
  const hairTex = hairTexture();
  // hair: strands run along the texture's v, and the highlight is stretched across them (anisotropy)
  const hair = new THREE.MeshPhysicalMaterial({
    color: look.hair, roughness: 0.58, map: hairTex, bumpMap: hairTex, bumpScale: 1.2, envMapIntensity: 0.3,
    anisotropy: 0.3, anisotropyRotation: Math.PI / 2,
    sheen: 0.4, sheenColor: new THREE.Color(look.hair).lerp(new THREE.Color(0xffffff), 0.3), sheenRoughness: 0.4,
  });
  hair.map.colorSpace = THREE.NoColorSpace;
  const brow = new THREE.MeshStandardMaterial({ color: new THREE.Color(look.hair).multiplyScalar(0.9), roughness: 0.6, vertexColors: true, side: THREE.DoubleSide });
  const lash = new THREE.MeshStandardMaterial({ color: new THREE.Color(look.hair).multiplyScalar(0.35), roughness: 0.85, vertexColors: true, side: THREE.DoubleSide });
  const teeth = new THREE.MeshPhysicalMaterial({ color: 0xe6dcc6, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.15 });
  const gum = new THREE.MeshPhysicalMaterial({ color: 0xb8605c, roughness: 0.35, clearcoat: 0.4 });
  return { skin, hair, brow, lash, teeth, gum };
}
const cloth = (hex, rough = 0.9, extra = {}) => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, vertexColors: true, ...extra });

// outfit -> garments, colours and what shows
const OUTFITS = {
  vest: { shirt: 0x1e1f23, pants: 0x2b2e36, shoes: 0x2a1d14 },
  chainmail: { shirt: 0x2a2724, pants: 0x3a3229, shoes: 0x2a1d14 },
  plate: { shirt: 0x1e1f23, pants: 0x2b2e36, shoes: 0x2a1d14 },
  archer: { shirt: 0x3e4044, pants: 0x34302a, shoes: 0x3a2618, hood: 0x3d4630 },
  knight: { metal: true },
  casual: { shirt: 0xe9e6df, pants: 0x2f3d5a, shoes: 0xf0f0f0 },
};

// fist curl per finger for grip 0..1 (0 = relaxed open hand, 1 = tight fist)
function fingerCurls(g) {
  const k = (a, b) => a + (b - a) * g;
  return {
    index: [k(0.18, 1.45), k(0.22, 1.65), k(0.12, 0.95)],
    middle: [k(0.22, 1.5), k(0.25, 1.65), k(0.14, 0.95)],
    ring: [k(0.27, 1.55), k(0.28, 1.65), k(0.16, 0.95)],
    pinky: [k(0.32, 1.6), k(0.3, 1.6), k(0.18, 0.95)],
    thumb: [k(0.05, 0.55), k(0.1, 0.5), k(0.1, 0.6)],
  };
}

// vertex colours per look are cheap but not free: keep them per geometry + look
const _col = new Map();
function coloured(name, geo, look = null) {
  const key = name + (look ? JSON.stringify([look.tone, look.stubble, look.lips]) : '');
  if (!_col.has(key) || _col.get(key).src !== geo) _col.set(key, { src: geo, g: withColors(geo, look && { tone: look.tone, stubble: look.stubble, lips: look.lips }) });
  return _col.get(key).g;
}

// ---------- full character ----------
// outfit: 'vest' | 'chainmail' | 'plate' | 'knight' | 'archer' | 'casual'
// opts: { tone, stubble, hair, iris, lips } (tone from SKIN_TONES or any hex)
export function makeHuman(outfit = 'plate', opts = {}) {
  const M = materials();
  const look = { ...LOOK, ...opts };
  const O = OUTFITS[outfit] || OUTFITS.plate;
  const knight = outfit === 'knight';

  // ----- rig -----
  const root = new THREE.Group();
  const j = { root };
  const bones = [];
  for (const [n, p, o] of rigTemplate()) {
    const b = new THREE.Bone(); b.name = n; b.position.set(...o);
    (p ? j[p] : root).add(b); j[n] = b; bones.push(b);
  }
  for (const n in BIND) j[n].rotation.set(...BIND[n], 'YXZ');
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const P = { ...personMaterials(look) };
  const skinned = (geo, mat) => {
    const m = new THREE.SkinnedMesh(geo, mat);
    m.bind(skeleton, new THREE.Matrix4());
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    root.add(m);
    return m;
  };

  // ----- skin, clothes, hair, face -----
  const garments = knight ? [] : ['shirt', 'pants', 'shoes'];
  const meshes = {};
  if (!knight) meshes.skin = skinned(coloured('skin', skinGeometry(garments), look), P.skin);
  if (knight) {
    meshes.shirt = skinned(coloured('shirt:plate', garmentGeometry('shirt', { plate: true })), M.steel);
    meshes.pants = skinned(coloured('pants:plate', garmentGeometry('pants', { plate: true })), M.steel);
    meshes.shoes = skinned(coloured('shoes', garmentGeometry('shoes')), M.steelDark);
    meshes.gloves = skinned(coloured('gloves', garmentGeometry('gloves')), M.steelDark);
  } else {
    meshes.shirt = skinned(coloured('shirt', garmentGeometry('shirt')), cloth(O.shirt, 0.88));
    meshes.pants = skinned(coloured('pants', garmentGeometry('pants')), cloth(O.pants, 0.85));
    meshes.shoes = skinned(coloured('shoes', garmentGeometry('shoes')), cloth(O.shoes, 0.5, { metalness: 0.0 }));
  }
  if (knight) {
    j.head.add(helmetGroup(M));
    const nk = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.064, 0.14, 24), M.steelDark); nk.position.y = 0.03; nk.castShadow = true; j.neck.add(nk);
  } else {
    if (O.hood) {           // hood on the head, and a cowl it falls onto that moves with neck and shoulders
      j.head.add(hoodMesh(cloth(O.hood, 0.93, { vertexColors: false })));
      meshes.cowl = skinned(coloured('cowl', garmentGeometry('cowl')), cloth(O.hood, 0.93));
    }
    else { const hair = new THREE.Mesh(hairGeometry(), P.hair); hair.castShadow = hair.receiveShadow = true; j.head.add(hair); }
    for (const [k, s] of SIDES) {
      const br = new THREE.Mesh(browGeometry(s), P.brow); br.castShadow = true; j['brow' + k].add(br);
      j['eye' + k].add(eyeball(look.iris));
      const lu = new THREE.Mesh(lashGeometry(s, true), P.lash); j['lid' + k].add(lu);               // upper lashes blink with the lid
      j['lid' + k].add(new THREE.Mesh(coloured('blinklid' + s, blinkLidGeometry(s), look), P.skin));
      const ll = new THREE.Mesh(lashGeometry(s, false), P.lash); ll.position.set(s * EYE.x, EYE.y, EYE.z); j.head.add(ll);
      lu.castShadow = ll.castShadow = false;
    }
    // crowns just behind the lips: the upper edges sit above the line between the lips, the lower ones below it
    for (const [geo, mat, lower] of [[teeth(false), P.teeth, false], [gums(false), P.gum, false], [teeth(true), P.teeth, true], [gums(true), P.gum, true]]) {
      const m = new THREE.Mesh(geo, mat);
      if (lower) { m.position.set(-JAW_PIVOT[0], 0.0396 - JAW_PIVOT[1], 0.0005 - JAW_PIVOT[2]); j.jaw.add(m); }
      else { m.position.set(0, 0.049, 0.0); j.head.add(m); }   // incisal edges just below the lip line: they show as soon as the lips part
    }
    const tongue = sph(0.016, new THREE.MeshStandardMaterial({ color: 0x8a3a3a, roughness: 0.6 }), [0, 0.035 - JAW_PIVOT[1], 0.062 - JAW_PIVOT[2]], [1.1, 0.42, 1.5]);
    j.jaw.add(tongue);
  }

  const armor = {};
  // ----- outfits (armour pieces ride on the bones) -----
  const { chest, spine } = j;
  if (outfit === 'vest') {
    const g = torsoShell(0.02, 0.5, (y) => 0.022 + 0.01 * Math.max(0, (0.1 - y) / 0.1), { ridge: 0.006 });
    g.translate(0, -0.2, 0);
    const v = new THREE.Mesh(g, M.steel); chest.add(v); armor.plate = v;
    const lo = torsoShell(-0.14, 0.2, 0.026); spine.add(new THREE.Mesh(lo, M.steel));
    spine.add(rim(-0.14, 0.026, 0.006, M.leather));
    for (let i = 0; i < 4; i++) {
      const y = 0.0 + i * 0.1;
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.016, 0.01), M.leather);
      st.position.set(0.018, y - 0.2 + 0.05, torsoR(y + 0.05) * TORSO_SZ + 0.022);
      if (y + 0.05 <= 0.2) { st.position.y = y + 0.05; spine.add(st); } else chest.add(st);
      const bk = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0035, 6, 16), M.rivet);
      bk.position.copy(st.position); bk.position.x = -0.025; bk.position.z += 0.006; (st.parent).add(bk);
    }
    const split = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.62, 0.006), M.mouth);
    split.position.set(0, 0.12, 0.128); spine.add(split);
    for (const s of [1, -1]) for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.055, 4), M.leather);
      const a = i / 5;
      c.position.set(s * (0.08 + a * 0.13), 0.3 - a * 0.04, 0.02 - a * 0.03);
      c.rotation.set(-0.3, 0, -s * (0.2 + a * 0.9)); chest.add(c);
    }
    const vr = rim(0.5, 0.022, 0.008, M.leather); vr.position.y = 0.3; chest.add(vr);
  }
  if (outfit === 'chainmail') {
    const g = torsoShell(-0.26, 0.54, (y) => 0.028 + Math.max(0, (0.0 - y)) * 0.12, {});
    const cm = new THREE.Mesh(g, M.chainmail); spine.add(cm); armor.plate = cm;
    for (const s of [1, -1]) {
      const k = s > 0 ? 'l' : 'r';
      const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.094, 0.24, 40, 1, true), M.chainmail);
      sl.position.set(s * 0.006, -0.08, 0); j[k + 'Sh'].add(sl);
      j[k + 'Sh'].add(sph(0.085, M.chainmail, [s * 0.008, -0.0, 0], [1, 0.9, 1]));
    }
  }
  if (outfit === 'plate' || knight) {
    const g = torsoShell(-0.02, 0.52, (y) => 0.034 + 0.015 * Math.sin(Math.max(0, Math.min(1, (y - 0.02) / 0.45)) * Math.PI), { ridge: 0.022 });
    g.translate(0, -0.2, 0);
    const bp = new THREE.Mesh(g, M.steel); chest.add(bp); armor.plate = bp;
    const r1 = rim(0.52, 0.036, 0.01, M.steel); r1.position.y = 0.32; chest.add(r1);
    for (let i = 0; i < 3; i++) {
      const y0 = 0.08 - i * 0.075;
      const f = new THREE.Mesh(torsoShell(y0 - 0.085, y0 + 0.02, 0.05 + i * 0.008, { rows: 6 }), M.steel);
      spine.add(f);
      spine.add(rim(y0 - 0.085, 0.05 + i * 0.008, 0.005, M.steelDark));
    }
    const gor = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.12, 0.075, 40, 1, true), M.steel);
    gor.material = M.steel.clone(); gor.material.side = THREE.DoubleSide;
    gor.position.y = 0.355; gor.scale.z = 0.88; chest.add(gor);
    for (const s of [1, -1]) {
      const k = s > 0 ? 'l' : 'r';
      for (let i = 0; i < 4; i++) {
        const pg = new THREE.SphereGeometry(0.098 + i * 0.005, 40, 10, 0, Math.PI * 2, i * 0.34, 0.5);
        const p = new THREE.Mesh(pg, i % 2 ? M.steelDark : M.steel);
        p.material = p.material.clone(); p.material.side = THREE.DoubleSide;
        p.position.set(s * 0.012, 0.0, 0); p.scale.set(1.08, 0.95, 1.05); p.rotation.z = -s * 0.42;
        j[k + 'Sh'].add(p);
      }
      const rb = new THREE.Mesh(new THREE.CylinderGeometry(0.063, 0.058, 0.16, 32), M.steel); rb.position.y = -0.17; j[k + 'Sh'].add(rb);
      const vb = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.043, 0.165, 32, 1, true), M.steel); vb.material = M.steel.clone(); vb.material.side = THREE.DoubleSide; vb.position.y = -0.143; j[k + 'El'].add(vb);   // flared clear of the elbow
      // a small cop over the point of the elbow, standing just off the sleeve (it never cuts into it)
      const cp = new THREE.Mesh(new THREE.SphereGeometry(0.036, 32, 10, 0, Math.PI * 2, 0, 1.0), M.steel);
      cp.rotation.x = -Math.PI / 2; cp.position.set(0, -0.004, -0.031); j[k + 'El'].add(cp);
    }
    if (knight) for (const s of [1, -1]) {
      const k = s > 0 ? 'l' : 'r';
      const kc = new THREE.Mesh(new THREE.SphereGeometry(0.072, 24, 12, 0, Math.PI * 2, 0, 1.3), M.steelDark);
      kc.rotation.x = Math.PI / 2 - 0.4; kc.position.z = 0.025; j[k + 'Kn'].add(kc);
      const gr = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.05, 0.3, 32), M.steelBright); gr.position.y = -0.19; j[k + 'Kn'].add(gr);
    }
  }
  if (outfit === 'archer') {
    const g = torsoShell(-0.3, 0.43, (y) => 0.025 + Math.max(0, -y) * 0.15);   // top edge tucked under the cowl
    g.translate(0, 0, 0);
    const tunic = new THREE.Mesh(g, M.clothGrey); spine.add(tunic);
    spine.add(rim(0.0, 0.03, 0.02, M.leather));
    for (const s of [1, -1]) { const k = s > 0 ? 'l' : 'r'; const b = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.036, 0.15, 24), M.leather); b.position.y = -0.165; j[k + 'El'].add(b); }
  }
  shadowAll(root);

  const MAIN = ['pelvis', 'spine', 'chest', 'neck', 'head', 'lSh', 'lEl', 'lWr', 'rSh', 'rEl', 'rWr', 'lHip', 'lKn', 'lAn', 'rHip', 'rKn', 'rAn'];
  const hand = { l: handFrames(1), r: handFrames(-1) };
  const state = { mouth: 0, blink: 0, squint: 0, auto: 0 };
  function applyFace() {
    const v = state.mouth;
    j.jaw.rotation.set(v * 0.3, 0, 0);
    for (const [k, s] of SIDES) {
      j['lid' + k].rotation.set(Math.min(BLINK_CLOSED, Math.max(state.blink, state.auto) * BLINK_CLOSED + state.squint * 0.25 + v * 0.1), 0, 0);
      j['brow' + k].position.set(s * 0.036, 0.131 - v * 0.0035 - state.squint * 0.002, 0.088);
      j['brow' + k].rotation.set(0, 0, -s * (v * 0.2 + state.squint * 0.12));
    }
  }
  const human = {
    root, j, armor, skeleton, meshes,
    // pose: { joint: [x,y,z], drop, lFist, rFist (0 open .. 1 fist) }; joints not given reset to rest
    setPose(p = {}) {
      for (const k of MAIN) {
        const v = p[k] || [0, 0, 0];
        j[k].rotation.set(v[0], v[1], v[2], 'YXZ');
      }
      j.pelvis.position.y = 0.95 + (p.drop || 0);
      human.setHands(p.lFist ?? human.grips.l, p.rFist ?? human.grips.r);
    },
    // finger curl 0..1 per hand (1 = closed fist that can hold a handle along the hand's z axis)
    grips: { l: 0.15, r: 0.15 },
    setHands(l = 0.15, r = 0.15) {
      for (const [k, s] of SIDES) {
        const g = k === 'l' ? l : r;
        const C = fingerCurls(g);
        for (const fn of ['index', 'middle', 'ring', 'pinky', 'thumb']) {
          const ax = hand[k][fn].axis;
          for (let i = 0; i < 3; i++) j[k + fn + i].quaternion.setFromAxisAngle(new THREE.Vector3(...ax), C[fn][i]);
        }
      }
    },
    setMouth(v) { state.mouth = v; applyFace(); },
    setBlink(v) { state.blink = v; applyFace(); },
    setSquint(v) { state.squint = v; applyFace(); },
    // eyes look at a world point (clamped to what eyes can do)
    lookAt(target) {
      for (const [k] of SIDES) {
        const e = j['eye' + k];
        e.rotation.set(0, 0, 0);
        e.updateMatrixWorld(true);
        const p = e.worldToLocal(target.clone());
        const yaw = Math.max(-0.6, Math.min(0.6, Math.atan2(p.x, p.z)));
        const pitch = Math.max(-0.4, Math.min(0.35, Math.atan2(p.y, Math.hypot(p.x, p.z))));
        e.rotation.set(-pitch, yaw, 0, 'YXZ');
      }
    },
    // small signs of life driven only by t: blinks and breathing
    live(t, seed = 0, { breathe = true } = {}) {
      const period = 3.1 + (seed % 3) * 0.7;
      const ph = ((t + seed * 1.37) % period + period) % period;
      const b = ph < 0.16 ? Math.sin((ph / 0.16) * Math.PI) : 0;
      state.auto = b;
      applyFace();
      if (!breathe) return;
      const br = Math.sin((t + seed) * 1.9) * 0.012;
      j.chest.rotation.x += br; j.neck.rotation.x -= br * 0.6;
    },
    // where a held handle's axis passes through the closed hand (wrist space)
    grip(side) { return GRIP[side].clone(); },
  };
  human.setPose({});
  applyFace();
  return human;
}
// centre of the closed fist (wrist space): handles go through here along z
export const GRIP = { l: new THREE.Vector3(-0.021, -0.078, 0.0), r: new THREE.Vector3(0.021, -0.078, 0.0) };

// blend two pose objects
export function lerpPose(a, b, t) {
  const o = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (k === 'drop') { o.drop = (a.drop || 0) + ((b.drop || 0) - (a.drop || 0)) * t; continue; }
    const va = a[k] || [0, 0, 0], vb = b[k] || [0, 0, 0];
    o[k] = [0, 1, 2].map(i => va[i] + (vb[i] - va[i]) * t);
  }
  return o;
}

// standalone armor pieces for the stands in the last shot
export function standArmor(kind) {
  const M = materials();
  const g = new THREE.Group();
  let target;
  if (kind === 'plate') {
    const bp = new THREE.Mesh(torsoShell(-0.02, 0.52, (y) => 0.034 + 0.015 * Math.sin(Math.max(0, Math.min(1, (y - 0.02) / 0.45)) * Math.PI), { ridge: 0.022 }), M.steel);
    bp.material = M.steel.clone(); bp.material.side = THREE.DoubleSide;
    g.add(bp); target = bp;
    const r1 = rim(0.52, 0.036, 0.01, M.steel); g.add(r1);
    const r0 = rim(-0.02, 0.034, 0.012, M.steelDark); g.add(r0);
    for (let i = 0; i < 2; i++) {
      const y0 = -0.02 - i * 0.07;
      const f = new THREE.Mesh(torsoShell(y0 - 0.08, y0 + 0.01, 0.05 + i * 0.008, { rows: 6 }), M.steel);
      f.material = M.steel.clone(); f.material.side = THREE.DoubleSide; g.add(f);
      g.add(rim(y0 - 0.08, 0.05 + i * 0.008, 0.006, M.leather));
    }
    for (const s of [1, -1]) {
      const sh = new THREE.Group(); sh.position.set(s * 0.215, 0.46, 0); g.add(sh);
      for (let i = 0; i < 4; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.1 + i * 0.005, 40, 10, 0, Math.PI * 2, i * 0.34, 0.5), i % 2 ? M.steelDark : M.steel);
        p.material = p.material.clone(); p.material.side = THREE.DoubleSide;
        p.position.set(s * 0.012, 0, 0); p.scale.set(1.08, 0.95, 1.05); p.rotation.z = -s * 0.42; sh.add(p);
      }
    }
    // rivets
    for (let i = 0; i < 10; i++) {
      const a = (i / 9 - 0.5) * 2.0;
      const r = sph(0.007, M.steelDark, [Math.sin(a) * torsoR(0.5) * TORSO_SX * 1.12, 0.5, Math.cos(a) * torsoR(0.5) * TORSO_SZ * 1.25]);
      g.add(r);
    }
  } else {
    const cm = new THREE.Mesh(torsoShell(-0.26, 0.54, (y) => 0.028 + Math.max(0, (0.0 - y)) * 0.12), M.chainmail);
    cm.material = M.chainmail.clone(); cm.material.side = THREE.DoubleSide;
    g.add(cm); target = cm;
    for (const s of [1, -1]) {
      const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.24, 40, 1, true), cm.material);
      sl.position.set(s * 0.25, 0.36, 0); sl.rotation.z = s * 0.35; g.add(sl);
      g.add(sph(0.085, cm.material, [s * 0.215, 0.46, 0], [1, 0.9, 1]));
    }
  }
  shadowAll(g);
  return { group: g, target };
}
