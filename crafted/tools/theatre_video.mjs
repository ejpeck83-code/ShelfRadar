// A short film of the ride: node tools/theatre_video.mjs [--w 960 --h 540 --fps 20 --out shots/theatre/ride.mp4]
// Steps the ride frame by frame in headless Chromium and cuts between its beats: the town (the
// travellers board, the bell, the whistle, away), the forest and the trestle over the creek, the corkscrew,
// the tunnel, the summit and the plunge down the trestle into the gorge, the climb, over the top and down the
// drop, the ice cracking under the frozen lake, the aurora flown in over the tundra, the caribou
// crossing, the North Pole town and Santa's workshop, the arrival and the celebration at the giant tree.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const W = +opt('w', 960), H = +opt('h', 540), FPS = +opt('fps', 20), SPEED = +opt('speed', 1);
const out = resolve(opt('out', join(root, 'shots/theatre/ride.mp4')));
// [where (route cm, or 'town'), seconds, act at the start ('board')]
const BEATS = [
  ['town', 2.5, ''], [null, 10, 'board'],
  [330, 6, ''], [800, 7, ''],                       // the forest: the sign and the glade; the trestle over the creek
  [1168, 10, ''],                                   // the corkscrew
  [2250, 6, ''], [2338, 6, ''], [2700, 4, ''], [2729, 8, ''],   // into the tunnel and out, the summit, over the edge down the trestle
  [3060, 8, ''], [3470, 5, ''],                     // the ice cracking, the bear and seals
  [3640, 7, ''],                                    // the aurora flies in
  [4212, 14, ''],                                   // the caribou crossing
  [4705, 6, ''], [4930, 31, ''],                    // the North Pole town; the arrival and the celebration
];
const tmp = join(dirname(out), 'frames_' + W + 'x' + H);
rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto('file://' + join(root, 'dist/theatre.html') + '?still=1&pr=1&hud=0&ride=long', { waitUntil: 'domcontentloaded', timeout: 300000 });
await page.waitForFunction(() => window.NPT && window.NPT.ready, null, { timeout: 300000 });
let i = 0;
for (const [where, secs, act] of BEATS) {
  if (where === 'town') await page.evaluate(() => window.NPT.ride.jump(0, 'title'));
  else if (where != null) await page.evaluate((r) => window.NPT.ride.jump(r), where);
  const n = Math.round(secs * FPS);
  for (let f = 0; f < n; f++, i++) {
    await page.evaluate(([dt, a]) => window.NPT.step(dt, a), [SPEED / FPS, f === 0 ? act : '']);
    await page.screenshot({ path: join(tmp, String(i).padStart(5, '0') + '.png'), timeout: 300000 });
  }
  console.log('beat', where ?? '(on)', secs + 's', await page.evaluate(() => window.NPT.ride.state + ' r=' + window.NPT.ride.sim.r.toFixed(0)));
}
await browser.close();
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(tmp, '%05d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', '-movflags', '+faststart', out]);
rmSync(tmp, { recursive: true, force: true });
console.log('film', out, i, 'frames', errors.length ? 'PAGE ERRORS: ' + [...new Set(errors)].join(' | ') : '');
