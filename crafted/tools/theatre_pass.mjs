// Visual pass: ride the show and capture the stage every --step seconds into contact sheets
// (shots/pass/sheet_N.png, 12 frames each, labelled with time and route cm).
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const RIDE = opt('ride', 'long'), STEP = +opt('step', 6), W = +opt('w', 1280), H = +opt('h', 720);
const out = join(root, 'shots/pass'); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.goto('file://' + join(root, 'dist/theatre.html') + `?pr=1&still=1&hud=0&ride=${RIDE}`, { waitUntil: 'domcontentloaded', timeout: 300000 });
await page.waitForFunction(() => window.NPT && window.NPT.ready, null, { timeout: 300000 });
await page.evaluate(() => { window.NPT.ticket.hide(); window.NPT.ride.board(); });
let t = 0, n = 0;
for (let g = 0; g < 200; g++) {
  const r = await page.evaluate((s) => { const N = window.NPT; for (let i = 0; i < Math.round(s * 30); i++) N.tick(1 / 30); N.draw();
    return { png: N.renderer.domElement.toDataURL('image/jpeg', 0.7), st: N.ride.state, r: Math.round(N.ride.sim.r), sp: N.ride.spiralT || 0 }; }, STEP);
  t += STEP;
  writeFileSync(join(out, `f${String(n).padStart(3, '0')}_${t}_${r.st}_${r.r}.jpg`), Buffer.from(r.png.split(',')[1], 'base64')); n++;
  if (r.st === 'fade' || r.st === 'goodnight' && t > 260) break;
}
console.log('frames', n);
await browser.close();
