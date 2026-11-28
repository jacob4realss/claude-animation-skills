// Physics check on baked data: gravity, no energy gain, no ground penetration, comes to rest.
import fs from 'node:fs';
const G = 9.81;
let fail = 0;
const ok = (c, msg) => { console.log((c ? '  ok   ' : '  FAIL ') + msg); if (!c) fail++; };
function rot(q, v) {
  const [x, y, z, w] = q, [vx, vy, vz] = v;
  const ix = w * vx + y * vz - z * vy, iy = w * vy + z * vx - x * vz, iz = w * vz + x * vy - y * vx, iw = -x * vx - y * vy - z * vz;
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}
for (const f of fs.readdirSync('../src/baked').filter(f => f.endsWith('.json'))) {
  const d = JSON.parse(fs.readFileSync('../src/baked/' + f));
  const { frames: F, rec, phone: P } = d;
  console.log(d.name);
  const lowest = F.map(fr => { let m = 1e9; for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { const c = rot(fr.slice(3), [sx * P.hx, sy * P.hy, sz * P.hz]); m = Math.min(m, fr[1] + c[1]); } return m; });
  const c0 = d.contacts[0];
  // 1) free flight: vertical acceleration never exceeds gravity (drag can only reduce it)
  const n0 = Math.floor(c0 / rec) - 2; let amin = 0;
  for (let i = 1; i < n0; i++) { const a = (F[i + 1][1] - 2 * F[i][1] + F[i - 1][1]) / rec / rec; amin = Math.min(amin, a); }
  ok(amin >= -G - 0.3, `free flight accel >= -g (worst ${amin.toFixed(2)} m/s^2)`);
  // 2) no penetration
  const minLow = Math.min(...lowest);
  ok(minLow > -0.003, `lowest corner never below ground (min ${(minLow * 1000).toFixed(1)} mm)`);
  // 3) bounces lose energy: each apex after contact is lower than the drop and than the one before
  const apex = []; for (let i = n0 + 3; i < F.length - 1; i++) if (F[i][1] > F[i - 1][1] && F[i][1] >= F[i + 1][1] && F[i][1] > P.hz + 0.004) apex.push(F[i][1]);
  ok(apex.every((a, i) => a < d.y0 && (i === 0 || a <= apex[i - 1] + 0.002)), `bounce apexes fall: ${apex.slice(0, 4).map(a => a.toFixed(3)).join(', ') || 'none'}`);
  // 4) energy: speed after first impact < speed before
  const iC = Math.round(c0 / rec);
  ok(d.speeds[iC + 4] < d.speeds[iC - 1], `impact ${d.speeds[iC - 1]} m/s -> rebound ${d.speeds[iC + 4]} m/s`);
  // 5) at rest at the end
  ok(d.speeds.at(-1) < 0.03, `at rest at the end (${d.speeds.at(-1)} m/s)`);
}
process.exit(fail ? 1 : 0);
