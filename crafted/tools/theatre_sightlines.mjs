// Sight lines: as the camera moves, can you see under a piece? Each piece standing on the stage should
// have its bottom edge resting on something at about its own depth (its ground) or hidden behind
// something nearer (a drift, a groundrow, the platform's edge). This rides the whole show and, every
// --step seconds, draws every piece as a flat id (and again as its uv) with the real camera, then
// finds each place where a piece's own lowest edge (the bottom of its artwork in that column) sits
// over something much farther back (more than --dz) or the bare sky: a cut bottom showing.
//   node tools/theatre_sightlines.mjs [--ride bedtime|long] [--sizes 1280x720,390x844,1024x768,1600x686]
//     [--step 2] [--dz 30] [--shots 6]
// Writes shots/sightlines/<size>.json (every exposure by piece and time) and pictures of the worst
// moments with the exposed edges marked (<size>_<t>.png).
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const RIDE = opt('ride', 'long'), STEP = +opt('step', 2), DZ = +opt('dz', 30), SHOTS = +opt('shots', 6);
const SIZES = opt('sizes', '1280x720,390x844,1024x768,1600x686').split(',').map((s) => s.split('x').map(Number));
const out = join(root, 'shots/sightlines');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

// in the page: draw ids and uvs, scan for exposed bottoms
const AUDIT = ([DZ, scale]) => {
  const N = window.NPT, T = N.THREE, R = N.renderer, cam = N.camera, scene = N.scene;
  const EXEMPT = /^(loco|coach)_|sky|star|moon|ribbon|aurora|N68|steam|puff|smoke|spark|fire|cloud|icicle|lantern|bulb|garland|wreath|lamp_glow|flake|halo|glow|_arm|mug|cup|pot|bell|rein|trace|hand|hat/;
  const W = Math.round(innerWidth * scale), H = Math.round(innerHeight * scale);
  const rt = new T.WebGLRenderTarget(W, H);
  const pieces = [], saved = [];
  const shown = (m) => { for (let o = m; o; o = o.parent) if (!o.visible) return false; return !(m.material && m.material.visible === false); };
  const vert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const mk = (frag, map, extra, floor) => new T.ShaderMaterial({ uniforms: { map: { value: map }, ...extra }, vertexShader: vert, fragmentShader: frag, depthTest: true, depthWrite: !!floor, transparent: false });
  const FFLOOR = 'uniform vec3 id; uniform float uvp; varying float vZ; void main(){ gl_FragColor = uvp > 0.5 ? vec4((vZ + 500.0) / 500.0, 0.0, 0.0, 1.0) : vec4(id, 1.0); }';
  const VFLOOR = 'varying float vZ; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vZ = w.z; gl_Position = projectionMatrix * viewMatrix * w; }';
  const FID = 'uniform sampler2D map; uniform vec3 id; varying vec2 vUv; void main(){ if (texture2D(map, vUv).a < 0.5) discard; gl_FragColor = vec4(id, 1.0); }';
  const FUV = 'uniform sampler2D map; varying vec2 vUv; void main(){ if (texture2D(map, vUv).a < 0.5) discard; gl_FragColor = vec4(vUv, 0.0, 1.0); }';
  scene.traverse((m) => {
    if (!m.isMesh && !m.isInstancedMesh && !m.isPoints && !m.isSprite) return;
    saved.push([m, m.visible, m.material]);
    const L = m.userData && m.userData.L;
    const tex = m.material && (m.material.map || (m.material.uniforms && m.material.uniforms.map && m.material.uniforms.map.value));
    if (m.userData.floor) { pieces.push({ m, L: { name: 'FLOOR', z: 0, floor: true }, tex: null }); return; }
    if (!L || L.shadow || L.add || m.isInstancedMesh || !tex || !shown(m)) { m.visible = false; return; }
    pieces.push({ m, L, tex });
  });
  const draw = (which) => {
    pieces.forEach((p, i) => {
      const k = i + 1;
      if (p.L.floor) { p.m.material = new T.ShaderMaterial({ uniforms: { id: { value: new T.Vector3((k & 255) / 255, ((k >> 8) & 255) / 255, ((k >> 16) & 255) / 255) }, uvp: { value: which === 'id' ? 0 : 1 } }, vertexShader: VFLOOR, fragmentShader: FFLOOR, depthTest: true, depthWrite: true }); return; }
      p.m.material = which === 'id' ? mk(FID, p.tex, { id: { value: new T.Vector3((k & 255) / 255, ((k >> 8) & 255) / 255, ((k >> 16) & 255) / 255) } }) : mk(FUV, p.tex, {});
    });
    const bg = scene.background; scene.background = new T.Color(0, 0, 0);
    R.setRenderTarget(rt); R.setClearColor(0x000000, 1); R.clear(true, true, true); R.render(scene, cam); R.setRenderTarget(null);
    scene.background = bg;
    const px = new Uint8Array(W * H * 4); R.readRenderTargetPixels(rt, 0, 0, W, H, px);
    pieces.forEach((p) => p.material && p.material.dispose && p.material.dispose());
    return px;
  };
  const idp = draw('id'), uvp = draw('uv');
  for (const [m, v, mat] of saved) { if (m.material !== mat && m.material.dispose) m.material.dispose(); m.material = mat; m.visible = v; }
  rt.dispose();
  // the artwork's lowest solid texel, column by column (uv v from the bottom), per texture
  const low = new Map();
  const lowest = (tex) => {
    if (low.has(tex)) return low.get(tex);
    const img = tex.image, w = 64, h = 64;
    let col = null;
    try {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data; col = new Float32Array(w);
      for (let x = 0; x < w; x++) { let v = 1; for (let y = h - 1; y >= 0; y--) if (d[(y * w + x) * 4 + 3] > 127) { v = (h - 1 - y) / (h - 1); break; } col[x] = v; }
    } catch (e) { col = null; }
    low.set(tex, col); return col;
  };
  const idAt = (x, y) => { const o = (y * W + x) * 4; return idp[o] | (idp[o + 1] << 8) | (idp[o + 2] << 16); };
  const hits = new Map();
  for (let x = 0; x < W; x++) {
    for (let y = H - 1; y > 0; y--) {          // (gl rows: y = 0 is the bottom of the screen)
      const a = idAt(x, y), b = idAt(x, y - 1);  // a above, b just below it on screen
      if (!a || a === b) continue;
      const P = pieces[a - 1];
      if (P.L.floor) continue;
      const ob = ((y - 1) * W + x) * 4;
      if (b && pieces[b - 1].L.floor) {         // the floor just below: fine if it's at about this piece's depth (standing on it)
        const fz = (uvp[ob] / 255) * 500 - 500;
        if (fz > P.L.z - DZ * 2) continue;       // (else: floating above its ground)
      } else if (b) {                           // another piece below: fine if what shows is its body, not its own base
        const Q = pieces[b - 1], qc = Q.tex && lowest(Q.tex), qu = uvp[ob] / 255, qv = uvp[ob + 1] / 255;
        if (qc && qv > qc[Math.min(63, Math.round(qu * 63))] + 0.18) continue;
      }
      if (EXEMPT.test(P.L.name) || (P.L.pivot && !P.L.stand)) continue;
      const zb = b ? pieces[b - 1].L.z : -Infinity;
      if (zb > P.L.z - DZ) continue;            // resting on its own ground, or hidden by something nearer
      const o = (y * W + x) * 4, u = uvp[o] / 255, v = uvp[o + 1] / 255;
      const col = lowest(P.tex);
      if (col && v > col[Math.min(63, Math.round(u * 63))] + 0.06) continue;   // an underside part way up, not its bottom
      // what kind: over the bare backdrop, floating over the floor, or over another piece's own base
      const kind = !b ? 'backdrop' : pieces[b - 1].L.floor ? 'floating' : 'over a base';
      const key = P.L.name + ' (' + kind + ')';
      const hh = hits.get(key) || { n: 0, z: P.L.z, below: {}, pts: [] };
      hh.n++; const bn = b ? pieces[b - 1].L.name : 'SKY'; hh.below[bn] = (hh.below[bn] || 0) + 1;
      if (hh.pts.length < 400) hh.pts.push([Math.round(x / scale), Math.round((H - 1 - y) / scale)]);
      hits.set(key, hh);
    }
  }
  // square ends: a vertical run of a piece's edge, 24+ px tall, with something much farther beside it
  // (a row cut off where it stops, a flat's straight side): its artwork has no taper there
  for (let y = 0; y < H; y++) {
    for (let x = 1; x < W - 1; x++) {
      const a = idAt(x, y);
      if (!a) continue;
      for (const dx of [-1, 1]) {
        const b = idAt(x + dx, y);
        if (b === a) continue;
        const P = pieces[a - 1];
        if (P.L.floor || (b && pieces[b - 1].L.floor) || EXEMPT.test(P.L.name) || (P.L.pivot && !P.L.stand)) continue;
        const zb = b ? pieces[b - 1].L.z : -Infinity;
        if (zb > P.L.z - DZ) continue;
        // how tall is this straight run?
        let n = 0;
        for (let k = y; k < H && k < y + 40 && idAt(x, k) === a && idAt(x + dx, k) !== a; k++) n++;
        if (n < 24 * scale * 2) continue;
        const key = P.L.name + ' [end]';
        const hh = hits.get(key) || { n: 0, z: P.L.z, below: {}, pts: [] };
        hh.n += 1; const bn = b ? pieces[b - 1].L.name : 'SKY'; hh.below[bn] = (hh.below[bn] || 0) + 1;
        if (hh.pts.length < 400) hh.pts.push([Math.round(x / scale), Math.round((H - 1 - y) / scale)]);
        hits.set(key, hh);
      }
    }
  }
  return [...hits.entries()].map(([name, h]) => ({ name, n: Math.round(h.n / scale), z: h.z, below: Object.entries(h.below).sort((p, q) => q[1] - p[1]).slice(0, 3).map(([k]) => k), pts: h.pts })).sort((p, q) => q.n - p.n);
};

for (const [w, h] of SIZES) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  // the same ride every run (which elf flies, whether the penguin peeks...): a build compares with the last
  await page.addInitScript(() => { let s = 20241203; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647); });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('file://' + join(root, 'dist/theatre.html') + `?pr=1&still=1&hud=0&ride=${RIDE}`, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await page.waitForFunction(() => window.NPT && window.NPT.ready, null, { timeout: 300000 });
  await page.evaluate(() => { const N = window.NPT; N.ticket.hide(); N.ride.board(); });
  const frames = [];
  let t = 0, guard = 0;
  while (guard++ < 2000) {
    const st = await page.evaluate((s) => { const N = window.NPT; for (let i = 0; i < Math.round(s * 30); i++) N.tick(1 / 30); return [N.ride.state, Math.round(N.ride.sim.r)]; }, STEP);
    t += STEP;
    const found = await page.evaluate(AUDIT, [DZ, w > 900 ? 0.5 : 1]);
    const total = found.reduce((s, f) => s + f.n, 0);
    frames.push({ t, state: st[0], r: st[1], total, found: found.slice(0, 12) });
    if (st[0] === 'goodnight' && t > 30 && frames.filter((f) => f.state === 'goodnight').length > 6) break;
    if (st[0] === 'fade' || st[0] === 'title') break;
  }
  // pictures of the worst moments, exposed edges marked
  const worst = frames.slice().sort((a, b) => b.total - a.total).slice(0, SHOTS);
  for (const f of worst) {
    await page.evaluate(() => { const N = window.NPT; N.ticket.hide(); N.ride.sim.start(1); N.ride.board(); });
    // replay to that time (the ride is deterministic for a seed)
    const png = await page.evaluate((T) => { const N = window.NPT; for (let i = 0; i < Math.round(T * 30); i++) N.tick(1 / 30); N.draw(); return N.renderer.domElement.toDataURL('image/png'); }, f.t);
    const name = `${w}x${h}_${String(f.t).padStart(3, '0')}.png`;
    writeFileSync(join(out, name), Buffer.from(png.split(',')[1], 'base64'));
    writeFileSync(join(out, name.replace('.png', '.marks.json')), JSON.stringify(f.found.flatMap((x) => x.pts)));
    f.shot = name;
  }
  const byPiece = {};
  for (const f of frames) for (const x of f.found) { const b = byPiece[x.name] || (byPiece[x.name] = { n: 0, frames: 0, z: x.z, below: x.below, first: f.t }); b.n += x.n; b.frames++; }
  const summary = Object.entries(byPiece).sort((a, b) => b[1].n - a[1].n);
  writeFileSync(join(out, `${w}x${h}.json`), JSON.stringify({ ride: RIDE, step: STEP, dz: DZ, frames: frames.map((f) => ({ ...f, found: f.found.map(({ pts, ...r }) => r) })), byPiece: summary, errors }, null, 1));
  console.log(`${w}x${h}: ${frames.length} moments, ${frames.filter((f) => f.total > 0).length} with exposures; worst pieces:`);
  for (const [n, b] of summary.slice(0, 25)) console.log(`  ${n.padEnd(28)} z ${String(b.z).padStart(6)}  px ${String(b.n).padStart(6)}  in ${b.frames} moments, first t=${b.first}  over ${b.below.join(', ')}`);
  if (errors.length) console.log('  PAGE ERRORS', errors.slice(0, 3));
  await page.close();
}
await browser.close();
