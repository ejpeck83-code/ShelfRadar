import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = '/tmp/claude-0/-home-user-ShelfRadar/c4bff1b6-944b-501c-95e1-f007a74a5b6f/scratchpad/crafted';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
await page.goto('file://' + root + '/dist/index.html?still=1&pr=1&hud=0&dof=0&r=' + (process.argv[2] || 60));
await page.waitForFunction(() => window.NP && window.NP.frames >= 2, null, { timeout: 300000 });
const res = await page.evaluate(() => {
  const by = {}; let total = 0;
  const scene = window.NP.world.scene;
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry, n = (g.index ? g.index.count : g.getAttribute('position').count) / 3 * (o.isInstancedMesh ? o.count : 1);
    const k = (o.material.name || o.material.type) + (o.isInstancedMesh ? ' [inst]' : '');
    by[k] = (by[k] || 0) + n; total += n;
  });
  return { total, top: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 14) };
});
console.log('scene triangles', (res.total / 1e6).toFixed(2), 'M');
for (const [k, n] of res.top) console.log(String((n / 1000).toFixed(0)).padStart(6) + 'k  ' + k);
await browser.close();
