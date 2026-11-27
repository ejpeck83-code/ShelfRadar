// Soak test: run the whole ride twice through its restart in headless Chromium (advancing the ride
// without drawing, drawing every few seconds), checking every step: no page errors, nothing NaN
// (camera, cars), the story's events in order, the state machine's loop; reporting draw calls and
// GPU textures along the way. node tools/theatre_soak.mjs [--w 1280 --h 720 --loops 2]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const W = +opt('w', 1280), H = +opt('h', 720), LOOPS = +opt('loops', 2), RIDE = opt('ride', 'long');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.stack || e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('file://' + join(root, 'dist/theatre.html') + '?still=1&pr=1&hud=0&ride=' + RIDE, { waitUntil: 'domcontentloaded', timeout: 300000 });
await page.waitForFunction(() => window.NPT && window.NPT.ready, null, { timeout: 300000 });
const res = await page.evaluate(async (LOOPS) => {
  const { ride, camera } = window.NPT, out = { events: [], draws: [], bad: [], states: [], taps: {} };
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const orig = ride.onEvent.bind(ride);
  let T = 0;
  ride.onEvent = (n) => { out.events.push([+T.toFixed(1), n, +ride.sim.r.toFixed(0)]); orig(n); };
  ride.sim.events = (n) => ride.onEvent(n);
  ride.board();
  let loops = 0, last = '', nextDraw = 0;
  const dt = 1 / 20;
  while (loops < LOOPS && T < 1200) {
    window.NPT.tick(dt); T += dt;
    const s = ride.state;
    if (s !== last) { out.states.push([+T.toFixed(1), s]); if ((last === 'fade' || last === 'goodnight') && s === 'title') { loops++; ride.board(); } last = s; }
    if (s === 'goodnight' && ride.sim.t > 15) window.NPT.rideAgain();   // (the bedtime ride ends: someone asks for another)
    const nums = [...camera.position.toArray(), ride.loco.group.position.x, ride.loco.group.position.y, ride.coach.group.position.y, ride.loco.group.rotation.z];
    if (nums.some((v) => !Number.isFinite(v))) { out.bad.push([T, s, nums]); if (out.bad.length > 5) break; }
    if (Math.floor(T / 1.5) !== Math.floor((T - dt) / 1.5)) {     // a toddler tapping all over the screen
      const k = window.NPT.tap(rnd() * innerWidth, rnd() * innerHeight) || 'none';
      out.taps[k] = (out.taps[k] || 0) + 1;
    }
    if (T >= nextDraw) { nextDraw += 8; const d = window.NPT.draw(); out.draws.push([+T.toFixed(0), s, +ride.sim.r.toFixed(0), d.calls, d.tex]); await new Promise((r) => setTimeout(r, 0)); }
  }
  out.T = T; out.loops = loops;
  return out;
}, LOOPS);
console.log('ride time', res.T.toFixed(0) + 's', 'loops', res.loops, 'NaN', res.bad.length ? JSON.stringify(res.bad.slice(0, 3)) : 'none');
console.log('states', res.states.map((s) => s.join(' ')).join(' | '));
console.log('events', res.events.map((e) => e[1] + '@' + e[0]).join(' '));
const maxc = Math.max(...res.draws.map((d) => d[3])), maxt = Math.max(...res.draws.map((d) => d[4]));
console.log('draw calls max', maxc, 'textures max', maxt);
console.log('taps', JSON.stringify(res.taps));
const fades = res.states.filter((s) => s[1] === 'fade' || s[1] === 'goodnight').map((s) => s[0]), runs = res.states.filter((s) => s[1] === 'wait').map((s) => s[0]);
console.log('ride lengths (boarding to curtain)', runs.map((r, i) => fades[i] != null ? (fades[i] - r).toFixed(0) + 's' : '?').join(' '));
console.log(res.draws.filter((d, i) => i % 3 === 0).map((d) => `${d[0]}s ${d[1]} r${d[2]}: ${d[3]} calls ${d[4]} tex`).join('\n'));
console.log(errors.length ? 'PAGE ERRORS:\n' + [...new Set(errors)].slice(0, 10).join('\n') : 'no page errors');
await browser.close();
