// Bundle compose.js with the layers inlined, render the frame views with headless Chromium.
//   node render.mjs   (writes out/frame_<view>.png)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const crafted = join(here, '..', '..');                     // crafted/ (this is crafted/theatre/pipeline)
const req = createRequire(join(crafted, 'package.json'));
const { build } = req('esbuild');
const { chromium } = createRequire(import.meta.url)('playwright');

const res = await build({ entryPoints: [join(here, 'compose.js')], bundle: true, format: 'iife', write: false, minify: true, nodePaths: [join(crafted, 'node_modules')] });
const layout = JSON.parse(readFileSync(join(here, 'layers/layout.json'), 'utf8'));
const images = {};
for (const f of readdirSync(join(here, 'layers')).filter((f) => f.endsWith('.png'))) images[f] = 'data:image/png;base64,' + readFileSync(join(here, 'layers', f)).toString('base64');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#000}</style></head><body>
<script>window.LAYOUT=${JSON.stringify(layout)};window.IMAGES=${JSON.stringify(images)};</script>
<script>${res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
writeFileSync(join(here, 'out/compose.html'), html);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
for (const v of (process.argv[2] || 'hero,left,right').split(',')) {
  await page.goto('file://' + join(here, 'out/compose.html') + '?cam=' + v, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await page.waitForFunction(() => window.DONE, null, { timeout: 300000 });
  await page.screenshot({ path: join(here, 'out', 'frame_' + v + '.png'), timeout: 300000 });
  console.log('frame', v);
}
if (errors.length) console.log('ERRORS', errors);
await browser.close();
