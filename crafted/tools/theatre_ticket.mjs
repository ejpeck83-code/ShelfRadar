// The ticket check: the conductor's punch. With ?name=, each tap punches the next letter of the name
// (a flurry of holes); the tapping stops and he finishes the word; then a ding, it flies, they board.
// With no name, the shapes. The name field on the title sets it and is remembered. Saves the punched
// ticket (shots/theatre/ticket_<name>.png) and a picture of the title with the field.
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const T = { timeout: 300000 };
const out = {};
async function run(query, tag, typed) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.goto('file://' + join(root, 'dist/theatre.html') + '?pr=1' + query, { waitUntil: 'domcontentloaded', ...T });
  await page.waitForFunction(() => window.NPT && window.NPT.ready && window.NPT.ticket.state === 'up', null, T);
  await page.waitForTimeout(800);
  if (typed != null) { await page.fill('#whose', typed, T); }
  const field = await page.evaluate(() => [document.getElementById('whose').value, window.NPT.ticket.word().join(''), localStorage.getItem('npe.name')]);
  if (tag === 'Nolan') await page.screenshot({ path: join(root, 'shots/theatre/phone_title_name.png'), ...T });
  console.error(tag, 'up', field);
  await page.tap('#ticket', T);                                                  // one tap: one letter
  await page.waitForFunction(() => window.NPT.ticket.done >= 1, null, T);
  const two = await page.evaluate(() => [window.NPT.ticket.done, window.NPT.ticket.state]);
  console.error(tag, 'first', two);
  await page.waitForFunction(() => window.NPT.ticket.state !== 'up', null, T);    // (he finishes it)
  const png = await page.evaluate(() => window.NPT.ticket.cv.toDataURL('image/png'));
  writeFileSync(join(root, `shots/theatre/ticket_${tag}.png`), Buffer.from(png.split(',')[1], 'base64'));
  console.error(tag, 'punched');
  await page.waitForFunction(() => window.NPT.ride.state === 'wait', null, T);
  out[tag] = { field, two, all: await page.evaluate(() => [window.NPT.ticket.done, window.NPT.ticket.word().length]), boarded: await page.evaluate(() => window.NPT.ride.state), errors };
  await page.close();
}
await run('&name=Nolan', 'Nolan');
await run('', 'shapes');
await run('', 'typed', 'Ava');
console.log(JSON.stringify(out));
await browser.close();
