// Bakes rigid-body motion with Rapier so every render samples the same physics.
//   node bake.mjs            -> ../src/baked/*.json
// Contact (bounces, tumbling, sliding) is simulated by Rapier. Air drag is added here every step
// (quadratic, orientation-dependent area). The bush is a drag volume plus springy twigs, not a mesh.
import RAPIER from '@dimforge/rapier3d-compat';
import fs from 'node:fs';

await RAPIER.init();
const RHO = 1.2, G = 9.81;
const DT = 1 / 1200, REC = 1 / 240;           // physics step, recording step
const out = new URL('../src/baked/', import.meta.url);
fs.mkdirSync(out, { recursive: true });

function rotate(q, v) { // rotate vector v by quaternion q
  const { x, y, z, w } = q, [vx, vy, vz] = v;
  const ix = w * vx + y * vz - z * vy, iy = w * vy + z * vx - x * vz, iz = w * vz + x * vy - y * vx, iw = -x * vx - y * vy - z * vz;
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}

// ---- phone: 71.6 x 147.6 x 7.8 mm, 171 g (a typical 6.1" phone) ----
const PHONE = { hx: 0.0358, hy: 0.0039, hz: 0.0738, mass: 0.171, cd: 1.1 };
// projected area for velocity direction d (body frame normals: x, y, z faces)
function phoneArea(q, d) {
  const nx = rotate(q, [1, 0, 0]), ny = rotate(q, [0, 1, 0]), nz = rotate(q, [0, 0, 1]);
  const dot = (a) => Math.abs(a[0] * d[0] + a[1] * d[1] + a[2] * d[2]);
  const Ax = 4 * PHONE.hy * PHONE.hz, Ay = 4 * PHONE.hx * PHONE.hz, Az = 4 * PHONE.hx * PHONE.hy;
  return dot(nx) * Ax + dot(ny) * Ay + dot(nz) * Az;
}

function run({ name, y0, v0, w0, q0, surface, seconds, bush = null }) {
  const world = new RAPIER.World({ x: 0, y: -G, z: 0 });
  world.timestep = DT;
  // ground
  const gb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(RAPIER.ColliderDesc.cuboid(20, 0.5, 20).setTranslation(0, -0.5, 0)
    .setRestitution(surface.restitution).setFriction(surface.friction), gb);
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(0, y0, 0).setRotation(q0).setLinvel(...v0).setAngvel({ x: w0[0], y: w0[1], z: w0[2] }).setCcdEnabled(true));
  world.createCollider(RAPIER.ColliderDesc.cuboid(PHONE.hx, PHONE.hy, PHONE.hz).setMass(PHONE.mass)
    .setRestitution(surface.restitution).setFriction(surface.friction), body);
  const frames = [], speeds = [], contacts = [];
  let t = 0, nextRec = 0, wasLow = false;
  const steps = Math.round(seconds / DT);
  for (let i = 0; i <= steps; i++) {
    if (t >= nextRec - 1e-9) {
      const P = body.translation(), Q = body.rotation(), Vv = body.linvel();
      frames.push([P.x, P.y, P.z, Q.x, Q.y, Q.z, Q.w].map(x => +x.toFixed(6)));
      speeds.push(+Math.hypot(Vv.x, Vv.y, Vv.z).toFixed(3));
      nextRec += REC;
    }
    const v = body.linvel(), q = body.rotation(), p = body.translation();
    const sp = Math.hypot(v.x, v.y, v.z);
    body.resetForces(true); body.resetTorques(true);
    if (sp > 1e-4) {
      const d = [v.x / sp, v.y / sp, v.z / sp];
      let k = 0.5 * RHO * PHONE.cd * phoneArea(q, d) * sp;  // F = -k v
      // a small aerodynamic torque toward flat-falling (plates settle broadside), so it tumbles realistically
      const ny = rotate(q, [0, 1, 0]);
      const tq = 0.0000035 * sp * sp;
      body.addTorque({ x: (ny[2] * d[1] - ny[1] * d[2]) * -tq, y: 0, z: (ny[1] * d[0] - ny[0] * d[1]) * -tq }, true);
      if (bush) { // inside the bush: twigs add heavy drag, scaled by depth
        const r = Math.hypot(p.x - bush.c[0], (p.y - bush.c[1]) / bush.sy, p.z - bush.c[2]);
        if (r < bush.r) k += bush.k * (1 - r / bush.r) + bush.lin;
      }
      body.addForce({ x: -k * v.x, y: -k * v.y, z: -k * v.z }, true);
    }
    world.step();
    t += DT;
    const lowNow = body.translation().y < PHONE.hz + 0.002;
    if (lowNow && !wasLow) contacts.push(+t.toFixed(4));
    wasLow = lowNow;
  }
  const data = { name, rec: REC, y0, phone: PHONE, surface, frames, speeds, contacts };
  fs.writeFileSync(new URL(name + '.json', out), JSON.stringify(data));
  return data;
}

const tilt = (a, b) => { // quaternion from two small tilts
  const cx = Math.cos(a / 2), sx = Math.sin(a / 2), cz = Math.cos(b / 2), sz = Math.sin(b / 2);
  return { x: sx * cz, y: -sx * sz, z: cx * sz, w: cx * cz };
};
// 1) concrete: the phone arrives tumbling at its flat-ish terminal speed (~13 m/s, ~30 mph)
const a = run({ name: 'phone_concrete', y0: 3.0, v0: [0.6, -13.0, 0.3], w0: [9, 2, -5], q0: tilt(0.7, 0.4),
  surface: { restitution: 0.32, friction: 0.55 }, seconds: 3.0 });
// 2) bush: same arrival, lands in a 1.2 m wide, 0.9 m tall shrub over soil
const b = run({ name: 'phone_bush', y0: 3.0, v0: [0.6, -13.0, 0.3], w0: [9, 2, -5], q0: tilt(0.7, 0.4),
  surface: { restitution: 0.1, friction: 0.9 }, seconds: 3.0,
  bush: { c: [0, 0.45, 0], r: 0.62, sy: 0.75, k: 4.5, lin: 0.6 } });
for (const d of [a, b]) {
  const impact = d.contacts.length ? d.speeds[Math.round(d.contacts[0] / d.rec) - 1] : null;
  console.log(d.name, 'frames', d.frames.length, 'first contact', d.contacts[0], 's at', impact, 'm/s');
}
// 3) pocket drop: slips out at ~0.95 m, starts nearly still, lands on concrete
const c = run({ name: 'phone_pocket', y0: 0.95, v0: [0.15, -0.3, 0.25], w0: [2.5, 0.4, 1.6], q0: tilt(1.2, 0.3),
  surface: { restitution: 0.32, friction: 0.55 }, seconds: 2.5 });
console.log(c.name, 'impact', c.speeds[Math.round(c.contacts[0] / c.rec) - 1], 'm/s');
