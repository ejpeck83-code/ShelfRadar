// The first load, over a slow line: the page is served over http with the late art held back until the
// test lets it go; the ticket must come up on the early art alone, a punch must board the travellers, the
// train must wait at the platform (all aboard) while the rest of the art is still out, then leave once it
// is in; nothing missing or erroring. node tools/theatre_load.mjs
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let release = null;
const held = new Promise((r) => { release = r; });
const server = createServer((req, res) => {
  const f = join(root, 'dist', decodeURIComponent(req.url.split('?')[0]));
  const send = () => { try { res.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript' }[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f)); } catch (e) { res.writeHead(404); res.end(); } };
  if (f.endsWith('theatre_art_late.js')) held.then(send); else send();
}).listen(0);
const port = server.address().port;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const t0 = Date.now(), at = () => +((Date.now() - t0) / 1000).toFixed(1);
await page.goto(`http://127.0.0.1:${port}/theatre.html?pr=1`, { waitUntil: 'domcontentloaded', timeout: 300000 });
await page.waitForFunction(() => window.NPT && window.NPT.ticket && window.NPT.ticket.state === 'up', null, { timeout: 300000 });
const out = { ticketUp: at(), pendingThen: await page.evaluate(() => window.NPT.stage.pending.size) };
const b = await page.locator('#ticket canvas').boundingBox({ timeout: 300000 });
await page.mouse.click(b.x + b.width * 0.6, b.y + b.height * 0.5);
await page.waitForFunction(() => window.NPT.ride.state === 'wait', null, { timeout: 300000 });
await page.waitForFunction(() => window.NPT.ride.sim.t >= 4.89, null, { timeout: 600000 });   // the bell, the whistle: all aboard
const f0 = await page.evaluate(() => window.NPT.frames);
await page.waitForFunction((f) => window.NPT.frames > f + 20, f0, { timeout: 600000 });            // ... and a while longer
out.heldAtPlatform = await page.evaluate(() => [window.NPT.ride.state, +window.NPT.ride.sim.t.toFixed(2), window.NPT.stage.pending.size]);
release();
await page.waitForFunction(() => window.NPT.ride.state === 'run', null, { timeout: 600000 });
out.pendingAtDeparture = await page.evaluate(() => window.NPT.stage.pending.size);
out.errors = errors;
console.log(JSON.stringify(out));
await browser.close(); server.close();
