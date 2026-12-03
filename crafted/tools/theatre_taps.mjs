// The ticket and the taps, at phone size: the ticket comes up at the town; a tap on it punches a star
// out (pictures just after the punch) and the travellers board; then, at points along the line, a tap
// on a piece's middle must find that piece and make it answer (its kind is reported), with pictures
// of a few in mid-answer. No page errors. node tools/theatre_taps.mjs [--w 390 --h 844]
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const W = +opt('w', 390), H = +opt('h', 844), tag = W > H ? 'wide' : 'phone';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true });
page.on('pageerror', (e) => errors.push(String(e.stack || e)));
await page.goto('file://' + join(root, 'dist/theatre.html') + '?pr=1', { waitUntil: 'domcontentloaded', timeout: 300000 });
await page.waitForFunction(() => window.NPT && window.NPT.ready && window.NPT.ticket.state === 'up', null, { timeout: 300000 });
await page.waitForTimeout(1200);
const out = { mode: await page.evaluate(() => window.NPT.ride.mode) };
const shot = (n) => page.screenshot({ path: join(root, `shots/theatre/${tag}_${n}.png`), timeout: 300000 });
await shot('ticket');
const b = await page.locator('#ticket canvas').boundingBox();
await page.mouse.click(b.x + b.width * 0.7, b.y + b.height * 0.4);
// the punched ticket, as drawn (the page's screenshot is too slow to catch it before it flies)
const png = await page.evaluate(() => document.querySelector('#ticket canvas').toDataURL('image/png'));
(await import('node:fs')).writeFileSync(join(root, `shots/theatre/${tag}_punched_ticket.png`), Buffer.from(png.split(',')[1], 'base64'));
await page.waitForFunction(() => window.NPT.ride.state === 'wait', null, { timeout: 300000 });
out.afterPunch = await page.evaluate(() => [window.NPT.ride.state, window.NPT.ticket.state, document.getElementById('title').classList.contains('gone')]);
// the taps: [route cm (or 'boarding' / 'arrived'), piece name, expected kind, picture?]
const T = [
  ['boarding', 'p_child_blue_d_body', 'child', 'grandma'], ['boarding', 'D08q_clock', 'clock'], ['boarding', 'D10f_postbox', 'solid'],
  [430, 'F25_rabbit', 'rabbit', 'rabbit'], [430, 'F25_deer', 'deer'], [650, 'F26_fox', 'fox'], [1490, 'F27_owl', 'owl', 'owl'],
  [3270, 'K41_snowman', 'snowman'], [3500, 'K41_seal', 'seal'], [3890, 'T53_igloo', 'building'],
  [4870, 'N61_workshop', 'building', 'workshop'], ['arrived', 'p_conductor_body', 'conductor'], ['arrived', 'p_child_red_body', 'child', 'child'],
  ['arrived', 'L08q_gift_red', 'gift', 'gift'], ['arrived', 'loco_body', 'train', 'train'],
  ['cocoa:5.4', 'c_pot', 'pot'], ['cocoa:12.3', 'c_sit_green_mug', 'mug', 'mug'], ['cocoa:12.3', 'c_sit_mustard_body', 'child'],
  ['cocoa:3.0', 'c_sit_red_cup', 'mug', 'cup'], ['cocoa:7.3', 'c_conductor', 'penguin'], ['fly:4.2', 'SKY', 'sleigh', 'flyby'],
  ['arrived', 'p_child_red_mug', 'mug'], ['fin', 'N65_sleigh', 'sleigh', 'sleigh'], ['fin', 'N65_caribou_0', 'team'],
  ['fin:12', 'N66_santa_stand', 'santa', 'santa'], ['fin:7.5', 'N67_toy_bear', 'toy'], ['fin:18', 'N66_sack_closed', 'sleigh'], ['fin:18', 'N66_santa_sit', 'santa'],
];
out.taps = [];
const still = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
still.on('pageerror', (e) => errors.push(String(e.stack || e)));
await still.goto('file://' + join(root, 'dist/theatre.html') + '?pr=1&still=1&ride=long&hud=0', { waitUntil: 'domcontentloaded', timeout: 300000 });
await still.waitForFunction(() => window.NPT && window.NPT.ready, null, { timeout: 300000 });
for (const [where, name, want, pic] of T) {
  const r = await still.evaluate(async ([where, name0]) => {
    let name = name0;
    const N = window.NPT, ride = N.ride;
    if (where === 'boarding') ride.jump(0, 'wait'); else if (where === 'arrived' || String(where).startsWith('fin')) ride.jump(0, 'arrived');
    else if (String(where).startsWith('cocoa:')) N.cocoaAt(Number(where.slice(6)));
    else if (String(where).startsWith('fly:')) N.flyAt(Number(where.slice(4)));
    else ride.jump(where);
    const ticks = where === 'arrived' ? 200 : where === 'fin' ? 420 : String(where).startsWith('fin:') ? Math.round(Number(where.slice(4)) * 30) : 4;
    for (let i = 0; i < ticks; i++) N.tick(1 / 30);   // (fin: the camera drawn back to the tree; fin:<s>: that long after arriving)
    N.draw();
    if (name === 'SKY') name = N.ride.skies[N.ride.skyPick].L.name;   // (whichever elf is flying this ride)
    const n = N.stage.nodes.get(name) || null;
    let mesh = n ? n.card.children[0] : null;
    if (!mesh) N.stage.root.traverse((m) => { if (!mesh && m.isMesh && m.userData.L && m.userData.L.name === name) mesh = m; });
    if (!mesh) return { err: 'no piece' };
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
    const c = box.getCenter(new mesh.position.constructor());
    if (/^N68_/.test(name)) { c.x = box.min.x + (box.max.x - box.min.x) * 0.24; c.y = box.min.y + (box.max.y - box.min.y) * 0.32; }   // (the flying card: the sleigh, not the gap before the team)
    if (/^c_\w+_body$|^N66_santa_sit$|^p_(lady|gentleman|grandma)_body$|^D08q_clock$/.test(name)) c.y = box.max.y - (box.max.y - box.min.y) * 0.2;   // (seated: the face, clear of the mug or the sleigh's side; the clock post: its face, above the engine)
    c.project(N.camera);
    const x = (c.x + 1) / 2 * innerWidth, y = (1 - c.y) / 2 * innerHeight;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return { err: 'off screen', x, y };
    const marsh0 = N.ride.cocoa ? N.ride.cocoa.marsh.filter((m) => m.alive).length : 0;
    const kind = N.tap(x, y);
    const marsh = N.ride.cocoa ? N.ride.cocoa.marsh.filter((m) => m.alive).length - marsh0 : 0;
    for (let i = 0; i < 6; i++) N.tick(1 / 30);   // a fifth of a second into its answer
    N.draw();
    return { kind: kind === 'mug' && marsh < 1 ? 'mug (no marshmallow)' : kind, x: Math.round(x), y: Math.round(y) };
  }, [where, name]);
  if (pic && r.kind) await still.screenshot({ path: join(root, `shots/theatre/${tag}_tap_${pic}.png`), timeout: 300000 });
  out.taps.push([name, want, r.kind || r.err, r.kind === want ? 'ok' : 'MISS']);
}
console.log(JSON.stringify(out, null, 0));
console.log(errors.length ? 'PAGE ERRORS:\n' + [...new Set(errors)].slice(0, 8).join('\n') : 'no page errors');
await browser.close();
