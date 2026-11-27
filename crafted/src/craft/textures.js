// Procedural craft textures, drawn once at load on canvases (no downloaded assets).
// Every surface texture tiles, and each one stands for a fixed patch of the real material
// (see TILE in materials.js), so a felt hill and a felt cap have fibres of the same size.
import * as THREE from 'three';
import { mulberry32, tfbm, clamp } from '../rng.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function toTexture(c, srgb, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// Fill a canvas pixel by pixel: fn(u, v, x, y) -> [r, g, b] (0..255)
function paintPixels(c, fn) {
  const ctx = c.getContext('2d'), w = c.width, h = c.height;
  const img = ctx.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = fn(x / w, y / h, x, y), i = (y * w + x) * 4;
      d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; d[i + 3] = p.length > 3 ? p[3] : 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return ctx;
}

// Short strokes (fibres, hairs, specks), wrapped at the edges so the texture still tiles
function fibers(ctx, n, rnd, o) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const { len = [3, 10], width = [0.5, 1.1], alpha = [0.05, 0.14], colors = ['#ffffff'], curl = 0.4, dir = null, spread = Math.PI } = o;
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h, L = len[0] + rnd() * (len[1] - len[0]);
    const a = dir === null ? rnd() * Math.PI * 2 : dir + (rnd() - 0.5) * spread;
    const x2 = x + Math.cos(a) * L, y2 = y + Math.sin(a) * L;
    const k = curl * (rnd() - 0.5) * L;
    const mx = (x + x2) / 2 - Math.sin(a) * k, my = (y + y2) / 2 + Math.cos(a) * k;
    ctx.strokeStyle = colors[(rnd() * colors.length) | 0];
    ctx.globalAlpha = alpha[0] + rnd() * (alpha[1] - alpha[0]);
    ctx.lineWidth = width[0] + rnd() * (width[1] - width[0]);
    const offs = [[0, 0]];
    if (x < L + 2) offs.push([w, 0]); if (x > w - L - 2) offs.push([-w, 0]);
    if (y < L + 2) offs.push([0, h]); if (y > h - L - 2) offs.push([0, -h]);
    for (const [ox, oy] of offs) {
      ctx.beginPath(); ctx.moveTo(x + ox, y + oy); ctx.quadraticCurveTo(mx + ox, my + oy, x2 + ox, y2 + oy); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function dots(ctx, n, rnd, { r = [0.5, 1.2], alpha = [0.1, 0.3], colors = ['#000'] }) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[(rnd() * colors.length) | 0];
    ctx.globalAlpha = alpha[0] + rnd() * (alpha[1] - alpha[0]);
    ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h, r[0] + rnd() * (r[1] - r[0]), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function luminance(ctx) {
  const w = ctx.canvas.width, h = ctx.canvas.height, d = ctx.getImageData(0, 0, w, h).data;
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
  return out;
}

// Tangent-space normal map from a height field (rows top to bottom, like the colour canvas)
function normalMap(hgt, w, h, strength) {
  const c = makeCanvas(w, h);
  paintPixels(c, (u, v, x, y) => {
    const l = hgt[y * w + ((x - 1 + w) % w)], r = hgt[y * w + ((x + 1) % w)];
    const up = hgt[((y - 1 + h) % h) * w + x], dn = hgt[((y + 1) % h) * w + x];
    let nx = -(r - l) * strength, ny = -(up - dn) * strength, nz = 1;
    const L = Math.hypot(nx, ny, nz);
    return [(nx / L * 0.5 + 0.5) * 255, (ny / L * 0.5 + 0.5) * 255, (nz / L * 0.5 + 0.5) * 255];
  });
  return toTexture(c, false);
}

// ---------- the materials' textures ----------
// Scale rule: features are sized to read from a metre away (the camera's usual distance), the way
// a model maker exaggerates for photographs: 8 mm flutes, chunky felt fibres, big paper creases.

const FLUTES = 20;                              // corrugation ridges across one kraft / paint tile

// Raw kraft board: the corrugation shows through the liner as soft ridges; mottling, fibres, scuffs
function kraft() {
  const rnd = mulberry32(11), S = 512, c = makeCanvas(S, S);
  const hgt = new Float32Array(S * S);
  const ctx = paintPixels(c, (u, v, x, y) => {
    const ridge = Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * FLUTES * v), 1.6);
    const m = tfbm(u, v, 5, 5, 4, 11), f = tfbm(u, v, 40, 6, 2, 12), stain = tfbm(u, v, 3, 3, 3, 13);
    let k = 0.9 + 0.24 * (m - 0.5) + 0.07 * (f - 0.5) - 0.14 * (1 - ridge);
    if (stain > 0.66) k *= 1 - (stain - 0.66) * 0.7;
    hgt[y * S + x] = ridge * 0.9 + f * 0.15;
    return [196 * k, 150 * k, 98 * k];
  });
  fibers(ctx, 3000, rnd, { len: [3, 14], colors: ['#e2c493', '#7a5a36', '#efdcb4'], alpha: [0.06, 0.16], dir: 0.05, spread: 0.7 });
  dots(ctx, 300, rnd, { r: [0.4, 1.2], alpha: [0.15, 0.35], colors: ['#5a4026', '#3e2c1a'] });
  const lum = luminance(ctx);
  for (let i = 0; i < S * S; i++) hgt[i] = hgt[i] + lum[i] * 0.25;
  return { map: toTexture(c, true), normal: normalMap(hgt, S, S, 1.6) };
}

// Poster paint brushed on board (grey: the material colour is the paint). The flutes still show
// through; strokes leave ridges and thin, streaky coverage.
function paint() {
  const rnd = mulberry32(21), S = 512, c = makeCanvas(S, S);
  const hgt = new Float32Array(S * S);
  const ctx = paintPixels(c, (u, v, x, y) => {
    const ridge = Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * FLUTES * v), 1.6);
    const s = tfbm(u, v, 2, 26, 4, 21), fine = tfbm(u, v, 30, 60, 2, 22), dry = tfbm(u, v, 6, 14, 3, 23);
    let k = 0.8 + 0.24 * s + 0.06 * (fine - 0.5) - 0.13 * (1 - ridge);
    if (dry > 0.68) k *= 1 - (dry - 0.68) * 0.9;
    hgt[y * S + x] = ridge * 0.7 + s * 0.6 + fine * 0.2;
    const g = clamp(k, 0, 1) * 255;
    return [g, g, g];
  });
  fibers(ctx, 900, rnd, { len: [10, 40], width: [0.6, 1.4], alpha: [0.05, 0.12], colors: ['#ffffff', '#6a6a6a'], dir: 0, spread: 0.12, curl: 0.1 });
  return { map: toTexture(c, true), normal: normalMap(hgt, S, S, 1.5) };
}

// The cut edge of corrugated board: two liners, the wavy flute between (v = one sheet)
function flute() {
  const W = 256, H = 64, c = makeCanvas(W, H), N = 10;
  const hgt = new Float32Array(W * H);
  paintPixels(c, (u, v, x, y) => {
    const n = tfbm(u, v, 16, 2, 2, 31) - 0.5;
    let col, hh;
    if (y < 7 || y >= 57) { col = [206, 166, 112]; hh = 1; }
    else {
      const wy = 32 + 19 * Math.sin(2 * Math.PI * N * x / W), d = Math.abs(y - wy);
      if (d < 3.2) { col = [190, 148, 96]; hh = 0.85; }
      else {
        const depth = Math.min(1, (d - 3.2) / 10);
        const k = 0.36 - 0.22 * depth;
        col = [150 * k, 104 * k, 62 * k]; hh = 0.15 - 0.12 * depth;
      }
    }
    const k = 1 + n * 0.14;
    hgt[y * W + x] = hh;
    return [col[0] * k, col[1] * k, col[2] * k];
  });
  return { map: toTexture(c, true), normal: normalMap(hgt, W, H, 3.5) };
}

// Felt: chunky loose fibres, pills, soft mottling, and a glitter roughness map for snow felt
function felt() {
  const rnd = mulberry32(41), S = 512, c = makeCanvas(S, S);
  const ctx = paintPixels(c, (u, v) => {
    const k = (0.78 + 0.2 * tfbm(u, v, 4, 4, 4, 41) + 0.06 * tfbm(u, v, 24, 24, 2, 42)) * 255;
    return [k, k, k];
  });
  fibers(ctx, 26000, rnd, { len: [5, 18], width: [0.7, 1.6], alpha: [0.08, 0.2], colors: ['#ffffff', '#ffffff', '#767c84'], curl: 1.2 });
  for (let i = 0; i < 260; i++) {                           // pills: little balls of fluff
    const x = rnd() * S, y = rnd() * S, r = 2 + rnd() * 4;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const rough = makeCanvas(S, S), rctx = rough.getContext('2d');
  rctx.fillStyle = 'rgb(246,246,246)'; rctx.fillRect(0, 0, S, S);
  dots(rctx, 700, rnd, { r: [0.6, 1.3], alpha: [0.8, 1], colors: ['rgb(40,40,40)'] });
  return { map: toTexture(c, true), normal: normalMap(luminance(ctx), S, S, 3.4), glitter: toTexture(rough, false) };
}

// Construction paper, crumpled and smoothed out: flat facets meeting at creases (Worley cells),
// a fine tooth on top
function paper() {
  const rnd = mulberry32(51), S = 256, c = makeCanvas(S, S), N = 60;
  const sites = Array.from({ length: N }, () => ({ x: rnd() * S, y: rnd() * S, tx: (rnd() - 0.5) * 0.34, ty: (rnd() - 0.5) * 0.34 }));
  const nrm = makeCanvas(S, S);
  const shade = new Float32Array(S * S);
  paintPixels(nrm, (u, v, x, y) => {
    let d1 = 1e9, d2 = 1e9, a = null, b = null;
    for (const p of sites) {
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        const d = (x - p.x - ox) ** 2 + (y - p.y - oy) ** 2;
        if (d < d1) { d2 = d1; b = a; d1 = d; a = p; } else if (d < d2) { d2 = d; b = p; }
      }
    }
    const e = Math.sqrt(d2) - Math.sqrt(d1), w = Math.min(1, e / 6);       // soften right at the crease
    let tx = a.tx * w + (a.tx + b.tx) * 0.5 * (1 - w), ty = a.ty * w + (a.ty + b.ty) * 0.5 * (1 - w);
    const L = Math.hypot(tx, ty, 1);
    shade[y * S + x] = 1 + (tx * 0.5 - ty * 0.6) * 0.08 - (1 - Math.min(1, e / 2)) * 0.03;
    return [(tx / L * 0.5 + 0.5) * 255, (ty / L * 0.5 + 0.5) * 255, (1 / L * 0.5 + 0.5) * 255];
  });
  const ctx = paintPixels(c, (u, v, x, y) => {
    const k = (0.9 + 0.08 * tfbm(u, v, 12, 12, 3, 51)) * shade[y * S + x] * 255;
    return [k, k, k];
  });
  fibers(ctx, 1600, rnd, { len: [2, 6], colors: ['#ffffff', '#8e8e8e'], alpha: [0.05, 0.12] });
  dots(ctx, 140, rnd, { r: [0.3, 0.8], alpha: [0.1, 0.25], colors: ['#444'] });
  return { map: toTexture(c, true), normal: toTexture(nrm, false) };
}

// Cotton batting: long curly fibres. The fuzz texture is fibres on clear (for the fuzzy outline).
function cotton() {
  const rnd = mulberry32(61), S = 256, c = makeCanvas(S, S);
  const ctx = paintPixels(c, (u, v) => {
    const k = (0.8 + 0.12 * tfbm(u, v, 5, 5, 3, 61)) * 255;
    return [k, k, k];
  });
  fibers(ctx, 3600, rnd, { len: [8, 30], width: [0.5, 1.2], alpha: [0.1, 0.24], colors: ['#ffffff', '#ffffff', '#c3c9cf'], curl: 1.6 });
  const fz = makeCanvas(S, S), fctx = fz.getContext('2d');
  fibers(fctx, 2600, rnd, { len: [10, 34], width: [0.8, 1.6], alpha: [0.55, 0.95], colors: ['#ffffff', '#eef2f6'], curl: 1.8 });
  return { map: toTexture(c, true), normal: normalMap(luminance(ctx), S, S, 2.8), fuzz: toTexture(fz, true) };
}

// Masking tape: crinkled beige paper, torn ends
function tape() {
  const rnd = mulberry32(131), W = 256, H = 64, c = makeCanvas(W, H);
  const ctx = paintPixels(c, (u, v, x, y) => {
    const crin = tfbm(u, v, 14, 2, 3, 131), streak = tfbm(u, v, 2, 16, 2, 132);
    const k = 0.86 + 0.12 * crin + 0.05 * streak;
    let a = 235;
    const tear = 6 + 5 * Math.sin(y * 1.7 + 1) + 3 * Math.sin(y * 4.1);
    if (x < tear || x > W - 1 - (6 + 5 * Math.sin(y * 2.3) + 3 * Math.cos(y * 3.7))) a = 0;
    return [228 * k, 212 * k, 168 * k, a];
  });
  fibers(ctx, 200, rnd, { len: [6, 30], colors: ['#b8a27a'], alpha: [0.1, 0.2], dir: 0, spread: 0.1 });
  return { map: toTexture(c, true, false) };
}

// Printed shipping-box board: kraft with stamped ink (original marks)
function printed() {
  const rnd = mulberry32(141), S = 1024, base = kraft();
  const c = makeCanvas(S, S), ctx = c.getContext('2d');
  ctx.drawImage(base.map.image, 0, 0, S, S);
  const ink = (col, a) => { ctx.fillStyle = col; ctx.strokeStyle = col; ctx.globalAlpha = a; };
  ctx.save(); ctx.translate(250, 220); ctx.rotate(-0.04);
  ink('#9e2a26', 0.78); ctx.font = 'bold 120px Arial, sans-serif'; ctx.fillText('FRAGILE', -40, 0);
  ctx.lineWidth = 8; ctx.strokeRect(-60, -115, 560, 150); ctx.restore();
  ctx.save(); ctx.translate(120, 520); ink('#1d1d1d', 0.7);
  for (const dx of [0, 110]) { ctx.beginPath(); ctx.moveTo(dx + 40, 0); ctx.lineTo(dx + 80, -60); ctx.lineTo(dx + 120, 0); ctx.closePath(); ctx.fill(); ctx.fillRect(dx + 65, 0, 30, 70); }
  ctx.font = 'bold 44px Arial, sans-serif'; ctx.fillText('THIS SIDE UP', 260, 30); ctx.restore();
  ctx.save(); ctx.translate(560, 760); ink('#1d1d1d', 0.72);
  let x = 0;
  for (let i = 0; i < 44; i++) { const w = 2 + ((rnd() * 4) | 0) * 2; ctx.fillRect(x, 0, w, 120); x += w + 3 + ((rnd() * 3) | 0) * 2; }
  ctx.font = '26px Arial, sans-serif'; ctx.fillText('NPX 1224 0001 25', 0, 150); ctx.restore();
  ctx.save(); ctx.translate(200, 840); ink('#1d1d1d', 0.6); ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, 90, 0, Math.PI * 2); ctx.stroke();
  ctx.font = 'bold 24px Arial, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('NORTH POLE', 0, -18); ctx.fillText('PARCEL CO.', 0, 14); ctx.font = '18px Arial'; ctx.fillText('DOUBLE WALL', 0, 44); ctx.restore();
  ctx.globalAlpha = 1;
  // ink sits in the paper: knock it back where the board is scuffed
  dots(ctx, 500, rnd, { r: [1, 3], alpha: [0.08, 0.2], colors: ['#c9a676'] });
  return { map: toTexture(c, true), normal: base.normal };
}

// Birch craft stick / balsa: grain along u, chunky enough to read
function wood() {
  const rnd = mulberry32(71), S = 256, c = makeCanvas(S, S);
  const hgt = new Float32Array(S * S);
  const ctx = paintPixels(c, (u, v, x, y) => {
    const g0 = v * 9 + 2.4 * tfbm(u, v, 2, 5, 3, 71);
    const g = Math.pow(0.5 + 0.5 * Math.sin(g0 * Math.PI * 2), 3);
    const k = 0.95 + 0.1 * tfbm(u, v, 20, 4, 2, 72);
    hgt[y * S + x] = g;
    return [(226 - 40 * g) * k, (198 - 52 * g) * k, (150 - 54 * g) * k];
  });
  fibers(ctx, 600, rnd, { len: [4, 16], width: [0.5, 1.0], alpha: [0.1, 0.22], colors: ['#7e5e3a'], dir: 0, spread: 0.08 });
  return { map: toTexture(c, true), normal: normalMap(hgt, S, S, 2.0) };
}

// Tracing paper / vellum lit from behind: uneven light through the fibres
function vellum() {
  const rnd = mulberry32(81), S = 256, c = makeCanvas(S, S);
  const ctx = paintPixels(c, (u, v) => {
    const k = (0.78 + 0.22 * tfbm(u, v, 5, 5, 4, 81)) * 255;
    return [k, k * 0.97, k * 0.92];
  });
  fibers(ctx, 900, rnd, { len: [3, 10], colors: ['#ffffff', '#b8a890'], alpha: [0.05, 0.14] });
  return { map: toTexture(c, true) };
}

// A sheet of clear plastic over blue paint: the frozen lake. Painted cracks and brush strokes.
function ice() {
  const rnd = mulberry32(91), S = 512, c = makeCanvas(S, S);
  const ctx = paintPixels(c, (u, v) => {
    const s = tfbm(u + v * 0.3, v, 3, 24, 4, 91), m = tfbm(u, v, 5, 5, 3, 92);
    const t = clamp(s * 0.8 + m * 0.4 - 0.2, 0, 1);
    return [44 + 50 * t, 86 + 58 * t, 140 + 60 * t];
  });
  const rough = makeCanvas(S, S), rctx = rough.getContext('2d');
  rctx.fillStyle = 'rgb(28,28,28)'; rctx.fillRect(0, 0, S, S);
  for (const g of [ctx, rctx]) g.lineCap = 'round';
  for (let k = 0; k < 26; k++) {                        // cracks: wandering painted lines with branches
    let x = rnd() * S, y = rnd() * S, a = rnd() * Math.PI * 2;
    const steps = 8 + (rnd() * 16) | 0;
    const pts = [[x, y]];
    for (let i = 0; i < steps; i++) { a += (rnd() - 0.5) * 1.1; x += Math.cos(a) * 9; y += Math.sin(a) * 9; pts.push([x, y]); }
    for (const [g, col, al] of [[ctx, '#e6f0f6', 0.55], [rctx, 'rgb(130,130,130)', 1]]) {
      g.strokeStyle = col; g.globalAlpha = al; g.lineWidth = 0.8 + rnd() * 1.2;
      for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
        g.beginPath(); g.moveTo(pts[0][0] + ox, pts[0][1] + oy);
        for (const p of pts) g.lineTo(p[0] + ox, p[1] + oy);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
  }
  dots(ctx, 300, rnd, { r: [0.4, 1.0], alpha: [0.4, 0.9], colors: ['#f4fbff'] });
  return { map: toTexture(c, true), rough: toTexture(rough, false) };
}

// The painted sky on the backdrop (wraps around horizontally; v from the top)
function sky() {
  const rnd = mulberry32(101), W = 1024, H = 512, c = makeCanvas(W, H);
  const ctx = paintPixels(c, (u, v) => {
    const top = [10, 18, 36], mid = [16, 26, 48], low = [44, 64, 100], glow = [64, 89, 121];
    let col;
    if (v < 0.55) { const t = v / 0.55; col = top.map((a, i) => a + (mid[i] - a) * t); }
    else if (v < 0.86) { const t = (v - 0.55) / 0.31; col = mid.map((a, i) => a + (low[i] - a) * t * t); }
    else { const t = (v - 0.86) / 0.14; col = low.map((a, i) => a + (glow[i] - a) * t); }
    const b = tfbm(u, v, 5, 36, 4, 101), k = 0.92 + 0.16 * b;
    return col.map((x) => x * k);
  });
  for (let i = 0; i < 900; i++) {                       // painted stars: daubs of off-white
    const x = rnd() * W, y = rnd() * H * 0.78, r = 0.5 + rnd() * rnd() * 1.6;
    ctx.globalAlpha = 0.35 + rnd() * 0.6; ctx.fillStyle = rnd() < 0.85 ? '#dce6ea' : '#f4dca8';
    for (const ox of [0, W, -W]) { ctx.beginPath(); ctx.arc(x + ox, y, r, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.strokeStyle = '#e6eef2'; ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {                         // a few four-point twinkles, brushed
    const x = rnd() * W, y = rnd() * H * 0.6, r = 3 + rnd() * 4;
    ctx.globalAlpha = 0.6; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r * 1.3); ctx.lineTo(x, y + r * 1.3); ctx.stroke();
  }
  for (let k = 0; k < 4; k++) {                          // seams between the painted sheets, taped
    const sx = (k + 0.5) * (W / 4) + (rnd() - 0.5) * 40;
    ctx.globalAlpha = 0.22; ctx.fillStyle = '#0a1120'; ctx.fillRect(sx - 1, 0, 2, H);   // a faint overlap line
  }
  ctx.globalAlpha = 1;
  const t = toTexture(c, true);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Cut-paper snowflakes, four designs in a 2x2 atlas (alpha cut-out)
function snowflakes() {
  const S = 256, c = makeCanvas(S, S), ctx = c.getContext('2d'), rnd = mulberry32(111);
  for (let k = 0; k < 4; k++) {
    const cx = (k % 2) * 128 + 64, cy = ((k / 2) | 0) * 128 + 64, R = 54;
    ctx.save(); ctx.translate(cx, cy);
    ctx.fillStyle = '#f3f7f9'; ctx.strokeStyle = '#f3f7f9'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const b1 = 0.35 + rnd() * 0.2, b2 = 0.6 + rnd() * 0.2, bl = 0.25 + rnd() * 0.15, wd = 7 + rnd() * 4;
    for (let a = 0; a < 6; a++) {
      ctx.save(); ctx.rotate(a * Math.PI / 3 + rnd() * 0.04);
      ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -R); ctx.stroke();
      ctx.lineWidth = wd * 0.75;
      for (const [t, l] of [[b1, bl], [b2, bl * 0.7]]) {
        ctx.beginPath(); ctx.moveTo(0, -R * t); ctx.lineTo(-R * l, -R * (t + l * 0.9));
        ctx.moveTo(0, -R * t); ctx.lineTo(R * l, -R * (t + l * 0.9)); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, R * 0.22, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';     // the cuts
    ctx.beginPath();
    for (let a = 0; a < 6; a++) { const t = a * Math.PI / 3; ctx.lineTo(Math.cos(t) * R * 0.1, Math.sin(t) * R * 0.1); }
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }
  const t = toTexture(c, true, false);
  return t;
}

// A five-point paper star with a pin hole (for the hanging stars)
function star() {
  const S = 128, c = makeCanvas(S, S), ctx = c.getContext('2d'), rnd = mulberry32(121);
  ctx.translate(64, 66); ctx.fillStyle = '#f1dfb0'; ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = (i % 2 ? 23 : 56) * (0.96 + rnd() * 0.08), a = -Math.PI / 2 + i * Math.PI / 5;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath(); ctx.arc(0, -44, 2.2, 0, Math.PI * 2); ctx.fill();
  return toTexture(c, true, false);
}

// Soft round alpha (contact shadows) and a halo (the moon's glow on the backdrop)
function radial(stops) {
  const S = 128, c = makeCanvas(S, S), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, col] of stops) g.addColorStop(o, col);
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  return toTexture(c, false, false);
}

// A painted wooden sign: plank texture with hand-lettered paint
export function signTexture(text, { w = 512, h = 128, paint = '#f2e6cf', board = null, font = 'bold 70px Georgia, serif', seed = 5 } = {}) {
  const c = makeCanvas(w, h), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  if (board) {
    ctx.fillStyle = board; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      ctx.globalAlpha = 0.06 + rnd() * 0.06; ctx.fillStyle = rnd() < 0.5 ? '#000' : '#fff';
      ctx.fillRect(0, rnd() * h, w, 1 + rnd() * 3);
    }
    ctx.globalAlpha = 1;
  }
  ctx.font = font; ctx.textBaseline = 'middle';
  const total = ctx.measureText(text).width;
  let x = (w - total) / 2;
  for (const ch of text) {
    const cw = ctx.measureText(ch).width;
    ctx.save(); ctx.translate(x + cw / 2, h / 2 + (rnd() - 0.5) * 4); ctx.rotate((rnd() - 0.5) * 0.08);
    ctx.fillStyle = paint; ctx.globalAlpha = 0.92; ctx.fillText(ch, -cw / 2, 0);
    ctx.globalAlpha = 0.3; ctx.fillText(ch, -cw / 2 + 1.2, 1);
    ctx.restore();
    x += cw;
  }
  ctx.globalAlpha = 1;
  return toTexture(c, true, false);
}

// The station clock: a paper face in a bottle cap
export function clockTexture() {
  const S = 128, c = makeCanvas(S, S), ctx = c.getContext('2d');
  ctx.fillStyle = '#efe6d2'; ctx.beginPath(); ctx.arc(64, 64, 62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a2a30';
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; ctx.beginPath(); ctx.arc(64 + Math.sin(a) * 50, 64 - Math.cos(a) * 50, i % 3 ? 2.2 : 4, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = '#2a2a30'; ctx.lineCap = 'round';
  ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(64 + 26, 64 - 8); ctx.stroke();
  ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(64 - 4, 64 - 44); ctx.stroke();
  return toTexture(c, true, false);
}

let cache = null;
export function textures() {
  if (cache) return cache;
  cache = {
    kraft: kraft(), paint: paint(), flute: flute(), felt: felt(), paper: paper(), cotton: cotton(),
    wood: wood(), vellum: vellum(), tape: tape(), printed: printed(), ice: ice(), sky: sky(), snowflakes: snowflakes(), star: star(),
    blob: radial([[0, '#fff'], [0.5, '#888'], [1, '#000']]),
    halo: radial([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]),
  };
  cache.halo.colorSpace = THREE.SRGBColorSpace;
  return cache;
}
