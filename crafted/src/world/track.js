// The railway: a cut-cardboard roadbed (its corrugated sides showing), stained craft-stick ties,
// metal rails, and trestles of craft sticks over the frozen creeks.
import * as THREE from 'three';
import { trackY, lateralAt, inTrestle, CREEKS, TRESTLE_HALF } from './route.js';
import { floorAt, STEP } from './terrain.js';
import { mat, castsShadow } from '../craft/materials.js';
import { Builder, stickGeo, T, instanced, lumpyGeo } from '../craft/kit.js';
import { mulberry32 } from '../rng.js';

export const GAUGE = 2.1;                   // half the distance between the rails
export const RAIL_H = 0.5;
const TIE_T = 0.25, BED_HALF = 5.2;

// The line's frame at x: point, tangent T, side S (+z for a straight line), normal N
export function frameAt(x) {
  const e = 0.5, y = trackY(x), z = lateralAt(x);
  const dy = (trackY(x + e) - trackY(x - e)) / (2 * e), dz = (lateralAt(x + e) - lateralAt(x - e)) / (2 * e);
  const t = new THREE.Vector3(1, dy, dz).normalize();
  const s = new THREE.Vector3(-t.z, 0, t.x).normalize();
  const n = new THREE.Vector3().crossVectors(s, t);
  return { x, y, z, dy, dz, t, s, n, yaw: Math.atan2(-dz, 1), pitch: Math.atan2(dy, Math.hypot(1, dz)) };
}

// one flat strip of a cross-section (p = [side offset, height along N, v]) swept along frames
function sweep(frames, p1, p2, out) {
  const base = out.pos.length / 3;
  for (const f of frames) {
    for (const p of [p1, p2]) {
      out.pos.push(f.x + f.s.x * p[0] + f.n.x * p[1], f.y + f.s.y * p[0] + f.n.y * p[1], f.z + f.s.z * p[0] + f.n.z * p[1]);
      out.uv.push(f.x, p[2]);
    }
  }
  for (let i = 0; i < frames.length - 1; i++) {
    const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
    out.idx.push(a, b, c, b, d, c);
  }
}
const newOut = () => ({ pos: [], uv: [], idx: [] });
function meshOf(out, key) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  g.setIndex(out.idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat(key));
  m.castShadow = castsShadow(key); m.receiveShadow = true;
  return m;
}

export function buildTrack(x0, x1, seed) {
  const group = new THREE.Group(), rnd = mulberry32(seed);
  const frames = [];
  for (let x = x0; x < x1; x += 1.5) frames.push(frameAt(x));
  frames.push(frameAt(x1));
  // runs: on the roadbed, or on a trestle
  const runs = [];
  let cur = null;
  for (const f of frames) {
    const tr = inTrestle(f.x) !== 0;
    if (!cur || cur.tr !== tr) { if (cur) cur.frames.push(f); cur = { tr, frames: [f] }; runs.push(cur); }
    else cur.frames.push(f);
  }
  const bed = newOut(), bedSide = newOut(), rails = newOut(), beams = newOut();
  const deep = -0.75 - 1.4 - STEP;
  for (const run of runs) {
    if (run.frames.length < 2) continue;
    if (!run.tr) {
      sweep(run.frames, [-BED_HALF, -0.75, -BED_HALF], [BED_HALF, -0.75, BED_HALF], bed);
      sweep(run.frames, [BED_HALF, -0.75, 1], [BED_HALF + 0.5, deep, 1 + deep + 0.75], bedSide);
      sweep(run.frames, [-BED_HALF - 0.5, deep, 1 + deep + 0.75], [-BED_HALF, -0.75, 1], bedSide);
    } else {
      for (const o of [-GAUGE, GAUGE]) {                // stringers under the ties
        const a = -RAIL_H - TIE_T, b = a - 1.1;
        sweep(run.frames, [o - 0.55, b, 0], [o - 0.55, a, 1], beams);
        sweep(run.frames, [o + 0.55, a, 1], [o + 0.55, b, 0], beams);
        sweep(run.frames, [o + 0.55, b, 1], [o - 0.55, b, 0], beams);
      }
    }
  }
  for (const o of [-GAUGE, GAUGE]) {
    const w = 0.17;
    sweep(frames, [o - w, 0, 0], [o + w, 0, 0.3], rails);
    sweep(frames, [o + w, 0, 0], [o + w, -RAIL_H, 0.5], rails);
    sweep(frames, [o - w, -RAIL_H, 0], [o - w, 0, 0.5], rails);
  }
  if (bed.idx.length) group.add(meshOf(bed, 'card:#5e5751'), meshOf(bedSide, 'edge:0.75'));
  if (beams.idx.length) group.add(meshOf(beams, 'stain:#8d6b4b'));
  group.add(meshOf(rails, 'metal:#b4b8bf'));

  // ties: a craft stick every 2.1 cm, each one set down by hand
  const ties = [], longTies = [];
  for (let x = Math.ceil(x0 / 2.1) * 2.1; x < x1; x += 2.1) {
    const f = frameAt(x + (rnd() - 0.5) * 0.25);
    const c = { x: f.x + f.n.x * (-RAIL_H - TIE_T / 2), y: f.y + f.n.y * (-RAIL_H - TIE_T / 2), z: f.z + f.n.z * (-RAIL_H - TIE_T / 2) };
    const m = T(c.x, c.y, c.z, f.pitch, f.yaw - Math.PI / 2 + (rnd() - 0.5) * 0.07, (rnd() - 0.5) * 0.02);
    (inTrestle(x) ? longTies : ties).push(m);
  }
  group.add(instanced(new Map([['stain:#9a7a5a', stickGeo(8.6, 0.95, TIE_T)]]), ties));
  group.add(instanced(new Map([['stain:#9a7a5a', stickGeo(10.6, 0.95, TIE_T)]]), longTies));

  // trestle bents
  for (const c of CREEKS) {
    if (c + TRESTLE_HALF < x0 || c - TRESTLE_HALF >= x1) continue;
    const b = new Builder();
    for (let x = c - TRESTLE_HALF + 4; x <= c + TRESTLE_HALF - 4; x += 7) {
      if (x < x0 || x >= x1) continue;
      bent(b, frameAt(x), rnd);
    }
    group.add(b.build());
  }
  return group;
}

function bent(b, f, rnd) {
  const top = f.y - RAIL_H - TIE_T - 1.1;
  const ground = Math.min(floorAt(f.x + f.s.x * 3, f.z + f.s.z * 3), floorAt(f.x - f.s.x * 3, f.z - f.s.z * 3)) - 0.6;
  const h = top - ground;
  if (h < 1.2) return;
  const ry = f.yaw - Math.PI / 2;                       // sticks lie along the bent (across the line),
  // legs and braces stand in the bent's plane, broad face to the line (Euler YZX: flip, tilt, turn)
  const at = (o, y) => [f.x + f.s.x * o, y, f.z + f.s.z * o];
  for (const side of [-1, 1]) {                         // two legs, splayed a little
    const [x, y, z] = at(side * (3.0 + h * 0.06), ground + h / 2);
    b.add(stickGeo(h + 0.4, 0.95, 0.24), 'wood:raw', T(x, y, z, Math.PI / 2, ry, Math.PI / 2 - side * 0.06, 1, 1, 1, 'YZX'));
  }
  const cap = at(0, top - 0.15);
  b.add(stickGeo(9.6, 1.0, 0.3), 'stain:#8d6b4b', T(cap[0], cap[1], cap[2], 0, ry, 0));
  for (let y0 = ground + 1; y0 < top - 3; y0 += 7.5) {  // X bracing, one level every 7.5 cm
    const hh = Math.min(7.5, top - 1 - y0), len = Math.hypot(6.4, hh), ang = Math.atan2(hh, 6.4);
    for (const s of [-1, 1]) {
      const [x, y, z] = at(0, y0 + hh / 2);
      const off = s * 0.18;
      b.add(stickGeo(len, 0.8, 0.18), 'wood:raw', T(x + f.t.x * off, y, z + f.t.z * off, Math.PI / 2, ry, s * ang, 1, 1, 1, 'YZX'));
    }
  }
  if (rnd() < 0.6) {
    const [x, y, z] = at((rnd() - 0.5) * 6, top + 0.1);
    b.add(lumpyGeo(0.9, 1, rnd() * 9, 0.35, 0.45, 1.6, -0.2), 'cotton', T(x, y, z, 0, rnd() * 3, 0, 1.4, 1, 1));
  }
}
