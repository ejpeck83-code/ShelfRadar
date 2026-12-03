// Contact: does every piece that stands on the stage touch the floor at its own depth? The sight-line
// audit asks whether you can see under a piece from the camera; this asks the plainer question, in the
// world, for every piece standing on a platform deck (its set's floor plane) or on the stage floor
// (src/theatre/floor.js): the bottom of its artwork (read from its picture's alpha, so a card's clear
// margin doesn't hide a float) against the floor's height under it at its own depth.
//   float: the artwork's bottom is above the floor (you see floor behind it under its feet)
//   sink:  it's below (the floor cuts its base off)
//   node tools/theatre_contact.mjs [--float 2] [--sink 8] [--all]
// Exits 1 if any piece floats more than --float units or sinks more than --sink (art usually carries a
// little snow at its base, so a small sink is allowed). --all lists every piece checked.
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const FLOAT = +opt('float', 2), SINK = +opt('sink', 8), ALL = args.includes('--all');

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto('file://' + join(root, 'dist/theatre.html') + '?pr=1&still=1&ride=long&hud=0', { waitUntil: 'domcontentloaded', timeout: 300000 });
await page.waitForFunction(() => window.NPT && window.NPT.ready, null, { timeout: 300000 });
const rows = await page.evaluate(() => {
  const N = window.NPT, st = N.stage, ride = N.ride, F = ride.floor, T = N.THREE;
  N.scene.updateMatrixWorld(true);
  // the lowest opaque row of a picture, as a fraction of its height from the bottom
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
  const pad = new Map();
  const bottomPad = (img) => {
    if (pad.has(img)) return pad.get(img);
    const w = Math.min(256, img.width), h = Math.min(512, img.height);
    cv.width = w; cv.height = h; g.clearRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
    const a = g.getImageData(0, 0, w, h).data;
    let low = h - 1;
    find: for (; low >= 0; low--) { let n = 0; for (let x = 0; x < w; x++) if (a[(low * w + x) * 4 + 3] > 128 && ++n >= 2) break find; }
    const f = (h - 1 - low) / h; pad.set(img, f); return f;
  };
  // the floor's height (world) at world x and depth z, or null where there's no floor (a gap, out of range)
  const floorAt = (x, z) => {
    const zs = F.zs; if (z < zs[0] || z > zs[zs.length - 1]) return null;
    const r = ride.rAt(x);
    if (F.gaps.some(([a, b, zk = -Infinity]) => r > a && r < b && z > zk)) return null;
    let j = 0; while (j < zs.length - 2 && z > zs[j + 1]) j++;
    const t = (z - zs[j]) / (zs[j + 1] - zs[j]);
    return F.base[j] + t * (F.base[j + 1] - F.base[j]) + (F.fy[j] + t * (F.fy[j + 1] - F.fy[j])) * st.pathY(x);
  };
  const G = (z) => 540 + (363 * 910) / (800 - z);
  const out = [], v = new T.Vector3();
  // a part with its own feet on the ground line (the sleigh's runners, its team) is checked itself, and
  // the piece it belongs to (the sleigh's body, up on the runners) isn't
  const part = (L) => L.parent && !L.shadow && !L.add && !L.car && L.z >= -470 && L.z <= -128 && Math.abs(L.rect[3] - G(L.z)) <= 12;
  const carried = new Set([...st.nodes.values()].filter((n) => n.L.rect && part(n.L)).map((n) => n.L.parent));
  for (const n of st.nodes.values()) {
    const L = n.L;
    if (!L.rect || L.car || L.row || L.shadow || L.add || L.lift || L.on || !L.set || /_platform/.test(L.name) || carried.has(L.name)) continue;   // (the platform's front faces hang down from the deck)
    if (L.parent && !part(L)) continue;
    const s = st.sets.get(L.set), deck = s && s.decks.find((d) => L.z <= d.zf && L.z >= d.zb);
    const onGround = L.z >= -470 && L.z <= -128 && Math.abs(L.rect[3] - G(L.z)) <= (L.parent ? 12 : 45);
    if (!L.stand && !deck && !onGround) continue;
    const mesh = n.card.children[0], img = mesh.material.uniforms ? mesh.material.uniforms.map.value.image : mesh.material.map.image;
    if (!img) continue;
    mesh.geometry.computeBoundingBox();
    const bb = mesh.geometry.boundingBox, h = bb.max.y - bb.min.y;
    v.set(0, bb.min.y + bottomPad(img) * h, 0).applyMatrix4(mesh.matrixWorld);
    const by = v.y, bx = v.x;
    let fy, on;
    if (deck) { fy = s.group.position.y + st.deckY(L.set); on = 'deck'; }
    else { fy = floorAt(bx, L.z); on = 'floor'; }
    if (fy == null) continue;
    out.push({ name: L.name, set: L.set, z: L.z, on, stand: !!L.stand, gap: +(by - fy).toFixed(1), fx: Math.round((L.rect[0] + L.rect[2]) / 2) });
  }
  return out;
});
rows.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
const bad = rows.filter((r) => r.gap > FLOAT || r.gap < -SINK);
for (const r of ALL ? rows : bad) console.log(`${r.gap > FLOAT ? 'FLOAT' : r.gap < -SINK ? 'SINK ' : 'ok   '} ${String(r.gap).padStart(6)}  ${r.set.padEnd(16)} ${r.name.padEnd(26)} z ${r.z} on ${r.on}${r.stand ? ' (stand)' : ''}  frame x ${r.fx}`);
console.log(`${rows.length} pieces checked, ${bad.length} off the floor (float > ${FLOAT}, sink > ${SINK})`);
console.log(errors.length ? 'PAGE ERRORS:\n' + errors.slice(0, 5).join('\n') : 'no page errors');
await browser.close();
process.exit(bad.length ? 1 : 0);
