// Interaction check: the title shows, Space boards (title -> wait), C cycles the camera, no errors.
// Also takes a phone-size picture with the HUD.
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
page.on('pageerror', (e) => errors.push(String(e.stack || e)));
await page.goto('file://' + join(root, 'dist/index.html') + '?pr=1', { waitUntil: 'domcontentloaded', timeout: 300000 });
await page.waitForFunction(() => window.NP && window.NP.frames >= 3, null, { timeout: 300000 });
await page.screenshot({ path: join(root, 'shots/phone-title.png'), timeout: 300000 });
const before = await page.evaluate(() => window.NP.sim.state);
await page.click('#btn-board', { timeout: 300000 });
await page.waitForFunction(() => window.NP.sim.state === 'wait', null, { timeout: 300000 });
await page.keyboard.press('KeyC', { timeout: 300000 });
const view = await page.evaluate(() => window.NP.director.view);
const f0 = await page.evaluate(() => window.NP.frames);
await page.waitForFunction((f) => window.NP.frames >= f + 3, f0, { timeout: 120000 });
await page.screenshot({ path: join(root, 'shots/phone-cab.png'), timeout: 300000 });
const titleGone = await page.evaluate(() => document.getElementById('title').classList.contains('gone'));
console.log({ before, after: await page.evaluate(() => window.NP.sim.state), view, titleGone, errors });
await browser.close();
