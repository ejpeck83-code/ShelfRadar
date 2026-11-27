// The craft kit: how things are physically made. Cut cardboard panels (with their corrugated
// edges), craft sticks, dowels, paper tiers, cotton lumps, threads. A Builder collects parts by
// material and merges them, so a whole cottage is a handful of draw calls.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mat, castsShadow } from './materials.js';
import { vnoise } from '../rng.js';

const _e = new THREE.Euler(), _q = new THREE.Quaternion();
// A transform: position, rotation (radians), scale
export function T(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx, order = 'YXZ') {
  _e.set(rx, ry, rz, order); _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(sx, sy, sz));
}

// position / normal / uv only, non-indexed, own copies
function clean(g) {
  const s = g.index ? g.toNonIndexed() : g;
  if (!s.getAttribute('normal')) s.computeVertexNormals();
  const n = new THREE.BufferGeometry();
  n.setAttribute('position', s.getAttribute('position').clone());
  n.setAttribute('normal', s.getAttribute('normal').clone());
  const uv = s.getAttribute('uv');
  n.setAttribute('uv', uv ? uv.clone() : new THREE.BufferAttribute(new Float32Array(s.getAttribute('position').count * 2), 2));
  return n;
}

function groupGeo(g, gi) {
  const grp = g.groups[gi], n = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const a = g.getAttribute(name);
    n.setAttribute(name, new THREE.BufferAttribute(a.array.slice(grp.start * a.itemSize, (grp.start + grp.count) * a.itemSize), a.itemSize));
  }
  return n;
}

export class Builder {
  constructor() { this.parts = new Map(); }
  add(geom, key, m) {
    const g = clean(geom);
    if (m) g.applyMatrix4(m);
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key).push(g);
    return this;
  }
  // A cut panel of board. Painted board is built the way it's really done: raw corrugated board,
  // and the paint (a painted sheet) stops short of every edge and every window, so a rim of
  // kraft and the corrugated cut show all round. Other faces (paper, wood) cover the board.
  card(shape, thick, faceKey, m, { edge = null, bow = 0, rim = null } = {}) {
    const M = m || new THREE.Matrix4();
    const painted = faceKey.startsWith('card:') && faceKey !== 'card:raw' && rim !== 0;
    const g = cardGeo(shape, thick, bow);
    this.add(g.face, painted ? 'card:raw' : faceKey, M);
    this.add(g.edge, edge || 'edge:' + thick, M);
    if (painted) {
      const layer = insetShape(shape, rim ?? Math.min(0.6, 0.18 + thick * 0.35));
      if (layer) {
        const lg = cardGeo(layer, 0.04, bow);
        for (const sd of [-1, 1]) this.add(lg.face, faceKey, M.clone().multiply(T(0, 0, sd * (thick / 2 + 0.03))));
      }
    }
    return this;
  }
  merge(other, m) {
    for (const [k, list] of other.parts) for (const g of list) this.add(g, k, m);
    return this;
  }
  // merged per material; everything hand-made gets the same gentle wobble (no line is ruled)
  geometries({ wobble: amp = 0.14 } = {}) {
    const out = new Map();
    for (const [k, list] of this.parts) {
      const g = mergeGeometries(list, false);
      if (amp > 0 && !/^(metal|bulb|plastic|eye|clay|tape)/.test(k)) wobble(g, amp);
      out.set(k, g);
    }
    for (const [k, g] of [...out]) if (k === 'cotton') out.set('fuzz', fuzzShell(g));
    return out;
  }
  build({ cast = true, wobble: amp = 0.14 } = {}) {
    const grp = new THREE.Group();
    for (const [k, g] of this.geometries({ wobble: amp })) {
      const mesh = new THREE.Mesh(g, mat(k));
      mesh.castShadow = cast && castsShadow(k);
      mesh.receiveShadow = !k.startsWith('bulb') && !k.startsWith('vellum');
      grp.add(mesh);
    }
    return grp;
  }
}

// Many copies of one built prop (trees, fence spans ...): one InstancedMesh per material
export function instanced(geoms, matrices, { cast = true } = {}) {
  const grp = new THREE.Group();
  if (!matrices.length) return grp;
  if (geoms.has('cotton') && !geoms.has('fuzz')) geoms.set('fuzz', fuzzShell(geoms.get('cotton')));
  for (const [k, g] of geoms) {
    const im = new THREE.InstancedMesh(g, mat(k), matrices.length);
    matrices.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = cast && castsShadow(k);
    im.receiveShadow = true;
    im.computeBoundingSphere();
    grp.add(im);
  }
  return grp;
}

// A smooth wandering field moves every vertex a little (world position in, so shared edges agree)
export function wobble(g, amp = 0.14, f = 1 / 7) {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i,
      x + (vnoise(y * f + 3.1, z * f) - 0.5) * 2 * amp,
      y + (vnoise(z * f + 7.7, x * f + 1.3) - 0.5) * 2 * amp,
      z + (vnoise(x * f + 5.3, y * f + 9.1) - 0.5) * 2 * amp);
  }
  p.needsUpdate = true;
  return g;
}

// The loose fibres standing off cotton: the same surface pushed out a little, drawn with a
// dithered fibre texture, so tufts have soft fuzzy outlines instead of smooth silhouettes
export function fuzzShell(g, d = 0.24) {
  const s = g.clone(), p = s.getAttribute('position'), n = s.getAttribute('normal');
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i) + n.getY(i) * d, p.getZ(i) + n.getZ(i) * d);
  return s;
}

// A strip of masking tape (length along x, width along y, facing +z)
export function tape(b, m, len, wid = 1.3) {
  b.add(new THREE.PlaneGeometry(len, wid, 4, 1), 'tape', m);
  return b;
}

// ---------- shapes ----------

// A polygon cut by hand with a craft knife: long edges wander a little
export function cutPath(pts, rnd, amp = 0.05, step = 1.4, Cls = THREE.Shape) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), k = Math.max(1, Math.ceil(L / step));
    const nx = -dy / (L || 1), ny = dx / (L || 1);
    for (let j = 0; j < k; j++) {
      const t = j / k, o = j === 0 ? (rnd() - 0.5) * amp * 0.6 : (rnd() - 0.5) * 2 * amp;
      out.push(new THREE.Vector2(a[0] + dx * t + nx * o, a[1] + dy * t + ny * o));
    }
  }
  return new Cls(out);
}
export const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// Offset a contour into the solid by d (outer contours shrink, holes grow); null if it collapses
function offsetContour(pts, d, outer) {
  const n = pts.length;
  if (n < 3) return null;
  const sgn = (THREE.ShapeUtils.isClockWise(pts) ? -1 : 1) * (outer ? 1 : -1);
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
    const e1x = p1.x - p0.x, e1y = p1.y - p0.y, e2x = p2.x - p1.x, e2y = p2.y - p1.y;
    const l1 = Math.hypot(e1x, e1y), l2 = Math.hypot(e2x, e2y);
    if (l1 < 1e-5 || l2 < 1e-5) continue;
    const n1x = (-e1y / l1) * sgn, n1y = (e1x / l1) * sgn, n2x = (-e2y / l2) * sgn, n2y = (e2x / l2) * sgn;
    let mx = n1x + n2x, my = n1y + n2y;
    const ml = Math.hypot(mx, my);
    if (ml < 1e-3) { mx = n1x; my = n1y; } else { mx /= ml; my /= ml; }
    const k = d / Math.max(0.5, mx * n1x + my * n1y);
    out.push(new THREE.Vector2(p1.x + mx * k, p1.y + my * k));
  }
  return out.length >= 3 ? out : null;
}
export function insetShape(shape, d) {
  const pts = shape.getPoints(8);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  if (Math.min(x1 - x0, y1 - y0) < d * 5) return null;
  const outer = offsetContour(pts, d, true);
  if (!outer || Math.abs(THREE.ShapeUtils.area(outer)) < Math.abs(THREE.ShapeUtils.area(pts)) * 0.4) return null;
  const s = new THREE.Shape(outer);
  s.holes = shape.holes.map((h) => offsetContour(h.getPoints(8), d, false)).filter(Boolean).map((p) => new THREE.Path(p));
  return s;
}

export function cardGeo(shape, thick, bow = 0) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -thick / 2);
  if (bow) {                                     // board is never perfectly flat
    g.computeBoundingBox();
    const bb = g.boundingBox, cx = (bb.min.x + bb.max.x) / 2, hw = (bb.max.x - bb.min.x) / 2 || 1;
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const u = (p.getX(i) - cx) / hw; p.setZ(i, p.getZ(i) + bow * (1 - u * u)); }
    g.computeVertexNormals();
  }
  return { face: groupGeo(g, 0), edge: groupGeo(g, 1) };
}

// ---------- solids with UVs in centimetres ----------

export function boxGeo(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.getAttribute('uv');
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0], uv.getY(k) * dims[f][1]); }
  return g;
}
export function cylGeo(rt, rb, h, seg = 16, open = false) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), uv = g.getAttribute('uv');
  const c = Math.PI * 2 * Math.max(rt, rb);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * c, uv.getY(i) * h);
  return g;
}
export function sphereGeo(r, ws = 18, hs = 12, ...rest) {
  const g = new THREE.SphereGeometry(r, ws, hs, ...rest), uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * r, uv.getY(i) * Math.PI * r);
  return g;
}
export function latheGeo(profile, seg = 20) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg), uv = g.getAttribute('uv');
  const rmax = Math.max(...profile.map((p) => p[0])), h = profile[profile.length - 1][1] - profile[0][1];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * rmax, uv.getY(i) * Math.abs(h));
  return g;
}
export function tubeGeo(points, radius, seg = 24, radial = 5) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, seg, radius, radial, false), uv = g.getAttribute('uv');
  const L = curve.getLength();
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L, uv.getY(i) * Math.PI * 2 * radius);
  return g;
}

// A craft stick: a long rounded slip of birch (length along x, width along z, thickness up y)
const stickCache = new Map();
export function stickGeo(len = 11, w = 0.95, t = 0.2) {
  const key = len + ':' + w + ':' + t;
  if (stickCache.has(key)) return stickCache.get(key);
  const r = w / 2, s = new THREE.Shape();
  s.moveTo(-len / 2 + r, -r); s.lineTo(len / 2 - r, -r); s.absarc(len / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(-len / 2 + r, r); s.absarc(-len / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -t / 2); g.rotateX(-Math.PI / 2);
  g.clearGroups();
  stickCache.set(key, g);
  return g;
}

// A lumpy blob: cotton tufts, smoke puffs, snow drifts (squash < 1 flattens it)
export function lumpyGeo(r, detail = 2, seed = 1, amp = 0.35, squash = 1, freq = 1.6, bottom = -1) {
  let g = new THREE.IcosahedronGeometry(r, detail);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g);
  const p = g.getAttribute('position'), v = new THREE.Vector3();
  const f = freq / r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = vnoise(v.x * f + seed * 3.1, v.y * f + 1.3) * 0.6 + vnoise(v.z * f + 7.7, v.x * f * 1.7 + seed) * 0.4;
    v.multiplyScalar(1 + amp * (n - 0.5) * 2);
    v.y *= squash;
    if (v.y < bottom * r) v.y = bottom * r;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) + p.getZ(i) * 0.6; uv[i * 2 + 1] = p.getY(i) + p.getZ(i) * 0.3; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// One tier of a paper pine: a zig-zag star cut from construction paper, bent down into a cone
export function paperTier(r, points, inner, thick, droop, rnd) {
  const pts = [], rot = rnd() * Math.PI;
  for (let i = 0; i < points * 2; i++) {
    const rr = (i % 2 ? r * inner : r) * (0.92 + rnd() * 0.16), a = rot + (i * Math.PI) / points;
    pts.push(new THREE.Vector2(Math.cos(a) * rr, Math.sin(a) * rr));
  }
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: thick, bevelEnabled: false });
  g.translate(0, 0, -thick / 2); g.rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const d = Math.hypot(p.getX(i), p.getZ(i)) / r;
    p.setY(i, p.getY(i) - droop * Math.pow(d, 1.5));
  }
  g.computeVertexNormals();
  return { face: groupGeo(g, 0), edge: groupGeo(g, 1) };
}

// A soft contact shadow under an object (multiplies the ground under it)
export function shadowDecal(w, d, opacity = 0.5) {
  const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, mat('shadow:' + opacity));
  m.renderOrder = 1;
  return m;
}

// Cotton batting laid along something (a roof, a sign, a rail): a strip of torn tufts, never one
// smooth sausage. Length along x, width along z, thickness up y, centred on m.
export function batting(b, len, wid, thick, rnd, m, key = 'cotton') {
  const n = Math.max(2, Math.round(len / Math.max(0.8, wid * 1.05)));
  for (let i = 0; i < n; i++) {
    const r = wid * (0.42 + rnd() * 0.22);
    const x = -len / 2 + ((i + 0.5) * len) / n + (rnd() - 0.5) * (len / n) * 0.5;
    const g = lumpyGeo(r, r < 0.8 ? 0 : 1, rnd() * 99, 0.5, Math.min(1, thick / (r * 1.6)), 2.4, -0.25);   // small tufts need fewer facets
    const tuft = T(x, 0, (rnd() - 0.5) * wid * 0.3, 0, rnd() * 6.28, 0, 1.25 + rnd() * 0.4, 1, 1);
    b.add(g, key, m ? m.clone().multiply(tuft) : tuft);
  }
}
