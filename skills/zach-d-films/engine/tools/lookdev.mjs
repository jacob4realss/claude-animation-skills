// node tools/lookdev.mjs out_dir   -> PNG close-ups of the people (face, body, hands)
import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.bin': 'application/octet-stream' };
const server = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
const GL = process.env.GL === 'swiftshader' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu'];
const browser = await chromium.launch({ args: [...GL, '--ignore-gpu-blocklist'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
page.on('pageerror', e => console.log('[pageerror]', e.message));
page.on('console', m => { if (m.type() === 'error') console.log('[page]', m.text()); });
await page.goto(`http://localhost:${server.address().port}/tools/lookdev.html`);
await page.waitForFunction(() => window.ok, null, { timeout: 120000 });
page.setDefaultTimeout(0);
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const V = JSON.parse(process.argv[3] || 'null') || {
  face: { cam: [0, 1.72, 0.55], look3: [0, 1.7, 0], fov: 30 },
  face34: { cam: [0.38, 1.73, 0.42], look3: [0, 1.7, 0.02], fov: 30 },
  side: { cam: [0.6, 1.71, 0.0], look3: [0, 1.7, 0.0], fov: 30 },
  body: { cam: [0.3, 1.1, 3.6], look3: [0, 0.95, 0], fov: 34, hideArmor: true },
  hands: { cam: [0.55, 0.85, 0.35], look3: [0.33, 0.82, 0.02], fov: 30, hideArmor: true, pose: { lSh: [0.05, 0, 0.16], rSh: [0.05, 0, -0.16], lEl: [-0.25, 0, 0], rEl: [-0.25, 0, 0], lFist: 1 } },
  scream: { cam: [0.15, 1.72, 0.5], look3: [0, 1.7, 0], fov: 30, mouth: 0.9 },
};
for (const k in V) {
  await page.evaluate(v => v.headOnly ? window.headView(v) : window.view(v), V[k]);
  fs.writeFileSync(path.join(out, k + '.png'), await page.screenshot({ type: 'png' }));
  console.log('view', k);
}
await browser.close(); server.close();
