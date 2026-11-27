// Interaction check for the theatre at phone size: the title and the ticket show at the town's station;
// a tap punches the ticket, which starts the show and boards the train (the bell, then the whistle, then
// it leaves); a tap on the stage once it runs is answered; the ride button switches bedtime / the long
// way; C changes the camera; W whistles; no page errors.
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
page.on('pageerror', (e) => errors.push(String(e.stack || e)));
await page.goto('file://' + join(root, 'dist/theatre.html') + '?pr=1', { waitUntil: 'domcontentloaded', timeout: 300000 });
await page.waitForFunction(() => window.NPT && window.NPT.ready && window.NPT.ticket.state === 'up', null, { timeout: 300000 });
await page.waitForTimeout(1000);
const titleShown = await page.evaluate(() => !document.getElementById('title').classList.contains('gone'));
await page.screenshot({ path: join(root, 'shots/theatre/phone_title.png'), timeout: 300000 });
await page.tap('#ticket', { timeout: 300000 });
await page.waitForFunction(() => window.NPT.ride.state === 'wait', null, { timeout: 300000 });
const titleGone = await page.evaluate(() => document.getElementById('title').classList.contains('gone'));
const afterBoard = await page.evaluate(() => window.NPT.ride.state);
await page.waitForFunction(() => window.NPT.ride.state === 'run', null, { timeout: 300000 });
const running = await page.evaluate(() => window.NPT.ride.state);
await page.touchscreen.tap(195, 500);
const tapped = await page.evaluate(() => window.NPT.pokes.active.size + window.NPT.pokes.sparks.filter((s) => s.alive).length > 0);
// the grown-up card: a tap on the rivet doesn't open it (a toddler's), a press and hold does
await page.tap('#grownup', { timeout: 300000 });
const menuAfterTap = await page.evaluate(() => document.getElementById('menu').hidden);
const g = await page.locator('#grownup').boundingBox();
await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down(); await page.waitForTimeout(1500); await page.mouse.up();
const menuAfterHold = await page.evaluate(() => document.getElementById('menu').hidden);
const pressed = (sel) => page.evaluate((s) => document.querySelector(s).getAttribute('aria-pressed'), sel);
const ride0 = [await page.evaluate(() => window.NPT.ride.mode), await pressed('[data-ride="bedtime"]')];
await page.click('[data-ride="long"]', { timeout: 300000 });
const ride1 = [await page.evaluate(() => window.NPT.ride.mode), await pressed('[data-ride="long"]'), await page.evaluate(() => localStorage.getItem('npe.ride'))];
await page.click('[data-ride="bedtime"]', { timeout: 300000 });
await page.click('#m-close', { timeout: 300000 });
await page.keyboard.press('KeyC', { timeout: 300000 });
const cam = await pressed('[data-view="close"]');
await page.keyboard.press('KeyW', { timeout: 300000 });
const f0 = await page.evaluate(() => window.NPT.frames);
await page.waitForFunction((f) => window.NPT.frames >= f + 3, f0, { timeout: 300000 });
await page.screenshot({ path: join(root, 'shots/theatre/phone_close.png'), timeout: 300000 });
console.log(JSON.stringify({ titleShown, titleGone, afterBoard, running, tapped, menuAfterTap, menuAfterHold, ride0, ride1, cam, errors }));
await browser.close();
