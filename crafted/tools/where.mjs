// Print where things are at the start of the ride: node tools/where.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 160, height: 90 } });
await page.goto('file://' + join(root, 'dist/index.html') + '?still=1&pr=1&hud=0&dof=0&' + (process.argv[2] || ''));
await page.waitForFunction(() => window.NP && window.NP.frames >= 2, null, { timeout: 300000 });
const res = await page.evaluate(() => {
  const NP = window.NP, t = NP.train, v = (o) => { const p = o.getWorldPosition(o.position.clone()); return [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)]; };
  return { info: NP.info(), assets: NP.assets, r: NP.sim.r, loco: v(t.loco), yaw: +t.loco.rotation.y.toFixed(3), cars: t.cars.map((c) => v(c.obj)), cam: [NP.director.camera ? 1 : 0] };
});
console.log(JSON.stringify(res));
await browser.close();
