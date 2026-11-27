// Jump along the whole line in one page, render a few frames at each stop, report errors and load
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.stack || e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('file://' + join(root, 'dist/index.html') + '?still=1&pr=1&hud=0&dof=0', { waitUntil: 'domcontentloaded', timeout: 300000 });
await page.waitForFunction(() => window.NP && window.NP.frames >= 2, null, { timeout: 300000 });
const stops = process.argv[2] ? process.argv[2].split(',').map(Number) : Array.from({ length: 27 }, (_, i) => 60 + i * 190);
for (const r of stops) {
  const t0 = Date.now();
  await page.evaluate((r) => window.NP.jump(r), r);
  const f0 = await page.evaluate(() => window.NP.frames);
  await page.waitForFunction((f) => window.NP.frames >= f + 2, f0, { timeout: 300000 });
  const info = await page.evaluate(() => window.NP.info());
  console.log(`r=${r} ${((Date.now() - t0) / 1000).toFixed(1)}s chunks=${info.chunks} tris=${(info.tris / 1000).toFixed(0)}k calls=${info.calls} practicals=${info.lights} geos=${info.geos}`);
}
if (errors.length) console.log('ERRORS:\n' + [...new Set(errors)].slice(0, 10).join('\n'));
else console.log('no page errors');
await browser.close();
