// Pictures of the theatre in headless Chromium: node tools/theatre_shots.mjs name=query ... [--w 1280 --h 720 --out dir]
//   e.g. arrive='t=5'  stopped='state=stopped&t=3'  close='state=stopped&view=close'
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const out = resolve(opt('out', join(root, 'shots/theatre')));
const W = +opt('w', 1280), H = +opt('h', 720);
const specs = args.filter((a, i) => a.includes('=') && !args[i - 1]?.startsWith('--')).map((a) => { const k = a.indexOf('='); return [a.slice(0, k), a.slice(k + 1)]; });
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
for (const [name, q] of specs) {
  const t0 = Date.now();
  await page.goto('file://' + join(root, 'dist/theatre.html') + '?still=1&pr=1&hud=0&' + q + (q.includes('ride=') ? '' : '&ride=long'), { waitUntil: 'domcontentloaded', timeout: 300000 });
  await page.waitForFunction(() => window.NPT && window.NPT.ready, null, { timeout: 300000 });
  await page.screenshot({ path: join(out, name + '.png'), timeout: 300000 });
  console.log(name, ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
if (errors.length) console.log('PAGE ERRORS:\n' + [...new Set(errors)].slice(0, 20).join('\n'));
await browser.close();
