import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = '/tmp/claude-0/-home-user-ShelfRadar/c4bff1b6-944b-501c-95e1-f007a74a5b6f/scratchpad/crafted';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
await page.goto('file://' + root + '/dist/index.html?still=1&pr=1&hud=0&dof=0&state=arrived');
await page.waitForFunction(() => window.NP && window.NP.frames >= 2, null, { timeout: 300000 });
const res = await page.evaluate(() => {
  const out = {}; const sc = window.NP.world.scene;
  sc.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material, k = m.name || m.type;
    if (!/star|tape|flake/.test(k)) return;
    const e = out[k] || (out[k] = { n: 0, alphaTest: m.alphaTest, transparent: m.transparent, map: m.map ? [m.map.image.width, m.map.image.height] : null, y: [] });
    e.n++; if (e.y.length < 4) { const p = o.getWorldPosition(new o.position.constructor()); e.y.push([Math.round(p.x), Math.round(p.y), Math.round(p.z)]); }
  });
  return out;
});
console.log(JSON.stringify(res, null, 1));
await browser.close();
