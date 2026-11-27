// The ground of the diorama, built the way a model maker would:
//  - a baseboard covered in white felt, laid over gentle hills (the floor)
//  - mountains stacked from corrugated cardboard contour layers (like a topographic model), each
//    layer STEP cm thick with its cut edge showing, tops painted snow white
//  - frozen water: a clear plastic sheet over blue paint, the felt banks poking through its edge
import * as THREE from 'three';
import { R, railTop, lateralAt, LAKE_Y, CREEKS, TRESTLE_HALF } from './route.js';
import { fbm, smoothstep, hash2 } from '../rng.js';
import { mat } from '../craft/materials.js';

export const STEP = 3;            // one terrace: four sheets of 0.75 cm board
export const BED = 2.2;           // the ground under the track sits this far below the rail top
const SHEET = 0.75;

const mtnW = (x) => smoothstep(1500, 1660, x) * (1 - smoothstep(2925, 2985, x));
const lakeW = (x) => smoothstep(2905, 2965, x) * (1 - smoothstep(3690, 3770, x));
export const lakeHalf = (x) => 250 + 70 * Math.sin(x * 0.0041 + 1.3) + 40 * Math.sin(x * 0.011);

function creekDip(x, z) {
  let d = 0;
  for (const c of CREEKS) {
    const u = x - c - 16 * Math.sin(z / 52 + c);
    d += 15 * Math.exp(-((u / 26) ** 2));
  }
  return d;
}
const trestleW = (x) => {
  let w = 0;
  for (const c of CREEKS) w = Math.max(w, 1 - smoothstep(TRESTLE_HALF - 14, TRESTLE_HALF + 6, Math.abs(x - c)));
  return w;
};

// The felt floor
export function floorAt(x, z) {
  const zt = lateralAt(x), adz = Math.abs(z - zt), rt = railTop(x);
  const bed = rt - BED;
  const flat = x < 330 || x > 4700 ? 0.45 : 1;        // towns are flatter
  const hills = (fbm(x / 170, z / 170, 3, 5) - 0.42) * 22 * flat * smoothstep(16, 110, adz);
  const edge = smoothstep(240, 370, adz) * (5 + 8 * fbm(x / 380, z / 380, 3, 9));
  const wrinkle = (fbm(x / 13, z / 13, 2, 3) - 0.5) * 1.1 + (fbm(x / 41, z / 41, 2, 4) - 0.5) * 1.6;
  let land = bed + hills + edge + wrinkle * smoothstep(7, 14, adz);
  // the corridor the track runs in is levelled (not over the trestles)
  const carve = 1 - trestleW(x);
  land = bed + (land - bed) * (1 - (1 - smoothstep(7, 22, adz)) * carve);
  land -= creekDip(x, z) * (1 - smoothstep(260, 420, adz));
  // the mountain stands on a low valley floor
  const mw = mtnW(x);
  if (mw > 0) {
    const valley = Math.min(bed, 4) + (fbm(x / 140, z / 140, 3, 6) - 0.45) * 10 * smoothstep(20, 120, adz) + edge;
    land = land * (1 - mw) + valley * mw;
  }
  // the lake: a shallow basin, the shores rising beyond its edge
  const lw = lakeW(x);
  if (lw > 0) {
    const half = lakeHalf(x), basin = LAKE_Y - 2.5;
    const shore = basin + smoothstep(half - 10, half + 70, adz) * (9 + 10 * fbm(x / 90, z / 90, 2, 8)) + edge;
    land = land * (1 - lw) + shore * lw;
  }
  return land;
}

// The top of the cardboard stack (the mountain), or very low where there is none
export function massAt(x, z) {
  const mw = mtnW(x);
  if (mw <= 0) return -1e9;
  const zt = lateralAt(x), dz = z - zt, ad = Math.abs(dz);
  const shelf = railTop(x) - BED, floor = floorAt(x, z);
  const n = fbm(x / 55, z / 55, 3, 21);
  const ridge = smoothstep(2580, 2700, x);              // from the crest on, the line runs along a ridge
  let h;
  if (ad < 7) h = shelf;
  else {
    const fall = shelf - (ad - 7) * (0.5 + 0.3 * n);
    const rise = shelf + Math.min((ad - 7) * (0.42 + 0.3 * n), 58 + 46 * fbm(x / 230, z / 230, 3, 23));
    h = dz > 0 ? rise * (1 - ridge) + fall * ridge : fall;
  }
  // the range on both sides of the valley
  const range = Math.max(0, Math.min(ad, 350) - 230) * (0.4 + 0.35 * fbm(x / 210, z / 210, 3, 25));
  h = Math.max(h, floor + Math.min(range, 230));
  return floor + (h - floor) * mw;
}

// Where something placed at (x, z) stands
export function groundAt(x, z) {
  const f = floorAt(x, z), m = massAt(x, z);
  if (m > f + 0.5) return Math.max(f, Math.floor(m / STEP) * STEP);
  return f;
}

// ---------- chunk meshes ----------

// The baseboard is covered with sheets of felt cut to fit: each sheet a slightly different white,
// a darker line where two sheets butt together (Voronoi cells about 70 cm across)
function feltTone(x, z) {
  const C = 70, cx = Math.floor(x / C), cz = Math.floor(z / C);
  let d1 = 1e9, d2 = 1e9, id = 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const gx = cx + i, gz = cz + j;
    const px = (gx + hash2(gx, gz, 61)) * C, pz = (gz + hash2(gx, gz, 62)) * C;
    const d = Math.hypot(x - px, z - pz);
    if (d < d1) { d2 = d1; d1 = d; id = hash2(gx, gz, 63); } else if (d < d2) d2 = d;
  }
  const seam = smoothstep(0.5, 4.5, d2 - d1);
  const k = (0.92 + 0.09 * id) * (0.84 + 0.16 * seam);
  return [k * (0.985 + 0.03 * (id - 0.5)), k, k * (1.0 + 0.03 * (0.5 - id))];
}

function zColumns() {
  const zs = [];
  for (let z = -224; z <= 224; z += 4) zs.push(z);
  let z = 224, s = 6;
  while (z < 380) { z += s; s *= 1.12; zs.push(Math.round(z)); zs.unshift(-Math.round(z)); }
  return zs;
}
const ZS = zColumns();

export function buildGround(x0, x1) {
  const group = new THREE.Group();
  const xs = [];
  for (let x = x0; x <= x1 + 0.01; x += 4) xs.push(x);
  const nx = xs.length, nz = ZS.length;
  const F = new Float32Array(nx * nz), M = new Float32Array(nx * nz);
  let anyMass = false;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      F[i * nz + j] = floorAt(xs[i], ZS[j]);
      const m = massAt(xs[i], ZS[j]);
      M[i * nz + j] = m;
      if (m > F[i * nz + j] + 0.5) anyMass = true;
    }
  }
  // felt floor
  const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), col = new Float32Array(nx * nz * 3), idx = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const k = i * nz + j;
    pos[k * 3] = xs[i]; pos[k * 3 + 1] = F[k]; pos[k * 3 + 2] = ZS[j];
    uv[k * 2] = xs[i]; uv[k * 2 + 1] = ZS[j];
    const c = feltTone(xs[i], ZS[j]);
    col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2];
  }
  for (let i = 0; i < nx - 1; i++) for (let j = 0; j < nz - 1; j++) {
    const a = i * nz + j, b = (i + 1) * nz + j, c = i * nz + j + 1, d = (i + 1) * nz + j + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const felt = new THREE.Mesh(g, mat('groundfelt'));
  felt.receiveShadow = true;
  group.add(felt);
  if (anyMass) group.add(...terraces(xs, F, M));
  return group;
}

// Marching squares, one contour level at a time: each layer's region in a cell is a convex polygon
// (corners on the cell boundary in order), its cut edge a vertical wall along the contour.
function terraces(xs, F, M) {
  const nz = ZS.length, top = [], topUv = [], wall = [], wallN = [], wallUv = [];
  const P = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < nz - 1; j++) {
      const id = [i * nz + j, (i + 1) * nz + j, (i + 1) * nz + j + 1, i * nz + j + 1];
      const h = id.map((k) => M[k]);
      const hmax = Math.max(...h);
      const lo = Math.min(...id.map((k) => F[k]));
      const k0 = Math.floor(lo / STEP) + 1, kmax = Math.floor(hmax / STEP);
      if (kmax < k0) continue;
      const cx = (c) => xs[i + P[c][0]], cz = (c) => ZS[j + P[c][1]];
      const kFull = Math.floor(Math.min(...h) / STEP);
      if (kFull >= k0) {
        const y = kFull * STEP;
        pushFan(top, topUv, [0, 1, 2, 3].map((c) => [cx(c), cz(c)]), y);
      }
      for (let k = Math.max(k0, kFull + 1); k <= kmax; k++) {
        const c = k * STEP, poly = [];
        for (let a = 0; a < 4; a++) {
          const b = (a + 1) % 4, ia = h[a] >= c, ib = h[b] >= c;
          if (ia) poly.push({ x: cx(a), z: cz(a), e: false });
          if (ia !== ib) poly.push(edgePoint(cx(a), cz(a), h[a], cx(b), cz(b), h[b], c, k, id[a], id[b]));
        }
        if (poly.length < 3) continue;
        pushFan(top, topUv, poly.map((p) => [p.x, p.z]), c);
        for (let a = 0; a < poly.length; a++) {
          const p = poly[a], q = poly[(a + 1) % poly.length];
          if (p.e && q.e) pushWall(wall, wallN, wallUv, p, q, c);
        }
      }
    }
  }
  const out = [];
  if (top.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(top, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(top.map((v, n) => (n % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(topUv, 2));
    const m = new THREE.Mesh(g, mat('paper:#e3e8ee'));        // white paper glued on each layer
    m.castShadow = true; m.receiveShadow = true;
    out.push(m);
  }
  if (wall.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(wallN, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(wallUv, 2));
    const m = new THREE.Mesh(g, mat('edge:' + SHEET));
    m.castShadow = true; m.receiveShadow = true;
    out.push(m);
  }
  return out;
}

// where level c crosses a cell edge; computed from the lower corner index so both cells sharing
// the edge get exactly the same point, then nudged along the edge (a hand-cut contour)
function edgePoint(ax, az, ha, bx, bz, hb, c, k, ia, ib) {
  if (ib < ia) { [ax, bx] = [bx, ax]; [az, bz] = [bz, az]; [ha, hb] = [hb, ha]; }
  let t = (c - ha) / (hb - ha);
  const L = Math.hypot(bx - ax, bz - az);
  t += ((hash2(Math.round(ax * 4 + bx * 3), Math.round(az * 4 + bz * 3), k) - 0.5) * 0.7) / L;
  t = Math.min(0.97, Math.max(0.03, t));
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, e: true };
}

function pushFan(pos, uv, pts, y) {
  for (let n = 1; n < pts.length - 1; n++) {
    for (const p of [pts[0], pts[n + 1], pts[n]]) { pos.push(p[0], y, p[1]); uv.push(p[0], p[1]); }
  }
}

function pushWall(pos, nrm, uv, p, q, c) {
  const dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz);
  if (L < 1e-4) return;
  const nx = dz / L, nz = -dx / L, y0 = c - STEP, y1 = c;
  const A = [p.x, y0, p.z], B = [q.x, y0, q.z], C = [q.x, y1, q.z], D = [p.x, y1, p.z];
  const u0 = p.x * 0.7 + p.z * 0.7, u1 = u0 + L;
  const UA = [u0, 1], UB = [u1, 1], UC = [u1, 1 - STEP], UD = [u0, 1 - STEP];
  for (const [v, w] of [[A, UA], [C, UC], [B, UB], [A, UA], [D, UD], [C, UC]]) {
    pos.push(...v); nrm.push(nx, 0, nz); uv.push(...w);
  }
}

// Frozen water in this stretch: the lake sheet, and the creeks under the trestles
export function buildWater(x0, x1) {
  const group = new THREE.Group();
  const lx0 = Math.max(x0, 2915), lx1 = Math.min(x1, 3760);
  if (lx1 > lx0) {
    const g = new THREE.PlaneGeometry(lx1 - lx0, 1100, 1, 1);
    g.rotateX(-Math.PI / 2);
    g.translate((lx0 + lx1) / 2, LAKE_Y, 0);
    const uv = g.getAttribute('uv'), p = g.getAttribute('position');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
    const m = new THREE.Mesh(g, mat('ice'));
    m.receiveShadow = true;
    group.add(m);
  }
  for (const c of CREEKS) {
    if (c + 120 < x0 || c - 120 > x1) continue;
    const pts = [], uvs = [], idx = [];
    const N = 60;
    for (let s = 0; s <= N; s++) {
      const z = -420 + (840 * s) / N, xc = c + 16 * Math.sin(z / 52 + c);
      const y = floorAt(xc, z) + 4.2;
      for (const side of [-1, 1]) { pts.push(xc + side * 22, y, z); uvs.push(xc + side * 22, z); }
    }
    for (let s = 0; s < N; s++) { const a = s * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx); g.computeVertexNormals();
    if (g.getAttribute('normal').getY(0) < 0) { g.index.array.reverse(); g.computeVertexNormals(); }
    const m = new THREE.Mesh(g, mat('ice'));
    m.receiveShadow = true;
    group.add(m);
  }
  return group;
}

export { R };
