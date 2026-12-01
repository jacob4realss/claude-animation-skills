// Ep. 2 bakes: egg + watermelon breaking on concrete (pre-fractured pieces, Rapier contact),
// the phone's long tumbling fall, and a pocket-height drop.   node bake2.mjs
import RAPIER from '@dimforge/rapier3d-compat';
import fs from 'node:fs';
import { EGG, MELON, eggPieces, melonPieces } from '../src/frag.js';

await RAPIER.init();
const RHO = 1.2, G = 9.81, DT = 1 / 1200, REC = 1 / 240;
const out = new URL('../src/baked/', import.meta.url);
const save = (name, d) => fs.writeFileSync(new URL(name + '.json', out), JSON.stringify(d));
const r6 = x => +x.toFixed(6);
const vt = (o, A) => Math.sqrt(2 * o.mass * G / (RHO * o.cd * A));

// ---------- breakable: whole body until first contact, then its pieces take over ----------
function breakable({ name, def, pieces, v0, w0, y0, burst, restitution = 0.15, friction = 0.7, seconds = 2.5 }) {
  const world = new RAPIER.World({ x: 0, y: -G, z: 0 }); world.timestep = DT;
  const gb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(RAPIER.ColliderDesc.cuboid(30, 0.5, 30).setTranslation(0, -0.5, 0).setRestitution(restitution).setFriction(friction), gb);
  const pts = pieces.flatMap(p => p.outer.map(q => [q[0] + p.c[0], q[1] + p.c[1], q[2] + p.c[2]]));
  const whole = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, y0, 0).setLinvel(...v0).setAngvel({ x: w0[0], y: w0[1], z: w0[2] }).setCcdEnabled(true));
  world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(pts.flat())).setMass(def.mass).setRestitution(restitution).setFriction(friction), whole);
  let bodies = null, tBreak = null, impactV = null;
  const frames = []; let t = 0, next = 0;
  const steps = Math.round(seconds / DT);
  const q2 = (q, v) => { // rotate v by quaternion q
    const { x, y, z, w } = q, [vx, vy, vz] = v;
    const ix = w * vx + y * vz - z * vy, iy = w * vy + z * vx - x * vz, iz = w * vz + x * vy - y * vx, iw = -x * vx - y * vy - z * vz;
    return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
  };
  for (let i = 0; i <= steps; i++) {
    if (t >= next - 1e-9) {
      if (!bodies) { const P = whole.translation(), Q = whole.rotation(); frames.push([[P.x, P.y, P.z, Q.x, Q.y, Q.z, Q.w].map(r6)]); }
      else frames.push(bodies.map(b => { const P = b.translation(), Q = b.rotation(); return [P.x, P.y, P.z, Q.x, Q.y, Q.z, Q.w].map(r6); }));
      next += REC;
    }
    world.step(); t += DT;
    if (!bodies) {
      // break on the first touch of the ground (lowest hull point)
      const P = whole.translation(), Q = whole.rotation();
      let low = 1e9; for (const p of pts) { const w = q2(Q, p); low = Math.min(low, P.y + w[1]); }
      const V = whole.linvel(), W = whole.angvel();
      if (low + V.y * DT * 2 < 0.003) {   // contact within the next steps: break now, before the solver bounces it
        impactV = Math.hypot(V.x, V.y, V.z); tBreak = +t.toFixed(5);
        bodies = pieces.map((pc, k) => {
          const off = q2(Q, pc.c);
          const vel = [V.x + (W.y * off[2] - W.z * off[1]), V.y + (W.z * off[0] - W.x * off[2]), V.z + (W.x * off[1] - W.y * off[0])];
          // fracture release: pieces fly outward, mostly sideways, scaled by impact speed
          const out = [off[0], Math.max(0, off[1]) * 0.4, off[2]], ol = Math.hypot(...out) || 1;
          const kick = burst * impactV * (0.6 + 0.4 * ((k * 7919) % 13) / 13);
          const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
            .setTranslation(P.x + off[0], P.y + off[1] + 0.002, P.z + off[2]).setRotation(Q)
            .setLinvel(vel[0] * 0.35 + out[0] / ol * kick, Math.abs(vel[1]) * 0.12 + kick * 0.35, vel[2] * 0.35 + out[2] / ol * kick)
            .setAngvel({ x: W.x + (k % 3 - 1) * 8, y: W.y + (k % 5 - 2) * 5, z: W.z + (k % 2 ? 6 : -6) })
            .setCcdEnabled(true).setLinearDamping(0.05).setAngularDamping(0.4));
          const hull = pc.outer.concat(pc.inner).flat();
          const cd = RAPIER.ColliderDesc.convexHull(new Float32Array(hull));
          world.createCollider(cd.setDensity(def.mass / (4.19 * def.radii[0] * def.radii[1] * def.radii[2]) * (def === EGG ? 6 : 1))
            .setRestitution(restitution).setFriction(friction), b);
          return b;
        });
        world.removeRigidBody(whole);
      }
    }
  }
  save(name, { name, rec: REC, y0, tBreak, impactV: +impactV.toFixed(3), count: pieces.length, frames });
  console.log(name, 'break at', tBreak, 's,', impactV.toFixed(1), 'm/s,', pieces.length, 'pieces,', frames.length, 'frames');
}

const eggA = Math.PI * EGG.radii[0] * EGG.radii[1], melA = Math.PI * MELON.radii[0] * MELON.radii[2];
const eggVt = vt(EGG, eggA), melVt = vt(MELON, melA);
console.log('terminal: egg', eggVt.toFixed(1), 'm/s', (eggVt * 2.237).toFixed(0), 'mph | melon', melVt.toFixed(1), 'm/s', (melVt * 2.237).toFixed(0), 'mph');
breakable({ name: 'egg_break', def: EGG, pieces: eggPieces(), v0: [0.4, -eggVt, 0.2], w0: [6, 1, -3], y0: 0.9, burst: 0.06, restitution: 0.1 });
breakable({ name: 'melon_break', def: MELON, pieces: melonPieces(), v0: [0.3, -melVt, 0.1], w0: [2, 0.5, -1.5], y0: 1.8, burst: 0.06, restitution: 0.12, seconds: 6 });

// ---------- analytic drag falls (no contact): the egg-vs-melon race and the phone's long tumble ----------
function dragFall(m, A, cd, seconds) { // v(t) with quadratic drag, integrated
  let v = 0, y = 0; const sp = [], ys = [];
  for (let t = 0; t <= seconds + 1e-9; t += REC) { sp.push(+v.toFixed(3)); ys.push(+y.toFixed(3)); for (let k = 0; k < 5; k++) { const a = G - 0.5 * RHO * cd * A * v * v / m; v += a * REC / 5; y -= v * REC / 5; } }
  return { speeds: sp, y: ys };
}
save('race', { rec: REC, egg: dragFall(EGG.mass, eggA, EGG.cd, 8), melon: dragFall(MELON.mass, melA, MELON.cd, 8), eggVt, melVt });

// phone tumble: a free rigid body in Rapier (no ground) with orientation-dependent drag + a weak flat-seeking torque
{
  const PH = { hx: 0.0358, hy: 0.0039, hz: 0.0738, mass: 0.171, cd: 1.1 };
  const world = new RAPIER.World({ x: 0, y: -G, z: 0 }); world.timestep = DT;
  const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 0, 0).setLinvel(1.5, 0, 0.4).setAngvel({ x: 3, y: 1.2, z: -2 }));
  world.createCollider(RAPIER.ColliderDesc.cuboid(PH.hx, PH.hy, PH.hz).setMass(PH.mass), b);
  const rot = (q, v) => { const { x, y, z, w } = q, [vx, vy, vz] = v; const ix = w * vx + y * vz - z * vy, iy = w * vy + z * vx - x * vz, iz = w * vz + x * vy - y * vx, iw = -x * vx - y * vy - z * vz; return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]; };
  const frames = [], speeds = []; let t = 0, next = 0;
  for (let i = 0; i <= Math.round(14 / DT); i++) {
    const v = b.linvel(), q = b.rotation(), sp = Math.hypot(v.x, v.y, v.z);
    if (t >= next - 1e-9) { const P = b.translation(); frames.push([P.x, P.y, P.z, q.x, q.y, q.z, q.w].map(r6)); speeds.push(+sp.toFixed(3)); next += REC; }
    b.resetForces(true); b.resetTorques(true);
    if (sp > 1e-4) {
      const d = [v.x / sp, v.y / sp, v.z / sp];
      const nx = rot(q, [1, 0, 0]), ny = rot(q, [0, 1, 0]), nz = rot(q, [0, 0, 1]);
      const A = Math.abs(nx[0] * d[0] + nx[1] * d[1] + nx[2] * d[2]) * 4 * PH.hy * PH.hz + Math.abs(ny[0] * d[0] + ny[1] * d[1] + ny[2] * d[2]) * 4 * PH.hx * PH.hz + Math.abs(nz[0] * d[0] + nz[1] * d[1] + nz[2] * d[2]) * 4 * PH.hx * PH.hy;
      const k = 0.5 * RHO * PH.cd * A * sp;
      b.addForce({ x: -k * v.x, y: -k * v.y, z: -k * v.z }, true);
      // flutter: an unsteady pitching torque that keeps it tumbling instead of settling
      const tq = 0.0000035 * sp * sp, fl = Math.sin(t * 5.3) * 0.0000025 * sp * sp;
      b.addTorque({ x: (ny[2] * d[1] - ny[1] * d[2]) * -tq + fl, y: 0, z: (ny[1] * d[0] - ny[0] * d[1]) * -tq - fl * 0.6 }, true);
    }
    world.step(); t += DT;
  }
  save('phone_fall', { rec: REC, frames, speeds });
  const s = speeds.slice(Math.round(4 / REC));
  console.log('phone tumble: speed after 4 s ranges', (Math.min(...s) * 2.237).toFixed(0), '-', (Math.max(...s) * 2.237).toFixed(0), 'mph');
}
